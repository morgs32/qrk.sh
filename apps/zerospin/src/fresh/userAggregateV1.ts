import { creatorFileIdSchema } from "@qrk.sh/bricks/creatorFile/creatorFileId";
import { site } from "@qrk.sh/bricks/zerospin/models/site/site";
import type { IContractReadDb } from "@zerospin/core/contracts/make/makeContractReadDb";
import { findFirst, findMany, makeAggregateRelease, makeIdSchema } from "@zerospin/sdk";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { creatorFileV1 } from "./creatorFiles/creatorFileV1";
import { registerCreatorFileV1 } from "./creatorFiles/registerCreatorFileV1";
import { userActorV1 } from "./userActorV1";
import { userAggregate } from "./userAggregate";
import { createUserV1 } from "./contracts/CreateUserV1";
import { applyDomainAssignmentV1 } from "./contracts/ApplyDomainAssignmentV1";
import { createSiteExtensionV1 } from "./contracts/CreateSiteExtensionV1";

const models = { ...userActorV1.db.models, creatorFile: creatorFileV1 };
const uploadSiteInput = Schema.Struct({ owner: Schema.String, siteId: makeIdSchema(site) });
const readableFileInput = Schema.Struct({
  owner: Schema.String,
  viewer: Schema.NullOr(Schema.String),
  fileId: creatorFileIdSchema,
});

export const userAggregateV1 = makeAggregateRelease(userAggregate, {
  version: 1,
  models,
  actors: { web: userActorV1 },
  system: {
    createUser: createUserV1,
    applyDomainAssignment: applyDomainAssignmentV1,
    registerCreatorFile: registerCreatorFileV1,
  },
  extensions: { createSite: createSiteExtensionV1 },
  external: {},
  api: {
    ownsUploadSite: {
      input: uploadSiteInput,
      execute: (
        db: IContractReadDb<typeof models>,
        { owner, siteId }: typeof uploadSiteInput.Type,
      ) =>
        findFirst({
          db,
          model: db.models.site,
          columns: { id: true },
          where: { id: { eq: siteId }, user: { clerkUserId: { eq: owner } } },
        }).pipe(Effect.map((row) => row !== undefined)),
    },
    findReadableCreatorFile: {
      input: readableFileInput,
      execute: (
        db: IContractReadDb<typeof models>,
        { owner, viewer, fileId }: typeof readableFileInput.Type,
      ) =>
        Effect.gen(function* () {
          const file = yield* findFirst({
            db,
            model: db.models.creatorFile,
            columns: { contentType: true },
            where: { id: { eq: fileId } },
          });
          if (!file) return yield* Effect.fail("file-not-found" as const);
          if (viewer === owner) return { contentType: file.contentType };
          if (viewer !== null) return yield* Effect.fail("file-forbidden" as const);
          const publishedSite = { isPublished: { eq: true }, user: { clerkUserId: { eq: owner } } };
          const sites = yield* findMany({
            db,
            model: db.models.site,
            columns: { faviconLightUrl: true, faviconDarkUrl: true },
            where: publishedSite,
          });
          if (
            sites.some((site) => site.faviconLightUrl === fileId || site.faviconDarkUrl === fileId)
          )
            return { contentType: file.contentType };
          const pages = yield* findMany({
            db,
            model: db.models.page,
            columns: { id: true, publishedSnapshotId: true },
            where: { isPublished: { eq: true }, site: publishedSite },
          });
          for (const page of pages) {
            if (page.publishedSnapshotId === null) continue;
            const snapshot = yield* findFirst({
              db,
              model: db.models.pageSnapshot,
              columns: { referencedAssetIds: true },
              where: {
                id: { eq: page.publishedSnapshotId },
                page: {
                  id: { eq: page.id },
                  publishedSnapshotId: { eq: page.publishedSnapshotId },
                  isPublished: { eq: true },
                  site: publishedSite,
                },
              },
            });
            if (snapshot?.referencedAssetIds.includes(fileId))
              return { contentType: file.contentType };
          }
          return yield* Effect.fail("file-forbidden" as const);
        }),
    },
  },
});
