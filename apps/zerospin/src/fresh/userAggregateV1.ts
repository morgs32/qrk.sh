import { creatorFileIdSchema } from "@qrk.sh/bricks/creatorFile/creatorFileId";
import { site } from "@qrk.sh/bricks/zerospin/models/site/site";
import type { IContractReadDb } from "@zerospin/core/contracts/make/makeContractReadDb";
import { makeIdSchema, makeQueryDbVersion } from "@zerospin/sdk";
import { defineAggregateActor, makeActor, makeAggregate } from "@zerospin/sdk/server";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Schedule from "effect/Schedule";
import { creatorFileV1 } from "./creatorFiles/creatorFileV1";
import { registerCreatorFileV1 } from "./creatorFiles/registerCreatorFileV1";
import { userActorV1 } from "./userActorV1";
import { userAggregate } from "./userAggregate";
import { createUserV1 } from "./contracts/CreateUserV1";
import { applyDomainAssignmentV1 } from "./contracts/ApplyDomainAssignmentV1";
import { createSiteExtensionV1 } from "./contracts/CreateSiteExtensionV1";

const models = { ...userActorV1.db.models, creatorFile: creatorFileV1 };
const userIdInput = Schema.Struct({ clerkUserId: Schema.String });
const publishedPageInput = Schema.Struct({
  hostname: Schema.String,
  pageSlug: Schema.NullOr(Schema.String),
  aggregateId: Schema.String,
  siteId: makeIdSchema(site),
  userId: makeIdSchema(models.user),
  models: Schema.Struct({
    user: Schema.Literal(models.user.version),
    site: Schema.Literal(models.site.version),
    page: Schema.Literal(models.page.version),
    pageSnapshot: Schema.Literal(models.pageSnapshot.version),
  }),
});
const uploadSiteInput = Schema.Struct({ owner: Schema.String, siteId: makeIdSchema(site) });
const readableFileInput = Schema.Struct({
  owner: Schema.String,
  viewer: Schema.NullOr(Schema.String),
  fileId: creatorFileIdSchema,
});

const systemDb = makeQueryDbVersion({
  models: {
    user: models.user,
    site: models.site,
    siteFailure: models.siteFailure,
    creatorFile: models.creatorFile,
  },
});
const systemActor = makeActor({
  definition: defineAggregateActor({ name: "system" }),
  version: 1,
  db: systemDb,
  selections: {
    user: systemDb.findMany(systemDb.models.user),
    site: systemDb.findMany(systemDb.models.site),
    siteFailure: systemDb.findMany(systemDb.models.siteFailure),
    creatorFile: systemDb.findMany(systemDb.models.creatorFile),
  },
  contracts: {
    createUser: createUserV1,
    applyDomainAssignment: applyDomainAssignmentV1,
    registerCreatorFile: registerCreatorFileV1,
  },
});

