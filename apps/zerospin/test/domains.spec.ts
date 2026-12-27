import { expect, it } from "@effect/vitest";
import { vi } from "vitest";
import { makeQueryDbVersion, NanoIdFactory } from "@zerospin/sdk";
import { makeSystemHarness } from "@zerospin/sdk/testing";
import * as Effect from "effect/Effect";
import { domainsV1 } from "../src/services/domains/domainsV1";
import { usersV1 } from "../src/services/users/usersV1";
import { userAggregateV1 } from "../src/fresh/userAggregateV1";
import { system } from "../src/system";

it.effect(
  "allocates unique stable addresses from the Users observation and records missing-name failures",
  () =>
    Effect.gen(function* () {
      const harness = yield* makeSystemHarness({ system });
      using findUsername = vi.spyOn(usersV1.api.findUsername, "execute");
      yield* harness.push({
        kind: "actor",
        origin: "system",
        actorName: "system",
        actorVersion: 1,
        id: "cmd_domain_user",
        aggregateName: "user",
        aggregateVersion: 1,
        aggregateId: "account_one",
        commandName: "createUser",
        contractVersion: 1,
        payload: { id: "usr_one", clerkUserId: "account_one", displayName: null },
      });
      const actor = {
        kind: "actor",
        origin: "session",
        actorName: "web",
        actorVersion: 1,
        aggregateName: "user",
        aggregateVersion: 1,
        aggregateId: "account_one",
        nodeId: "node_domain",
        sessionName: "userSession",
        claims: {
          aggregateId: "account_one",
          identity: { clerkUserId: "account_one" },
          claims: {},
          projection: { clerkUserId: "account_one" },
          identityBindings: system.aggregates.user.releases[1].actors.web.identityBindings,
        },
        commandName: "createSite",
        contractVersion: 1,
      } as const;
      const owner = {
        aggregateName: userAggregateV1.name,
        aggregateVersion: userAggregateV1.version,
        aggregateId: "account_one",
      };
      const db = makeQueryDbVersion({ models: userAggregateV1.models });
      yield* harness.push({
        ...actor,
        id: "cmd_site_no_username",
        pushIndex: 1,
        payload: {
          id: "sit_missing",
          userId: "usr_one",
          slug: null,
          name: null,
          description: null,
        },
      });
      yield* harness.flush();
      const missing = yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findFirst(db.models.site, { where: { id: { eq: "sit_missing" } } }),
      });
      const failure = yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findFirst(db.models.siteFailure, { where: { siteId: { eq: "sit_missing" } } }),
      });
      expect(missing).toMatchObject({ hostname: null, isPublished: false });
      expect(failure).toMatchObject({
        stage: "domains",
        message: "Save a username before creating a Site",
      });
      yield* harness.push({
        kind: "actor",
        origin: "system",
        actorName: "system",
        actorVersion: 1,
        id: "cmd_domain_username",
        serviceName: "users",
        serviceVersion: 1,
        commandName: "assignUsername",
        contractVersion: 1,
        payload: { userId: "usr_one", aggregateId: "account_one", username: "morgs32" },
      });
      yield* harness.push({
        ...actor,
        id: "cmd_site_first",
        pushIndex: 2,
        payload: {
          id: "sit_1ar655v",
          userId: "usr_one",
          slug: null,
          name: null,
          description: null,
        },
      });
      yield* harness.push({
        ...actor,
        id: "cmd_site_collision",
        pushIndex: 3,
        payload: {
          id: "sit_1mo2s42",
          userId: "usr_one",
          slug: null,
          name: null,
          description: null,
        },
      });
      yield* harness.flush();
      const sites = yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findMany(db.models.site, { where: { id: { ne: "sit_missing" } } }),
      });
      expect(sites).toHaveLength(2);
      expect(
        sites.every(
          (site) => /^morgs32-[a-z0-9]{6}$/.test(site.hostname ?? "") && !site.isPublished,
        ),
      ).toBe(true);
      expect(new Set(sites.map((site) => site.hostname)).size).toBe(2);
      expect(findUsername).toHaveBeenCalledTimes(3);
      const original = sites.find((site) => site.id === "sit_1ar655v")?.hostname;
      yield* harness.push({
        kind: "actor",
        origin: "system",
        actorName: "system",
        actorVersion: 1,
        id: "cmd_domain_rename",
        serviceName: "users",
        serviceVersion: 1,
        commandName: "assignUsername",
        contractVersion: 1,
        payload: { userId: "usr_one", aggregateId: "account_one", username: "renamed" },
      });
      yield* harness.push({
        kind: "actor",
        origin: "system",
        actorName: "system",
        actorVersion: 1,
        id: "cmd_domain_again",
        serviceName: "domains",
        serviceVersion: 1,
        commandName: "assignDomain",
        contractVersion: 1,
        payload: { siteId: "sit_1ar655v", userId: "usr_one", aggregateId: "account_one" },
      });
      yield* harness.flush();
      expect(findUsername).toHaveBeenCalledTimes(3);
      const again = yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findFirst(db.models.site, { where: { id: { eq: "sit_1ar655v" } } }),
      });
      expect(again?.hostname).toBe(original);
      const domainsDb = makeQueryDbVersion({ models: domainsV1.models });
      expect(
        yield* harness.systemApi.executeServiceQuery({
          serviceName: domainsV1.name,
          serviceVersion: domainsV1.version,
          query: domainsDb.findMany(domainsDb.models.domain),
        }),
      ).toHaveLength(2);
    }).pipe(Effect.provide(NanoIdFactory)),
);

