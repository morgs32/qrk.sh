import {
  CuidFactory,
  defineAggregateActor,
  makeAggregateActorRelease,
  makeId,
  makeQueryDbVersion,
  makeZerospinError,
  resolveFailure,
} from "@zerospin/sdk";
import { authenticateClerk } from "../authenticateClerk";
import type { IAnyError } from "@zerospin/error";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { siteFailureV1 } from "@qrk.sh/bricks/zerospin/models/siteFailure/SiteFailureV1";
import { signature } from "../signature";
import { createUserV1 } from "./contracts/CreateUserV1";
import { sql } from "drizzle-orm";
import { brickContracts } from "@qrk.sh/bricks/zerospin/brickContracts";
import { createSiteV1 as createSite } from "./contracts/CreateSiteV1";
import { createPageV1 as createPage } from "./contracts/CreatePageV1";
import { deleteBrickV1 as deleteBrick } from "./contracts/wall/DeleteBrickContractV1";
import { deleteStackV1 as deleteStack } from "./contracts/wall/DeleteStackContractV1";
import { movePlacementToRowV1 as movePlacementToRow } from "./contracts/wall/MovePlacementToRowContractV1";
import { movePlacementToNewRowV1 as movePlacementToNewRow } from "./contracts/wall/MovePlacementToNewRowContractV1";
import { movePlacementToNewStackV1 as movePlacementToNewStack } from "./contracts/wall/MovePlacementToNewStackContractV1";
import { movePlacementToNewSectionV1 as movePlacementToNewSection } from "./contracts/wall/MovePlacementToNewSectionContractV1";
import { moveStackV1 as moveStack } from "./contracts/wall/MoveStackContractV1";
import { insertStackV1 as insertStack } from "./contracts/wall/InsertStackContractV1";
import { publishPageV1 as publishPage } from "./contracts/PublishPageV1";
import { publishSiteV1 as publishSite } from "./contracts/PublishSiteV1";
import { updatePageSettingsV1 as updatePageSettings } from "./contracts/UpdatePageSettingsV1";
import { unpublishSiteV1 as unpublishSite } from "./contracts/UnpublishSiteV1";
import { updateSiteSettingsV1 as updateSiteSettings } from "./contracts/UpdateSiteSettingsV1";
import { setBrickBorderWidthV1 as setBrickBorderWidth } from "./contracts/SetBrickBorderWidthV1";
import { addWallSectionV1 as addWallSection } from "./contracts/wall/AddWallSectionContractV1";
import { renameStackV1 as renameStack } from "./contracts/wall/RenameStackContractV1";
import { setRowWidthWeightsV1 as setRowWidthWeights } from "./contracts/wall/SetRowWidthWeightsV1";
import { setRowMinHeightV1 as setRowMinHeight } from "./contracts/wall/SetRowMinHeightV1";
import { setRowPreferredWidthV1 as setRowPreferredWidth } from "./contracts/wall/SetRowPreferredWidthV1";
import { setRowAlignmentV1 as setRowAlignment } from "./contracts/wall/SetRowAlignmentV1";
import { setStackWidthWeightsV1 as setStackWidthWeights } from "./contracts/wall/SetStackWidthWeightsV1";
import { wallV1 as Wall } from "@qrk.sh/bricks/zerospin/models/wall/WallV1";
import { brickV1 as Brick } from "@qrk.sh/bricks/zerospin/models/brick/BrickV1";
import { placementV1 as Placement } from "@qrk.sh/bricks/zerospin/models/placement/PlacementV1";
import { pageV1 as Page } from "@qrk.sh/bricks/zerospin/models/page/PageV1";
import { pageSnapshotV1 as PageSnapshot } from "@qrk.sh/bricks/zerospin/models/pageSnapshot/PageSnapshotV1";
import { siteV1 as Site } from "@qrk.sh/bricks/zerospin/models/site/SiteV1";
import { userV1 as User } from "@qrk.sh/bricks/zerospin/models/user/UserV1";

const db = makeQueryDbVersion({
  models: {
    wall: Wall,
    brick: Brick,
    placement: Placement,
    page: Page,
    pageSnapshot: PageSnapshot,
    site: Site,
    user: User,
    siteFailure: siteFailureV1,
  },
});

