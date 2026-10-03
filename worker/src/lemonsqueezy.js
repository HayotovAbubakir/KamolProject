/** Lemon Squeezy Checkout + webhook helpers */

export async function createLemonCheckout(env, {
  orderId,
  userId,
  email,
  totalUsd,
  productName,
  redirectUrl,
}) {
  const apiKey = env.LEMON_SQUEEZY_API_KEY
  const storeId = env.LEMON_SQUEEZY_STORE_ID
  const variantId = env.LEMON_SQUEEZY_VARIANT_ID
  if (!apiKey || !storeId || !variantId) {
    const err = new Error('lemonsqueezy_not_configured')
    err.code = 'lemonsqueezy_not_configured'
    throw err
  }

  const customPrice = Math.max(100, Math.round(Number(totalUsd) * 100))
  const body = {
    data: {
      type: 'checkouts',
      attributes: {
        custom_price: customPrice,
        product_options: {
          name: String(productName || 'Kamol Project').slice(0, 150),
          description: `Order ${orderId}`,
          redirect_url: redirectUrl,
        },
        checkout_options: {
          embed: false,
          media: false,
          logo: true,
        },
        checkout_data: {
          email: email || undefined,
          custom: {
            order_id: orderId,
            user_id: userId,
          },
        },
      },
      relationships: {
        store: { data: { type: 'stores', id: String(storeId) } },
        variant: { data: { type: 'variants', id: String(variantId) } },
      },
    },
  }

  const res = await fetch('https://api.lemonsqueezy.com/v1/checkouts', {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.api+json',
      'Content-Type': 'application/vnd.api+json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  })
  const data = await res.json()
  if (!res.ok) {
    const err = new Error(data?.errors?.[0]?.detail || 'lemonsqueezy_error')
    err.code = 'lemonsqueezy_error'
    err.data = data
    throw err
  }
  const url = data?.data?.attributes?.url
  if (!url) {
    const err = new Error('lemonsqueezy_no_url')
    err.code = 'lemonsqueezy_error'
    throw err
  }
  return { url, checkoutId: data?.data?.id }
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false
  let out = 0
  for (let i = 0; i < a.length; i += 1) out |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return out === 0
}

export async function verifyLemonWebhook(payload, signatureHex, secret) {
  if (!secret || !signatureHex) return false
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signed = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload))
  const hex = [...new Uint8Array(signed)].map((b) => b.toString(16).padStart(2, '0')).join('')
  return timingSafeEqual(hex, String(signatureHex).toLowerCase())
}
