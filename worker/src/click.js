import { createHash } from 'node:crypto'

/**
 * Click.uz merchant prepare/complete + hosted pay URL.
 * Amount is UZS (not tiyin).
 */

function md5hex(message) {
  return createHash('md5').update(String(message), 'utf8').digest('hex')
}

export function usdToClickUzs(usd, rate) {
  const uzs = Number(usd) * Number(rate || 12500)
  return Math.max(1000, Math.round(uzs * 100) / 100)
}

export function clickConfigured(env) {
  return Boolean(env.CLICK_MERCHANT_ID && env.CLICK_SERVICE_ID && env.CLICK_SECRET_KEY)
}

export function buildClickPayUrl(env, { orderId, amountUzs, returnUrl }) {
  if (!clickConfigured(env)) {
    const err = new Error('click_not_configured')
    err.code = 'click_not_configured'
    throw err
  }
  const params = new URLSearchParams({
    service_id: String(env.CLICK_SERVICE_ID),
    merchant_id: String(env.CLICK_MERCHANT_ID),
    amount: String(amountUzs),
    transaction_param: String(orderId),
  })
  if (env.CLICK_MERCHANT_USER_ID) {
    params.set('merchant_user_id', String(env.CLICK_MERCHANT_USER_ID))
  }
  if (returnUrl) params.set('return_url', returnUrl)
  const base = env.CLICK_PAY_URL || 'https://my.click.uz/services/pay'
  return `${base}?${params.toString()}`
}

function clickSign(env, params) {
  return md5hex(
    `${params.click_trans_id}${params.service_id}${env.CLICK_SECRET_KEY}${params.merchant_trans_id}${params.amount}${params.action}${params.sign_time}`,
  )
}

function clickReply(extra, error = 0, errorNote = 'Success') {
  return {
    error,
    error_note: errorNote,
    ...extra,
  }
}

function prepareIdFromOrder(orderId) {
  let hash = 0
  for (const ch of String(orderId)) hash = (hash * 31 + ch.charCodeAt(0)) | 0
  return Math.abs(hash) || 1
}

async function readClickParams(request) {
  const url = new URL(request.url)
  const fromQuery = Object.fromEntries(url.searchParams.entries())
  const contentType = request.headers.get('content-type') || ''
  if (request.method === 'GET') return fromQuery
  if (contentType.includes('json')) {
    try {
      return { ...fromQuery, ...(await request.json()) }
    } catch {
      return fromQuery
    }
  }
  const text = await request.text()
  const body = Object.fromEntries(new URLSearchParams(text).entries())
  return { ...fromQuery, ...body }
}

export async function handleClickMerchant(request, env, { fulfillPaidOrder }) {
  if (!clickConfigured(env)) {
    return clickReply({}, -1, 'Click is not configured')
  }

  const raw = await readClickParams(request)
  const params = {
    click_trans_id: String(raw.click_trans_id || ''),
    service_id: String(raw.service_id || ''),
    click_paydoc_id: String(raw.click_paydoc_id || ''),
    merchant_trans_id: String(raw.merchant_trans_id || ''),
    amount: String(raw.amount || ''),
    action: String(raw.action ?? ''),
    error: String(raw.error || '0'),
    error_note: String(raw.error_note || ''),
    sign_time: String(raw.sign_time || ''),
    sign_string: String(raw.sign_string || ''),
    merchant_prepare_id: String(raw.merchant_prepare_id || ''),
  }

  if (params.service_id && params.service_id !== String(env.CLICK_SERVICE_ID)) {
    return clickReply({ click_trans_id: params.click_trans_id }, -5, 'Service not found')
  }

  if (clickSign(env, params).toLowerCase() !== params.sign_string.toLowerCase()) {
    return clickReply({ click_trans_id: params.click_trans_id }, -1, 'Sign check failed')
  }

  const order = await env.DB.prepare('SELECT * FROM orders WHERE id = ?')
    .bind(params.merchant_trans_id)
    .first()
  if (!order) {
    return clickReply({ click_trans_id: params.click_trans_id }, -5, 'Order not found')
  }

  let payload = {}
  try {
    payload = order.payload ? JSON.parse(order.payload) : {}
  } catch {
    payload = {}
  }

  const expected = Number(payload.clickAmountUzs || 0)
  const got = Number(params.amount)
  if (!expected || Math.abs(expected - got) > 1) {
    return clickReply(
      { click_trans_id: params.click_trans_id, merchant_trans_id: params.merchant_trans_id },
      -2,
      'Incorrect amount',
    )
  }

  const merchantPrepareId = Number(payload.clickPrepareId || prepareIdFromOrder(order.id))

  if (params.action === '0') {
    if (order.status === 'paid') {
      return clickReply(
        {
          click_trans_id: Number(params.click_trans_id),
          merchant_trans_id: params.merchant_trans_id,
          merchant_prepare_id: merchantPrepareId,
        },
        -4,
        'Already paid',
      )
    }
    payload.clickTransId = params.click_trans_id
    payload.clickPaydocId = params.click_paydoc_id
    payload.clickPrepareId = merchantPrepareId
    await env.DB.prepare(`UPDATE orders SET payload = ? WHERE id = ?`)
      .bind(JSON.stringify(payload), order.id)
      .run()
    return clickReply({
      click_trans_id: Number(params.click_trans_id),
      merchant_trans_id: params.merchant_trans_id,
      merchant_prepare_id: merchantPrepareId,
    })
  }

  if (params.action === '1') {
    if (params.error && Number(params.error) < 0) {
      await env.DB.prepare(`UPDATE orders SET status = 'failed' WHERE id = ? AND status != 'paid'`)
        .bind(order.id)
        .run()
      return clickReply(
        {
          click_trans_id: Number(params.click_trans_id),
          merchant_trans_id: params.merchant_trans_id,
          merchant_confirm_id: merchantPrepareId,
        },
        Number(params.error),
        params.error_note || 'Payment cancelled',
      )
    }
    if (order.status !== 'paid') {
      await fulfillPaidOrder(env, order.id)
    }
    return clickReply({
      click_trans_id: Number(params.click_trans_id),
      merchant_trans_id: params.merchant_trans_id,
      merchant_confirm_id: merchantPrepareId,
    })
  }

  return clickReply({ click_trans_id: params.click_trans_id }, -8, 'Unknown action')
}
