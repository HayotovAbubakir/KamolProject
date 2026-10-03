/**
 * Payme Merchant API (JSON-RPC) + checkout URL builder.
 * Amounts: tiyin (1 UZS = 100 tiyin).
 */

export function usdToPaymeTiyin(usd, rate) {
  const uzs = Number(usd) * Number(rate || 12500)
  return Math.max(1000, Math.round(uzs * 100))
}

export function buildPaymeCheckoutUrl(env, { orderId, amountTiyin, returnUrl }) {
  const merchant = env.PAYME_MERCHANT_ID
  if (!merchant) {
    const err = new Error('payme_not_configured')
    err.code = 'payme_not_configured'
    throw err
  }
  // Payme checkout: base64 of "m=...;ac.order_id=...;a=...;c=..."
  const parts = [
    `m=${merchant}`,
    `ac.order_id=${orderId}`,
    `a=${amountTiyin}`,
  ]
  if (returnUrl) parts.push(`c=${returnUrl}`)
  const encoded = btoa(parts.join(';'))
  const base = env.PAYME_CHECKOUT_URL || 'https://checkout.paycom.uz'
  return `${base}/${encoded}`
}

function paymeError(id, code, message, data = null) {
  return {
    jsonrpc: '2.0',
    id: id ?? null,
    error: { code, message, data },
  }
}

function paymeResult(id, result) {
  return { jsonrpc: '2.0', id: id ?? null, result }
}

async function parseOrderPayload(row) {
  try {
    return row?.payload ? JSON.parse(row.payload) : {}
  } catch {
    return {}
  }
}

async function saveOrderPayload(env, orderId, payload) {
  await env.DB.prepare(`UPDATE orders SET payload = ? WHERE id = ?`)
    .bind(JSON.stringify(payload), orderId)
    .run()
}

/**
 * Handle Payme Merchant JSON-RPC methods.
 * Auth: Basic base64(merchantId:key) OR Paycom password header style.
 */
