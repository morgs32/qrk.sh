# Modules

[`@qrk.sh/bricks`](../../bricks/package.json) owns Brick definitions, React
registries, commands, forms, stories and shared rendering code. App registers
the views in [modulesHash](modulesHash.ts) and wraps
[Link](link/linkView.tsx) in an editor trigger. The API Worker mounts
[`BricksApi`](../../bricks/worker/BricksApi.ts) at its root and owns uploads and
asset serving. The RPC target and its providers live in Bricks. Clients get its
declaration from the type-only `@qrk.sh/bricks/rpc` export.

## Development and configuration

Run root `pnpm dev` and open [Bricks Storybook](https://bricks.qrk.localhost/).
`pnpm nx run @qrk.sh/app:storybook` starts the separate App Storybook.

Bricks Storybook reads local settings from `apps/bricks/.env.local`:

1. `PUBLIC_MAPBOX_TOKEN` configures Map Place previews and falls back to the App setting.
2. `API_WORKER_ORIGIN` overrides the server-side API proxy destination, defaulting
   to `http://127.0.0.1:8787`.

App development, App static preview, and both Storybooks proxy same-origin
`/rpc` to `/` on the API Worker. App production uses the same rewrite through
Vercel. Both Storybooks also proxy `/upload`, `/image/upload`, and `/assets` and
load the shared Brick styles. Provider secrets stay in `apps/api/.env.local`.

## Insertion and placement

1. `ModuleFilmstrip` groups previews by category. Selecting one opens
   [ModuleConfiguration](../app/%5Busername%5D/site/%5BsiteId%5D/page/%5BpageId%5D/Modules/ModuleConfiguration.tsx)
   with the module's initial draft. The example and draft can differ.
   Text and Article start blank. Swatch and Icon captures the current preview.
   Round Image starts with Round checked.
2. A preview becomes draggable when the form has no pending or invalid input
   and the draft passes the module's complete-state schema. The drag carries
   the module ID, layout ID and a copy of the state. [WallEditor](../components/WallEditor/WallEditor.tsx)
   supplies the Page ID and an eligible target. The source decodes
   them before passing the draft to `brickModule.add`.
3. For example, [Link's actions](../../bricks/src/modules/link/commands/brickActions.ts)
   allocate a Brick ID and call `stageAggregateSessionCommand` with
   `contractName: "addLinkBrick"`. Local success returns to the catalog.
   Cancellation or refusal leaves the configuration open. A later refusal
   can roll back the optimistic change.
4. [AddLinkBrickV1](../../bricks/src/modules/link/commands/AddLinkBrickV1.ts)
   records the Brick and calls [insertBrickInWall](../../bricks/src/zerospin/wall/insertBrickInWall.ts).
   The command checks current ownership, Page limits, anchors, Row sharing
   and fit. It uses the requested position on the active Wall. Other Walls
   append a Row to the last Stack, creating missing parents or trying a new
   Section if necessary. The Brick, four Placements and four layout edits
   succeed or fail together.
5. `Brick.state` holds shared content. Each [Placement](../../bricks/src/zerospin/models/placement/PlacementV1.ts)
   holds `wallId`, `brickId`, `layoutId`, `widthWeight` and module-specific
   `state`. For example, `updateTextBrick` edits one wrapping Markdown block
   across widths, while `updateTextPlacement` sets the font family and pixel
   size on just one Wall. [resolveBrickLayout](../../bricks/src/modules/freshLibrary.ts)
   selects a module-owned spec. JSON Render receives separate `brickState` and
   `placementState` namespaces.

## Brick forms

Module forms and their lookup controls use the
[Brick component library](../../bricks/src/components). Use `TextInput` for labeled
text, URL, search, and file fields and `ColorInput` for labeled hex fields
with a color-picker popover.
The Storybook [Form Inputs catalog](https://bricks.qrk.localhost/?path=/story/components-form-inputs--catalog)
shows these controls alongside `TextboxInput`, `NumberInput`, `PositionInput`, `SizeInput`,
`RadiusInput`, `BorderInput`, and `ShadowInput` under **Components → Form Inputs**.
Its Site Settings section demonstrates Cards, Brick gap, Sticky navbar, and
local image previews for the logo and light and dark favicons.
Border and Shadow use `ColorInput` inside their shared `SwatchPopover`.
Brick sidebar forms use [shadcn Base UI Field](https://ui.shadcn.com/docs/components/base/field)
and `FieldGroup` from the Bricks package. Put inline labels in a 100px column beside the control and
use `FieldContent` to stack descriptions, errors, and status below it. Text
fields in Figma Thumbnail, Link, Instagram, GitHub Repo, GitHub Profile, and
GitHub Activity stack their label above the control. Stacked fields leave 8px
between the label and control. Help text sits 4px below the control.
Integrated icons and actions use Input Group. The input comes first in DOM
order. The group draws the input’s focus and invalid rings, and tabbable
actions show their own focus. Number fields use the same surface around their
Base UI input and steppers.
The shared field tokens in `@qrk.sh/bricks/components/brickStyles.css` also style the
Style Inspector inputs.

Map Place uses Base UI Combobox for popup navigation and option announcements,
with Google Places supplying results. Swatch and Icon loads its Material Symbols
catalog on demand and searches and pages results locally. Results appear as
buttons with the current icon marked. Shadow shorthand reports a validation
error below the input and keeps the last accepted shadow.

QRK-owned forms set `autoComplete="off"`. The shared Input and native article
title/subtitle, hex color, and State JSON fields also set `autoComplete="off"`
and `data-1p-ignore="true"` to suppress browser and 1Password suggestions. The
shared Input applies these attributes after forwarded props. These are opt-out
hints; browsers and extensions control whether they honor them. Clerk-owned
login, signup, account, and password flows retain autofill. Private Meowdown popup
fields, including link editing and code-language search, remain unchanged. The
application's place and icon search suggestions remain available.

Each module supplies `Render`. In the editor, `BrickSessionContext` carries
the actual session, Brick and Placement IDs and a flush registration for
inline editing. Without that context Article and Text render read-only
content. Sidebar-backed Bricks can use `BrickDetailsTrigger` to open Edit
brick. Nested controls keep their own interactions.

[BrickDetail](../app/%5Busername%5D/site/%5BsiteId%5D/page/%5BpageId%5D/BrickDetail/BrickDetail.tsx)
looks up the Brick in the current Site and Page and selects its Placement
for the chosen width. Its form calls `onSave(state)`, which refuses a stale
navigation and otherwise calls `brick.update({ session, brickId, state })`.
That module stages its own command. Configuration and Storybook use the
same forms with local state.

Instagram, GitHub Profile/Activity/Repo, Figma Thumbnail, and Link commit valid
text after a 500 ms pause, on blur, or on Enter. Map Place commits a selected
suggestion. Each form uses its existing same-origin `/rpc` operation and
decodes a complete `{ payload, data }` snapshot before calling `onSave`.
Text fields stay editable during lookup. New edits supersede pending work, and
leaving the form cancels its pending commit and closes the RPC session.
Closing RPC does not undo remote work or already stored assets.

Format help sits under its field. Invalid text is flagged on blur or Enter.
Pending lookups and failures appear locally. Lookup, decode, or staging failures
preserve the previous saved content and the draft. Retry a text commit with
Enter or blur, or choose the place again. Reopening starts with saved state.

GitHub accounts accept URLs or usernames. Repository input accepts an HTTPS URL
or owner/repository, strips `.git`, lowercases the owner and preserves repository
spelling. Figma normalizes document identity and validates the returned file;
nullable thumbnail fields remain valid. Instagram validates the returned username
and retains its imported-image snapshot. Activity validates contribution dates.
Link removes fragments and saves the response's canonical URL and preview.
Map Place retains autocomplete as transient search, then validates the selected
place's identity, finite coordinates, and latitude/longitude ranges before saving.
Provider credentials, caching, and uploads remain in the API Worker.

Provider state saves keep the chosen layout and Placement identity.
A decoded `data: null` displays the module's empty state. Display-only
placeholders represent drafts and never substitute for required command input.

Behance imports a public profile and project candidates through Bricks API.
Choose up to four projects and save to update the Brick. The saved selection
supplies the portfolio on every Wall and in the Page snapshot. A failed import
leaves the saved selection in place. Buy Me a Coffee saves a creator page URL
and an optional message. Its button opens the creator's hosted support page.
Spotify accepts a track, album, playlist, artist, show or episode. YouTube
accepts a video or playlist. Both keep playback inside the provider's
player. The Brick menu offers Edit independently of iframe interaction.

Swatch and Icon retains the selected `{ hash, name, svg }` from paged icon search.
SVG data URLs are derived for presentation. Choosing an icon saves immediately
with the latest saved color. Color edits save at the end of a picker gesture or
when a valid hex entry is committed on Enter or blur. Color edits keep the exact
saved icon. A new Swatch starts with the color and icon visible in the catalog
when it was added; its form opens that saved snapshot. An empty SVG lets the
saved color stand alone at a minimum height of 64px.

## Storybook

```sh
PORTLESS_PORT=443 PORTLESS_HTTPS=1 PORTLESS_WILDCARD=1 pnpm --dir apps/bricks dev
pnpm nx run @qrk.sh/bricks:build-storybook
```

Open [Bricks Storybook](https://bricks.qrk.localhost/).
Fixture previews run locally in the story. Live actions use the existing API
services. Stories live alongside their modules and use the shared
[`BrickStory`](../../bricks/.storybook/BrickStory.tsx) component.
App Storybook also discovers the colocated Brick stories.

Each **Modules / <module> / Breakpoint Previews** story compares the module's
JSX sketch with JSON Render at sm, md, lg, and xl. All four widths use the same
example state and active spec. Each module's Storybook illustration sits at the
top of its stories and lives beside them as `story-illustration.svg`.
The 320px StudioSidebar uses shadcn line tabs
on Base UI and is capped at half the preview width. **Configure** shows the
module's form and cancels pending work when the tab closes. **Generate Spec** sends
a prompt through the API and previews the resulting spec. **Reset to default**
restores the versioned default spec.
**Unconfigured** displays null and blank forms/placeholders only for modules
declaring `hasPlaceholder: true`. Swatch and Icon always has configured state.
Provider lookups call the same RPC operations as App and update the
mounted story's example state. Pending and errors come from
the form interaction; persisted Resolving/Failed fixtures have been removed.

`BrickStory` checks `canRenderSpec` before requesting generation. A placeholder,
empty data or a blank Image URL blocks the request. The [worker](../../bricks/worker/generateSpec.ts)
checks written component props and slots even on hidden elements. It evaluates
visible bindings against the supplied preview state and checks children and
named slots for errors. Failure leaves the previous preview visible. Success
changes only the story's JSON Render spec. Remounting restores the fixture.

**Modules / Article** keeps **Playground** and **Unconfigured** for module previews.
**Studio Editor** and **Unconfigured Editor** exercise the inline Meowdown editor.
**Body First Autosave**, **Retry Failed Autosave**, and **Discard Failed Autosave**
exercise local save outcomes with Storybook state and simulated staging refusals.

Use the [Brick dimension stories](#brick-dimension-stories) to compare catalog
previews, saved Placements and insertion shadows.

## Public exports and shared UI

Hosts compile the Bricks source through explicit exports. Use
`@qrk.sh/bricks/modules/link/definition` for `linkV1` and
`@qrk.sh/bricks/modules/link/react` for
`linkReactRegistry`. The import check enforces the export map, keeps React runtime
out of the definition graph, and rejects imports from Bricks into hosts.
Bricks defines shared [models](../../bricks/src/zerospin/models) and
[module commands](../../bricks/src/zerospin/brickContracts.ts). The
[User release](../../zerospin/src/fresh/userAggregateV1.ts) selects them
through its web Actor.

Consumers bundle Meowdown and React themselves and share no editor instances.
Import Article's stylesheet alongside the shared `brickStyles.css`, retaining its font imports.
Article's stylesheet, Storybook, and App declare
`@layer theme, base, components, meowdown, utilities` before imports so Preflight
precedes Meowdown rules and utilities remain last.

`ModuleFilmstrip` displays curated horizontal rows of selectable previews, with
category tabs filtering their modules. GitHub modules share a row; Image's
captioned and captionless layouts share a row with the Round Image preset and
Image Carousel. Other modules have their own rows. Each preview has a module-owned example state and a layout
ID; the example is not normally the new Brick's content.

Round Image starts with an empty source and alt text and with Round checked.
Round is saved on the Image Brick and applies at every breakpoint. It requires
a blank caption, disables Caption while checked, and uses a square crop frame.
Turning Round off makes Caption editable again.

`ModulePreview` owns its local sample state. Modules can animate it through
`preview({ state, setState, isActive })`; visibility, document visibility and
reduced-motion preference control animation. Preview ticks write no model data.
Catalog previews share the placed Brick's content decoration on hover or DOM
focus: an opaque 1px `#1F9BFC` stroke centered on the Brick's edge, with sharp 1px
solid halos in `#BCE1FE` outside and `#DDF0FF` inside. It overlays the content
without changing layout, moving the Brick, or adding hover animation. Selection
keeps this decoration on a placed Brick while its edit form is open,
independently of DOM focus.

Card styling is an ordinary boolean presentation prop on shared previews;
BrickCardStyleContext is removed. Module playgrounds own a local checkbox
starting false. App reads saved `Site.cardStyle` directly, with no local preview
override or sidebar-header Cards control; SiteSettings owns its unsaved field and
persists it only on Save. Storybook's visual toggle changes no model layout or
preview width. `BrickWrapper` owns the self-contained content surface; callers
supply the existing `brick-surface-card` class for an 8px radius, white background,
and card shadow. Card appearance is not a requirement on an ancestor wrapper and
survives cloning the surface.

## Modules and interaction

Every shared `makeModuleVersion` declaration owns one flat `variants.default`
sizing record with `defaultWidth`, `minWidth`, `defaultHeight`, and optional
`minHeight`. `makeModuleView` attaches the React registry and placeholder to
those shared values and gets the default spec from the versioned definition.
`LineIcon` and the content form are module-level. Storybook and App catalog
previews select the default variant and cap its
preferred width at the chosen breakpoint's canonical width. Browser frames
retain their canonical widths.
Check [backendLibrary](../../bricks/src/modules/backendLibrary.ts) for the
active definitions. Each module sets its own minimums. For example, Swatch
and Icon can shrink to 160px. YouTube requires 320px by 200px.
`defaultHeight: null` denotes natural height and exclusive Row occupancy.
See [fit and resize](../README.md#fit-and-resize) for the shared sizing rules.
A preview or provider resize never writes Placement geometry.

Link's copy column uses CSS half width and ordinary URL/title wrapping; no
font-size or column-width fitting runs. Map Place owns a 200px CSS minimum height
and keeps Mapbox's container-resize observer. These module styles do not measure
or update Placement geometry.

GitHub Activity constrains its calendar to the brick shell's available width.
Only the contribution grid and month labels scroll horizontally; Mon/Wed/Fri
and the color legend stay fixed. Edge fades apply only to the scrolling grid:
the left fade appears while older activity is offscreen, and the right fade appears
while newer activity is offscreen. Both disappear when the full grid fits.
The scrollbar stays hidden while horizontal scrolling remains available.
The calendar initially scrolls to the rightmost, most recent activity; subsequent
manual scrolling keeps the chosen position.

`modulesHash` exposes each library module by its registered kebab-case id, with
no arbitrary-string index signature. App uses the registered Brick identity;
Storybook binds an explicit registered module ID.
Internal previews and state updates retain the registered ID union.
`defineModule` declares identity; `makeModuleVersion` owns variant sizing, `stateShape`,
canonical worker-safe `defaultSpec`, and `componentMetadata`. App registries and
API generation build their own catalogs through `makeCatalogFromComponentMetadata`;
the Zerospin backend does not construct catalogs.

Modules can keep example state in `<module>PreviewState.ts` beside the
definition. App views explicitly supply that value to
`makeModuleView`, which prepares `defaultState` with its existing state decoder,
discards undeclared fields, and derives `def` from the same decoded object.
Native definitions, production backend commands, and API catalog construction
never import these examples. Stories and backend tests can import the plain
example files without importing React views. GitHub Activity's dated samples run
only in consumers of its example file.

`makeModuleView` infers authored callback props from the state shape and decodes
incoming state before rendering, discarding undeclared fields.
Its resolved variant exposes the JSON Render `registry` and default `spec`
used in both production and Storybook.

Every module view supplies a required `LineIcon`, exposed on its `modulesHash`
entry. Each module owns its SVG component, sourced from
[Untitled UI's free icons](https://www.untitledui.com/free-icons), with the source
linked beside the component. Icons default to 24×24, use `currentColor`, and accept
native SVG props for sizing, styling, and accessibility. Registering an icon does
not render it; consumers can use `<brickModule.LineIcon className="size-5" />`.
Icons belong to the React view declaration and stay out of backend module identity
and persisted brick state.

`defineModule` retains optional `maxPerPage` metadata, a positive integer;
omission means unlimited. Article declares `1` and Instagram declares `2`.
Catalog and playground previews display the limit. The add command counts each shared Brick
once across the Page, regardless of how many Placements remain.

Module views can supply a display-only `variants.default.placeholder` in
`makeModuleView`. A null draft selects it before state decoding or JSON Render;
Swatch and Icon has no placeholder and starts with its selected preview state.
Placeholder skeletons respect reduced motion and contain no outbound interactions.
Image also checks for a blank source before rendering its layout.

`defineComponentMetadata` describes an allowed component using its name, `propsShape`,
slots, and description; it contains no React implementation. Each module exposes
these descriptions as `componentMetadata`. `propsShape` is a Zerospin shape for
the whole props object, matching the role of `stateShape` for module state.
json-render Specs and React renderers retain `props` for runtime values.

`makeComponentView` binds display markup to that component metadata. Its
`.Component` accepts inferred flat props; its `.RegistryComponent` decodes resolved
JSON-render props against the metadata's `propsShape` before rendering `.Component` through
JSX and forwarding children. Missing or invalid props surface schema errors rather
than handwritten fallback values. Both components retain stable identities. Use
member expressions directly so no file-scope component aliases are needed:

```tsx
export const bioView = makeComponentView(bioComponentMetadata, {
  component(props) {
    const { bio } = props;
    return bio ? <p>{bio}</p> : null;
  },
});

// Authored markup: <bioView.Component bio={state.data.bio} />
// Registry entry: Bio: bioView.RegistryComponent
```

Descriptors stay separate from React implementations so backend module imports
remain independent of view code. Shared module variants declare sizing, and
React view variants attach authored components and generators. Both consumers
use the same preferred `defaultWidth` and minimum `minWidth`, with no
`w`, `h`, `minW`, `minH`, or measurement flags. Canonical preview widths belong to
`BREAKPOINTS`; modules own their ordinary CSS layout.

The authenticated `setBrickBorderWidth` command changes the shared Brick
border independently of the content and Placement settings. The default
is 0 and the accepted range is 0 through 12 whole pixels.

## App-owned persisted editor

See [Wall editing](../README.md#wall-editing) for selection, movement and
sizing. The detached native drag image follows the pointer with a 16px
horizontal and 8px vertical offset. The Wall owns the destination shadow
for new Bricks and the insertion line for moves of saved Placements.

Catalog insertion feedback opens temporary space using a copy of the catalog's existing
`.brick-hover-surface` at 40% opacity, without an added border, outline, or halo,
without rerendering its module or reading providers. Preview and shadow content
use the same natural height as placed content; the shadow has no separate minimum
height and retains the flat/card treatment. It occupies a Placement slot in a compatible Row, a new Row
in a Stack, or the first slot in an empty Wall. Its content is inert and ignores
pointer events; its host accepts drops at the visible slot's stable
before-Placement or before-Row destination. Catalog templates use this shadow;
saved-Placement moves use the insertion lines described above.
Each Row's drop-target wrapper contains its real content and its owned
before/after shadow. Local feedback retains the owning Row separately from the
canonical before-Row destination: after Row A remains owned by A even when its
command destination is before Row B. Both Row instructions and Placement
eligibility use the wrapper's top and the natural Row height captured at drag
start. Moving the shadow therefore does not move its own combine/reorder
boundaries. The shadow retains its own drop target and committed destination;
stickiness is unchanged. Temporary space clears on drop, cancellation, or outside
movement without persisted fake Rows. Capacity checks and the existing drop
command path apply to the shadow's destination.

The Wall ends with a white, right-aligned “powered by qrk.sh” footer with
an inset top divider, a zinc-300 bottom border closing the preview frame, and `qrk.sh` in Silkscreen. Its text line boxes are vertically
centered in a 64px footer, matching the site navbar; the divider does not consume layout space. It sits at
the bottom of short Walls and follows content on long Walls.
The Wall background is white, except for the existing empty-Wall
drag highlight. `Site.brickGap` sets the space between Bricks in whole pixels
from 0 to 12, defaulting to 0. SiteSettings saves it through `updateSiteSettings`,
whose guard rejects values outside that range. Each Placement and insertion
shadow uses half the gap as padding. The content-height Wall wrapper offsets
the outer inset so Bricks sit flush with the Wall edges at every gap size.
The preview frame has no border. Its centered sections share real
1px zinc-300 side borders owned by PreviewSection; the browser bar uses a real top
border rather than an outside ring. The browser bar shares the zinc-300 border color.
Square white backing rows behind the 48px chrome and 64px footer mask Wall
content around their rounded corners. Zero-blur white shadows cover the adjacent
vertical gaps without changing the scroll extent. Chrome stays sticky above the
navbar; the footer stays in normal flow above Wall decorations. Side gutters
remain unclipped for editor controls and drag feedback.
The empty-Wall shadow keeps the same half-gap allowance as a placed
Brick so dropping the first Brick does not rewrap its content.

PageLayout's single `.wall-preview-viewport` root contains the editor scroll
region and toolbar anchor. It owns scroll anchoring and floating toolbar
placement. PagePreview centers the frame when there is room.
`PreviewSection` is the single centered element shared by the browser bar, site
navbar, Wall body, and footer. It owns the real side borders and a border-box
width of `previewWidth + 2 * PREVIEW_BORDER_WIDTH`, without max-width clamping.
A 720px page therefore occupies 722px including its borders; its unpadded query
container remains exactly 720px wide. Section-local content padding remains
inside that content area. Container-query thresholds are unchanged. Surrounding
gutters remain available to editor controls, and sections do not clip overflow.
The editor's full-width scroll region is the only preview scroll container.
`BrowserChrome` renders only the 48px browser bar, sticky at the top of that
region, with its own real top border and bottom divider. The optional sticky
site navbar sits below it. A soft shadow follows the frame's rounded corners
without clipping descendants. The footer remains part
of WallEditor and is 64px tall. The floating toolbar straddles the frame's
bottom edge when the preview fits or is scrolled to the bottom.
Stack and placed-Brick action bars stick below the browser bar and any sticky
navbar while their owner remains visible. The Move Brick grip uses the same
height as the Stack and Row controls. Full-height, pointer-transparent hosts
bound each bar to its own Stack or Brick without consuming layout space. Hovering
the Stack action bar or anywhere inside an empty Stack outlines the entire Stack
with the same blue stroke and halos used by Bricks. Selecting a Stack or Row
name sets its persistent outline. The separate chevron opens Stack actions or Row alignment.
The sticky offset is 7rem with a sticky navbar and 3rem otherwise. The
move indicator stays above the controls at z-index 70. The Cross Row Sticky
Actions stories exercise both navbar settings, owner-bottom boundaries, menu
interaction and unchanged content geometry.

**Default** and **Empty Wall** under **Studio / WallEditor.tsx** exercise
production insertion and presentation. Stories that run interaction scripts
are in **Scripted** under the same section. The old hover-study gallery and
its separate mock stylesheet are removed; the representation stories exercise
the production owners directly.

The Wall Editor story uses the in-memory `useMockAggregateSession`, `SessionProvider`, and
`SessionReady`, seeds Wall layouts plus separate Placement records, and renders the
production WallEditor beside a WorkspaceSidebar containing ModuleFilmstrip. Its
memory router redirects Brick-detail navigation back to the Wall, so dragging
keeps the sidebar visible without mounting edit forms. The story owns its
breakpoint selection and flushes inline drafts before switching Walls.

Brick content has one surface owner: `BrickWrapper` uses intrinsic height and
visible outer overflow. Its internal `.brick-content` wrapper owns `@container`,
content layout, inherited corner rounding, and clipping. The saved content border
is a noninteractive overlay at z-index 18; hover/focus/selection decoration sits
at 19 outside that clipping layer, and BrickAction sits at 20. Unsaved catalog
previews default to no saved content border. Saved border width remains distinct
from interaction paint. StackAction retains its existing z-index 30 and separate Stack scope.

`brick-surface-card` styles the surface itself rather than requiring a card
ancestor. Catalog, placed, detail, and breakpoint previews use that same owner.
The insertion shadow clones this complete surface and remains inert at 40%
opacity without an added border, outline, halo, or editor action controls.

[Editor CSS](bricks.css) shares the same outline across Bricks, Stacks and
Rows. The 1px stroke straddles each edge and has a 1px halo on either side.
`.wall-placement.is-selected` and `[data-wall-selected]` keep the outline
visible after focus moves into a sidebar. Hover on a fine pointer, DOM focus
or selection raises a Placement above the container outlines. These changes
leave the measured geometry and drop targets alone.

[BrickAction](components/BrickAction.tsx) sits at the top right and
[StackAction](components/StackAction.tsx) at the top left. In the Wall, hover
or focus reveals these controls. An open menu keeps them visible even when
focus moves into a portal. They also stay visible on coarse pointers and
devices without hover. Catalog actions stay positioned inside their preview.

Each placed Brick shows its label and chevron beside the move grip.
The [Placement menu](../components/WallEditor/WallPlacement.tsx) offers
Delete brick for all breakpoints. When a sidebar editor is available, Edit
brick provides a way in even when an iframe handles clicks on the content.

## Image editing in the Brick sidebar

[ImageForm](../../bricks/src/modules/image/react/ImageForm.tsx) commits source
and crop on Apply. The shared focal point and zoom frame the original photo
inside each Placement. Alt text and Caption commit after a pause, on blur
or on Enter. Each commit uses the latest working state. A nonblank caption
disables Round. Round disables Caption and uses a square crop for a circular
image.

The host supplies `uploadImage` through `SWRConfig`. Storybook uses anonymous
`POST /image/upload`. [PageLayout](../app/%5Busername%5D/site/%5BsiteId%5D/page/%5BpageId%5D/layout.tsx)
sends the Site ID, a file ID and the file to authenticated `POST /files`.
It reuses the ID for retries of the same File and checks the returned ID.
The API accepts nonempty PNG, JPEG, WebP and SVG images up to 5 MiB.
[Creator files](../../zerospin/README.md#creator-files) have separate read
authorization. Cancel or leaving the form aborts the pending request and
discards the draft. It cannot undo an already completed upload.

## Article editing in Studio

The Markdown module uses **Article** and the `article` module ID.
Titles and subtitles inherit the UI font. The Markdown body uses Spectral
at 19px with 1.6 line spacing. Code blocks keep their monospace font.

Article state stores required `title` and `subtitle` strings separately from the
nullable Markdown body `content`. The plain text title and subtitle fields wrap
and grow with their content. Both strings can be empty. Meowdown runs in Hybrid (`focus`) mode,
revealing Markdown syntax near the cursor. The editor offers keyboard shortcuts, slash
menus and link controls. It has no mode switcher.
Workspace overrides keep `prosemirror-model`, `prosemirror-transform`, and
`prosemirror-view` on one version each. Editor plugins share node and decoration
runtime identities; duplicate versions can fail decoration rendering and prevent
the ProseKit editor from mounting on a clean install.
The editor and read-only documents use the shared
`qrk-responsive-insets` class from `brickStyles.css`: `--qrk-inset-inline` supplies
16px outer gutters and `--qrk-inset-block` supplies 16px vertical padding.
When both the document viewport and nearest query container reach 720px, those
values become 30px and 32px respectively.
Titles use 32px/36px bold text; subtitles use 18px/24px muted text, with a 12px
title-to-subtitle gap and 24px before the body. These fonts and spacing follow the
[Experimental History article](https://www.experimental-history.com/p/the-strangest-idea-in-the-world).
The body supports Meowdown's native Markdown headings, lists, tasks, quotes,
code, tables, links, images, and inline formatting. Meowdown's native
`margin-inline-start: 1lh` reserves the list marker gutter in previews and the
editor; the shared layer order gives it priority over Tailwind Preflight.

Read-only Articles render their title and subtitle above a
Meowdown MarkdownView in Hide mode. Links open in a new tab, saved image
dimensions are retained, and task checkboxes are disabled. Raw HTML remains
literal Markdown content. Markdown round trips can normalize source.

[ArticleBrickContent](../../bricks/src/modules/article/react/ArticleBrickContent.tsx)
mounts `ArticleEditor` keyed by the current Placement ID. Drafts and undo
history live with this Placement. Article stages the latest changed snapshot
after one second without edits, once text composition has finished. It reads
the Markdown from Meowdown at save time and retains the caret and undo history
across save echoes.
Opening a blank Article alone leaves it unconfigured.

The module registers its flush with the Page layout. App flushes before
leaving the Page, replacing its breakpoint Wall, moving the Placement or
publishing. The editor also attempts a flush when the
tab becomes hidden. Saves use `updateArticleBrick` for content
shared across breakpoints. Successful staging updates the local session
optimistically. A ready session can queue the command offline and deliver it
after connectivity and authorization are restored. The session reconciles the
local projection with the authoritative outcome. App requests the browser’s
unload warning while the editor holds an unstaged draft.

A local save refusal keeps the draft visible and pauses autosave. **Retry**
stages the latest draft. **Discard changes** restores the last title, subtitle,
and body accepted by the local session and clears the discarded editor history.
If a flush fails while leaving the Page or changing breakpoints, either action
can resume the paused transition. A failed publication flush stops that attempt.
Later admission and execution failures use App’s existing session error path.

Native Meowdown controls retain formatting, selection, undo/redo,
and image resizing. Drag/drop is blocked and block drag handles are disabled;
table menus remain usable. Resizing writes width/height into a trailing Markdown
comment.
Portaled menus appear above the sidebar. Escape first dismisses an editor
control or selection, then closes the sidebar.

Article module rendering retains its white shell and clips overflowing content;
the editor surface does not paint the background. Content changes, image loads,
and width changes do not write Placement geometry; Rows use natural content height.

Article uploads remain disabled: Meowdown receives no file-persistence handler,
so it exposes no attachment picker or upload slash command. HTTP(S) images display
and can be resized in Studio. Automatic YouTube/X paste conversion and provider
resolution are disabled in both editor and viewer; ordinary URL pastes remain links.
Explicit media syntax can display native placeholders. Storybook exercises the
same Studio renderer with local examples. Consumers load
`@qrk.sh/bricks/modules/article/editor.css` alongside the Wall styles for editor and
portaled-control styles.

## Wall publication snapshots

[Publication](../../zerospin/README.md#publication) freezes the resolved
spec for each Placement. [Web](../../web/README.md#wall-viewer) renders
that spec with the captured Brick and Placement state through the shared
React registry. Changing the editor's current layout cannot rewrite an
existing snapshot.

### Brick dimension stories

The Wall Editor's Preview Brick, Placement Brick, and Shadow Brick stories label
the catalog preview, existing placed Brick, and insertion shadow and use their
production rendering paths. Compact Swatch and Icon and wrapping Article fixtures
share state and available width when comparing content boxes. The valid controls
belong to each scenario; a placement comparison requires an existing Brick, and
Article insertion uses an empty Wall because its Page limit is one.

`BrickWrapper` supplies natural height and self-contained flat/card appearance.
Compare surfaces with the same state, layout and available width. Gap
padding sits outside the measured content. Hover, focus, selection and
saved border overlays do not change dimensions.

The Shadow Brick story opens insertion feedback without dropping and explicitly
cancels its drag on Escape, replay, or story cleanup. The native pointer-following
preview remains a distinct representation with a 2px blue edge, no halos, and no
editor action controls. Story assertions cover presentation as well as geometry;
actual CSS hover still needs real pointer interaction.
