# Zerospin backend

The Zerospin backend serves at <https://zerospin.qrk.localhost/>.

## Owners and commands

[The System](src/system.ts) registers User Aggregate V1 and the Users and
Domains Services at V1. The [web Actor](src/fresh/userActorV1.ts) grants
the editor commands, including the [module commands](../bricks/src/zerospin/brickContracts.ts).
The [User release](src/fresh/userAggregateV1.ts) also registers server-only
work such as provisioning the User, applying a domain and registering a file.
The web Actor checks the verified Clerk subject against the Aggregate address
in `authorize`. Fresh Sessions provision the User through the system Actor in
`session.initialize`. Editor commands compare the addressed Aggregate ID to
the Clerk subject on the owning User. The User row ID identifies its
owner in Site relationships. The creator can change their QRK username
without changing either identity.

## Site addresses

1. [Users](src/services/users/AssignUsernameV1.ts) owns unique username
   claims and retains failed attempts as `UsernameFailure` rows across
   later successes. The dashboard uses the saved claim to enable Site creation.
2. `createSite` starts with a null hostname. Its [server extension](src/fresh/contracts/CreateSiteExtensionV1.ts)
   records `assignDomain` in the same command. Browser staging cannot reserve a name.
3. [Domains](src/services/domains/AssignDomainV1.ts) reuses an existing reservation
   for the same Site and owner. Otherwise
   [lookupUsername](src/services/domains/LookupUsernameV1.ts) calls
   `serviceApis.users.findUsername({ userId, aggregateId })`. Its
   [continuation](src/services/domains/CompleteDomainLookupV1.ts) uses that
   observation, even across a rename. It tries at most 32 six-character
   lowercase alphanumeric suffixes. Site ID and hostname are each unique.
4. [applyDomainAssignment](src/fresh/contracts/ApplyDomainAssignmentV1.ts)
   rechecks ownership and saves the label or records a domain-stage
   `SiteFailure`. Lookup failure, a missing claim or exhausted candidates
   can leave the Site without an address. A null hostname alone cannot
   distinguish an unfinished request from failure.

## Publication

[Publish Site](src/fresh/contracts/PublishSiteV1.ts) requires an unpublished
Site with an address and a selection containing the sole index Page
(`slug: null`). One command records new snapshots and current pointers
for selected Pages, marks omitted Pages unpublished and enables the Site.
[Publish Page](src/fresh/contracts/PublishPageV1.ts)
captures one Page on an already published Site and advances its pointer.
The [snapshot builder](src/fresh/makePageSnapshotV1.ts)
copies Page metadata and each shared Brick once. It follows Wall order and
freezes each Placement's settings and resolved module spec. An inconsistent
Placement reference fails publication.

[Unpublish Site](src/fresh/contracts/UnpublishSiteV1.ts) changes only the Site
availability flag. Page choices and prior snapshots survive. Web and the API
check current publication on the addressed release. Local staging can lead
these reads until the release materializes the command.

## Creator files

[API](../api/files/handleCreatorFiles.ts) checks `ownsUploadSite`, writes
immutable bytes to private R2, then submits `registerCreatorFile` to the owner.
A retry can reuse a file ID only for matching bytes, metadata and ownership.
The editor stores the ID. Its authenticated preview and Web's anonymous
`GET /files/:fileId` use the same object.

`findReadableCreatorFile` requires a registered file. Its owner can preview
it. Another signed-in user is refused. An anonymous reader needs a current
published Site favicon or a reference in a published Page's **current**
snapshot on a published Site. A logo setting alone or a retained old snapshot
does not qualify. Removing the last public use makes a fresh anonymous read
return 403. Responses are private and uncached.

## Development

```sh
pnpm --filter @qrk.sh/zerospin dev
```

### Keep an older local history

Alpha.32 requires `actor-projections-v2` storage. Finish pending commands and
sign out on the previous runtime first. For an incompatible layout, preserve
the original history and start the upgraded System in a separate directory. This starts an empty history and leaves the
old data in place. Use a separate browser profile to keep pending local work
with its original history.

From the repository root, with the existing `zerospin.qrk` Portless alias
pointing to port 8788, start the System in one terminal.

```sh
pnpm nx run @qrk.sh/zerospin:dev:app -- --state-dir "$PWD/apps/zerospin/.wrangler/zerospin/alpha-32"
```

After the System spec is accepted, start the other applications from the
repository root in another terminal. Configure [Web’s local System connection](../web/README.md#wall-viewer)
first. Repeat these commands to reuse the separate history.

```sh
PORTLESS_HTTPS=1 PORTLESS_PORT=443 PORTLESS_WILDCARD=1 pnpm nx run-many -t dev -p @qrk.sh/web @qrk.sh/app @qrk.sh/api @qrk.sh/admin --parallel=4
```

### Local V1 reboot

QRK uses the published `1.0.0-alpha.32` runtime. Its V1 System registers the
User Aggregate and the Domains and Users Services. File metadata lives on the
owner’s User Aggregate and file bytes live in the API Worker’s private R2 bucket.

The receiving Chain assigns the canonical command ID on first admission.
Before replacing a history, account for pending browser submissions and the
Nodes that own them. A clean System may invalidate local producer registrations
and lose pending work. Obtain explicit approval for the environment and protect
the API bucket separately.

With an explicit local reset, stop the running development processes first.
The CLI’s default System state directory is `.wrangler/zerospin/dev-worker/qrk-sh`.
Wrangler keeps the API Worker’s local R2 state under `../api/.wrangler/state`.

From `apps/zerospin`, start the clean System on its existing local origin:

```sh
pnpm exec portless zerospin.qrk --app-port 8788 zerospin dev --clean --port 8788
```

Check that the fresh SystemSpec is accepted before provisioning users or starting
client verification. Subsequent boots use the ordinary `dev` script, without
`--clean`. The System Worker has no creator bucket binding; only the API Worker
reads or writes those bytes. This is not a production migration.

## Portless

```sh
portless get zerospin.qrk
```

## Test

```sh
pnpm nx run @qrk.sh/zerospin:test
```

The [domain](test/domains.spec.ts), [insertion](test/freshOwner.spec.ts)
and [publication](test/publicationLifecycle.spec.ts) tests exercise registered
commands in the System harness. `harness.flush()` runs queued work. These tests
leave real authentication, distributed delivery, browser sync and R2 serving
to connected checks.

## Declaration Board

Run `pnpm studio` from the repository root, or
`pnpm --filter @qrk.sh/zerospin studio` from any workspace directory. The backend
package launches `zerospin studio` through Portless at
<https://studio.qrk.localhost/>, using port 10030 for the local process.
It loads `apps/zerospin/zerospin.config.ts` and its local environment files to
show the authored Declaration Board. Restart Studio after declaration changes.
Deployment credentials are unnecessary. Repo/table inspection belongs in
Zerospin Cloud under Organization → System → Instance → Studio.

The consumer framework packages use the exact `1.0.0-alpha.32` release. The Studio
process is separate from the existing development scripts and does not deploy
or reset application storage.
