import { creatorFileIdSchema } from "@qrk.sh/bricks/creatorFile/creatorFileId";
import { site } from "@qrk.sh/bricks/zerospin/models/site/site";
import { SecretKey } from "@zerospin/core/services/SecretKey";
import { getSystemApi } from "@zerospin/core/utils/getSystemApi/getSystemApi";
import { userAggregateV1 } from "@qrk.sh/zerospin/src/fresh/userAggregateV1";
import { createServerClient } from "@zerospin/sdk/server";
import { ZerospinApiUrl } from "@zerospin/sdk";
import { makeIdSchema } from "@zerospin/sdk/browser";
import * as Effect from "effect/Effect";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import { corsHeaders, jsonResponse, requireClerkUserId, UploadHttpError } from "../http";

const uploadFields = Schema.Struct({ siteId: makeIdSchema(site), fileId: creatorFileIdSchema });
const imageTypes = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];
const maxImageBytes = 5 * 1024 * 1024;

/*
 * The API Worker and User Aggregate cannot commit a single transaction.
 * A retry with the same file ID can finish registering bytes already in R2.
 *
 * 1. Check the signed-in creator's Site.
 * 2. Store the immutable object or verify a matching retry.
 * 3. Register the file before returning its ID.
 */
const upload = Effect.fn("creatorFiles.upload")(function* (props: {
  owner: string;
  siteId: typeof uploadFields.Type.siteId;
  fileId: typeof creatorFileIdSchema.Type;
  file: File;
  bucket: R2Bucket;
}) {
  const { owner, siteId, fileId, file, bucket } = props;

  // 1 — The form supplies a Site ID. The addressed User decides whether it belongs to this creator.
  const instance = createServerClient({
    url: yield* ZerospinApiUrl,
    secretKey: Redacted.value(yield* SecretKey),
  });
  const user = instance.getAggregateApi(userAggregateV1, owner);
  const { result: uploadSite } = yield* Effect.promise(() =>
    user.ownsUploadSite({ owner, siteId }),
  );
  if (uploadSite._tag === "Failure") {
    return yield* Effect.fail(
      new UploadHttpError(503, "files-unavailable", "Site ownership query failed"),
    );
  }
  if (!uploadSite.success) {
    return yield* Effect.fail(new UploadHttpError(404, "site-not-found", "Upload Site not found"));
  }

  // 2 — A conditional write protects the bytes behind existing Page snapshots.
  const bytes = yield* Effect.promise(() => file.arrayBuffer());
  const digest = yield* Effect.promise(() => crypto.subtle.digest("SHA-256", bytes));
  const sha256 = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  const objectKey = `creator/${fileId}`;
  const written = yield* Effect.promise(() =>
    bucket.put(objectKey, bytes, {
      onlyIf: new Headers({ "If-None-Match": "*" }),
      sha256: digest,
      customMetadata: { owner, siteId },
      httpMetadata: { contentType: file.type },
    }),
  );
  if (written === null) {
    // A matching retry may follow a lost PUT response or a failed registration.
    const stored = yield* Effect.promise(() => bucket.head(objectKey));
    const storedDigest = stored?.checksums.sha256;
    const expected = new Uint8Array(digest);
    if (
      stored === null ||
      stored.customMetadata?.owner !== owner ||
      stored.customMetadata?.siteId !== siteId ||
      stored.size !== file.size ||
      stored.httpMetadata?.contentType !== file.type ||
      storedDigest === undefined ||
      new Uint8Array(storedDigest).some((byte, index) => byte !== expected[index])
    ) {
      return yield* Effect.fail(
        new UploadHttpError(
          409,
          "asset-content-conflict",
          "Stored bytes do not match this file ID",
        ),
      );
    }
  }

  // 3 — An object alone grants no read access. A lost response can follow a successful
  // registration, so failure here must leave the object in place.
  const api = yield* getSystemApi();
  const { result } = yield* api.executeSystemAggregateCommand(userAggregateV1, {
    aggregateId: owner,
    contractName: "registerCreatorFile",
    payload: { fileId, siteId, contentType: file.type, size: file.size, sha256 },
  });
  if (result._tag === "Failure")
    return yield* Effect.fail(
      new UploadHttpError(
        503,
        "file-registration-failed",
        "File registration could not be confirmed",
      ),
    );
  return { fileId };
});

/*
 * The same URL serves authenticated previews and public images. Publication can
 * change without the URL or the bytes changing.
 *
 * 1. Locate the owning Aggregate from the object's metadata.
 * 2. Ask that owner whether this viewer can read the file now.
 * 3. Serve the authorized bytes with the registered content type.
 */
