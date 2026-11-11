# Cloudflare deploy (D1 + R2)

## 1. Dashboard bindings

1. Open **Workers & Pages → kamolproject → Bindings**
2. Add **D1**: create database `kamol-db`, binding name `DB`
3. Add **R2**: create bucket `kamol-files`, binding name `FILES`
4. Add variable / secret: `OWNER_PASSWORD` (owner login password)
5. Telegram alerts, project checkout, and owner replies: set `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, and `TELEGRAM_WEBHOOK_SECRET` (see `.env.example`). For a group owner chat, also set `TELEGRAM_OWNER_USER_ID` to restrict payment approval and `/reply` to the owner.
6. Email codes (registration): `npx wrangler secret put RESEND_API_KEY` and set `MAIL_FROM` in `[vars]` after verifying a domain in Resend
7. User phone verification (registration, password recovery, and profile phone changes): the [official Eskiz API collection](https://documenter.getpostman.com/view/663428/RzfmES4z) specifies `POST https://notify.eskiz.uz/api/auth/login` with multipart `email` and `password` fields. It says new users obtain login/password by registering at [eskiz.uz/sms](https://eskiz.uz/sms); use the Eskiz login credentials, not the sender ID or an SMS Bearer token. Set them as production Worker secrets:
   ```bash
   npx wrangler secret put ESKIZ_EMAIL
   npx wrangler secret put ESKIZ_PASSWORD
   npx wrangler secret put ESKIZ_FROM
   ```
   `ESKIZ_FROM` is optional; use the sender name approved in the Eskiz contract or leave it unset to use `4546`. Activate the Eskiz SMS account and ensure it has balance. The Worker uses these credentials only for Uzbekistan (`+998`) verification SMS. Registration country is taken from Cloudflare's request location: people in Uzbekistan must verify a fixed `+998` number; people elsewhere verify their required email instead, with no SMS sent. Never put Eskiz credentials in GitHub or frontend `.env` files.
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
npm run db:migrate:local
npm run dev:worker
```

Terminal 2 (HMR + `/api` proxy):

```bash
npm run dev
```

Vite proxies `/api` → `http://127.0.0.1:8787`.

## 5. What is stored where

| Data | Store |
|------|--------|
| Users, sessions, cart, orders, chat, projects metadata | D1 (`kamol-db`) |
| Images, PDF, ZIP, cadastre | R2 (`kamol-files`) |
| Language / theme | Browser localStorage only |

Project cover and gallery images are resized to at most 1920 pixels and
compressed to WebP during upload when that reduces the file size. Public
pre-purchase previews are cached; purchased-only files remain private and
uncached. Existing gallery images keep their original size until replaced with
new uploads.

Owner login: `owner` / value of `OWNER_PASSWORD` (set with `npx wrangler secret put OWNER_PASSWORD`; without it a random password is used). Change it later in Settings → Security.

Use a unique strong secret (at least 20 characters). The known legacy password
`owner123` is rejected for owner sign-in. If the existing owner account still
uses it, set the new `OWNER_PASSWORD` secret and deploy; the Worker rotates
that specific legacy password and revokes existing owner sessions at startup.