export const userAggregateV1 = makeAggregate({
  definition: userAggregate,
  version: 1,
  models,
  actors: { web: userActorV1, system: systemActor },
  extensions: { createSite: createSiteExtensionV1 },
  external: {},
  api: {
    findUserId: {
      input: userIdInput,
      execute: (db: IContractReadDb<typeof models>, props: typeof userIdInput.Type) => {
        const { clerkUserId } = props;
        return db
          .findFirst(db.models.user, {
            columns: { id: true },
            where: { clerkUserId: { eq: clerkUserId } },
          })
          .pipe(Effect.map((row) => row?.id ?? null));
      },
    },
    findPublishedPage: {
      input: publishedPageInput,
      execute: (db: IContractReadDb<typeof models>, props: typeof publishedPageInput.Type) => {
        const { aggregateId, userId, siteId, hostname, pageSlug } = props;
        // A reserved domain can outlive a publication. Recheck the whole route
        // when following the pointer since older snapshots are retained by ID.
        const route = {
          slug: pageSlug === null ? { isNull: true as const } : { eq: pageSlug },
          isPublished: { eq: true },
          site: {
            id: { eq: siteId },
            hostname: { eq: hostname },
            isPublished: { eq: true },
            user: { id: { eq: userId }, clerkUserId: { eq: aggregateId } },
          },
        };
        return Effect.gen(function* () {
          const pages = yield* db.findMany(db.models.page, {
            columns: { id: true, publishedSnapshotId: true },
            where: route,
          });
          if (pages.length === 0) return null;
          if (pages.length !== 1) throw new Error("Published Page path is ambiguous");
          const page = pages[0];
          const snapshotId = page.publishedSnapshotId;
          if (snapshotId === null) throw new Error("Published Page has no current snapshot");
          const snapshot = yield* db.findFirst(db.models.pageSnapshot, {
            columns: { content: true },
            where: {
              id: { eq: snapshotId },
              page: { ...route, id: { eq: page.id }, publishedSnapshotId: { eq: snapshotId } },
            },
            with: {
              page: {
                columns: { id: true },
                with: {
                  site: {
                    columns: {
                      name: true,
                      stickyNavbar: true,
                      brickGap: true,
                      cardStyle: true,
                      faviconLightUrl: true,
                      faviconDarkUrl: true,
                    },
                  },
                },
              },
            },
          });
          if (snapshot === undefined) return undefined;
          const site = snapshot.page?.site;
          if (site == null || snapshot.content.slug !== pageSlug) {
            throw new Error("Published snapshot does not match its Page");
          }
          return { site, snapshot: snapshot.content };
        }).pipe(
          // A single retry can observe an unpublish or a newly current snapshot.
          Effect.repeat({ schedule: Schedule.recurs(1), while: (result) => result === undefined }),
          Effect.map((published) => {
            if (published === undefined)
              throw new Error("Published Page changed while it was being read");
            return published;
          }),
        );
      },
    },
    ownsUploadSite: {
      input: uploadSiteInput,
      execute: (
        db: IContractReadDb<typeof models>,
        { owner, siteId }: typeof uploadSiteInput.Type,
      ) =>
        db
          .findFirst(db.models.site, {
            columns: { id: true },
            where: { id: { eq: siteId }, user: { clerkUserId: { eq: owner } } },
          })
          .pipe(Effect.map((row) => row !== undefined)),
    },
    findReadableCreatorFile: {
      input: readableFileInput,
      execute: (
        db: IContractReadDb<typeof models>,
        { owner, viewer, fileId }: typeof readableFileInput.Type,
      ) =>
        Effect.gen(function* () {
          const file = yield* db.findFirst(db.models.creatorFile, {
            columns: { contentType: true },
            where: { id: { eq: fileId } },
          });
          if (!file) return yield* Effect.fail("file-not-found" as const);
          if (viewer === owner) return { contentType: file.contentType };
          if (viewer !== null) return yield* Effect.fail("file-forbidden" as const);
          const publishedSite = { isPublished: { eq: true }, user: { clerkUserId: { eq: owner } } };
          const sites = yield* db.findMany(db.models.site, {
            columns: { faviconLightUrl: true, faviconDarkUrl: true },
            where: publishedSite,
          });
          if (
            sites.some((site) => site.faviconLightUrl === fileId || site.faviconDarkUrl === fileId)
          )
            return { contentType: file.contentType };
          const pages = yield* db.findMany(db.models.page, {
            columns: { id: true, publishedSnapshotId: true },
            where: { isPublished: { eq: true }, site: publishedSite },
          });
          for (const page of pages) {
            if (page.publishedSnapshotId === null) continue;
            const snapshot = yield* db.findFirst(db.models.pageSnapshot, {
              columns: { referencedAssetIds: true },
              where: {
                id: { eq: page.publishedSnapshotId },
                page: {
                  id: { eq: page.id },
                  publishedSnapshotId: { eq: page.publishedSnapshotId },
                  isPublished: { eq: true },
                  site: publishedSite,
                },
              },
            });
            if (snapshot?.referencedAssetIds.includes(fileId))
              return { contentType: file.contentType };
          }
          return yield* Effect.fail("file-forbidden" as const);
        }),
    },
  },
});
