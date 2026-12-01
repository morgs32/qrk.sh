import { RoutePattern } from "@remix-run/route-pattern";
import { makeDbConfig } from "@zerospin/core/drizzle/make/makeDbConfig/makeDbConfig";
import { ensureZerospinError, type IZerospinErrorJson } from "@zerospin/error";
import { makeRpcEnvelope, type IRpcEnvelope } from "@zerospin/logger";
import { makeTable, primitives } from "@zerospin/shapes";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as ManagedRuntime from "effect/ManagedRuntime";
import * as Schema from "effect/Schema";
import { identity } from "es-toolkit";
import { DurableObject } from "cloudflare:workers";
import { makeMigratableDORepo } from "@zerospin/system-worker/makeMigratableDORepo/makeMigratableDORepo";
import { makeMigratableDORepoConfig } from "@zerospin/system-worker/makeMigratableDORepo/makeMigratableDORepoConfig";

const managedRuntime = ManagedRuntime.make(Layer.empty);
const responses = makeTable({
  name: "responses",
  shape: {
    key: primitives.text({ unique: true }),
    payload: primitives.json({ schema: Schema.Json }),
  },
});

const backendRepo = makeMigratableDORepo(DurableObject<Cloudflare.Env>, {
  namespaceBinding: "BACKEND_REPO",
  runInvocation: identity,
  encodeRpcOutcome: makeRpcEnvelope,
  managedRuntime,
  migratableDORepoConfig: makeMigratableDORepoConfig({
    namePattern: RoutePattern.parse("/global"),
    keyCodec: Schema.Struct({}),
    dbConfig: makeDbConfig({ tables: { responses } }),
    migrations: [
      {
        id: 1,
        name: "create-responses",
        sql: ["CREATE TABLE responses (key TEXT NOT NULL UNIQUE, payload TEXT NOT NULL);"],
      },
    ],
  }),
});

export class BackendRepo extends backendRepo {
  storeResponse(props: {
    key: string;
    payload: unknown;
  }): Promise<IRpcEnvelope<void, IZerospinErrorJson>> {
    const { key, payload } = props;
    return managedRuntime.runPromise(
      Effect.gen({ self: this }, function* () {
        const json = yield* Schema.decodeUnknownEffect(Schema.Json)(payload);
        const row = yield* responses.encodeRow({ key, payload: json });
        yield* Effect.try({
          try: () => {
            this.db
              .insert(this.schema.responses)
              .values(row)
              .onConflictDoUpdate({
                target: this.schema.responses.key,
                set: { payload: row.payload },
              })
              .run();
          },
          catch: (error) => ensureZerospinError({ code: "backend-response-store-failed", error }),
        });
      }).pipe(
        Effect.mapError((error) =>
          ensureZerospinError({ code: "backend-response-store-failed", error }),
        ),
        (program) => makeRpcEnvelope(program),
      ),
    );
  }
}

declare global {
  namespace Cloudflare {
    interface IDORepoNamespaces {
      BACKEND_REPO: DurableObjectNamespace<BackendRepo>;
    }
  }
}
