import { expect, it } from "@effect/vitest";
import { makeQueryDbVersion, NanoIdFactory } from "@zerospin/sdk";
import { makeSystemHarness } from "@zerospin/sdk/testing";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Schema from "effect/Schema";

import { userAggregateV1 } from "../src/fresh/userAggregateV1";
import { wallLayoutSchema } from "@qrk.sh/bricks/zerospin/models/wall/wallLayoutSchema";
import {
  allocateRowWidths,
  allocateStackWidths,
  measureWallFit,
} from "@qrk.sh/bricks/zerospin/wall/wallSizing";
import { swatchAndIconPreviewState } from "@qrk.sh/bricks/modules/swatchAndIcon/definition/swatchAndIconPreviewState";
import { makePlacementId } from "@qrk.sh/bricks/zerospin/wall/makePlacementId";
import { system } from "../src/system";

it("sizes Row contents from Brick preferences within the Stack and minimums", () => {
  expect(
    allocateRowWidths({ stackWidth: 720, brickGap: 16, minimums: [320], weights: [480] }),
  ).toEqual({ contentWidth: 480, widths: [480] });
  expect(
    allocateRowWidths({ stackWidth: 360, brickGap: 16, minimums: [320], weights: [480] }),
  ).toEqual({ contentWidth: 360, widths: [360] });
  expect(
    allocateRowWidths({
      stackWidth: 560,
      brickGap: 16,
      minimums: [300, 200],
      weights: [320, 320],
    }),
  ).toEqual({ contentWidth: 560, widths: [300, 244] });
});

it("shares width equally until Stack minimums constrain the allocation", () => {
  expect(allocateStackWidths({ minimumWidths: [160, 160, 160], availableWidth: 900 })).toEqual([
    300, 300, 300,
  ]);
  expect(allocateStackWidths({ minimumWidths: [400, 160, 160], availableWidth: 900 })).toEqual([
    400, 250, 250,
  ]);
  expect(allocateStackWidths({ minimumWidths: [500, 300, 160], availableWidth: 960 })).toEqual([
    500, 300, 160,
  ]);
  const fractional = allocateStackWidths({ minimumWidths: [160, 160, 160], availableWidth: 1000 });
  expect(fractional[0]).toBeCloseTo(1000 / 3);
  expect(fractional.reduce((sum, width) => sum + width, 0)).toBeCloseTo(1000);
});

it("shares Stack width by saved weights and restores proportions after constraints", () => {
  const weights = [1, 2, 1.5];
  expect(
    allocateStackWidths({ minimumWidths: [160, 160, 160], availableWidth: 900, weights }),
  ).toEqual([200, 400, 300]);
  const constrained = allocateStackWidths({
    minimumWidths: [300, 160, 160],
    availableWidth: 900,
    weights,
  });
  expect(constrained[0]).toBe(300);
  expect(constrained[1]).toBeCloseTo(1200 / 3.5);
  expect(constrained[2]).toBeCloseTo(900 / 3.5);
  expect(
    allocateStackWidths({ minimumWidths: [160, 160, 160], availableWidth: 900, weights }),
  ).toEqual([200, 400, 300]);
  expect(
    allocateStackWidths({
      minimumWidths: [350, 300, 160],
      availableWidth: 1000,
      weights: [1, 1, 3],
    }),
  ).toEqual([350, 300, 350]);
});

it("reproduces a divider preview after a Stack leaves its minimum", () => {
  expect(
    allocateStackWidths({
      minimumWidths: [400, 0, 0],
      availableWidth: 900,
      weights: [1, 1, 1],
    }),
  ).toEqual([400, 250, 250]);
  const widths = allocateStackWidths({
    minimumWidths: [400, 0, 0],
    availableWidth: 900,
    weights: [1.7, 0.9, 1],
  });
  expect(widths[0]).toBeCloseTo(425);
  expect(widths[1]).toBeCloseTo(225);
  expect(widths[2]).toBeCloseTo(250);
});

it("allocates large Stack weights without overflow and rejects Sections that cannot fit", () => {
  expect(
    allocateStackWidths({
      minimumWidths: [160, 160],
      availableWidth: 900,
      weights: [1e308, 1e308],
    }),
  ).toEqual([450, 450]);
  expect(() =>
    allocateStackWidths({ minimumWidths: [320, 160], availableWidth: 479, weights: [1, 1] }),
  ).toThrow("The Section's Stacks cannot fit their available width");
});

