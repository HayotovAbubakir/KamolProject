import { fulfillPaidOrder, pushNotification } from './db.js'
import { OWNER_LOGIN, nowIso, safeDownloadName, uid } from './utils.js'

const SITE_ORIGIN = 'https://kamolproject.com'
const TELEGRAM_DOWNLOAD_LIMIT = 20 * 1024 * 1024
const TELEGRAM_UPLOAD_LIMIT = 49 * 1024 * 1024
const ACTIVE_CHAT_KEY = 'owner_active_chat_user'

function siteOrigin(env) {
  return String(env.SITE_URL || SITE_ORIGIN).replace(/\/+$/, '')
}

function botToken(env) {
  return String(env.TELEGRAM_BOT_TOKEN || '').trim()
}

function ownerChatId(env) {
  return String(env.TELEGRAM_CHAT_ID || '').trim()
}

function money(value) {
  return `$${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Number(value) || 0)}`
}

function uzs(value) {
  return `${new Intl.NumberFormat('uz-UZ', { maximumFractionDigits: 0 }).format(Number(value) || 0)} so‘m`
}

function displayName(row) {
  return [row?.first_name, row?.last_name].filter(Boolean).join(' ').trim() || row?.login || 'Foydalanuvchi'
}

function formatDate(value) {
  const date = new Date(value || '')
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('uz-UZ', { year: 'numeric', month: '2-digit', day: '2-digit' })
}

