import { beforeEach, describe, expect, it, vi } from "vitest";
import * as Effect from "effect/Effect";

const mocks = vi.hoisted(() => ({
  verifyToken: vi.fn(),
  username: vi.fn(),
  user: vi.fn(),
  assignUsername: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({ verifyToken: mocks.verifyToken }));
vi.mock("@zerospin/sdk/server", async (importOriginal) => ({
  ...(await importOriginal()),
  makeSystemApi: () => ({
    getServiceApi: (release) => ({
      queries: {
        isUsernameAvailable: (input) =>
          release.api.isUsernameAvailable
            .execute(
              {
                models: release.models,
                findFirst: mocks.username,
              },
              input,
            )
            .pipe(Effect.map((success) => ({ _tag: "Success", success }))),
      },
      actors: { system: () => ({ assignUsername: mocks.assignUsername }) },
    }),
    getAggregateApi: (release, aggregateId) => ({
      queries: {
        findUserId: (input) => {
          expect(aggregateId).toBe(input.clerkUserId);
          return release.api.findUserId
            .execute(
              {
                models: release.models,
                findFirst: mocks.user,
              },
              input,
            )
            .pipe(Effect.map((success) => ({ _tag: "Success", success })));
        },
      },
    }),
  }),
}));

import { GET, OPTIONS } from "./route";
import { POST } from "../assignment/route";

describe("username availability", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    process.env.ZEROSPIN_SYSTEM_URL = "https://zerospin.qrk.localhost";
    process.env.ZEROSPIN_SECRET_KEY = "test-only-secret";
    process.env.NEXT_PUBLIC_APP_ORIGIN = "https://app.qrk.localhost";
    process.env.CLERK_SECRET_KEY = "test-only-clerk-secret";
    mocks.verifyToken.mockResolvedValue({ sub: "user_one" });
    mocks.username.mockReturnValue(Effect.succeed(undefined));
  });
  it("authenticates and reads only the requested name", async () => {
    const request = new Request(
      "https://qrk.localhost/api/usernames/availability?username=morgan",
      { headers: { origin: "https://app.qrk.localhost", authorization: "Bearer token" } },
    );
    const response = await GET(request);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ available: true });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("access-control-allow-origin")).toBe("https://app.qrk.localhost");
    expect(mocks.verifyToken).toHaveBeenCalledWith("token", {
      secretKey: "test-only-clerk-secret",
      authorizedParties: ["https://app.qrk.localhost"],
    });
    expect(mocks.username.mock.calls[0][1].where).toEqual({ username: { eq: "morgan" } });
    mocks.username.mockReturnValue(Effect.succeed({ aggregateId: "user_two" }));
    expect(await (await GET(request)).json()).toEqual({ available: false });
    mocks.username.mockReturnValue(Effect.succeed({ aggregateId: "user_one" }));
    expect(await (await GET(request)).json()).toEqual({ available: true });
  });
  it("rejects unauthenticated, malformed and foreign-origin requests", async () => {
    expect(
      (await GET(new Request("https://qrk.localhost/api/usernames/availability?username=morgan")))
        .status,
    ).toBe(401);
    expect(
      (
        await GET(
          new Request("https://qrk.localhost/api/usernames/availability?username=invalid-name", {
            headers: { authorization: "Bearer token" },
          }),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await GET(
          new Request("https://qrk.localhost/api/usernames/availability?username=morgan", {
            headers: { origin: "https://other.example" },
          }),
        )
      ).status,
    ).toBe(403);
    mocks.verifyToken.mockRejectedValue(new Error("Invalid token"));
    expect(
      (
        await GET(
          new Request("https://qrk.localhost/api/usernames/availability?username=morgan", {
            headers: { authorization: "Bearer invalid" },
          }),
        )
      ).status,
    ).toBe(401);
    expect(mocks.username).not.toHaveBeenCalled();
  });
  it("allows preflight only from the configured App origin", async () => {
    expect(
      (
        await OPTIONS(
          new Request("https://qrk.localhost/api/usernames/availability", {
            method: "OPTIONS",
            headers: { origin: "https://app.qrk.localhost" },
          }),
        )
      ).status,
    ).toBe(204);
    expect(
      (
        await OPTIONS(
          new Request("https://qrk.localhost/api/usernames/availability", {
            method: "OPTIONS",
            headers: { origin: "https://other.example" },
          }),
        )
      ).status,
    ).toBe(403);
  });
});

describe("username assignment", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    process.env.ZEROSPIN_SYSTEM_URL = "https://zerospin.qrk.localhost";
    process.env.ZEROSPIN_SECRET_KEY = "test-only-secret";
    process.env.NEXT_PUBLIC_APP_ORIGIN = "https://app.qrk.localhost";
    process.env.CLERK_SECRET_KEY = "test-only-clerk-secret";
    mocks.verifyToken.mockResolvedValue({ sub: "account_one" });
    mocks.user.mockReturnValue(Effect.succeed({ id: "usr_one", clerkUserId: "account_one" }));
    mocks.assignUsername.mockReturnValue(
      Effect.succeed({
        result: { _tag: "Success", success: { status: "assigned", username: "morgan" } },
        finalizedAt: new Date(),
      }),
    );
  });
  it("derives ownership from authentication and returns the authoritative assignment result", async () => {
    const response = await POST(
      new Request("https://qrk.localhost/api/usernames/assignment", {
        method: "POST",
        headers: {
          origin: "https://app.qrk.localhost",
          authorization: "Bearer token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ username: "morgan" }),
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "assigned", username: "morgan" });
    expect(mocks.user.mock.calls[0][1].where).toEqual({ clerkUserId: { eq: "account_one" } });
    expect(mocks.assignUsername).toHaveBeenCalledWith({
      userId: "usr_one",
      aggregateId: "account_one",
      username: "morgan",
    });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
  it("refuses supplied ownership and leaves an unavailable outcome uncertain without resubmission", async () => {
    const forged = await POST(
      new Request("https://qrk.localhost/api/usernames/assignment", {
        method: "POST",
        headers: { authorization: "Bearer token" },
        body: JSON.stringify({ username: "morgan", userId: "usr_other" }),
      }),
    );
    expect(forged.status).toBe(400);
    expect(mocks.assignUsername).not.toHaveBeenCalled();
    mocks.assignUsername.mockReturnValue(Effect.fail(new Error("Disconnected")));
    const unavailable = await POST(
      new Request("https://qrk.localhost/api/usernames/assignment", {
        method: "POST",
        headers: { authorization: "Bearer token" },
        body: JSON.stringify({ username: "morgan" }),
      }),
    );
    expect(unavailable.status).toBe(503);
    expect(mocks.assignUsername).toHaveBeenCalledTimes(1);
  });
});
