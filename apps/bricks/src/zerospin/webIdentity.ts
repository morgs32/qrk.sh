import { makeIdentity, primitives } from "@zerospin/sdk";

export const webIdentity = makeIdentity({ clerkUserId: primitives.text() });