async function telegramCall(env, method, payload) {
  const token = botToken(env)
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

async function telegramUpload(env, method, field, blob, fileName, extra) {
  const form = new FormData()
  for (const [key, value] of Object.entries(extra)) {
    form.append(key, typeof value === 'string' ? value : JSON.stringify(value))
  }
  form.append(field, blob, fileName)
  const response = await fetch(`https://api.telegram.org/bot${botToken(env)}/${method}`, {
    method: 'POST',
    body: form,
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result?.ok) {
    throw new Error(`telegram_${method}_${response.status}: ${result?.description || 'request_failed'}`)
  }
  return result.result
}

let salesSchemaReady = false

export async function ensureTelegramSalesSchema(env) {
  if (salesSchemaReady) return
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS telegram_purchase_requests (
      order_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      claimed_at TEXT,
      reviewed_at TEXT
    )`,
  ).run()
  await env.DB.prepare(
    'CREATE INDEX IF NOT EXISTS idx_telegram_purchase_user ON telegram_purchase_requests(user_id, status)',
  ).run()
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS telegram_message_links (
      chat_id TEXT NOT NULL,
      message_id INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (chat_id, message_id)
    )`,
  ).run()
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS telegram_bot_state (
      key TEXT PRIMARY KEY,
      value TEXT,
      updated_at TEXT NOT NULL
    )`,
  ).run()
  try {
    await env.DB.prepare('ALTER TABLE telegram_purchase_requests ADD COLUMN details_sent_at TEXT').run()
  } catch { /* column exists */ }
  salesSchemaReady = true
}

const WEBHOOK_CHECK_KEY = 'webhook_updates_checked_at'

export async function ensureWebhookReceivesButtons(env, request) {
  const secret = String(env.TELEGRAM_WEBHOOK_SECRET || '').trim()
  if (!botToken(env) || !secret) return
  const row = await env.DB.prepare('SELECT value FROM telegram_bot_state WHERE key = ?')
    .bind(WEBHOOK_CHECK_KEY)
    .first()
  if (row && Date.now() - Number(row.value || 0) < 6 * 60 * 60 * 1000) return
  await env.DB.prepare(
    `INSERT OR REPLACE INTO telegram_bot_state (key, value, updated_at) VALUES (?, ?, ?)`,
  )
    .bind(WEBHOOK_CHECK_KEY, String(Date.now()), nowIso())
    .run()
  try {
    const info = await telegramCall(env, 'getWebhookInfo', {})
    const allowed = Array.isArray(info?.allowed_updates) ? info.allowed_updates : []
    if (info?.last_error_message) {
      console.warn('telegram_webhook_last_error', info.last_error_message)
    }
    if (!allowed.length || allowed.includes('callback_query')) return
    await telegramCall(env, 'setWebhook', {
      url: info.url || new URL(request.url).href,
      secret_token: secret,
      allowed_updates: [...new Set([...allowed, 'message', 'callback_query'])],
    })
    console.log('telegram_webhook_buttons_enabled')
  } catch (err) {
    console.warn('telegram_webhook_check_failed', err instanceof Error ? err.message : 'request_failed')
  }
}

export async function openRequestItemIds(env, userId) {
  const { results } = await env.DB.prepare(
    `SELECT DISTINCT oi.item_id FROM telegram_purchase_requests r
     JOIN order_items oi ON oi.order_id = r.order_id
     WHERE r.user_id = ? AND r.status IN ('requested', 'payment_claimed')`,
  )
    .bind(userId)
    .all()
  return new Set((results || []).map((row) => row.item_id))
}

export async function markPaymentDetailsSent(env, userId) {
  if (!userId) return
  await env.DB.prepare(
    `UPDATE telegram_purchase_requests SET details_sent_at = ?
     WHERE user_id = ? AND status = 'requested' AND details_sent_at IS NULL`,
  )
    .bind(nowIso(), userId)
    .run()
}

async function rememberLink(env, chatId, messageId, userId) {
  if (!messageId || !userId) return
  await env.DB.prepare(
    `INSERT OR REPLACE INTO telegram_message_links (chat_id, message_id, user_id, created_at)
     VALUES (?, ?, ?, ?)`,
  )
    .bind(String(chatId), Number(messageId), userId, nowIso())
    .run()
}

async function setActiveChatUser(env, userId) {
  await env.DB.prepare(
    `INSERT OR REPLACE INTO telegram_bot_state (key, value, updated_at) VALUES (?, ?, ?)`,
  )
    .bind(ACTIVE_CHAT_KEY, userId || '', nowIso())
    .run()
}

async function getActiveChatUser(env) {
  const row = await env.DB.prepare('SELECT value FROM telegram_bot_state WHERE key = ?')
    .bind(ACTIVE_CHAT_KEY)
    .first()
  return String(row?.value || '')
}

async function loadUser(env, userId) {
  return env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first()
}

async function userCardLines(env, user) {
  const purchases = await env.DB.prepare('SELECT COUNT(*) AS c FROM purchases WHERE user_id = ?')
    .bind(user.id)
    .first()
  const location = [user.region, user.country].filter(Boolean).join(', ')
  return [
    `👤 ${displayName(user)}`,
    `🆔 ID: #${user.public_id || '—'} · login: ${user.login || '—'}`,
    `📞 ${user.phone || '—'}${user.phone_verified_at ? ' ✓' : ''}`,
    `✉️ ${user.email || (String(user.login || '').includes('@') ? user.login : '—')}`,
    location ? `📍 ${location}` : null,
    `🗓 Ro‘yxatdan o‘tgan: ${formatDate(user.created_at)} · ${user.provider === 'google' ? 'Google' : 'sayt'}`,
    `🛍 Avval sotib olgan: ${Number(purchases?.c || 0)} ta loyiha`,
  ].filter(Boolean)
}

function chatKeyboard(env, userId, extraRows = []) {
  return {
    inline_keyboard: [
      ...extraRows,
      [
        { text: '💬 Shu foydalanuvchiga yozish', callback_data: `tgchat_${userId}` },
        { text: '🌐 Sayt chatini ochish', url: `${siteOrigin(env)}/owner?tab=chat&user=${encodeURIComponent(userId)}` },
      ],
    ],
  }
}

async function sendOwnerText(env, userId, text, keyboard) {
  const chatId = ownerChatId(env)
  if (!botToken(env) || !chatId) {
    console.warn('telegram_not_configured')
    return null
  }
  try {
    const sent = await telegramCall(env, 'sendMessage', {
      chat_id: chatId,
      text: text.slice(0, 4000),
      disable_web_page_preview: true,
      reply_markup: keyboard,
    })
    await rememberLink(env, chatId, sent?.message_id, userId)
    return sent
  } catch (err) {
    console.warn('telegram_owner_send_failed', err instanceof Error ? err.message : 'send_failed')
    return null
  }
}

