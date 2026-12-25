"use client";

import { RedirectToSignIn, useAuth, useUser } from "@clerk/react";
import { ZerospinError } from "@zerospin/error";
import {
  ConnectedUserProvider,
  clearConnectedUser,
  SessionProvider,
  SessionReady,
  useConnectedAggregateSession,
  useConnectedServiceSession,
  useLiveQuery,
  useSession,
} from "@zerospin/react";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import { useEffect, type ReactNode } from "react";
import { toast } from "sonner";
import AppError from "@/app/error";
import { getClerkToken } from "@/lib/getClerkToken";
import { startupTiming } from "@/lib/startupTiming";
import usersWorkerUrl from "@/zerospin/users.node.worker?sharedworker&url";
import { usersSessionDefinition } from "@/zerospin/usersSessionDefinition";
import workerUrl from "@/zerospin/node.worker?sharedworker&url";
import { userApplicationLayer } from "@/zerospin/userApplicationLayer";
import { userSessionDefinition } from "@/zerospin/userSessionDefinition";

export default function UserLayout(props: { children: ReactNode }) {
  const { children } = props;
  const { isLoaded, user } = useUser();
  const { getToken } = useAuth();
  useEffect(() => startupTiming.mountUserLayout(), []);
  useEffect(() => {
    if (!isLoaded) return;
    startupTiming.clerkReady(Boolean(user));
    if (!user) void clearConnectedUser().catch(error => toast.error(String(error)));
  }, [isLoaded, user]);
  if (!isLoaded) return null;
  if (!user) return <RedirectToSignIn redirectUrl={window.location.href} />;
  const getCredentials = Effect.fn("App.getCredentials")(function* () {
    const acquisition = startupTiming.credentialsStarted();
    const credentials = Effect.gen(function* () {
      const sessionToken = yield* getClerkToken({ getToken });
      if (sessionToken === null) {
        return yield* new ZerospinError({
          code: "user-session-token-unavailable",
          message: "The Clerk session token could not be loaded",
        });
      }
      return { sessionToken };
    });
    if (!import.meta.env.DEV) return yield* credentials;
    return yield* credentials.pipe(
      Effect.withSpan("app.credentials.acquire"),
      Effect.onExit((exit) =>
        Effect.sync(() => {
          startupTiming.credentialsCompleted({
            acquisition,
            outcome: Exit.isSuccess(exit)
              ? "ready"
              : Cause.hasInterruptsOnly(exit.cause)
                ? "cancelled"
                : "failed",
            ...(Exit.isFailure(exit) ? { error: Cause.squash(exit.cause) } : {}),
          });
        }),
      ),
    );
  });
  return (
    <ConnectedUserProvider auth={{ userId: user.id, getCredentials }}>
      <UserSessions aggregateId={user.id}>{children}</UserSessions>
    </ConnectedUserProvider>
  );
}

function UserSessions(props: { aggregateId: string; children: ReactNode }) {
  const { aggregateId, children } = props;
  const session = useConnectedAggregateSession(userSessionDefinition, {
    sharedWorkerUrl: workerUrl,
    layer: userApplicationLayer,
    aggregateId,
  }, { onFailure: error => toast.error(error.message) });
  const usersSession = useConnectedServiceSession(usersSessionDefinition, {
    sharedWorkerUrl: usersWorkerUrl,
    layer: userApplicationLayer,
  }, { onFailure: error => toast.error(error.message) });
  const error = session.error ?? usersSession.error;
  if (error) return <UserStartupFailure error={error} retry={() => window.location.reload()} />;
  return (
    <SessionProvider session={session}>
      <SessionReady
        definition={userSessionDefinition}
      >
        <UserSessionReadiness />
        <SessionProvider session={usersSession}>
          <SessionReady
            definition={usersSessionDefinition}
          >
            {children}
          </SessionReady>
        </SessionProvider>
      </SessionReady>
    </SessionProvider>
  );
}

function UserSessionReadiness() {
  const session = useSession(userSessionDefinition);
  useLiveQuery({
    session,
    query: (db) => {
      const state = session.store.getState();
      if (state.initialized === null) throw new Error("Your session is not ready");
      return db.findFirstOrThrow(db.models.user, {
        where: { clerkUserId: { eq: state.initialized.claims.clerkUserId } },
      });
    },
  });
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const observe = () => {
      const state = session.store.getState();
      startupTiming.observeSession({ session, ...state });
    };
    observe();
    return session.store.subscribe(observe);
  }, [session]);
  return null;
}

function UserStartupFailure(props: { error: unknown; retry: () => void }) {
  const { error, retry } = props;
  useEffect(() => startupTiming.failed(error), [error]);
  return <AppError error={error} retry={retry} />;
}
