import { primitives } from "@zerospin/shapes";
import * as Schema from "effect/Schema";

import { defineComponentMetadata } from "./defineComponentMetadata";

const gap = primitives.json({ schema: Schema.Literals([2, 4]) });

const justifyContent = primitives.enum({
  values: ["flex-start", "flex-end", "center", "space-between", "space-around", "space-evenly"],
  nullable: true,
});

const alignItems = primitives.enum({
  values: ["flex-start", "flex-end", "center", "stretch", "baseline"],
  nullable: true,
});

const flexWrap = primitives.enum({
  values: ["nowrap", "wrap", "wrap-reverse"],
  nullable: true,
});

export const brickShellComponentMetadata = defineComponentMetadata({
  type: "BrickShell",
  propsShape: {},
  slots: ["default"],
  description:
    "Filling flex column that groups BrickBody then BrickFooter. BrickBody grows (flex-1); BrickFooter stays at the bottom. Travels with the brick so drag wrappers need not be the flex parent.",
});

export const brickBodyComponentMetadata = defineComponentMetadata({
  type: "BrickBody",
  propsShape: {},
  slots: ["default"],
  description:
    "Scrollable flex-1 band. Last child here still sits above BrickFooter. Put content here only when it should scroll with the body, not pin to the card bottom.",
});

export const brickFooterComponentMetadata = defineComponentMetadata({
  type: "BrickFooter",
  propsShape: {},
  slots: ["default"],
  description:
    "Pinned bottom band inside BrickShell. Put content here when the user asks for the bottom of the card. Accepts any children (identity, stats, or other leaves); not reserved for counts.",
});

export const columnComponentMetadata = defineComponentMetadata({
  type: "Column",
  propsShape: {
    gap,
    justifyContent,
    alignItems,
    flexWrap,
  },
  slots: ["default"],
  description:
    "Vertical flex stack. gap must be 2 or 4. Put inside BrickBody with gap 2 for lines stacked top-to-bottom.",
});

export const rowComponentMetadata = defineComponentMetadata({
  type: "Row",
  propsShape: {
    gap,
    justifyContent,
    alignItems,
    flexWrap,
    className: primitives.text({ nullable: true }),
  },
  slots: ["default"],
  description:
    'Horizontal flex cluster. gap must be 2 or 4. Put inside BrickFooter with gap 2, justifyContent "flex-end", and className "w-full" to pin counts to the right.',
});