async function ownerAccount(env) {
  return env.DB.prepare(`SELECT * FROM users WHERE login = ? OR role = 'owner' LIMIT 1`)
    .bind(OWNER_LOGIN)
    .first()
}

export async function insertOwnerChatMessage(env, threadUserId, { text = '', attachment = null }) {
  const owner = await ownerAccount(env)
  if (!owner) throw new Error('owner_missing')
  const id = uid('c')
  let key = null
  if (attachment) {
    key = `chat/${threadUserId}/${id}-${safeDownloadName(attachment.name || 'file')}`
    await env.FILES.put(key, attachment.body, {
      httpMetadata: { contentType: attachment.mime || 'application/octet-stream' },
    })
  }
  await env.DB.prepare(
    `INSERT INTO chat_messages
      (id, thread_user_id, from_id, from_role, from_name, text, read,
       attachment_key, attachment_name, attachment_mime, attachment_size, created_at)
     VALUES (?, ?, ?, 'owner', ?, ?, 0, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      threadUserId,
      owner.id,
      'Kamol Project',
      String(text || '').slice(0, 2000),
      key,
      attachment ? attachment.name || 'file' : null,
      attachment ? attachment.mime || 'application/octet-stream' : null,
      attachment ? Number(attachment.size || 0) : null,
      nowIso(),
    )
    .run()
  return id
}

async function orderItems(env, orderId) {
  const { results } = await env.DB.prepare(
    `SELECT oi.item_id, oi.name, oi.price, oi.quantity, p.project_code
     FROM order_items oi LEFT JOIN projects p ON p.id = oi.item_id
     WHERE oi.order_id = ?`,
  )
    .bind(orderId)
    .all()
  return results || []
}

function itemLines(env, items) {
  return items.flatMap((item) => [
    `🏠 ${item.name || 'Loyiha'}${item.project_code ? ` (#${item.project_code})` : ''} — ${money(item.price)}`,
    `🔗 ${siteOrigin(env)}/projects/${encodeURIComponent(item.item_id)}`,
  ])
}

export async function startTelegramPurchaseRequest(env, user, orderId, { total, amountUzs }) {
  await env.DB.prepare(
    `INSERT OR REPLACE INTO telegram_purchase_requests (order_id, user_id, status, created_at)
     VALUES (?, ?, 'requested', ?)`,
  )
    .bind(orderId, user.id, nowIso())
    .run()
  const row = await loadUser(env, user.id)
  const items = await orderItems(env, orderId)
  const text = [
    '🛒 Yangi xarid so‘rovi — Telegram orqali',
    '',
    ...itemLines(env, items),
    '',
    `💵 Jami: ${money(total)}${amountUzs ? ` · ${uzs(amountUzs)}` : ''}`,
    `🔖 Buyurtma: #${orderId}`,
    '',
    ...(await userCardLines(env, row)),
    '',
    'Javob yozish uchun shu xabarga reply qiling yoki pastdagi tugmani bosing.',
    'Matn, karta raqami, rasm, video va fayllar foydalanuvchining sayt chatiga avtomatik boradi.',
  ].join('\n')
  await sendOwnerText(env, user.id, text, chatKeyboard(env, user.id))

  const names = items.map((item) => `«${item.name || 'Loyiha'}»`).join(', ')
  await insertOwnerChatMessage(env, user.id, {
    text: [
      'Assalomu alaykum!',
      `${names} bo‘yicha so‘rovingiz qabul qilindi.`,
      'Tez orada shu chat orqali to‘lov ma’lumotlarini yuboramiz.',
      'To‘lovni amalga oshirgach, saytdagi «To‘lov amalga oshirildi» tugmasini bosing.',
    ].join('\n'),
  })
  await pushNotification(env, user.id, {
    title: 'So‘rovingiz qabul qilindi',
    body: `${names} bo‘yicha siz bilan tez orada bog‘lanamiz. To‘lov ma’lumotlari chatga yuboriladi.`,
    link: '/messages',
  })
  const owner = await ownerAccount(env)
  if (owner) {
    await pushNotification(env, owner.id, {
      title: 'Yangi xarid so‘rovi',
      body: `${displayName(row)}: ${names} · ${money(total)}`,
      chatUserId: user.id,
    })
  }
}

