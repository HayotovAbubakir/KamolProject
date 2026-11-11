import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createTelegramPaymentToken,
  hashTelegramPaymentToken,
  isAuthorizedOwnerMessage,
  isAuthorizedPaymentCallback,
  parseTelegramOwnerReply,
} from '../src/telegram.js'

test('Telegram payment tokens are random URL-safe secrets stored as hashes', async () => {
  const first = createTelegramPaymentToken()
  const second = createTelegramPaymentToken()

  assert.match(first, /^[a-f0-9]{48}$/)
  assert.notEqual(first, second)
  assert.match(await hashTelegramPaymentToken(first), /^[a-f0-9]{64}$/)
  assert.notEqual(await hashTelegramPaymentToken(first), await hashTelegramPaymentToken(second))
})

test('owner message authorization is scoped to the configured chat and user', () => {
  const privateMessage = {
    from: { id: 12345 },
    chat: { id: 12345, type: 'private' },
  }
  assert.equal(isAuthorizedOwnerMessage(privateMessage, '12345'), true)
  assert.equal(isAuthorizedOwnerMessage({ ...privateMessage, from: { id: 99999 } }, '12345'), false)
  assert.equal(isAuthorizedOwnerMessage(privateMessage, '54321'), false)

  const groupMessage = {
    from: { id: 12345 },
    chat: { id: -9876, type: 'group' },
  }
  assert.equal(isAuthorizedOwnerMessage(groupMessage, '-9876'), false)
  assert.equal(isAuthorizedOwnerMessage(groupMessage, '-9876', '12345'), true)
  assert.equal(isAuthorizedOwnerMessage(groupMessage, '-9876', '54321'), false)
})

test('owner reply command requires an order ID and caps plain-text message size', () => {
  assert.deepEqual(parseTelegramOwnerReply('/reply ord-abc123 Hello customer'), {
    orderId: 'ord-abc123',
    message: 'Hello customer',
  })
  assert.deepEqual(parseTelegramOwnerReply('/reply@KamolBot ord-abc123 Hello customer'), {
    orderId: 'ord-abc123',
    message: 'Hello customer',
  })
  assert.equal(parseTelegramOwnerReply('/reply ord-abc123'), null)
  assert.equal(parseTelegramOwnerReply('/reply invalid-id Hello'), null)
  assert.equal(parseTelegramOwnerReply(`/reply ord-abc123 ${'a'.repeat(4000)}`).message.length, 3500)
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
