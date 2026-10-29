const ESKIZ_API = 'https://notify.eskiz.uz/api'

async function responseJson(response, operation) {
  try {
    return await response.json()
  } catch {
    throw new Error(`eskiz_${operation}_invalid_response`)
  }
}

export async function sendUserSms(env, phone, message, fetchImpl = fetch) {
  const email = String(env.ESKIZ_EMAIL || '').trim()
  const password = String(env.ESKIZ_PASSWORD || '').trim()
  const mobile = String(phone || '').replace(/\D/g, '')
  const text = String(message || '').trim().slice(0, 1000)
  if (!email || !password || !mobile || !text) {
    return { ok: false, error: 'sms_not_configured' }
  }

  try {
    const authForm = new FormData()
    authForm.set('email', email)
    authForm.set('password', password)
    const authResponse = await fetchImpl(`${ESKIZ_API}/auth/login`, {
      method: 'POST',
      body: authForm,
      signal: AbortSignal.timeout(10000),
    })
    if (!authResponse.ok) throw new Error(`eskiz_auth_http_${authResponse.status}`)
    const auth = await responseJson(authResponse, 'auth')
    const token = String(auth?.data?.token || '').trim()
    if (!token) throw new Error('eskiz_auth_token_missing')

    const form = new FormData()
    form.set('mobile_phone', mobile)
    form.set('message', text)
    form.set('from', String(env.ESKIZ_FROM || '4546').trim())
    const smsResponse = await fetchImpl(`${ESKIZ_API}/message/sms/send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
      signal: AbortSignal.timeout(10000),
    })
    if (!smsResponse.ok) throw new Error(`eskiz_send_http_${smsResponse.status}`)
    const result = await responseJson(smsResponse, 'send')
    if (result?.status !== 'waiting' && result?.status !== 'success') {
      throw new Error('eskiz_send_rejected')
    }
    return { ok: true }
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'eskiz_request_failed'
    console.error('user_sms_send_failed', reason)
    return { ok: false, error: reason }
  }
}

export function formatSmsVerificationMessage(code, locale = 'uz') {
  const messages = {
    uz: `Kamol Project tasdiqlash kodi: ${code}. Kod 10 daqiqa amal qiladi.`,
    ru: `Код подтверждения Kamol Project: ${code}. Код действует 10 минут.`,
    en: `Kamol Project verification code: ${code}. It expires in 10 minutes.`,
  }
  return messages[locale] || messages.uz
}