export async function listTelegramPurchaseRequests(env, userId) {
  const { results } = await env.DB.prepare(
    `SELECT r.order_id, r.status, r.created_at, r.claimed_at, r.details_sent_at, r.reviewed_at, o.total
     FROM telegram_purchase_requests r JOIN orders o ON o.id = r.order_id
     WHERE r.user_id = ? AND r.status IN ('requested', 'payment_claimed')
     ORDER BY r.created_at DESC LIMIT 10`,
  )
    .bind(userId)
    .all()
  const requests = []
  for (const row of results || []) {
    const items = await orderItems(env, row.order_id)
    requests.push({
      orderId: row.order_id,
      status: row.status,
      createdAt: row.created_at,
      claimedAt: row.claimed_at || null,
      detailsSent: Boolean(row.details_sent_at || row.reviewed_at || row.claimed_at),
      rejected: row.status === 'requested' && Boolean(row.reviewed_at),
      total: Number(row.total || 0),
      items: items.map((item) => ({
        projectId: item.item_id,
        name: item.name || '',
        price: Number(item.price || 0),
        projectCode: item.project_code || '',
      })),
    })
  }
  return requests
}

export async function claimTelegramPayment(env, user, orderId) {
  const request = await env.DB.prepare(
    `SELECT r.status, r.details_sent_at, r.reviewed_at, o.total
     FROM telegram_purchase_requests r JOIN orders o ON o.id = r.order_id
     WHERE r.order_id = ? AND r.user_id = ?`,
  )
    .bind(orderId, user.id)
    .first()
  if (!request) return { ok: false, error: 'not_found' }
  if (request.status === 'paid') return { ok: true, status: 'paid' }
  if (request.status === 'payment_claimed') return { ok: true, status: 'payment_claimed' }
  if (request.status !== 'requested') return { ok: false, error: 'invalid_state' }
  if (!request.details_sent_at && !request.reviewed_at) return { ok: false, error: 'awaiting_details' }

  const claimed = await env.DB.prepare(
    `UPDATE telegram_purchase_requests SET status = 'payment_claimed', claimed_at = ?
     WHERE order_id = ? AND status = 'requested'`,
  )
    .bind(nowIso(), orderId)
    .run()
  if (Number(claimed.meta?.changes || 0) === 0) return { ok: true, status: 'payment_claimed' }
  const row = await loadUser(env, user.id)
  const items = await orderItems(env, orderId)
  const text = [
    '💳 Foydalanuvchi to‘lovni amalga oshirdim deb belgiladi',
    '',
    ...itemLines(env, items),
    `💵 Jami: ${money(request.total)}`,
    `🔖 Buyurtma: #${orderId}`,
    '',
    ...(await userCardLines(env, row)),
    '',
    'Kartani tekshiring. Pul tushgan bo‘lsa «Tasdiqlash» tugmasini bosing — loyiha darhol foydalanuvchiga topshiriladi.',
  ].join('\n')
  await sendOwnerText(env, user.id, text, chatKeyboard(env, user.id, [[
    { text: '✅ Pul tushdi — tasdiqlash', callback_data: `tgok_${orderId}` },
    { text: '❌ Pul tushmadi', callback_data: `tgno_${orderId}` },
  ]]))
  await pushNotification(env, user.id, {
    title: 'To‘lov tekshirilmoqda',
    body: 'To‘lovingiz haqida xabar oldik. Tasdiqlangach, loyiha darhol sizga topshiriladi.',
  })
  const owner = await ownerAccount(env)
  if (owner) {
    await pushNotification(env, owner.id, {
      title: 'To‘lovni tekshirish kerak',
      body: `${displayName(row)} · #${orderId} · ${money(request.total)}`,
      chatUserId: user.id,
    })
  }
  return { ok: true, status: 'payment_claimed' }
}

