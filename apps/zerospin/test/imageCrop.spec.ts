import { it } from "@effect/vitest";
import { makeQueryDbVersion, NanoIdFactory } from "@zerospin/sdk";
import { makeSystemHarness } from "@zerospin/sdk/testing";
import * as Effect from "effect/Effect";
import { expect } from "vitest";

import { userAggregateV1 } from "../src/fresh/userAggregateV1";
import { system } from "../src/system";

it.effect(
  "stores one validated Image crop on the Brick and leaves Placement layouts and state intact",
  () =>
    Effect.gen(function* () {
      const harness = yield* makeSystemHarness({ system });
      const owner = {
        aggregateName: userAggregateV1.name,
        aggregateVersion: userAggregateV1.version,
        aggregateId: "user_image_crop",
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
          identity: { clerkUserId: "user_image_crop" },
          claims: {},
          projection: { clerkUserId: "user_image_crop" },
          identityBindings: system.aggregates.user.releases[1].actors.web.identityBindings,
        },
        nodeId: "node_image_crop",
        sessionName: "userSession",
      };
      yield* harness.push({
        kind: "actor",
        origin: "system",
        actorName: "system",
        actorVersion: 1,
        id: "cmd_image_crop_create_user",
        commandName: "createUser",
        contractVersion: 1,
        aggregateName: actor.aggregateName,
        aggregateVersion: actor.aggregateVersion,
        aggregateId: owner.aggregateId,
        payload: {
          id: "usr_image_crop",
          clerkUserId: actor.claims.identity.clerkUserId,
          displayName: null,
        },
      });
      yield* harness.push({
        ...actor,
        kind: "actor",
        origin: "session",
        id: "cmd_image_crop_create_site",
        commandName: "createSite",
        contractVersion: 1,
        pushIndex: 1,
        payload: {
          id: "sit_image_crop",
          userId: "usr_image_crop",
          slug: "crop",
          name: null,
          description: null,
        },
      });
      yield* harness.push({
        ...actor,
        kind: "actor",
        origin: "session",
        id: "cmd_image_crop_create_page",
        commandName: "createPage",
        contractVersion: 1,
        pushIndex: 2,
        payload: {
          id: "pag_image_crop",
          siteId: "sit_image_crop",
          slug: null,
          title: null,
          description: null,
        },
      });
      const image = {
        imageUrl: "https://example.com/image.png",
        altText: "Photo",
        caption: "",
        crop: null,
        round: false,
      };
      yield* harness.push({
        ...actor,
        kind: "actor",
        origin: "session",
        id: "cmd_image_crop_add",
        commandName: "addImageBrick",
        contractVersion: 1,
        pushIndex: 3,
        payload: {
          brickId: "brk_image_crop",
          pageId: "pag_image_crop",
          layoutId: "default",
          state: image,
          target: { kind: "wall", wallId: "wal_pag_image_crop_lg", beforeSectionId: null },
        },
      });
      yield* harness.flush();
      const brickQuery = db.findFirst(db.models.brick, { where: { id: { eq: "brk_image_crop" } } });
      expect((yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: brickQuery,
      }))?.state).toEqual(image);
      const placements = yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findMany(db.models.placement),
      });
      expect(placements).toHaveLength(4);
      const update = {
        ...actor,
        kind: "actor" as const,
        origin: "session" as const,
        commandName: "updateImageBrick" as const,
        contractVersion: 1,
      };
      const crop = { x: 0.62, y: 0.41, zoom: 1.4 };
      yield* harness.push({
        ...update,
        id: "cmd_image_crop_save",
        pushIndex: 4,
        payload: { brickId: "brk_image_crop", state: { ...image, crop } },
      });
      yield* harness.flush();
      expect((yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: brickQuery,
      }))?.state).toEqual({ ...image, crop });
      expect(yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findMany(db.models.placement),
      })).toEqual(placements);
      yield* harness
        .push({
          ...update,
          id: "cmd_image_crop_invalid",
          pushIndex: 5,
          payload: {
            brickId: "brk_image_crop",
            state: { ...image, crop: { ...crop, x: 2 } },
          },
        })
        .pipe(Effect.flip);
      expect((yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: brickQuery,
      }))?.state).toEqual({ ...image, crop });
    }).pipe(Effect.provide(NanoIdFactory)),
);
