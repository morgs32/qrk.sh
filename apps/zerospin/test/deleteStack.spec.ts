import { it } from "@effect/vitest";
import { makeQueryDbVersion, NanoIdFactory } from "@zerospin/sdk";
import { makeSystemHarness } from "@zerospin/sdk/testing";
import * as Effect from "effect/Effect";
import { expect } from "vitest";
import { userAggregateV1 } from "../src/fresh/userAggregateV1";
import { system } from "../src/system";

it.effect("deletes a Stack at one width or all widths and rejects a stale confirmation", () =>
  Effect.gen(function* () {
    const harness = yield* makeSystemHarness({ system });
    const owner = {
      aggregateName: userAggregateV1.name,
      aggregateVersion: userAggregateV1.version,
      aggregateId: "user_delete_stack",
    };
    const db = makeQueryDbVersion({ models: userAggregateV1.models });
    const scope = {
      aggregateName: "user",
      aggregateVersion: 1,
      aggregateId: owner.aggregateId,
    };
    const actor = {
      ...scope,
      kind: "actor" as const,
      origin: "session" as const,
      actorName: "web",
      actorVersion: 1,
      claims: {
        aggregateId: owner.aggregateId,
        identity: { clerkUserId: "user_delete_stack" },
        claims: {},
        projection: { clerkUserId: "user_delete_stack" },
        identityBindings: system.aggregates.user.releases[1].actors.web.identityBindings,
      },
      nodeId: "node_delete_stack",
      sessionName: "userSession",
    };
    yield* harness.push({
      ...scope,
      kind: "actor",
      origin: "system",
      actorName: "system",
      actorVersion: 1,
      id: "cmd_stack_create_user",
      commandName: "createUser",
      contractVersion: 1,
      payload: {
        id: "usr_delete_stack",
        clerkUserId: actor.claims.identity.clerkUserId,
        displayName: null,
      },
    });
    yield* harness.push({
      ...actor,
      id: "cmd_stack_create_site",
      pushIndex: 1,
      commandName: "createSite",
      contractVersion: 1,
      payload: {
        id: "sit_delete_stack",
        userId: "usr_delete_stack",
        slug: "stack",
        name: null,
        description: null,
      },
    });
    yield* harness.push({
      ...actor,
      id: "cmd_stack_create_page",
      pushIndex: 2,
      commandName: "createPage",
      contractVersion: 1,
      payload: {
        id: "pag_delete_stack",
        siteId: "sit_delete_stack",
        slug: null,
        title: null,
        description: null,
      },
    });
    yield* harness.push({
      ...actor,
      id: "cmd_stack_add_brick",
      pushIndex: 3,
      commandName: "addLinkBrick",
      contractVersion: 1,
      payload: {
        brickId: "brk_delete_stack",
        pageId: "pag_delete_stack",
        state: null,
        target: { kind: "wall", wallId: "wal_pag_delete_stack_lg", beforeSectionId: null },
      },
    });

    const walls = db.findMany(db.models.wall);
    const placements = db.findMany(db.models.placement);
    const brick = db.findFirst(db.models.brick, { where: { id: { eq: "brk_delete_stack" } } });
    const savedWalls = yield* harness.systemApi.executeAggregateQuery({ ...owner, query: walls });
    const lg = savedWalls.find((entry) => entry.breakpoint === "lg");
    const md = savedWalls.find((entry) => entry.breakpoint === "md");
    const lgStack = lg?.layout.sections[0]?.stacks[0];
    const mdStack = md?.layout.sections[0]?.stacks[0];
    if (!lg || !md || !lgStack || !mdStack) throw new Error("Missing Stack fixtures");
    const deleteAtLg = {
      ...actor,
      id: "cmd_stack_delete_lg",
      pushIndex: 5,
      commandName: "deleteStack",
      contractVersion: 1,
      payload: {
        wallId: lg.id,
        stackId: lgStack.id,
        placementIds: lgStack.rows.flatMap((row) => row.placementIds),
        allWidths: false,
      },
    } satisfies Parameters<typeof harness.push>[0];
    const stale = yield* harness
      .push({
        ...deleteAtLg,
        id: "cmd_stack_delete_stale",
        pushIndex: 4,
        payload: { ...deleteAtLg.payload, placementIds: [] },
      })
      .pipe(Effect.flip);
    expect(stale).toMatchObject({ code: "delete-stack-invalid" });
    expect(yield* harness.systemApi.executeAggregateQuery({ ...owner, query: placements })).toHaveLength(4);

    yield* harness.push(deleteAtLg);
    yield* harness.flush();
    expect(
      (yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: walls,
      })).find((entry) => entry.id === lg.id)?.layout.sections,
    ).toEqual([]);
    expect(yield* harness.systemApi.executeAggregateQuery({ ...owner, query: placements })).toHaveLength(3);
    yield* harness.push({
      ...actor,
      id: "cmd_stack_update_retained_brick",
      pushIndex: 6,
      commandName: "updateLinkBrick",
      contractVersion: 1,
      payload: {
        brickId: "brk_delete_stack",
        state: {
          payload: { url: "https://example.com/" },
          data: {
            url: "https://example.com/",
            title: "Example",
            description: "",
            siteName: "Example",
            imageUrl: "",
            iconUrl: "",
          },
        },
      },
    });
    expect((yield* harness.systemApi.executeAggregateQuery({
      ...owner,
      query: brick,
    }))?.state).toMatchObject({
      payload: { url: "https://example.com/" },
    });

    yield* harness.push({
      ...deleteAtLg,
      id: "cmd_stack_delete_all",
      pushIndex: 7,
      payload: {
        wallId: md.id,
        stackId: mdStack.id,
        placementIds: mdStack.rows.flatMap((row) => row.placementIds),
        allWidths: true,
      },
    });
    yield* harness.flush();
    expect(yield* harness.systemApi.executeAggregateQuery({ ...owner, query: brick })).toBeUndefined();
    expect(yield* harness.systemApi.executeAggregateQuery({ ...owner, query: placements })).toEqual([]);
    for (const wall of yield* harness.systemApi.executeAggregateQuery({
      ...owner,
      query: walls,
    })) expect(wall.layout.sections).toEqual([]);
  }).pipe(Effect.provide(NanoIdFactory)),
);
