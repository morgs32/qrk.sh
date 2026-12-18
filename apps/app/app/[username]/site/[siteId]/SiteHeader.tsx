"use client";

import type { IInferModelRow } from "@zerospin/core/models/types";
import { useLiveQuery, useSession } from "@zerospin/react";
import { siteV1 } from "@qrk.sh/zerospin/src/aggregates/user/models/site/SiteV1";
import { cn } from "cn";
import { PreviewSection } from "../../../../components/PagePreview/PreviewSection";
import { userSessionDefinition } from "@/zerospin/userSessionDefinition";

export function SiteHeader(props: { siteId: IInferModelRow<typeof siteV1>["id"] }) {
  const { siteId } = props;
  const session = useSession(userSessionDefinition);
  const { data: site } = useLiveQuery({
    session,
    key: siteId,
    query: (db, id) => db.findFirstOrThrow(db.models.site, { where: { id: { eq: id } } }),
  });
  return (
    <PreviewSection className={cn("z-50 shrink-0", site.stickyNavbar && "sticky top-12")}>
      <header className="flex h-16 items-center justify-between border-b border-border bg-background px-4 @min-[720px]:px-6">
        <span className="text-sm font-medium">{site.name}</span>
      </header>
    </PreviewSection>
  );
}
