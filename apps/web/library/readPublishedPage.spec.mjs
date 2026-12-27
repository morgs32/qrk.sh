import { beforeEach, describe, expect, it, vi } from "vitest";
import * as Schema from "effect/Schema";
import * as Effect from "effect/Effect";

const mocks = vi.hoisted(() => ({
  domain: vi.fn(),
  page: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@zerospin/sdk/server", async (importOriginal) => ({
  ...(await importOriginal()),
  makeSystemApi: () => ({
    getServiceApi: (release) => ({
      queries: {
        findDomain: (input) => {
          expect(release).toMatchObject({ name: "domains", version: 1 });
          const method = release.api.findDomain;
          return method
            .execute(
              { models: release.models, findFirst: mocks.domain },
              Schema.decodeUnknownSync(method.input)(input),
            )
            .pipe(Effect.map((success) => ({ _tag: "Success", success })));
        },
      },
    }),
    getAggregateApi: (release, aggregateId) => ({
      queries: {
        findPublishedPage: (input) => {
          expect(release).toMatchObject({ name: "user", version: 1 });
          expect(aggregateId).toBe("user_123");
          const method = release.api.findPublishedPage;
          return method
            .execute(
              {
                models: release.models,
                findFirst: mocks.page,
                findMany: mocks.page,
              },
              Schema.decodeUnknownSync(method.input)(input),
            )
            .pipe(Effect.map((success) => ({ _tag: "Success", success })));
        },
      },
    }),
  }),
}));

import { userAggregateV1 } from "@qrk.sh/zerospin/src/fresh/userAggregateV1";
import { readPublishedPage } from "./readPublishedPage";

