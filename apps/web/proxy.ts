import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export default function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (
    process.env.NODE_ENV === "development" &&
    (request.method === "GET" || request.method === "HEAD") &&
    !/^\/(?:api|trpc|rpc)(?:\/|$)/.test(pathname)
  ) {
    const hostname = (request.headers.get("host") ?? "").toLowerCase().replace(/:\d+$/, "");
    const suffix = ".qrk.localhost";
    if (hostname.endsWith(suffix)) {
      const label = hostname.slice(0, -suffix.length);
      if (
        !label.includes(".") &&
        !["admin", "app", "api", "bricks", "zerospin", "studio", "storybook"].includes(label)
      ) {
        if (!/^[a-z0-9]{1,56}-[a-z0-9]{6}$/.test(label)) {
          return new NextResponse("Not found", { status: 404 });
        }
        const destination = request.nextUrl.clone();
        destination.pathname = `/published/${label}${pathname === "/" ? "" : pathname}`;
        const response = NextResponse.rewrite(destination);
        response.headers.set("Cache-Control", "no-store");
        return response;
      }
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    // Published Page paths can legitimately end in a file-like suffix.
    {
      source: "/((?!_next|assets/).*)",
      has: [
        { type: "header", key: "host", value: "[^. :]+\\.qrk\\.localhost(?::[0-9]+)?" },
      ],
    },
  ],
};
