/**
 * Paynet Merchant JSON-RPC 2.0 + app.paynet.uz checkout URL.
 * Amounts: tiyin (1 UZS = 100 tiyin).
 */

export function usdToPaynetTiyin(usd, rate) {
  const uzs = Number(usd) * Number(rate || 12500)
  return Math.max(1000, Math.round(uzs * 100))
}

export function paynetConfigured(env) {
  return Boolean(env.PAYNET_MERCHANT_ID && env.PAYNET_USERNAME && env.PAYNET_PASSWORD)
}

export function buildPaynetPayUrl(env, { orderId, amountTiyin }) {
  if (!paynetConfigured(env)) {
    const err = new Error('paynet_not_configured')
    err.code = 'paynet_not_configured'
    throw err
  }
  const params = new URLSearchParams({
    m: String(env.PAYNET_MERCHANT_ID),
    c: String(orderId),
  })
  if (amountTiyin) params.set('a', String(amountTiyin))
  const base = env.PAYNET_PAY_URL || 'https://app.paynet.uz/'
  return `${base}?${params.toString()}`
}

function rpcResult(id, result) {
  return { jsonrpc: '2.0', id: id ?? null, result }
}

function rpcError(id, code, message) {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message } }
}

function parseBasicAuth(header) {
  const raw = String(header || '')
  if (!raw.toLowerCase().startsWith('basic ')) return null
  try {
    const decoded = atob(raw.slice(6).trim())
    const idx = decoded.indexOf(':')
    if (idx < 0) return null
    return { user: decoded.slice(0, idx), pass: decoded.slice(idx + 1) }
  } catch {
    return null
  }
}

function orderIdFromParams(params) {
  const fields = params?.fields || {}
  return String(
    fields.order_id ||
      fields.id ||
      fields.account ||
      params?.account?.order_id ||
      params?.account?.id ||
      '',
  )
}

function parsePayload(row) {
  try {
    return row?.payload ? JSON.parse(row.payload) : {}
  } catch {
    return {}
  }
}

