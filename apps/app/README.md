# App

App serves the editor at <https://app.qrk.localhost/>.

## Sessions

The `/$username` route mounts [UserLayout](app/%5Busername%5D/layout.tsx).
The route segment can be `me`. Only Clerk supplies the authenticated subject.
`ConnectedUserProvider` supplies that subject and a token callback to both
managed sessions.

| Session | SharedWorker | Responsibility |
| --- | --- | --- |
| [User V1, web V1](zerospin/userSessionDefinition.ts) | [node.worker.ts](zerospin/node.worker.ts) | The creator's Aggregate, addressed by Clerk ID, including Sites, Pages and editor commands |
| [Users V1, web V1](zerospin/usersSessionDefinition.ts) | [users.node.worker.ts](zerospin/users.node.worker.ts) | The creator's QRK username claim and failed attempts, read only |

Each worker loads the same definition as its tab and the installed SQLite WASM.
`SessionProvider` exposes each handle and `SessionReady` gates its readers.
The Aggregate must contain the authenticated User. A missing row is a startup
error. A missing username claim is normal and disables Create site. A missing
Page can be a route miss. The hooks report nonterminal failures by toast.
Retry after a terminal startup failure reloads the document.

## Editor navigation

The username and Page layouts stay mounted across sidebar routes. The route
selects the open panel. The site navbar uses 16px side padding in the sm
preview and 24px from the md preview upward, based on the preview container's
720px threshold. The space around the preview frame is 32px at `sm`, 40px
at `md`, 60px at `lg` and 80px at `xl`.

The Page settings and Site settings sidebars are 300px wide. The Bricks and
Edit brick sidebars are 300px wide for the `sm` preview and half the authored
preview width for `md`, `lg`, and `xl` (360px, 540px, and 720px). At Tailwind
`lg` and wider the sidebar sits beside the preview. Below `lg`, it overlays
the right edge at up to 75% of the viewport width.
The exposed Wall remains interactive. At `lg` and wider, the sidebar header
shows the current section name. Below `lg`, the Page controls dropdown opens
Bricks, Page settings, and Site settings. Selecting a sidebar-backed Brick opens
Edit brick. A Row, Stack or inline Brick can instead be selected by ID in
the URL. **Selected** means a persistent outline. **Active** means DOM focus.
Clicking in an Article can select it while keeping its editor in the Wall.
Selecting text or using a nested link leaves that interaction alone.

The Bricks pane keeps its line-style category tabs visible above the scrolling
previews. All is selected initially; categories without matching Bricks are
hidden. Arrow keys move between tabs and select the focused category.
Multi-preview rows use Motion+ Carousel for dragging, wheel and keyboard
navigation. Previews overlap, tilt, and scale based on their position, with a
shadow beneath each preview. Reduced motion keeps previews flat.

Close and Escape keep the current breakpoint. Open menus, popovers, dialogs,
and Article body text selection consume Escape first. When Escape dismisses the
sidebar from an inline Article field, it blurs the field and deselects the Brick.
Settings and manual Brick editors provide Save and Cancel inside their forms.
Exit sits at the left edge of the editor navbar, with the breakpoint tabs in
the center. The breakpoint tabs use the small 28px size; Page controls use the
default 36px size. Arrow keys move focus between tabs, and Enter or Space
selects a breakpoint or Page section. Changing the preview width keeps the
current sidebar section open.
The floating Page tabs stay visible on desktop while the sidebar is open and
highlight the current section. Edit brick leaves the tabs unselected. Below
`lg`, the tabs hide while the sidebar is open and return when it closes.

