import { defineService, makeQueryDbVersion } from "@zerospin/sdk";
import { defineServiceActor, makeActor, makeService } from "@zerospin/sdk/server";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { domainV1 } from "./DomainV1";
import { assignDomainV1 } from "./AssignDomainV1";
import { lookupUsernameV1 } from "./LookupUsernameV1";
import { completeDomainLookupV1 } from "./CompleteDomainLookupV1";
import { recordDomainLookupFailureV1 } from "./RecordDomainLookupFailureV1";

export const domains = defineService({ name: "domains" });
const domainInput = Schema.Struct({
  hostname: Schema.String,
  domainVersion: Schema.Literal(domainV1.version),
});
const systemDb = makeQueryDbVersion({ models: { domain: domainV1 } });
const systemActor = makeActor({
  definition: defineServiceActor({ name: "system" }),
  version: 1,
  db: systemDb,
  selections: {
    domain: systemDb.findMany(systemDb.models.domain),
  },
  contracts: { assignDomain: assignDomainV1 },
});

export const domainsV1 = makeService({
  definition: domains,
  version: 1,
  models: { domain: domainV1 },
  actors: { system: systemActor },
  api: {
    findDomain: {
      input: domainInput,
      execute: (db, props: typeof domainInput.Type) => {
        const { hostname } = props;
        return db
          .findFirst(db.models.domain, {
            columns: { siteId: true, userId: true, aggregateId: true },
            where: { hostname: { eq: hostname } },
          })
          .pipe(Effect.map((row) => row ?? null));
      },
    },
  },
  external: { lookupUsername: lookupUsernameV1 },
  contracts: {
    completeDomainLookup: completeDomainLookupV1,
    recordDomainLookupFailure: recordDomainLookupFailureV1,
  },
});
