import {
  DEFAULT_OWNER_PASSWORD,
} from './authorization.js'
import {
  OWNER_LOGIN,
  coverUrl,
  hashPassword,
  nowIso,
  safeUser,
  uid,
  verifyPassword,
} from './utils.js'

let schemaReady = false

export async function ensureSchema(env) {
  if (schemaReady) return
  // Tables come from schema.sql migrations; this only seeds runtime data.
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS file_uploads (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      r2_key TEXT NOT NULL,
      r2_upload_id TEXT NOT NULL,
      file_name TEXT,
      mime TEXT,
      size INTEGER,
      show_before_purchase INTEGER,
      created_at TEXT NOT NULL
    )`,
  ).run()
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS purchases (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      order_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (user_id, project_id)
    )`,
  ).run()
  await env.DB.prepare(
    'CREATE INDEX IF NOT EXISTS idx_purchases_user ON purchases(user_id)',
  ).run()
  await env.DB.prepare(
    'CREATE INDEX IF NOT EXISTS idx_purchases_project ON purchases(project_id)',
  ).run()
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS rate_limits (
      key TEXT PRIMARY KEY,
      window_start INTEGER NOT NULL,
      count INTEGER NOT NULL
    )`,
  ).run()
  await ensureOwner(env)
  await ensurePublicIds(env)
  await ensureProjectCodes(env)
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS manual_payment_requests (
      order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      telegram_chat_id TEXT,
      status TEXT NOT NULL,
      receipt_file_id TEXT,
      receipt_kind TEXT,
      owner_notified_at TEXT,
      created_at TEXT NOT NULL,
      submitted_at TEXT,
      reviewed_at TEXT
    )`,
  ).run()
  await env.DB.prepare(
    'CREATE INDEX IF NOT EXISTS idx_manual_payment_chat ON manual_payment_requests(telegram_chat_id, status)',
  ).run()
  await ensureEmailAuth(env)
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS auth_sms_codes (
      phone TEXT NOT NULL,
      purpose TEXT NOT NULL,
      user_id TEXT,
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (phone, purpose)
    )`,
  ).run()
  await ensureChatMessageMeta(env)
  await ensureUploadVisibility(env)
  await ensureProjectFileMeta(env)
  await ensureProjectFloorDetails(env)
  await ensureProjectRequestId(env)
  await ensureSocialSchema(env)
  await ensureChatReactions(env)
  await ensureNotificationChatUserId(env)
  schemaReady = true
}

async function ensureSocialSchema(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS project_social (
      project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
      initial_likes INTEGER NOT NULL,
      created_at TEXT NOT NULL
    )`,
  ).run()
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS project_likes (
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY (project_id, user_id)
    )`,
  ).run()
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS social_highlights (
      id TEXT PRIMARY KEY,
      scope TEXT NOT NULL CHECK (scope IN ('brand', 'project')),
      project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      cover_media_id TEXT,
      created_at TEXT NOT NULL
    )`,
  ).run()
  try {
    await env.DB.prepare('ALTER TABLE social_highlights ADD COLUMN cover_media_id TEXT').run()
  } catch (err) {
    if (!String(err?.message || err).toLowerCase().includes('duplicate column name')) throw err
  }
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS social_media (
      id TEXT PRIMARY KEY,
      scope TEXT NOT NULL CHECK (scope IN ('brand', 'project')),
      project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
      highlight_id TEXT REFERENCES social_highlights(id) ON DELETE CASCADE,
      content_type TEXT NOT NULL CHECK (content_type IN ('story', 'highlight')),
      r2_key TEXT NOT NULL,
      file_name TEXT NOT NULL,
      mime TEXT NOT NULL,
      caption TEXT,
      show_on_home INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      expires_at TEXT
    )`,
  ).run()
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS social_media_likes (
      media_id TEXT NOT NULL REFERENCES social_media(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY (media_id, user_id)
    )`,
  ).run()
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS social_comments (
      id TEXT PRIMARY KEY,
      media_id TEXT NOT NULL REFERENCES social_media(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
  ).run()
  await env.DB.prepare(
    'CREATE INDEX IF NOT EXISTS idx_social_comments_media ON social_comments(media_id, created_at)',
  ).run()
  for (const spec of ['show_on_home INTEGER NOT NULL DEFAULT 0']) {
    try {
      await env.DB.prepare(`ALTER TABLE social_media ADD COLUMN ${spec}`).run()
    } catch (err) {
      if (!String(err?.message || err).toLowerCase().includes('duplicate column name')) throw err
    }
  }
  await env.DB.prepare(
    'CREATE INDEX IF NOT EXISTS idx_social_media_scope ON social_media(scope, project_id, created_at)',
  ).run()
  await env.DB.prepare(
    'CREATE INDEX IF NOT EXISTS idx_social_highlights_scope ON social_highlights(scope, project_id, created_at)',
  ).run()
  for (const column of [
    'social_scope TEXT',
    'social_project_id TEXT',
    'social_type TEXT',
    'social_title TEXT',
    'social_caption TEXT',
    'social_show_on_home INTEGER NOT NULL DEFAULT 0',
    'social_is_cover INTEGER NOT NULL DEFAULT 0',
  ]) {
    try {
      await env.DB.prepare(`ALTER TABLE file_uploads ADD COLUMN ${column}`).run()
    } catch (err) {
      if (!String(err?.message || err).toLowerCase().includes('duplicate column name')) throw err
    }
  }
  const { results } = await env.DB.prepare(
    `SELECT p.id FROM projects p
     LEFT JOIN project_social s ON s.project_id = p.id
     WHERE s.project_id IS NULL`,
  ).all()
  for (const project of results || []) {
    await seedProjectLikes(env, project.id)
  }
}

