import { pushNotification } from './db.js'

function welcomeText() {
  return [
    '🏛 Kamol Project',
    '',
    'Keling, birga loyihalashtirib quramiz.',
    '',
    'Aqlli insonlar avval loyihalaydi, keyin quradi. Bu yo‘lda biz sizga yelkadosh bo‘lamiz.',
    '',
    '✅ Bot ishlayapti. Yangi aloqa xabarlari, chat xabarlari va loyiha buyurtmalari shu yerga keladi.',
  ].join('\n')
}

function orderText(order) {
  const lines = [
    '📋 Yangi loyiha buyurtmasi',
    '',
    `👤  ${order.name || '—'}`,
    `📞  ${order.phone || '—'}`,
    `🏠  ${order.service || '—'}`,
    `✨  ${order.plan || '—'}`,
    `📐  ${Math.round(Number(order.area) || 0)} m²`,
  ]
  const brief = String(order.brief || '').trim()
  if (brief) lines.push('', `💬  ${brief.slice(0, 500)}`)
  if (order.orderId) lines.push('', `🔖  ${order.orderId}`)
  return lines.join('\n')
}

function contactText(contact) {
  return [
    '📩 Yangi aloqa xabari',
    '',
    `👤  ${contact.name || '—'}`,
    `📧  ${contact.email || '—'}`,
    `📞  ${contact.phone || '—'}`,
    '',
    String(contact.message || '').trim().slice(0, 3000),
  ].join('\n')
}

function chatText(message) {
  const lines = [
    '💬 Yangi chat xabari',
    '',
    `👤  ${message.name || 'Foydalanuvchi'}`,
  ]
  if (message.attachmentName) lines.push(`📎  ${message.attachmentName}`)
  const text = String(message.text || '').trim()
  if (text) lines.push('', text.slice(0, 3000))
  return lines.join('\n')
}

function readOrderPayload(value) {
  if (!value) return {}
  try {
    const payload = JSON.parse(value)
    return payload && typeof payload === 'object' ? payload : {}
  } catch {
    return {}
  }
}

function formatUzs(value) {
  return `${new Intl.NumberFormat('uz-UZ', { maximumFractionDigits: 0 }).format(Number(value) || 0)} so‘m`
}

async function telegramCall(token, method, payload) {
  if (!token) throw new Error('telegram_not_configured')
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result?.ok) {
    throw new Error(`telegram_${method}_${response.status}: ${result?.description || 'request_failed'}`)
  }
  return result.result
}

async function sendTelegram(token, chatId, text) {
  if (!text) return false
  if (!token || !chatId) {
    console.warn('telegram_not_configured')
    return false
  }
  try {
    await telegramCall(token, 'sendMessage', {
      chat_id: chatId,
      text: text.slice(0, 4000),
      disable_web_page_preview: true,
    })
    return true
  } catch (err) {
    console.warn('telegram', err instanceof Error ? err.message : 'send_failed')
    return false
  }
}