export async function notifyOwnerSiteChat(env, { userId, name, text, attachmentKey, attachmentName, attachmentMime, attachmentSize }) {
  const lines = ['💬 Sayt chatidan yangi xabar', '', `👤 ${name || 'Foydalanuvchi'}`]
  const body = String(text || '').trim()
  if (body) lines.push('', body.slice(0, 3000))
  lines.push('', 'Javob berish uchun shu xabarga reply qiling.')
  const keyboard = chatKeyboard(env, userId)
  const chatId = ownerChatId(env)
  if (
    attachmentKey
    && chatId
    && botToken(env)
    && Number(attachmentSize || 0) > 0
    && Number(attachmentSize) <= TELEGRAM_UPLOAD_LIMIT
  ) {
    try {
      const object = await env.FILES.get(attachmentKey)
      if (object) {
        const blob = new Blob([await object.arrayBuffer()], { type: attachmentMime || 'application/octet-stream' })
        const isImage = /^image\/(jpeg|png|webp)$/i.test(String(attachmentMime || ''))
        const sent = await telegramUpload(
          env,
          isImage ? 'sendPhoto' : 'sendDocument',
          isImage ? 'photo' : 'document',
          blob,
          attachmentName || 'file',
          { chat_id: chatId, caption: lines.join('\n').slice(0, 1000), reply_markup: keyboard },
        )
        await rememberLink(env, chatId, sent?.message_id, userId)
        return
      }
    } catch (err) {
      console.warn('telegram_owner_attachment_failed', err instanceof Error ? err.message : 'send_failed')
    }
  }
  if (attachmentName) lines.splice(3, 0, `📎 ${attachmentName}`)
  await sendOwnerText(env, userId, lines.join('\n'), keyboard)
}

function isOwnerMessage(env, message) {
  const chatId = ownerChatId(env)
  if (!chatId || String(message?.chat?.id || '') !== chatId) return false
  const ownerUserId = String(env.TELEGRAM_OWNER_USER_ID || '').trim()
  if (ownerUserId) return String(message?.from?.id || '') === ownerUserId
  return message.chat.type === 'private' || !message.from?.is_bot
}

function pickOwnerMedia(message) {
  if (Array.isArray(message.photo) && message.photo.length) {
    const photo = message.photo[message.photo.length - 1]
    return { fileId: photo.file_id, size: photo.file_size, name: `rasm-${message.message_id}.jpg`, mime: 'image/jpeg' }
  }
  if (message.video) {
    return {
      fileId: message.video.file_id,
      size: message.video.file_size,
      name: message.video.file_name || `video-${message.message_id}.mp4`,
      mime: message.video.mime_type || 'video/mp4',
    }
  }
  if (message.document) {
    return {
      fileId: message.document.file_id,
      size: message.document.file_size,
      name: message.document.file_name || `fayl-${message.message_id}`,
      mime: message.document.mime_type || 'application/octet-stream',
    }
  }
  if (message.audio) {
    return {
      fileId: message.audio.file_id,
      size: message.audio.file_size,
      name: message.audio.file_name || `audio-${message.message_id}.mp3`,
      mime: message.audio.mime_type || 'audio/mpeg',
    }
  }
  if (message.voice) {
    return {
      fileId: message.voice.file_id,
      size: message.voice.file_size,
      name: `ovozli-xabar-${message.message_id}.ogg`,
      mime: message.voice.mime_type || 'audio/ogg',
    }
  }
  if (message.video_note) {
    return {
      fileId: message.video_note.file_id,
      size: message.video_note.file_size,
      name: `video-${message.message_id}.mp4`,
      mime: 'video/mp4',
    }
  }
  if (message.animation) {
    return {
      fileId: message.animation.file_id,
      size: message.animation.file_size,
      name: message.animation.file_name || `animatsiya-${message.message_id}.mp4`,
      mime: message.animation.mime_type || 'video/mp4',
    }
  }
  return null
}

