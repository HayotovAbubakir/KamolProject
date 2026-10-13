# Xavfsizlik tekshiruvi

**Sana:** 2026-10-13  
**Holat:** Aniqlangan yuqori xavfli zaiflik tuzatildi va production’ga chiqarildi.
**Cloudflare Worker versiyasi:** `fa95a36c-4efb-4e21-89a9-145867597af8`

## Aniqlangan muammo

| Daraja | Joylashuv | Muammo |
|---|---|---|
| Yuqori | `worker/src/index.js` — loyiha fayllariga ruxsat filtri va `/api/files/cover` | Xarid qilmagan foydalanuvchi loyiha javobidagi pullik fayl identifikatori va nomidan R2 kalitini taxmin qilishi mumkin edi. Muqova endpointi esa `projects/` prefiksidagi ixtiyoriy R2 obyektini tekshiruvsiz qaytarardi. |

## Amalga oshirilgan tuzatish

- Xarid qilmagan foydalanuvchilarga PDF, ZIP, kadastr va boshqa fayllarning identifikatori hamda nomi berilmaydi.
- Ommaga ruxsat etilgan galereya va biriktirmalar `showBeforePurchase` bo‘yicha filtrlanadi.
- Muqova endpointi faqat `projects.cover_image_key` ustunida aynan ro‘yxatdan o‘tgan kalitni qaytaradi.
- Pullik fayllarni beruvchi alohida endpoint xarid/owner tekshiruvini saqlab qoladi.

## Tekshiruvlar

- `node --test worker/test/access.test.js` — 3 ta test muvaffaqiyatli.
- `npm run build` — muvaffaqiyatli.
- `node --check worker/src/index.js` — muvaffaqiyatli.
- Jonli saytning 15 ta marshruti 320–1440 px dagi 90 o‘lcham kombinatsiyasida tekshirildi: gorizontal toshib chiqish va JavaScript xatosi kuzatilmadi.
- Jonli, autentifikatsiyasiz API tekshiruvida ijtimoiy feed layk metama’lumotini bermadi; o‘chirish so‘rovi `401` bilan rad etildi.
- Deploydan so‘ng autentifikatsiyasiz loyiha endpointida pullik fayl metama’lumotlari topilmadi (jonli katalogda ommaviy loyiha bo‘lmagan), ro‘yxatdan o‘tmagan muqova kaliti `404` qaytardi.

## Chegaralar

Bu tekshiruv kod tahlili va xavfsiz, o‘qish/yozmaslikka yo‘naltirilgan smoke-testlardan iborat. Ishlab chiqarish ma’lumotlariga qarshi brute-force, parol topishga urinish yoki ruxsatsiz ekspluatatsiya bajarilmadi. Mutlaq buzib bo‘lmaydigan tizimni kafolatlab bo‘lmaydi; uchinchi tomon xizmatlari, hisobga kirishni talab qiladigan oqimlar va to‘lov provayderi bilan to‘liq end-to-end sinovlar alohida ruxsatli muhitda bajarilishi kerak.