const read = Effect.fn("creatorFiles.read")(function* (props: {
  request: Request;
  owner: string | null;
  fileId: typeof creatorFileIdSchema.Type;
  bucket: R2Bucket;
}) {
  const { request, owner, fileId, bucket } = props;

  // 1 — Here owner is the requesting identity, possibly null. Only storedOwner routes the query.
  const objectKey = `creator/${fileId}`;
  const head = yield* Effect.promise(() => bucket.head(objectKey));
  const storedOwner = head?.customMetadata?.owner;
  if (!storedOwner)
    return yield* Effect.fail(new UploadHttpError(404, "file-not-found", "File not found"));

  // 2 — A failed authorization query must prevent the body fetch even for a known key.
  const instance = createServerClient({
    url: yield* ZerospinApiUrl,
    secretKey: Redacted.value(yield* SecretKey),
  });
  const user = instance.getAggregateApi(userAggregateV1, storedOwner);
  const { result } = yield* Effect.promise(() =>
    user.findReadableCreatorFile({ owner: storedOwner, viewer: owner, fileId }),
  );
  if (result._tag === "Failure") {
    if (result.failure === "file-not-found")
      return yield* Effect.fail(new UploadHttpError(404, "file-not-found", "File not found"));
    if (result.failure === "file-forbidden")
      return yield* Effect.fail(
        new UploadHttpError(403, "file-forbidden", "File is not available"),
      );
    return yield* Effect.fail(
      new UploadHttpError(503, "files-unavailable", "Creator file query failed"),
    );
  }

  // 3 — handleCreatorFiles adds private, no-store so each new request rechecks access.
  const object = yield* Effect.promise(() => bucket.get(objectKey));
  if (object === null) {
    return yield* Effect.fail(new UploadHttpError(404, "file-not-found", "File not found"));
  }
  const headers = corsHeaders(request);
  headers.append("Vary", "Authorization");
  headers.set("Content-Type", result.success.contentType);
  headers.set("X-Content-Type-Options", "nosniff");
  // An SVG served as a top-level document must not run active content.
  headers.set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  return new Response(object.body, { headers });
});

export async function handleCreatorFiles(request: Request, env: Env, pathname: string) {
  let response: Response;
  try {
    const {
      CREATOR_FILES: bucket,
      ZEROSPIN_SYSTEM_URL: endpoint,
      ZEROSPIN_SECRET_KEY: secret,
    } = env;
    if (!bucket || !endpoint || !secret) {
      throw new UploadHttpError(503, "files-unavailable", "Creator files are not configured");
    }
    if (pathname === "/files" && request.method === "POST") {
      const owner = await requireClerkUserId(request, env);
      if (
        !(request.headers.get("Content-Type") ?? "")
          .toLowerCase()
          .startsWith("multipart/form-data;")
      ) {
        throw new UploadHttpError(400, "invalid-content-type", "Expected multipart/form-data");
      }
      const form = await request.formData().catch(() => {
        throw new UploadHttpError(400, "invalid-form", "Invalid multipart upload");
      });
      const fields = Schema.decodeUnknownOption(uploadFields)({
        siteId: form.get("siteId"),
        fileId: form.get("fileId"),
      });
      if (fields._tag === "None") {
        throw new UploadHttpError(
          400,
          "invalid-upload-scope",
          "Expected a Site ID and a creator file ID",
        );
      }
      const file = form.get("file");
      if (!(file instanceof File) || file.size === 0 || file.size > maxImageBytes) {
        throw new UploadHttpError(400, "invalid-file-size", "Choose a non-empty image up to 5 MiB");
      }
      if (!imageTypes.includes(file.type)) {
        throw new UploadHttpError(
          415,
          "unsupported-media-type",
          "Choose a PNG, JPEG, WebP, or SVG image",
        );
      }
      const result = await Effect.runPromise(
        upload({ ...fields.value, owner, file, bucket }).pipe(
          Effect.provideService(ZerospinApiUrl, endpoint),
          Effect.provideService(SecretKey, Redacted.make(secret)),
        ),
      );
      response = jsonResponse(request, result, 200);
    } else if (pathname.startsWith("/files/") && request.method === "GET") {
      const id = pathname.slice("/files/".length);
      const decoded = Schema.decodeUnknownOption(creatorFileIdSchema)(id);
      if (decoded._tag === "None") {
        throw new UploadHttpError(404, "file-not-found", "File not found");
      }
      const owner = request.headers.has("Authorization")
        ? await requireClerkUserId(request, env)
        : null;
      response = await Effect.runPromise(
        read({ request, owner, fileId: decoded.value, bucket }).pipe(
          Effect.provideService(ZerospinApiUrl, endpoint),
          Effect.provideService(SecretKey, Redacted.make(secret)),
        ),
      );
    } else {
      throw new UploadHttpError(405, "method-not-allowed", "Use POST /files or GET /files/:fileId");
    }
  } catch (cause) {
    response =
      cause instanceof UploadHttpError
        ? jsonResponse(request, { code: cause.code, message: cause.message }, cause.status)
        : jsonResponse(
            request,
            { code: "files-unavailable", message: "Creator file request failed" },
            503,
          );
  }
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
