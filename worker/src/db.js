import {
  OWNER_LOGIN,
  SEED_PROJECTS,
  coverUrl,
  hashPassword,
  nowIso,
  safeUser,
  uid,
} from './utils.js'

export async function ensureSchema(env) {
  // Tables come from schema.sql migrations; this only seeds runtime data.
  await ensureOwner(env)
  await ensureSeedProjects(env)
}

async function ensureOwner(env) {
  const existing = await env.DB.prepare('SELECT id FROM users WHERE login = ?')
    .bind(OWNER_LOGIN)
    .first()
  const password = env.OWNER_PASSWORD || 'owner123'
  const passwordHash = await hashPassword(password)
  if (existing) {
    await env.DB.prepare(
      `UPDATE users SET role = 'owner', password_hash = ?, provider = 'local',
       first_name = COALESCE(NULLIF(first_name, ''), 'Kamol'),
       last_name = COALESCE(NULLIF(last_name, ''), 'Owner')
       WHERE login = ?`,
    )
      .bind(passwordHash, OWNER_LOGIN)
      .run()
    return
  }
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

async function ensureSeedProjects(env) {
  const row = await env.DB.prepare('SELECT COUNT(*) AS c FROM projects WHERE is_custom = 0').first()
  if (row && Number(row.c) > 0) return

  for (const project of SEED_PROJECTS) {
    await insertProjectRow(env, {
      ...project,
      isCustom: 0,
      ownerId: null,
      coverImageKey: project.coverImage,
    })
  }
}

export async function insertProjectRow(env, project) {
  await env.DB.prepare(
    `INSERT OR REPLACE INTO projects (
      id, name, category, accent, tone, style, price, area_sqm, bedrooms, bathrooms, stories,
      width_m, depth_m, garage_cars, cover_image_key, is_custom, owner_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      project.coverImageKey || '',
      project.isCustom ? 1 : 0,
      project.ownerId || null,
      project.createdAt || nowIso(),
    )
    .run()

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

export async function pushNotification(env, userId, { title, body }) {
  await env.DB.prepare(
    `INSERT INTO notifications (id, user_id, title, body, read, created_at)
     VALUES (?, ?, ?, ?, 0, ?)`,
  )
    .bind(uid('n'), userId, title || '', body || '', nowIso())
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

export async function mapProject(env, row) {
  const translations = await env.DB.prepare(
    'SELECT locale, tagline, description FROM project_translations WHERE project_id = ?',
  )
    .bind(row.id)
    .all()

  const tagline = { uz: '', ru: '', en: '' }
  const description = { uz: '', ru: '', en: '' }
  for (const t of translations.results || []) {
    tagline[t.locale] = t.tagline || ''
    description[t.locale] = t.description || ''
  }

  const files = await env.DB.prepare(
    'SELECT id, kind, file_name FROM project_files WHERE project_id = ?',
  )
    .bind(row.id)
    .all()

  let imageFileId = ''
  let pdfFileId = ''
  let pdfName = ''
  let zipFileId = ''
  let zipName = ''
  let cadastreFileId = ''
  let cadastreName = ''

  for (const f of files.results || []) {
    if (f.kind === 'image') imageFileId = f.id
    if (f.kind === 'pdf') {
      pdfFileId = f.id
      pdfName = f.file_name || ''
    }
    if (f.kind === 'zip') {
      zipFileId = f.id
      zipName = f.file_name || ''
    }
    if (f.kind === 'cadastre') {
      cadastreFileId = f.id
      cadastreName = f.file_name || ''
    }
  }

  return {
    id: row.id,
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
    style: row.style,
    coverImage: coverUrl(row.cover_image_key),
    imageFileId,
    pdfFileId,
    pdfName,
    zipFileId,
    zipName,
    cadastreFileId,
    cadastreName,
    custom: Boolean(row.is_custom),
    createdAt: row.created_at,
  }
}

export async function listProjects(env) {
  const { results } = await env.DB.prepare(
    'SELECT * FROM projects ORDER BY is_custom DESC, created_at DESC',
  ).all()
  const mapped = []
  for (const row of results || []) {
    mapped.push(await mapProject(env, row))
  }
  return mapped
}

export async function getCart(env, userId) {
  const { results } = await env.DB.prepare(
    'SELECT item_id, name, price, quantity, tone, meta FROM cart_items WHERE user_id = ?',
  )
    .bind(userId)
    .all()
  return (results || []).map((row) => ({
    id: row.item_id,
    name: row.name,
    price: row.price,
    quantity: row.quantity,
    tone: row.tone || 'teal',
    meta: row.meta || '',
  }))
}

export async function setCart(env, userId, items) {
  await env.DB.prepare('DELETE FROM cart_items WHERE user_id = ?').bind(userId).run()
  for (const item of items || []) {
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
}
