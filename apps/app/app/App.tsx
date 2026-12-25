"use client";

import { useEffect, type ReactNode } from "react";
import { ClerkProvider } from "@clerk/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { MotionConfig } from "framer-motion";
import { Toaster } from "@/components/ui/sonner";
import { startupTiming } from "@/lib/startupTiming";
import { AppUpdatePrompt } from "./AppUpdatePrompt";

export default function App(props: { children: ReactNode }) {
  const { children } = props;
  useEffect(() => startupTiming.observeDocument(), []);
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  if (!publishableKey) throw new Error("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is required");
  const webOrigin = process.env.NEXT_PUBLIC_WEB_ORIGIN;
  if (!webOrigin) throw new Error("NEXT_PUBLIC_WEB_ORIGIN is required");
  return (
    <ClerkProvider
      publishableKey={publishableKey}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      afterSignOutUrl={new URL("/", webOrigin).href}
      signInFallbackRedirectUrl={"/me"}
      signUpFallbackRedirectUrl={"/me"}
      appearance={{
        elements: { userButtonPopoverActionButtonIcon: "!size-5" },
        variables: { fontSize: "1rem" },
      }}
    >
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
      <SpeedInsights />
      <Toaster />
      <AppUpdatePrompt />
    </ClerkProvider>
  );
}