async function downloadTelegramFile(env, media) {
  if (Number(media.size || 0) > TELEGRAM_DOWNLOAD_LIMIT) return { error: 'too_large' }
  const file = await telegramCall(env, 'getFile', { file_id: media.fileId })
  if (!file?.file_path) return { error: 'missing' }
  const response = await fetch(`https://api.telegram.org/file/bot${botToken(env)}/${file.file_path}`)
  if (!response.ok) return { error: 'download_failed' }
  const body = await response.arrayBuffer()
  return { body, size: body.byteLength }
}

async function replyToOwner(env, message, text) {
  try {
    await telegramCall(env, 'sendMessage', {
      chat_id: message.chat.id,
      text,
      reply_to_message_id: message.message_id,
      allow_sending_without_reply: true,
      disable_web_page_preview: true,
    })
  } catch (err) {
    console.warn('telegram_owner_reply_failed', err instanceof Error ? err.message : 'send_failed')
  }
}

async function acknowledgeOwner(env, message) {
  try {
    await telegramCall(env, 'setMessageReaction', {
      chat_id: message.chat.id,
      message_id: message.message_id,
      reaction: [{ type: 'emoji', emoji: '👍' }],
    })
  } catch {
    await replyToOwner(env, message, '✅ Saytdagi chatga yuborildi.')
  }
}

export async function handleOwnerTelegramMessage(env, message) {
  if (!isOwnerMessage(env, message)) return false
  const text = String(message.text || message.caption || '').trim()
  const command = String(message.text || '').trim().split(/\s+/)[0]
  if (command === '/start' || command.startsWith('/start@')) return false
  if (command === '/stop' || command.startsWith('/stop@')) {
    await setActiveChatUser(env, '')
    await replyToOwner(env, message, 'Suhbat yopildi. Endi xabarlar hech kimga yuborilmaydi — kerakli xabarga reply qiling.')
    return true
  }

  let targetUserId = ''
  const repliedId = message.reply_to_message?.message_id
  if (repliedId) {
    const link = await env.DB.prepare(
      'SELECT user_id FROM telegram_message_links WHERE chat_id = ? AND message_id = ?',
    )
      .bind(String(message.chat.id), Number(repliedId))
      .first()
    targetUserId = String(link?.user_id || '')
  }
  if (!targetUserId) targetUserId = await getActiveChatUser(env)
  const media = pickOwnerMedia(message)
  if (!text && !media) return Boolean(targetUserId)
  if (!targetUserId) {
    await replyToOwner(
      env,
      message,
      'Kimga yuborishni bilmayapman. Foydalanuvchi xabariga reply qiling yoki «💬 Shu foydalanuvchiga yozish» tugmasini bosing.',
    )
    return true
  }
  const target = await loadUser(env, targetUserId)
  if (!target) {
    await replyToOwner(env, message, 'Bu foydalanuvchi saytda topilmadi.')
    return true
  }

  let attachment = null
  if (media) {
    const downloaded = await downloadTelegramFile(env, media).catch(() => ({ error: 'download_failed' }))
    if (downloaded.error) {
      await replyToOwner(
        env,
        message,
        downloaded.error === 'too_large'
          ? 'Fayl 20 MB dan katta — Telegram bot uni yuklab ololmaydi. Saytdagi chat orqali yuboring.'
          : 'Faylni yuklab bo‘lmadi. Qayta urinib ko‘ring.',
      )
      return true
    }
    attachment = { body: downloaded.body, size: downloaded.size, name: media.name, mime: media.mime }
  }

  await insertOwnerChatMessage(env, targetUserId, { text, attachment })
  await markPaymentDetailsSent(env, targetUserId)
  await rememberLink(env, message.chat.id, message.message_id, targetUserId)
  await pushNotification(env, targetUserId, {
    title: 'Kamol Project xabari',
    body: text ? text.slice(0, 220) : `Fayl yuborildi: ${attachment?.name || 'fayl'}`,
    link: '/messages',
  })
  await acknowledgeOwner(env, message)
  return true
}

