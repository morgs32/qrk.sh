import "server-only";

import { makeSystemApi } from "@zerospin/sdk/server";
import { userAggregateV1 } from "@qrk.sh/zerospin/src/fresh/userAggregateV1";
import { domainsV1 } from "@qrk.sh/zerospin/src/services/domains/domainsV1";
import * as Effect from "effect/Effect";

/*
 * Validate host and path before using the server credential. Resolve the
 * reserved address even after a username change. Both named queries require
 * the model versions used by this reader. Only route misses return null.
 */
export async function readPublishedPage(props: {
  host: string;
  requestHost: string | null;
  path: string[] | undefined;
}) {
  const { host, requestHost, path } = props;

  // The internal rewrite's label alone cannot establish which host was requested.
  const label = host.toLowerCase();
  if (
    host !== label ||
    requestHost?.toLowerCase().replace(/:\d+$/, "") !== `${label}.qrk.localhost` ||
    !/^[a-z0-9]{1,56}-[a-z0-9]{6}$/.test(label) ||
    path?.some(
      (segment) =>
        segment.length === 0 || segment === "." || segment === ".." || /[\\/]/.test(segment),
    )
  ) {
    return null;
  }
  const pageSlug = path === undefined || path.length === 0 ? null : path.join("/");
  const secret = process.env.ZEROSPIN_SECRET_KEY;
  const endpoint = process.env.ZEROSPIN_SYSTEM_URL;
  if (!secret || !endpoint) throw new Error("The published-page System API is not configured");

  const api = makeSystemApi({ url: endpoint, secretKey: secret });
  const domain = await Effect.runPromise(
    api.getServiceApi(domainsV1).queries.findDomain({
      hostname: label,
      domainVersion: domainsV1.models.domain.version,
    }),
  );
  if (domain._tag === "Failure") throw new Error("The domain lookup failed");
  const assignment = domain.success;
  if (assignment === null) return null;
  const { models } = userAggregateV1;
  const page = await Effect.runPromise(
    api.getAggregateApi(userAggregateV1, assignment.aggregateId).queries.findPublishedPage({
      ...assignment,
      hostname: label,
      pageSlug,
      models: {
        user: models.user.version,
        site: models.site.version,
        page: models.page.version,
        pageSnapshot: models.pageSnapshot.version,
      },
    }),
  );
  if (page._tag === "Failure") throw new Error("The published Page lookup failed");
  return page.success;
}
