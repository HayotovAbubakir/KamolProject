# Kamol Project

Vite + React SPA for Kamol Project architecture studio.

## Development

```bash
npm install
npm run db:migrate:local
npm run dev:worker
```

In another terminal:

```bash
npm run dev
```

Vite proxies `/api` to the Worker on port `8787`.

## Deploy (Cloudflare D1 + R2)

See [CLOUDFLARE.md](CLOUDFLARE.md).

```bash
npm run db:migrate
npm run deploy
```

Owner login: `owner` / `OWNER_PASSWORD` (default `owner123`).
