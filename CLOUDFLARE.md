# Cloudflare deploy (D1 + R2)

## 1. Dashboard bindings

1. Open **Workers & Pages → kamolproject → Bindings**
2. Add **D1**: create database `kamol-db`, binding name `DB`
3. Add **R2**: create bucket `kamol-files`, binding name `FILES`
4. Add variable / secret: `OWNER_PASSWORD` (owner login password)
5. Project-order alerts: `npx wrangler secret put TELEGRAM_BOT_TOKEN` and `npx wrangler secret put TELEGRAM_CHAT_ID` (see `.env.example`)
5. Email codes (registration): `npx wrangler secret put RESEND_API_KEY` and set `MAIL_FROM` in `[vars]` after verifying a domain in Resend

Copy the D1 **database_id** into [`wrangler.toml`](wrangler.toml) (`database_id = "..."`).

## 2. Migrate schema

```bash
npm install
npx wrangler login
npm run db:migrate
```

Local (optional):

```bash
npm run db:migrate:local
```

## 3. Deploy

```bash
npm run deploy
```

Or push to GitHub if the project is already connected — then set build command to `npm run build` and ensure the Worker entry + bindings match `wrangler.toml`.

## 4. Local development

Terminal 1:

```bash
npm run build
npm run dev:worker
```

Terminal 2 (HMR + `/api` proxy):

```bash
npm run db:migrate:local
npm run dev:worker
# other terminal:
npm run dev
```

Vite proxies `/api` → `http://127.0.0.1:8787`.

## 5. What is stored where

| Data | Store |
|------|--------|
| Users, sessions, cart, orders, chat, projects metadata | D1 (`kamol-db`) |
| Images, PDF, ZIP, cadastre | R2 (`kamol-files`) |
| Language / theme | Browser localStorage only |

Owner login: `owner` / value of `OWNER_PASSWORD` (set with `npx wrangler secret put OWNER_PASSWORD`; without it a random password is used). Change it later in Settings → Security.
