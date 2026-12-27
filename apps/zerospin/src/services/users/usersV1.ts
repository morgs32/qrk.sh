import { user } from "@qrk.sh/bricks/zerospin/models/user/user";
import { defineService, makeIdSchema, makeQueryDbVersion } from "@zerospin/sdk";
import { defineServiceActor, makeActor, makeService } from "@zerospin/sdk/server";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { assignUsernameV1 } from "./AssignUsernameV1";
import { usernameFailureV1 } from "./UsernameFailureV1";
import { usernameV1 } from "./UsernameV1";
import { usersActorV1 } from "./usersActorV1";

export const users = defineService({ name: "users" });
const availabilityInput = Schema.Struct({ username: Schema.String, aggregateId: Schema.String });
const findUsernameInput = Schema.Struct({ userId: makeIdSchema(user), aggregateId: Schema.String });

const systemDb = makeQueryDbVersion({
  models: { username: usernameV1, usernameFailure: usernameFailureV1 },
});
const systemActor = makeActor({
  definition: defineServiceActor({ name: "system" }),
  version: 1,
  db: systemDb,
  selections: {
    username: systemDb.findMany(systemDb.models.username),
    usernameFailure: systemDb.findMany(systemDb.models.usernameFailure),
  },
  contracts: { assignUsername: assignUsernameV1 },
});

export const usersV1 = makeService({
  definition: users,
  version: 1,
  models: { username: usernameV1, usernameFailure: usernameFailureV1 },
  api: {
    isUsernameAvailable: {
      input: availabilityInput,
      execute: (db, props: typeof availabilityInput.Type) => {
        const { username, aggregateId } = props;
        return db
          .findFirst(db.models.username, {
            columns: { aggregateId: true },
            where: { username: { eq: username } },
          })
          .pipe(Effect.map((row) => row === undefined || row.aggregateId === aggregateId));
      },
    },
    findUsername: {
      input: findUsernameInput,
      execute: (db, props: typeof findUsernameInput.Type) => {
        const { userId, aggregateId } = props;
        return db
          .findFirst(db.models.username, {
            columns: { username: true },
            where: { userId: { eq: userId }, aggregateId: { eq: aggregateId } },
          })
          .pipe(Effect.map((row) => row?.username ?? null));
      },
    },
  },
  actors: { web: usersActorV1, system: systemActor },
});
