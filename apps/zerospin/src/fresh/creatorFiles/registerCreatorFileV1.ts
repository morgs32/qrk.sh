import { site } from "@qrk.sh/bricks/zerospin/models/site/site";
import {
  ContractError,
  defineAggregateContract,
  findFirst,
  makeAggregateContractRelease,
  modelId,
  primitives,
} from "@zerospin/sdk/browser";
import * as Effect from "effect/Effect";
import { creatorFile, creatorFileV1 } from "./creatorFileV1";

export const registerCreatorFileV1 = makeAggregateContractRelease(
  defineAggregateContract("registerCreatorFile"),
  {
    version: 1,
    payload: {
      fileId: modelId({ model: creatorFile }),
      siteId: modelId({ model: site }),
      contentType: primitives.text(),
      size: primitives.integer(),
      sha256: primitives.text(),
    },
    models: {
      creatorFile: {
        model: creatorFileV1,
        fields: ["siteId", "contentType", "size", "sha256"],
      },
    },
    operations: { create: creatorFileV1.operations.create },
    failures: { conflict: ContractError.schema({ code: "creator-file-conflict" }) },
    program: Effect.fn("creatorFiles.register")(function* (props) {
      const { payload, db, operations, failures } = props;
      const { fileId, siteId, contentType, size, sha256 } = payload;
      const existing = yield* findFirst({
        db,
        model: db.models.creatorFile,
        where: { id: { eq: fileId } },
      });
      if (existing !== undefined) {
        if (
          existing.siteId !== siteId ||
          existing.contentType !== contentType ||
          existing.size !== size ||
          existing.sha256 !== sha256
        ) {
          return yield* failures.conflict.make({
            message: "This file ID identifies a different upload",
            status: 409,
          });
        }
        return;
      }
      yield* operations.create({
        resourceId: fileId,
        attributes: { siteId, contentType, size, sha256 },
      });
    }),
  },
);
