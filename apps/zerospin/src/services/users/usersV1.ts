import { user } from "@qrk.sh/bricks/zerospin/models/user/user";
import type { IContractReadDb } from "@zerospin/core/contracts/make/makeContractReadDb";
import { defineService, findFirst, makeIdSchema, makeServiceRelease } from "@zerospin/sdk";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { assignUsernameV1 } from "./AssignUsernameV1";
import { usernameFailureV1 } from "./UsernameFailureV1";
import { usernameV1 } from "./UsernameV1";
import { usersActorV1 } from "./usersActorV1";

export const users = defineService({ name: "users" });
const models = { username: usernameV1, usernameFailure: usernameFailureV1 };
const findUsernameInput = Schema.Struct({ userId: makeIdSchema(user), aggregateId: Schema.String });

export const usersV1 = makeServiceRelease(users, {
  version: 1,
  models,
  api: {
    findUsername: {
      input: findUsernameInput,
      execute: (db: IContractReadDb<typeof models>, { userId, aggregateId }: typeof findUsernameInput.Type) =>
        findFirst({
          db,
          model: db.models.username,
          columns: { username: true },
          where: { userId: { eq: userId }, aggregateId: { eq: aggregateId } },
        }).pipe(Effect.map(row => row?.username ?? null)),
    },
  },
  actors: { web: usersActorV1 },
  system: { assignUsername: assignUsernameV1 },
});
