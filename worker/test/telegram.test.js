import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createTelegramPaymentToken,
  hashTelegramPaymentToken,
  isAuthorizedPaymentCallback,
} from '../src/telegram.js'

test('Telegram payment tokens are random URL-safe secrets stored as hashes', async () => {
  const first = createTelegramPaymentToken()
  const second = createTelegramPaymentToken()

  assert.match(first, /^[a-f0-9]{48}$/)
  assert.notEqual(first, second)
  assert.match(await hashTelegramPaymentToken(first), /^[a-f0-9]{64}$/)
  assert.notEqual(await hashTelegramPaymentToken(first), await hashTelegramPaymentToken(second))
})

test('payment confirmation only accepts the owner chat and account', () => {
  const callback = {
    from: { id: 12345 },
    message: { chat: { id: 12345, type: 'private' } },
  }

  assert.equal(isAuthorizedPaymentCallback(callback, '12345'), true)
  assert.equal(isAuthorizedPaymentCallback(callback, '54321'), false)
  assert.equal(isAuthorizedPaymentCallback({
    ...callback,
    from: { id: 99999 },
  }, '12345'), false)
})

test('group confirmations require an explicit owner Telegram user ID', () => {
  const callback = {
    from: { id: 12345 },
    message: { chat: { id: -9876, type: 'group' } },
  }

  assert.equal(isAuthorizedPaymentCallback(callback, '-9876'), false)
  assert.equal(isAuthorizedPaymentCallback(callback, '-9876', '12345'), true)
  assert.equal(isAuthorizedPaymentCallback(callback, '-9876', '54321'), false)
})
