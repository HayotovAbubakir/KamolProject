import assert from 'node:assert/strict'
import test from 'node:test'
import {
  formatSmsVerificationMessage,
  sendUserSms,
} from '../src/sms.js'

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status })
}

test('Eskiz sends the SMS to the requested phone with multipart fields and a Bearer token', async () => {
  const requests = []
  const fetchImpl = async (url, options) => {
    requests.push({ url, options })
    return requests.length === 1
      ? jsonResponse({ data: { token: 'temporary-token' } })
      : jsonResponse({ id: 'sms-request-id', message: 'Waiting for SMS provider', status: 'waiting' })
  }

  const result = await sendUserSms({
    ESKIZ_EMAIL: 'account@example.com',
    ESKIZ_PASSWORD: 'secret',
  }, '+998 90 123 45 67', 'Kamol Project site sign-in code: 123456', fetchImpl)

  assert.deepEqual(result, {
    ok: true,
    delivery: 'accepted_by_eskiz',
    authHttpStatus: 200,
    httpStatus: 200,
    providerStatus: 'waiting',
    responseBody: '{"id":"sms-request-id","message":"Waiting for SMS provider","status":"waiting"}',
  })
  assert.equal(requests[0].url, 'https://notify.eskiz.uz/api/auth/login')
  assert.equal(requests[0].options.body.get('email'), 'account@example.com')
  assert.equal(requests[0].options.body.get('password'), 'secret')
  assert.equal(requests[1].url, 'https://notify.eskiz.uz/api/message/sms/send')
  assert.equal(
    requests[1].options.headers.Authorization,
    ['Bearer', 'temporary-token'].join(' '),
  )
  assert.equal(requests[1].options.body.get('mobile_phone'), '998901234567')
  assert.equal(
    requests[1].options.body.get('message'),
    'Kamol Project site sign-in code: 123456',
  )
  assert.equal(requests[1].options.body.get('from'), '4546')
})

test('Eskiz verification messages exactly match all approved purpose and locale templates', () => {
  const messages = {
    login: {
      uz: 'Kamol Project saytiga kirish kodi: 123456',
      ru: 'Код входа на сайт Kamol Project: 123456',
      en: 'Kamol Project site sign-in code: 123456',
    },
    register: {
      uz: 'Kamol Project saytida ro\'yxatdan o\'tish kodi: 123456',
      ru: 'Код регистрации на сайте Kamol Project: 123456',
      en: 'Kamol Project site registration code: 123456',
    },
    reset: {
      uz: 'Kamol Project saytida parolni tiklash kodi: 123456',
      ru: 'Код сброса пароля на сайте Kamol Project: 123456',
      en: 'Kamol Project site password reset code: 123456',
    },
    profile: {
      uz: 'Kamol Project profiliga telefonni bog\'lash kodi: 123456',
      ru: 'Код привязки телефона к профилю Kamol Project: 123456',
      en: 'Kamol Project profile phone-linking code: 123456',
    },
  }
  for (const [purpose, localized] of Object.entries(messages)) {
    for (const [locale, expected] of Object.entries(localized)) {
      const message = formatSmsVerificationMessage('123456', locale, purpose)
      assert.equal(message, expected)
    }
  }
  assert.equal(formatSmsVerificationMessage('123456', 'unknown', 'login'), messages.login.uz)
  assert.equal(formatSmsVerificationMessage('123456', undefined, 'login'), messages.login.uz)
  assert.throws(
    () => formatSmsVerificationMessage('123456', 'uz', 'unknown'),
    /Unsupported SMS verification purpose/,
  )
})

test('SMS is not attempted when the recipient is missing', async () => {
  let requested = false
  const fetchImpl = async () => {
    requested = true
    throw new Error('unexpected request')
  }

  const result = await sendUserSms({
    ESKIZ_EMAIL: 'account@example.com',
    ESKIZ_PASSWORD: 'secret',
  }, '', 'Verification code', fetchImpl)

  assert.deepEqual(result, { ok: false, error: 'sms_not_configured' })
  assert.equal(requested, false)
})

test('Eskiz auth failures include HTTP status, sanitize logs, and prevent SMS sends', async () => {
  const logged = []
  const originalError = console.error
  const originalLog = console.log
  console.error = (...args) => logged.push(args.join(' '))
  console.log = (...args) => logged.push(args.join(' '))

  try {
    let requests = 0
    const fetchImpl = async () => {
      requests += 1
      return jsonResponse({
        message: 'Invalid credentials for account@example.com',
        password: 'private-password',
        phone: '+998901234567',
        code: '123456',
      }, 401)
    }
    const result = await sendUserSms({
      ESKIZ_EMAIL: 'account@example.com',
      ESKIZ_PASSWORD: 'private-password',
    }, '+998901234567', 'Verification code: 123456', fetchImpl)

    assert.deepEqual(result, {
      ok: false,
      error: 'eskiz_auth_http_401',
      authHttpStatus: 401,
    })
    assert.equal(requests, 1)
    const logs = logged.join('\n')
    assert.match(logs, /httpStatus.*401/)
    assert.match(logs, /Invalid credentials/)
    assert.doesNotMatch(logs, /private-password|account@example\.com|\+998901234567|123456/)
    assert.match(logs, /\[redacted\]/)

  } finally {
    console.error = originalError
    console.log = originalLog
  }
})

test('Eskiz application-level SMS rejection is reported', async () => {
  let calls = 0
  const result = await sendUserSms({
    ESKIZ_EMAIL: 'account@example.com',
    ESKIZ_PASSWORD: 'secret',
  }, '+998901234567', 'Verification code', async () => {
    calls += 1
    return calls === 1
      ? jsonResponse({ data: { token: 'temporary-token' } })
      : jsonResponse({ status: 'rejected', message: 'sender is not approved' })
  })

  assert.deepEqual(result, {
    ok: false,
    error: 'eskiz_send_rejected',
    authHttpStatus: 200,
    httpStatus: 200,
    providerStatus: 'rejected',
    responseBody: '{"status":"rejected","message":"sender is not approved"}',
  })
})

test('SMS response body returned to the owner redacts sensitive fields', async () => {
  let calls = 0
  const result = await sendUserSms({
    ESKIZ_EMAIL: 'account@example.com',
    ESKIZ_PASSWORD: 'secret',
  }, '+998901234567', 'Verification code', async () => {
    calls += 1
    return calls === 1
      ? jsonResponse({ data: { token: 'temporary-token' } })
      : jsonResponse({
          status: 'waiting',
          phone: '+998901234567',
          code: '123456',
          token: 'secret-token',
        })
  })

  assert.equal(
    result.responseBody,
    '{"status":"waiting","phone":"[redacted]","code":"[redacted]","token":"[redacted]"}',
  )
  assert.doesNotMatch(result.responseBody, /998901234567|123456|secret-token/)
})