const ORGANIC_LIKES_EPOCH = Date.parse('2026-11-13T00:00:00Z')
const DAY_MS = 86_400_000

function hashUnit(value) {
  let hash = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  hash ^= hash >>> 16
  hash = Math.imul(hash, 0x85ebca6b)
  hash ^= hash >>> 13
  hash = Math.imul(hash, 0xc2b2ae35)
  hash ^= hash >>> 16
  return (hash >>> 0) / 4294967296
}

// Each like k "arrives" when the expected curve passes k - 0.5 + u_k, so likes appear
// one by one at irregular moments and the total never exceeds the project's 5000–5999 ceiling.
export function organicLikes(projectId, initialLikes, createdAt, now = Date.now()) {
  const start = Math.max(ORGANIC_LIKES_EPOCH, Date.parse(createdAt || '') || ORGANIC_LIKES_EPOCH)
  const days = (now - start) / DAY_MS
  if (!(days > 0)) return 0
  const ceiling = 5000 + Math.floor(hashUnit(`${projectId}:ceiling`) * 1000)
  const room = Math.max(0, ceiling - Number(initialLikes || 0))
  if (!room) return 0
  const timeConstant = 300 + hashUnit(`${projectId}:pace`) * 200
  const expected = room * (1 - Math.exp(-days / timeConstant))
  const boundary = Math.floor(expected + 0.5)
  if (boundary < 1) return 0
  const arrived = hashUnit(`${projectId}:like:${boundary}`) <= expected - boundary + 0.5
  return Math.min(room, boundary - 1 + (arrived ? 1 : 0))
}

export function totalProjectLikes(projectId, social) {
  if (!social) return 50
  const initial = Number(social.initial_likes || 0)
  return initial
    + Number(social.real_likes || 0)
    + organicLikes(projectId, initial, social.created_at)
}

async function seedProjectLikes(env, projectId) {
  const initialLikes = Math.floor(Math.random() * 1651) + 50
  await env.DB.prepare(
    'INSERT OR IGNORE INTO project_social (project_id, initial_likes, created_at) VALUES (?, ?, ?)',
  )
    .bind(projectId, initialLikes, nowIso())
    .run()
}

async function ensureProjectFloorDetails(env) {
  try {
    await env.DB.prepare('ALTER TABLE projects ADD COLUMN floor_details TEXT').run()
  } catch (err) {
    if (!String(err?.message || err).toLowerCase().includes('duplicate column name')) throw err
  }
}

async function ensureProjectRequestId(env) {
  try {
    await env.DB.prepare('ALTER TABLE projects ADD COLUMN request_id TEXT').run()
  } catch (err) {
    if (!String(err?.message || err).toLowerCase().includes('duplicate column name')) throw err
  }
  await env.DB.prepare(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_projects_request_id ON projects(request_id)',
  ).run()
}

async function ensureUploadVisibility(env) {
  try {
    await env.DB.prepare('ALTER TABLE file_uploads ADD COLUMN show_before_purchase INTEGER').run()
  } catch (err) {
    if (!String(err?.message || err).toLowerCase().includes('duplicate column name')) throw err
  }
}

async function ensureProjectFileMeta(env) {
  for (const column of ['show_before_purchase INTEGER', 'sort_order INTEGER']) {
    try {
      await env.DB.prepare(`ALTER TABLE project_files ADD COLUMN ${column}`).run()
    } catch (err) {
      if (!String(err?.message || err).toLowerCase().includes('duplicate column name')) throw err
    }
  }
  await env.DB.prepare(
    `UPDATE project_files
     SET sort_order = (
       SELECT COUNT(*) - 1 FROM project_files AS previous
       WHERE previous.project_id = project_files.project_id
         AND previous.kind = 'gallery'
         AND (
           previous.created_at < project_files.created_at
           OR (previous.created_at = project_files.created_at AND previous.id <= project_files.id)
         )
     )
     WHERE kind = 'gallery' AND sort_order IS NULL`,
  ).run()
}