export const userActorV1 = makeAggregateActorRelease(defineAggregateActor({ name: "web" }), {
  version: 1,
  db,
  authentication: {
    credentialsSchema: signature,
    claimsSchema: Schema.Struct({ clerkUserId: Schema.String }),
    authenticate: authenticateClerk,
  },
  authorize: Effect.fn("userActor.authorize")(function* (props): Effect.fn.Return<
    void,
    IAnyError,
    CuidFactory
  > {
    const { claims, db, executeCommand, aggregateId } = props;
    if (aggregateId !== claims.userId) return yield* makeZerospinError("user-aggregate-mismatch");
    const existingUser = yield* db.findFirst(db.models.user, {
      where: { clerkUserId: { eq: claims.clerkUserId } },
    });
    if (existingUser !== undefined) return;

    const outcome = yield* executeCommand({
      commandName: createUserV1.commandName,
      contractVersion: createUserV1.version,
      payload: {
        id: yield* makeId(User),
        clerkUserId: claims.clerkUserId,
        displayName: null,
      },
    });
    if (outcome.result._tag === "Failure") {
      const failure = yield* resolveFailure(createUserV1, outcome.result.failure);
      if (
        !(
          "scope" in failure &&
          failure.scope === "contract" &&
          failure.code === "user-already-exists"
        )
      ) {
        return yield* makeZerospinError(outcome.result.failure);
      }
    }
    const provisionedUser = yield* db.findFirst(db.models.user, {
      where: { clerkUserId: { eq: claims.clerkUserId } },
    });
    if (provisionedUser === undefined) {
      return yield* makeZerospinError({
        code: "user-provisioning-failed",
        message: "User provisioning completed without an authenticated user row",
      });
    }
  }),
  exposedModels: {
    wall: Wall,
    brick: Brick,
    placement: Placement,
    page: Page,
    pageSnapshot: PageSnapshot,
    site: Site,
    user: User,
    siteFailure: siteFailureV1,
  },
  contracts: {
    deleteBrick,
    deleteStack,
    movePlacementToRow,
    movePlacementToNewRow,
    movePlacementToNewStack,
    movePlacementToNewSection,
    moveStack,
    insertStack,
    createSite,
    createPage,
    publishPage,
    publishSite,
    updatePageSettings,
    unpublishSite,
    updateSiteSettings,
    setBrickBorderWidth,
    addWallSection,
    renameStack,
    setRowWidthWeights,
    setRowMinHeight,
    setRowPreferredWidth,
    setRowAlignment,
    setStackWidthWeights,
    ...brickContracts,
  },
  selections: {
    siteFailure: db.findMany(db.models.siteFailure, {
      where: { site: { user: { clerkUserId: { eq: sql.placeholder("userId") } } } },
    }),
    wall: db.findMany(db.models.wall, {
      where: {
        page: { site: { user: { clerkUserId: { eq: sql.placeholder("userId") } } } },
      },
    }),
    brick: db.findMany(db.models.brick, {
      where: {
        page: { site: { user: { clerkUserId: { eq: sql.placeholder("userId") } } } },
      },
    }),
    placement: db.findMany(db.models.placement, {
      where: {
        wall: {
          page: {
            site: { user: { clerkUserId: { eq: sql.placeholder("userId") } } },
          },
        },
      },
    }),
    page: db.findMany(db.models.page, {
      where: { site: { user: { clerkUserId: { eq: sql.placeholder("userId") } } } },
    }),
    site: db.findMany(db.models.site, {
      where: { user: { clerkUserId: { eq: sql.placeholder("userId") } } },
    }),
    user: db.findMany(db.models.user, {
      where: { clerkUserId: { eq: sql.placeholder("userId") } },
    }),
    pageSnapshot: db.findMany(db.models.pageSnapshot, {
      where: {
        page: { site: { user: { clerkUserId: { eq: sql.placeholder("userId") } } } },
        RAW: (snapshot) =>
          sql`exists (select 1 from ${db.config.schema.page} where ${db.config.schema.page.id} = ${snapshot.pageId} and ${db.config.schema.page.publishedSnapshotId} = ${snapshot.id})`,
      },
    }),
  },
});
