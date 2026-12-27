import { makeAggregateContractExtension } from "@zerospin/sdk/server";
import { makeCommandOperation } from "@zerospin/sdk";
import * as Effect from "effect/Effect";
import { assignDomainV1 } from "../../services/domains/AssignDomainV1";
import { domains } from "../../services/domains/domainsV1";
import { createSiteV1 } from "./CreateSiteV1";

export const createSiteExtensionV1 = makeAggregateContractExtension(createSiteV1, {
  models: {},
  operations: {
    assignDomain: makeCommandOperation({
      destination: { service: domains, version: 1 },
      contract: assignDomainV1,
    }),
  },
  program: Effect.fn("user.createSite.extension")(function* (props) {
    const { aggregateId, payload, operations } = props;
    yield* operations.assignDomain({
      payload: { siteId: payload.id, userId: payload.userId, aggregateId },
    });
  }),
});
