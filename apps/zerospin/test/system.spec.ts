import { expect, it } from "@effect/vitest";
import { makeQueryDbVersion, NanoIdFactory } from "@zerospin/sdk";
import { makeSystemHarness } from "@zerospin/sdk/testing";
import * as Effect from "effect/Effect";
import { system } from "../src/system";
import { userAggregateV1 } from "../src/fresh/userAggregateV1";

it.effect(
  "provisions a user, validates Site settings, and publishes immutable Page snapshots",
  () =>
    Effect.gen(function* () {
      const harness = yield* makeSystemHarness({ system });
      yield* harness.push({
        kind: "actor",
        origin: "system",
        actorName: "system",
        actorVersion: 1,
        id: "cmd_system_user",
        commandName: "createUser",
        contractVersion: 1,
        aggregateName: "user",
        aggregateVersion: 1,
        aggregateId: "user_system",
        payload: { id: "usr_system", clerkUserId: "user_system", displayName: null },
      });
      yield* harness.push({
        kind: "actor",
        origin: "system",
        actorName: "system",
        actorVersion: 1,
        id: "cmd_system_username",
        serviceName: "users",
        serviceVersion: 1,
        commandName: "assignUsername",
        contractVersion: 1,
        payload: { userId: "usr_system", aggregateId: "user_system", username: "testuser" },
      });
      const forbidden = yield* harness
        .push({
          kind: "actor",
          origin: "system",
          actorName: "system",
          actorVersion: 1,
          id: "cmd_system_site",
          commandName: "createSite",
          contractVersion: 1,
          aggregateName: "user",
          aggregateVersion: 1,
          aggregateId: "user_system",
          payload: {
            id: "sit_forbidden",
            userId: "usr_system",
            slug: "site",
            name: null,
            description: null,
          },
        })
        .pipe(Effect.flip);
      expect(forbidden).toMatchObject({ code: "system-harness-command-forbidden" });
      const actor = {
        kind: "actor" as const,
        origin: "session" as const,
        actorName: "web",
        actorVersion: 1,
        contractVersion: 1,
        aggregateName: "user",
        aggregateVersion: 1,
        aggregateId: "user_system",
        nodeId: "node_system",
        sessionName: "userSession",
        claims: {
          aggregateId: "user_system",
          identity: { clerkUserId: "user_system" },
          claims: {},
          projection: { clerkUserId: "user_system" },
          identityBindings: system.aggregates.user.releases[1].actors.web.identityBindings,
        },
      };
      yield* harness.push({
        ...actor,
        id: "cmd_create_site",
        pushIndex: 1,
        commandName: "createSite",
        payload: {
          id: "sit_system",
          userId: "usr_system",
          slug: "site",
          name: null,
          description: null,
        },
      });
      yield* harness.push({
        ...actor,
        id: "cmd_create_page",
        pushIndex: 2,
        commandName: "createPage",
        payload: {
          id: "pag_system",
          siteId: "sit_system",
          slug: null,
          title: "Initial",
          description: null,
        },
      });
      yield* harness.flush();
      const db = makeQueryDbVersion({ models: userAggregateV1.models });
      const owner = {
        aggregateName: userAggregateV1.name,
        aggregateVersion: userAggregateV1.version,
        aggregateId: "user_system",
      };
      expect(
        yield* harness.systemApi.executeAggregateQuery({
          ...owner,
          query: db.findFirst(db.models.user, { where: { id: { eq: "usr_system" } } }),
        }),
      ).toMatchObject({ clerkUserId: "user_system" });
      expect(
        yield* harness.systemApi.executeAggregateQuery({
          ...owner,
          query: db.findFirst(db.models.site, { where: { id: { eq: "sit_system" } } }),
        }),
      ).toMatchObject({ brickGap: 0 });
      let pushIndex = 3;
      for (const gap of [0, 12]) {
        yield* harness.push({
          ...actor,
          id: `cmd_gap_${gap}`,
          pushIndex: pushIndex++,
          commandName: "updateSiteSettings",
          payload: { id: "sit_system", brickGap: gap },
        });
        yield* harness.flush();
        expect(
          yield* harness.systemApi.executeAggregateQuery({
            ...owner,
            query: db.findFirst(db.models.site, { where: { id: { eq: "sit_system" } } }),
          }),
        ).toMatchObject({ brickGap: gap });
      }
      for (const gap of [-1, 13]) {
        const rejected = yield* harness
          .push({
            ...actor,
            id: `cmd_invalid_gap_${gap}`,
            pushIndex: pushIndex++,
            commandName: "updateSiteSettings",
            payload: { id: "sit_system", brickGap: gap },
          })
          .pipe(Effect.flip);
        expect(rejected).toMatchObject({ code: "site-brick-gap-invalid" });
      }
      const fractional = yield* harness
        .push({
          ...actor,
          id: "cmd_fractional_gap",
          pushIndex: pushIndex++,
          commandName: "updateSiteSettings",
          payload: { id: "sit_system", brickGap: 1.5 },
        })
        .pipe(Effect.flip);
      expect(fractional).toMatchObject({ code: "encode-command-payload-failed" });
      const unavailable = yield* harness
        .push({
          ...actor,
          id: "cmd_unpublished_page",
          pushIndex: pushIndex++,
          commandName: "publishPage",
          payload: {
            pageId: "pag_system",
            snapshotId: "psn_unpublished",
            preferredRowSizing: true,
            preferredStackSizing: true,
          },
        })
        .pipe(Effect.flip);
      expect(unavailable).toMatchObject({ code: "publish-page-unavailable" });
      yield* harness.flush();
      yield* harness.push({
        ...actor,
        id: "cmd_publish_site",
        pushIndex: pushIndex++,
        commandName: "publishSite",
        payload: {
          siteId: "sit_system",
          preferredRowSizing: true,
          preferredStackSizing: true,
          pages: [{ pageId: "pag_system", snapshotId: "psn_first" }],
        },
      });
      yield* harness.push({
        ...actor,
        id: "cmd_republish_page",
        pushIndex: pushIndex++,
        commandName: "publishPage",
        payload: {
          pageId: "pag_system",
          snapshotId: "psn_second",
          preferredRowSizing: true,
          preferredStackSizing: true,
        },
      });
      yield* harness.flush();
      expect(
        yield* harness.systemApi.executeAggregateQuery({
          ...owner,
          query: db.findFirst(db.models.page, { where: { id: { eq: "pag_system" } } }),
        }),
      ).toMatchObject({ isPublished: true, publishedSnapshotId: "psn_second" });
      const snapshots = yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findMany(db.models.pageSnapshot, { where: { pageId: { eq: "pag_system" } } }),
      });
      expect(snapshots.map((snapshot) => snapshot.id).sort()).toEqual(["psn_first", "psn_second"]);
      expect(snapshots.every((snapshot) => snapshot.content.title === "Initial")).toBe(true);
    }).pipe(Effect.provide(NanoIdFactory)),
);
