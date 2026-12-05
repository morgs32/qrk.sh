import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";

import proxy, { config } from "./proxy";

describe("local published hostname routing", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rewrites a valid host and nested path without caching", () => {
    vi.stubEnv("NODE_ENV", "development");
    const request = new NextRequest("https://qrk.localhost/about/team?from=link", {
      headers: { host: "morgs32-a7b2c3.qrk.localhost:443" },
    });
    const response = proxy(request);
    const destination = new URL(response.headers.get("x-middleware-rewrite"));
    expect(destination.pathname).toBe("/published/morgs32-a7b2c3/about/team");
    expect(destination.search).toBe("?from=link");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("rejects malformed public labels and keeps infrastructure paths on their existing route", () => {
    vi.stubEnv("NODE_ENV", "development");
    const invalid = new NextRequest("https://qrk.localhost/", {
      headers: { host: "invalid.qrk.localhost" },
    });
    expect(proxy(invalid).status).toBe(404);
    const api = new NextRequest("https://qrk.localhost/api/rpc", {
      headers: { host: "site-user.qrk.localhost" },
    });
    expect(proxy(api).headers.get("x-middleware-next")).toBe("1");
  });

  it("routes file-like Page paths on Site hosts without intercepting base-host assets", () => {
    expect(
      unstable_doesMiddlewareMatch({
        config,
        nextConfig: {},
        url: "/about.html",
        headers: { host: "morgs32-a7b2c3.qrk.localhost" },
      }),
    ).toBe(true);
    expect(
      unstable_doesMiddlewareMatch({
        config,
        nextConfig: {},
        url: "/about.html",
        headers: { host: "qrk.localhost" },
      }),
    ).toBe(false);
  });
});
