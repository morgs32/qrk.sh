import type { Spec } from "@json-render/core";
import { newSyncRpcSession } from "@zerospin/core/utils/getApi/newSyncRpcSession/newSyncRpcSession";
import { makeEffectSchema, type IInferDecodedRow, type IShape } from "@zerospin/shapes";
import * as Schema from "effect/Schema";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { collapseAllNested, defaultStyles, JsonView } from "react-json-view-lite";
import { SWRConfig } from "swr";

import { BrickWrapper } from "../src/components/BrickWrapper";
import { Input } from "../src/components/Input";
import { Alert, AlertDescription, AlertTitle } from "../src/components/alert";
import { Checkbox } from "../src/components/checkbox";
import { Button } from "@qrk.sh/bricks/components/button";
import { StudioSidebar } from "../src/components/StudioSidebar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../src/components/tabs";
import type { IModule } from "../src/modules/react/types";
import { resolveBrickLayout } from "../src/modules/freshLibrary";
import type { BricksApi } from "@qrk.sh/bricks/rpc";

const BREAKPOINTS = [
  { id: "sm", previewWidth: 360 },
  { id: "md", previewWidth: 720 },
  { id: "lg", previewWidth: 1080 },
  { id: "xl", previewWidth: 1440 },
];

export function BrickStory<STATE_SHAPE extends IShape>(props: {
  illustrationUrl: string;
  definition: { id: string; stateShape: STATE_SHAPE };
  view: IModule<string>;
  fixture?: "configured" | "unconfigured";
  renderSketch: (state: IInferDecodedRow<STATE_SHAPE>) => ReactNode;
}) {
  const { illustrationUrl, definition, view, fixture = "configured", renderSketch } = props;
  const { Form, Render } = view;
  const variant = view.variants.default;
  const [moduleState, setModuleState] = useState<unknown>(() =>
    fixture === "unconfigured" ? null : structuredClone(view.defaultState),
  );
  const [cardStyle, setCardStyle] = useState(false);
  const [generatePrompt, setGeneratePrompt] = useState("");
  const [generatedSpec, setGeneratedSpec] = useState<Spec>();
  const [isGeneratingSpec, setIsGeneratingSpec] = useState(false);
  const [generateError, setGenerateError] = useState<{ code?: string; message: string }>();
  const activeGeneration = useRef<AbortController | null>(null);
  const promptId = useId();
  const cardsId = useId();
  const preview = useRef<HTMLElement>(null);
  const placementState = view.defaultPlacementState;
  const spec = generatedSpec ?? resolveBrickLayout({
    moduleId: view.id,
    layoutId: "default",
    brickState: moduleState,
  });
  useEffect(() => () => activeGeneration.current?.abort(), []);

  const decodeState = Schema.decodeUnknownSync(
    Schema.toType(makeEffectSchema<STATE_SHAPE>(definition.stateShape)),
  );
  const brickState = moduleState === null ? null : decodeState(moduleState, { onExcessProperty: "ignore" });
  const canGenerate = view.canRenderSpec(brickState);
  const sketch = brickState === null ? null : renderSketch(brickState);

  async function uploadImage(file: File, options: { signal: AbortSignal }): Promise<string> {
    const { signal } = options;
    const body = new FormData();
    body.set("file", file);
    const response = await fetch("/image/upload", {
      method: "POST",
      body,
      signal,
    });
    const result: unknown = await response.json();
    if (!response.ok) {
      const error = Schema.decodeUnknownSync(
        Schema.Struct({ code: Schema.String, message: Schema.String }),
      )(result);
      throw new Error(error.message);
    }
    const uploaded = Schema.decodeUnknownSync(
      Schema.Struct({ key: Schema.String, url: Schema.String, contentType: Schema.String }),
    )(result);
    return uploaded.url;
  }

  return (
    <SWRConfig value={(config) => ({ ...config, uploadImage })}>
      <div className="qrk-bricks flex h-dvh bg-zinc-50 text-neutral-950">
        <main ref={preview} className="min-w-0 flex-1 overflow-y-auto">
          <header className="flex items-start justify-between gap-3 px-5 py-4">
            <img
              src={illustrationUrl}
              alt=""
              width={264}
              height={168}
              className="h-auto min-w-0 max-w-full"
            />
            <label htmlFor={cardsId} className="flex shrink-0 items-center gap-2 text-sm">
              <Checkbox id={cardsId} checked={cardStyle} onCheckedChange={setCardStyle} />
              Cards
            </label>
          </header>
          {BREAKPOINTS.map((entry) => {
            const previewWidth = Math.min(variant.defaultWidth, entry.previewWidth);
            const specPreview = <Render layoutId="default" brickState={moduleState} placementState={placementState} spec={spec} />;
            return (
              <section
                key={entry.id}
                aria-label={entry.id}
                className="border-t border-neutral-200 py-4"
              >
                <h2 className="px-5 font-mono text-xs font-semibold">
                  {entry.id} · {entry.previewWidth}px
                </h2>
                <div className="overflow-x-auto px-5 pt-3 pb-2">
                  <div className="flex w-max items-start gap-4">
                    {[
                      { label: "JSX sketch", content: sketch ?? specPreview },
                      { label: "JSON Render", content: specPreview },
                    ].map(({ label, content }) => (
                      <div
                        key={label}
                        className="shrink-0"
                        style={{ width: previewWidth, minWidth: variant.minWidth }}
                      >
                        <h3 className="mb-2 font-mono text-xs text-neutral-600">{label}</h3>
                        <BrickWrapper className={cardStyle ? "brick-surface-card" : undefined}>
                          {content}
                        </BrickWrapper>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            );
          })}
        </main>
        <Tabs defaultValue={Form === undefined ? "generate" : "configure"} className="contents">
          <StudioSidebar
            label="Brick preview tools"
            header={
              <TabsList aria-label="Preview tools" variant="line" activateOnFocus>
                {Form === undefined ? null : <TabsTrigger value="configure">Configure</TabsTrigger>}
                <TabsTrigger value="generate">Generate Spec</TabsTrigger>
              </TabsList>
            }
          >
            {Form === undefined ? null : (
              <TabsContent value="configure" className="mt-0">
                <Form
                  state={moduleState}
                  previewWidth={BREAKPOINTS[0].previewWidth}
                  measureFrame={(selector) => {
                    const frame = preview.current?.querySelector(selector);
                    if (frame === undefined || frame === null) return;
                    const { width, height } = frame.getBoundingClientRect();
                    return width > 0 && height > 0 ? width / height : undefined;
                  }}
                  onSave={(state) => {
                    activeGeneration.current?.abort();
                    setModuleState(state);
                    return { _tag: "Success", success: undefined };
                  }}
                />
              </TabsContent>
            )}
            <TabsContent value="generate" keepMounted className="mt-0">
              <form
                autoComplete="off"
                className="flex max-w-3xl flex-col gap-2"
                onSubmit={async (event) => {
                  event.preventDefault();
                  if (!canGenerate || activeGeneration.current !== null) return;
                  const request = new AbortController();
                  activeGeneration.current = request;
                  setIsGeneratingSpec(true);
                  setGenerateError(undefined);
                  try {
                    using api = newSyncRpcSession<BricksApi>("/rpc");
                    const close = () => api[Symbol.dispose]();
                    request.signal.addEventListener("abort", close, { once: true });
                    try {
                      const result = await api.generateSpec(
                        definition.id,
                        generatePrompt,
                        { brickState, placementState },
                        spec,
                      );
                      if (request.signal.aborted) return;
                      if (result._tag === "Left") setGenerateError(result.left);
                      else setGeneratedSpec(result.right);
                    } finally {
                      request.signal.removeEventListener("abort", close);
                    }
                  } catch (cause) {
                    if (!request.signal.aborted) {
                      setGenerateError({
                        message: cause instanceof Error ? cause.message : String(cause),
                      });
                    }
                  } finally {
                    if (activeGeneration.current === request) {
                      activeGeneration.current = null;
                      setIsGeneratingSpec(false);
                    }
                  }
                }}
              >
                <label className="text-sm font-medium" htmlFor={promptId}>
                  Prompt
                </label>
                <Input
                  id={promptId}
                  name="prompt"
                  value={generatePrompt}
                  onChange={(event) => setGeneratePrompt(event.target.value)}
                />
                <div className="flex flex-wrap gap-2">
                  <Button disabled={!canGenerate || isGeneratingSpec} type="submit">
                    Generate
                  </Button>
                  {isGeneratingSpec ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        const request = activeGeneration.current;
                        activeGeneration.current = null;
                        request?.abort();
                        setIsGeneratingSpec(false);
                      }}
                    >
                      Cancel
                    </Button>
                  ) : null}
                  <Button
                    disabled={isGeneratingSpec || generatedSpec === undefined}
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setGeneratedSpec(undefined);
                      setGenerateError(undefined);
                    }}
                  >
                    Reset to default
                  </Button>
                </div>
                {!canGenerate && <p>Add content to preview a generated layout</p>}
              </form>
              {isGeneratingSpec ? <p role="status">Generating spec…</p> : null}
              {generateError === undefined ? null : (
                <Alert variant="destructive" className="mt-2">
                  {generateError.code === undefined ? null : (
                    <AlertTitle className="font-mono">{generateError.code}</AlertTitle>
                  )}
                  <AlertDescription>{generateError.message}</AlertDescription>
                </Alert>
              )}
              {generatedSpec === undefined ? null : (
                <div className="mt-4 overflow-auto bg-white">
                  <JsonView
                    shouldExpandNode={collapseAllNested}
                    data={generatedSpec}
                    style={{ ...defaultStyles, container: "bg-white" }}
                  />
                </div>
              )}
            </TabsContent>
          </StudioSidebar>
        </Tabs>
      </div>
    </SWRConfig>
  );
}