it("counts the widest Row, empty Stack floor, and existing half-gap allowances", () => {
  const layout = Schema.decodeUnknownSync(wallLayoutSchema)({
    sections: [
      {
        id: "sec_fit",
        stacks: [
          {
            id: "stk_fit",
            name: "Bricks",
            rows: [
              { id: "row_pair", minHeight: null, placementIds: ["plc_a", "plc_b"] },
              { id: "row_single", minHeight: null, placementIds: ["plc_c"] },
            ],
          },
          { id: "stk_empty", name: "Empty", rows: [] },
        ],
      },
    ],
  });
  const placementMinimumWidths = new Map([
    ["plc_a", 160],
    ["plc_b", 160],
    ["plc_c", 320],
  ]);
  for (const brickGap of [0, 12]) {
    const requiredWidth = 480 + 3 * brickGap;
    expect(
      measureWallFit({
        layout,
        placementMinimumWidths,
        wallWidth: requiredWidth - brickGap,
        brickGap,
      }),
    ).toEqual([
      {
        sectionId: "sec_fit",
        stackMinimums: [320 + 2 * brickGap, 160 + brickGap],
        requiredWidth,
        fits: true,
      },
    ]);
    expect(
      measureWallFit({
        layout,
        placementMinimumWidths,
        wallWidth: requiredWidth - brickGap - 1,
        brickGap,
      })[0].fits,
    ).toBe(false);
  }
});

