import { user } from "@qrk.sh/bricks/zerospin/models/user/user";
import { makeModel, modelId, primitives } from "@zerospin/sdk";
import { username } from "./username";

export const usernameV1 = makeModel({
  definition: username,
  version: 1,
  attributes: {
    username: primitives.text({ unique: true }),
    userId: modelId({ model: user, unique: true }),
    aggregateId: primitives.text({ unique: true }),
  },
  indexes: [],
});
