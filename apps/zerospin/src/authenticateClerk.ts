import { verifyToken } from "@clerk/backend";
import { mapParseError, prettyUnknownFailure } from "@zerospin/error";
import { ZerospinError } from "@zerospin/sdk";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type { signature } from "./signature";

export const authenticateClerk = Effect.fn("authenticateClerk")(function* (props: {
  credentials: typeof signature.Type;
}) {
  const { credentials } = props;
  const { env } = yield* Effect.promise(() => import("cloudflare:workers"));
  const { CLERK_SECRET_KEY, CLERK_AUTHORIZED_PARTY } = yield* Schema.decodeUnknownEffect(
    Schema.Struct({
      CLERK_SECRET_KEY: Schema.NonEmptyString,
      CLERK_AUTHORIZED_PARTY: Schema.NonEmptyString,
    }),
  )(env).pipe(
    mapParseError({
      code: "clerk-authentication-binding-unavailable",
      prefix: "Clerk authentication bindings are unavailable",
    }),
  );
  const verifiedToken = yield* Effect.tryPromise({
    try: () =>
      verifyToken(credentials.sessionToken, {
        secretKey: CLERK_SECRET_KEY,
        authorizedParties: [CLERK_AUTHORIZED_PARTY],
      }),
    catch: (cause) =>
      new ZerospinError({
        code: "user-session-token-invalid",
        message: "The Clerk session token could not be verified",
        cause: prettyUnknownFailure(cause),
        status: 401,
      }),
  });
  return {
    aggregateId: verifiedToken.sub,
    userId: verifiedToken.sub,
    clerkUserId: verifiedToken.sub,
  };
});