it.effect(
  "inserts adjacent empty Stacks, rejects overflow atomically, and falls back at other widths",
  () =>
    Effect.gen(function* () {
      const harness = yield* makeSystemHarness({ system });
      const owner = {
        aggregateName: userAggregateV1.name,
        aggregateVersion: userAggregateV1.version,
        aggregateId: "user_fit",
      };
      const db = makeQueryDbVersion({ models: userAggregateV1.models });
      const actor = {
        aggregateName: userAggregateV1.name,
        aggregateVersion: userAggregateV1.version,
        aggregateId: owner.aggregateId,
        actorName: "web",
        actorVersion: 1,
        claims: {
          aggregateId: owner.aggregateId,
          identity: { clerkUserId: "user_fit" },
          claims: {},
          projection: { clerkUserId: "user_fit" },
          identityBindings: system.aggregates.user.releases[1].actors.web.identityBindings,
        },
        nodeId: "node_fit",
        sessionName: "userSession",
      };
      let pushIndex = 1;
      yield* harness.push({
        kind: "actor",
        origin: "system",
        actorName: "system",
        actorVersion: 1,
        id: "cmd_fit_user",
        commandName: "createUser",
        contractVersion: 1,
        aggregateName: actor.aggregateName,
        aggregateVersion: actor.aggregateVersion,
        aggregateId: owner.aggregateId,
        payload: { id: "usr_fit", clerkUserId: "user_fit", displayName: null },
      });
      yield* harness.push({
        ...actor,
        kind: "actor",
        origin: "session",
        id: "cmd_fit_site",
        commandName: "createSite",
        contractVersion: 1,
        pushIndex: pushIndex++,
        payload: { id: "sit_fit", userId: "usr_fit", slug: "fit", name: null, description: null },
      });
      for (const [id, slug] of [
        ["pag_fit", null],
        ["pag_fit_full", "full"],
      ]) {
        yield* harness.push({
          ...actor,
          kind: "actor",
          origin: "session",
          id: `cmd_fit_${id}`,
          commandName: "createPage",
          contractVersion: 1,
          pushIndex: pushIndex++,
          payload: { id, siteId: "sit_fit", slug, title: null, description: null },
        });
      }
      yield* harness.push({
        ...actor,
        kind: "actor",
        origin: "session",
        id: "cmd_fit_swatch",
        commandName: "addSwatchAndIconBrick",
        contractVersion: 1,
        pushIndex: pushIndex++,
        payload: {
          brickId: "brk_fit_swatch",
          pageId: "pag_fit",

          state: swatchAndIconPreviewState,
          target: { kind: "wall", wallId: "wal_pag_fit_lg", beforeSectionId: null },
        },
      });
      yield* harness.flush();
      const initialWalls = yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findMany(db.models.wall, { where: { pageId: { eq: "pag_fit" } } }),
      });
      const large = initialWalls.find((wall) => wall.breakpoint === "lg");
      const small = initialWalls.find((wall) => wall.breakpoint === "sm");
      if (large === undefined || small === undefined) expect.fail("Expected command-created Walls");
      const mainStack = large.layout.sections[0].stacks[0];
      for (const side of ["left", "right"]) {
        yield* harness.push({
          ...actor,
          kind: "actor",
          origin: "session",
          id: `cmd_fit_insert_${side}`,
          commandName: "insertStack",
          contractVersion: 1,
          pushIndex: pushIndex++,
          payload: { id: `fit_${side}`, wallId: large.id, anchorStackId: mainStack.id, side },
        });
      }
      yield* harness.push({
        ...actor,
        kind: "actor",
        origin: "session",
        id: "cmd_fit_small_stack",
        commandName: "insertStack",
        contractVersion: 1,
        pushIndex: pushIndex++,
        payload: {
          id: "fit_small",
          wallId: small.id,
          anchorStackId: small.layout.sections[0].stacks[0].id,
          side: "right",
        },
      });
      yield* harness.flush();
      const inserted = yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findFirst(db.models.wall, { where: { id: { eq: large.id } } }),
      });
      expect(inserted?.layout.sections[0].stacks).toEqual([
        { id: "stk_fit_left", name: "Stack", rows: [] },
        mainStack,
        { id: "stk_fit_right", name: "Stack", rows: [] },
      ]);
      const beforeRefusals = yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findMany(db.models.wall),
      });
      for (const [id, wallId, anchorStackId] of [
        ["fit_stale", large.id, "stk_missing"],
        ["fit_full", small.id, small.layout.sections[0].stacks[0].id],
        ["fit_left", large.id, mainStack.id],
      ]) {
        const refusal = yield* harness
          .push({
            ...actor,
            kind: "actor",
            origin: "session",
            id: `cmd_${id}_refusal`,
            commandName: "insertStack",
            contractVersion: 1,
            pushIndex: pushIndex++,
            payload: { id, wallId, anchorStackId, side: "left" },
          })
          .pipe(Effect.flip);
        expect(refusal.status).toBe(409);
      }
      const foreign = yield* harness
        .push({
          ...actor,
          kind: "actor",
          origin: "session",
          id: "cmd_fit_foreign",
          commandName: "insertStack",
          contractVersion: 1,
          pushIndex: pushIndex++,
          claims: {
            aggregateId: owner.aggregateId,
            identity: { clerkUserId: "user_other" },
            claims: {},
            projection: { clerkUserId: "user_other" },
            identityBindings: system.aggregates.user.releases[1].actors.web.identityBindings,
          },
          payload: {
            id: "fit_foreign",
            wallId: large.id,
            anchorStackId: mainStack.id,
            side: "left",
          },
        })
        .pipe(Effect.exit);
      expect(Exit.isFailure(foreign)).toBe(true);
      yield* harness.flush();
      expect(yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findMany(db.models.wall),
      })).toEqual(beforeRefusals);

      yield* harness.push({
        ...actor,
        kind: "actor",
        origin: "session",
        id: "cmd_fit_link",
        commandName: "addLinkBrick",
        contractVersion: 1,
        pushIndex: pushIndex++,
        payload: {
          brickId: "brk_fit_link",
          pageId: "pag_fit",

          state: null,
          target: { kind: "stack", wallId: large.id, stackId: mainStack.id, beforeRowId: null },
        },
      });
      yield* harness.flush();
      const smallAfter = yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findFirst(db.models.wall, { where: { id: { eq: small.id } } }),
      });
      if (smallAfter === undefined) expect.fail("Expected the surviving small Wall");
      expect(smallAfter.layout.sections).toHaveLength(2);
      expect(smallAfter.layout.sections[0].stacks).toEqual([
        small.layout.sections[0].stacks[0],
        { id: "stk_fit_small", name: "Stack", rows: [] },
      ]);
      expect(smallAfter.layout.sections[1].stacks[0].rows[0].placementIds).toEqual([
        makePlacementId("brk_fit_link", "sm"),
      ]);
      const beforeOverflow = yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findMany(db.models.wall),
      });
      const bricksBefore = yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findMany(db.models.brick),
      });
      const placementsBefore = yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findMany(db.models.placement),
      });
      const overflow = yield* harness
        .push({
          ...actor,
          kind: "actor",
          origin: "session",
          id: "cmd_fit_overflow_add",
          commandName: "addSwatchAndIconBrick",
          contractVersion: 1,
          pushIndex: pushIndex++,
          payload: {
            brickId: "brk_fit_overflow",
            pageId: "pag_fit",

            state: swatchAndIconPreviewState,
            target: {
              kind: "row",
              wallId: small.id,
              rowId: small.layout.sections[0].stacks[0].rows[0].id,
              beforePlacementId: null,
            },
          },
        })
        .pipe(Effect.flip);
      expect(overflow).toMatchObject({ status: 409, message: "Not enough space in this Section" });
      const movedOverflow = yield* harness
        .push({
          ...actor,
          kind: "actor",
          origin: "session",
          id: "cmd_fit_overflow_move",
          commandName: "movePlacementToRow",
          contractVersion: 1,
          pushIndex: pushIndex++,
          payload: {
            placementId: makePlacementId("brk_fit_link", "sm"),
            rowId: small.layout.sections[0].stacks[0].rows[0].id,
            beforePlacementId: null,
          },
        })
        .pipe(Effect.flip);
      expect(movedOverflow).toMatchObject({
        status: 409,
        message: "Not enough space in this Section",
      });
      yield* harness.flush();
      expect(yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findMany(db.models.wall),
      })).toEqual(beforeOverflow);
      expect(yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findMany(db.models.brick),
      })).toEqual(bricksBefore);
      expect(yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findMany(db.models.placement),
      })).toEqual(
        placementsBefore,
      );

      yield* harness.push({
        ...actor,
        kind: "actor",
        origin: "session",
        id: "cmd_fit_move_row",
        commandName: "movePlacementToNewRow",
        contractVersion: 1,
        pushIndex: pushIndex++,
        payload: {
          placementId: makePlacementId("brk_fit_swatch", "lg"),
          stackId: mainStack.id,
          newRowId: "row_fit_moved",
          beforeRowId: null,
        },
      });
      yield* harness.flush();
      const afterMove = yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findFirst(db.models.wall, { where: { id: { eq: large.id } } }),
      });
      expect(afterMove?.layout.sections[0].stacks.map((stack) => stack.id)).toEqual([
        "stk_fit_left",
        mainStack.id,
        "stk_fit_right",
      ]);
      expect(afterMove?.layout.sections[0].stacks[1].rows.at(-1)).toEqual({
        id: "row_fit_moved",
        minHeight: null,
        placementIds: [makePlacementId("brk_fit_swatch", "lg")],
      });

      // A different Page fills xl exactly; a Site-wide gap change must check it too.
      yield* harness.push({
        ...actor,
        kind: "actor",
        origin: "session",
        id: "cmd_fit_full_section",
        commandName: "addWallSection",
        contractVersion: 1,
        pushIndex: pushIndex++,
        payload: { id: "fit_full", wallId: "wal_pag_fit_full_xl", beforeSectionId: null },
      });
      for (let index = 0; index < 8; index++) {
        yield* harness.push({
          ...actor,
          kind: "actor",
          origin: "session",
          id: `cmd_fit_full_${index}`,
          commandName: "insertStack",
          contractVersion: 1,
          pushIndex: pushIndex++,
          payload: {
            id: `fit_full_${index}`,
            wallId: "wal_pag_fit_full_xl",
            anchorStackId: "stk_fit_full",
            side: "right",
          },
        });
      }
      yield* harness.flush();
      const full = yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findFirst(db.models.wall, { where: { id: { eq: "wal_pag_fit_full_xl" } } }),
      });
      expect(full?.layout.sections[0].stacks).toHaveLength(9);
      const gap = yield* harness
        .push({
          ...actor,
          kind: "actor",
          origin: "session",
          id: "cmd_fit_gap_refused",
          commandName: "updateSiteSettings",
          contractVersion: 1,
          pushIndex: pushIndex++,
          payload: {
            id: "sit_fit",
            name: null,
            description: null,
            logoUrl: null,
            faviconLightUrl: null,
            faviconDarkUrl: null,
            cardStyle: false,
            stickyNavbar: true,
            brickGap: 1,
          },
        })
        .pipe(Effect.flip);
      expect(gap).toMatchObject({ status: 409 });
      yield* harness.flush();
      expect(
        yield* harness.systemApi.executeAggregateQuery({
          ...owner,
          query: db.findFirst(db.models.site, { where: { id: { eq: "sit_fit" } } }),
        }),
      ).toMatchObject({ brickGap: 0 });
      expect(
        yield* harness.systemApi.executeAggregateQuery({
          ...owner,
          query: db.findFirst(db.models.wall, { where: { id: { eq: "wal_pag_fit_full_xl" } } }),
        }),
      ).toEqual(full);
    }).pipe(Effect.provide(NanoIdFactory)),
);