async function answerCallback(env, callback, text) {
  try {
    await telegramCall(env, 'answerCallbackQuery', { callback_query_id: callback.id, text, show_alert: false })
  } catch (err) {
    console.warn('telegram_callback_answer_failed', err instanceof Error ? err.message : 'request_failed')
  }
}

async function markCallbackMessage(env, callback, note) {
  const message = callback.message
  if (!message) return
  try {
    const keyboard = message.reply_markup?.inline_keyboard || []
    const remaining = keyboard.filter((row) => !row.some((button) => /^tg(ok|no)_/.test(button.callback_data || '')))
    const payload = {
      chat_id: message.chat.id,
      message_id: message.message_id,
      reply_markup: { inline_keyboard: remaining },
    }
    if (message.caption != null) {
      await telegramCall(env, 'editMessageCaption', { ...payload, caption: `${message.caption}\n\n${note}`.slice(0, 1000) })
    } else {
      await telegramCall(env, 'editMessageText', {
        ...payload,
        text: `${message.text || ''}\n\n${note}`.slice(0, 4000),
        disable_web_page_preview: true,
      })
    }
  } catch (err) {
    console.warn('telegram_callback_edit_failed', err instanceof Error ? err.message : 'request_failed')
  }
}

function isOwnerCallback(env, callback) {
  const chatId = ownerChatId(env)
  if (!chatId || String(callback?.message?.chat?.id || '') !== chatId) return false
  const ownerUserId = String(env.TELEGRAM_OWNER_USER_ID || '').trim()
  if (ownerUserId) return String(callback?.from?.id || '') === ownerUserId
  return !callback?.from?.is_bot
}

async function approvePurchase(env, orderId) {
  const request = await env.DB.prepare('SELECT * FROM telegram_purchase_requests WHERE order_id = ?')
    .bind(orderId)
    .first()
  if (!request) return { ok: false, message: 'So‘rov topilmadi.' }
  if (request.status === 'paid') return { ok: false, message: 'Bu xarid allaqachon tasdiqlangan.' }
  if (!['requested', 'payment_claimed'].includes(request.status)) {
    return { ok: false, message: 'Bu so‘rov yopilgan.' }
  }
  const locked = await env.DB.prepare(
    `UPDATE telegram_purchase_requests SET status = 'paid', reviewed_at = ?
     WHERE order_id = ? AND status IN ('requested', 'payment_claimed')`,
  )
    .bind(nowIso(), orderId)
    .run()
  if (Number(locked.meta?.changes || 0) === 0) {
    return { ok: false, message: 'Bu xarid allaqachon tasdiqlangan.' }
  }
  try {
    await fulfillPaidOrder(env, orderId, { notify: false })
  } catch (err) {
    await env.DB.prepare(
      `UPDATE telegram_purchase_requests SET status = ? WHERE order_id = ? AND status = 'paid'`,
    )
      .bind(request.status, orderId)
      .run()
    throw err
  }

  const items = await orderItems(env, orderId)
  const buyer = await loadUser(env, request.user_id)
  for (const item of items) {
    await pushNotification(env, request.user_id, {
      title: 'Loyiha sizga topshirildi',
      body: `«${item.name || 'Loyiha'}» — barcha chizmalar va fayllar endi sizniki. Topshirish hujjatini ochib, fayllarni yuklab oling.`,
      link: `/projects/${encodeURIComponent(item.item_id)}?handover=1`,
    })
  }
  const names = items.map((item) => `«${item.name || 'Loyiha'}»`).join(', ')
  await insertOwnerChatMessage(env, request.user_id, {
    text: [
      'To‘lovingiz tasdiqlandi. Rahmat!',
      `${names} rasman sizga topshirildi — barcha chizmalar va fayllar profilingizdagi «Xaridlar» bo‘limida.`,
      'Qurilish jarayonida savollar tug‘ilsa, shu chatga yozing — yordam beramiz.',
    ].join('\n'),
  })
  const owner = await ownerAccount(env)
  if (owner) {
    await pushNotification(env, owner.id, {
      title: 'Loyiha topshirildi',
      body: `${displayName(buyer)}: ${names}`,
      chatUserId: request.user_id,
    })
  }
  return { ok: true }
}