describe("readPublishedPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    process.env.ZEROSPIN_SYSTEM_URL = "https://zerospin.qrk.localhost";
    process.env.ZEROSPIN_SECRET_KEY = "test-only-secret";
    mocks.domain.mockReturnValue(
      Effect.succeed({ siteId: "sit_one", userId: "usr_one", aggregateId: "user_123" }),
    );
  });

  it("selects only the current published snapshot and public Site fields", async () => {
    mocks.page.mockImplementation((model) => {
      if (model.modelName === "page") {
        return Effect.succeed([{ id: "pag_one", publishedSnapshotId: "psn_one" }]);
      }
      return Effect.succeed({
        content: {
          slug: "about/team",
          title: "Published",
          description: null,
          walls: [],
          bricks: [],
        },
        page: {
          id: "pag_one",
          site: {
            name: "My Site",
            brickGap: 4,
            cardStyle: false,
            stickyNavbar: true,
            faviconLightUrl: null,
            faviconDarkUrl: null,
          },
        },
      });
    });

    const result = await readPublishedPage({
      host: "morgs32-a7b2c3",
      requestHost: "morgs32-a7b2c3.qrk.localhost:443",
      path: ["about", "team"],
    });
    expect(result?.snapshot.title).toBe("Published");
    expect(mocks.domain.mock.calls[0][1].where).toEqual({
      hostname: { eq: "morgs32-a7b2c3" },
    });
    expect(mocks.page).toHaveBeenCalledTimes(2);
    expect(mocks.page.mock.calls[0][1].where.site.hostname).toEqual({ eq: "morgs32-a7b2c3" });
    expect(mocks.page.mock.calls[1][0].modelName).toBe("pageSnapshot");
    expect(mocks.page.mock.calls[1][1]).toMatchObject({
      columns: { content: true },
      where: {
        id: { eq: "psn_one" },
        page: {
          id: { eq: "pag_one" },
          slug: { eq: "about/team" },
          isPublished: { eq: true },
          publishedSnapshotId: { eq: "psn_one" },
          site: {
            id: { eq: "sit_one" },
            hostname: { eq: "morgs32-a7b2c3" },
            isPublished: { eq: true },
            user: { id: { eq: "usr_one" }, clerkUserId: { eq: "user_123" } },
          },
        },
      },
    });
    expect(JSON.stringify(result)).not.toContain("test-only-secret");
  });

  it("returns unavailable if unpublication commits between reads", async () => {
    mocks.page
      .mockReturnValueOnce(Effect.succeed([{ id: "pag_one", publishedSnapshotId: "psn_one" }]))
      .mockReturnValueOnce(Effect.succeed(undefined))
      .mockReturnValueOnce(Effect.succeed([]));
    await expect(
      readPublishedPage({
        host: "morgs32-a7b2c3",
        requestHost: "morgs32-a7b2c3.qrk.localhost",
        path: undefined,
      }),
    ).resolves.toBeNull();
  });

  it("retries against the current pointer if a Page is republished between reads", async () => {
    mocks.page
      .mockReturnValueOnce(Effect.succeed([{ id: "pag_one", publishedSnapshotId: "psn_old" }]))
      .mockReturnValueOnce(Effect.succeed(undefined))
      .mockReturnValueOnce(Effect.succeed([{ id: "pag_one", publishedSnapshotId: "psn_new" }]))
      .mockReturnValueOnce(
        Effect.succeed({
          content: { slug: null, title: "New", description: null, walls: [], bricks: [] },
          page: {
            id: "pag_one",
            site: {
              name: "Site",
              brickGap: 0,
              cardStyle: false,
              stickyNavbar: true,
              faviconLightUrl: null,
              faviconDarkUrl: null,
            },
          },
        }),
      );
    const result = await readPublishedPage({
      host: "morgs32-a7b2c3",
      requestHost: "morgs32-a7b2c3.qrk.localhost",
      path: undefined,
    });
    expect(result?.snapshot.title).toBe("New");
    const lastRead = mocks.page.mock.calls[3][1];
    expect(lastRead.where.id).toEqual({ eq: "psn_new" });
    expect(lastRead.where.page.publishedSnapshotId).toEqual({ eq: "psn_new" });
  });

  it("fails after the published pointer changes twice", async () => {
    mocks.page
      .mockReturnValueOnce(Effect.succeed([{ id: "pag_one", publishedSnapshotId: "psn_old" }]))
      .mockReturnValueOnce(Effect.succeed(undefined))
      .mockReturnValueOnce(Effect.succeed([{ id: "pag_one", publishedSnapshotId: "psn_new" }]))
      .mockReturnValueOnce(Effect.succeed(undefined));
    await expect(
      readPublishedPage({
        host: "morgs32-a7b2c3",
        requestHost: "morgs32-a7b2c3.qrk.localhost",
        path: undefined,
      }),
    ).rejects.toThrow("Published Page changed while it was being read");
    expect(mocks.page).toHaveBeenCalledTimes(4);
  });

  it("does not retry a failed aggregate query", async () => {
    mocks.page.mockReturnValue(Effect.fail(new Error("User query unavailable")));
    await expect(
      readPublishedPage({
        host: "morgs32-a7b2c3",
        requestHost: "morgs32-a7b2c3.qrk.localhost",
        path: undefined,
      }),
    ).rejects.toThrow("User query unavailable");
    expect(mocks.page).toHaveBeenCalledTimes(1);
  });

  it("rejects forged hosts and invalid paths without querying Domains", async () => {
    await expect(
      readPublishedPage({ host: "morgs32-a7b2c3", requestHost: "qrk.localhost", path: undefined }),
    ).resolves.toBeNull();
    await expect(
      readPublishedPage({
        host: "morgs32-a7b2c3",
        requestHost: "morgs32-a7b2c3.qrk.localhost",
        path: ["a/b"],
      }),
    ).resolves.toBeNull();
    expect(mocks.domain).not.toHaveBeenCalled();
  });

  it("returns unavailable for an unassigned hostname", async () => {
    mocks.domain.mockReturnValue(Effect.succeed(undefined));
    await expect(
      readPublishedPage({
        host: "morgs32-a7b2c3",
        requestHost: "morgs32-a7b2c3.qrk.localhost",
        path: undefined,
      }),
    ).resolves.toBeNull();
    expect(mocks.page).not.toHaveBeenCalled();
  });

  it("does not hide a Domains failure as a missing Page", async () => {
    mocks.domain.mockReturnValue(Effect.fail(new Error("Domains unavailable")));
    await expect(
      readPublishedPage({
        host: "morgs32-a7b2c3",
        requestHost: "morgs32-a7b2c3.qrk.localhost",
        path: undefined,
      }),
    ).rejects.toThrow("Domains unavailable");
  });

  it("rejects an incompatible User V1 model graph before reading data", () => {
    expect(() =>
      Schema.decodeUnknownSync(userAggregateV1.api.findPublishedPage.input)({
        hostname: "morgs32-a7b2c3",
        pageSlug: null,
        aggregateId: "user_123",
        userId: "usr_one",
        siteId: "sit_one",
        models: { user: 1, site: 1, page: 1, pageSnapshot: 2 },
      }),
    ).toThrow(/pageSnapshot/);
    expect(mocks.page).not.toHaveBeenCalled();
  });
});
