import { modelId, makeModel, primitives } from "@zerospin/sdk";
import { site } from "@qrk.sh/bricks/zerospin/models/site/site";
import { user } from "@qrk.sh/bricks/zerospin/models/user/user";
import { domain } from "./domain";

export const domainV1 = makeModel({
  definition: domain,
  version: 1,
  attributes: {
    hostname: primitives.text({ unique: true }),
    siteId: modelId({ model: site, unique: true }),
    userId: modelId({ model: user }),
    aggregateId: primitives.text(),
  },
  indexes: [],
});
