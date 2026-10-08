const SUBJECTS = {
  register: {
    uz: 'Kamol Project — email tasdiqlash kodi',
    ru: 'Kamol Project — код подтверждения email',
    en: 'Kamol Project — email verification code',
  },
  google: {
    uz: 'Kamol Project — Google kirish kodi',
    ru: 'Kamol Project — код входа через Google',
    en: 'Kamol Project — Google sign-in code',
  },
}

function buildHtml(code, locale, kind) {
  const lead =
    kind === 'google'
      ? locale === 'ru'
        ? 'Код для входа в Kamol Project через Google:'
        : locale === 'en'
          ? 'Your code to continue Kamol Project with Google:'
          : 'Kamol Project ga Google orqali kirish kodingiz:'
      : locale === 'ru'
        ? 'Ваш код для регистрации на Kamol Project:'
        : locale === 'en'
          ? 'Your Kamol Project registration code:'
          : 'Kamol Project da ro‘yxatdan o‘tish kodingiz:'
  return `<!DOCTYPE html><html><body style="font-family:system-ui,sans-serif;line-height:1.5;color:#111">
<p>${lead}</p>
<p style="font-size:28px;font-weight:700;letter-spacing:0.2em">${code}</p>
<p style="color:#666;font-size:14px">10 daqiqa amal qiladi. Agar siz so‘ramagan bo‘lsangiz, xabarni e’tiborsiz qoldiring.</p>
</body></html>`
}

export async function sendRegisterCodeEmail(env, { to, code, locale = 'uz', kind = 'register' }) {
  const apiKey = String(env.RESEND_API_KEY || '').trim()
  if (!apiKey) return { ok: false, error: 'email_not_configured' }

  const from = String(env.MAIL_FROM || 'Kamol Project <onboarding@resend.dev>').trim()
  const subjects = SUBJECTS[kind] || SUBJECTS.register
  const subject = subjects[locale] || subjects.uz

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      html: buildHtml(code, locale, kind),
    }),
  })

  if (!res.ok) {
    return { ok: false, error: 'email_send_failed' }
  }
  return { ok: true }
}