async function ensureChatMessageMeta(env) {
  const columns = [
    'edited_at TEXT',
    'deleted_at TEXT',
    'attachment_key TEXT',
    'attachment_name TEXT',
    'attachment_mime TEXT',
    'attachment_size INTEGER',
  ]
  for (const spec of columns) {
    try {
      await env.DB.prepare(`ALTER TABLE chat_messages ADD COLUMN ${spec}`).run()
    } catch {
      /* exists */
    }
  }
}

async function ensureChatReactions(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS chat_reactions (
      message_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      emoji TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (message_id, user_id, emoji)
    )`,
  ).run()
}

async function ensureNotificationChatUserId(env) {
  try {
    await env.DB.prepare('ALTER TABLE notifications ADD COLUMN chat_user_id TEXT').run()
  } catch (err) {
    if (!String(err?.message || err).toLowerCase().includes('duplicate column name')) throw err
  }
  try {
    await env.DB.prepare('ALTER TABLE notifications ADD COLUMN link TEXT').run()
  } catch (err) {
    if (!String(err?.message || err).toLowerCase().includes('duplicate column name')) throw err
  }
}

async function ensureEmailAuth(env) {
  const userColumns = ['email TEXT', 'region TEXT', 'country TEXT', 'phone_verified_at TEXT']
  for (const spec of userColumns) {
    try {
      await env.DB.prepare(`ALTER TABLE users ADD COLUMN ${spec}`).run()
    } catch {
      /* exists */
    }
  }
  try {
    await env.DB.prepare('ALTER TABLE users ADD COLUMN email_verified INTEGER DEFAULT 0').run()
    await env.DB.prepare(
      `UPDATE users SET email_verified = 1 WHERE provider IS NULL OR provider != 'google'`,
    ).run()
  } catch {
    /* exists */
  }
  for (const spec of [
    'verify_code_hash TEXT',
    'verify_code_expires TEXT',
    'verify_code_attempts INTEGER DEFAULT 0',
  ]) {
    try {
      await env.DB.prepare(`ALTER TABLE users ADD COLUMN ${spec}`).run()
    } catch {
      /* exists */
    }
  }
  await env.DB.prepare(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email)',
  ).run()
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS registration_pending (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      login TEXT NOT NULL UNIQUE,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      country TEXT NOT NULL DEFAULT 'UZ',
      password_hash TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
  ).run()
  try {
    await env.DB.prepare(
      "ALTER TABLE registration_pending ADD COLUMN country TEXT NOT NULL DEFAULT 'UZ'",
    ).run()
  } catch {
    /* column already exists */
  }
}

const PUBLIC_ID_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const PUBLIC_ID_DIGITS = '23456789'
const PUBLIC_ID_ALPHABET = PUBLIC_ID_LETTERS + PUBLIC_ID_DIGITS
const PUBLIC_ID_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/

function randomPublicId() {
  const bytes = new Uint8Array(6)
  crypto.getRandomValues(bytes)
  const chars = Array.from(bytes, (b) => PUBLIC_ID_ALPHABET[b % PUBLIC_ID_ALPHABET.length])
  const hasLetter = chars.some((char) => PUBLIC_ID_LETTERS.includes(char))
  const hasDigit = chars.some((char) => PUBLIC_ID_DIGITS.includes(char))
  if (!hasLetter || !hasDigit) return randomPublicId()
  return chars.join('')
}

function isPublicCode(value) {
  return PUBLIC_ID_RE.test(value == null ? '' : String(value))
}

async function ensurePublicIds(env) {
  try {
    await env.DB.prepare('ALTER TABLE users ADD COLUMN public_id INTEGER').run()
  } catch {
    /* column already exists */
  }
  await env.DB.prepare(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_users_public_id ON users(public_id)',
  ).run()
  const { results } = await env.DB.prepare('SELECT id, public_id FROM users').all()
  for (const row of results || []) {
    if (isPublicCode(row.public_id)) continue
    await assignPublicId(env, row.id)
  }
}

async function ensureProjectCodes(env) {
  try {
    await env.DB.prepare('ALTER TABLE projects ADD COLUMN project_code TEXT').run()
  } catch (err) {
    if (!String(err?.message || err).toLowerCase().includes('duplicate column name')) throw err
  }
  await env.DB.prepare(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_projects_project_code ON projects(project_code)',
  ).run()
  const { results } = await env.DB.prepare('SELECT id, project_code FROM projects').all()
  for (const row of results || []) {
    if (isPublicCode(row.project_code)) continue
    await assignProjectCode(env, row.id)
  }
}

async function assignProjectCode(env, projectId) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const next = randomPublicId()
    try {
      const result = await env.DB.prepare(
        `UPDATE projects SET project_code = ?
         WHERE id = ? AND (project_code IS NULL OR length(project_code) != 6)`,
      )
        .bind(next, projectId)
        .run()
      if (Number(result?.meta?.changes || 0) > 0) return next
      const row = await env.DB.prepare('SELECT project_code FROM projects WHERE id = ?')
        .bind(projectId)
        .first()
      if (isPublicCode(row?.project_code)) return String(row.project_code)
    } catch (err) {
      if (!String(err?.message || err).toLowerCase().includes('unique')) throw err
    }
  }
  throw new Error('project_code_generation_failed')
}

export async function assignPublicId(env, userId) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const next = randomPublicId()
    try {
      const result = await env.DB.prepare(
        `UPDATE users SET public_id = ?
         WHERE id = ?
           AND (
             public_id IS NULL
             OR typeof(public_id) = 'integer'
             OR length(CAST(public_id AS TEXT)) != 6
           )`,
      )
        .bind(next, userId)
        .run()
      if (Number(result?.meta?.changes || 0) > 0) return next
      const row = await env.DB.prepare('SELECT public_id FROM users WHERE id = ?')
        .bind(userId)
        .first()
      if (isPublicCode(row?.public_id)) return String(row.public_id)
    } catch {
      /* unique collision, try another code */
    }
  }
  return null
}

export async function listAdminUsers(env) {
  const [{ results: users }, { results: owned }] = await Promise.all([
    env.DB.prepare(
      `SELECT id, public_id, login, first_name, last_name, phone, provider, created_at
       FROM users WHERE role != 'owner' AND login != ?
       ORDER BY created_at DESC`,
    )
      .bind(OWNER_LOGIN)
      .all(),
    env.DB.prepare('SELECT user_id, project_id, created_at FROM purchases').all(),
  ])
  const byUser = new Map()
  for (const row of owned || []) {
    const list = byUser.get(row.user_id) || []
    list.push({ projectId: row.project_id, createdAt: row.created_at })
    byUser.set(row.user_id, list)
  }
  return (users || []).map((u) => ({
    id: u.id,
    publicId: u.public_id ? String(u.public_id) : null,
    login: u.login,
    firstName: u.first_name,
    lastName: u.last_name,
    phone: u.phone,
    provider: u.provider,
    createdAt: u.created_at,
    purchases: byUser.get(u.id) || [],
  }))
}

export async function grantProject(env, { userId, projectId, grantedBy }) {
  const project = await env.DB.prepare('SELECT id, name, price FROM projects WHERE id = ?')
    .bind(projectId)
    .first()
  if (!project) return { ok: false, error: 'project_not_found' }
  const target = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(userId).first()
  if (!target) return { ok: false, error: 'user_not_found' }

  const already = await userOwnsPurchase(env, userId, projectId)
  if (already) return { ok: true, already: true }

  const orderId = uid('ord')
  await env.DB.prepare(
    `INSERT INTO orders (id, user_id, type, status, total, payload, created_at)
     VALUES (?, ?, 'manual', 'paid', ?, ?, ?)`,
  )
    .bind(
      orderId,
      userId,
      Number(project.price || 0),
      JSON.stringify({ provider: 'manual', grantedBy }),
      nowIso(),
    )
    .run()
  await env.DB.prepare(
    `INSERT INTO order_items (order_id, item_id, name, price, quantity, tone, meta)
     VALUES (?, ?, ?, ?, 1, '', 'manual')`,
  )
    .bind(orderId, project.id, project.name, Number(project.price || 0))
    .run()
  await env.DB.prepare(
    `INSERT OR IGNORE INTO purchases (id, user_id, project_id, order_id, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  )
    .bind(uid('pur'), userId, project.id, orderId, nowIso())
    .run()
  await env.DB.prepare('DELETE FROM cart_items WHERE user_id = ? AND item_id = ?')
    .bind(userId, project.id)
    .run()
  await pushNotification(env, userId, {
    title: 'Loyiha berildi',
    body: `"${project.name}" loyihasi sizning xaridlaringizga qo‘shildi. Fayllarni yuklab olishingiz mumkin.`,
  })
  return { ok: true }
}

