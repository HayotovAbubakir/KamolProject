import assert from 'node:assert/strict'
import test from 'node:test'
import {
  isDefaultOwnerPassword,
  isOwnerUser,
  requireOwner,
  requireShopper,
  requireUser,
  requiresUzbekPhone,
} from '../src/authorization.js'

test('rejects the public default password for owner logins', () => {
  assert.equal(isDefaultOwnerPassword({ login: 'owner', role: 'owner' }, 'owner123'), true)
  assert.equal(isDefaultOwnerPassword({ login: 'owner', role: 'user' }, 'owner123'), false)
  assert.equal(isDefaultOwnerPassword({ login: 'customer', role: 'user' }, 'owner123'), false)
  assert.equal(isDefaultOwnerPassword({ login: 'owner', role: 'owner' }, 'different'), false)
})

test('owner access does not require phone verification', async () => {
  const owner = { login: 'owner', role: 'owner', phoneVerified: false }

  assert.equal(isOwnerUser(owner), true)
  assert.equal(requireUser(owner), null)
  assert.equal(requireOwner(owner), null)
  assert.deepEqual(await requireShopper(owner).json(), {
    ok: false,
    error: 'owner_shopping_disabled',
  })
})

test('unverified regular users still need phone verification', async () => {
  const user = { login: 'customer', role: 'user', country: 'UZ', phoneVerified: false }

  const denied = requireUser(user)
  assert.equal(denied.status, 403)
  assert.deepEqual(await denied.json(), { ok: false, error: 'phone_verification_required' })
  assert.equal(requireUser(user, true), null)
  assert.equal(requireShopper(user).status, 403)
  assert.equal(requireOwner(user).status, 403)
})

test('phone verification is only required for Uzbekistan accounts, regardless of IP', () => {
  const uzbek = { login: 'customer', role: 'user', country: 'UZ', phoneVerified: false }
  const international = { login: 'customer', role: 'user', country: 'US', phoneVerified: false }
  const legacyUzbek = { login: 'customer', role: 'user', phone: '+998901234567', phoneVerified: false }

  assert.equal(requiresUzbekPhone(uzbek), true)
  assert.equal(requiresUzbekPhone(international), false)
  assert.equal(requiresUzbekPhone(legacyUzbek), true)
  assert.equal(requireUser(uzbek).status, 403)
  assert.equal(requireUser(international), null)
})

test('owner access still requires the owner account identity and role', () => {
  assert.notEqual(requireOwner({ login: 'owner', role: 'user', phoneVerified: true }), null)
  assert.notEqual(requireOwner({ login: 'customer', role: 'owner', phoneVerified: true }), null)
  assert.equal(requireOwner(null).status, 401)
})