function stamp() {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function providerTrnId(orderId, transactionId) {
  const s = `${orderId}:${transactionId}`
  let hash = 0
  for (const ch of s) hash = (hash * 31 + ch.charCodeAt(0)) | 0
  return Math.abs(hash) || 1
}

async function savePayload(env, orderId, payload) {
  await env.DB.prepare(`UPDATE orders SET payload = ? WHERE id = ?`)
    .bind(JSON.stringify(payload), orderId)
    .run()
}

export async function handlePaynetMerchant(request, env, { fulfillPaidOrder }) {
  if (!paynetConfigured(env)) {
    return { status: 412, body: rpcError(null, 412, 'Paynet is not configured') }
  }

  const creds = parseBasicAuth(request.headers.get('Authorization'))
  if (!creds || creds.user !== env.PAYNET_USERNAME || creds.pass !== env.PAYNET_PASSWORD) {
    return { status: 412, body: rpcError(null, 412, 'Invalid login or password') }
  }

  let data
  try {
    data = await request.json()
  } catch {
    return { status: 200, body: rpcError(null, -32700, 'Error parsing JSON.') }
  }

  if (!data || typeof data !== 'object' || !data.method || data.params == null) {
    return { status: 200, body: rpcError(data?.id ?? null, -32600, 'Invalid RPC Request') }
  }

  const id = data.id
  const method = data.method
  const params = data.params || {}

  if (params.serviceId && env.PAYNET_SERVICE_ID && String(params.serviceId) !== String(env.PAYNET_SERVICE_ID)) {
    return { status: 200, body: rpcError(id, 305, 'Service not found') }
  }

  try {
    if (method === 'GetInformation') {
      const orderId = orderIdFromParams(params)
      const order = orderId
        ? await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first()
        : null
      if (!order) return { status: 200, body: rpcError(id, 302, 'Клиент не найден') }
      if (order.status === 'paid') return { status: 200, body: rpcError(id, 302, 'Already paid') }
      return {
        status: 200,
        body: rpcResult(id, {
          status: '0',
          timestamp: stamp(),
          fields: { order_id: order.id },
        }),
      }
    }

    if (method === 'PerformTransaction') {
      const orderId = orderIdFromParams(params)
      const transactionId = String(params.transactionId || '')
      const amount = Number(params.amount)
      const order = orderId
        ? await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first()
        : null
      if (!order) return { status: 200, body: rpcError(id, 302, 'Клиент не найден') }

      const payload = parsePayload(order)
      const expected = Number(payload.paynetAmountTiyin || 0)
      if (!expected || amount !== expected) {
        return { status: 200, body: rpcError(id, 413, 'Incorrect amount') }
      }

      payload.paynet = payload.paynet || {}
      payload.paynet.transactions = payload.paynet.transactions || {}
      const existing = payload.paynet.transactions[transactionId]
      if (existing) {
        return {
          status: 200,
          body: rpcResult(id, {
            providerTrnId: existing.providerTrnId,
            timestamp: existing.timestamp,
            fields: { order_id: order.id },
          }),
        }
      }

      if (order.status === 'paid') {
        return { status: 200, body: rpcError(id, 302, 'Already paid') }
      }

      const trnId = providerTrnId(order.id, transactionId)
      const timestamp = stamp()
      payload.paynet.transactions[transactionId] = {
        providerTrnId: trnId,
        timestamp,
        state: 1,
        amount,
      }
      await savePayload(env, order.id, payload)
      if (order.status !== 'paid') await fulfillPaidOrder(env, order.id)
      return {
        status: 200,
        body: rpcResult(id, {
          providerTrnId: trnId,
          timestamp,
          fields: { order_id: order.id },
        }),
      }
    }

    if (method === 'CheckTransaction') {
      const transactionId = String(params.transactionId || '')
      const { results } = await env.DB.prepare(
        `SELECT id, payload FROM orders WHERE payload LIKE ? LIMIT 20`,
      )
        .bind(`%${transactionId}%`)
        .all()
      for (const row of results || []) {
        const payload = parsePayload(row)
        const tx = payload.paynet?.transactions?.[transactionId]
        if (tx) {
          return {
            status: 200,
            body: rpcResult(id, {
              transactionState: tx.state === 2 ? 2 : 1,
              providerTrnId: tx.providerTrnId,
              timestamp: tx.timestamp,
            }),
          }
        }
      }
      return {
        status: 200,
        body: rpcResult(id, {
          transactionState: 3,
          providerTrnId: 0,
          timestamp: stamp(),
        }),
      }
    }

    if (method === 'CancelTransaction') {
      const transactionId = String(params.transactionId || '')
      const { results } = await env.DB.prepare(
        `SELECT id, payload, status FROM orders WHERE payload LIKE ? LIMIT 20`,
      )
        .bind(`%${transactionId}%`)
        .all()
      for (const row of results || []) {
        const payload = parsePayload(row)
        const tx = payload.paynet?.transactions?.[transactionId]
        if (!tx) continue
        tx.state = 2
        payload.paynet.transactions[transactionId] = tx
        await savePayload(env, row.id, payload)
        if (row.status !== 'paid') {
          await env.DB.prepare(`UPDATE orders SET status = 'failed' WHERE id = ? AND status != 'paid'`)
            .bind(row.id)
            .run()
        }
        return {
          status: 200,
          body: rpcResult(id, {
            providerTrnId: tx.providerTrnId,
            timestamp: stamp(),
            transactionState: 2,
          }),
        }
      }
      return { status: 200, body: rpcError(id, 203, 'Transaction not found') }
    }

    if (method === 'GetStatement') {
      const { results } = await env.DB.prepare(
        `SELECT id, payload, created_at FROM orders WHERE type = 'paynet' ORDER BY created_at DESC LIMIT 80`,
      ).all()
      const statements = []
      for (const row of results || []) {
        const payload = parsePayload(row)
        const txs = payload.paynet?.transactions || {}
        for (const [transactionId, tx] of Object.entries(txs)) {
          if (tx.state === 2) continue
          statements.push({
            amount: Number(tx.amount || payload.paynetAmountTiyin || 0),
            providerTrnId: tx.providerTrnId,
            transactionId,
            timestamp: tx.timestamp,
          })
        }
      }
      return { status: 200, body: rpcResult(id, { statements }) }
    }

    if (method === 'ChangePassword') {
      return { status: 200, body: rpcResult(id, 'success') }
    }

    return { status: 200, body: rpcError(id, -32601, `method ${method} is not supported`) }
  } catch {
    return { status: 200, body: rpcError(id, 102, 'System error') }
  }
}
