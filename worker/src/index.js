import {
  assignPublicId,
  createSession,
  destroySession,
  ensureSchema,
  grantProject,
  listAdminUsers,
  revokeProject,
  fulfillPaidOrder,
  getCart,
  getSessionUser,
  getWorkspace,
  insertProjectRow,
  isRateLimited,
  listProjects,
  mapProject,
  pushNotification,
  sanitizeCartItems,
  setCart,
  totalProjectLikes,
  userOwnsPurchase,
} from './db.js'
import {
  handleTelegramWebhook,
  notifyOwnerContact,
  notifyProjectOrder,
} from './telegram.js'
import {
  cancelTelegramRequest,
  claimTelegramPayment,
  ensureTelegramSalesSchema,
  ensureWebhookReceivesButtons,
  listOwnerTelegramRequests,
  listTelegramPurchaseRequests,
  markPaymentDetailsSent,
  openRequestItemIds,
  notifyOwnerSiteChat,
  paymentCardInfo,
  remindPendingPayments,
  reviewTelegramPurchase,
  salesRate,
  sendPaymentDetails,
  startTelegramPurchaseRequest,
} from './telegram-sales.js'
import { stripeForm, verifyStripeWebhook } from './stripe.js'
import { createLemonCheckout, verifyLemonWebhook } from './lemonsqueezy.js'
import {
  buildClickPayUrl,
  clickConfigured,
  handleClickMerchant,
  usdToClickUzs,
} from './click.js'
import {
  buildPaynetPayUrl,
  handlePaynetMerchant,
  paynetConfigured,
  usdToPaynetTiyin,
} from './paynet.js'
import { getUsdToUzsRate } from './exchange.js'
import { getImageVariantWidth, getPublicImageVariant } from './image-variants.js'
import {
  ACCENT_BY_CATEGORY,
  OWNER_LOGIN,
  SESSION_COOKIE,
  SESSION_DAYS,
  TONE_BY_CATEGORY,
  clearSessionCookie,
  error,
  hashPassword,
  hashVerificationCode,
  verifyPassword,
  isLegacyPasswordHash,
  json,
  normalizeEmail,
  normalizeLoginUsername,
  randomVerificationCode,
  nowIso,
  parseCookies,
  sessionCookie,
  uid,
  checkoutOrigin,
  safeDownloadName,
  SERVICE_RATES,
} from './utils.js'
import { sendRegisterCodeEmail } from './email.js'
import {
  formatSmsVerificationMessage,
  sendUserSms,
} from './sms.js'
import { normalizePhone, normalizeUzPhone } from './phone.js'
import { detectRequestCountry } from './country.js'
import { filterProjectFiles, isRegisteredProjectCover } from './access.js'
import { buildProjectBundle } from './project-bundle.js'
import {
  expectedUploadPartCount,
  expectedUploadPartSize,
  isAllowedInlineFile,
  validateUploadContentSize,
  validateUploadMetadata,
  validateUploadSignature,
} from './upload-security.js'
import {
  DEFAULT_OWNER_PASSWORD,
  isDefaultOwnerPassword,
  isOwnerUser,
  requireOwner,
  requireShopper,
  requireUser,
  requiresUzbekPhone,
} from './authorization.js'

async function readJson(request) {
  try {
    return await request.json()
  } catch {
    return null
  }
}

async function filterProjectFilesByAccess(env, project, user) {
  if (!project || isOwnerUser(user)) return filterProjectFiles(project, { isOwner: true })
  const purchased = user ? await userOwnsPurchase(env, user.id, project.id) : false
  return filterProjectFiles(project, { purchased })
}

function normalizeFloorDetails(value, floorCount) {
  const source = Array.isArray(value) ? value : []
  const count = Math.min(12, Math.max(1, Number(floorCount) || 1))
  return Array.from({ length: count }, (_, floorIndex) => {
    const floor = source[floorIndex] && typeof source[floorIndex] === 'object'
      ? source[floorIndex]
      : {}
    const sourceRooms = floor.rooms && typeof floor.rooms === 'object' ? floor.rooms : {}
    const rooms = {}
    for (const key of ['bedrooms', 'kidsBedroom', 'kitchen', 'livingRoom', 'bathroom', 'hall']) {
      rooms[key] = Math.min(999, Math.max(0, Math.floor(Number(sourceRooms[key]) || 0)))
    }
    const customRooms = Array.isArray(floor.customRooms)
      ? floor.customRooms.slice(0, 30).flatMap((room) => {
          if (!room || typeof room !== 'object') return []
          const title = String(room.title || '').trim().slice(0, 80)
          if (!title) return []
          return [{
            title,
            value: Math.min(999, Math.max(0, Math.floor(Number(room.value) || 0))),
          }]
        })
      : []
    return { rooms, customRooms }
  })
}

function floorRoomTotals(floors) {
  return floors.reduce((totals, floor) => ({
    bedrooms: totals.bedrooms + (floor.rooms.bedrooms || 0) + (floor.rooms.kidsBedroom || 0),
    bathrooms: totals.bathrooms + (floor.rooms.bathroom || 0),
  }), { bedrooms: 0, bathrooms: 0 })
}

async function readRequestBodyLimited(request, maxBytes) {
  if (!request.body) return new Uint8Array()
  const reader = request.body.getReader()
  const chunks = []
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > maxBytes) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

function publicSocialItem(row) {
  return {
    id: row.id,
    projectId: row.project_id || '',
    type: row.content_type,
    title: row.highlight_title || '',
    caption: row.caption || '',
    mime: row.mime,
    url: `/api/social/media/${encodeURIComponent(row.id)}`,
    createdAt: row.created_at,
    expiresAt: row.expires_at || null,
  }
}

async function getSocialFeed(env, userId = '', includeInteractions = false) {
  const now = nowIso()
  const [stories, highlights] = await Promise.all([
    env.DB.prepare(
      `SELECT * FROM social_media
       WHERE content_type = 'story' AND expires_at > ?
       ORDER BY created_at DESC`,
    )
      .bind(now)
      .all(),
    env.DB.prepare(
      `SELECT h.id AS highlight_id, h.scope, h.project_id, h.title AS highlight_title, h.cover_media_id,
         m.id, m.content_type, m.file_name, m.mime, m.caption, m.show_on_home, m.created_at, m.expires_at
       FROM social_highlights h
       JOIN social_media m ON m.highlight_id = h.id
       ORDER BY h.created_at DESC, m.created_at ASC`,
    ).all(),
  ])
  const brand = { stories: [], highlights: [] }
  const projects = {}
  const target = (scope, projectId) => {
    if (scope === 'brand') return brand
    if (!projects[projectId]) projects[projectId] = { stories: [], highlights: [] }
    return projects[projectId]
  }
  for (const row of stories.results || []) {
    const item = publicSocialItem(row)
    target(row.scope, row.project_id).stories.push(item)
    if (row.scope === 'project' && row.show_on_home) brand.stories.push(item)
  }
  const highlightMap = new Map()
  for (const row of highlights.results || []) {
    const getGroup = (key, destination) => {
      let group = highlightMap.get(key)
      if (!group) {
        group = { id: row.highlight_id, title: row.highlight_title, items: [], coverUrl: '' }
        highlightMap.set(key, group)
        destination.highlights.push(group)
      }
      return group
    }
    const item = publicSocialItem({ ...row, content_type: 'highlight' })
    const sourceKey = `${row.scope}:${row.project_id || 'brand'}:${row.highlight_id}`
    const sourceGroup = getGroup(sourceKey, target(row.scope, row.project_id))
    sourceGroup.items.push(item)
    if (item.id === row.cover_media_id) sourceGroup.coverUrl = item.url
    if (row.scope === 'project' && row.show_on_home) {
      const homeGroup = getGroup(`brand:${row.highlight_id}`, brand)
      homeGroup.items.push(item)
      if (item.id === row.cover_media_id) homeGroup.coverUrl = item.url
    }
  }
  if (!includeInteractions) return { brand, projects }

  const [likeCounts, userLikes] = await Promise.all([
    env.DB.prepare(
      `SELECT media_id, COUNT(*) AS likes_count
       FROM social_media_likes GROUP BY media_id`,
    ).all(),
    userId
      ? env.DB.prepare('SELECT media_id FROM social_media_likes WHERE user_id = ?')
          .bind(userId)
          .all()
      : Promise.resolve({ results: [] }),
  ])
  const counts = new Map((likeCounts.results || []).map((row) => [row.media_id, Number(row.likes_count)]))
  const likedIds = new Set((userLikes.results || []).map((row) => row.media_id))
  const feedItems = [
    ...brand.stories,
    ...Object.values(projects).flatMap((group) => group.stories),
    ...brand.highlights.flatMap((group) => group.items),
    ...Object.values(projects).flatMap((entry) => entry.highlights.flatMap((group) => group.items)),
  ]
  for (const item of feedItems) {
    item.likesCount = counts.get(item.id) || 0
    item.likedByUser = likedIds.has(item.id)
  }
  return { brand, projects }
}

async function getSocialInteractions(env, mediaId, userId = '') {
  const [count, commentsCount, comments, likers, liked] = await Promise.all([
    env.DB.prepare('SELECT COUNT(*) AS total FROM social_media_likes WHERE media_id = ?')
      .bind(mediaId)
      .first(),
    env.DB.prepare('SELECT COUNT(*) AS total FROM social_comments WHERE media_id = ?')
      .bind(mediaId)
      .first(),
    env.DB.prepare(
      `SELECT c.id, c.text, c.created_at, u.id AS user_id, u.public_id,
         u.first_name, u.last_name, u.login, u.picture
       FROM social_comments c JOIN users u ON u.id = c.user_id
       WHERE c.media_id = ? ORDER BY c.created_at DESC LIMIT 100`,
    )
      .bind(mediaId)
      .all(),
    env.DB.prepare(
      `SELECT u.id, u.public_id, u.first_name, u.last_name, u.login, u.picture
       FROM social_media_likes l JOIN users u ON u.id = l.user_id
       WHERE l.media_id = ? ORDER BY l.created_at DESC LIMIT 100`,
    )
      .bind(mediaId)
      .all(),
    userId
      ? env.DB.prepare('SELECT 1 AS liked FROM social_media_likes WHERE media_id = ? AND user_id = ?')
          .bind(mediaId, userId)
          .first()
      : Promise.resolve(null),
  ])
  const displayName = (user) =>
    `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.login || 'User'
  return {
    likesCount: Number(count?.total || 0),
    commentsCount: Number(commentsCount?.total || 0),
    likedByUser: Boolean(liked),
    likers: (likers.results || []).map((entry) => ({
      id: entry.id,
      publicId: entry.public_id || '',
      name: displayName(entry),
      picture: entry.picture || '',
    })),
    likersTruncated: Number(count?.total || 0) > (likers.results || []).length,
    comments: (comments.results || []).reverse().map((entry) => ({
      id: entry.id,
      text: entry.text,
      createdAt: entry.created_at,
      user: {
        id: entry.user_id,
        publicId: entry.public_id || '',
        name: displayName(entry),
        picture: entry.picture || '',
      },
    })),
  }
}

async function issueEmailCode(env, userRow, locale, { force = false } = {}) {
  const email = normalizeEmail(userRow.email || userRow.login)
  if (!email) return { ok: false, error: 'invalid_email' }
  if (!force && userRow.verify_code_expires && userRow.verify_code_hash) {
    const left = new Date(userRow.verify_code_expires).getTime() - Date.now()
    if (left > 8 * 60 * 1000) return { ok: true, skipped: true }
  }
  const code = randomVerificationCode()
  const codeHash = await hashVerificationCode(code, email)
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString()
  await env.DB.prepare(
    `UPDATE users
     SET verify_code_hash = ?, verify_code_expires = ?, verify_code_attempts = 0
     WHERE id = ?`,
  )
    .bind(codeHash, expiresAt, userRow.id)
    .run()
  const sent = await sendRegisterCodeEmail(env, { to: email, code, locale, kind: 'google' })
  if (!sent.ok) {
    await env.DB.prepare(
      `UPDATE users
       SET verify_code_hash = NULL, verify_code_expires = NULL, verify_code_attempts = 0
       WHERE id = ?`,
    )
      .bind(userRow.id)
      .run()
  }
  return sent
}

function clientIp(request) {
  return request.headers.get('CF-Connecting-IP') || 'unknown'
}

async function issueSmsCode(env, {
  phone,
  purpose,
  messagePurpose,
  userId = null,
  locale = 'uz',
}) {
  const code = randomVerificationCode()
  const smsPepper = String(env.ESKIZ_PASSWORD || '')
  const codeHash = await hashVerificationCode(code, `${purpose}:${phone}:${smsPepper}`)
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString()
  await env.DB.prepare(
    `INSERT INTO auth_sms_codes (phone, purpose, user_id, code_hash, attempts, expires_at, created_at)
     VALUES (?, ?, ?, ?, 0, ?, ?)
     ON CONFLICT(phone, purpose) DO UPDATE SET
       user_id = excluded.user_id,
       code_hash = excluded.code_hash,
       attempts = 0,
       expires_at = excluded.expires_at,
       created_at = excluded.created_at`,
  )
    .bind(phone, purpose, userId, codeHash, expiresAt, nowIso())
    .run()

  const sent = await sendUserSms(
    env,
    phone,
    formatSmsVerificationMessage(code, locale, messagePurpose),
  )
  if (!sent.ok) {
    await env.DB.prepare('DELETE FROM auth_sms_codes WHERE phone = ? AND purpose = ?')
      .bind(phone, purpose)
      .run()
    return sent
  }
  return { ok: true }
}

async function consumeSmsCode(env, { phone, purpose, code, userId = null }) {
  const row = await env.DB.prepare(
    'SELECT code_hash, attempts, expires_at, user_id FROM auth_sms_codes WHERE phone = ? AND purpose = ?',
  )
    .bind(phone, purpose)
    .first()
  if (!row) return { ok: false, error: 'code_invalid' }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await env.DB.prepare('DELETE FROM auth_sms_codes WHERE phone = ? AND purpose = ?')
      .bind(phone, purpose)
      .run()
    return { ok: false, error: 'code_expired' }
  }
  if (Number(row.attempts) >= 6 || (userId && row.user_id !== userId)) {
    return { ok: false, error: 'code_invalid' }
  }

  const smsPepper = String(env.ESKIZ_PASSWORD || '')
  const expectedHash = await hashVerificationCode(code, `${purpose}:${phone}:${smsPepper}`)
  if (expectedHash !== row.code_hash) {
    await env.DB.prepare(
      `UPDATE auth_sms_codes SET attempts = attempts + 1
       WHERE phone = ? AND purpose = ? AND attempts < 6`,
    )
      .bind(phone, purpose)
      .run()
    return { ok: false, error: 'code_invalid' }
  }

  const consumed = await env.DB.prepare(
    `DELETE FROM auth_sms_codes
     WHERE phone = ? AND purpose = ? AND code_hash = ? AND attempts < 6 AND expires_at > ?`,
  )
    .bind(phone, purpose, row.code_hash, nowIso())
    .run()
  if (Number(consumed.meta?.changes || 0) !== 1) return { ok: false, error: 'code_invalid' }
  return { ok: true }
}

function tooManyRequests() {
  return error(429, 'rate_limited')
}

async function createPendingOrder(env, user, items, type) {
  const total = items.reduce(
    (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1),
    0,
  )
  const orderId = uid('ord')
  await env.DB.prepare(
    `INSERT INTO orders (id, user_id, type, status, total, payload, created_at)
     VALUES (?, ?, ?, 'pending_payment', ?, NULL, ?)`,
  )
    .bind(orderId, user.id, type, total, nowIso())
    .run()

  for (const item of items) {
    await env.DB.prepare(
      `INSERT INTO order_items (order_id, item_id, name, price, quantity, tone, meta)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        orderId,
        item.id,
        item.name,
        item.price,
        item.quantity,
        item.tone || 'teal',
        item.meta || '',
      )
      .run()
  }
  return { orderId, total }
}

