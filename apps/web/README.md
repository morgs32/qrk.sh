# Web

Web serves the site at <https://qrk.localhost/>.

## Identity

Web links creators to `/me` on App, which handles sign-in and sign-up.
A QRK username is a separate claim. Authenticated
`POST /api/usernames/assignment` accepts only `username`, resolves the
User through the Clerk subject and waits for `Users.assignUsername`.
A lost HTTP reply leaves the result uncertain. The endpoint does not
resubmit automatically. App reads the claim and failed attempts through
its owner-filtered Users session.

## Wall viewer

[The proxy](proxy.ts) rewrites local development GET and HEAD requests for
`https://<username>-<six-character-id>.qrk.localhost/` to the
[published Page route](app/published/%5Bhost%5D/%5B%5B...path%5D%5D/page.tsx).
The route is development-only. It checks the original host even when a
request arrives at the internal path. The index Page has a null slug.

[readPublishedPage](library/readPublishedPage.ts) looks up the reserved
label with `Domains.findDomain`, then calls `User.findPublishedPage` for a Site and Page with
the matching owner and path. It follows the current snapshot pointer and
rechecks those conditions on the snapshot read. If the pointer moved it
tries the Page lookup once more. A missing or unpublished route produces
404. Repeated changes, broken invariants and query failures propagate.

[PublishedWalls](library/PublishedWalls.tsx) renders all four Walls using
the snapshot's Brick state, Placement settings and frozen specs. Site name,
sticky navbar, Brick gap, card styling and light/dark favicons come from
current Site settings. [CSS](library/WallViewer.css) selects sm below 720px,
md from 720px, lg from 1080px and xl from 1440px. Below 360px, sm stacks
cells vertically and lets wide content scroll. Spotify and YouTube wait for
a visible container before mounting iframes. Map Place also waits for
viewport proximity before loading Mapbox.

The **Web / WallViewer / Published Snapshot** Storybook fixture renders an
ordered Wall from snapshot data. **Portfolio Snapshot** renders Behance and
Buy Me a Coffee through their module views using the fresh V1 snapshot schema.
`WallViewer` takes a breakpoint, the Site's Brick gap, and a callback that
renders each saved Brick and Placement. It produces HTML using the saved Row
sizing and alignment. The fixture supplies static Brick content.

For username availability, assignment, and published pages, set the following
server-only values in the ignored `apps/web/.env.local` for the local development System.

```dotenv
ZEROSPIN_SYSTEM_URL=https://zerospin.qrk.localhost
ZEROSPIN_SECRET_KEY=sk_dev
```

Never use a `NEXT_PUBLIC_` prefix for this administrative key.
Set `NEXT_PUBLIC_API_URL=https://api.qrk.localhost` in the same file for
published creator images and favicons. Web constructs anonymous `/files/:fileId`
URLs. The [API access check](../zerospin/README.md#creator-files) runs before streaming bytes.
Map Bricks use the existing public `NEXT_PUBLIC_MAPBOX_TOKEN`. The local
wildcard Portless proxy must be running; see the root README. These settings do
not configure production.

## Development

```sh
pnpm --filter @qrk.sh/web dev
```

## Portless

```sh
portless get qrk
```

## Build

```sh
pnpm --filter @qrk.sh/web build
```

## Start

```sh
pnpm --filter @qrk.sh/web start
```

Serves Next on `PORT` or `10011`.