export async function revokeProject(env, { userId, projectId }) {
  await env.DB.prepare('DELETE FROM purchases WHERE user_id = ? AND project_id = ?')
    .bind(userId, projectId)
    .run()
  return { ok: true }
}

export async function userOwnsPurchase(env, userId, projectId) {
  if (!userId || !projectId) return false
  const row = await env.DB.prepare(
    'SELECT id FROM purchases WHERE user_id = ? AND project_id = ?',
  )
    .bind(userId, projectId)
    .first()
  return Boolean(row)
}

export async function fulfillPaidOrder(env, orderId, { notify = true } = {}) {
  const order = await env.DB.prepare('SELECT * FROM orders WHERE id = ?')
    .bind(orderId)
    .first()
  if (!order) return { ok: false, reason: 'not_found' }
  if (order.status === 'paid') return { ok: true, already: true }

  const { results: items } = await env.DB.prepare(
    'SELECT item_id, name, price, quantity FROM order_items WHERE order_id = ?',
  )
    .bind(orderId)
    .all()

  const purchasedNames = []
  for (const item of items || []) {
    const project = await env.DB.prepare('SELECT id FROM projects WHERE id = ?')
      .bind(item.item_id)
      .first()
    if (!project) continue
    purchasedNames.push(item.name || item.item_id)
    await env.DB.prepare(
      `INSERT OR IGNORE INTO purchases (id, user_id, project_id, order_id, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
      .bind(uid('pur'), order.user_id, item.item_id, orderId, nowIso())
      .run()
  }

  for (const item of items || []) {
    await env.DB.prepare('DELETE FROM cart_items WHERE user_id = ? AND item_id = ?')
      .bind(order.user_id, item.item_id)
      .run()
  }
  const paid = await env.DB.prepare(
    `UPDATE orders SET status = 'paid' WHERE id = ? AND status != 'paid'`,
  )
    .bind(orderId)
    .run()
  if (Number(paid.meta?.changes || 0) === 0) return { ok: true, already: true }
  if (!notify) return { ok: true }
  await pushNotification(env, order.user_id, {
    title: 'To‘lov muvaffaqiyatli',
    body: `Sotib oldingiz: ${purchasedNames.join(', ')}. Xaridlaringiz bo‘limidan loyihani ochib, fayllarni yuklab oling.`,
  })
  return { ok: true }
}

async function ensureOwner(env) {
  const existing = await env.DB.prepare(
    'SELECT id, role, password_hash FROM users WHERE login = ?',
  )
    .bind(OWNER_LOGIN)
    .first()
  if (existing) {
    if (existing.role !== 'owner') {
      await env.DB.prepare(`UPDATE users SET role = 'owner' WHERE login = ?`)
        .bind(OWNER_LOGIN)
        .run()
    }
    if (env.OWNER_PASSWORD && await verifyPassword(DEFAULT_OWNER_PASSWORD, existing.password_hash)) {
      if (env.OWNER_PASSWORD === DEFAULT_OWNER_PASSWORD) {
        throw new Error('OWNER_PASSWORD must not use the public default password')
      }
      if (String(env.OWNER_PASSWORD).length < 20) {
        throw new Error('OWNER_PASSWORD must be at least 20 characters')
      }
      const passwordHash = await hashPassword(env.OWNER_PASSWORD)
      await env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?')
        .bind(passwordHash, existing.id)
        .run()
      await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(existing.id).run()
    }
    return
  }
  if (env.OWNER_PASSWORD === DEFAULT_OWNER_PASSWORD) {
    throw new Error('OWNER_PASSWORD must not use the public default password')
  }
  if (env.OWNER_PASSWORD && String(env.OWNER_PASSWORD).length < 20) {
    throw new Error('OWNER_PASSWORD must be at least 20 characters')
  }
  if (!env.OWNER_PASSWORD) {
    console.warn('OWNER_PASSWORD is not set; owner account created with a random password')
  }
  const password = env.OWNER_PASSWORD || crypto.randomUUID() + crypto.randomUUID()
  const passwordHash = await hashPassword(password)
  await env.DB.prepare(
    `INSERT INTO users (id, login, first_name, last_name, phone, password_hash, provider, role, picture, google_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'local', 'owner', '', NULL, ?)`,
  )
    .bind(
      'owner-1',
      OWNER_LOGIN,
      'Kamol',
      'Owner',
      '+998 91 201 71 74',
      passwordHash,
      nowIso(),
    )
    .run()
}

export async function insertProjectRow(env, project) {
  await env.DB.prepare(
    `INSERT INTO projects (
      id, name, category, accent, tone, style, price, area_sqm, bedrooms, bathrooms, stories,
      width_m, depth_m, garage_cars, floor_details, request_id, cover_image_key, is_custom, owner_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      project.id,
      project.name,
      project.category,
      project.accent || '',
      project.tone || '',
      project.style || 'modern',
      project.price,
      project.areaSqm,
      project.bedrooms ?? 0,
      project.bathrooms ?? 0,
      project.stories ?? 1,
      project.widthM ?? 0,
      project.depthM ?? 0,
      project.garageCars ?? 0,
      JSON.stringify(project.floorDetails || []),
      project.requestId || null,
      project.coverImageKey || '',
      project.isCustom === 0 || project.isCustom === false ? 0 : 1,
      project.ownerId || null,
      project.createdAt || nowIso(),
    )
    .run()
  await assignProjectCode(env, project.id)
  await seedProjectLikes(env, project.id)

  const tagline = project.tagline || {}
  const description = project.description || {}
  for (const locale of ['uz', 'ru', 'en']) {
    await env.DB.prepare(
      `INSERT OR REPLACE INTO project_translations (project_id, locale, tagline, description)
       VALUES (?, ?, ?, ?)`,
    )
      .bind(
        project.id,
        locale,
        tagline[locale] || project.name,
        description[locale] || '',
      )
      .run()
  }
}

export async function getSessionUser(env, request) {
  const { parseCookies, SESSION_COOKIE } = await import('./utils.js')
  const cookies = parseCookies(request)
  const token = cookies[SESSION_COOKIE]
  if (!token) return null

  const session = await env.DB.prepare(
    `SELECT s.token, s.expires_at, u.*
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = ?`,
  )
    .bind(token)
    .first()

  if (!session) return null
  if (new Date(session.expires_at).getTime() < Date.now()) {
    await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run()
    return null
  }
  return safeUser(session)
}

export async function isRateLimited(env, key, limit, windowSeconds) {
  const now = Math.floor(Date.now() / 1000)
  const windowStart = now - (now % windowSeconds)
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN window_start = excluded.window_start THEN count + 1 ELSE 1 END,
       window_start = excluded.window_start
     RETURNING count`,
  )
    .bind(key, windowStart)
    .first()
  return Number(row?.count || 0) > limit
}

export async function createSession(env, userId) {
  const token = crypto.randomUUID() + crypto.randomUUID()
  const createdAt = nowIso()
  const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
  await env.DB.prepare(
    'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
  )
    .bind(token, userId, createdAt, expires)
    .run()
  return { token, expires }
}

export async function destroySession(env, request) {
  const { parseCookies, SESSION_COOKIE } = await import('./utils.js')
  const cookies = parseCookies(request)
  const token = cookies[SESSION_COOKIE]
  if (token) {
    await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run()
  }
}

export async function pushNotification(env, userId, { title, body, chatUserId, link }) {
  await env.DB.prepare(
    `INSERT INTO notifications (id, user_id, title, body, chat_user_id, link, read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
  )
    .bind(uid('n'), userId, title || '', body || '', chatUserId || null, link || null, nowIso())
    .run()

  // Cap at 40
  await env.DB.prepare(
    `DELETE FROM notifications WHERE user_id = ? AND id NOT IN (
      SELECT id FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40
    )`,
  )
    .bind(userId, userId)
    .run()
}

function assembleProject(row, translationRows, fileRows) {
  const tagline = { uz: '', ru: '', en: '' }
  const description = { uz: '', ru: '', en: '' }
  for (const t of translationRows || []) {
    tagline[t.locale] = t.tagline || ''
    description[t.locale] = t.description || ''
  }

  let imageFileId = ''
  let imageName = ''
  let imageMime = ''
  let pdfFileId = ''
  let pdfName = ''
  let zipFileId = ''
  let zipName = ''
  let cadastreFileId = ''
  let cadastreName = ''
  const gallery = []
  const attachments = []
  const DOWNLOAD_KINDS = new Set(['pdf', 'zip', 'cadastre', 'file'])

  for (const f of fileRows || []) {
    if (f.kind === 'image') {
      imageFileId = f.id
      imageName = f.file_name || ''
      imageMime = f.mime || ''
    }
    if (f.kind === 'pdf' && !pdfFileId) {
      pdfFileId = f.id
      pdfName = f.file_name || ''
    }
    if (f.kind === 'zip' && !zipFileId) {
      zipFileId = f.id
      zipName = f.file_name || ''
    }
    if (f.kind === 'cadastre' && !cadastreFileId) {
      cadastreFileId = f.id
      cadastreName = f.file_name || ''
    }
    const showBeforePurchase =
      f.show_before_purchase == null
        ? f.kind === 'gallery' || f.kind === 'image'
        : Boolean(f.show_before_purchase)
    if (f.kind === 'gallery') {
      gallery.push({
        id: f.id,
        name: f.file_name || '',
        mime: f.mime || '',
        url: `/api/files/${encodeURIComponent(f.id)}?inline=1`,
        showBeforePurchase,
        sortOrder: Number(f.sort_order || 0),
      })
    }
    if (DOWNLOAD_KINDS.has(f.kind)) {
      attachments.push({
        id: f.id,
        kind: f.kind,
        name: f.file_name || f.kind,
        mime: f.mime || '',
        size: Number(f.size || 0),
        showBeforePurchase,
        sortOrder: Number(f.sort_order || 0),
      })
    }
  }

  return {
    id: row.id,
    projectCode: row.project_code || row.id,
    name: row.name,
    tagline,
    description,
    accent: row.accent,
    tone: row.tone,
    category: row.category,
    price: row.price,
    areaSqm: row.area_sqm,
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    stories: row.stories,
    widthM: row.width_m,
    depthM: row.depth_m,
    garageCars: row.garage_cars,
    floorDetails: (() => {
      try {
        const value = JSON.parse(row.floor_details || '[]')
        return Array.isArray(value) ? value : []
      } catch {
        return []
      }
    })(),
    style: row.style,
    coverImage: coverUrl(row.cover_image_key),
    imageFileId,
    imageName,
    imageMime,
    pdfFileId,
    pdfName,
    zipFileId,
    zipName,
    cadastreFileId,
    cadastreName,
    gallery,
    attachments,
    custom: Boolean(row.is_custom),
    createdAt: row.created_at,
  }
}

export async function mapProject(env, row, userId = '') {
  const [translations, files, social, liked] = await Promise.all([
    env.DB.prepare(
      'SELECT locale, tagline, description FROM project_translations WHERE project_id = ?',
    )
      .bind(row.id)
      .all(),
    env.DB.prepare(
      `SELECT id, kind, file_name, mime, size, show_before_purchase, sort_order
       FROM project_files WHERE project_id = ?
       ORDER BY CASE WHEN sort_order IS NULL THEN 1 ELSE 0 END, sort_order ASC, created_at ASC`,
    )
      .bind(row.id)
      .all(),
    env.DB.prepare(
      `SELECT s.initial_likes, s.created_at, COUNT(l.user_id) AS real_likes
       FROM project_social s
       LEFT JOIN project_likes l ON l.project_id = s.project_id
       WHERE s.project_id = ?
       GROUP BY s.project_id`,
    )
      .bind(row.id)
      .first(),
    userId
      ? env.DB.prepare('SELECT 1 AS liked FROM project_likes WHERE project_id = ? AND user_id = ?')
          .bind(row.id, userId)
          .first()
      : Promise.resolve(null),
  ])
  return {
    ...assembleProject(row, translations.results || [], files.results || []),
    likesCount: totalProjectLikes(row.id, social),
    likedByUser: Boolean(liked),
  }
}

async function queryByIds(env, sql, ids, parameters = []) {
  if (!ids.length) return []
  const chunks = []
  for (let i = 0; i < ids.length; i += 40) chunks.push(ids.slice(i, i + 40))
  const rows = []
  for (const chunk of chunks) {
    const placeholders = chunk.map(() => '?').join(',')
    const result = await env.DB.prepare(sql.replace('__IN__', placeholders))
      .bind(...parameters, ...chunk)
      .all()
    rows.push(...(result.results || []))
  }
  return rows
}

export async function listProjects(env, userId = '') {
  const { results } = await env.DB.prepare(
    'SELECT * FROM projects ORDER BY is_custom DESC, created_at DESC',
  ).all()
  const rows = results || []
  if (!rows.length) return []
  const ids = rows.map((row) => row.id)
  const [translationRows, fileRows, socialRows, likedRows] = await Promise.all([
    queryByIds(
      env,
      'SELECT project_id, locale, tagline, description FROM project_translations WHERE project_id IN (__IN__)',
      ids,
    ),
    queryByIds(
      env,
      `SELECT id, project_id, kind, file_name, mime, size, show_before_purchase, sort_order
       FROM project_files WHERE project_id IN (__IN__)
       ORDER BY CASE WHEN sort_order IS NULL THEN 1 ELSE 0 END, sort_order ASC, created_at ASC`,
      ids,
    ),
    queryByIds(
      env,
      `SELECT s.project_id, s.initial_likes, s.created_at, COUNT(l.user_id) AS real_likes
       FROM project_social s
       LEFT JOIN project_likes l ON l.project_id = s.project_id
       WHERE s.project_id IN (__IN__)
       GROUP BY s.project_id`,
      ids,
    ),
    userId
      ? queryByIds(
          env,
          'SELECT project_id FROM project_likes WHERE user_id = ? AND project_id IN (__IN__)',
          ids,
          [userId],
        )
      : Promise.resolve([]),
  ])
  const translationsById = new Map()
  for (const item of translationRows) {
    const list = translationsById.get(item.project_id) || []
    list.push(item)
    translationsById.set(item.project_id, list)
  }
  const filesById = new Map()
  for (const item of fileRows) {
    const list = filesById.get(item.project_id) || []
    list.push(item)
    filesById.set(item.project_id, list)
  }
  const socialById = new Map(socialRows.map((item) => [item.project_id, totalProjectLikes(item.project_id, item)]))
  const likedIds = new Set(likedRows.map((item) => item.project_id))
  return rows.map((row) =>
    ({
      ...assembleProject(row, translationsById.get(row.id) || [], filesById.get(row.id) || []),
      likesCount: socialById.get(row.id) || 50,
      likedByUser: likedIds.has(row.id),
    }),
  )
}

export async function getWorkspace(env, user, catalog = []) {
  if (!user) {
    return {
      savedIds: [],
      cartItems: [],
      notifications: [],
      purchases: [],
      purchaseIds: [],
      unreadChatCount: 0,
      adminUsers: [],
      ownerStats: null,
    }
  }

  const byId = Object.fromEntries(catalog.map((project) => [project.id, project]))
  const isOwner = user.role === 'owner' || user.login === OWNER_LOGIN

  const unreadQuery = isOwner
    ? env.DB.prepare(
        `SELECT COUNT(*) AS c FROM chat_messages WHERE from_role != 'owner' AND read = 0`,
      ).first()
    : env.DB.prepare(
        `SELECT COUNT(*) AS c FROM chat_messages
         WHERE thread_user_id = ? AND from_role = 'owner' AND read = 0`,
      )
        .bind(user.id)
        .first()

  const adminQuery = isOwner
    ? Promise.all([
        listAdminUsers(env),
        env.DB.prepare(`SELECT COUNT(*) AS c FROM users WHERE login != ?`)
          .bind(OWNER_LOGIN)
          .first(),
        env.DB.prepare('SELECT COUNT(*) AS c FROM projects').first(),
        env.DB.prepare('SELECT COUNT(*) AS c FROM projects WHERE is_custom = 1').first(),
        env.DB.prepare('SELECT COUNT(*) AS c FROM orders').first(),
        env.DB.prepare('SELECT COUNT(*) AS c FROM contact_messages').first(),
        env.DB.prepare('SELECT COUNT(*) AS c FROM purchases').first(),
      ])
    : Promise.resolve(null)

  const [saved, cartItems, notes, purch, unread, admin] = await Promise.all([
    env.DB.prepare(
      'SELECT project_id FROM saved_projects WHERE user_id = ? ORDER BY created_at DESC',
    )
      .bind(user.id)
      .all(),
    getCart(env, user.id),
    env.DB.prepare(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40',
    )
      .bind(user.id)
      .all(),
    env.DB.prepare(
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
      .all(),
    unreadQuery,
    adminQuery,
  ])

  const purchaseRows = purch.results || []
  return {
    savedIds: (saved.results || []).map((row) => row.project_id),
    cartItems,
    notifications: (notes.results || []).map((item) => ({
      id: item.id,
      title: item.title,
      body: item.body,
      read: Boolean(item.read),
      createdAt: item.created_at,
    })),
    purchases: purchaseRows.map((row) => ({
      id: row.id,
      projectId: row.project_id,
      orderId: row.order_id,
      createdAt: row.created_at,
      price: row.paid_price == null ? null : Number(row.paid_price),
      quantity: Number(row.paid_quantity || 1),
      project: byId[row.project_id] || null,
    })),
    purchaseIds: purchaseRows.map((row) => row.project_id),
    unreadChatCount: Number(unread?.c || 0),
    adminUsers: admin ? admin[0] : [],
    ownerStats: admin
      ? {
          users: Number(admin[1]?.c || 0),
          projects: Number(admin[2]?.c || 0),
          customProjects: Number(admin[3]?.c || 0),
          orders: Number(admin[4]?.c || 0),
          contactMessages: Number(admin[5]?.c || 0),
          soldProjects: Number(admin[6]?.c || 0),
        }
      : null,
  }
}

export async function getCart(env, userId) {
  const { results } = await env.DB.prepare(
    `SELECT c.item_id, c.name, c.price, c.quantity, c.tone, c.meta,
            p.id AS project_id, p.name AS project_name, p.price AS project_price,
            p.tone AS project_tone, p.cover_image_key
     FROM cart_items c
     LEFT JOIN projects p ON p.id = c.item_id
     WHERE c.user_id = ?`,
  )
    .bind(userId)
    .all()
  const items = []
  const orphans = []
  for (const row of results || []) {
    if (!row.project_id) {
      orphans.push(row.item_id)
      continue
    }
    items.push({
      id: row.item_id,
      name: row.project_name,
      price: Number(row.project_price),
      quantity: 1,
      tone: row.project_tone || 'teal',
      meta: '',
      coverImage: coverUrl(row.cover_image_key),
    })
  }
  for (const itemId of orphans) {
    await env.DB.prepare('DELETE FROM cart_items WHERE user_id = ? AND item_id = ?')
      .bind(userId, itemId)
      .run()
  }
  return items
}

export async function sanitizeCartItems(env, items) {
  const next = []
  const seen = new Set()
  for (const raw of Array.isArray(items) ? items.slice(0, 40) : []) {
    const id = String(raw?.id || '')
    if (!id || seen.has(id)) continue

    const row = await env.DB.prepare(
      'SELECT id, name, price, tone, cover_image_key FROM projects WHERE id = ?',
    )
      .bind(id)
      .first()
    if (!row) continue
    seen.add(id)
    next.push({
      id: row.id,
      name: row.name,
      price: Number(row.price),
      quantity: 1,
      tone: row.tone || 'teal',
      meta: '',
      coverImage: coverUrl(row.cover_image_key),
    })
  }
  return next
}

export async function setCart(env, userId, items) {
  const safeItems = await sanitizeCartItems(env, items)
  await env.DB.prepare('DELETE FROM cart_items WHERE user_id = ?').bind(userId).run()
  for (const item of safeItems) {
    await env.DB.prepare(
      `INSERT INTO cart_items (user_id, item_id, name, price, quantity, tone, meta)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        userId,
        item.id,
        item.name,
        item.price,
        item.quantity,
        item.tone || 'teal',
        item.meta || '',
      )
      .run()
  }
  return safeItems
}