async function handleApi(request, env, executionContext) {
  await ensureSchema(env)
  await ensureTelegramSalesSchema(env)

  const url = new URL(request.url)
  const secure = url.protocol === 'https:'
  const path = url.pathname.replace(/\/+$/, '') || '/'
  const method = request.method.toUpperCase()
  const user = await getSessionUser(env, request)

  if (path === '/api/telegram' && method === 'POST') {
    return handleTelegramWebhook(
      request,
      env,
      (orderId) => fulfillPaidOrder(env, orderId),
    )
  }

  // ---- Auth ----
  if (path === '/api/auth/me' && method === 'GET') {
    return json({ ok: true, user })
  }

  if (path === '/api/auth/sms/send' && method === 'POST') {
    const denied = requireUser(user, true)
    if (denied) return denied
    const body = await readJson(request)
    if (!body || body.purpose !== 'profile') return error(400, 'validation')
    const phone = normalizeUzPhone(body.phone)
    if (!phone) return error(400, 'phone')
    if (
      await isRateLimited(env, `phone-profile-ip:${clientIp(request)}`, 20, 900)
      || await isRateLimited(env, `phone-profile:${user.id}`, 8, 900)
      || await isRateLimited(env, `phone-profile-destination:${phone}`, 5, 900)
    ) {
      return tooManyRequests()
    }
    const duplicate = await env.DB.prepare(
      'SELECT id FROM users WHERE phone = ? AND id != ? LIMIT 1',
    )
      .bind(phone, user.id)
      .first()
    if (duplicate) return error(409, 'phone_exists')
    const sent = await issueSmsCode(env, {
      phone,
      purpose: 'profile',
      messagePurpose: 'profile',
      userId: user.id,
      locale: String(body.locale || 'uz').slice(0, 2),
    })
    if (!sent.ok) return error(sent.error === 'sms_not_configured' ? 503 : 502, sent.error)
    return json({ ok: true })
  }

  if (path === '/api/boot' && method === 'GET') {
    const [rawProjects, social] = await Promise.all([
      listProjects(env, user?.id || ''),
      getSocialFeed(env, user?.id || '', isOwnerUser(user)),
    ])
    const projects = await Promise.all(
      rawProjects.map((project) => filterProjectFilesByAccess(env, project, user)),
    )
    const workspace = await getWorkspace(env, user, projects)
    return json({
      ok: true,
      user,
      projects,
      social,
      ...(
        !requiresUzbekPhone(user) || user?.phoneVerified || isOwnerUser(user)
          ? workspace
          : {}
      ),
      publicConfig: {
        googleClientId: String(env.GOOGLE_CLIENT_ID || '').trim(),
        country: detectRequestCountry(request),
      },
    })
  }

  if (path === '/api/config' && method === 'GET') {
    return json({
      ok: true,
      googleClientId: String(env.GOOGLE_CLIENT_ID || '').trim(),
      country: detectRequestCountry(request),
    })
  }

  if (path === '/api/auth/register/start' && method === 'POST') {
    const body = await readJson(request)
    if (!body) return error(400, 'validation')
    const email = normalizeEmail(body.email)
    const cleanLogin = normalizeLoginUsername(body.login)
    const firstName = String(body.firstName || '').trim()
    const lastName = String(body.lastName || '').trim()
    const country = detectRequestCountry(request)
      || String(body.country || '').trim().toUpperCase()
    const rawPhone = String(body.phone || '').trim()
    const phone = rawPhone && country === 'UZ' ? normalizeUzPhone(rawPhone) : null
    const password = String(body.password || '')
    const locale = String(body.locale || 'uz').slice(0, 2)

    if (cleanLogin === OWNER_LOGIN) return error(400, 'login_exists')
    if (await isRateLimited(env, `register-ip:${clientIp(request)}`, 8, 3600)) {
      return tooManyRequests()
    }
    if (email && (await isRateLimited(env, `register-email:${email}`, 5, 3600))) {
      return tooManyRequests()
    }
    if (phone && await isRateLimited(env, `register-phone:${phone}`, 5, 3600)) {
      return tooManyRequests()
    }
    if (!cleanLogin) return error(400, 'invalid_login')
    if (!/^[A-Z]{2}$/.test(country)) return error(400, 'country_required')
    if (!firstName || !lastName || password.length < 8) return error(400, 'validation')
    const uzPhoneOnly = country === 'UZ'
    if (uzPhoneOnly && !phone) return error(400, 'phone')
    if (!uzPhoneOnly && !email) return error(400, 'invalid_email')
    if (rawPhone && country !== 'UZ') return error(400, 'phone_country_not_supported')
    if (rawPhone && !phone) return error(400, 'phone')
    if (phone && (!String(env.ESKIZ_EMAIL || '').trim() || !String(env.ESKIZ_PASSWORD || '').trim())) {
      return error(503, 'sms_not_configured')
    }
    if (phone && await env.DB.prepare('SELECT id FROM users WHERE phone = ? LIMIT 1').bind(phone).first()) {
      return error(409, 'phone_exists')
    }

    const loginTaken = await env.DB.prepare('SELECT id FROM users WHERE login = ?')
      .bind(cleanLogin)
      .first()
    if (loginTaken) return error(409, 'login_exists')

    const accountEmail = uzPhoneOnly && !email
      ? `${phone.replace(/\D/g, '')}@phone.kamolproject.local`
      : email
    const emailTaken = await env.DB.prepare(
      `SELECT id FROM users WHERE email = ? OR login = ?`,
    )
      .bind(accountEmail, accountEmail)
      .first()
    if (emailTaken) return error(409, 'email_exists')

    const code = uzPhoneOnly ? '' : randomVerificationCode()
    const codeHash = uzPhoneOnly ? '' : await hashVerificationCode(code, accountEmail)
    const passwordHash = await hashPassword(password)
    const pendingId = uid('rp')
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString()
    const createdAt = nowIso()

    await env.DB.prepare('DELETE FROM registration_pending WHERE email = ?').bind(accountEmail).run()
    await env.DB.prepare(
      `INSERT INTO registration_pending
        (id, email, login, first_name, last_name, phone, country, password_hash, code_hash, attempts, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    )
      .bind(
        pendingId,
        accountEmail,
        cleanLogin,
        firstName,
        lastName,
        phone || '',
        country,
        passwordHash,
        codeHash,
        expiresAt,
        createdAt,
      )
      .run()

    if (!uzPhoneOnly) {
      const sent = await sendRegisterCodeEmail(env, { to: accountEmail, code, locale })
      if (!sent.ok) {
        await env.DB.prepare('DELETE FROM registration_pending WHERE id = ?').bind(pendingId).run()
        return error(sent.error === 'email_not_configured' ? 503 : 502, sent.error)
      }
    }
    if (phone) {
      const sms = await issueSmsCode(env, {
        phone,
        purpose: 'register',
        messagePurpose: 'register',
        locale,
      })
      if (!sms.ok) {
        await env.DB.prepare('DELETE FROM registration_pending WHERE id = ?').bind(pendingId).run()
        return error(sms.error === 'sms_not_configured' ? 503 : 502, sms.error)
      }
    }

    return json({ ok: true, email: accountEmail, verifyPhone: Boolean(uzPhoneOnly && phone) })
  }

  if (path === '/api/auth/register/complete' && method === 'POST') {
    const body = await readJson(request)
    if (!body) return error(400, 'validation')
    const email = normalizeEmail(body.email)
    const code = String(body.code || '').trim()
    const phoneCode = String(body.phoneCode || '').trim()
    if (!email) return error(400, 'validation')
    if (await isRateLimited(env, `register-verify:${email}`, 12, 900)) {
      return tooManyRequests()
    }

    const pending = await env.DB.prepare('SELECT * FROM registration_pending WHERE email = ?')
      .bind(email)
      .first()
    if (!pending) return error(400, 'code_invalid')

    const uzPhoneOnly = pending.country === 'UZ' && pending.phone && !pending.code_hash
    if (uzPhoneOnly) {
      if (!/^\d{6}$/.test(phoneCode)) return error(400, 'phone_code_invalid')
    } else if (!/^\d{6}$/.test(code)) {
      return error(400, 'validation')
    }
    if (new Date(pending.expires_at).getTime() < Date.now()) {
      await env.DB.prepare('DELETE FROM registration_pending WHERE id = ?').bind(pending.id).run()
      return error(400, 'code_expired')
    }
    if (Number(pending.attempts) >= 6) {
      await env.DB.prepare('DELETE FROM registration_pending WHERE id = ?').bind(pending.id).run()
      return error(429, 'code_invalid')
    }

    let phoneVerifiedAt = null
    if (uzPhoneOnly) {
      const phoneVerification = await consumeSmsCode(env, {
        phone: pending.phone,
        purpose: 'register',
        code: phoneCode,
      })
      if (!phoneVerification.ok) return error(400, phoneVerification.error)
      phoneVerifiedAt = nowIso()
    } else {
      const codeHash = await hashVerificationCode(code, email)
      if (codeHash !== pending.code_hash) {
        await env.DB.prepare(
          'UPDATE registration_pending SET attempts = attempts + 1 WHERE id = ?',
        )
          .bind(pending.id)
          .run()
        return error(400, 'code_invalid')
      }
      if (pending.phone) {
        const phoneCode = String(body.phoneCode || '').trim()
        if (!/^\d{6}$/.test(phoneCode)) return error(400, 'phone_code_invalid')
        const phoneVerification = await consumeSmsCode(env, {
          phone: pending.phone,
          purpose: 'register',
          code: phoneCode,
        })
        if (!phoneVerification.ok) return error(400, phoneVerification.error)
        phoneVerifiedAt = nowIso()
      }
    }

    const loginTaken = await env.DB.prepare('SELECT id FROM users WHERE login = ?')
      .bind(pending.login)
      .first()
    if (loginTaken) {
      await env.DB.prepare('DELETE FROM registration_pending WHERE id = ?').bind(pending.id).run()
      return error(409, 'login_exists')
    }
    const phoneTaken = pending.phone
      ? await env.DB.prepare('SELECT id FROM users WHERE phone = ? LIMIT 1')
          .bind(pending.phone)
          .first()
      : null
    if (phoneTaken) {
      await env.DB.prepare('DELETE FROM registration_pending WHERE id = ?').bind(pending.id).run()
      return error(409, 'phone_exists')
    }

    const id = uid('u')
    await env.DB.prepare(
      `INSERT INTO users (id, login, email, first_name, last_name, phone, country, phone_verified_at, password_hash, provider, role, picture, google_id, email_verified, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'local', 'user', '', NULL, 1, ?)`,
    )
      .bind(
        id,
        pending.login,
        pending.email,
        pending.first_name,
        pending.last_name,
        pending.phone || null,
        pending.country,
        phoneVerifiedAt,
        pending.password_hash,
        nowIso(),
      )
      .run()
    await env.DB.prepare('DELETE FROM registration_pending WHERE id = ?').bind(pending.id).run()
    await assignPublicId(env, id)

    await pushNotification(env, id, {
      title: 'Welcome',
      body: 'Hisobingiz yaratildi. Loyihalarni saqlashingiz va buyurtma berishingiz mumkin.',
    })

    const session = await createSession(env, id)
    const created = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first()
    return json(
      { ok: true, user: (await import('./utils.js')).safeUser(created) },
      200,
      { 'Set-Cookie': sessionCookie(session.token, SESSION_DAYS * 86400, secure) },
    )
  }

  if (path === '/api/auth/password/reset/start' && method === 'POST') {
    const body = await readJson(request)
    if (!body) return error(400, 'validation')
    const phone = normalizeUzPhone(body.phone)
    const locale = String(body.locale || 'uz').slice(0, 2)
    if (!phone) return error(400, 'phone')
    if (
      await isRateLimited(env, `password-reset-ip:${clientIp(request)}`, 8, 3600)
      || await isRateLimited(env, `password-reset-phone:${phone}`, 5, 3600)
    ) {
      return tooManyRequests()
    }
    if (!String(env.ESKIZ_EMAIL || '').trim() || !String(env.ESKIZ_PASSWORD || '').trim()) {
      return error(503, 'sms_not_configured')
    }
    const { results: matches } = await env.DB.prepare(
      'SELECT id FROM users WHERE phone = ? AND phone_verified_at IS NOT NULL LIMIT 2',
    )
      .bind(phone)
      .all()
    if (matches?.length === 1) {
      const sent = await issueSmsCode(env, {
        phone,
        purpose: 'password_reset',
        messagePurpose: 'reset',
        userId: matches[0].id,
        locale,
      })
      if (!sent.ok) console.error('password_reset_sms_delivery_failed', sent.error)
    }
    return json({ ok: true, delivery: 'unconfirmed' })
  }

  if (path === '/api/auth/password/reset/complete' && method === 'POST') {
    const body = await readJson(request)
    if (!body) return error(400, 'validation')
    const phone = normalizeUzPhone(body.phone)
    const code = String(body.code || '').trim()
    const newPassword = String(body.newPassword || '')
    if (!phone || !/^\d{6}$/.test(code)) return error(400, 'validation')
    if (newPassword.length < 8 || newPassword.length > 200) return error(400, 'password_short')
    if (newPassword === DEFAULT_OWNER_PASSWORD) return error(400, 'password_weak')
    if (
      await isRateLimited(env, `password-reset-complete-ip:${clientIp(request)}`, 12, 900)
      || await isRateLimited(env, `password-reset-complete-phone:${phone}`, 8, 900)
    ) {
      return tooManyRequests()
    }

    const { results: matches } = await env.DB.prepare(
      'SELECT id FROM users WHERE phone = ? AND phone_verified_at IS NOT NULL LIMIT 2',
    )
      .bind(phone)
      .all()
    if (matches?.length !== 1) return error(400, 'code_invalid')
    const verified = await consumeSmsCode(env, {
      phone,
      purpose: 'password_reset',
      code,
      userId: matches[0].id,
    })
    if (!verified.ok) return error(400, verified.error)

    await env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?')
      .bind(await hashPassword(newPassword), matches[0].id)
      .run()
    await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?')
      .bind(matches[0].id)
      .run()
    return json({ ok: true })
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const body = await readJson(request)
    if (!body) return error(400, 'validation')
    const cleanLogin = String(body.login || '').trim().toLowerCase()
    const password = String(body.password || '')
    if (!cleanLogin || !password) return error(400, 'validation')
    if (
      await isRateLimited(env, `login-ip:${clientIp(request)}`, 20, 900)
      || await isRateLimited(env, `login:${cleanLogin}`, 30, 900)
    ) {
      return tooManyRequests()
    }

    const found = await env.DB.prepare(
      `SELECT * FROM users
       WHERE login = ?
          OR (email IS NOT NULL AND email != '' AND email = ?)
       LIMIT 1`,
    )
      .bind(cleanLogin, cleanLogin)
      .first()
    if (!found || !String(found.password_hash || '').trim()) return error(401, 'invalid')
    const ok = await verifyPassword(password, found.password_hash)
    if (!ok) return error(401, 'invalid')
    if (isDefaultOwnerPassword(found, password)) {
      return error(403, 'owner_password_rotation_required')
    }
    const weakPassword = password === DEFAULT_OWNER_PASSWORD
    if (isLegacyPasswordHash(found.password_hash)) {
      const upgraded = await hashPassword(password)
      await env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?')
        .bind(upgraded, found.id)
        .run()
    }

    const session = await createSession(env, found.id)
    return json(
      { ok: true, user: (await import('./utils.js')).safeUser(found), weakPassword },
      200,
      { 'Set-Cookie': sessionCookie(session.token, SESSION_DAYS * 86400, secure) },
    )
  }

  if (path === '/api/auth/login/phone/start' && method === 'POST') {
    const body = await readJson(request)
    if (!body) return error(400, 'validation')
    const phone = normalizeUzPhone(body.phone)
    if (!phone) return error(400, 'phone')
    if (
      await isRateLimited(env, `phone-login-ip:${clientIp(request)}`, 20, 900)
      || await isRateLimited(env, `phone-login:${phone}`, 8, 900)
    ) {
      return tooManyRequests()
    }
    if (!String(env.ESKIZ_EMAIL || '').trim() || !String(env.ESKIZ_PASSWORD || '').trim()) {
      return error(503, 'sms_not_configured')
    }
    const { results: matches } = await env.DB.prepare(
      'SELECT id FROM users WHERE phone = ? LIMIT 2',
    )
      .bind(phone)
      .all()
    if (matches?.length === 1) {
      const sent = await issueSmsCode(env, {
        phone,
        purpose: 'phone_login',
        messagePurpose: 'login',
        userId: matches[0].id,
        locale: String(body.locale || 'uz').slice(0, 2),
      })
      if (!sent.ok) return error(sent.error === 'sms_not_configured' ? 503 : 502, sent.error)
    }
    return json({ ok: true, delivery: 'unconfirmed' })
  }

  if (path === '/api/auth/login/phone' && method === 'POST') {
    const body = await readJson(request)
    if (!body) return error(400, 'validation')
    const phone = normalizeUzPhone(body.phone)
    const code = String(body.code || '').trim()
    if (!phone || !/^\d{6}$/.test(code)) return error(400, 'validation')
    if (
      await isRateLimited(env, `phone-login-complete-ip:${clientIp(request)}`, 20, 900)
      || await isRateLimited(env, `phone-login-complete:${phone}`, 8, 900)
    ) {
      return tooManyRequests()
    }
    const { results: matches } = await env.DB.prepare(
      'SELECT * FROM users WHERE phone = ? LIMIT 2',
    )
      .bind(phone)
      .all()
    if (matches?.length !== 1) return error(401, 'invalid_phone_account')

    const found = matches[0]
    const verification = await consumeSmsCode(env, {
      phone,
      purpose: 'phone_login',
      code,
      userId: found.id,
    })
    if (!verification.ok) return error(401, verification.error)
    await env.DB.prepare(
      'UPDATE users SET phone_verified_at = COALESCE(phone_verified_at, ?) WHERE id = ?',
    )
      .bind(nowIso(), found.id)
      .run()
    const verifiedUser = await env.DB.prepare('SELECT * FROM users WHERE id = ?')
      .bind(found.id)
      .first()
    if (!verifiedUser) return error(401, 'invalid_phone_account')
    const session = await createSession(env, found.id)
    return json(
      { ok: true, user: (await import('./utils.js')).safeUser(verifiedUser) },
      200,
      { 'Set-Cookie': sessionCookie(session.token, SESSION_DAYS * 86400, secure) },
    )
  }

  if (path === '/api/auth/google' && method === 'POST') {
    const body = await readJson(request)
    const accessToken = body?.accessToken
    if (!accessToken) return error(400, 'validation')
    const country = detectRequestCountry(request)
      || String(body?.country || '').trim().toUpperCase()
    if (country && !/^[A-Z]{2}$/.test(country)) return error(400, 'country_required')
    if (await isRateLimited(env, `google:${clientIp(request)}`, 20, 900)) {
      return tooManyRequests()
    }

    if (env.GOOGLE_CLIENT_ID) {
      const infoRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`,
      )
      if (!infoRes.ok) return error(401, 'google')
      const info = await infoRes.json()
      const audience = info.azp || info.aud
      if (audience !== env.GOOGLE_CLIENT_ID) return error(401, 'google')
    }

    const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (!profileRes.ok) return error(401, 'google')
    const profile = await profileRes.json()
    if (!profile.sub || !profile.email) return error(401, 'google')

    const loginKey = String(profile.email).toLowerCase()
    if (loginKey === OWNER_LOGIN) return error(403, 'forbidden')
    let googleUser = await env.DB.prepare(
      `SELECT * FROM users WHERE google_id = ? OR (provider = 'google' AND login = ?)`,
    )
      .bind(profile.sub, loginKey)
      .first()

    const oauthEmailVerified = profile.email_verified !== false ? 1 : 0
    if (!googleUser) {
      const id = `g-${profile.sub}`
      await env.DB.prepare(
        `INSERT INTO users (id, login, email, first_name, last_name, phone, country, password_hash, provider, role, picture, google_id, email_verified, created_at)
         VALUES (?, ?, ?, ?, ?, '', ?, '', 'google', 'user', ?, ?, ?, ?)`,
      )
        .bind(
          id,
          loginKey,
          loginKey,
          profile.given_name || profile.name || '',
          profile.family_name || '',
          country || null,
          profile.picture || '',
          profile.sub,
          oauthEmailVerified,
          nowIso(),
        )
        .run()
      await assignPublicId(env, id)
      googleUser = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first()
      await pushNotification(env, id, {
        title: 'Google',
        body: `${googleUser.first_name || 'User'}, Google orqali kirdingiz.`,
      })
    } else {
      await env.DB.prepare(
        `UPDATE users SET google_id = ?, first_name = ?, last_name = ?, picture = ?, login = ?,
           country = COALESCE(NULLIF(country, ''), ?),
           email_verified = CASE WHEN ? = 1 THEN 1 ELSE email_verified END
         WHERE id = ? AND login != ?`,
      )
        .bind(
          profile.sub,
          profile.given_name || googleUser.first_name || '',
          profile.family_name || googleUser.last_name || '',
          profile.picture || googleUser.picture || '',
          loginKey,
          country || null,
          oauthEmailVerified,
          googleUser.id,
          OWNER_LOGIN,
        )
        .run()
      googleUser = await env.DB.prepare('SELECT * FROM users WHERE id = ?')
        .bind(googleUser.id)
        .first()
    }

    const session = await createSession(env, googleUser.id)
    const refreshedUser = await env.DB.prepare('SELECT * FROM users WHERE id = ?')
      .bind(googleUser.id)
      .first()
    const needsPassword = !String(refreshedUser.password_hash || '').trim()
    return json(
      {
        ok: true,
        user: (await import('./utils.js')).safeUser(refreshedUser),
        needsPassword,
        needsEmailCode: false,
        emailSent: true,
        emailError: null,
      },
      200,
      { 'Set-Cookie': sessionCookie(session.token, SESSION_DAYS * 86400, secure) },
    )
  }

  if (path === '/api/auth/email/send' && method === 'POST') {
    const denied = requireUser(user, true)
    if (denied) return denied
    if (user.provider !== 'google' || user.emailVerified) return json({ ok: true, skipped: true })
    const body = await readJson(request)
    const row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first()
    if (!row) return error(401, 'auth')
    if (await isRateLimited(env, `email-code:${user.id}`, 5, 900)) return tooManyRequests()
    const sent = await issueEmailCode(env, row, String(body?.locale || 'uz'), {
      force: Boolean(body?.force),
    })
    if (!sent.ok) return error(sent.error === 'email_not_configured' ? 503 : 502, sent.error)
    return json({ ok: true, skipped: Boolean(sent.skipped) })
  }

  if (path === '/api/auth/email/verify' && method === 'POST') {
    const denied = requireUser(user, true)
    if (denied) return denied
    if (user.provider !== 'google' || user.emailVerified) {
      return json({ ok: true, user })
    }
    const body = await readJson(request)
    const code = String(body?.code || '').trim()
    if (!/^\d{6}$/.test(code)) return error(400, 'validation')
    if (await isRateLimited(env, `email-verify:${user.id}`, 12, 900)) return tooManyRequests()
    const row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first()
    if (!row?.verify_code_hash || !row.verify_code_expires) return error(400, 'code_invalid')
    if (new Date(row.verify_code_expires).getTime() < Date.now()) return error(400, 'code_expired')
    if (Number(row.verify_code_attempts) >= 6) return error(429, 'code_invalid')
    const email = normalizeEmail(row.email || row.login)
    const codeHash = await hashVerificationCode(code, email)
    if (codeHash !== row.verify_code_hash) {
      await env.DB.prepare(
        'UPDATE users SET verify_code_attempts = COALESCE(verify_code_attempts, 0) + 1 WHERE id = ?',
      )
        .bind(user.id)
        .run()
      return error(400, 'code_invalid')
    }
    await env.DB.prepare(
      `UPDATE users
       SET email_verified = 1, verify_code_hash = NULL, verify_code_expires = NULL, verify_code_attempts = 0
       WHERE id = ?`,
    )
      .bind(user.id)
      .run()
    const fresh = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first()
    return json({ ok: true, user: (await import('./utils.js')).safeUser(fresh) })
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    await destroySession(env, request)
    return json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie(secure) })
  }

  if (path === '/api/users/me' && method === 'PATCH') {
    const denied = requireUser(user, true)
    if (denied) return denied
    const body = await readJson(request)
    if (
      body?.country != null
      && requiresUzbekPhone(user)
      && String(body.country).trim().toUpperCase() !== 'UZ'
    ) {
      return error(400, 'country_locked')
    }
    const country = body?.country != null
      ? String(body.country).trim().toUpperCase()
      : String(user.country || '').trim().toUpperCase()
    if (body?.country != null && !/^[A-Z]{2}$/.test(country)) {
      return error(400, 'country_required')
    }
    const requiresPhone = requiresUzbekPhone({ country, phone: body?.phone ?? user.phone })
    const hasPhone = body?.phone != null
    let phone = null
    let phoneVerifiedAt = null
    let updatePhoneVerification = false
    if (hasPhone) {
      const rawPhone = String(body.phone || '').trim()
      phone = rawPhone && country === 'UZ' ? normalizeUzPhone(rawPhone) : null
      if (rawPhone && country !== 'UZ') return error(400, 'phone_country_not_supported')
      if (rawPhone && !phone) return error(400, 'phone')
      if (requiresPhone && !phone) return error(400, 'phone')
      const currentPhone = normalizePhone(user.phone || '')
      const phoneChanged = (phone || '') !== (currentPhone || '')
      if (phoneChanged && phone) {
        const duplicate = await env.DB.prepare(
          'SELECT id FROM users WHERE phone = ? AND id != ? LIMIT 1',
        )
          .bind(phone, user.id)
          .first()
        if (duplicate) return error(409, 'phone_exists')
      }
      if (phone && (phoneChanged || !user.phoneVerified)) {
        const phoneCode = String(body.phoneCode || '').trim()
        if (!/^\d{6}$/.test(phoneCode)) return error(400, 'phone_verification_required')
        if (
          await isRateLimited(env, `phone-profile-ip:${clientIp(request)}`, 20, 900)
          || await isRateLimited(env, `phone-profile:${user.id}`, 8, 900)
        ) {
          return tooManyRequests()
        }
        const verification = await consumeSmsCode(env, {
          phone,
          purpose: 'profile',
          code: phoneCode,
          userId: user.id,
        })
        if (!verification.ok) return error(400, verification.error)
        phoneVerifiedAt = nowIso()
        updatePhoneVerification = true
      } else if (phoneChanged) {
        phoneVerifiedAt = null
        updatePhoneVerification = true
      }
    } else if (requiresPhone && !user.phoneVerified) {
      return error(400, 'phone_verification_required')
    }
    const region = body?.region != null ? String(body.region).trim().slice(0, 80) : null
    let nextLogin = null
    if (body?.login != null && String(body.login).trim()) {
      if (user.login === OWNER_LOGIN || user.role === 'owner') return error(400, 'validation')
      const cleanLogin = normalizeLoginUsername(body.login)
      if (!cleanLogin) return error(400, 'invalid_login')
      if (cleanLogin === OWNER_LOGIN) return error(400, 'login_exists')
      if (cleanLogin !== String(user.login || '').toLowerCase()) {
        const taken = await env.DB.prepare('SELECT id FROM users WHERE login = ? AND id != ?')
          .bind(cleanLogin, user.id)
          .first()
        if (taken) return error(409, 'login_exists')
        nextLogin = cleanLogin
      }
    }
    await env.DB.prepare(
      `UPDATE users SET
        first_name = COALESCE(?, first_name),
        last_name = COALESCE(?, last_name),
        login = COALESCE(?, login),
        phone = CASE WHEN ? THEN ? ELSE phone END,
        phone_verified_at = CASE WHEN ? THEN ? ELSE phone_verified_at END,
        region = COALESCE(?, region),
        country = COALESCE(?, country)
       WHERE id = ?`,
    )
      .bind(
        body?.firstName != null ? String(body.firstName).trim() : null,
        body?.lastName != null ? String(body.lastName).trim() : null,
        nextLogin,
        hasPhone ? 1 : 0,
        phone,
        updatePhoneVerification ? 1 : 0,
        phoneVerifiedAt,
        region,
        country,
        user.id,
      )
      .run()
    const fresh = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first()
    return json({ ok: true, user: (await import('./utils.js')).safeUser(fresh) })
  }

  if (path === '/api/auth/password' && method === 'POST') {
    const denied = requireUser(user, true)
    if (denied) return denied
    if (await isRateLimited(env, `password:${user.id}`, 10, 900)) return tooManyRequests()
    const body = await readJson(request)
    const password = String(body?.password || '')
    if (password.length < 8 || password.length > 200) return error(400, 'password_short')
    if (password === DEFAULT_OWNER_PASSWORD) return error(400, 'password_weak')
    const row = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?')
      .bind(user.id)
      .first()
    if (!row) return error(401, 'auth')
    if (String(row.password_hash || '').trim()) return error(400, 'validation')
    await env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?')
      .bind(await hashPassword(password), user.id)
      .run()
    const fresh = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first()
    return json({ ok: true, user: (await import('./utils.js')).safeUser(fresh) })
  }

  if (path === '/api/users/me/password' && method === 'POST') {
    const denied = requireUser(user)
    if (denied) return denied
    if (await isRateLimited(env, `password:${user.id}`, 10, 900)) return tooManyRequests()
    const body = await readJson(request)
    const currentPassword = String(body?.currentPassword || '')
    const newPassword = String(body?.newPassword || '')
    if (newPassword.length < 8 || newPassword.length > 200) return error(400, 'password_short')
    if (newPassword === DEFAULT_OWNER_PASSWORD) return error(400, 'password_weak')

    const row = await env.DB.prepare('SELECT provider, password_hash FROM users WHERE id = ?')
      .bind(user.id)
      .first()
    if (!row || !String(row.password_hash || '').trim()) return error(400, 'google_account')
    if (!(await verifyPassword(currentPassword, row.password_hash))) {
      return error(401, 'invalid_password')
    }

    await env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?')
      .bind(await hashPassword(newPassword), user.id)
      .run()
    const currentToken = parseCookies(request)[SESSION_COOKIE] || ''
    await env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?')
      .bind(user.id, currentToken)
      .run()
    return json({ ok: true })
  }

  // ---- Projects ----
  if (path === '/api/projects' && method === 'GET') {
    const rawProjects = await listProjects(env, user?.id || '')
    const projects = await Promise.all(
      rawProjects.map((project) => filterProjectFilesByAccess(env, project, user)),
    )
    return json({ ok: true, projects })
  }

  if (path === '/api/social' && method === 'GET') {
    return json({
      ok: true,
      social: await getSocialFeed(env, user?.id || '', isOwnerUser(user)),
    })
  }

  const socialAction = path.match(/^\/api\/social\/media\/([^/]+)\/(interactions|like|comments)$/)
  if (socialAction) {
    const mediaId = decodeURIComponent(socialAction[1])
    const action = socialAction[2]
    const media = await env.DB.prepare('SELECT id, content_type, expires_at FROM social_media WHERE id = ?')
      .bind(mediaId)
      .first()
    if (!media || (media.content_type === 'story' && media.expires_at <= nowIso())) {
      return error(404, 'not_found')
    }
    if (action === 'interactions' && method === 'GET') {
      const denied = requireOwner(user)
      if (denied) return denied
      return json({ ok: true, interactions: await getSocialInteractions(env, mediaId, user?.id || '') })
    }
    if (action === 'like' && method === 'POST') {
      const denied = requireUser(user)
      if (denied) return denied
      const existing = await env.DB.prepare(
        'SELECT 1 AS liked FROM social_media_likes WHERE media_id = ? AND user_id = ?',
      )
        .bind(mediaId, user.id)
        .first()
      if (existing) {
        await env.DB.prepare('DELETE FROM social_media_likes WHERE media_id = ? AND user_id = ?')
          .bind(mediaId, user.id)
          .run()
      } else {
        await env.DB.prepare(
          'INSERT OR IGNORE INTO social_media_likes (media_id, user_id, created_at) VALUES (?, ?, ?)',
        )
          .bind(mediaId, user.id, nowIso())
          .run()
      }
      return json({
        ok: true,
        liked: !existing,
        ...(isOwnerUser(user)
          ? { interactions: await getSocialInteractions(env, mediaId, user.id) }
          : {}),
      })
    }
    if (action === 'comments' && method === 'POST') {
      const denied = requireUser(user)
      if (denied) return denied
      const body = await readJson(request)
      const text = String(body?.text || '').trim()
      if (!text || text.length > 500) return error(400, 'validation')
      await env.DB.prepare(
        'INSERT INTO social_comments (id, media_id, user_id, text, created_at) VALUES (?, ?, ?, ?, ?)',
      )
        .bind(uid('social-comment'), mediaId, user.id, text, nowIso())
        .run()
      return json({
        ok: true,
        ...(isOwnerUser(user)
          ? { interactions: await getSocialInteractions(env, mediaId, user.id) }
          : {}),
      })
    }
    return error(404, 'not_found')
  }

  const socialMediaMatch = path.match(/^\/api\/social\/media\/([^/]+)$/)
  if (socialMediaMatch && method === 'GET') {
    const item = await env.DB.prepare('SELECT * FROM social_media WHERE id = ?')
      .bind(decodeURIComponent(socialMediaMatch[1]))
      .first()
    if (!item) return error(404, 'not_found')
    if (item.content_type === 'story' && item.expires_at <= nowIso()) {
      return error(404, 'not_found')
    }
    const imageWidth = getImageVariantWidth(url)
    if (imageWidth === null) return error(400, 'validation')
    if (
      imageWidth
      && !request.headers.has('range')
      && String(item.mime || '').toLowerCase().startsWith('image/')
    ) {
      const variant = await getPublicImageVariant(request, imageWidth, executionContext)
      if (variant) return variant
    }
    const ranged = request.headers.has('range')
    const object = await env.FILES.get(item.r2_key, ranged ? { range: request.headers } : undefined)
    if (!object) return error(404, 'not_found')
    const headers = new Headers()
    object.writeHttpMetadata(headers)
    headers.set('content-type', item.mime)
    headers.set('content-disposition', 'inline')
    headers.set('content-security-policy', "default-src 'none'; sandbox")
    headers.set('x-content-type-options', 'nosniff')
    headers.set('cache-control', 'public, max-age=300')
    headers.set('x-content-type-options', 'nosniff')
    headers.set('accept-ranges', 'bytes')
    let status = 200
    if (ranged && object.range && object.size) {
      const offset = Number(object.range.offset ?? 0)
      const length = Number(object.range.length ?? object.size - offset)
      const start = object.range.suffix != null ? object.size - length : offset
      headers.set('content-range', `bytes ${start}-${start + length - 1}/${object.size}`)
      headers.set('content-length', String(length))
      status = 206
    }
    return new Response(object.body, { headers, status })
  }

  if (socialMediaMatch && method === 'DELETE') {
    const denied = requireOwner(user)
    if (denied) return denied
    const id = decodeURIComponent(socialMediaMatch[1])
    const item = await env.DB.prepare('SELECT * FROM social_media WHERE id = ?').bind(id).first()
    if (!item) return error(404, 'not_found')
    await env.FILES.delete(item.r2_key)
    const statements = [
      env.DB.prepare('DELETE FROM social_media_likes WHERE media_id = ?').bind(id),
      env.DB.prepare('DELETE FROM social_comments WHERE media_id = ?').bind(id),
    ]
    if (item.highlight_id) {
      statements.push(env.DB.prepare(
        `UPDATE social_highlights
         SET cover_media_id = (
           SELECT id FROM social_media
           WHERE highlight_id = ? AND content_type = 'highlight' AND id != ?
           ORDER BY created_at ASC LIMIT 1
         )
         WHERE id = ? AND cover_media_id = ?`,
      )
        .bind(item.highlight_id, id, item.highlight_id, id))
    }
    statements.push(env.DB.prepare('DELETE FROM social_media WHERE id = ?').bind(id))
    if (item.highlight_id) {
      statements.push(env.DB.prepare(
        `DELETE FROM social_highlights WHERE id = ?
         AND NOT EXISTS (SELECT 1 FROM social_media WHERE highlight_id = ?)`,
      )
        .bind(item.highlight_id, item.highlight_id))
    }
    await env.DB.batch(statements)
    return json({
      ok: true,
      social: await getSocialFeed(env, user?.id || '', isOwnerUser(user)),
    })
  }

  const projectLike = path.match(/^\/api\/projects\/([^/]+)\/like$/)
  if (projectLike && method === 'POST') {
    const denied = requireUser(user)
    if (denied) return denied
    const projectId = decodeURIComponent(projectLike[1])
    const project = await env.DB.prepare('SELECT id FROM projects WHERE id = ?')
      .bind(projectId)
      .first()
    if (!project) return error(404, 'not_found')
    const existing = await env.DB.prepare(
      'SELECT 1 AS liked FROM project_likes WHERE project_id = ? AND user_id = ?',
    )
      .bind(projectId, user.id)
      .first()
    let liked = false
    if (existing) {
      await env.DB.prepare('DELETE FROM project_likes WHERE project_id = ? AND user_id = ?')
        .bind(projectId, user.id)
        .run()
    } else {
      const inserted = await env.DB.prepare(
        'INSERT OR IGNORE INTO project_likes (project_id, user_id, created_at) VALUES (?, ?, ?)',
      )
        .bind(projectId, user.id, nowIso())
        .run()
      liked = Number(inserted.meta?.changes || 0) > 0
    }
    const summary = await env.DB.prepare(
      `SELECT s.initial_likes, s.created_at, COUNT(l.user_id) AS real_likes
       FROM project_social s
       LEFT JOIN project_likes l ON l.project_id = s.project_id
       WHERE s.project_id = ?
       GROUP BY s.project_id`,
    )
      .bind(projectId)
      .first()
    return json({
      ok: true,
      liked,
      likesCount: totalProjectLikes(projectId, summary),
    })
  }

  if (path === '/api/projects' && method === 'POST') {
    const denied = requireOwner(user)
    if (denied) return denied

    const contentType = request.headers.get('content-type') || ''
    const isJson = contentType.includes('application/json')
    const form = isJson ? null : await request.formData()
    const body = isJson ? await readJson(request) : null
    if (isJson && !body) return error(400, 'validation')
    const get = (key) => (isJson ? body?.[key] : form.get(key))

    const category = String(get('category') || '')
    if (!['interior', 'exterior'].includes(category)) return error(400, 'validation')

    const name = String(get('name') || '').trim()
    const description = String(get('description') || '').trim()
    const tagline = String(get('tagline') || name).trim()
    const price = Number(get('price'))
    const areaSqm = Number(get('areaSqm'))
    if (!name || !description || !price || price < 1 || !areaSqm || areaSqm < 1) {
      return error(400, 'validation')
    }

    const requestId = isJson ? String(body?.requestId || '').trim() : ''
    if (requestId) {
      const existing = await env.DB.prepare(
        'SELECT * FROM projects WHERE request_id = ? AND owner_id = ?',
      )
        .bind(requestId, user.id)
        .first()
      if (existing) {
        return json({ ok: true, project: await mapProject(env, existing, user.id) })
      }
    }

    const id = uid('custom')
    const imageFile = isJson ? null : form.get('imageFile')
    const pdfFile = isJson ? null : form.get('pdfFile')
    const zipFile = isJson ? null : form.get('zipFile')
    const cadastreFile = isJson ? null : form.get('cadastreFile')
    const galleryFiles = isJson ? [] : form.getAll('galleryFiles')
    const floorDetails = normalizeFloorDetails(
      isJson ? body?.floorDetails : [],
      get('stories'),
    )
    const roomTotals = floorRoomTotals(floorDetails)

    let coverImageKey = ''

    async function storeFile(file, kind, fileIdSuffix = kind, sortOrder = null) {
      if (!file || typeof file === 'string' || !file.size) return null

      const uploadError = validateUploadMetadata({
        kind,
        fileName: file.name,
        mime: file.type,
        size: file.size,
      })
      if (uploadError) return { error: uploadError }
      if (kind === 'cadastre') {
        const cadastreType = validateUploadMetadata({
          kind: file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
            ? 'pdf'
            : 'image',
          fileName: file.name,
          mime: file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : ''),
          size: file.size,
        })
        if (cadastreType) return { error: 'cadastre_type' }
      }
      const signatureMime = kind === 'cadastre' && file.name.toLowerCase().endsWith('.pdf')
        ? 'application/pdf'
        : file.type || ''
      const signatureKind = kind === 'cadastre'
        ? signatureMime === 'application/pdf' ? 'pdf' : 'image'
        : kind
      const signatureError = validateUploadSignature({
        kind: signatureKind,
        mime: signatureMime,
        bytes: new Uint8Array(await file.slice(0, 16).arrayBuffer()),
      })
      if (signatureError) return { error: signatureError }

      const fileId = `${id}-${fileIdSuffix}`
      const r2Key = `projects/${id}/${kind}/${file.name || kind}`
      await env.FILES.put(r2Key, file.stream(), {
        httpMetadata: { contentType: file.type || 'application/octet-stream' },
      })
      await env.DB.prepare(
        `INSERT INTO project_files
          (id, project_id, kind, r2_key, file_name, mime, size, show_before_purchase, sort_order, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          fileId,
          id,
          kind,
          r2Key,
          file.name || kind,
          file.type || 'application/octet-stream',
          file.size,
          kind === 'gallery' || kind === 'image' ? 1 : 0,
          sortOrder,
          nowIso(),
        )
        .run()

      if (kind === 'image') {
        coverImageKey = r2Key
      }
      return { fileId, name: file.name }
    }

    for (const [file, kind] of [
      [imageFile, 'image'],
      [pdfFile, 'pdf'],
      [zipFile, 'zip'],
      [cadastreFile, 'cadastre'],
    ]) {
      const result = await storeFile(file, kind)
      if (result?.error) return error(400, result.error)
    }
    for (let i = 0; i < galleryFiles.length; i += 1) {
      const result = await storeFile(galleryFiles[i], 'gallery', `gallery-${i + 1}`, i)
      if (result?.error) return error(400, result.error)
    }

    try {
      await insertProjectRow(env, {
        id,
        name,
        category,
        accent: ACCENT_BY_CATEGORY[category],
        tone: TONE_BY_CATEGORY[category],
        style: String(get('style') || 'modern').trim(),
        price,
        areaSqm,
        bedrooms: roomTotals.bedrooms,
        bathrooms: roomTotals.bathrooms,
        stories: floorDetails.length,
        widthM: Math.max(0, Number(get('widthM')) || 0),
        depthM: Math.max(0, Number(get('depthM')) || 0),
        garageCars: Math.max(0, Number(get('garageCars')) || 0),
        floorDetails,
        requestId,
        coverImageKey,
        isCustom: 1,
        ownerId: user.id,
        createdAt: nowIso(),
        tagline: { uz: tagline, ru: tagline, en: tagline },
        description: { uz: description, ru: description, en: description },
      })
    } catch (err) {
      if (!requestId) throw err
      const existing = await env.DB.prepare(
        'SELECT * FROM projects WHERE request_id = ? AND owner_id = ?',
      )
        .bind(requestId, user.id)
        .first()
      if (!existing) throw err
      return json({ ok: true, project: await mapProject(env, existing, user.id) })
    }

    const row = await env.DB.prepare('SELECT * FROM projects WHERE id = ?').bind(id).first()
    const project = await mapProject(env, row, user?.id || '')
    return json({ ok: true, project })
  }

  const projectFileOne = path.match(/^\/api\/projects\/([^/]+)\/files\/([^/]+)$/)
  const projectFileVisibility = path.match(
    /^\/api\/projects\/([^/]+)\/files\/([^/]+)\/visibility$/,
  )
  if (projectFileVisibility && method === 'PATCH') {
    const denied = requireOwner(user)
    if (denied) return denied
    const projectId = decodeURIComponent(projectFileVisibility[1])
    const fileId = decodeURIComponent(projectFileVisibility[2])
    const body = await readJson(request)
    if (typeof body?.showBeforePurchase !== 'boolean') return error(400, 'validation')
    const result = await env.DB.prepare(
      'UPDATE project_files SET show_before_purchase = ? WHERE id = ? AND project_id = ?',
    )
      .bind(body.showBeforePurchase ? 1 : 0, fileId, projectId)
      .run()
    if (!result.meta?.changes) return error(404, 'not_found')
    const row = await env.DB.prepare('SELECT * FROM projects WHERE id = ?')
      .bind(projectId)
      .first()
    return json({ ok: true, project: row ? await mapProject(env, row, user?.id || '') : null })
  }
  const projectGalleryOrder = path.match(/^\/api\/projects\/([^/]+)\/gallery-order$/)
  if (projectGalleryOrder && method === 'PATCH') {
    const denied = requireOwner(user)
    if (denied) return denied
    const projectId = decodeURIComponent(projectGalleryOrder[1])
    const body = await readJson(request)
    const fileIds = body?.fileIds
    if (!Array.isArray(fileIds) || fileIds.some((id) => typeof id !== 'string')) {
      return error(400, 'validation')
    }
    const { results } = await env.DB.prepare(
      "SELECT id FROM project_files WHERE project_id = ? AND kind = 'gallery'",
    )
      .bind(projectId)
      .all()
    const existingIds = new Set((results || []).map((item) => item.id))
    if (fileIds.length !== existingIds.size || new Set(fileIds).size !== fileIds.length) {
      return error(400, 'validation')
    }
    if (fileIds.some((fileId) => !existingIds.has(fileId))) return error(400, 'validation')
    if (fileIds.length) {
      await env.DB.batch(
        fileIds.map((fileId, index) =>
          env.DB.prepare(
            "UPDATE project_files SET sort_order = ? WHERE id = ? AND project_id = ? AND kind = 'gallery'",
          ).bind(index, fileId, projectId),
        ),
      )
    }
    const row = await env.DB.prepare('SELECT * FROM projects WHERE id = ?')
      .bind(projectId)
      .first()
    return json({ ok: true, project: row ? await mapProject(env, row, user?.id || '') : null })
  }
  if (projectFileOne && method === 'DELETE') {
    const denied = requireOwner(user)
    if (denied) return denied
    const projectId = decodeURIComponent(projectFileOne[1])
    const fileId = decodeURIComponent(projectFileOne[2])
    const meta = await env.DB.prepare(
      'SELECT * FROM project_files WHERE id = ? AND project_id = ?',
    )
      .bind(fileId, projectId)
      .first()
    if (!meta) return error(404, 'not_found')
    if (meta.kind === 'image') return error(400, 'cover_locked')
    try {
      await env.FILES.delete(meta.r2_key)
    } catch {
      /* ignore missing object */
    }
    await env.DB.prepare('DELETE FROM project_files WHERE id = ?').bind(fileId).run()
    const row = await env.DB.prepare('SELECT * FROM projects WHERE id = ?').bind(projectId).first()
    return json({ ok: true, project: row ? await mapProject(env, row, user?.id || '') : null })
  }

  if (path === '/api/uploads' && method === 'POST') {
    const denied = requireOwner(user)
    if (denied) return denied
    if (await isRateLimited(env, `upload-init:${user.id}`, 30, 900)) return tooManyRequests()
    const body = await readJson(request)
    const kind = String(body?.kind || '')
    const social = body?.social && typeof body.social === 'object' ? body.social : null
    const isSocialUpload = kind === 'story'
    const socialScope = isSocialUpload ? String(social?.scope || '') : ''
    const socialProjectId = isSocialUpload ? String(social?.projectId || '') : ''
    const projectId = isSocialUpload
      ? (socialScope === 'brand' ? '__brand__' : socialProjectId)
      : String(body?.projectId || '')
    const showBeforePurchase =
      typeof body?.showBeforePurchase === 'boolean'
        ? body.showBeforePurchase
        : kind === 'gallery' || kind === 'image'
    const fileName = String(body?.fileName || 'file').replace(/[\\/]/g, '_')
    const mime = String(body?.mime || 'application/octet-stream')
    const size = Number(body?.size || 0)
    const uploadError = validateUploadMetadata({
      kind,
      fileName,
      mime,
      size,
      social: isSocialUpload,
    })
    if (
      !projectId
      || !['image', 'gallery', 'pdf', 'zip', 'file', 'story'].includes(kind)
      || uploadError
    ) {
      return error(400, uploadError || 'validation')
    }
    if (isSocialUpload) {
      if (!['brand', 'project'].includes(socialScope)) return error(400, 'validation')
      if (!['story', 'highlight'].includes(social?.type)) return error(400, 'validation')
      if (
        (socialScope === 'project' && !socialProjectId)
        || (social?.type === 'highlight' && !String(social?.title || '').trim())
      ) return error(400, 'validation')
      const socialProject = socialScope === 'project'
        ? await env.DB.prepare('SELECT id FROM projects WHERE id = ?').bind(socialProjectId).first()
        : true
      if (!socialProject) return error(404, 'not_found')
    } else {
      const project = await env.DB.prepare('SELECT id FROM projects WHERE id = ?')
        .bind(projectId)
        .first()
      if (!project) return error(404, 'not_found')
    }
    const clientUploadId = String(body?.clientUploadId || '')
    if (clientUploadId && !/^up_[a-f0-9-]{36}$/i.test(clientUploadId)) {
      return error(400, 'validation')
    }
    const uploadId = clientUploadId || uid('up')
    if (clientUploadId) {
      const existingUpload = await env.DB.prepare('SELECT * FROM file_uploads WHERE id = ?')
        .bind(uploadId)
        .first()
      if (existingUpload) {
        if (
          existingUpload.project_id !== projectId
          || existingUpload.kind !== kind
          || existingUpload.file_name !== fileName
          || existingUpload.mime !== mime
          || Number(existingUpload.size) !== size
        ) return error(409, 'upload_conflict')
        return json({ ok: true, uploadId, key: existingUpload.r2_key })
      }
    }
    const fileId = `${projectId}-${kind}-${uploadId}`
    const r2Key = isSocialUpload
      ? `social/${socialScope}/${socialProjectId || 'brand'}/${uploadId}-${fileName}`
      : `projects/${projectId}/${kind}/${uploadId}-${fileName}`
    const multipart = await env.FILES.createMultipartUpload(r2Key, {
      httpMetadata: { contentType: mime || 'application/octet-stream' },
    })
    try {
      await env.DB.prepare(
        `INSERT INTO file_uploads
          (id, project_id, kind, r2_key, r2_upload_id, file_name, mime, size, show_before_purchase,
           social_scope, social_project_id, social_type, social_title, social_caption,
           social_show_on_home, social_is_cover, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          uploadId,
          projectId,
          kind,
          r2Key,
          multipart.uploadId,
          fileName,
          mime,
          size,
          showBeforePurchase ? 1 : 0,
          isSocialUpload ? socialScope : null,
          isSocialUpload && socialScope === 'project' ? socialProjectId : null,
          isSocialUpload ? social.type : null,
          isSocialUpload && social.type === 'highlight' ? String(social.title).trim().slice(0, 60) : null,
          isSocialUpload ? String(social.caption || '').trim().slice(0, 500) : null,
          isSocialUpload && socialScope === 'project' && social.showOnHome ? 1 : 0,
          isSocialUpload && social.type === 'highlight' && social.isCover ? 1 : 0,
          nowIso(),
        )
        .run()
    } catch (err) {
      const existingUpload = clientUploadId
        ? await env.DB.prepare('SELECT * FROM file_uploads WHERE id = ?').bind(uploadId).first()
        : null
      if (!existingUpload) throw err
      try {
        await multipart.abort()
      } catch (abortError) {
        console.error('Failed to abort duplicate R2 multipart upload', abortError)
      }
      return json({ ok: true, uploadId, key: existingUpload.r2_key })
    }
    return json({ ok: true, uploadId, fileId, key: r2Key })
  }

  const uploadPartMatch = path.match(/^\/api\/uploads\/([^/]+)\/parts\/(\d+)$/)
  if (uploadPartMatch && method === 'PUT') {
    const denied = requireOwner(user)
    if (denied) return denied
    if (await isRateLimited(env, `upload-part:${user.id}`, 1200, 900)) return tooManyRequests()
    const uploadId = decodeURIComponent(uploadPartMatch[1])
    const partNumber = Number(uploadPartMatch[2])
    if (!partNumber || partNumber < 1) return error(400, 'validation')
    const upload = await env.DB.prepare('SELECT * FROM file_uploads WHERE id = ?')
      .bind(uploadId)
      .first()
    if (!upload) return error(404, 'not_found')
    const expectedPartSize = expectedUploadPartSize(Number(upload.size), partNumber)
    if (!expectedPartSize) return error(400, 'validation')
    const contentLength = request.headers.get('content-length')
    if (
      contentLength != null
      && Number(contentLength) !== expectedPartSize
    ) {
      return error(400, 'upload_part_size')
    }
    const multipart = env.FILES.resumeMultipartUpload(upload.r2_key, upload.r2_upload_id)
    const bytes = await readRequestBodyLimited(request, expectedPartSize)
    if (!bytes) return error(413, 'upload_part_size')
    if (!validateUploadContentSize(Number(upload.size), partNumber, bytes.byteLength)) {
      return error(400, 'upload_part_size')
    }
    const part = await multipart.uploadPart(partNumber, bytes)
    return json({ ok: true, partNumber, etag: part.etag })
  }

  const uploadCompleteMatch = path.match(/^\/api\/uploads\/([^/]+)\/complete$/)
  if (uploadCompleteMatch && method === 'POST') {
    const denied = requireOwner(user)
    if (denied) return denied
    const uploadId = decodeURIComponent(uploadCompleteMatch[1])
    const body = await readJson(request)
    const parts = Array.isArray(body?.parts) ? body.parts : []
    if (!parts.length) return error(400, 'validation')
    const upload = await env.DB.prepare('SELECT * FROM file_uploads WHERE id = ?')
      .bind(uploadId)
      .first()
    if (!upload) {
      const projectRows = await env.DB.prepare(
        `SELECT p.* FROM project_files f JOIN projects p ON p.id = f.project_id
         WHERE f.id LIKE ? LIMIT 1`,
      )
        .bind(`%-${uploadId}`)
        .all()
      const projectRow = projectRows.results?.[0]
      if (!projectRow) return error(404, 'not_found')
      return json({
        ok: true,
        project: await mapProject(env, projectRow, user?.id || ''),
      })
    }
    const expectedParts = expectedUploadPartCount(Number(upload.size))
    const sortedParts = parts
      .map((part) => ({
        partNumber: Number(part?.partNumber),
        etag: String(part?.etag || ''),
      }))
      .sort((a, b) => a.partNumber - b.partNumber)
    if (
      sortedParts.length !== expectedParts
      || sortedParts.some((part, index) =>
        part.partNumber !== index + 1 || !part.etag || part.etag.length > 200)
    ) return error(400, 'validation')
    if (upload.kind !== 'story') {
      const existingFile = await env.DB.prepare(
        'SELECT p.* FROM project_files f JOIN projects p ON p.id = f.project_id WHERE f.id = ?',
      )
        .bind(`${upload.project_id}-${upload.kind}-${uploadId}`)
        .first()
      if (existingFile) {
        return json({
          ok: true,
          project: await mapProject(env, existingFile, user?.id || ''),
        })
      }
    }
    const multipart = env.FILES.resumeMultipartUpload(upload.r2_key, upload.r2_upload_id)
    await multipart.complete(sortedParts)
    const sample = await env.FILES.get(upload.r2_key, { range: { offset: 0, length: 16 } })
    const signatureError = sample
      ? validateUploadSignature({
          kind: upload.kind,
          mime: upload.mime,
          bytes: new Uint8Array(await sample.arrayBuffer()),
          social: upload.kind === 'story',
        })
      : 'file_content_invalid'
    const storedObject = await env.FILES.head(upload.r2_key)
    if (signatureError || !storedObject || Number(storedObject.size) !== Number(upload.size)) {
      await env.FILES.delete(upload.r2_key)
      await env.DB.prepare('DELETE FROM file_uploads WHERE id = ?').bind(uploadId).run()
      return error(400, signatureError || 'file_size_mismatch')
    }
    if (upload.kind === 'story') {
      const createdAt = nowIso()
      let highlightId = null
      if (upload.social_type === 'highlight') {
        const existing = await env.DB.prepare(
          `SELECT id FROM social_highlights
           WHERE scope = ? AND project_id IS ? AND title = ? COLLATE NOCASE`,
        )
          .bind(upload.social_scope, upload.social_project_id || null, upload.social_title)
          .first()
        highlightId = existing?.id || uid('highlight')
        if (!existing) {
          await env.DB.prepare(
            `INSERT INTO social_highlights (id, scope, project_id, title, created_at)
             VALUES (?, ?, ?, ?, ?)`,
          )
            .bind(
              highlightId,
              upload.social_scope,
              upload.social_project_id || null,
              upload.social_title,
              createdAt,
            )
            .run()
        }
      }
      const storyId = uid('social')
      const expiresAt = upload.social_type === 'story'
        ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
        : null
      await env.DB.prepare(
        `INSERT INTO social_media
          (id, scope, project_id, highlight_id, content_type, r2_key, file_name, mime, caption, show_on_home, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          storyId,
          upload.social_scope,
          upload.social_project_id || null,
          highlightId,
          upload.social_type,
          upload.r2_key,
          upload.file_name,
          upload.mime,
          upload.social_caption || '',
          upload.social_show_on_home ? 1 : 0,
          createdAt,
          expiresAt,
        )
        .run()
      if (highlightId && upload.social_is_cover) {
        await env.DB.prepare('UPDATE social_highlights SET cover_media_id = ? WHERE id = ?')
          .bind(storyId, highlightId)
          .run()
      }
      await env.DB.prepare('DELETE FROM file_uploads WHERE id = ?').bind(uploadId).run()
      return json({
        ok: true,
        story: { id: storyId },
        social: await getSocialFeed(env, user?.id || '', isOwnerUser(user)),
      })
    }
    const fileId = `${upload.project_id}-${upload.kind}-${uploadId}`
    await env.DB.prepare(
      `INSERT INTO project_files
        (id, project_id, kind, r2_key, file_name, mime, size, show_before_purchase, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        fileId,
        upload.project_id,
        upload.kind,
        upload.r2_key,
        upload.file_name,
        upload.mime,
        upload.size || 0,
        upload.show_before_purchase ?? (upload.kind === 'gallery' || upload.kind === 'image' ? 1 : 0),
        upload.kind === 'gallery'
          ? (await env.DB.prepare(
              "SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order FROM project_files WHERE project_id = ? AND kind = 'gallery'",
            )
              .bind(upload.project_id)
              .first()).next_order
          : null,
        nowIso(),
      )
      .run()
    if (upload.kind === 'image') {
      const { results: oldCovers } = await env.DB.prepare(
        `SELECT id, r2_key FROM project_files WHERE project_id = ? AND kind = 'image' AND id != ?`,
      )
        .bind(upload.project_id, fileId)
        .all()
      for (const old of oldCovers || []) {
        try {
          await env.FILES.delete(old.r2_key)
        } catch {
          /* ignore missing object */
        }
        await env.DB.prepare('DELETE FROM project_files WHERE id = ?').bind(old.id).run()
      }
      await env.DB.prepare('UPDATE projects SET cover_image_key = ? WHERE id = ?')
        .bind(upload.r2_key, upload.project_id)
        .run()
    }
    await env.DB.prepare('DELETE FROM file_uploads WHERE id = ?').bind(uploadId).run()
    const row = await env.DB.prepare('SELECT * FROM projects WHERE id = ?')
      .bind(upload.project_id)
      .first()
    return json({ ok: true, fileId, project: row ? await mapProject(env, row, user?.id || '') : null })
  }

  const projectBundle = path.match(/^\/api\/projects\/([^/]+)\/bundle$/)
  if (projectBundle && method === 'GET') {
    const denied = requireUser(user)
    if (denied) return denied
    const projectId = decodeURIComponent(projectBundle[1])
    const built = await buildProjectBundle(env, projectId, user)
    if (!built.ok) {
      if (built.error === 'purchase_required') return error(403, built.error)
      if (built.error === 'bundle_too_large') return error(413, built.error)
      if (built.error === 'not_found') return error(404, built.error)
      return error(400, built.error || 'validation')
    }
    return new Response(built.body, {
      headers: {
        'content-type': 'application/zip',
        'content-disposition': `attachment; filename="${safeDownloadName(built.fileName)}"`,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      },
    })
  }

  const projectOne = path.match(/^\/api\/projects\/([^/]+)$/)
  if (projectOne && method === 'GET') {
    const projectId = decodeURIComponent(projectOne[1])
    const row = await env.DB.prepare('SELECT * FROM projects WHERE id = ?').bind(projectId).first()
    if (!row) return error(404, 'not_found')
    const project = await mapProject(env, row, user?.id || '')
    return json({ ok: true, project: await filterProjectFilesByAccess(env, project, user) })
  }
  if (projectOne && method === 'PATCH') {
    const denied = requireOwner(user)
    if (denied) return denied
    const projectId = decodeURIComponent(projectOne[1])
    const row = await env.DB.prepare('SELECT * FROM projects WHERE id = ?').bind(projectId).first()
    if (!row) return error(404, 'not_found')
    const body = await readJson(request)
    if (!body) return error(400, 'validation')

    const category = String(body.category || row.category)
    if (!['interior', 'exterior', 'technical'].includes(category)) return error(400, 'validation')
    const name = String(body.name ?? row.name).trim()
    const price = Number(body.price ?? row.price)
    const areaSqm = Number(body.areaSqm ?? row.area_sqm)
    if (!name || !price || price < 1 || !areaSqm || areaSqm < 1) return error(400, 'validation')
    const num = (key, fallback, min = 0) => {
      if (body[key] === undefined || body[key] === '') return fallback
      return Math.max(min, Number(body[key]) || min)
    }
    const stories = num('stories', row.stories, 1)
    let savedFloors
    try {
      savedFloors = JSON.parse(row.floor_details || '[]')
    } catch {
      savedFloors = []
    }
    const floorDetails = normalizeFloorDetails(body.floorDetails ?? savedFloors, stories)
    const roomTotals = floorRoomTotals(floorDetails)

    await env.DB.prepare(
      `UPDATE projects SET name = ?, category = ?, accent = ?, tone = ?, style = ?, price = ?,
         area_sqm = ?, bedrooms = ?, bathrooms = ?, stories = ?, width_m = ?, depth_m = ?, garage_cars = ?,
         floor_details = ?
       WHERE id = ?`,
    )
      .bind(
        name,
        category,
        ACCENT_BY_CATEGORY[category] || row.accent,
        TONE_BY_CATEGORY[category] || row.tone,
        String(body.style ?? row.style ?? 'modern').trim() || 'modern',
        price,
        areaSqm,
        roomTotals.bedrooms,
        roomTotals.bathrooms,
        stories,
        num('widthM', row.width_m),
        num('depthM', row.depth_m),
        row.garage_cars,
        JSON.stringify(floorDetails),
        projectId,
      )
      .run()

    if (typeof body.description === 'string') {
      const description = body.description.trim()
      if (!description) return error(400, 'validation')
      for (const locale of ['uz', 'ru', 'en']) {
        await env.DB.prepare(
          `INSERT OR REPLACE INTO project_translations (project_id, locale, tagline, description)
           VALUES (?, ?, ?, ?)`,
        )
          .bind(projectId, locale, name, description)
          .run()
      }
    }

    const updated = await env.DB.prepare('SELECT * FROM projects WHERE id = ?').bind(projectId).first()
    return json({ ok: true, project: await mapProject(env, updated) })
  }
  if (projectOne && method === 'DELETE') {
    const denied = requireOwner(user)
    if (denied) return denied
    const projectId = decodeURIComponent(projectOne[1])
    const row = await env.DB.prepare('SELECT * FROM projects WHERE id = ?')
      .bind(projectId)
      .first()
    if (!row) return error(404, 'not_found')

    const { results: pending } = await env.DB.prepare(
      'SELECT r2_key, r2_upload_id FROM file_uploads WHERE project_id = ?',
    )
      .bind(projectId)
      .all()
    for (const item of pending || []) {
      try {
        const multipart = env.FILES.resumeMultipartUpload(item.r2_key, item.r2_upload_id)
        await multipart.abort()
      } catch {
        /* ignore */
      }
    }

    const { results: files } = await env.DB.prepare(
      'SELECT r2_key FROM project_files WHERE project_id = ?',
    )
      .bind(projectId)
      .all()
    for (const f of files || []) {
      try {
        await env.FILES.delete(f.r2_key)
      } catch {
        /* ignore */
      }
    }
    if (row.cover_image_key && !row.cover_image_key.startsWith('/')) {
      try {
        await env.FILES.delete(row.cover_image_key)
      } catch {
        /* ignore */
      }
    }

    await env.DB.prepare('DELETE FROM file_uploads WHERE project_id = ?').bind(projectId).run()
    await env.DB.prepare('DELETE FROM project_files WHERE project_id = ?').bind(projectId).run()
    await env.DB.prepare('DELETE FROM project_translations WHERE project_id = ?').bind(projectId).run()
    await env.DB.prepare('DELETE FROM saved_projects WHERE project_id = ?').bind(projectId).run()
    await env.DB.prepare('DELETE FROM purchases WHERE project_id = ?').bind(projectId).run()
    await env.DB.prepare('DELETE FROM cart_items WHERE item_id = ?').bind(projectId).run()
    await env.DB.prepare('DELETE FROM projects WHERE id = ?').bind(projectId).run()
    return json({ ok: true })
  }

  // ---- Files ----
  if (path === '/api/files/cover' && method === 'GET') {
    const key = url.searchParams.get('key')
    const imageWidth = getImageVariantWidth(url)
    if (
      !key
      || key.startsWith('/')
      || key.includes('..')
      || key.includes('\\')
      || !key.startsWith('projects/')
      || imageWidth === null
    ) {
      return error(400, 'validation')
    }
    if (!(await isRegisteredProjectCover(env, key))) return error(404, 'not_found')
    if (imageWidth) {
      const variant = await getPublicImageVariant(request, imageWidth, executionContext)
      if (variant) return variant
    }
    const obj = await env.FILES.get(key)
    if (!obj) return error(404, 'not_found')
    const headers = new Headers()
    obj.writeHttpMetadata(headers)
    if (!/^image\/(jpeg|png|webp|gif|avif)$/i.test(String(headers.get('content-type') || ''))) {
      return error(404, 'not_found')
    }
    headers.set('cache-control', 'public, max-age=31536000, immutable')
    headers.set('x-content-type-options', 'nosniff')
    return new Response(obj.body, { headers })
  }

  const fileMatch = path.match(/^\/api\/files\/([^/]+)$/)
  if (fileMatch && method === 'GET') {
    const fileId = decodeURIComponent(fileMatch[1])
    const meta = await env.DB.prepare('SELECT * FROM project_files WHERE id = ?')
      .bind(fileId)
      .first()
    if (!meta) return error(404, 'not_found')

    const fileName = safeDownloadName(meta.file_name)
    const mime = String(meta.mime || '').toLowerCase()
    const inlineRequested = url.searchParams.get('inline') === '1'
    const previewable = isAllowedInlineFile(meta.kind, mime, fileName)
    const publicPreview =
      Boolean(meta.show_before_purchase ?? (meta.kind === 'gallery' || meta.kind === 'image'))
      && inlineRequested
      && previewable
    const purchased =
      user?.role === 'owner'
      || Boolean(user && (await userOwnsPurchase(env, user.id, meta.project_id)))
    if (!publicPreview && !purchased) {
      const denied = requireUser(user)
      if (denied) return denied
      return error(403, 'purchase_required')
    }

    const wantsRange = request.headers.has('range')
    const imageWidth = getImageVariantWidth(url)
    if (imageWidth === null) return error(400, 'validation')
    if (
      imageWidth
      && publicPreview
      && !wantsRange
      && mime.startsWith('image/')
    ) {
      const variant = await getPublicImageVariant(request, imageWidth, executionContext)
      if (variant) return variant
    }
    const imageCache = publicPreview && !wantsRange
      ? globalThis.caches?.default
      : null
    const cacheKey = imageCache ? new Request(request.url, { method: 'GET' }) : null
    if (cacheKey) {
      try {
        const cached = await imageCache.match(cacheKey)
        if (cached) return cached
      } catch (cacheError) {
        console.error(
          'public_image_cache_read_failed',
          cacheError instanceof Error ? cacheError.name : 'cache_error',
        )
      }
    }
    const obj = await env.FILES.get(meta.r2_key, wantsRange ? { range: request.headers } : undefined)
    if (!obj) return error(404, 'not_found')
    const headers = new Headers()
    obj.writeHttpMetadata(headers)
    headers.set('x-content-type-options', 'nosniff')
    headers.set('accept-ranges', 'bytes')
    if (obj.size) headers.set('content-length', String(obj.size))
    let status = 200
    if (wantsRange && obj.range && obj.size) {
      const offset = Number(obj.range.offset ?? 0)
      const length = Number(
        obj.range.length ?? (obj.range.suffix != null ? obj.range.suffix : obj.size - offset),
      )
      const start = obj.range.suffix != null ? obj.size - length : offset
      headers.set('content-range', `bytes ${start}-${start + length - 1}/${obj.size}`)
      headers.set('content-length', String(length))
      status = 206
    }
    const responseMime = mime || String(headers.get('content-type') || '')
    const inline = inlineRequested && isAllowedInlineFile(meta.kind, responseMime, fileName)
    if (!inline) {
      headers.set('content-type', 'application/octet-stream')
    }
    if (!inline) {
      headers.set('content-disposition', `attachment; filename="${fileName}"`)
    } else {
      headers.set('content-disposition', 'inline')
    }
    if (
      inline
      && [
        'application/pdf',
        'application/json',
        'text/csv',
        'text/markdown',
        'text/plain',
        'text/x-markdown',
      ].includes(responseMime.toLowerCase())
    ) {
      headers.set('x-same-origin-frame', '1')
    }
    headers.set(
      'cache-control',
      publicPreview ? 'public, max-age=31536000, immutable' : 'private, no-store',
    )
    const response = new Response(obj.body, { headers, status })
    if (cacheKey && executionContext?.waitUntil) {
      executionContext.waitUntil(
        imageCache.put(cacheKey, response.clone()).catch((cacheError) => {
          console.error(
            'public_image_cache_write_failed',
            cacheError instanceof Error ? cacheError.name : 'cache_error',
          )
        }),
      )
    }
    return response
  }

  // ---- Saved ----
  if (path === '/api/saved' && method === 'GET') {
    const denied = requireUser(user)
    if (denied) return denied
    const { results } = await env.DB.prepare(
      'SELECT project_id FROM saved_projects WHERE user_id = ? ORDER BY created_at DESC',
    )
      .bind(user.id)
      .all()
    return json({ ok: true, ids: (results || []).map((r) => r.project_id) })
  }

  const savedMatch = path.match(/^\/api\/saved\/([^/]+)$/)
  if (savedMatch && method === 'POST') {
    const denied = requireUser(user)
    if (denied) return denied
    const projectId = decodeURIComponent(savedMatch[1])
    await env.DB.prepare(
      `INSERT OR IGNORE INTO saved_projects (user_id, project_id, created_at) VALUES (?, ?, ?)`,
    )
      .bind(user.id, projectId, nowIso())
      .run()
    return json({ ok: true })
  }
  if (savedMatch && method === 'DELETE') {
    const denied = requireUser(user)
    if (denied) return denied
    const projectId = decodeURIComponent(savedMatch[1])
    await env.DB.prepare('DELETE FROM saved_projects WHERE user_id = ? AND project_id = ?')
      .bind(user.id, projectId)
      .run()
    return json({ ok: true })
  }

  if (path === '/api/fx/usd-uzs' && method === 'GET') {
    const fx = await getUsdToUzsRate(env)
    return json({
      ok: true,
      rate: fx.rate,
      source: fx.source,
      date: fx.date || null,
      fetchedAt: fx.fetchedAt ? new Date(fx.fetchedAt).toISOString() : null,
      stale: Boolean(fx.stale),
    })
  }

  // ---- Cart ----
  if (path === '/api/cart' && method === 'GET') {
    const denied = requireShopper(user)
    if (denied) return denied
    return json({ ok: true, items: await getCart(env, user.id) })
  }

  if (path === '/api/cart' && method === 'PUT') {
    const denied = requireShopper(user)
    if (denied) return denied
    const body = await readJson(request)
    const items = Array.isArray(body?.items) ? body.items : []
    const saved = await setCart(env, user.id, items)
    return json({ ok: true, items: saved })
  }

  // ---- Checkout: Lemon Squeezy (abroad) ----
  if (path === '/api/checkout/telegram' && method === 'POST') {
    const denied = requireShopper(user)
    if (denied) return denied
    const botToken = String(env.TELEGRAM_BOT_TOKEN || '').trim()
    const ownerChatId = String(env.TELEGRAM_CHAT_ID || '').trim()
    if (!botToken || !ownerChatId) return error(503, 'telegram_payment_not_configured')
    if (await isRateLimited(env, `telegram-request:${user.id}`, 6, 3600)) return tooManyRequests()

    const cart = await sanitizeCartItems(env, await getCart(env, user.id))
    if (!cart.length) return error(400, 'empty')
    const { results: ownedRows } = await env.DB.prepare(
      'SELECT project_id FROM purchases WHERE user_id = ?',
    )
      .bind(user.id)
      .all()
    const owned = new Set((ownedRows || []).map((row) => row.project_id))
    const requested = await openRequestItemIds(env, user.id)
    const items = cart.filter((item) => !owned.has(item.id) && !requested.has(item.id))
    const remainingCart = await setCart(env, user.id, [])
    if (!items.length) {
      const allOwned = cart.every((item) => owned.has(item.id))
      return error(409, allOwned ? 'already_purchased' : 'already_requested', { cartItems: remainingCart })
    }

    let amountUzs = 0
    let fx
    try {
      fx = await salesRate(env)
      amountUzs = Math.round(items.reduce(
        (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1),
        0,
      ) * fx.rate)
    } catch (err) {
      console.warn('telegram_request_fx_failed', err instanceof Error ? err.message : 'request_failed')
    }
    const { orderId, total } = await createPendingOrder(env, user, items, 'telegram_manual')
    await env.DB.prepare(
      `UPDATE orders SET status = 'awaiting_contact', payload = ? WHERE id = ?`,
    )
      .bind(JSON.stringify({
        provider: 'telegram_manual',
        amountUzs,
        rate: fx?.rate || null,
        fxSource: fx?.source || '',
      }), orderId)
      .run()
    await startTelegramPurchaseRequest(env, user, orderId, {
      total,
      amountUzs,
      rate: fx?.rate,
      rateSource: fx?.source,
    })
    return json({ ok: true, orderId, status: 'requested', cartItems: remainingCart })
  }

  const telegramCancelMatch = path.match(/^\/api\/checkout\/telegram\/(ord-[A-Za-z0-9_-]+)\/cancel$/)
  if (telegramCancelMatch && method === 'POST') {
    const denied = requireShopper(user)
    if (denied) return denied
    const result = await cancelTelegramRequest(env, telegramCancelMatch[1], { userId: user.id })
    if (!result.ok) return error(result.error === 'not_found' ? 404 : 409, result.error)
    return json(result)
  }

  if (path === '/api/checkout/telegram/requests' && method === 'GET') {
    const denied = requireUser(user)
    if (denied) return denied
    return json({ ok: true, requests: await listTelegramPurchaseRequests(env, user.id) })
  }

  const telegramPaidMatch = path.match(/^\/api\/checkout\/telegram\/(ord-[A-Za-z0-9_-]+)\/paid$/)
  if (telegramPaidMatch && method === 'POST') {
    const denied = requireShopper(user)
    if (denied) return denied
    if (await isRateLimited(env, `telegram-paid:${user.id}`, 10, 3600)) return tooManyRequests()
    let receipt = null
    if (String(request.headers.get('content-type') || '').includes('multipart/form-data')) {
      const form = await request.formData().catch(() => null)
      const file = form?.get('file')
      if (file && typeof file === 'object' && Number(file.size || 0) > 0) {
        const mime = String(file.type || '')
        if (!/^image\//i.test(mime) && mime !== 'application/pdf') return error(400, 'receipt_type')
        if (file.size > 10 * 1024 * 1024) return error(413, 'receipt_too_large')
        receipt = { body: await file.arrayBuffer(), name: file.name || 'chek', mime, size: file.size }
      }
    }
    await ensureWebhookReceivesButtons(env, request)
    const result = await claimTelegramPayment(env, user, telegramPaidMatch[1], receipt)
    if (!result.ok) return error(result.error === 'not_found' ? 404 : 409, result.error)
    return json(result)
  }

  // ---- Checkout: Lemon Squeezy (abroad) ----
  if (path === '/api/checkout/lemonsqueezy' && method === 'POST') {
    const denied = requireShopper(user)
    if (denied) return denied
    if (!env.LEMON_SQUEEZY_API_KEY) return error(503, 'lemonsqueezy_not_configured')

    const items = await sanitizeCartItems(env, await getCart(env, user.id))
    if (!items.length) return error(400, 'empty')
    await setCart(env, user.id, items)

    const { orderId, total } = await createPendingOrder(env, user, items, 'lemonsqueezy')
    const origin = checkoutOrigin(env, request)

    try {
      const productName =
        items.length === 1
          ? items[0].name
          : `Kamol Project · ${items.length} items`
      const session = await createLemonCheckout(env, {
        orderId,
        userId: user.id,
        email: user.login?.includes('@') ? user.login : '',
        totalUsd: total,
        productName,
        redirectUrl: `${origin}/purchases?paid=1&provider=lemonsqueezy&order_id=${encodeURIComponent(orderId)}`,
      })
      await env.DB.prepare(`UPDATE orders SET payload = ? WHERE id = ?`)
        .bind(
          JSON.stringify({
            provider: 'lemonsqueezy',
            checkoutId: session.checkoutId,
          }),
          orderId,
        )
        .run()
      return json({ ok: true, url: session.url, orderId, provider: 'lemonsqueezy' })
    } catch (err) {
      await env.DB.prepare(`UPDATE orders SET status = 'failed' WHERE id = ?`)
        .bind(orderId)
        .run()
      return error(502, err.code || 'lemonsqueezy_error', { message: err.message })
    }
  }

  // ---- Checkout: Paynet (Uzbekistan) ----
  if (path === '/api/checkout/paynet' && method === 'POST') {
    const denied = requireShopper(user)
    if (denied) return denied
    if (!paynetConfigured(env)) return error(503, 'paynet_not_configured')

    const items = await sanitizeCartItems(env, await getCart(env, user.id))
    if (!items.length) return error(400, 'empty')
    await setCart(env, user.id, items)

    const { orderId, total } = await createPendingOrder(env, user, items, 'paynet')
    const fx = await getUsdToUzsRate(env, { bypassCache: true })
    const rate = fx.rate
    const amountTiyin = usdToPaynetTiyin(total, rate)

    try {
      const checkoutUrl = buildPaynetPayUrl(env, { orderId, amountTiyin })
      await env.DB.prepare(`UPDATE orders SET payload = ? WHERE id = ?`)
        .bind(
          JSON.stringify({
            provider: 'paynet',
            paynetAmountTiyin: amountTiyin,
            totalUsd: total,
            rate,
            fxSource: fx.source,
            fxDate: fx.date || '',
          }),
          orderId,
        )
        .run()
      return json({
        ok: true,
        url: checkoutUrl,
        orderId,
        provider: 'paynet',
        amountTiyin,
      })
    } catch (err) {
      await env.DB.prepare(`UPDATE orders SET status = 'failed' WHERE id = ?`)
        .bind(orderId)
        .run()
      return error(502, err.code || 'paynet_error', { message: err.message })
    }
  }

  if (path === '/api/paynet' && method === 'POST') {
    const result = await handlePaynetMerchant(request, env, { fulfillPaidOrder })
    return json(result.body, result.status)
  }

  // ---- Checkout: Click (Uzbekistan) ----
  if (path === '/api/checkout/click' && method === 'POST') {
    const denied = requireShopper(user)
    if (denied) return denied
    if (!clickConfigured(env)) return error(503, 'click_not_configured')

    const items = await sanitizeCartItems(env, await getCart(env, user.id))
    if (!items.length) return error(400, 'empty')
    await setCart(env, user.id, items)

    const { orderId, total } = await createPendingOrder(env, user, items, 'click')
    const origin = checkoutOrigin(env, request)
    const fx = await getUsdToUzsRate(env, { bypassCache: true })
    const rate = fx.rate
    const amountUzs = usdToClickUzs(total, rate)

    try {
      const checkoutUrl = buildClickPayUrl(env, {
        orderId,
        amountUzs,
        returnUrl: `${origin}/purchases?paid=1&provider=click&order_id=${encodeURIComponent(orderId)}`,
      })
      await env.DB.prepare(`UPDATE orders SET payload = ? WHERE id = ?`)
        .bind(
          JSON.stringify({
            provider: 'click',
            clickAmountUzs: amountUzs,
            totalUsd: total,
            rate,
            fxSource: fx.source,
            fxDate: fx.date || '',
          }),
          orderId,
        )
        .run()
      return json({
        ok: true,
        url: checkoutUrl,
        orderId,
        provider: 'click',
        amountUzs,
        rate,
        fxSource: fx.source,
      })
    } catch (err) {
      await env.DB.prepare(`UPDATE orders SET status = 'failed' WHERE id = ?`)
        .bind(orderId)
        .run()
      return error(502, err.code || 'click_error', { message: err.message })
    }
  }

  if (
    (path === '/api/click' || path === '/api/click/prepare' || path === '/api/click/complete') &&
    (method === 'POST' || method === 'GET')
  ) {
    const result = await handleClickMerchant(request, env, { fulfillPaidOrder })
    return json(result)
  }

  if (path === '/api/lemonsqueezy/webhook' && method === 'POST') {
    const payload = await request.text()
    const signature = request.headers.get('x-signature')
    const valid = await verifyLemonWebhook(
      payload,
      signature,
      env.LEMON_SQUEEZY_WEBHOOK_SECRET,
    )
    if (!valid) return error(400, 'invalid_signature')

    let event
    try {
      event = JSON.parse(payload)
    } catch {
      return error(400, 'invalid_payload')
    }

    const eventName = event?.meta?.event_name
    if (eventName === 'order_created') {
      const status = event?.data?.attributes?.status
      const orderId = event?.meta?.custom_data?.order_id
      if (orderId && status === 'paid') {
        await fulfillPaidOrder(env, orderId)
      }
    }
    return json({ received: true })
  }

  if (path === '/api/checkout/confirm' && method === 'POST') {
    const denied = requireShopper(user)
    if (denied) return denied
    const body = await readJson(request)
    const orderId = body?.orderId
    if (!orderId) return error(400, 'validation')
    const order = await env.DB.prepare('SELECT * FROM orders WHERE id = ?')
      .bind(orderId)
      .first()
    if (!order || order.user_id !== user.id) return error(403, 'forbidden')
    // Idempotent: if webhook already paid, OK; else client waits for webhook
    if (order.status === 'paid') {
      return json({ ok: true, orderId, status: 'paid' })
    }
    return json({ ok: true, orderId, status: order.status || 'pending_payment' })
  }

  // ---- Stripe (optional legacy) ----
  if (path === '/api/checkout/stripe' && method === 'POST') {
    const denied = requireShopper(user)
    if (denied) return denied
    if (!env.STRIPE_SECRET_KEY) return error(503, 'stripe_not_configured')

    const items = await sanitizeCartItems(env, await getCart(env, user.id))
    if (!items.length) return error(400, 'empty')
    await setCart(env, user.id, items)

    const { orderId } = await createPendingOrder(env, user, items, 'stripe')
    const origin = checkoutOrigin(env, request)

    const params = {
      mode: 'payment',
      success_url: `${origin}/purchases?paid=1&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/cart?canceled=1`,
      client_reference_id: orderId,
      'metadata[order_id]': orderId,
      'metadata[user_id]': user.id,
      customer_email: user.login?.includes('@') ? user.login : undefined,
    }

    items.forEach((item, index) => {
      const unitAmount = Math.max(50, Math.round(Number(item.price || 0) * 100))
      params[`line_items[${index}][quantity]`] = String(Math.max(1, Number(item.quantity) || 1))
      params[`line_items[${index}][price_data][currency]`] = 'usd'
      params[`line_items[${index}][price_data][unit_amount]`] = String(unitAmount)
      params[`line_items[${index}][price_data][product_data][name]`] = String(
        item.name || 'Project',
      ).slice(0, 120)
    })

    try {
      const session = await stripeForm(env, '/checkout/sessions', params)
      await env.DB.prepare(`UPDATE orders SET payload = ? WHERE id = ?`)
        .bind(JSON.stringify({ stripeSessionId: session.id }), orderId)
        .run()
      return json({
        ok: true,
        url: session.url,
        orderId,
        sessionId: session.id,
      })
    } catch (err) {
      await env.DB.prepare(`UPDATE orders SET status = 'failed' WHERE id = ?`)
        .bind(orderId)
        .run()
      return error(502, err.code || 'stripe_error', { message: err.message })
    }
  }

  if (path === '/api/stripe/webhook' && method === 'POST') {
    const payload = await request.text()
    const signature = request.headers.get('stripe-signature')
    const valid = await verifyStripeWebhook(
      payload,
      signature,
      env.STRIPE_WEBHOOK_SECRET,
    )
    if (!valid) return error(400, 'invalid_signature')

    let event
    try {
      event = JSON.parse(payload)
    } catch {
      return error(400, 'invalid_payload')
    }

    if (event.type === 'checkout.session.completed') {
      const session = event.data?.object || {}
      const orderId = session.metadata?.order_id || session.client_reference_id
      if (orderId) await fulfillPaidOrder(env, orderId)
    }
    return json({ received: true })
  }

  if (path === '/api/purchases' && method === 'GET') {
    const denied = requireUser(user)
    if (denied) return denied
    const { results } = await env.DB.prepare(
      `SELECT p.id, p.project_id, p.order_id, p.created_at,
              CASE WHEN o.type = 'manual' THEN NULL ELSE oi.price END AS paid_price,
              oi.quantity AS paid_quantity
       FROM purchases p
       LEFT JOIN order_items oi
         ON oi.order_id = p.order_id AND oi.item_id = p.project_id
       LEFT JOIN orders o ON o.id = p.order_id
       WHERE p.user_id = ?
       ORDER BY p.created_at DESC`,
    )
      .bind(user.id)
      .all()

    const purchases = []
    for (const row of results || []) {
      const projectRow = await env.DB.prepare('SELECT * FROM projects WHERE id = ?')
        .bind(row.project_id)
        .first()
      purchases.push({
        id: row.id,
        projectId: row.project_id,
        orderId: row.order_id,
        createdAt: row.created_at,
        price: row.paid_price == null ? null : Number(row.paid_price),
        quantity: Number(row.paid_quantity || 1),
        project: projectRow ? await mapProject(env, projectRow) : null,
      })
    }
    return json({
      ok: true,
      purchases,
      ids: (results || []).map((r) => r.project_id),
    })
  }

  // Legacy free checkout disabled
  if (path === '/api/checkout' && method === 'POST') {
    return error(410, 'use_provider_checkout')
  }

  if (path === '/api/orders/service' && method === 'POST') {
    const denied = requireShopper(user)
    if (denied) return denied
    const payload = await readJson(request)
    const area = Number(payload?.area)
    const service = String(payload?.service || '')
    const plan = String(payload?.plan || '')
    const rate = SERVICE_RATES[service]?.[plan]
    const rawPhone = String(payload?.phone || '').trim()
    const phoneRequired = requiresUzbekPhone(user)
    const orderPhone = rawPhone
      ? phoneRequired ? normalizeUzPhone(rawPhone) : normalizePhone(rawPhone)
      : null
    if (
      !payload?.name?.trim()
      || (phoneRequired && !orderPhone)
      || (rawPhone && !orderPhone)
      || !area
      || area < 1
      || area > 20000
      || !rate
    ) {
      return error(400, phoneRequired && !orderPhone ? 'phone' : 'validation')
    }
    const price = rate * area
    const orderId = uid('svc')
    await env.DB.prepare(
      `INSERT INTO orders (id, user_id, type, status, total, payload, created_at)
       VALUES (?, ?, 'service', 'draft', ?, ?, ?)`,
    )
      .bind(orderId, user.id, price, JSON.stringify({ ...payload, phone: orderPhone || '' }), nowIso())
      .run()

    await pushNotification(env, user.id, {
      title: 'Loyiha buyurtmasi',
      body: 'Buyurtmangiz yuborildi. Egasi siz bilan bog‘lanadi.',
    })
    const owner = await env.DB.prepare(
      `SELECT id FROM users WHERE login = ? OR role = 'owner' LIMIT 1`,
    )
      .bind(OWNER_LOGIN)
      .first()
    if (owner) {
      await pushNotification(env, owner.id, {
        title: 'Yangi xizmat buyurtmasi',
        body: [
          `${String(payload.name).trim()} · ${orderPhone}`,
          String(payload.serviceLabel || service),
          String(payload.planLabel || plan),
          `${Math.round(area)} m² · $${price.toLocaleString('en-US')}`,
          `Buyurtma: #${orderId}`,
        ].join(' · '),
      })
    }
    await notifyProjectOrder(env, {
      orderId,
      name: String(payload.name || '').trim(),
      phone: orderPhone || '',
      service: String(payload.serviceLabel || service),
      plan: String(payload.planLabel || plan),
      area,
      brief: payload.brief || '',
    })
    return json({ ok: true, orderId })
  }

  if (path === '/api/orders' && method === 'GET') {
    const denied = requireUser(user)
    if (denied) return denied
    const { results } = await env.DB.prepare(
      'SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 30',
    )
      .bind(user.id)
      .all()
    return json({ ok: true, orders: results || [] })
  }

  // ---- Notifications ----
  if (path === '/api/notifications' && method === 'GET') {
    const denied = requireUser(user)
    if (denied) return denied
    const { results } = await env.DB.prepare(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40',
    )
      .bind(user.id)
      .all()
    return json({
      ok: true,
      notifications: (results || []).map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        chatUserId: n.chat_user_id || null,
        link: n.link || null,
        read: Boolean(n.read),
        createdAt: n.created_at,
      })),
    })
  }

  if (path === '/api/notifications/read-all' && method === 'POST') {
    const denied = requireUser(user)
    if (denied) return denied
    await env.DB.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?')
      .bind(user.id)
      .run()
    return json({ ok: true })
  }

  // ---- Contact ----
  if (path === '/api/contact' && method === 'POST') {
    const body = await readJson(request)
    const accountName = user
      ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.login || ''
      : ''
    const name = accountName || String(body?.name || '').trim()
    const email = String(user?.email || body?.email || '').trim()
    const rawPhone = String(user?.phone || body?.phone || '').trim()
    const phone = rawPhone ? normalizePhone(rawPhone) : ''
    const message = String(body?.message || '').trim()
    if (rawPhone && !phone) return error(400, 'phone')
    if (!name || !email || !message || message.length > 4000 || !email.includes('@')) {
      return error(400, 'validation')
    }
    if (await isRateLimited(env, `contact:${clientIp(request)}`, 5, 600)) return tooManyRequests()
    const id = uid('msg')
    const createdAt = nowIso()
    await env.DB.prepare(
      `INSERT INTO contact_messages (id, name, email, phone, message, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind(id, name, email, phone, message, createdAt)
      .run()
    if (user) {
      await env.DB.prepare(
        `INSERT INTO chat_messages
          (id, thread_user_id, from_id, from_role, from_name, text, read, created_at)
         VALUES (?, ?, ?, 'user', ?, ?, 0, ?)`,
      )
        .bind(
          uid('c'),
          user.id,
          user.id,
          `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.login,
          message.slice(0, 2000),
          createdAt,
        )
        .run()
      const owner = await env.DB.prepare(
        `SELECT id FROM users WHERE login = ? OR role = 'owner' LIMIT 1`,
      )
        .bind(OWNER_LOGIN)
        .first()
      if (owner) {
        await pushNotification(env, owner.id, {
          title: 'Yangi chat',
          body: `${name}: ${message.slice(0, 180)}`,
        })
      }
    }
    await notifyOwnerContact(env, { name, email, phone, message })
    if (user) {
      await pushNotification(env, user.id, {
        title: 'Aloqa',
        body: 'Xabaringiz yuborildi. Tez orada bog‘lanamiz.',
      })
    }
    return json({ ok: true })
  }

  function mapChatMessage(m) {
    const deleted = Boolean(m.deleted_at)
    const attachment =
      !deleted && m.attachment_key
        ? {
            key: m.attachment_key,
            name: m.attachment_name || 'file',
            mime: m.attachment_mime || 'application/octet-stream',
            size: Number(m.attachment_size || 0),
            url: `/api/chat/files?key=${encodeURIComponent(m.attachment_key)}`,
          }
        : null
    return {
      id: m.id,
      createdAt: m.created_at,
      editedAt: m.edited_at || null,
      deletedAt: m.deleted_at || null,
      deleted,
      fromId: m.from_id,
      fromRole: m.from_role,
      fromName: m.from_name,
      text: deleted ? '' : m.text,
      attachment,
      read: Boolean(m.read),
    }
  }

  async function canAccessChatThread(user, threadUserId) {
    if (!user || !threadUserId) return false
    if (user.role === 'owner') return true
    return user.id === threadUserId
  }

  async function authorizeChatMessage(env, user, messageId) {
    const row = await env.DB.prepare('SELECT * FROM chat_messages WHERE id = ?')
      .bind(messageId)
      .first()
    if (!row) return { error: error(404, 'not_found') }
    if (row.from_id !== user.id) return { error: error(403, 'forbidden') }
    if (user.role === 'owner') {
      if (row.from_role !== 'owner') return { error: error(403, 'forbidden') }
    } else if (row.thread_user_id !== user.id) {
      return { error: error(403, 'forbidden') }
    }
    return { row }
  }

  const CHAT_REACTIONS = ['👍', '❤️', '🔥', '😂', '😮', '😢', '👏']

  async function loadChatReactions(env, messageIds, userId) {
    const grouped = new Map()
    if (!messageIds.length) return grouped
    try {
      const placeholders = messageIds.map(() => '?').join(',')
      const { results } = await env.DB.prepare(
        `SELECT message_id, emoji, user_id, created_at FROM chat_reactions
         WHERE message_id IN (${placeholders})`,
      )
        .bind(...messageIds)
        .all()
      const latest = new Map()
      for (const row of results || []) {
        const key = `${row.message_id}:${row.user_id}`
        const prev = latest.get(key)
        if (!prev || String(prev.created_at) <= String(row.created_at)) latest.set(key, row)
      }
      for (const row of latest.values()) {
        const bucket = grouped.get(row.message_id) || new Map()
        const item = bucket.get(row.emoji) || { emoji: row.emoji, count: 0, mine: false }
        item.count += 1
        if (row.user_id === userId) item.mine = true
        bucket.set(row.emoji, item)
        grouped.set(row.message_id, bucket)
      }
    } catch {
      return new Map()
    }
    const lists = new Map()
    for (const [messageId, bucket] of grouped) lists.set(messageId, [...bucket.values()])
    return lists
  }

  const reactionMatch = path.match(/^\/api\/chat\/messages\/([^/]+)\/reactions$/)
  if (reactionMatch && method === 'POST') {
    const denied = requireUser(user)
    if (denied) return denied
    const messageId = decodeURIComponent(reactionMatch[1])
    const body = await readJson(request)
    const emoji = String(body?.emoji || '')
    if (!CHAT_REACTIONS.includes(emoji)) return error(400, 'validation')
    const row = await env.DB.prepare('SELECT * FROM chat_messages WHERE id = ?')
      .bind(messageId)
      .first()
    if (!row || row.deleted_at) return error(404, 'not_found')
    if (!(await canAccessChatThread(user, row.thread_user_id))) return error(403, 'forbidden')
    const current = await env.DB.prepare(
      'SELECT emoji FROM chat_reactions WHERE message_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1',
    )
      .bind(messageId, user.id)
      .first()
    await env.DB.prepare('DELETE FROM chat_reactions WHERE message_id = ? AND user_id = ?')
      .bind(messageId, user.id)
      .run()
    if (!current || current.emoji !== emoji) {
      await env.DB.prepare(
        'INSERT INTO chat_reactions (message_id, user_id, emoji, created_at) VALUES (?, ?, ?, ?)',
      )
        .bind(messageId, user.id, emoji, nowIso())
        .run()
    }
    const reactions = await loadChatReactions(env, [messageId], user.id)
    return json({ ok: true, reactions: reactions.get(messageId) || [] })
  }

  const chatMessageMatch = path.match(/^\/api\/chat\/messages\/([^/]+)$/)
  if (chatMessageMatch && method === 'PATCH') {
    const denied = requireUser(user)
    if (denied) return denied
    const messageId = decodeURIComponent(chatMessageMatch[1])
    const auth = await authorizeChatMessage(env, user, messageId)
    if (auth.error) return auth.error
    if (auth.row.deleted_at) return error(400, 'deleted')
    const body = await readJson(request)
    const text = String(body?.text || '').trim().slice(0, 2000)
    if (!text) return error(400, 'validation')
    await env.DB.prepare(
      `UPDATE chat_messages SET text = ?, edited_at = ? WHERE id = ?`,
    )
      .bind(text, nowIso(), messageId)
      .run()
    return json({ ok: true })
  }

  if (chatMessageMatch && method === 'DELETE') {
    const denied = requireUser(user)
    if (denied) return denied
    const messageId = decodeURIComponent(chatMessageMatch[1])
    const auth = await authorizeChatMessage(env, user, messageId)
    if (auth.error) return auth.error
    if (auth.row.attachment_key) {
      try { await env.FILES.delete(auth.row.attachment_key) } catch { /* already gone */ }
    }
    try {
      await env.DB.prepare('DELETE FROM chat_reactions WHERE message_id = ?').bind(messageId).run()
    } catch { /* table missing */ }
    await env.DB.prepare('DELETE FROM chat_messages WHERE id = ?').bind(messageId).run()
    return json({ ok: true })
  }

  if (path === '/api/chat/files' && method === 'GET') {
    const denied = requireUser(user)
    if (denied) return denied
    const key = url.searchParams.get('key')
    if (
      !key
      || key.includes('..')
      || key.includes('\\')
      || !key.startsWith('chat/')
    ) {
      return error(400, 'validation')
    }
    const threadUserId = key.split('/')[1]
    if (!(await canAccessChatThread(user, threadUserId))) return error(403, 'forbidden')
    const owned = await env.DB.prepare(
      'SELECT id, attachment_name FROM chat_messages WHERE attachment_key = ? LIMIT 1',
    )
      .bind(key)
      .first()
    if (!owned) return error(404, 'not_found')
    const obj = await env.FILES.get(key)
    if (!obj) return error(404, 'not_found')
    const headers = new Headers()
    obj.writeHttpMetadata(headers)
    headers.set('content-type', 'application/octet-stream')
    headers.set(
      'content-disposition',
      `attachment; filename="${safeDownloadName(owned.attachment_name)}"`,
    )
    if (obj.size) headers.set('content-length', String(obj.size))
    headers.set('x-content-type-options', 'nosniff')
    headers.set('cache-control', 'private, max-age=3600')
    return new Response(obj.body, { headers })
  }

  // ---- Chat ----
  if (path === '/api/chat/unread-count' && method === 'GET') {
    const denied = requireUser(user)
    if (denied) return denied
    if (user.role === 'owner') {
      const row = await env.DB.prepare(
        `SELECT COUNT(*) AS c FROM chat_messages WHERE from_role != 'owner' AND read = 0`,
      ).first()
      return json({ ok: true, count: Number(row?.c || 0) })
    }
    const row = await env.DB.prepare(
      `SELECT COUNT(*) AS c FROM chat_messages
       WHERE thread_user_id = ? AND from_role = 'owner' AND read = 0`,
    )
      .bind(user.id)
      .first()
    return json({ ok: true, count: Number(row?.c || 0) })
  }

  const chatGet = path.match(/^\/api\/chat\/([^/]+)$/)
  if (chatGet && method === 'GET') {
    const denied = requireUser(user)
    if (denied) return denied
    const threadUserId = decodeURIComponent(chatGet[1])
    if (user.role !== 'owner' && user.id !== threadUserId) return error(403, 'forbidden')

    if (user.role === 'owner') {
      await env.DB.prepare(
        `UPDATE chat_messages SET read = 1
         WHERE thread_user_id = ? AND from_role != 'owner' AND read = 0`,
      )
        .bind(threadUserId)
        .run()
    } else {
      await env.DB.prepare(
        `UPDATE chat_messages SET read = 1
         WHERE thread_user_id = ? AND from_role = 'owner' AND read = 0`,
      )
        .bind(threadUserId)
        .run()
    }

    const { results } = await env.DB.prepare(
      `SELECT * FROM chat_messages WHERE thread_user_id = ? AND deleted_at IS NULL
       ORDER BY created_at ASC LIMIT 200`,
    )
      .bind(threadUserId)
      .all()

    const rows = results || []
    const reactions = await loadChatReactions(env, rows.map((row) => row.id), user.id)
    return json({
      ok: true,
      messages: rows.map((row) => ({
        ...mapChatMessage(row),
        reactions: reactions.get(row.id) || [],
      })),
    })
  }

  if (path === '/api/chat' && method === 'POST') {
    const denied = requireUser(user)
    if (denied) return denied

    const contentType = request.headers.get('content-type') || ''
    let text
    let threadUserId
    let uploadFile = null

    if (contentType.includes('multipart/form-data')) {
      const formBody = await readRequestBodyLimited(request, 52 * 1024 * 1024)
      if (!formBody) return error(413, 'file_too_large')
      const formRequest = new Request(request.url, {
        method: request.method,
        headers: request.headers,
        body: formBody,
      })
      const form = await formRequest.formData()
      text = String(form.get('text') || '').trim().slice(0, 2000)
      threadUserId = String(form.get('targetUserId') || '').trim()
      const rawFile = form.get('file')
      if (rawFile && typeof rawFile !== 'string' && rawFile.size > 0) uploadFile = rawFile
    } else {
      const body = await readJson(request)
      if (!body) return error(400, 'validation')
      text = String(body?.text || '').trim().slice(0, 2000)
      threadUserId = String(body?.targetUserId || '').trim()
    }

    const isOwner = user.role === 'owner'
    if (!isOwner) threadUserId = user.id
    if (!threadUserId) return error(400, 'validation')
    if (isOwner && threadUserId === user.id) return error(400, 'validation')
    if (!text && !uploadFile) return error(400, 'validation')

    if (uploadFile) {
      const uploadError = validateUploadMetadata({
        kind: 'file',
        fileName: uploadFile.name,
        mime: uploadFile.type,
        size: uploadFile.size,
      })
      if (uploadError) return error(400, uploadError)
      if (uploadFile.size > 50 * 1024 * 1024) return error(400, 'file_too_large')
      const signatureError = validateUploadSignature({
        kind: 'file',
        mime: uploadFile.type,
        bytes: new Uint8Array(await uploadFile.slice(0, 16).arrayBuffer()),
      })
      if (signatureError) return error(400, signatureError)
    }

    if (await isRateLimited(env, `chat-send:${user.id}`, 40, 900)) {
      return tooManyRequests()
    }

    const owner = await env.DB.prepare(
      `SELECT * FROM users WHERE login = ? OR role = 'owner' LIMIT 1`,
    )
      .bind(OWNER_LOGIN)
      .first()
    if (!owner) return error(500, 'owner')

    const id = uid('c')
    let attachmentKey = ''
    let attachmentName = ''
    let attachmentMime = ''
    let attachmentSize = 0

    if (uploadFile) {
      const safeName = safeDownloadName(uploadFile.name || 'file')
      attachmentKey = `chat/${threadUserId}/${id}-${safeName}`
      attachmentName = uploadFile.name || safeName
      attachmentMime = uploadFile.type || 'application/octet-stream'
      attachmentSize = uploadFile.size || 0
      await env.FILES.put(attachmentKey, uploadFile.stream(), {
        httpMetadata: { contentType: attachmentMime },
      })
    }

    await env.DB.prepare(
      `INSERT INTO chat_messages
        (id, thread_user_id, from_id, from_role, from_name, text, read,
         attachment_key, attachment_name, attachment_mime, attachment_size, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        threadUserId,
        user.id,
        isOwner ? 'owner' : 'user',
        `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.login,
        text,
        attachmentKey || null,
        attachmentName || null,
        attachmentMime || null,
        attachmentSize || null,
        nowIso(),
      )
      .run()

    if (isOwner) {
      await markPaymentDetailsSent(env, threadUserId)
      await pushNotification(env, threadUserId, {
        title: 'Owner xabari',
        body: text || `Fayl yuborildi: ${attachmentName}`,
        link: '/messages',
      })
    } else {
      const senderName =
        `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.login
      await pushNotification(env, owner.id, {
        title: 'Yangi chat',
        body: `${senderName}: ${text || `Fayl yuborildi: ${attachmentName}`}`.slice(0, 240),
        chatUserId: threadUserId,
      })
      const telegramNotice = notifyOwnerSiteChat(env, {
        userId: threadUserId,
        name: senderName,
        text,
        attachmentKey,
        attachmentName,
        attachmentMime,
        attachmentSize,
      }).catch((err) => {
        console.warn('telegram_site_chat_notify_failed', err instanceof Error ? err.message : 'send_failed')
      })
      if (executionContext?.waitUntil) executionContext.waitUntil(telegramNotice)
      else await telegramNotice
    }

    return json({ ok: true })
  }

  // ---- Owner: Telegram sales ----
  if (path === '/api/owner/telegram-requests' && method === 'GET') {
    const denied = requireOwner(user)
    if (denied) return denied
    const status = String(url.searchParams.get('status') || 'open')
    const [data, fx, card] = await Promise.all([
      listOwnerTelegramRequests(env, status),
      salesRate(env).catch(() => null),
      paymentCardInfo(env),
    ])
    return json({ ok: true, ...data, rate: fx, card })
  }

  const ownerSalesMatch = path.match(
    /^\/api\/owner\/telegram-requests\/(ord-[A-Za-z0-9_-]+)\/(approve|reject|cancel|details)$/,
  )
  if (ownerSalesMatch && method === 'POST') {
    const denied = requireOwner(user)
    if (denied) return denied
    const [, orderId, action] = ownerSalesMatch
    let result
    if (action === 'cancel') {
      result = await cancelTelegramRequest(env, orderId, { byOwner: true })
    } else if (action === 'details') {
      const row = await env.DB.prepare('SELECT user_id FROM telegram_purchase_requests WHERE order_id = ?')
        .bind(orderId)
        .first()
      if (!row) return error(404, 'not_found')
      result = await sendPaymentDetails(env, row.user_id)
    } else {
      result = await reviewTelegramPurchase(env, orderId, action)
    }
    if (!result.ok) return error(409, result.error || 'invalid_state', { message: result.message || '' })
    return json({ ok: true })
  }

  // ---- Admin ----
  if (path === '/api/admin/users' && method === 'GET') {
    const denied = requireOwner(user)
    if (denied) return denied
    return json({ ok: true, users: await listAdminUsers(env) })
  }

  const grantMatch = path.match(/^\/api\/admin\/users\/([^/]+)\/projects(?:\/([^/]+))?$/)
  if (grantMatch && method === 'POST' && !grantMatch[2]) {
    const denied = requireOwner(user)
    if (denied) return denied
    const body = await readJson(request)
    const projectId = String(body?.projectId || '')
    if (!projectId) return error(400, 'validation')
    const result = await grantProject(env, {
      userId: decodeURIComponent(grantMatch[1]),
      projectId,
      grantedBy: user.id,
    })
    if (!result.ok) return error(404, result.error)
    return json({ ok: true, already: Boolean(result.already), users: await listAdminUsers(env) })
  }
  if (grantMatch && method === 'DELETE' && grantMatch[2]) {
    const denied = requireOwner(user)
    if (denied) return denied
    await revokeProject(env, {
      userId: decodeURIComponent(grantMatch[1]),
      projectId: decodeURIComponent(grantMatch[2]),
    })
    return json({ ok: true, users: await listAdminUsers(env) })
  }

  if (path === '/api/admin/stats' && method === 'GET') {
    const denied = requireOwner(user)
    if (denied) return denied
    const users = await env.DB.prepare(
      `SELECT COUNT(*) AS c FROM users WHERE login != ?`,
    )
      .bind(OWNER_LOGIN)
      .first()
    const projects = await env.DB.prepare('SELECT COUNT(*) AS c FROM projects').first()
    const custom = await env.DB.prepare(
      'SELECT COUNT(*) AS c FROM projects WHERE is_custom = 1',
    ).first()
    const orders = await env.DB.prepare('SELECT COUNT(*) AS c FROM orders').first()
    const contact = await env.DB.prepare('SELECT COUNT(*) AS c FROM contact_messages').first()
    const sold = await env.DB.prepare('SELECT COUNT(*) AS c FROM purchases').first()
    return json({
      ok: true,
      stats: {
        users: Number(users?.c || 0),
        projects: Number(projects?.c || 0),
        customProjects: Number(custom?.c || 0),
        orders: Number(orders?.c || 0),
        contactMessages: Number(contact?.c || 0),
        soldProjects: Number(sold?.c || 0),
      },
    })
  }

  return error(404, 'not_found')
}

const SECURITY_HEADERS = {
  'Content-Security-Policy': "frame-ancestors 'none'",
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(self), geolocation=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
}

function withSecurityHeaders(response) {
  const secured = new Response(response.body, response)
  const sameOriginFrame = secured.headers.get('x-same-origin-frame') === '1'
  secured.headers.delete('x-same-origin-frame')
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    if (name === 'Content-Security-Policy') {
      const existing = secured.headers.get(name)
      const framePolicy = `frame-ancestors '${sameOriginFrame ? 'self' : 'none'}'`
      secured.headers.set(
        name,
        existing
          ? `${existing}; ${framePolicy}`
          : framePolicy,
      )
    } else if (sameOriginFrame && name === 'X-Frame-Options') {
      secured.headers.set(name, 'SAMEORIGIN')
    } else {
      secured.headers.set(name, value)
    }
  }
  return secured
}

async function route(request, env, executionContext) {
  const url = new URL(request.url)

  if (url.pathname.startsWith('/api/')) {
    try {
      return await handleApi(request, env, executionContext)
    } catch (err) {
      console.error(err)
      return error(500, 'server')
    }
  }

  if (env.ASSETS) {
    return env.ASSETS.fetch(request)
  }
  return new Response('Not found', { status: 404 })
}

export default {
  async fetch(request, env, executionContext) {
    return withSecurityHeaders(await route(request, env, executionContext))
  },
  async scheduled(event, env, executionContext) {
    executionContext.waitUntil(
      (async () => {
        await ensureTelegramSalesSchema(env)
        await remindPendingPayments(env)
      })().catch((err) => console.error('payment_reminder_failed', err instanceof Error ? err.message : err)),
    )
  },
}
