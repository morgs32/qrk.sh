import { defineServiceActor, makeServiceActorRelease, makeQueryDbVersion } from "@zerospin/sdk";
import { sql } from "drizzle-orm";
import * as Schema from "effect/Schema";
import { authenticateClerk } from "../../authenticateClerk";
import { signature } from "../../signature";
import { usernameV1 } from "./UsernameV1";
import { usernameFailureV1 } from "./UsernameFailureV1";

const db = makeQueryDbVersion({
  models: { username: usernameV1, usernameFailure: usernameFailureV1 },
});

export const usersActorV1 = makeServiceActorRelease(defineServiceActor({ name: "web" }), {
  version: 1,
  db,
  authentication: {
    credentialsSchema: signature,
    claimsSchema: Schema.Struct({ clerkUserId: Schema.String, aggregateId: Schema.String }),
    authenticate: authenticateClerk,
  },
  exposedModels: { username: usernameV1, usernameFailure: usernameFailureV1 },
  contracts: {},
  selections: {
    username: db.findMany(db.models.username, {
      where: { aggregateId: { eq: sql.placeholder("userId") } },
    }),
    usernameFailure: db.findMany(db.models.usernameFailure, {
      where: { aggregateId: { eq: sql.placeholder("userId") } },
    }),
  },
});
