export async function stripeForm(env, path, params) {
  if (!env.STRIPE_SECRET_KEY) {
    const err = new Error('stripe_not_configured')
    err.code = 'stripe_not_configured'
    throw err
  }
  const body = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value == null) continue
    body.set(key, String(value))
  }
  const res = await fetch(`https://api.stripe.com/v1${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  })
  const data = await res.json()
  if (!res.ok) {
    const err = new Error(data?.error?.message || 'stripe_error')
    err.code = data?.error?.code || 'stripe_error'
    err.data = data
    throw err
  }
  return data
}

export async function stripeGet(env, path) {
  if (!env.STRIPE_SECRET_KEY) {
    const err = new Error('stripe_not_configured')
    err.code = 'stripe_not_configured'
    throw err
  }
  const res = await fetch(`https://api.stripe.com/v1${path}`, {
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
    },
  })
  const data = await res.json()
  if (!res.ok) {
    const err = new Error(data?.error?.message || 'stripe_error')
    err.code = data?.error?.code || 'stripe_error'
    throw err
  }
  return data
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false
  let out = 0
  for (let i = 0; i < a.length; i += 1) out |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return out === 0
}

export async function verifyStripeWebhook(payload, signatureHeader, secret) {
  if (!secret || !signatureHeader) return false
  const items = {}
  for (const part of signatureHeader.split(',')) {
    const [k, ...rest] = part.trim().split('=')
    const v = rest.join('=')
    if (!items[k]) items[k] = []
    items[k].push(v)
  }
  const timestamp = items.t?.[0]
  const candidates = items.v1 || []
  if (!timestamp || !candidates.length) return false

  const age = Math.abs(Date.now() / 1000 - Number(timestamp))
  if (age > 60 * 5) return false

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signed = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(`${timestamp}.${payload}`),
  )
  const hex = [...new Uint8Array(signed)].map((b) => b.toString(16).padStart(2, '0')).join('')
  return candidates.some((candidate) => timingSafeEqual(hex, candidate))
}