export async function handlePaymeMerchant(request, env, { fulfillPaidOrder }) {
  const auth = request.headers.get('Authorization') || ''
  const expected = `Basic ${btoa(`${env.PAYME_MERCHANT_ID}:${env.PAYME_SECRET_KEY}`)}`
  if (!env.PAYME_MERCHANT_ID || !env.PAYME_SECRET_KEY || auth !== expected) {
    return paymeError(null, -32504, 'Insufficient privilege')
  }

  let body
  try {
    body = await request.json()
  } catch {
    return paymeError(null, -32700, 'Parse error')
  }

  const { method, params, id } = body || {}
  const accountOrderId = params?.account?.order_id

  if (method === 'CheckPerformTransaction') {
    if (!accountOrderId) return paymeError(id, -31050, 'Order not found', { order_id: 'required' })
    const order = await env.DB.prepare('SELECT * FROM orders WHERE id = ?')
      .bind(accountOrderId)
      .first()
    if (!order) return paymeError(id, -31050, 'Order not found', { order_id: 'not found' })
    if (order.status === 'paid') {
      return paymeError(id, -31051, 'Order already paid', { order_id: 'paid' })
    }
    const payload = await parseOrderPayload(order)
    const amount = Number(payload.paymeAmountTiyin || 0)
    if (!amount || Number(params.amount) !== amount) {
      return paymeError(id, -31001, 'Wrong amount', { amount: 'mismatch' })
    }
    return paymeResult(id, { allow: true })
  }

  if (method === 'CreateTransaction') {
    if (!accountOrderId) return paymeError(id, -31050, 'Order not found')
    const order = await env.DB.prepare('SELECT * FROM orders WHERE id = ?')
      .bind(accountOrderId)
      .first()
    if (!order) return paymeError(id, -31050, 'Order not found')
    if (order.status === 'paid') return paymeError(id, -31051, 'Order already paid')

    const payload = await parseOrderPayload(order)
    const amount = Number(payload.paymeAmountTiyin || 0)
    if (Number(params.amount) !== amount) {
      return paymeError(id, -31001, 'Wrong amount')
    }

    const txId = String(params.id)
    const createTime = Number(params.time) || Date.now()
    payload.payme = payload.payme || {}
    payload.payme.transactions = payload.payme.transactions || {}

    const existing = payload.payme.transactions[txId]
    if (existing) {
      return paymeResult(id, {
        create_time: existing.create_time,
        transaction: txId,
        state: existing.state,
      })
    }

    // Cancel any other pending tx for this order
    for (const [otherId, other] of Object.entries(payload.payme.transactions)) {
      if (otherId !== txId && other.state === 1) {
        other.state = -1
        other.cancel_time = Date.now()
        other.reason = 3
      }
    }

    payload.payme.transactions[txId] = {
      state: 1,
      create_time: createTime,
      amount,
      order_id: accountOrderId,
    }
    await saveOrderPayload(env, accountOrderId, payload)
    return paymeResult(id, {
      create_time: createTime,
      transaction: txId,
      state: 1,
    })
  }

  if (method === 'PerformTransaction') {
    const txId = String(params.id)
    const { results: orders } = await env.DB.prepare(
      `SELECT * FROM orders WHERE payload LIKE ? LIMIT 20`,
    )
      .bind(`%${txId}%`)
      .all()

    let order = null
    let payload = null
    let tx = null
    for (const row of orders || []) {
      const p = await parseOrderPayload(row)
      const found = p?.payme?.transactions?.[txId]
      if (found) {
        order = row
        payload = p
        tx = found
        break
      }
    }
    if (!order || !tx) return paymeError(id, -31003, 'Transaction not found')

    if (tx.state === 2) {
      return paymeResult(id, {
        transaction: txId,
        perform_time: tx.perform_time,
        state: 2,
      })
    }
    if (tx.state !== 1) return paymeError(id, -31008, 'Cannot perform')

    const performTime = Date.now()
    tx.state = 2
    tx.perform_time = performTime
    await saveOrderPayload(env, order.id, payload)
    await fulfillPaidOrder(env, order.id)
    return paymeResult(id, {
      transaction: txId,
      perform_time: performTime,
      state: 2,
    })
  }

  if (method === 'CancelTransaction') {
    const txId = String(params.id)
    const { results: orders } = await env.DB.prepare(
      `SELECT * FROM orders WHERE payload LIKE ? LIMIT 20`,
    )
      .bind(`%${txId}%`)
      .all()

    let order = null
    let payload = null
    let tx = null
    for (const row of orders || []) {
      const p = await parseOrderPayload(row)
      const found = p?.payme?.transactions?.[txId]
      if (found) {
        order = row
        payload = p
        tx = found
        break
      }
    }
    if (!order || !tx) return paymeError(id, -31003, 'Transaction not found')

    const reason = params.reason
    if (tx.state === 1) {
      tx.state = -1
      tx.cancel_time = Date.now()
      tx.reason = reason
      await saveOrderPayload(env, order.id, payload)
    } else if (tx.state === 2) {
      // Already paid — do not reverse downloads automatically in MVP
      tx.state = -2
      tx.cancel_time = Date.now()
      tx.reason = reason
      await saveOrderPayload(env, order.id, payload)
      await env.DB.prepare(`UPDATE orders SET status = 'refunded' WHERE id = ?`)
        .bind(order.id)
        .run()
    }
    return paymeResult(id, {
      transaction: txId,
      cancel_time: tx.cancel_time || Date.now(),
      state: tx.state,
    })
  }

  if (method === 'CheckTransaction') {
    const txId = String(params.id)
    const { results: orders } = await env.DB.prepare(
      `SELECT * FROM orders WHERE payload LIKE ? LIMIT 20`,
    )
      .bind(`%${txId}%`)
      .all()

    for (const row of orders || []) {
      const p = await parseOrderPayload(row)
      const tx = p?.payme?.transactions?.[txId]
      if (tx) {
        return paymeResult(id, {
          create_time: tx.create_time,
          perform_time: tx.perform_time || 0,
          cancel_time: tx.cancel_time || 0,
          transaction: txId,
          state: tx.state,
          reason: tx.reason ?? null,
        })
      }
    }
    return paymeError(id, -31003, 'Transaction not found')
  }

  if (method === 'GetStatement') {
    return paymeResult(id, { transactions: [] })
  }

  return paymeError(id, -32601, 'Method not found')
}
