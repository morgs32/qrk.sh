import { useLiveQuery, useSession } from "@zerospin/react";
import { makeIdSchema } from "@zerospin/sdk/browser";
import * as Schema from "effect/Schema";
import { siteV1 } from "@qrk.sh/zerospin/src/aggregates/user/models/site/SiteV1";

import { SiteSettings } from "@/app/[username]/site/[siteId]/page/[pageId]/SiteSettings/SiteSettings";
import NotFound from "@/app/not-found";
import { useValidatedParams } from "@/hooks/useValidatedParams";
import { userSessionDefinition } from "@/zerospin/userSessionDefinition";

const ParamsSchema = Schema.Struct({ siteId: makeIdSchema(siteV1) });

export default function Page() {
  const { siteId } = useValidatedParams(ParamsSchema);
  const session = useSession(userSessionDefinition);
  const { data: site } = useLiveQuery({
    session,
    key: siteId,
    query: (db, id) => db.findFirst(db.models.site, { where: { id: { eq: id } } }),
  });
  if (site === undefined) return <NotFound />;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <SiteSettings
        key={site.id}
        site={{
          id: site.id,
          hostname: site.hostname,
          name: site.name ?? "",
          description: site.description ?? "",
          logoUrl: site.logoUrl ?? "",
          faviconLightUrl: site.faviconLightUrl ?? "",
          faviconDarkUrl: site.faviconDarkUrl ?? "",
          cardStyle: site.cardStyle,
          brickGap: site.brickGap,
          stickyNavbar: site.stickyNavbar,
          isPublished: site.isPublished,
        }}
      />
    </div>
  );
}