async function rejectPurchase(env, orderId) {
  const request = await env.DB.prepare('SELECT * FROM telegram_purchase_requests WHERE order_id = ?')
    .bind(orderId)
    .first()
  if (!request || request.status !== 'payment_claimed') {
    return { ok: false, message: 'Bu so‘rov tekshiruvda emas.' }
  }
  const changed = await env.DB.prepare(
    `UPDATE telegram_purchase_requests
     SET status = 'requested', claimed_at = NULL, reviewed_at = ?, details_sent_at = COALESCE(details_sent_at, ?)
     WHERE order_id = ? AND status = 'payment_claimed'`,
  )
    .bind(nowIso(), nowIso(), orderId)
    .run()
  if (Number(changed.meta?.changes || 0) === 0) {
    return { ok: false, message: 'Bu so‘rov tekshiruvda emas.' }
  }
  await insertOwnerChatMessage(env, request.user_id, {
    text: 'To‘lovingiz hali kartaga tushmadi. Iltimos, o‘tkazmani tekshirib, chekni shu chatga yuboring — tekshirib, darhol javob beramiz.',
  })
  await pushNotification(env, request.user_id, {
    title: 'To‘lov hali tasdiqlanmadi',
    body: 'To‘lov kartaga tushmagan ko‘rinadi. Chat orqali chekni yuboring.',
    link: '/messages',
  })
  return { ok: true }
}

export async function handleSalesCallback(env, callback) {
  const data = String(callback?.data || '')
  const match = data.match(/^tg(ok|no|chat)_(.+)$/)
  if (!match) return false
  if (!isOwnerCallback(env, callback)) {
    await answerCallback(env, callback, 'Bu amal uchun huquq yo‘q.')
    return true
  }
  const [, action, value] = match
  if (action === 'chat') {
    const target = await loadUser(env, value)
    if (!target) {
      await answerCallback(env, callback, 'Foydalanuvchi topilmadi.')
      return true
    }
    await setActiveChatUser(env, value)
    await answerCallback(env, callback, `Endi xabarlaringiz ${displayName(target)} ga boradi.`)
    try {
      const sent = await telegramCall(env, 'sendMessage', {
        chat_id: callback.message.chat.id,
        text: [
          `💬 Suhbat ochildi: ${displayName(target)}`,
          '',
          'Endi shu yerga yozgan matn, karta raqami, rasm, video va fayllaringiz uning sayt chatiga avtomatik boradi.',
          'Suhbatni yopish: /stop',
        ].join('\n'),
      })
      await rememberLink(env, callback.message.chat.id, sent?.message_id, value)
    } catch (err) {
      console.warn('telegram_chat_open_failed', err instanceof Error ? err.message : 'request_failed')
    }
    return true
  }

  let result
  try {
    result = action === 'ok'
      ? await approvePurchase(env, value)
      : await rejectPurchase(env, value)
  } catch (err) {
    console.error('telegram_purchase_review_failed', err instanceof Error ? err.message : 'request_failed')
    await answerCallback(env, callback, 'Xatolik yuz berdi. Qayta bosib ko‘ring.')
    return true
  }
  if (!result.ok) {
    await answerCallback(env, callback, result.message)
    return true
  }
  await answerCallback(env, callback, action === 'ok' ? 'Tasdiqlandi — loyiha topshirildi.' : 'Foydalanuvchiga xabar berildi.')
  await markCallbackMessage(
    env,
    callback,
    action === 'ok' ? `✅ To‘lov tasdiqlandi · ${formatDate(nowIso())}` : '❌ Pul tushmagan deb belgilandi',
  )
  return true
}
