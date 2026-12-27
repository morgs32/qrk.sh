import { primitives, upgradeModel } from "@zerospin/sdk";
import { brickV1 } from "./BrickV1";

export const brickV2 = upgradeModel({
  from: brickV1,
  version: 2,
  attributes: {
    borderWidth: primitives.integer({ defaultValue: 0 }),
  },
});
