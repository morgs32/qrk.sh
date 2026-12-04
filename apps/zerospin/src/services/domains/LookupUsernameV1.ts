import { makeServiceExternalContractRelease } from "@zerospin/sdk";
import * as Effect from "effect/Effect";
import { usersV1 } from "../users/usersV1";
import { recordDomainLookupFailureV1 } from "./RecordDomainLookupFailureV1";
import { lookupUsername } from "./lookupUsername";
import { completeDomainLookupV1 } from "./CompleteDomainLookupV1";

export const lookupUsernameV1 = makeServiceExternalContractRelease(lookupUsername, {
  serviceApis: { users: { release: usersV1, methods: ["findUsername"] } },
  request: Effect.fn("domains.lookupUsername.request")(function* (props) {
    const { payload, serviceApis } = props;
    const username = yield* serviceApis.users.findUsername({
      userId: payload.userId,
      aggregateId: payload.aggregateId,
    });
    return { username };
  }),
  onSuccess: {
    contract: completeDomainLookupV1,
    payload: (props) => {
      const { payload, response } = props;
      return { ...payload, username: response.username };
    },
  },
  onFailure: {
    contract: recordDomainLookupFailureV1,
    payload: (props) => {
      const { payload } = props;
      return payload;
    },
  },
});