For unpublished Sites, the editor navbar shows [Publish](app/%5Busername%5D/site/%5BsiteId%5D/page/%5BpageId%5D/PublishSiteDialog.tsx)
beside the account menu. The button uses 28px height and 8px horizontal padding.
For published Sites, the [sidebar](app/%5Busername%5D/site/%5BsiteId%5D/page/%5BpageId%5D/%28sidebar%29/layout.tsx)
offers Publish for an unpublished Page or a saved change to a published Page.
Its comparison ignores legacy Row widths. Both paths flush inline editors
before staging the [publication command](../zerospin/README.md#publication).
Site settings shows the Danger Zone only while the Site is published.

## Wall editing

A Page has four independent Walls. The `breakpoint` search parameter selects
sm (360px), md (720px), lg (1080px) or xl (1440px). With no valid choice,
[useBreakpointGuard](app/%5Busername%5D/site/%5BsiteId%5D/page/%5BpageId%5D/useBreakpointGuard.ts)
picks the widest frame that fits with its borders and gutters, falling back
to sm. A narrow pane scrolls without changing the chosen width. [PagePreview](app/%5Busername%5D/site/%5BsiteId%5D/page/%5BpageId%5D/PagePreview.tsx)
queries the Wall for this Site, Page and breakpoint. [WallEditor](components/WallEditor/WallEditor.tsx)
reads its Placements and Bricks. [makeWallLayoutView](components/WallEditor/makeWallLayoutView.ts)
resolves the IDs in `Wall.layout` in array order.

A Section is a horizontal band of named Stacks. Each Stack holds vertical
Rows. Each Row lists the Placements that appear side by side. Keeping those
nodes in one tree avoids deep joins and sibling renumbering. A Placement is
a separate record linking one Brick to one Wall. A unique Wall/Brick pair
prevents duplicate appearances. Commands must check references within the
tree because database foreign keys cannot validate its arrays. A missing
Placement is an error.

### Adding and moving Bricks

1. Choose a layout in the Bricks sidebar and configure its preview. The
   [module](modules/README.md#insertion-and-placement) supplies a complete
   draft. A copy drag opens a temporary shadow. On a compatible Row the
   middle half joins it and the outer quarters create a Row above or below.
   An empty Wall accepts a first Section, Stack and Row.
2. For a saved Brick, drag the grip. The source stays in place and a line
   marks the target. Dropping within 8px of the top or bottom of a
   compatible Row creates a new Row. The rest reorders or joins. Incompatible Rows split at the midpoint
   for either gesture. Empty Rows accept a Placement and empty Stacks can
   receive their first Row.
3. A drop passes stable IDs such as `beforePlacementId` or `beforeRowId`.
   Null appends. The module adds a new Brick across all Walls. A grip move
   stages `movePlacementToRow` or `movePlacementToNewRow` within this Wall,
   preserving Placement identity, weight and settings. Canceled and unchanged
   moves stage nothing. Stale targets can still fail command validation.
4. [Layout operations](../bricks/src/zerospin/wall/wallLayout.ts) prune the
   emptied source path and preserve unrelated empty containers. Deleting a
   Brick removes its Placements across **all** Walls.
5. The Stack menu stages `insertStack` on the left or right, or `deleteStack`.
   Deleting a Stack can remove its contents at this width alone or every
   width. Bricks with no remaining Placements are deleted. When the dialog
   closes, focus returns to the trigger if it survives and to the Wall
   otherwise.

### Fit and resize

[Wall sizing](../bricks/src/zerospin/wall/wallSizing.ts) reserves each Stack's
widest Row of minimum widths, with a floor of 160px plus a gap. Each cell
contributes two half-gap insets. The Section can use the Wall width plus one
gap because the outer insets fall outside the content. A Section that cannot
fit blocks the edit. A variable-height Brick (`defaultHeight: null`) needs a
Row of its own even if there is space.

Stacks share width by saved weights, defaulting to equal shares. New Stacks
take the destination's mean weight. Moving between Sections also takes the
new mean. Reordering within one Section preserves the weight.

A Row uses each Placement's preferred pixel width, initially its module
default. `setRowAlignment` places the group at the left, center or right
when there is room. Both Stack and Row allocation pin items at their
minimums and redistribute the rest when constrained. All cells in a Row
share a height. A saved minimum height replaces automatic preferred height.
Module minimums and taller content can still increase it.

[useWallResize](components/WallEditor/useWallResize.ts) captures the pointer
and previews locally after 3px. Readouts round rendered surfaces for display.
On release the editor retains fractional values and skips changes within
0.5px. A Brick divider saves all measured Row widths with `setRowWidthWeights`.
A Stack divider submits the adjacent pair via `setStackWidthWeights` only
if the weights reproduce the preview. The bottom grip saves `setRowMinHeight`.
Double-click or double-tap restores automatic height. Escape, lost capture,
blur or a change that invalidates the measured layout cancels the draft.

## Development

The editor connects to the local Zerospin instance with its development
publishable key, `pk_dev`. Clerk supplies the signed-in creator’s token through
`ConnectedUserProvider` for both the User Aggregate and Users Service sessions.

```sh
pnpm --filter @qrk.sh/app dev
```

## Portless

```sh
portless get app.qrk
```

## Build

```sh
pnpm --filter @qrk.sh/app build
```

## Preview

```sh
pnpm --filter @qrk.sh/app preview
```

Serves the Vite preview on `PORT` or `10010`.

## Startup timing

Frontend timing is active with the currently installed Zerospin release.
The managed session hook receives the bundler SharedWorker URL as `sharedWorkerUrl`;
Zerospin owns worker creation. Native session/SharedWorker phase instrumentation,
early failed-session inspection and session-startup correlation still require
activating native diagnostics for development builds. The hook observes nonterminal
failures before initialization; ready-only session diagnostics read retained startup
telemetry beneath `SessionReady`, and terminal startup errors use its error view.

Development builds emit native Effect logs for `navigation.html`,
`navigation.dom`, `navigation.first-contentful-paint`, `clerk.ready`,
`credentials.acquire`, `session.ready`, and `dashboard.commit`. Filter the
browser console for `App startup`; the same records appear in the session's
Zerospin DevTools when that release registers the session. Earlier frontend records are
merged into that collector without printing them again.

Each attempt emits one `App startup summary` with `ready`, `failed`, or
`cancelled`, phase durations, a document `navigationId`, a fresh frontend
`startupId`, and the session's `sessionStartupId` when native diagnostics are available. Join the last
field to the native session and SharedWorker traces. Records contain fixed
phase names, timings and error codes; credentials and user/model contents are
excluded. `dashboard.commit` follows the initial user query and measures React
commit, not paint. Missing user content is a failed startup.

HTML, DOM and first-contentful-paint timings use retained browser Performance
entries from document navigation. The first attempt includes time before the
application module was evaluated; subsequent attempts measure their own start.
Frontend and worker durations use their own clocks; compare durations and
correlation IDs, never subtract raw `performance.now()` values across them.

When comparing manual runs, label the run explicitly:

- Restarted development server with retained caches.
- Cleared development caches (only when deliberately requested).
- Fresh browser context.
- Warm reload.

Do not clear existing browser data or caches to collect these timings. A reused
SharedWorker Node will report reuse after native diagnostics are activated; it cannot recreate an earlier cold trace.
Production builds leave startup diagnostics disabled.

## Offline loading and updates

Production builds prepare the App shell, route chunks, SharedWorker, SQLite WASM,
fonts and static assets with a service worker. Successfully visited Clerk SDK
scripts are cached separately; authentication API responses and domain RPC
responses are not resource-cached. No installation manifest is generated. Start
writes the SPA shell after its environment builds, so `qrk-offline-output` runs
Workbox generation after that shell exists. Development builds do not register
the service worker. The development server serves a retirement worker at `/sw.js`
so an existing production registration can stop serving its cached shell. It
claims existing clients and unregisters without reloading them or clearing data.
Its retained asset fallback still serves exact old `/assets/` URLs; subsequent
document navigation uses the network. Production preview serves the real worker.

Online navigations fetch the document first so Vercel Routing Middleware can
verify Clerk on protected pages before the shell rewrite. The worker serves the
precached shell if the document fetch fails and continues to cache immutable
build assets. Auth responses and request-specific HTML stay out of Cache Storage.
Configure the App deployment's server-only `CLERK_SECRET_KEY` and its
`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_APP_ORIGIN`, and
`NEXT_PUBLIC_WEB_ORIGIN`. Keep the App origin and Web's allowed post-sign-in
redirect origins aligned, including for previews. See the
[Workbox navigation rule](vite.config.ts).

An offline shell alone cannot open the editor. [UserLayout](app/%5Busername%5D/layout.tsx)
waits for Clerk to supply a user and gives both sessions an online credential
callback. The current layout has no explicit offline identity selection.
Do not assume a cold offline visit can resume a previous editor. A ready
Aggregate session can stage edits during a disconnection. Delivery requires
authentication on reconnect.

[AppUpdatePrompt](app/AppUpdatePrompt.tsx) offers Reload and Later when a
build finishes downloading. Later leaves the current Page usable and cancels
any pending reload approval. Reload activates the waiting build. Unsaved
forms and active uploads use the browser's native leave/stay confirmation. Staying keeps the current document and update
notification usable. Saving or canceling the draft removes its warning. The
warning does not wait for pending commands to execute remotely. Registration,
normal browser checks and visible-tab focus/online checks discover updates without
a polling timer or push service. An idle tab is not guaranteed immediate notice.

Zerospin owns command recovery and supported Node storage upgrades across an
ordinary reload independently of Vite PWA. Commands already retained by the Node
or successfully persisted in the tab journal survive supported runtime updates
with the same authored binding. Journal writes remain best effort; this does not
promise recovery of memory-only work after a failed storage write. A compatible
layout reopens normally. A supported SQL upgrade drains its retained old-format
commands and commits forward schema changes before session readiness. QRK adds
no command flush or shutdown protocol to the update button.

Local verification uses the existing `app.qrk.localhost` origin, the documented Web
`__dev` sign-in handoff and the production preview. Do not substitute another
origin to obtain an empty cache. The resource cache is separate from Zerospin
IndexedDB/SQLite state; do not delete domain storage to clear an application build.

[Sign out](app/%5Busername%5D/AccountMenu.tsx) awaits `clearConnectedUser()`
before Clerk sign-out. This invalidates remembered session access across the
origin. It does not erase the saved models.

Each production build has a separate Workbox resource cache. `offline-cache.js`
serves immutable old `/assets/` chunks to tabs still running an earlier build.
It matches the exact asset URL while ignoring `Vary` headers, because native
module requests can send a different `Origin` header from precache requests.
When only one controlled App tab remains, it reports its entry-module URL; if
that module belongs to the active build and no build is installing/waiting, the
worker removes old App precaches. Multiple tabs conservatively retain old builds
until that single-current-tab condition holds. Clerk's static cache and domain
storage are outside this cleanup. This avoids forcing a tab that chose Later to
reload when another tab accepts an update. GenerateSW's `cacheId` and imported
script integration are documented in [Workbox's build options](https://developer.chrome.com/docs/workbox/modules/workbox-build).
