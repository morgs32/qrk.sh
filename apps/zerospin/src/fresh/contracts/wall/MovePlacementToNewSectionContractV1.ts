import { brickV1 as brick } from "@qrk.sh/bricks/zerospin/models/brick/BrickV1";
import { measureWallFit, wallBreakpointWidths } from "@qrk.sh/bricks/zerospin/wall/wallSizing";
import { backendLibrary } from "@qrk.sh/bricks/modules/backendLibrary";
import {
  ContractError,
  defineAggregateContract,
  makeContract,
  modelId,
  primitives,
} from "@zerospin/sdk";
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import {
  sectionIdSchema,
  stackIdSchema,
  rowIdSchema,
} from "@qrk.sh/bricks/zerospin/models/wall/wallLayoutSchema";
import { movePlacementToNewSectionInLayout } from "@qrk.sh/bricks/zerospin/wall/wallLayout";
import { pageV1 as page } from "@qrk.sh/bricks/zerospin/models/page/PageV1";
import { placementV1 as placement } from "@qrk.sh/bricks/zerospin/models/placement/PlacementV1";
import { placement as placementIdentity } from "@qrk.sh/bricks/zerospin/models/placement/placement";
import { siteV1 as site } from "@qrk.sh/bricks/zerospin/models/site/SiteV1";
import { userV1 as user } from "@qrk.sh/bricks/zerospin/models/user/UserV1";
import { wallV1 as wall } from "@qrk.sh/bricks/zerospin/models/wall/WallV1";

export const movePlacementToNewSectionV1 = makeContract(
  {
    definition: defineAggregateContract("movePlacementToNewSection"),
    version: 1,
    models: {
      page: {
        model: page,
        fields: [
          "createdAt",
          "updatedAt",
          "siteId",
          "slug",
          "title",
          "description",
          "isPublished",
          "publishedSnapshotId",
        ],
      },
      placement: {
        model: placement,
        fields: ["createdAt", "updatedAt", "state", "brickId", "wallId", "layoutId", "widthWeight"],
      },
      site: {
        model: site,
        fields: [
          "hostname",
          "name",
          "createdAt",
          "updatedAt",
          "slug",
          "description",
          "isPublished",
          "userId",
          "logoUrl",
          "faviconLightUrl",
          "faviconDarkUrl",
          "stickyNavbar",
          "cardStyle",
          "brickGap",
        ],
      },
      user: { model: user, fields: ["createdAt", "updatedAt", "clerkUserId", "displayName"] },
      wall: { model: wall, fields: ["createdAt", "updatedAt", "pageId", "breakpoint", "layout"] },
      brick: {
        model: brick,
        fields: ["createdAt", "updatedAt", "pageId", "moduleId", "state", "borderWidth"],
      },
    },
    operations: { updateWall: wall.operations.update },
    payload: {
      placementId: modelId({ model: placementIdentity }),
      newSectionId: primitives.json({ schema: sectionIdSchema }),
      newStackId: primitives.json({ schema: stackIdSchema }),
      newRowId: primitives.json({ schema: rowIdSchema }),
      beforeSectionId: primitives.json({ schema: Schema.NullOr(sectionIdSchema) }),
    },
    failures: { invalidLayout: ContractError.schema({ code: "move-placement-invalid-layout" }) },
    program: Effect.fn("movePlacementToNewSection.program")(function* (props) {
      const { db, payload, operations, failures, aggregateId } = props;
      if (aggregateId.length === 0)
        return yield* failures.invalidLayout.make({
          message: "Moving a Placement requires an authenticated user",
          status: 403,
        });
      const moving = yield* db.findFirst(db.models.placement, {
        where: { id: { eq: payload.placementId } },
      });
      if (moving === undefined)
        return yield* failures.invalidLayout.make({
          message: "The Placement no longer exists",
          status: 404,
        });
      const wallRow = yield* db.findFirst(db.models.wall, {
        where: { id: { eq: moving.wallId } },
      });
      if (wallRow === undefined)
        return yield* failures.invalidLayout.make({
          message: "The Placement's Wall no longer exists",
          status: 404,
        });
      const pageRow = yield* db.findFirst(db.models.page, {
        where: { id: { eq: wallRow.pageId } },
      });
      const siteRow =
        pageRow === undefined
          ? undefined
          : yield* db.findFirst(db.models.site, {
              where: { id: { eq: pageRow.siteId } },
            });
      const userRow =
        siteRow === undefined
          ? undefined
          : yield* db.findFirst(db.models.user, {
              where: { id: { eq: siteRow.userId } },
            });
      if (
        siteRow === undefined ||
        userRow === undefined ||
        userRow.clerkUserId !== aggregateId
      )
        return yield* failures.invalidLayout.make({
          message: "This Page is unavailable",
          status: 403,
        });
      const changed = movePlacementToNewSectionInLayout({
        layout: wallRow.layout,
        placementId: moving.id,
        newSectionId: payload.newSectionId,
        newStackId: payload.newStackId,
        newRowId: payload.newRowId,
        beforeSectionId: payload.beforeSectionId,
      });
      if (Result.isFailure(changed))
        return yield* failures.invalidLayout.make({ message: changed.failure, status: 409 });
      if (changed.success === wallRow.layout) return;
      const placements = yield* db.findMany(db.models.placement, {
        where: { wallId: { eq: wallRow.id } },
        with: { brick: true },
      });
      const placementMinimumWidths = new Map<string, number>();
      for (const entry of placements) {
        if (entry.brick?.pageId !== wallRow.pageId)
          throw new Error("The Wall contains a Placement missing a Brick on this Page");
        placementMinimumWidths.set(entry.id, backendLibrary[entry.brick.moduleId].variants.default.minWidth);
      }
      const fit = measureWallFit({
        layout: changed.success,
        placementMinimumWidths,
        wallWidth: wallBreakpointWidths[wallRow.breakpoint],
        brickGap: siteRow.brickGap,
      });
      if (fit.some((section) => !section.fits))
        return yield* failures.invalidLayout.make({
          message: "Not enough space in this Section",
          status: 409,
        });

      yield* operations.updateWall({
        resourceId: wallRow.id,
        attributes: { layout: changed.success },
      });
    }),
  },
);
