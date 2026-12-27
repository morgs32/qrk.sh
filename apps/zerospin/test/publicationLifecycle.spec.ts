import { expect, it } from "@effect/vitest";
import { makeQueryDbVersion, NanoIdFactory } from "@zerospin/sdk";
import { describeModelRead } from "@zerospin/core/models/make/makeQueryDbVersion";
import { scopeContractReadDb } from "@zerospin/core/contracts/make/makeContractReadDb";
import { makeSystemHarness } from "@zerospin/sdk/testing";
import * as Effect from "effect/Effect";

import { getReferencedAssetIds } from "../src/fresh/getReferencedAssetIds";
import { system } from "../src/system";

it.effect("publishes, unpublishes, and republishes the current saved Page snapshot", () =>
  Effect.gen(function* () {
    const harness = yield* makeSystemHarness({ system });
    const release = system.aggregates.user.releases[1];
    const db = makeQueryDbVersion({ models: release.models });
    const owner = {
      aggregateName: release.name,
      aggregateVersion: release.version,
      aggregateId: "user_publication",
    };
    yield* harness.push({
      kind: "actor",
      origin: "system",
      actorName: "system",
      actorVersion: 1,
      id: "cmd_publication_user",
      commandName: "createUser",
      contractVersion: release.actors.system.contracts.createUser.version,
      aggregateName: "user",
      aggregateVersion: release.version,
      aggregateId: owner.aggregateId,
      payload: { id: "usr_publication", clerkUserId: "user_publication", displayName: null },
    });
    yield* harness.push({
      kind: "actor",
      origin: "system",
      actorName: "system",
      actorVersion: 1,
      id: "cmd_publication_username",
      serviceName: "users",
      serviceVersion: 1,
      commandName: "assignUsername",
      contractVersion: 1,
      payload: { userId: "usr_publication", aggregateId: owner.aggregateId, username: "testuser" },
    });
    const actor = {
      kind: "actor" as const,
      origin: "session" as const,
      actorName: "web",
      actorVersion: release.actors.web.version,
      aggregateName: "user",
      aggregateVersion: release.version,
      aggregateId: owner.aggregateId,
      nodeId: "node_publication",
      sessionName: "userSession",
      claims: {
        aggregateId: owner.aggregateId,
        identity: { clerkUserId: "user_publication" },
        claims: {},
        projection: { clerkUserId: "user_publication" },
        identityBindings: system.aggregates.user.releases[1].actors.web.identityBindings,
      },
    };
    yield* harness.push({
      ...actor,
      id: "cmd_publication_site",
      pushIndex: 1,
      commandName: "createSite",
      contractVersion: release.actors.web.contracts.createSite.version,
      payload: {
        id: "sit_publication",
        userId: "usr_publication",
        slug: "portfolio",
        name: null,
        description: null,
      },
    });
    yield* harness.push({
      ...actor,
      id: "cmd_publication_page",
      pushIndex: 2,
      commandName: "createPage",
      contractVersion: release.actors.web.contracts.createPage.version,
      payload: {
        id: "pag_publication",
        siteId: "sit_publication",
        slug: null,
        title: "First",
        description: null,
      },
    });
    yield* harness.flush();
    const readDb = scopeContractReadDb(
      {
        read: (model, options, first) => {
          const registered = Object.values(db.models).find(
            (entry) => entry.modelName === model.modelName,
          );
          if (registered === undefined) throw new Error("Missing test model " + model.modelName);
          const query = describeModelRead(db, registered, first ? "first" : "many", options);
          return harness.systemApi.executeAggregateQuery({ ...owner, query }).pipe(Effect.orDie);
        },
      },
      release.models,
    );
    const fileId = "ast_publication";
    const read = (viewer: string | null) =>
      release.api.findReadableCreatorFile.execute(readDb, {
        owner: "user_publication",
        viewer,
        fileId,
      });
    const uploadSite = (clerkUserId: string) =>
      release.api.ownsUploadSite.execute(readDb, { owner: clerkUserId, siteId: "sit_publication" });
    expect(yield* uploadSite("user_publication")).toBe(true);
    expect(yield* uploadSite("other_user")).toBe(false);
    expect(yield* read(null).pipe(Effect.flip)).toBe("file-not-found");
    yield* harness.push({
      kind: "actor",
      origin: "system",
      actorName: "system",
      actorVersion: 1,
      id: "cmd_register_publication_file",
      commandName: "registerCreatorFile",
      contractVersion: 1,
      aggregateName: "user",
      aggregateVersion: 1,
      aggregateId: owner.aggregateId,
      payload: {
        fileId,
        siteId: "sit_publication",
        contentType: "image/png",
        size: 120,
        sha256: "a".repeat(64),
      },
    });
    expect(yield* read("user_publication")).toEqual({ contentType: "image/png" });
    expect(yield* read("other_user").pipe(Effect.flip)).toBe("file-forbidden");
    expect(yield* read(null).pipe(Effect.flip)).toBe("file-forbidden");
    const image = {
      imageUrl: "ast_publication",
      altText: "Photo",
      caption: "",
      crop: null,
      round: false,
    };
    yield* harness.push({
      ...actor,
      id: "cmd_publication_image",
      pushIndex: 3,
      commandName: "addImageBrick",
      contractVersion: release.actors.web.contracts.addImageBrick.version,
      payload: {
        brickId: "brk_publication",
        pageId: "pag_publication",
        layoutId: "default",
        state: image,
        target: { kind: "wall", wallId: "wal_pag_publication_lg", beforeSectionId: null },
      },
    });
    const externalSlide = {
      id: "external",
      imageUrl: "https://example.com/ast_unmanaged",
      alt: "External photo",
      crop: null,
    };
    yield* harness.push({
      ...actor,
      id: "cmd_publication_carousel",
      pushIndex: 4,
      commandName: "addImageCarouselBrick",
      contractVersion: release.actors.web.contracts.addImageCarouselBrick.version,
      payload: {
        brickId: "brk_carousel",
        pageId: "pag_publication",
        state: {
          slides: [
            { ...externalSlide, id: "duplicate", imageUrl: "ast_publication" },
            { ...externalSlide, id: "managed", imageUrl: "ast_carousel" },
            externalSlide,
          ],
          interval: 5,
        },
        target: { kind: "wall", wallId: "wal_pag_publication_sm", beforeSectionId: null },
      },
    });
    yield* harness.flush();
    yield* harness.push({
      ...actor,
      id: "cmd_publish_first",
      pushIndex: 5,
      commandName: "publishSite",
      contractVersion: release.actors.web.contracts.publishSite.version,
      payload: {
        siteId: "sit_publication",
        preferredRowSizing: true,
        preferredStackSizing: true,
        pages: [{ pageId: "pag_publication", snapshotId: "psn_first" }],
      },
    });
    yield* harness.flush();
    expect(
      yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findFirst(db.models.site, { where: { id: { eq: "sit_publication" } } }),
      }),
    ).toMatchObject({ isPublished: true });
    expect(
      yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findFirst(db.models.page, { where: { id: { eq: "pag_publication" } } }),
      }),
    ).toMatchObject({ isPublished: true, publishedSnapshotId: "psn_first" });
    expect(yield* read(null)).toEqual({ contentType: "image/png" });
    expect(yield* read("other_user").pipe(Effect.flip)).toBe("file-forbidden");
    const firstPublishedAssets = db.findFirst(db.models.pageSnapshot, {
      columns: { referencedAssetIds: true },
      where: {
        id: { eq: "psn_first" },
        page: {
          id: { eq: "pag_publication" },
          publishedSnapshotId: { eq: "psn_first" },
          isPublished: { eq: true },
          site: { isPublished: { eq: true }, user: { clerkUserId: { eq: "user_publication" } } },
        },
      },
    });
    expect(yield* harness.systemApi.executeAggregateQuery({
      ...owner,
      query: firstPublishedAssets,
    })).toEqual({
      referencedAssetIds: ["ast_carousel", "ast_publication"],
    });

    yield* harness.push({
      ...actor,
      id: "cmd_edit_page",
      pushIndex: 6,
      commandName: "updatePageSettings",
      contractVersion: release.actors.web.contracts.updatePageSettings.version,
      payload: { id: "pag_publication", title: "Second", description: null },
    });
    yield* harness.push({
      ...actor,
      id: "cmd_replace_publication_image",
      pushIndex: 7,
      commandName: "updateImageBrick",
      contractVersion: release.actors.web.contracts.updateImageBrick.version,
      payload: {
        brickId: "brk_publication",
        state: { ...image, imageUrl: "https://example.com/new.png" },
      },
    });
    yield* harness.push({
      ...actor,
      id: "cmd_replace_publication_carousel",
      pushIndex: 8,
      commandName: "updateImageCarouselBrick",
      contractVersion: release.actors.web.contracts.updateImageCarouselBrick.version,
      payload: { brickId: "brk_carousel", state: { slides: [externalSlide], interval: 5 } },
    });
    yield* harness.flush();
    const firstSnapshot = yield* harness.systemApi.executeAggregateQuery({
      ...owner,
      query: db.findFirst(db.models.pageSnapshot, { where: { id: { eq: "psn_first" } } }),
    });
    expect(firstSnapshot).toMatchObject({
      referencedAssetIds: ["ast_carousel", "ast_publication"],
      content: {
        title: "First",
        bricks: expect.arrayContaining([
          expect.objectContaining({ id: "brk_publication", brickState: image }),
        ]),
      },
    });
    if (firstSnapshot === undefined) throw new Error("Expected a published snapshot");
    expect(
      getReferencedAssetIds({
        ...firstSnapshot.content,
        bricks: [
          ...firstSnapshot.content.bricks,
          {
            id: "brk_unplaced",
            moduleId: "image",
            brickState: { ...image, imageUrl: "ast_unplaced" },
            borderWidth: 0,
          },
        ],
      }),
    ).toEqual(["ast_carousel", "ast_publication"]);
    yield* harness.push({
      ...actor,
      id: "cmd_publish_update",
      pushIndex: 9,
      commandName: "publishPage",
      contractVersion: release.actors.web.contracts.publishPage.version,
      payload: {
        pageId: "pag_publication",
        snapshotId: "psn_second",
        preferredRowSizing: true,
        preferredStackSizing: true,
      },
    });
    yield* harness.flush();
    expect(yield* read(null).pipe(Effect.flip)).toBe("file-forbidden");
    expect(yield* harness.systemApi.executeAggregateQuery({
      ...owner,
      query: firstPublishedAssets,
    })).toBeUndefined();

    const updateSiteMedia = (
      pushIndex: number,
      logoUrl: typeof fileId | null,
      faviconDarkUrl: typeof fileId | null,
    ) =>
      harness.push({
        ...actor,
        id: `cmd_media_${pushIndex}`,
        pushIndex,
        commandName: "updateSiteSettings",
        contractVersion: release.actors.web.contracts.updateSiteSettings.version,
        payload: {
          id: "sit_publication",
          logoUrl,
          faviconDarkUrl,
          faviconLightUrl: null,
          name: null,
          description: null,
          cardStyle: false,
          brickGap: 1,
          stickyNavbar: true,
        },
      });
    yield* updateSiteMedia(10, fileId, null);
    expect(yield* read(null).pipe(Effect.flip)).toBe("file-forbidden");
    yield* updateSiteMedia(11, null, fileId);
    expect(yield* read(null)).toEqual({ contentType: "image/png" });
    yield* harness.push({
      ...actor,
      id: "cmd_unpublish",
      pushIndex: 12,
      commandName: "unpublishSite",
      contractVersion: release.actors.web.contracts.unpublishSite.version,
      payload: { siteId: "sit_publication" },
    });
    yield* harness.flush();
    expect(yield* read(null).pipe(Effect.flip)).toBe("file-forbidden");
    expect(yield* read("user_publication")).toEqual({ contentType: "image/png" });

    expect(
      yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findFirst(db.models.site, { where: { id: { eq: "sit_publication" } } }),
      }),
    ).toMatchObject({ isPublished: false });
    expect(
      yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findFirst(db.models.page, { where: { id: { eq: "pag_publication" } } }),
      }),
    ).toMatchObject({ isPublished: true, publishedSnapshotId: "psn_second" });
    const rejected = yield* harness
      .push({
        ...actor,
        id: "cmd_publish_while_unpublished",
        pushIndex: 13,
        commandName: "publishPage",
        contractVersion: release.actors.web.contracts.publishPage.version,
        payload: {
          pageId: "pag_publication",
          snapshotId: "psn_rejected",
          preferredRowSizing: true,
          preferredStackSizing: true,
        },
      })
      .pipe(Effect.flip);
    expect(rejected).toMatchObject({ code: "publish-page-unavailable" });

    yield* harness.flush();
    yield* harness.push({
      ...actor,
      id: "cmd_republish_site",
      pushIndex: 14,
      commandName: "publishSite",
      contractVersion: release.actors.web.contracts.publishSite.version,
      payload: {
        siteId: "sit_publication",
        preferredRowSizing: true,
        preferredStackSizing: true,
        pages: [{ pageId: "pag_publication", snapshotId: "psn_third" }],
      },
    });
    yield* harness.flush();
    expect(
      yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findFirst(db.models.site, { where: { id: { eq: "sit_publication" } } }),
      }),
    ).toMatchObject({ isPublished: true });
    expect(
      yield* harness.systemApi.executeAggregateQuery({
        ...owner,
        query: db.findFirst(db.models.page, { where: { id: { eq: "pag_publication" } } }),
      }),
    ).toMatchObject({ isPublished: true, publishedSnapshotId: "psn_third" });
    const snapshots = yield* harness.systemApi.executeAggregateQuery({
      ...owner,
      query: db.findMany(db.models.pageSnapshot, { where: { pageId: { eq: "pag_publication" } } }),
    });
    expect(
      snapshots
        .map((snapshot) => [snapshot.id, snapshot.content.title, snapshot.referencedAssetIds])
        .sort(),
    ).toEqual([
      ["psn_first", "First", ["ast_carousel", "ast_publication"]],
      ["psn_second", "Second", []],
      ["psn_third", "Second", []],
    ]);
    expect(snapshots.find((snapshot) => snapshot.id === "psn_third")?.content.bricks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "brk_publication",
          brickState: { ...image, imageUrl: "https://example.com/new.png" },
        }),
      ]),
    );
  }).pipe(Effect.provide(NanoIdFactory)),
);

