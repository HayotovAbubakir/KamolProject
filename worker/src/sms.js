const ESKIZ_API = 'https://notify.eskiz.uz/api'
const MAX_LOGGED_RESPONSE_LENGTH = 2000

function redactResponseValue(value, secrets, key = '') {
  if (/token|password|authorization|phone|mobile|email|otp|code/i.test(key)) {
    return '[redacted]'
  }
  if (Array.isArray(value)) return value.map((item) => redactResponseValue(item, secrets))
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([childKey, childValue]) => [
        childKey,
        redactResponseValue(childValue, secrets, childKey),
      ]),
    )
  }
  if (typeof value !== 'string') return value

  let text = value
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[redacted-token]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[redacted-email]')
    .replace(/(?<!\d)\+?\d[\d\s().-]{7,}\d(?!\d)/g, '[redacted-number]')
    .replace(/\b\d{6}\b/g, '[redacted-code]')
  for (const secret of secrets) {
    if (secret) text = text.split(secret).join('[redacted-secret]')
  }
  return text.slice(0, MAX_LOGGED_RESPONSE_LENGTH)
}

function parseResponseBody(rawBody) {
  try {
    return JSON.parse(rawBody)
  } catch (parseError) {
    return {
      unparsed: rawBody,
      parseError: parseError instanceof Error ? parseError.name : 'parse_error',
    }
  }
}

async function responsePayload(response, operation, env) {
  const rawBody = await response.text()
  const payload = parseResponseBody(rawBody)
  const body = JSON.stringify(redactResponseValue(payload, [
    String(env.ESKIZ_EMAIL || ''),
    String(env.ESKIZ_PASSWORD || ''),
  ]))
  console[response.ok ? 'log' : 'error'](
    'eskiz_api_response',
    JSON.stringify({
      operation,
      httpStatus: response.status,
      body: body?.slice(0, MAX_LOGGED_RESPONSE_LENGTH) || '',
    }),
  )
  return { payload, safeBody: body || '' }
}

async function requestEskizToken(env, fetchImpl) {
  const email = String(env.ESKIZ_EMAIL || '').trim()
  const password = String(env.ESKIZ_PASSWORD || '').trim()
  if (!email || !password) {
    return { ok: false, httpStatus: null, error: 'sms_not_configured' }
  }

  try {
    const form = new FormData()
    form.set('email', email)
    form.set('password', password)
    const response = await fetchImpl(`${ESKIZ_API}/auth/login`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(10000),
    })
    const { payload } = await responsePayload(response, 'auth', env)
    if (!response.ok) {
      return {
        ok: false,
        httpStatus: response.status,
        error: `eskiz_auth_http_${response.status}`,
      }
    }

    const token = String(payload?.data?.token || '').trim()
    if (!token) {
      return { ok: false, httpStatus: response.status, error: 'eskiz_auth_token_missing' }
    }
    return { ok: true, httpStatus: response.status, token }
  } catch (err) {
    console.error(
      'eskiz_auth_request_failed',
      err instanceof Error ? err.name : 'request_failed',
    )
    return { ok: false, httpStatus: null, error: 'eskiz_auth_request_failed' }
  }
}

export async function sendUserSms(env, phone, message, fetchImpl = fetch) {
  const mobile = String(phone || '').replace(/\D/g, '')
  const text = String(message || '').trim().slice(0, 1000)
  if (!mobile || !text) return { ok: false, error: 'sms_not_configured' }

  const auth = await requestEskizToken(env, fetchImpl)
  if (!auth.ok) {
    return { ok: false, error: auth.error, authHttpStatus: auth.httpStatus }
  }

  try {
    const form = new FormData()
    form.set('mobile_phone', mobile)
    form.set('message', text)
    form.set('from', String(env.ESKIZ_FROM || '4546').trim())
    const response = await fetchImpl(`${ESKIZ_API}/message/sms/send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${auth.token}` },
      body: form,
      signal: AbortSignal.timeout(10000),
    })
    const { payload: result, safeBody } = await responsePayload(response, 'send', env)
    if (!response.ok) {
      return {
        ok: false,
        error: `eskiz_send_http_${response.status}`,
        authHttpStatus: auth.httpStatus,
        httpStatus: response.status,
        providerStatus: typeof result?.status === 'string' ? result.status : null,
        responseBody: safeBody,
      }
    }
    if (result?.status !== 'waiting' && result?.status !== 'success') {
      return {
        ok: false,
        error: 'eskiz_send_rejected',
        authHttpStatus: auth.httpStatus,
        httpStatus: response.status,
        providerStatus: typeof result?.status === 'string' ? result.status : null,
        responseBody: safeBody,
      }
    }
    return {
      ok: true,
      delivery: 'accepted_by_eskiz',
      authHttpStatus: auth.httpStatus,
      httpStatus: response.status,
      providerStatus: result.status,
      responseBody: safeBody,
    }
  } catch (err) {
    console.error(
      'eskiz_send_request_failed',
      err instanceof Error ? err.name : 'request_failed',
    )
    return {
      ok: false,
      error: 'eskiz_send_request_failed',
      authHttpStatus: auth.httpStatus,
      httpStatus: null,
    }
  }
}

export function formatSmsVerificationMessage(code, locale = 'uz', purpose) {
  const messages = {
    login: {
      uz: `Kamol Project saytiga kirish kodi: ${code}`,
      ru: `Код входа на сайт Kamol Project: ${code}`,
      en: `Kamol Project site sign-in code: ${code}`,
    },
    register: {
      uz: `Kamol Project saytida ro'yxatdan o'tish kodi: ${code}`,
      ru: `Код регистрации на сайте Kamol Project: ${code}`,
      en: `Kamol Project site registration code: ${code}`,
    },
    reset: {
      uz: `Kamol Project saytida parolni tiklash kodi: ${code}`,
      ru: `Код сброса пароля на сайте Kamol Project: ${code}`,
      en: `Kamol Project site password reset code: ${code}`,
    },
    profile: {
      uz: `Kamol Project profiliga telefonni bog'lash kodi: ${code}`,
      ru: `Код привязки телефона к профилю Kamol Project: ${code}`,
      en: `Kamol Project profile phone-linking code: ${code}`,
    },
  }
  const purposeMessages = messages[purpose]
  if (!purposeMessages) throw new Error(`Unsupported SMS verification purpose: ${purpose}`)
  return purposeMessages[['uz', 'ru', 'en'].includes(locale) ? locale : 'uz']
}
