"use client";

import { PublishableKey } from "@zerospin/core/services/PublishableKey";
import { ZerospinApiUrl } from "@zerospin/core/services/ZerospinApiUrl";
import * as Layer from "effect/Layer";
import * as Redacted from "effect/Redacted";

const systemUrl = process.env.NEXT_PUBLIC_ZEROSPIN_SYSTEM_URL;
const publishableKey = process.env.NEXT_PUBLIC_ZEROSPIN_PUBLISHABLE_KEY;
if (!systemUrl) throw new Error("NEXT_PUBLIC_ZEROSPIN_SYSTEM_URL is required for the app.");
if (!publishableKey)
  throw new Error("NEXT_PUBLIC_ZEROSPIN_PUBLISHABLE_KEY is required for the app.");

export const userApplicationLayer = Layer.mergeAll(
  Layer.succeed(ZerospinApiUrl, systemUrl),
  Layer.succeed(PublishableKey, Redacted.make(publishableKey)),
);
