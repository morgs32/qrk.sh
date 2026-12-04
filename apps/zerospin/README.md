# Zerospin backend

The Zerospin backend serves at <https://zerospin.qrk.localhost/>.

## Development

```sh
pnpm --filter @qrk.sh/zerospin dev
```

### Local V1 reboot

QRK uses the published `1.0.0-alpha.15` runtime. Its V1 System registers the
User Aggregate and the Domains and Users Services. File metadata lives on the
owner’s User Aggregate and file bytes live in the API Worker’s private R2 bucket.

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
pnpm --filter @qrk.sh/zerospin test
```

## Declaration Board

Run `pnpm studio` from the repository root, or
`pnpm --filter @qrk.sh/zerospin studio` from any workspace directory. The backend
package launches `zerospin studio` through Portless at
<https://studio.qrk.localhost/>, using port 10030 for the local process.
It loads `apps/zerospin/zerospin.config.ts` and its local environment files to
show the authored Declaration Board. Restart Studio after declaration changes.
Deployment credentials are unnecessary. Repo/table inspection belongs in
Zerospin Cloud under Organization → System → Instance → Studio.

The consumer framework packages use the exact `1.0.0-alpha.15` release. The Studio
process is separate from the existing development scripts and does not deploy
or reset application storage.
