import { site } from "@qrk.sh/bricks/zerospin/models/site/site";
import { defineModel, makeModelVersion, modelId, primitives } from "@zerospin/sdk/browser";

export const creatorFile = defineModel({ name: "creatorFile", abbreviation: "ast" });
export const creatorFileV1 = makeModelVersion(creatorFile, {
  version: 1,
  attributes: {
    siteId: modelId({ model: site }),
    contentType: primitives.text(),
    size: primitives.integer(),
    sha256: primitives.text(),
  },
  indexes: [],
});
