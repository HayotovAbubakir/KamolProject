import assert from 'node:assert/strict'
import test from 'node:test'
import { formatSmsVerificationMessage, sendUserSms } from '../src/sms.js'

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status })
}

test('Eskiz sends the SMS to the requested user phone number', async () => {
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
  }, '+998 90 123 45 67', 'Kamol Project verification code: 123456', fetchImpl)

  assert.deepEqual(result, { ok: true })
  assert.equal(requests[0].url, 'https://notify.eskiz.uz/api/auth/login')
  assert.equal(requests[0].options.body.get('email'), 'account@example.com')
  assert.equal(requests[0].options.body.get('password'), 'secret')
  assert.equal(requests[1].url, 'https://notify.eskiz.uz/api/message/sms/send')
  assert.equal(requests[1].options.headers.Authorization, 'Bearer temporary-token')
  assert.equal(requests[1].options.body.get('mobile_phone'), '998901234567')
  assert.equal(
    requests[1].options.body.get('message'),
    'Kamol Project verification code: 123456',
  )
  assert.equal(requests[1].options.body.get('from'), '4546')
})

test('Eskiz verification messages are localized', () => {
  assert.equal(
    formatSmsVerificationMessage('123456', 'uz'),
    'Kamol Project tasdiqlash kodi: 123456. Kod 10 daqiqa amal qiladi.',
  )
  assert.match(formatSmsVerificationMessage('123456', 'ru'), /123456/)
  assert.match(formatSmsVerificationMessage('123456', 'en'), /123456/)
})

test('SMS is not attempted when Eskiz credentials or recipient are missing', async () => {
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

test('Eskiz API failures are reported without exposing credentials', async () => {
  const result = await sendUserSms({
    ESKIZ_EMAIL: 'account@example.com',
    ESKIZ_PASSWORD: 'secret',
  }, '+998901234567', 'Verification code', async () => new Response('unauthorized', { status: 401 }))

  assert.deepEqual(result, { ok: false, error: 'eskiz_auth_http_401' })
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
      : jsonResponse({ status: 'rejected' })
  })

  assert.deepEqual(result, { ok: false, error: 'eskiz_send_rejected' })
})
