import { Empty } from "../../components/empty";
import type { IResult } from "@zerospin/error";
import type { ComponentType, ReactNode, SVGProps } from "react";

import type { Spec } from "@json-render/core";
import {
  ActionProvider,
  Renderer,
  StateProvider,
  VisibilityProvider,
  type ComponentRegistry,
} from "@json-render/react";
import { makeEffectSchema, type IInferDecodedRow, type IShape } from "@zerospin/shapes";
import * as Schema from "effect/Schema";
import { mapValues } from "es-toolkit";
import type { makeModuleVersion } from "../../definition/makeModuleVersion";
import type { IModule, IModuleBrickDef } from "./types";
import type { categories } from "./categories";

/** Compose shared variant sizing with JSON Render and module-owned editing UI. */
export function makeModuleView<
  MODULE extends {
    id: string;
    abbreviation: string;
    label: string;
    description: string;
    defaultSpec: Spec;
    stateShape: IShape;
    hasPlaceholder: boolean;
    variants: ReturnType<typeof makeModuleVersion>["variants"];
  },
>(
  module: MODULE,
  view: {
    categoryIds: readonly (typeof categories)[number]["id"][];
    defaultState: IInferDecodedRow<MODULE["stateShape"]>;
    previewStates?: Record<string, IInferDecodedRow<MODULE["stateShape"]>>;
    initialDraft?: IInferDecodedRow<MODULE["stateShape"]> | "preview";
    inline?: boolean;
    defaultPlacementState: unknown;
    add: IModule<string>["add"];
    update: IModule<string>["update"];
    form?: (props: {
      state: IInferDecodedRow<MODULE["stateShape"]> | null;
      onSave: (state: IInferDecodedRow<MODULE["stateShape"]>) => IResult<unknown, { message: string }>;
      onDraftChange?: (draft: { state: unknown; pending: boolean; valid: boolean }) => void;
      previewWidth?: number;
      measureFrame?: (selector: string) => number | undefined;
    }) => ReactNode;
    LineIcon: ComponentType<SVGProps<SVGSVGElement>>;
    variants: {
      default: {
        placeholder?: () => ReactNode;
        preview?: (props: {
          state: IInferDecodedRow<MODULE["stateShape"]>;
          setState: (state: IInferDecodedRow<MODULE["stateShape"]>) => void;
          isActive: boolean;
          children: ReactNode;
        }) => ReactNode;
        registry: ComponentRegistry;
      };
    };
  },
) {
  const { defaultSpec, ...moduleFields } = module;
  const decodeState = Schema.decodeUnknownSync(
    Schema.toType(makeEffectSchema<MODULE["stateShape"]>(module.stateShape)),
  );
  const defaultState = decodeState(view.defaultState, { onExcessProperty: "ignore" });
  const def: IModuleBrickDef<MODULE["id"]> = { moduleId: module.id, state: defaultState };
  const EditorForm = view.form;
  const variants = mapValues(view.variants, (variant, variantId) => {
    if (module.hasPlaceholder !== (variant.placeholder !== undefined)) {
      throw new Error(
        `makeModuleView: ${JSON.stringify(module.id)} placeholder must match its declaration`,
      );
    }
    const PreviewComponent = variant.preview;
    return {
      ...module.variants[variantId],
      placeholder: variant.placeholder,
      preview:
        PreviewComponent === undefined
          ? undefined
          : function Preview(props: {
              state: unknown;
              setState: (state: unknown) => void;
              isActive: boolean;
              children: ReactNode;
            }) {
              const { state, setState, isActive, children } = props;
              return (
                <PreviewComponent
                  state={decodeState(state, { onExcessProperty: "ignore" })}
                  setState={setState}
                  isActive={isActive}
                >
                  {children}
                </PreviewComponent>
              );
            },
      spec: defaultSpec,
      registry: variant.registry,
    };
  });

  function Form(props: Parameters<NonNullable<IModule<string>["Form"]>>[0]) {
    const { state, onSave, onDraftChange, previewWidth, measureFrame } = props;
    if (EditorForm === undefined) return null;
    const decoded = state === null ? null : decodeState(state, { onExcessProperty: "ignore" });
    return (
      <EditorForm
        state={decoded}
        onSave={(next) => {
          const result = onSave(next);
          onDraftChange?.({ state: next, pending: false, valid: result._tag !== "Failure" });
          return result;
        }}
        onDraftChange={onDraftChange}
        previewWidth={previewWidth}
        measureFrame={measureFrame}
      />
    );
  }

  function canRenderSpec(brickState: Readonly<Record<string, unknown>> | null) {
    return brickState !== null && brickState.data !== null;
  }

  function Render(props: Parameters<IModule<string>["Render"]>[0]) {
    const { brickState, placementState, spec } = props;
    const variant = variants.default;
    if (brickState === null) {
      const Placeholder = variant.placeholder;
      if (Placeholder === undefined) throw new Error(`${module.id} requires configured state`);
      return <Placeholder />;
    }
    const decoded = decodeState(brickState, { onExcessProperty: "ignore" });
    if (!canRenderSpec(decoded))
      return (
        <Empty role="status" className="items-start gap-0 p-0 text-left">
          <p>This brick has no saved content.</p>
        </Empty>
      );
    return (
      <StateProvider initialState={{ brickState: decoded, placementState }}>
        <VisibilityProvider>
          <ActionProvider handlers={{}}>
            <Renderer spec={spec} registry={variant.registry} />
          </ActionProvider>
        </VisibilityProvider>
      </StateProvider>
    );
  }

  return {
    ...moduleFields,
    categoryIds: view.categoryIds,
    LineIcon: view.LineIcon,
    stateShape: module.stateShape,
    defaultState,
    previewStates: view.previewStates === undefined
      ? undefined
      : mapValues(view.previewStates, (state) => decodeState(state, { onExcessProperty: "ignore" })),
    initialDraft: view.initialDraft ?? null,
    inline: view.inline ?? false,
    defaultPlacementState: view.defaultPlacementState,
    add: view.add,
    update: view.update,
    def,
    variants,
    canRenderSpec,
    ...(EditorForm === undefined ? {} : { Form }),
    Render,
  };
}
