"use client";

import { makeIdSchema } from "@zerospin/sdk/browser";
import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { pageV1 } from "@qrk.sh/zerospin/src/aggregates/user/models/page/PageV1";
import { siteV1 } from "@qrk.sh/zerospin/src/aggregates/user/models/site/SiteV1";
import { useLiveQuery, useSession } from "@zerospin/react";
import * as Schema from "effect/Schema";
import { useContext } from "react";

import { BREAKPOINTS, PREVIEW_BORDER_WIDTH } from "../../../../../../lib/breakpoints";
import { BrowserChrome } from "../../../../../../components/PagePreview/BrowserChrome";
import { WallEditor } from "../../../../../../components/WallEditor/WallEditor";
import { useValidatedParams } from "@/hooks/useValidatedParams";
import { userSessionDefinition } from "@/zerospin/userSessionDefinition";
import { SiteHeader } from "../../SiteHeader";
import { BrickAutosaveContext } from "./BrickAutosaveContext";

export function PagePreview(props: { breakpoint: (typeof BREAKPOINTS)[number] }) {
  const { breakpoint } = props;
  const autosave = useContext(BrickAutosaveContext);
  if (autosave === null) throw new Error("Brick autosave requires the Page layout");
  const { registerBrickFlush, flushBrick } = autosave;
  const navigate = useNavigate();
  const { brickId: selectedBrickId } = useParams({ strict: false });
  const { selected } = useSearch({ from: "/$username/site/$siteId/page/$pageId" });
  const session = useSession(userSessionDefinition);
  const params = useValidatedParams(
    Schema.Struct({
      username: Schema.String,
      siteId: makeIdSchema(siteV1),
      pageId: makeIdSchema(pageV1),
    }),
  );
  const { siteId, pageId } = params;
  const { data: wall } = useLiveQuery({
    session,
    key: { siteId, pageId, breakpoint: breakpoint.id },
    query: (db, { siteId, pageId, breakpoint }) =>
      db.findFirstOrThrow(db.models.wall, {
        where: {
          pageId: { eq: pageId },
          breakpoint: { eq: breakpoint },
          page: { siteId: { eq: siteId } },
        },
      }),
  });

  const previewStyle = {
    "--wall-preview-width": `${breakpoint.previewWidth}px`,
    "--wall-preview-border-width": `${PREVIEW_BORDER_WIDTH}px`,
    width: breakpoint.previewWidth + 2 * PREVIEW_BORDER_WIDTH,
  };

  return (
    <div
      className="wall-preview-frame relative isolate mx-auto flex flex-col"
      style={previewStyle}
      data-breakpoint={breakpoint.id}
      role="region"
      aria-label={`${breakpoint.id} page preview`}
    >
      <BrowserChrome breakpoint={breakpoint.id} />
      <SiteHeader siteId={siteId} />
      <WallEditor
        key={wall.id}
        wallId={wall.id}
        selectedBrickId={selectedBrickId}
        selectedWallId={selectedBrickId === undefined ? selected : undefined}
        onSelectWallItem={(id) => {
          if (selectedBrickId === undefined && selected === id) return;
          const search = { breakpoint: breakpoint.id, selected: id };
          if (selectedBrickId !== undefined) {
            void navigate({
              to: "/$username/site/$siteId/page/$pageId",
              params,
              search,
              resetScroll: false,
            });
            return;
          }
          void navigate({ to: ".", search, resetScroll: false });
        }}
        registerBrickFlush={registerBrickFlush}
        flushBrick={flushBrick}
        onBrickDeleted={(brickId) => {
          if (selectedBrickId !== brickId) return;
          void navigate({
            to: "/$username/site/$siteId/page/$pageId",
            params,
            search: { breakpoint: breakpoint.id },
            resetScroll: false,
          });
        }}
        onEditBrick={(brickId) => {
          if (selectedBrickId === brickId) return;
          void navigate({
            to: "/$username/site/$siteId/page/$pageId/brick/$brickId",
            params: { ...params, brickId },
            search: (previous) => ({
              ...previous,
              breakpoint: breakpoint.id,
              selected: undefined,
            }),
            resetScroll: false,
          });
        }}
      />
    </div>
  );
}