export function createTelegramPaymentToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function hashTelegramPaymentToken(token) {
  const bytes = new TextEncoder().encode(token)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function getTelegramBotUsername(env) {
  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim()
  const bot = await telegramCall(token, 'getMe', {})
  if (!bot?.username) throw new Error('telegram_bot_username_missing')
  return String(bot.username)
}

export function isAuthorizedPaymentCallback(callback, ownerChatId, ownerUserId = '') {
  const message = callback?.message
  const expectedUserId = String(ownerUserId || (
    message?.chat?.type === 'private' ? ownerChatId : ''
  )).trim()
  return Boolean(
    message
    && String(message.chat?.id || '') === String(ownerChatId || '')
    && expectedUserId
    && String(callback?.from?.id || '') === expectedUserId,
  )
}

export function isAuthorizedOwnerMessage(message, ownerChatId, ownerUserId = '') {
  const chat = message?.chat
  const expectedUserId = String(ownerUserId || (
    chat?.type === 'private' ? ownerChatId : ''
  )).trim()
  return Boolean(
    chat
    && String(chat.id || '') === String(ownerChatId || '')
    && expectedUserId
    && String(message?.from?.id || '') === expectedUserId,
  )
}

export function parseTelegramOwnerReply(text) {
  const match = String(text || '').trim().match(
    /^\/reply(?:@\w+)?\s+(ord-[A-Za-z0-9_-]+)\s+([\s\S]+)$/i,
  )
  if (!match) return null
  const message = match[2].trim()
  if (!message) return null
  return { orderId: match[1], message: message.slice(0, 3500) }
}

export async function notifyProjectOrder(env, order) {
  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim()
  const chatId = String(env.TELEGRAM_CHAT_ID || '').trim()
  await sendTelegram(token, chatId, orderText(order))
}

export async function notifyOwnerTelegramCheckout(env, checkout) {
  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim()
  const chatId = String(env.TELEGRAM_CHAT_ID || '').trim()
  const order = await env.DB.prepare(
    `SELECT u.public_id, u.first_name, u.last_name, u.phone
     FROM orders o JOIN users u ON u.id = o.user_id
     WHERE o.id = ?`,
  )
    .bind(checkout.orderId)
    .first()
  const { results: items } = await env.DB.prepare(
    `SELECT oi.item_id, oi.name, p.project_code
     FROM order_items oi LEFT JOIN projects p ON p.id = oi.item_id
     WHERE oi.order_id = ?`,
  )
    .bind(checkout.orderId)
    .all()
  const itemLines = (items || []).slice(0, 10).map((item) =>
    `• ID: ${item.item_id || '—'} · #${item.project_code || '—'} · ${String(item.name || 'Loyiha').slice(0, 100)}`,
  )
  if ((items || []).length > itemLines.length) {
    itemLines.push(`…va yana ${(items || []).length - itemLines.length} loyiha`)
  }
  await sendTelegram(token, chatId, [
    '🛍 Yangi Telegram orqali xarid',
    '',
    `Buyurtma: #${checkout.orderId}`,
    ...itemLines,
    `Jami: $${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Number(checkout.total) || 0)}`,
    '',
    `Mijoz: ${[order?.first_name, order?.last_name].filter(Boolean).join(' ') || '—'}`,
    `Akkaunt ID: #${order?.public_id || '—'}`,
    `Telefon: ${order?.phone || '—'}`,
    '',
    'Botdan mijozga javob yetib borishi uchun u avval saytdagi Telegram havolasini ochib /start bosishi kerak.',
    `Bog‘langanidan keyin javob berish: /reply ${checkout.orderId} xabar`,
  ].join('\n'))
}

export async function notifyOwnerContact(env, contact) {
  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim()
  const chatId = String(env.TELEGRAM_CHAT_ID || '').trim()
  await sendTelegram(token, chatId, contactText(contact))
}

export async function notifyOwnerChat(env, message) {
  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim()
  const chatId = String(env.TELEGRAM_CHAT_ID || '').trim()
  await sendTelegram(token, chatId, chatText(message))
}

async function handlePaymentStart(env, token, message) {
  const chatId = String(message.chat.id)
  const paymentTokenHash = await hashTelegramPaymentToken(token)
  const payment = await env.DB.prepare(
    `SELECT m.order_id, m.status, m.telegram_chat_id, m.created_at,
            o.user_id, o.total, o.payload, o.status AS order_status, u.public_id
     FROM manual_payment_requests m
     JOIN orders o ON o.id = m.order_id
     JOIN users u ON u.id = o.user_id
     WHERE m.token_hash = ?`,
  )
    .bind(paymentTokenHash)
    .first()
  if (!payment) {
    await sendTelegram(env.TELEGRAM_BOT_TOKEN, chatId, 'Bu to‘lov havolasi topilmadi yoki eskirgan.')
    return
  }

  if (Date.now() - new Date(payment.created_at).getTime() > 24 * 60 * 60 * 1000) {
    await sendTelegram(env.TELEGRAM_BOT_TOKEN, chatId, 'To‘lov havolasi 24 soatga amal qiladi. Savatdan qayta urinib ko‘ring.')
    return
  }
  if (payment.status === 'paid' || payment.order_status === 'paid') {
    await sendTelegram(env.TELEGRAM_BOT_TOKEN, chatId, 'Bu buyurtma uchun to‘lov tasdiqlangan. Loyihalar profilingizga berildi.')
    return
  }
  if (payment.status === 'pending_review') {
    await sendTelegram(env.TELEGRAM_BOT_TOKEN, chatId, 'Chekingiz qabul qilingan. Tekshiruv yakunlangach xabar beramiz.')
    return
  }
  if (payment.telegram_chat_id && payment.telegram_chat_id !== chatId) {
    await sendTelegram(env.TELEGRAM_BOT_TOKEN, chatId, 'Bu buyurtma boshqa Telegram akkauntiga bog‘langan.')
    return
  }

  const items = await env.DB.prepare(
    `SELECT oi.name, oi.quantity, p.project_code
     FROM order_items oi
     LEFT JOIN projects p ON p.id = oi.item_id
     WHERE oi.order_id = ?`,
  )
    .bind(payment.order_id)
    .all()
  const itemLines = (items.results || []).map((item) =>
    `• ${item.name || 'Loyiha'}${item.project_code ? ` (#${item.project_code})` : ''} × ${Number(item.quantity || 1)}`,
  )
  const cardNumber = String(env.PAYMENT_CARD_NUMBER || '').trim()
  const cardHolder = String(env.PAYMENT_CARD_HOLDER || '').trim()
  const cardType = String(env.PAYMENT_CARD_TYPE || '').trim()
  const card = [cardType, cardNumber, cardHolder].filter(Boolean).join(' · ')
  if (!cardNumber || !cardHolder) {
    await sendTelegram(env.TELEGRAM_BOT_TOKEN, chatId, 'To‘lov kartasi hozircha sozlanmagan. Sayt orqali operator bilan bog‘laning.')
    return
  }

  const linked = await env.DB.prepare(
    `UPDATE manual_payment_requests
     SET telegram_chat_id = ?, status = 'awaiting_receipt'
     WHERE order_id = ? AND status IN ('awaiting_telegram', 'awaiting_receipt')
       AND (telegram_chat_id IS NULL OR telegram_chat_id = ?)`,
  )
    .bind(chatId, payment.order_id, chatId)
    .run()
  if (Number(linked.meta?.changes || 0) === 0 && payment.telegram_chat_id !== chatId) {
    await sendTelegram(env.TELEGRAM_BOT_TOKEN, chatId, 'Buyurtmani Telegram akkauntiga ulab bo‘lmadi. Saytdan qayta urinib ko‘ring.')
    return
  }
  await env.DB.prepare(
    `UPDATE orders SET status = 'awaiting_receipt'
     WHERE id = ? AND status = 'awaiting_telegram'`,
  )
    .bind(payment.order_id)
    .run()

  const orderPayload = readOrderPayload(payment.payload)
  const text = [
    '🏛 Kamol Project — to‘lov',
    '',
    `Buyurtma: #${payment.order_id}`,
    `Sizning ID: #${payment.public_id || '—'}`,
    ...itemLines,
    '',
    `Jami: $${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Number(payment.total || 0))}`,
    `Kartaga o‘tkaziladigan summa: ${formatUzs(orderPayload.amountUzs)}`,
    `Karta: ${card}`,
    '',
    'To‘lovni amalga oshirgach, chekni rasm yoki PDF hujjat ko‘rinishida shu chatga yuboring.',
    'Chekni ko‘rib chiqib, qisqa muddat ichida javob beramiz.',
  ].join('\n')
  await telegramCall(env.TELEGRAM_BOT_TOKEN, 'sendMessage', {
    chat_id: chatId,
    text: text.slice(0, 4000),
  })
}

async function notifyOwnerOfReceipt(env, payment) {
  if (payment.owner_notified_at) return
  const ownerChatId = String(env.TELEGRAM_CHAT_ID || '').trim()
  if (!ownerChatId) throw new Error('telegram_owner_chat_not_configured')

  const order = await env.DB.prepare(
    `SELECT o.id, o.total, o.payload, u.public_id, u.first_name, u.last_name, u.login, u.phone
     FROM orders o JOIN users u ON u.id = o.user_id
     WHERE o.id = ?`,
  )
    .bind(payment.order_id)
    .first()
  const { results: items } = await env.DB.prepare(
    `SELECT oi.name, oi.quantity, p.project_code
     FROM order_items oi LEFT JOIN projects p ON p.id = oi.item_id
     WHERE oi.order_id = ?`,
  )
    .bind(payment.order_id)
    .all()
  const itemLines = (items || []).map((item) =>
    `• ${item.name || 'Loyiha'}${item.project_code ? ` (#${item.project_code})` : ''} × ${Number(item.quantity || 1)}`,
  )
  const ownerText = [
    '🧾 Yangi to‘lov cheki — tekshirish kerak',
    '',
    `👤 ${[order.first_name, order.last_name].filter(Boolean).join(' ') || order.login || 'Foydalanuvchi'}`,
    `ID: #${order.public_id || '—'} · Tel: ${order.phone || '—'}`,
    `Buyurtma: #${order.id}`,
    ...itemLines,
    `So‘ralgan to‘lov: $${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Number(order.total || 0))} · ${formatUzs(readOrderPayload(order.payload).amountUzs)}`,
    '',
    'Chekni tekshiring. Pul tushgan bo‘lsa “Pul tushdi” tugmasini bosing.',
  ].join('\n')
  const keyboard = {
    inline_keyboard: [[
      { text: '✅ Pul tushdi — loyihani berish', callback_data: `payok_${payment.order_id}` },
      { text: '❌ Rad etish', callback_data: `payno_${payment.order_id}` },
    ]],
  }
  const method = payment.receipt_kind === 'photo' ? 'sendPhoto' : 'sendDocument'
  await telegramCall(env.TELEGRAM_BOT_TOKEN, method, {
    chat_id: ownerChatId,
    [payment.receipt_kind === 'photo' ? 'photo' : 'document']: payment.receipt_file_id,
    caption: ownerText.slice(0, 1000),
    reply_markup: keyboard,
  })
  await env.DB.prepare(
    'UPDATE manual_payment_requests SET owner_notified_at = ? WHERE order_id = ? AND owner_notified_at IS NULL',
  )
    .bind(new Date().toISOString(), payment.order_id)
    .run()
}

async function handleReceipt(env, message) {
  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim()
  const photos = Array.isArray(message.photo) ? message.photo : []
  const receipt = photos.length
    ? { fileId: photos[photos.length - 1].file_id, kind: 'photo' }
    : message.document && (
      message.document.mime_type === 'application/pdf'
      || String(message.document.mime_type || '').startsWith('image/')
    )
      ? { fileId: message.document.file_id, kind: 'document' }
      : null
  if (!receipt) {
    if (message.document) {
      await sendTelegram(token, message.chat.id, 'Chekni rasm yoki PDF fayl ko‘rinishida yuboring.')
      return true
    }
    return false
  }

  const chatId = String(message.chat.id)
  const payment = await env.DB.prepare(
    `SELECT m.order_id, m.status, m.owner_notified_at, o.user_id
     FROM manual_payment_requests m JOIN orders o ON o.id = m.order_id
     WHERE m.telegram_chat_id = ?
       AND m.status IN ('awaiting_receipt', 'pending_review')
     ORDER BY m.created_at DESC LIMIT 1`,
  )
    .bind(chatId)
    .first()
  if (!payment) {
    await sendTelegram(token, chatId, 'Chekni topish uchun avval saytdagi Telegram tugmasi orqali botga kiring.')
    return true
  }

  if (payment.status === 'awaiting_receipt') {
    await env.DB.prepare(
      `UPDATE manual_payment_requests
       SET status = 'pending_review', receipt_file_id = ?, receipt_kind = ?,
           submitted_at = ?, owner_notified_at = NULL
       WHERE order_id = ? AND status = 'awaiting_receipt'`,
    )
      .bind(receipt.fileId, receipt.kind, new Date().toISOString(), payment.order_id)
      .run()
    await env.DB.prepare(
      `UPDATE orders SET status = 'pending_review'
       WHERE id = ? AND status = 'awaiting_receipt'`,
    )
      .bind(payment.order_id)
      .run()
    await pushNotification(env, payment.user_id, {
      title: 'Chek qabul qilindi',
      body: 'To‘lov chekingiz qabul qilindi. Tekshiruv yakunlangach natijani bildiramiz.',
    })
  }

  const current = await env.DB.prepare(
    `SELECT order_id, status, owner_notified_at, receipt_file_id, receipt_kind
     FROM manual_payment_requests WHERE order_id = ?`,
  )
    .bind(payment.order_id)
    .first()
  if (current?.status === 'pending_review') {
    await notifyOwnerOfReceipt(env, current)
  }
  await sendTelegram(token, chatId, 'Chek qabul qilindi. To‘lovni tekshirib, qisqa muddat ichida javob beramiz.')
  return true
}

async function relayCustomerMessage(env, message) {
  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim()
  const chatId = String(message.chat.id)
  const payment = await env.DB.prepare(
    `SELECT m.order_id, o.user_id, u.public_id, u.first_name, u.last_name
     FROM manual_payment_requests m
     JOIN orders o ON o.id = m.order_id
     JOIN users u ON u.id = o.user_id
     WHERE m.telegram_chat_id = ?
     ORDER BY m.created_at DESC LIMIT 1`,
  )
    .bind(chatId)
    .first()
  if (!payment) {
    await sendTelegram(token, chatId, 'Xabar yuborish uchun avval saytdagi Telegram havolasini ochib /start bosing.')
    return
  }
  const { results: items } = await env.DB.prepare(
    `SELECT oi.item_id, oi.name, p.project_code
     FROM order_items oi LEFT JOIN projects p ON p.id = oi.item_id
     WHERE oi.order_id = ?`,
  )
    .bind(payment.order_id)
    .all()
  const projectLines = (items || []).slice(0, 5).map((item) =>
    `Loyiha: ${String(item.name || '—').slice(0, 80)} · ID: ${item.item_id || '—'} · #${item.project_code || '—'}`,
  )
  const sent = await sendTelegram(
    token,
    String(env.TELEGRAM_CHAT_ID || '').trim(),
    [
      '💬 Mijozdan Telegram xabari',
      `Buyurtma: #${payment.order_id}`,
      ...projectLines,
      `Mijoz: ${[payment.first_name, payment.last_name].filter(Boolean).join(' ') || '—'} · ID: #${payment.public_id || '—'}`,
      '',
      String(message.text || '').trim().slice(0, 2000),
      '',
      `Javob berish: /reply ${payment.order_id} xabar`,
    ].join('\n'),
  )
  await sendTelegram(
    token,
    chatId,
    sent ? 'Xabaringiz yuborildi. Tez orada javob beramiz.' : 'Xabaringizni yuborib bo‘lmadi. Iltimos, keyinroq urinib ko‘ring.',
  )
}

async function handleOwnerReply(env, message, text) {
  const ownerChatId = String(env.TELEGRAM_CHAT_ID || '').trim()
  const isReplyCommand = /^\/reply(?:@\w+)?(?:\s|$)/i.test(text)
  if (!isReplyCommand) return false
  if (!isAuthorizedOwnerMessage(message, ownerChatId, env.TELEGRAM_OWNER_USER_ID)) {
    return true
  }
  const reply = parseTelegramOwnerReply(text)
  if (!reply) {
    if (/^\/reply(?:@\w+)?(?:\s|$)/i.test(text)) {
      await sendTelegram(env.TELEGRAM_BOT_TOKEN, message.chat.id, 'Foydalanish: /reply <buyurtma-id> <xabar>')
    }
    return true
  }
  const linked = await env.DB.prepare(
    `SELECT telegram_chat_id FROM manual_payment_requests
     WHERE order_id = ? AND telegram_chat_id IS NOT NULL`,
  )
    .bind(reply.orderId)
    .first()
  if (!linked?.telegram_chat_id) {
    await sendTelegram(env.TELEGRAM_BOT_TOKEN, message.chat.id, 'Bu buyurtma Telegram akkauntiga ulanmagan.')
    return true
  }
  const sent = await sendTelegram(
    env.TELEGRAM_BOT_TOKEN,
    linked.telegram_chat_id,
    `🏛 Kamol Project — javob\n\n${reply.message}`,
  )
  await sendTelegram(
    env.TELEGRAM_BOT_TOKEN,
    message.chat.id,
    sent ? 'Javob mijozga yuborildi.' : 'Javobni mijozga yuborib bo‘lmadi.',
  )
  return true
}

async function answerCallback(token, callback, text) {
  await telegramCall(token, 'answerCallbackQuery', {
    callback_query_id: callback.id,
    text,
    show_alert: false,
  })
}

async function finishPaymentReview(env, callback, fulfillPaidOrder) {
  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim()
  const ownerChatId = String(env.TELEGRAM_CHAT_ID || '').trim()
  const callbackChatId = String(callback.message?.chat?.id || '')
  const action = String(callback.data || '').match(/^pay(ok|no)_(ord-[A-Za-z0-9_-]+)$/)
  if (
    !action
    || !ownerChatId
    || callbackChatId !== ownerChatId
    || !isAuthorizedPaymentCallback(callback, ownerChatId, env.TELEGRAM_OWNER_USER_ID)
  ) {
    await answerCallback(token, callback, 'Tasdiqlash huquqi yo‘q.')
    return
  }

  const orderId = action[2]
  const payment = await env.DB.prepare(
    `SELECT m.status, m.telegram_chat_id, o.status AS order_status
     FROM manual_payment_requests m JOIN orders o ON o.id = m.order_id
     WHERE m.order_id = ?`,
  )
    .bind(orderId)
    .first()
  if (!payment || payment.status !== 'pending_review' || payment.order_status !== 'pending_review') {
    await answerCallback(token, callback, 'Bu chek allaqachon ko‘rib chiqilgan.')
    return
  }

  if (action[1] === 'ok') {
    await fulfillPaidOrder(env, orderId)
    await env.DB.prepare(
      `UPDATE manual_payment_requests
       SET status = 'paid', reviewed_at = ? WHERE order_id = ? AND status = 'pending_review'`,
    )
      .bind(new Date().toISOString(), orderId)
      .run()
    await sendTelegram(token, payment.telegram_chat_id, '✅ To‘lov tasdiqlandi. Loyihalaringiz xaridlaringizga qo‘shildi va yuklab olish uchun ochildi.')
    await answerCallback(token, callback, 'Tasdiqlandi — loyiha foydalanuvchiga berildi.')
  } else {
    await env.DB.prepare(
      `UPDATE manual_payment_requests
       SET status = 'awaiting_receipt', receipt_file_id = NULL, receipt_kind = NULL,
           owner_notified_at = NULL, reviewed_at = ?
       WHERE order_id = ? AND status = 'pending_review'`,
    )
      .bind(new Date().toISOString(), orderId)
      .run()
    await env.DB.prepare(
      `UPDATE orders SET status = 'awaiting_receipt' WHERE id = ? AND status = 'pending_review'`,
    )
      .bind(orderId)
      .run()
    await sendTelegram(token, payment.telegram_chat_id, '❌ Chek tasdiqlanmadi. Iltimos, to‘lovni tekshirib, to‘g‘ri chekni qayta yuboring.')
    await answerCallback(token, callback, 'Chek rad etildi.')
  }

  try {
    const method = callback.message?.caption ? 'editMessageCaption' : 'editMessageText'
    const payload = {
      chat_id: callbackChatId,
      message_id: callback.message?.message_id,
      reply_markup: { inline_keyboard: [] },
    }
    if (method === 'editMessageCaption') payload.caption = `${callback.message.caption}\n\n${action[1] === 'ok' ? '✅ To‘lov tasdiqlandi' : '❌ Chek rad etildi'}`
    else payload.text = `${callback.message.text || ''}\n\n${action[1] === 'ok' ? '✅ To‘lov tasdiqlandi' : '❌ Chek rad etildi'}`
    await telegramCall(token, method, payload)
  } catch (err) {
    console.warn('telegram_review_message_update_failed', err instanceof Error ? err.message : 'request_failed')
  }
}

export async function handleTelegramWebhook(request, env, fulfillPaidOrder) {
  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim()
  const secret = String(env.TELEGRAM_WEBHOOK_SECRET || '').trim()
  if (!secret) return new Response('telegram_webhook_secret_not_configured', { status: 503 })
  if (request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== secret) {
    return new Response('forbidden', { status: 403 })
  }

  let update
  try {
    update = await request.json()
  } catch {
    return new Response('invalid_update', { status: 400 })
  }

  try {
    if (update?.callback_query) {
      await finishPaymentReview(env, update.callback_query, fulfillPaidOrder)
      return new Response('ok')
    }
    const message = update?.message
    if (!message?.chat?.id) return new Response('ok')
    const text = String(message.text || '').trim()
    const command = text.split(/\s+/)[0]
    if (await handleOwnerReply(env, message, text)) return new Response('ok')
    if (command === '/start' || command.startsWith('/start@')) {
      const payload = text.split(/\s+/)[1] || ''
      const paymentStart = payload.match(/^pay_([a-f0-9]{48})$/i)
      if (paymentStart) {
        if (message.chat.type !== 'private') {
          await sendTelegram(token, message.chat.id, 'To‘lov uchun botni shaxsiy chatda oching.')
          return new Response('ok')
        }
        await handlePaymentStart(env, paymentStart[1], message)
      } else {
        const sent = await sendTelegram(token, message.chat.id, welcomeText())
        if (!sent) return new Response('send_failed', { status: 500 })
      }
      return new Response('ok')
    }
    if (message.chat.type === 'private') {
      const receiptHandled = await handleReceipt(env, message)
      if (!receiptHandled && text) await relayCustomerMessage(env, message)
    }
    return new Response('ok')
  } catch (err) {
    console.error('telegram_webhook_failed', err instanceof Error ? err.message : 'request_failed')
    return new Response('telegram_webhook_failed', { status: 500 })
  }
}
