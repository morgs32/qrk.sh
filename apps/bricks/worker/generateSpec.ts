import {
  applySpecStreamPatch,
  buildUserPrompt,
  evaluateStaticSpec,
  isNonEmptySpec,
  parseSpecStreamLine,
  type Spec,
  type StaticEvalIssue,
} from "@json-render/core";
import { makeCatalogFromComponentMetadata } from "@qrk.sh/bricks/definition/makeCatalogFromComponentMetadata";
import { makeModuleSpecDocumentSchema } from "@qrk.sh/bricks/definition/makeModuleSpecDocumentSchema";
import { backendLibrary } from "@qrk.sh/bricks/modules/backendLibrary";
import type { IRpcEither } from "@qrk.sh/bricks/rpc/types";
import { makeEffectSchema } from "@zerospin/shapes";
import * as Schema from "effect/Schema";
import * as SchemaIssue from "effect/SchemaIssue";
import { mapValues } from "es-toolkit";
import { z } from "zod";

const GENERATE_MODEL = "gpt-5.6-luna";
const formatIssue = SchemaIssue.makeFormatterStandardSchemaV1();
const decodePatch = Schema.decodeUnknownResult(Schema.Union([
  Schema.Struct({ op: Schema.Literals(["add", "replace", "test"]), path: Schema.String, value: Schema.Unknown }),
  Schema.Struct({ op: Schema.Literals(["move", "copy"]), path: Schema.String, from: Schema.String }),
  Schema.Struct({ op: Schema.Literal("remove"), path: Schema.String }),
]));
const catalogs = mapValues(backendLibrary, (module) => ({
  authoring: makeCatalogFromComponentMetadata(module.componentMetadata),
  document: Schema.decodeUnknownResult(makeModuleSpecDocumentSchema(module.componentMetadata)),
  concrete: {
    data: {
      components: mapValues(module.componentMetadata, (metadata) => {
        // Use the same strict, decoded props contract as the React registry.
        const decodeProps = Schema.decodeUnknownResult(Schema.toType(makeEffectSchema(metadata.propsShape)), {
          onExcessProperty: "error",
        });
        return {
          slots: metadata.slots,
          props: z.record(z.string(), z.unknown()).superRefine((values, ctx) => {
            const decoded = decodeProps(values);
            if (decoded._tag === "Failure") {
              const [detail] = formatIssue(decoded.failure.issue).issues;
              ctx.addIssue({
                code: "custom",
                path: detail.path?.map((part) => typeof part === "object" ? part.key : part),
                message: detail.message,
              });
            }
          }),
        };
      }),
    },
  },
}));

function backendEntryForModuleId(moduleId: string) {
  if (Object.hasOwn(backendLibrary, moduleId)) {
    return backendLibrary[moduleId as keyof typeof backendLibrary];
  }
  return undefined;
}

function makeInitialState(state: unknown): Record<string, unknown> {
  if (state !== null && typeof state === "object" && !Array.isArray(state)) {
    return mapValues(state, (value) => value);
  }
  return { value: state };
}

function contentFromChatCompletion(body: unknown): string {
  if (body === null || typeof body !== "object" || !("choices" in body)) {
    throw new Error("OpenAI returned no choices");
  }
  const choices = body.choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new Error("OpenAI returned no choices");
  }
  const first = choices[0];
  if (first === null || typeof first !== "object" || !("message" in first)) {
    throw new Error("OpenAI returned no message content");
  }
  if (!("finish_reason" in first) || first.finish_reason !== "stop") {
    throw new Error("OpenAI did not finish generating the spec");
  }
  const message = first.message;
  if (message === null || typeof message !== "object" || !("content" in message)) {
    throw new Error("OpenAI returned no message content");
  }
  if ("refusal" in message && message.refusal !== null && message.refusal !== undefined) {
    throw new Error("OpenAI refused to generate the spec");
  }
  if (
    "tool_calls" in message &&
    Array.isArray(message.tool_calls) &&
    message.tool_calls.length > 0
  ) {
    throw new Error("OpenAI returned an unexpected tool call");
  }
  if (typeof message.content !== "string") {
    throw new Error("OpenAI returned no message content");
  }
  // A completed empty patch stream is a no-op; the resulting spec is still validated below.
  return message.content;
}

function specFromModelText(text: string, currentSpec: Spec | null): unknown {
  const trimmed = text.trim();
  const fenceMatch = /^```(?:jsonl?|spec)?\s*([\s\S]*?)```$/.exec(trimmed);
  const body = fenceMatch === null ? trimmed : fenceMatch[1].trim();
  try {
    const parsed: unknown = JSON.parse(body);
    if (parsed === null || typeof parsed !== "object" || !("op" in parsed)) {
      return parsed;
    }
  } catch {
    // Standalone catalog prompts ask for JSONL patches.
  }
  const candidate = currentSpec === null ? {} : { ...structuredClone(currentSpec) };
  for (const [index, line] of body.split("\n").entries()) {
    if (!line.trim()) continue;
    const patch = decodePatch(parseSpecStreamLine(line));
    if (patch._tag === "Failure") throw new Error(`Expected a JSON patch on line ${index + 1}.`);
    applySpecStreamPatch(candidate, patch.success);
  }
  return candidate;
}