it.effect("registers an immutable creator file on its owner and rejects conflicting retries", () =>
  Effect.gen(function* () {
    const harness = yield* makeSystemHarness({ system });
    const release = system.aggregates.user.releases[1];
    const db = makeQueryDbVersion({ models: release.models });
    const aggregateId = "user_publication";
    const command = {
      kind: "actor",
      origin: "system",
      actorName: "system",
      actorVersion: 1,
      commandName: "registerCreatorFile",
      aggregateName: "user",
      aggregateVersion: 1,
      aggregateId,
      contractVersion: 1,
      payload: {
        fileId: "ast_publication",
        siteId: "sit_publication",
        contentType: "image/png",
        size: 120,
        sha256: "a".repeat(64),
      },
    } as const;
    yield* harness.push({ ...command, id: "cmd_register" });
    yield* harness.push({ ...command, id: "cmd_retry" });
    const conflict = yield* harness
      .push({
        ...command,
        id: "cmd_conflict",
        payload: { ...command.payload, sha256: "b".repeat(64) },
      })
      .pipe(Effect.flip);
    expect(conflict).toMatchObject({ code: "creator-file-conflict" });
    const file = db.findFirst(db.models.creatorFile, { where: { id: { eq: command.payload.fileId } } });
    expect(yield* harness.systemApi.executeAggregateQuery({
      aggregateName: release.name,
      aggregateVersion: release.version,
      aggregateId,
      query: file,
    })).toMatchObject({
      id: command.payload.fileId,
      sha256: command.payload.sha256,
    });
    expect(yield* harness.systemApi.executeAggregateQuery({
      aggregateName: release.name,
      aggregateVersion: release.version,
      aggregateId: "user_other",
      query: file,
    })).toBeUndefined();
  }).pipe(Effect.provide(NanoIdFactory)),
);
