import * as Schema from "effect/Schema";

export const userClaims = Schema.Struct({
  userId: Schema.String,
  aggregateId: Schema.String,
  clerkUserId: Schema.String,
});
