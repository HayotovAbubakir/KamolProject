# Kamol Project

Vite + React SPA for Kamol Project architecture studio.

## Development

```bash
npm install
npm run build
npm run db:migrate:local
npm run dev:worker
```

In another terminal:

```bash
npm run dev
```

Vite proxies `/api` to the Worker on port `8787`.
In development, the read-only `/__dev/catalog/projects` endpoint proxies the
public catalog from `kamolproject.com` so production projects appear in
localhost. Public project images use a one-day browser cache through the
development-only `/__dev/assets` proxy. Local projects, private files, and all
write operations remain in the local database.

Registration asks for a country. Its initial suggestion uses the browser's
timezone/language settings, not the IP address; the selected country controls
whether phone verification is required. Uzbekistan accounts require a verified
phone, while phone numbers are optional for other countries. This avoids VPN
IP changes affecting the requirement.

Owner uploads are size-limited and checked against allowed filename extensions,
declared media types, and basic file signatures. Executable and active-content
formats (including APKs and SVG/HTML) are rejected, and downloadable project
attachments are not rendered inline unless they are recognized raster images
or PDFs. These checks are not an antivirus: ZIP archives can still contain
malicious nested files, and users should only download/open files from trusted
sources. Do not distribute APKs or other executable files through project
attachments.

## Deploy (Cloudflare D1 + R2)

See [CLOUDFLARE.md](CLOUDFLARE.md).

```bash
npm run db:migrate
npm run deploy
```

Owner login: `owner` / `OWNER_PASSWORD`. Set it with `npx wrangler secret put OWNER_PASSWORD` before the first deploy; without it the owner account gets a random password. Change it later in Settings → Security.

The public legacy owner password `owner123` is rejected. If an existing account
still uses it, configure a new `OWNER_PASSWORD` secret and deploy; the Worker
replaces that legacy password on startup and revokes existing owner sessions.

## Telegram card-transfer checkout

Each project receives a stable six-character project code. To enable the Telegram checkout, set the receiving card details as Worker secrets:

```bash
npx wrangler secret put PAYMENT_CARD_NUMBER
npx wrangler secret put PAYMENT_CARD_HOLDER
npx wrangler secret put PAYMENT_CARD_TYPE
```

The existing `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, and `TELEGRAM_WEBHOOK_SECRET` secrets are also required. The bot username is read from Telegram automatically. Customers can start checkout for a single project or their cart, open the generated bot link, and receive the order total and card details. The owner chat receives the order and project IDs plus the customer's account ID, name, and phone number; the project page and cart disclose this before checkout. After `/start`, customers can message the owner through the bot, and the owner can reply with `/reply <order-id> <message>`. Customers can send a receipt photo or PDF; the owner chat receives it with approve/reject buttons, and approving grants the ordered projects to the customer. If the owner chat is a group, set `TELEGRAM_OWNER_USER_ID` so only the owner can approve or reply.

User phone verification uses Eskiz SMS for registration, password recovery, and profile phone-number changes. Eskiz authentication is `POST https://notify.eskiz.uz/api/auth/login` with `email` and `password` as multipart form fields, as documented in the [official Eskiz Postman API collection](https://documenter.getpostman.com/view/663428/RzfmES4z). The collection says new users should register at [eskiz.uz/sms](https://eskiz.uz/sms) to obtain their login and password; existing Eskiz login credentials can be used. Put those values in the production Cloudflare Worker secrets below (do not use the SMS sender ID or a Bearer token as these login values):

```bash
npx wrangler secret put ESKIZ_EMAIL
npx wrangler secret put ESKIZ_PASSWORD
npx wrangler secret put ESKIZ_FROM
```

`ESKIZ_FROM` is optional and defaults to `4546`; set it to the sender name approved in the Eskiz contract. The production Worker sends real verification SMS for Uzbekistan (`+998`) registration, password recovery, and profile phone-number changes. Activate the account and sender and ensure it has balance before enabling those flows. Never add Eskiz credentials to frontend or `VITE_*` variables. Registration country is detected from the Cloudflare request location: Uzbekistan requires a fixed `+998` phone number and SMS verification; other countries use required email verification and do not send SMS. Registration email verification remains required in both cases.
