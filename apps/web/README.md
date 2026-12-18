# Web

Web serves the site at <https://qrk.localhost/>.

## Wall viewer

The **Web / WallViewer / Published Snapshot** Storybook fixture renders an
ordered Wall from snapshot data. **Portfolio Snapshot** renders Behance and
Buy Me a Coffee through their module views using the fresh V1 snapshot schema.
`WallViewer` takes a breakpoint, the Site's Brick gap, and a callback that
renders each saved Brick and Placement. It produces HTML using the saved Row
sizing and alignment. The fixture supplies static Brick content.

In local development, a published Site is available at
`https://<username>-<six-character-id>.qrk.localhost/`, with its published Page
paths after the host. The server resolves the saved hostname through Domains and
reads published snapshots and public Site settings from the registered User V1
release. Site or Page unpublication makes the page unavailable once that
release has materialized the command.

For username availability, assignment, and published pages, set the following
server-only values in the ignored `apps/web/.env.local` for the local development System.

```dotenv
ZEROSPIN_SYSTEM_URL=https://zerospin.qrk.localhost
ZEROSPIN_SECRET_KEY=sk_dev
```

Never use a `NEXT_PUBLIC_` prefix for this administrative key.
Set `NEXT_PUBLIC_API_URL=https://api.qrk.localhost` in the same file for
published creator images and favicons. Web constructs anonymous `/files/:fileId`
URLs; the API Worker checks current publication before reading the private bucket.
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

Username assignment uses authenticated `POST /api/usernames/assignment`. The endpoint resolves the caller's User from the verified Clerk subject and awaits `Users.assignUsername`; its request body contains only `username`. Claims and failed-attempt history belong to the Users Service, and the App reads them through an owner-filtered Service session. A lost HTTP response leaves the command outcome uncertain; the endpoint does not automatically submit another command.
