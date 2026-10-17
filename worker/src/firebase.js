const FIREBASE_SIGNING_KEYS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'

let cachedKeys = null
let keysExpireAt = 0

function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

function decodeJsonSegment(segment) {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(segment)))
}

async function getSigningKey(kid, forceRefresh = false) {
  if (!forceRefresh && cachedKeys && keysExpireAt > Date.now() && cachedKeys[kid]) {
    return cachedKeys[kid]
  }

  const response = await fetch(FIREBASE_SIGNING_KEYS_URL)
  if (!response.ok) throw new Error(`Firebase public key request failed (${response.status})`)
  const result = await response.json()
  if (!Array.isArray(result.keys)) throw new Error('Firebase returned an invalid public key set')

  cachedKeys = Object.fromEntries(result.keys.filter((key) => key.kid).map((key) => [key.kid, key]))
  const maxAge = Number(response.headers.get('cache-control')?.match(/max-age=(\d+)/)?.[1] || 3600)
  keysExpireAt = Date.now() + maxAge * 1000
  return cachedKeys[kid] || null
}

async function verifyTokenSignature(token) {
  const [encodedHeader, encodedPayload, encodedSignature] = token.split('.')
  if (!encodedHeader || !encodedPayload || !encodedSignature) return null

  let header
  let claims
  try {
    header = decodeJsonSegment(encodedHeader)
    claims = decodeJsonSegment(encodedPayload)
  } catch {
    return null
  }
  if (header.alg !== 'RS256' || !header.kid) return null

  try {
    let signingKey = await getSigningKey(header.kid)
    if (!signingKey) signingKey = await getSigningKey(header.kid, true)
    if (!signingKey) return null

    const key = await crypto.subtle.importKey(
      'jwk',
      signingKey,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    )
    const valid = await crypto.subtle.verify(
      { name: 'RSASSA-PKCS1-v1_5' },
      key,
      decodeBase64Url(encodedSignature),
      new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`),
    )
    return valid ? claims : null
  } catch (cause) {
    console.error('Firebase ID token signature verification failed', cause)
    throw cause
  }
}

export async function verifyFirebasePhoneToken(env, idToken, phone, pendingCreatedAt) {
  const projectId = String(env.FIREBASE_PROJECT_ID || '').trim()
  if (!projectId) return { ok: false, error: 'phone_auth_not_configured' }

  let claims
  try {
    claims = await verifyTokenSignature(idToken)
  } catch {
    return { ok: false, error: 'phone_auth_failed' }
  }
  const now = Math.floor(Date.now() / 1000)
  const authTime = Number(claims?.auth_time)
  const issuedAt = Number(claims?.iat)
  const expiresAt = Number(claims?.exp)
  if (
    !claims ||
    claims.aud !== projectId ||
    claims.iss !== `https://securetoken.google.com/${projectId}` ||
    !claims.sub ||
    claims.phone_number !== phone ||
    claims.firebase?.sign_in_provider !== 'phone' ||
    !Number.isFinite(authTime) ||
    authTime < Math.floor(new Date(pendingCreatedAt).getTime() / 1000) ||
    authTime > now + 60 ||
    !Number.isFinite(issuedAt) ||
    issuedAt > now + 60 ||
    !Number.isFinite(expiresAt) ||
    expiresAt <= now
  ) {
    return { ok: false, error: 'phone_code_invalid' }
  }
  return { ok: true }
}
