import assert from 'node:assert/strict'
import test from 'node:test'
import { Buffer } from 'node:buffer'
import { generateKeyPairSync, sign } from 'node:crypto'
import { verifyFirebasePhoneToken } from '../src/firebase.js'
import { safeUser } from '../src/utils.js'

const originalFetch = globalThis.fetch
const env = { FIREBASE_PROJECT_ID: 'kamol-test' }
const pendingCreatedAt = new Date(Date.now() - 60 * 1000).toISOString()
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const publicJwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key', alg: 'RS256' }

test('phone verification status is only true after a timestamp is stored', () => {
  assert.equal(safeUser({ id: 'legacy-user', login: 'legacy-user' }).phoneVerified, false)
  assert.equal(
    safeUser({
      id: 'verified-user',
      login: 'verified-user',
      phone_verified_at: new Date().toISOString(),
    }).phoneVerified,
    true,
  )
})

function tokenFor(overrides = {}, kid = 'test-key') {
  const now = Math.floor(Date.now() / 1000)
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const header = encode({ alg: 'RS256', typ: 'JWT', kid })
  const claims = encode({
    aud: 'kamol-test',
    iss: 'https://securetoken.google.com/kamol-test',
    sub: 'firebase-user-1',
    phone_number: '+998901234567',
    auth_time: Math.floor(Date.parse(pendingCreatedAt) / 1000) + 1,
    iat: now,
    exp: now + 3600,
    firebase: { sign_in_provider: 'phone' },
    ...overrides,
  })
  const signed = `${header}.${claims}`
  const signature = sign('RSA-SHA256', Buffer.from(signed), privateKey).toString('base64url')
  return `${signed}.${signature}`
}

function mockSigningKeyService() {
  globalThis.fetch = async (url) => {
    assert.equal(
      url,
      'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
    )
    return Response.json(
      { keys: [publicJwk] },
      { headers: { 'cache-control': 'public, max-age=3600' } },
    )
  }
}

test('Firebase phone verification requires a project ID', async () => {
  globalThis.fetch = async () => assert.fail('Firebase lookup must not run without configuration')
  try {
    assert.deepEqual(
      await verifyFirebasePhoneToken({}, tokenFor(), '+998901234567', pendingCreatedAt),
      { ok: false, error: 'phone_auth_not_configured' },
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Firebase verifies the ID-token signature and its phone-auth claims', async () => {
  mockSigningKeyService()
  try {
    assert.deepEqual(
      await verifyFirebasePhoneToken(env, tokenFor(), '+998901234567', pendingCreatedAt),
      { ok: true },
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Firebase rejects tokens with invalid project, phone, provider, or signup time', async () => {
  const invalidClaims = [
    { aud: 'another-project' },
    { phone_number: '+998991234567' },
    { firebase: { sign_in_provider: 'password' } },
    { auth_time: Math.floor(Date.parse(pendingCreatedAt) / 1000) - 1 },
  ]
  mockSigningKeyService()
  try {
    for (const claims of invalidClaims) {
      assert.deepEqual(
        await verifyFirebasePhoneToken(env, tokenFor(claims), '+998901234567', pendingCreatedAt),
        { ok: false, error: 'phone_code_invalid' },
      )
    }
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Firebase rejects invalid signatures and expired tokens', async () => {
  mockSigningKeyService()
  try {
    const token = tokenFor()
    const [header, claims, signature] = token.split('.')
    const corruptedSignature = Buffer.from(signature, 'base64url')
    corruptedSignature[0] ^= 1
    const alteredToken = `${header}.${claims}.${corruptedSignature.toString('base64url')}`
    assert.deepEqual(
      await verifyFirebasePhoneToken(env, alteredToken, '+998901234567', pendingCreatedAt),
      { ok: false, error: 'phone_code_invalid' },
    )
    assert.deepEqual(
      await verifyFirebasePhoneToken(
        env,
        tokenFor({ exp: Math.floor(Date.now() / 1000) - 1 }),
        '+998901234567',
        pendingCreatedAt,
      ),
      { ok: false, error: 'phone_code_invalid' },
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Firebase reports signing-key service outages explicitly', async () => {
  globalThis.fetch = async () => new Response(null, { status: 503 })
  try {
    assert.deepEqual(
      await verifyFirebasePhoneToken(
        env,
        tokenFor({}, 'outage-test-key'),
        '+998901234567',
        pendingCreatedAt,
      ),
      { ok: false, error: 'phone_auth_failed' },
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})
