import { makeModel, primitives } from "@zerospin/sdk";
import { user } from "./user";

export const userV1 = makeModel({
  definition: user,
  version: 1,
  attributes: {
    clerkUserId: primitives.text({ unique: true }),
    displayName: primitives.text({ nullable: true }),
  },
  indexes: [],
});
