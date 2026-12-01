# API

The API Worker mounts the Bricks RPC target at <https://api.qrk.localhost/>.
It also serves `/upload`, `/image/upload`, and `/assets/*`. Authenticated
`POST /files` accepts an immutable creator image for an owned Site. For
`GET /files/:fileId`, the User Aggregate checks the viewer or a current
published reference before the Worker streams bytes from `CREATOR_FILES`.
Configure `ZEROSPIN_SYSTEM_URL` and its matching `ZEROSPIN_SECRET_KEY` on the Worker.

## Development

```sh
pnpm --filter @qrk.sh/api dev
```

## Portless

```sh
portless get api.qrk
```

## Build

```sh
pnpm --filter @qrk.sh/api build
```

## Types

```sh
pnpm --filter @qrk.sh/api types
```
