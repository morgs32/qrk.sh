import { verifyToken } from "@clerk/nextjs/server";
import { makeSystemApi } from "@zerospin/sdk/server";
import { usersV1 } from "@qrk.sh/zerospin/src/services/users/usersV1";
import * as Effect from "effect/Effect";

export async function OPTIONS(request: Request) {
  const origin = request.headers.get("origin");
  const appOrigin = new URL(process.env.NEXT_PUBLIC_APP_ORIGIN ?? "https://app.qrk.localhost")
    .origin;
  if (origin !== appOrigin) return new Response(null, { status: 403 });
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": appOrigin,
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization",
      "Cache-Control": "no-store",
      Vary: "Origin",
    },
  });
}

export async function GET(request: Request) {
  const origin = request.headers.get("origin");
  const appOrigin = new URL(process.env.NEXT_PUBLIC_APP_ORIGIN ?? "https://app.qrk.localhost")
    .origin;
  if (origin !== null && origin !== appOrigin) return new Response(null, { status: 403 });
  const headers = {
    "Cache-Control": "no-store",
    Vary: "Origin",
    ...(origin === appOrigin ? { "Access-Control-Allow-Origin": appOrigin } : {}),
  };
  const authorization = request.headers.get("authorization");
  const match = authorization?.match(/^Bearer (\S+)$/i);
  if (match === undefined || match === null)
    return Response.json({ error: "Unauthorized" }, { status: 401, headers });
  const clerkSecret = process.env.CLERK_SECRET_KEY;
  if (!clerkSecret) throw new Error("Clerk authentication is not configured");
  let userId: string;
  try {
    const claims = await verifyToken(match[1], {
      secretKey: clerkSecret,
      authorizedParties: [appOrigin],
    });
    userId = claims.sub;
  } catch {
    return Response.json({ error: "Unauthorized" }, { status: 401, headers });
  }
  const username = new URL(request.url).searchParams.get("username");
  if (username === null || !/^[a-z0-9]{1,56}$/.test(username)) {
    return Response.json({ error: "Invalid username" }, { status: 400, headers });
  }
  const secret = process.env.ZEROSPIN_SECRET_KEY;
  const endpoint = process.env.ZEROSPIN_SYSTEM_URL;
  if (!secret || !endpoint) throw new Error("The Users System API is not configured");
  const api = makeSystemApi({ url: endpoint, secretKey: secret });
  const result = await Effect.runPromise(
    api.getServiceApi(usersV1).queries.isUsernameAvailable({ username, aggregateId: userId }),
  );
  if (result._tag === "Failure") throw new Error("The availability lookup failed");
  return Response.json({ available: result.success }, { headers });
}
