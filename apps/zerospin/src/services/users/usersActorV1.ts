import { makeQueryDbVersion } from "@zerospin/sdk";
import { defineServiceActor, makeActor } from "@zerospin/sdk/server";
import { sql } from "drizzle-orm";
import { webIdentity } from "@qrk.sh/bricks/zerospin/webIdentity";
import { authenticateClerk } from "../../authenticateClerk";
import { signature } from "../../signature";
import { usernameV1 } from "./UsernameV1";
import { usernameFailureV1 } from "./UsernameFailureV1";

const db = makeQueryDbVersion({
  models: { username: usernameV1, usernameFailure: usernameFailureV1 },
});

export const usersActorV1 = makeActor({
  definition: defineServiceActor({ name: "web" }),
  version: 1,
  db,
  authentication: {
    credentialsSchema: signature,
    identity: webIdentity,
    authenticate: authenticateClerk,
  },
  session: { exposedModels: db.models },
  contracts: {},
  selections: {
    username: db.findMany(db.models.username, {
      where: { aggregateId: { eq: sql.placeholder("clerkUserId") } },
    }),
    usernameFailure: db.findMany(db.models.usernameFailure, {
      where: { aggregateId: { eq: sql.placeholder("clerkUserId") } },
    }),
  },
});
