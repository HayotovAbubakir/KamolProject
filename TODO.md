# Kamol Project — UI / deploy audit

Port: **5173** (Vite). Backend: **Cloudflare Worker + D1 + R2** (Supabase yo‘q).
Audit: Playwright MCP (`.cursor/mcp.json`) + `npm run ui:audit`.

## Bajarildi

- [x] Modallar: `AuthModal` → `ModalPortal`, z-index 280, ichki scroll, `max-height`
- [x] Modal ochiqligida orqa sahifa scroll bo‘lishi (`html:has(body.modal-open)`)
- [x] `project-order-backdrop` z-index 280
- [x] Bosh sahifa: bosqich tugmalari (01–06) `.editorial-hero-copy` ostida qolib bosilmasdi
- [x] Profil menyusi: "account.login" kaliti (uz tarjima yo‘q edi)
- [x] Chat (owner + foydalanuvchi): ochilganda butun sahifa pastga sakrardi (`scrollIntoView`)
- [x] Chat bubble kontrasti (light + dark)
- [x] ru: `footer.place` o‘zbekcha qolgan edi
- [x] Worker lint: ishlatilmagan `total`, `click.js` payload
- [x] Tekshirildi: auth/register, buyurtma modali + dropdown, o‘chirish tasdiqlash, 14 sahifa (desktop + 390px), dark/light kontrast, owner tablari
- [x] `npm run build` — OK

## Mobil pastki menyu

- [x] `MobileDock` desktopda yashirin (boshqa chat tuzatdi)
- [x] Bosh sahifa bosqich tugmalari va progress chizig‘i dock ustiga ko‘tarildi
- [x] "Loyihalarni ko‘rish" doirasida matn sig‘madi — telefonda 84px + kichikroq shrift
- [x] Deploy → https://kamolproject.hayotovabubakir.workers.dev (version `1ec1c55c`)

## Cloudflare

`.env` da faqat `VITE_GOOGLE_CLIENT_ID`. Worker `[vars]` — `wrangler.toml`. To‘lov kalitlari bo‘lsa: `npx wrangler secret put NAME`.