it.effect("uses the observed username even when its owner renames before domain completion", () =>
  Effect.gen(function* () {
    const harness = yield* makeSystemHarness({ system });
    yield* harness.push({
      kind: "actor",
      origin: "system",
      actorName: "system",
      actorVersion: 1,
      id: "cmd_observed_user",
      aggregateName: "user",
      aggregateVersion: 1,
      aggregateId: "account_observed",
      commandName: "createUser",
      contractVersion: 1,
      payload: { id: "usr_observed", clerkUserId: "account_observed", displayName: null },
    });
    yield* harness.push({
      kind: "actor",
      origin: "system",
      actorName: "system",
      actorVersion: 1,
      id: "cmd_observed_username",
      serviceName: "users",
      serviceVersion: 1,
      commandName: "assignUsername",
      contractVersion: 1,
      payload: { userId: "usr_observed", aggregateId: "account_observed", username: "before" },
    });
    yield* harness.push({
      kind: "actor",
      origin: "session",
      actorName: "web",
      actorVersion: 1,
      aggregateName: "user",
      aggregateVersion: 1,
      aggregateId: "account_observed",
      nodeId: "node_observed",
      sessionName: "userSession",
      claims: {
        aggregateId: "account_observed",
        identity: { clerkUserId: "account_observed" },
        claims: {},
        projection: { clerkUserId: "account_observed" },
        identityBindings: system.aggregates.user.releases[1].actors.web.identityBindings,
      },
      id: "cmd_observed_site",
      pushIndex: 1,
      commandName: "createSite",
      contractVersion: 1,
      payload: {
        id: "sit_observed",
        userId: "usr_observed",
        slug: null,
        name: null,
        description: null,
      },
    });
    const lookup = domainsV1.external.lookupUsername.external;
    const request = lookup.request;
    using findUsername = vi.spyOn(usersV1.api.findUsername, "execute");
    using observedLookup = vi.spyOn(lookup, "request");
    observedLookup.mockImplementationOnce(props =>
      request(props).pipe(
        Effect.tap(() =>
          harness.push({
            kind: "actor",
            origin: "system",
            actorName: "system",
            actorVersion: 1,
            id: "cmd_rename_after_lookup",
            serviceName: "users",
            serviceVersion: 1,
            commandName: "assignUsername",
            contractVersion: 1,
            payload: { userId: "usr_observed", aggregateId: "account_observed", username: "after" },
          }).pipe(Effect.orDie),
        ),
      ),
    );
    yield* harness.flush();
    const db = makeQueryDbVersion({ models: userAggregateV1.models });
    const site = yield* harness.systemApi.executeAggregateQuery({
      aggregateName: userAggregateV1.name,
      aggregateVersion: userAggregateV1.version,
      aggregateId: "account_observed",
      query: db.findFirst(db.models.site),
    });
    expect(site?.hostname).toMatch(/^before-[a-z0-9]{6}$/);
    const usersDb = makeQueryDbVersion({ models: usersV1.models });
    expect(
      (yield* harness.systemApi.executeServiceQuery({
        serviceName: usersV1.name,
        serviceVersion: usersV1.version,
        query: usersDb.findFirst(usersDb.models.username),
      }))?.username,
    ).toBe("after");
    yield* harness.flush();
    expect(findUsername).toHaveBeenCalledTimes(1);
  }).pipe(Effect.provide(NanoIdFactory)),
);
