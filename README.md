# qrk.sh

QRK is a responsive site builder. A creator edits one Page at four widths.
Visitors see published Page content with the Site's current settings.

## From sign-in to a published Page

1. [Web](apps/web/README.md) handles Clerk sign-in. `/replace` sends the creator
   to `/me` on [App](apps/app/README.md). App opens the User Aggregate for the
   Clerk subject and a separate Users Service session for the QRK username.
2. Once the creator has a username, the dashboard stages `createSite`, then
   `createPage` for the index Page at `/`. These are separate commands.
   [Domains assigns a stable address](apps/zerospin/README.md#site-addresses)
   asynchronously. A Site can exist while its address is still pending.
3. App owns the editor. [Bricks](apps/app/modules/README.md) owns the modules,
   their commands, and shared model declarations. A Brick holds content shared
   across widths. Each of the Page's four Walls arranges its own Placements
   of those Bricks. [Editing one width](apps/app/README.md#wall-editing)
   can change a Placement without changing the shared content.
4. [Publication](apps/zerospin/README.md#publication) captures saved Pages
   as immutable snapshots. The [local Web reader](apps/web/README.md#wall-viewer)
   follows the current published pointer. The [API Worker](apps/api/README.md)
   checks access to each creator file separately. Unpublishing preserves
   the Site address, snapshots and stored bytes.

## Zerospin packages

QRK installs exact `@zerospin/*@1.0.0-alpha.21` packages from public npm.
The published CLI discovers the named System and owner release exports.
Direct Drizzle dependencies use the same upstream `drizzle-orm@1.0.0-rc.6` as
Zerospin. The workspace pins Effect to `4.0.2` and uses the framework’s
SQL.js runtime.

Run the [authored backend tests](./AGENTS.md#testing-and-checks) with
`pnpm nx run @qrk.sh/zerospin:test`.

The installed SDK supplies guidance for authoring, testing and evolving a System.
The browser and React packages supply session ownership and React integration skills. Intent `0.5.5` is pinned in this workspace; the
root permission policy enables those packages and the managed `AGENTS.md` block
discovers the available guidance.
After a dependency upgrade, use `pnpm exec intent install` to refresh guidance.
Inspect available skills with `pnpm exec intent list` and load task guidance with
`pnpm exec intent load '@zerospin/sdk#zerospin-author-feature'` (or another listed
SDK skill ID). Skill content follows the installed package version.

The frontends have separate framework owners:

- `apps/web` uses Next.js App Router at `qrk.sh` and owns the public homepage at `/` and the `/sign-in`, `/sign-up`, `/replace`, and `/ordered-outline` routes.
- `apps/app` uses TanStack Start in SPA mode at `app.qrk.sh` and owns dashboards at `/:username` and site workspaces under `/:username/site`.
- `apps/bricks` provides the `@qrk.sh/bricks` workspace package and runs the dedicated Brick Storybook.

## Tech Stack

- [TanStack Start 1.169.3](https://tanstack.com/start/latest) and [TanStack Router 1.170.45](https://tanstack.com/router/latest) for App
- [Next.js 16.3.4](https://nextjs.org/) with App Router for Web
- Vite Plus `1.0.0` for App and the App/Web Storybooks
- [React 19](https://react.dev/)
- [Tailwind 4](https://tailwindcss.com/) for styling
- [shadcn/ui](https://ui.shadcn.com/) for the design system

## Getting Started

### Prerequisites

- Node.js 24 or later (required by Portless)
- pnpm `10.33.0`, as pinned by the root `packageManager`

### Installation

1. Install dependencies from the workspace root.

   ```sh
   pnpm install --frozen-lockfile
   ```

2. Configure [Web’s local System connection](apps/web/README.md#wall-viewer).
   If an existing System history uses the old storage layout, follow the
   [side-by-side startup instructions](apps/zerospin/README.md#keep-an-older-local-history).
   For a new or compatible history, start the development servers through Portless.

   ```bash
   pnpm dev
   ```

3. Open [https://qrk.localhost/](https://qrk.localhost/).

Configure the API Worker's private `CREATOR_FILES` binding, `ZEROSPIN_SYSTEM_URL`
and matching server-only `ZEROSPIN_SECRET_KEY` for [creator uploads](apps/zerospin/README.md#creator-files).
Keep local storage intact when starting or upgrading. The
[local V1 reboot](apps/zerospin/README.md#local-v1-reboot) requires separate approval.

The root `portless.json` uses Portless's native monorepo discovery with the
`dev:app` script. It starts Web, App, Admin, API, Zerospin, and Bricks Storybook.
Package-level `portless` metadata owns the app hostnames. App and Web Storybook
start separately and register their hostnames through Portless while they run.
Portless selects an unused internal frontend port. API and Zerospin keep ports
8787 and 8788. Nx development targets have no startup dependencies.

| App      | Development URL                                           | Direct fallback port |
| -------- | --------------------------------------------------------- | -------------------- |
| Web      | [qrk.localhost](https://qrk.localhost/)                   | 10000                |
| App      | [app.qrk.localhost](https://app.qrk.localhost/)           | 10001                |
| App Storybook | [storybook.app.qrk.localhost](https://storybook.app.qrk.localhost/) | 10020 |
| Web Storybook | [storybook.web.qrk.localhost](https://storybook.web.qrk.localhost/) | 10022 |
| Bricks Storybook | [bricks.qrk.localhost](https://bricks.qrk.localhost/) | 10024 |
| Admin    | [admin.qrk.localhost](https://admin.qrk.localhost/)       | 10002                |
| API      | [api.qrk.localhost](https://api.qrk.localhost/)           | 8787                 |
| Zerospin | [zerospin.qrk.localhost](https://zerospin.qrk.localhost/) | 8788                 |

Admin displays system diagrams from metadata projected at startup/build time; restart or rebuild Admin after declaration changes. It runs locally without authentication.

Web has no `web.` prefix. Sign in through Web. `/replace` redirects to `https://app.qrk.localhost/me`. App is served
directly on its own hostname. The trusted HTTPS wildcard proxy on port 443 is
shared with other projects. The root command pins HTTPS on port 443 and
auto-starts that listener if needed; an explicit start uses
`pnpm exec portless proxy start --port 443 --https --wildcard`. Portless's first
HTTPS setup trusts its local CA; binding port 443 may prompt for administrator
authentication. Inspect registrations with
`pnpm run list`. App routes belong to their processes and are removed
when `pnpm dev` stops; leave the shared proxy and other projects' routes running.

Use `pnpm dev` for the complete HTTPS setup. To start one app through Portless,
run `pnpm --dir apps/<app> dev`; this starts only that app. Its `dev:app` script
runs the underlying HTTP server directly when needed. Frontend scripts honor
`PORT`.

App serves its routes, worker and WASM assets from its own origin through
Portless. Browser state stays with the origin that created it. Changing
origins does not transfer drafts or pending commands. See
[App sessions](apps/app/README.md#sessions) and [offline recovery](apps/app/README.md#offline-loading-and-updates).

Hosts compile shared module definitions directly from `@qrk.sh/bricks` source.
Storybook uses its own Vite configuration without the Start server plugin.
App bundles installed Zerospin packages with
`ssr.noExternal` so their extensionless ESM imports resolve through Vite.

The `api` Worker runs on port 8787 with an automatically allocated inspector
port, and Zerospin runs on port 8788. API
owns module RPCs, Clerk-authenticated uploads, and asset serving. See
[API's README](apps/api/README.md) for bindings and private provider settings. Set
`NEXT_PUBLIC_API_URL=https://api.qrk.localhost` and
`NEXT_PUBLIC_ZEROSPIN_SYSTEM_URL=https://zerospin.qrk.localhost` in
`apps/app/.env.local`. Worker authorized-party settings use
`https://app.qrk.localhost`, matching App's browser origin. New public
asset URLs under `/assets` are separate from creator files served at `/files/:fileId`.
App's optional `NEXT_PUBLIC_WEB_ORIGIN` defaults to `https://qrk.localhost`
in development and `https://qrk.sh` in production. Its authentication links use
that absolute Web origin, including when App is opened on its own hostname.
Web's optional `NEXT_PUBLIC_APP_ORIGIN` defaults to
`https://app.qrk.localhost` in development and `https://app.qrk.sh` in
production. Web permits this exact redirect origin for the App handoff. Explicit App return URLs survive the Web
sign-in flow. App enables Clerk satellite synchronization only in development;
production uses the shared `qrk.sh` Clerk domain without the development satellite.
App's development and static-preview RPC proxies use the server-only
`APP_WORKER_ORIGIN` override, defaulting to `http://127.0.0.1:8787`.
`NEXT_PUBLIC_API_URL` remains the browser's HTTPS API origin; local Node proxy
requests do not depend on trusting Portless's TLS certificate.

To start just Bricks Storybook:

```bash
pnpm bricks
```

Open [Bricks Storybook](https://bricks.qrk.localhost/). The Brick stories
compare JSX with JSON Render at four widths and put Configure and Generate Spec
in the right sidebar. Live generation, lookup, and upload use the API Worker
through Storybook's same-origin proxies. Build the Bricks package's standalone
Storybook with `pnpm nx run @qrk.sh/bricks:build-storybook`. See the
[Modules README](apps/app/modules/README.md) for the Mapbox setting and
server-only `API_WORKER_ORIGIN` override.

`pnpm app:storybook` starts App Storybook at
[storybook.app.qrk.localhost](https://storybook.app.qrk.localhost/).

`pnpm web:storybook` starts Web Storybook at
[storybook.web.qrk.localhost](https://storybook.web.qrk.localhost/).

CI runs each Storybook's interactive stories in headless Chrome using Bun 1.3.12.
The runner reads the built index and checks each story tagged `play-fn` for a
successful finish. When a story inherits `play` through a spread, also declare
`play: Original.play` so Storybook indexes the interaction.

To check a built Storybook locally, stop its dev server first and use its usual
Portless route. For example, run these commands from the repository root for App.

```bash
pnpm nx run @qrk.sh/app:build-storybook
PORTLESS_PORT=443 PORTLESS_HTTPS=1 PORTLESS_WILDCARD=1 pnpm exec portless storybook.app.qrk --app-port 10020 bun apps/testStorybook.mjs apps/app/storybook-static
```

To run only App through Portless:

```bash
pnpm --dir apps/app dev
```

This does not start Web, API, or Zerospin; use root `pnpm dev` for the full stack.

### Production output and local preview

Web retains `pnpm nx run @qrk.sh/web:build` and
`pnpm nx run @qrk.sh/web:start`. App's `pnpm nx run @qrk.sh/app:build`
writes static output to `apps/app/dist/client`, including `index.html` as
the SPA shell. Run `pnpm nx run @qrk.sh/app:preview` for its local static
preview on port 10010 (`PORT` overrides it). Web
production startup defaults to port 10011. The separate preview configuration has no Start server
plugin. Open App's own hostname; Web remains available for authentication.

App Storybook includes the Brick previews alongside editor stories. See
[Modules README](apps/app/modules/README.md) for the backend-origin setting. API
retains the existing R2 buckets; previously saved absolute URLs using port 4101
need their origin updated separately.

## CI checks

[CI](.github/workflows/ci.yml) runs Node tests under `apps/api`,
`apps/bricks/src/zerospin/wall` and `apps/web/dev`. The same glob excludes
those files from the Bricks and Web Vitest run. Use `.spec.mjs` or `.test.mjs`
for new siblings. The Zerospin Nx test target typechecks and runs
`.spec.ts` and `.test.ts` files anywhere under `apps/zerospin/test`.

API and Scraper generate Worker declarations from each project's
`wrangler.jsonc` and tracked `.dev.vars.example`. Add new secret names with
placeholder values there. Keep real values in the ignored `.dev.vars`.
After changing bindings or upgrading Wrangler, run
`pnpm nx run-many -t types -p @qrk.sh/api @qrk.sh/scraper` and commit any
changed declarations. CI passes `-- --check` to the same targets before typechecking.

## Deployment

Web remains a Next.js deployment at `qrk.sh`; App's static TanStack Start SPA
targets `app.qrk.sh`. Route each hostname to its own Vercel project. Web
retains its public and authentication routes; it does not proxy App paths.

App's Vercel configuration serves `dist/client`, resolves assets and RPC
forwarding before falling back to `index.html` for application deep links.
The 2026-10-21 integer-V1 cutover deployed both existing frontend projects.
`app.qrk.sh` is attached to the existing App project, with a DNS-only Cloudflare
`A` record at `76.76.21.21`, automatic TTL and a Vercel-managed certificate.
Its root, sign-in, JavaScript, SharedWorker and SQLite WASM URLs returned HTTPS
200 with certificate validation. The existing `qrk-studio.vercel.app` alias remains.

Vercel hosts the frontends in the `morganatwork` team:

- Web: [qrk-web.vercel.app](https://qrk-web.vercel.app), project `qrk-web`, root `apps/web`.
- App: existing [qrk-studio.vercel.app](https://qrk-studio.vercel.app), project `qrk-studio`, root `apps/app`, static output `dist/client`.

The custom domain [qrk.sh](https://qrk.sh) is attached to `qrk-web`. Cloudflare
remains authoritative for DNS: its apex `CNAME` points to
`e9746fc558e89321.vercel-dns-017.com` with **DNS only** proxy status and automatic
TTL. Cloudflare flattens the apex alias; Vercel serves the site and manages HTTPS.

Web's optional `NEXT_PUBLIC_APP_ORIGIN`
defaults to `https://app.qrk.sh`; App's `NEXT_PUBLIC_WEB_ORIGIN` defaults
to `https://qrk.sh`. API CORS and both `qrk-api` and `qrk-zerospin`
`CLERK_AUTHORIZED_PARTY` bindings use exactly `https://app.qrk.sh`. The origin
cutover preserved every Durable Object namespace identity and all other protected
bindings. App's package build emits static output; Web's saved build command runs
its Nx `build` target and retains the Next build.

To deploy locally built output, use an isolated checkout copy containing the current source and installed
dependencies, excluding development `.env*` files. Keep traced Next dependencies
inside the copy; an external `.pnpm` symlink is rejected by prebuilt upload.
From that copy's monorepo root, pull production settings and values securely:

```sh
vercel pull --project qrk-studio --environment production --yes
```

With dependencies already installed, set `settings.installCommand` to `""` in
the copy's ignored `.vercel/project.json`, then run:

```sh
vercel build --prod --yes
vercel deploy --prebuilt --prod --yes
```

Repeat with `--project qrk-web` in the pull command. Always use `--prebuilt`;
hosted dependency installation is not configured.

When saving or restoring `.vercel` output, preserve symlinks (`cp -a` or
`shutil.copytree(..., symlinks=True)`). Web's Next shared function aliases must remain
links; dereferencing them creates duplicate functions and can exceed Vercel's
Hobby function limit. Build with the pulled production Clerk values and remove
the downloaded environment copy afterward. The 2026-10-21 deployments passed
public route and JavaScript/CSS checks; App's SharedWorker and SQLite WASM assets
also returned HTTP 200. These checks do not establish authenticated command execution.

The production Zerospin endpoint is `https://zerospin.qrk.sh`.
Check the deployed System and its accepted declarations separately from the
[local registry](apps/zerospin/src/system.ts). Local startup and harness tests
cannot establish production readiness.
Cloudflare routes `https://zerospin.qrk.sh` directly to this Worker as a
Custom Domain with managed DNS and HTTPS. The Worker's original
`https://qrk-zerospin.morganatwork.workers.dev` endpoint remains available.

The API is deployed as Cloudflare Worker `qrk-api` at
`https://api.qrk.sh`, a Custom Domain with managed DNS and HTTPS. App's production
`NEXT_PUBLIC_API_URL` uses that origin for uploads and `/rpc` forwarding.
New public asset URLs use `https://api.qrk.sh/assets`; the original
`https://qrk-api.morganatwork.workers.dev` endpoint remains available.
Production Clerk authentication, provider secrets, R2 bindings, and SQLite
Durable Object namespaces are configured. See [API bindings](apps/api/README.md).

### Production authentication

The existing **QRK.SH** Clerk application has a production instance for `qrk.sh`,
cloned from development with required, immutable usernames. Its Frontend API is
`https://clerk.qrk.sh`; its account portal is `https://accounts.qrk.sh`.
Production Paths use `/sign-in`, `/sign-up`, and `/` for home/sign-out; the
application retains `/replace` as its post-authentication destination.

Cloudflare has these additional DNS-only CNAME records:

| Host              | Target                              |
| ----------------- | ----------------------------------- |
| `clerk`           | `frontend-api.clerk.services`       |
| `accounts`        | `accounts.clerk.services`           |
| `clkmail`         | `mail.jilsy98ve8hd.clerk.services`  |
| `clk._domainkey`  | `dkim1.jilsy98ve8hd.clerk.services` |
| `clk2._domainkey` | `dkim2.jilsy98ve8hd.clerk.services` |

Clerk's production DNS, email configuration, and both certificates are verified.
Google OAuth uses the existing `qrksh-com` project and the
`QRK.SH Production (Clerk)` Web client, configured with JavaScript origin
`https://qrk.sh` and redirect URI `https://clerk.qrk.sh/v1/oauth_callback`.
Its credentials are saved in Clerk. The live `https://qrk.sh/sign-in` Google
redirect was verified against that client and callback with only `openid`,
email, and profile scopes; no Google account was selected or production user
created during verification.

Google's API Services User Data Policy was accepted with authorization, using
the approved support/contact email. Its OAuth app is **In production** with an
External audience. Branding uses homepage `https://qrk.sh`, privacy policy
`https://qrk.sh/privacy`, and terms `https://qrk.sh/terms`. The approved legal
pages are published and effective October 18, 2026, with links and a service
description on the homepage.

The legal pages, Google developer contact, and Clerk support email use
`me@morganatwork.com`. Google's restricted user-support dropdown retains
`morgan.intrator@gmail.com` with approval, because only that signed-in Google
account is available. Clerk's public display configuration also contains the
privacy and terms URLs; mandatory signup consent remains unchanged.

Both Vercel projects' production variables and live builds use production Clerk
keys. Their local prebuilt outputs passed and were deployed to production on
October 18, 2026. OAuth client secrets belong in Clerk; do not commit them or
put them in public frontend environment variables.