export async function generateSpec(props: {
  env: Env;
  moduleId: string;
  prompt: string;
  state: unknown;
  currentSpec: Spec | null;
}): Promise<IRpcEither<Spec>> {
  const { env, moduleId, prompt, state, currentSpec } = props;
  const trimmedPrompt = prompt.trim();
  if (trimmedPrompt === "") {
    return {
      _tag: "Left",
      left: {
        code: "invalid-generate-request",
        message: "Prompt is required.",
      },
    };
  }

  const entry = backendEntryForModuleId(moduleId);
  if (entry === undefined) {
    return {
      _tag: "Left",
      left: {
        code: "catalog-unavailable",
        message: `No json-render catalog for module ${JSON.stringify(moduleId)}.`,
      },
    };
  }

  const apiKey = env.OPENAI_API_KEY;
  if (typeof apiKey !== "string" || apiKey.trim() === "") {
    return {
      _tag: "Left",
      left: {
        code: "provider-configuration-error",
        message: "OPENAI_API_KEY is not configured.",
      },
    };
  }

  if (currentSpec !== null && !isNonEmptySpec(currentSpec)) {
    return {
      _tag: "Left",
      left: {
        code: "invalid-generate-request",
        message: "currentSpec must be a non-empty spec or null.",
      },
    };
  }

  const catalog = catalogs[entry.id];

  try {
    const namespacedState =
      state !== null &&
      typeof state === "object" &&
      "brickState" in state &&
      "placementState" in state;
    const previewState = makeInitialState(state);
    const system = `${catalog.authoring.prompt({ mode: "standalone" })}\nFor component props, use literal values or a whole-prop {"$state": "/path"} lookup into the supplied preview data.${
      namespacedState
        ? "\nBind Brick content under /brickState and Placement settings under /placementState. Ignore any older state paths in component descriptions."
        : ""
    }`;
    const user = buildUserPrompt({
      prompt: trimmedPrompt,
      state: previewState,
      currentSpec,
    });
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: GENERATE_MODEL,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    const responseBody: unknown = await response.json();
    if (!response.ok) {
      const errorMessage =
        responseBody !== null &&
        typeof responseBody === "object" &&
        "error" in responseBody &&
        responseBody.error !== null &&
        typeof responseBody.error === "object" &&
        "message" in responseBody.error &&
        typeof responseBody.error.message === "string"
          ? responseBody.error.message
          : `OpenAI HTTP ${response.status}`;
      return {
        _tag: "Left",
        left: {
          code: "generate-failed",
          message: errorMessage,
          retryable: response.status >= 500,
        },
      };
    }
    const content = contentFromChatCompletion(responseBody);
    let spec: unknown;
    try {
      spec = specFromModelText(content, currentSpec);
    } catch (cause) {
      return {
        _tag: "Left",
        left: { code: "invalid-generated-spec", message: cause instanceof Error ? cause.message : String(cause) },
      };
    }
    const validated = catalog.document(spec, { onExcessProperty: "error" });
    if (validated._tag === "Failure") {
      const [detail] = formatIssue(validated.failure.issue).issues;
      const [section, elementKey, ...field] = detail.path ?? [];
      const type = section === "elements" && typeof elementKey === "string" && isNonEmptySpec(spec)
        ? spec.elements[elementKey]?.type : undefined;
      return {
        _tag: "Left",
        left: {
          code: "invalid-generated-spec",
          message: typeof type === "string" && typeof elementKey === "string"
            ? `${elementKey} (${type}).${field.join(".")}: ${detail.message}`
            : validated.failure.message,
        },
      };
    }
    const { root, elements } = validated.success;
    const evaluated = evaluateStaticSpec({ root, elements }, {
      state: previewState,
      catalog: catalog.concrete,
      clientFeatures: "strip",
    });
    let issue: StaticEvalIssue | undefined;
    if (evaluated.status === "fatal") {
      issue = evaluated.issue;
    } else if (evaluated.root) {
      const nodes = [evaluated.root];
      for (const node of nodes) {
        if (node.status === "error") {
          issue = node.issue;
          break;
        }
        nodes.push(...(node.children ?? []), ...Object.values(node.slots ?? {}).flat());
      }
    }
    if (issue) {
      const { cause, elementKey, elementType, message } = issue;
      const detail = cause instanceof z.ZodError ? cause.issues[0] : undefined;
      const element = elementType ? `${elementKey} (${elementType})` : elementKey;
      const path = [element, ...(detail?.path ?? [])].filter((part) => part !== undefined).join(".");
      const reason = detail?.message ?? message;
      return {
        _tag: "Left",
        left: { code: "invalid-generated-spec", message: path ? `${path}: ${reason}` : reason },
      };
    }
    return { _tag: "Right", right: validated.success };
  } catch (cause) {
    return {
      _tag: "Left",
      left: {
        code: "generate-failed",
        message: cause instanceof Error ? cause.message : String(cause),
        retryable: true,
      },
    };
  }
}
