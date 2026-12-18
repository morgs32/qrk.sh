# Zerospin backend

The Zerospin backend serves at <https://zerospin.qrk.localhost/>.

## Development

```sh
pnpm --filter @qrk.sh/zerospin dev
```

### Keep an older local history

Alpha.21 requires `ordered-recorded-commands-v1` storage. If the CLI reports
`foreground-external-attempts-v1`, preserve that history and start the new
System in a separate directory. This starts an empty history and leaves the
old data in place. Use a separate browser profile to keep pending local work
with its original history.

From the repository root, with the existing `zerospin.qrk` Portless alias
pointing to port 8788, start the System in one terminal.

```sh
pnpm nx run @qrk.sh/zerospin:dev:app -- --state-dir "$PWD/apps/zerospin/.wrangler/zerospin/alpha-21"
```

After the System spec is accepted, start the other applications from the
repository root in another terminal. Configure [Web’s local System connection](../web/README.md#wall-viewer)
first. Repeat these commands to reuse the separate history.

```sh
PORTLESS_HTTPS=1 PORTLESS_PORT=443 PORTLESS_WILDCARD=1 pnpm nx run-many -t dev -p @qrk.sh/web @qrk.sh/app @qrk.sh/api @qrk.sh/admin --parallel=4
```

### Local V1 reboot

QRK uses the published `1.0.0-alpha.21` runtime. Its V1 System registers the
User Aggregate and the Domains and Users Services. File metadata lives on the
owner’s User Aggregate and file bytes live in the API Worker’s private R2 bucket.

Alpha.17 assigns command IDs at first Chain admission. Before running it
against an existing environment, coordinate a new command history for the
receiving Chains, Agents and connected browser Nodes, including pending tab
submissions. Obtain explicit approval for that environment before resetting
storage. [Zerospin cutover decision](https://github.com/morgs32/zerospin/blob/c94d538a76f700a26934081e130919ebdd190cc3/wiki/adrs/033-node-to-chain-admission.md)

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

The consumer framework packages use the exact `1.0.0-alpha.21` release. The Studio
process is separate from the existing development scripts and does not deploy
or reset application storage.
