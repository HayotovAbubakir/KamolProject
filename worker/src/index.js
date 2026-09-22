import {
  createSession,
  destroySession,
  ensureSchema,
  getCart,
  getSessionUser,
  insertProjectRow,
  listProjects,
  mapProject,
  pushNotification,
  setCart,
} from './db.js'
import {
  ACCENT_BY_CATEGORY,
  FILE_LIMITS,
  OWNER_LOGIN,
  SESSION_DAYS,
  TONE_BY_CATEGORY,
  clearSessionCookie,
  error,
  hashPassword,
  json,
  nowIso,
  sessionCookie,
  uid,
} from './utils.js'

async function readJson(request) {
  try {
    return await request.json()
  } catch {
    return null
  }
}

function requireUser(user) {
  if (!user) return error(401, 'auth')
  return null
}

function requireOwner(user) {
  const auth = requireUser(user)
  if (auth) return auth
  if (user.role !== 'owner') return error(403, 'forbidden')
  return null
}

async function handleApi(request, env) {
  await ensureSchema(env)

  const url = new URL(request.url)
  const secure = url.protocol === 'https:'
  const path = url.pathname.replace(/\/+$/, '') || '/'
  const method = request.method.toUpperCase()
  const user = await getSessionUser(env, request)

  // ---- Auth ----
  if (path === '/api/auth/me' && method === 'GET') {
    return json({ ok: true, user })
  }

  if (path === '/api/auth/register' && method === 'POST') {
    const body = await readJson(request)
    if (!body) return error(400, 'validation')
    const cleanLogin = String(body.login || '').trim().toLowerCase()
    const firstName = String(body.firstName || '').trim()
    const lastName = String(body.lastName || '').trim()
    const phone = String(body.phone || '').trim()
    const password = String(body.password || '')
    if (cleanLogin === OWNER_LOGIN) return error(400, 'exists')
    if (!firstName || !lastName || !phone || !cleanLogin || password.length < 4) {
      return error(400, 'validation')
    }
    const exists = await env.DB.prepare('SELECT id FROM users WHERE login = ?')
      .bind(cleanLogin)
      .first()
    if (exists) return error(409, 'exists')

    const id = uid('u')
    const passwordHash = await hashPassword(password)
    await env.DB.prepare(
      `INSERT INTO users (id, login, first_name, last_name, phone, password_hash, provider, role, picture, google_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'local', 'user', '', NULL, ?)`,
    )
      .bind(id, cleanLogin, firstName, lastName, phone, passwordHash, nowIso())
      .run()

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

  if (path === '/api/auth/login' && method === 'POST') {
    const body = await readJson(request)
    if (!body) return error(400, 'validation')
    const cleanLogin = String(body.login || '').trim().toLowerCase()
    const password = String(body.password || '')
    if (!cleanLogin || !password) return error(400, 'validation')

    const found = await env.DB.prepare('SELECT * FROM users WHERE login = ?')
      .bind(cleanLogin)
      .first()
    if (!found || found.provider === 'google') return error(401, 'invalid')
    const passwordHash = await hashPassword(password)
    if (found.password_hash !== passwordHash) return error(401, 'invalid')

    const session = await createSession(env, found.id)
    return json(
      { ok: true, user: (await import('./utils.js')).safeUser(found) },
      200,
      { 'Set-Cookie': sessionCookie(session.token, SESSION_DAYS * 86400, secure) },
    )
  }

  if (path === '/api/auth/google' && method === 'POST') {
    const body = await readJson(request)
    const accessToken = body?.accessToken
    if (!accessToken) return error(400, 'validation')

    const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (!profileRes.ok) return error(401, 'google')
    const profile = await profileRes.json()
    if (!profile.sub || !profile.email) return error(401, 'google')

    const loginKey = String(profile.email).toLowerCase()
    let googleUser = await env.DB.prepare(
      `SELECT * FROM users WHERE google_id = ? OR (provider = 'google' AND login = ?)`,
    )
      .bind(profile.sub, loginKey)
      .first()

    if (!googleUser) {
      const id = `g-${profile.sub}`
      await env.DB.prepare(
        `INSERT INTO users (id, login, first_name, last_name, phone, password_hash, provider, role, picture, google_id, created_at)
         VALUES (?, ?, ?, ?, '', '', 'google', 'user', ?, ?, ?)`,
      )
        .bind(
          id,
          loginKey,
          profile.given_name || profile.name || '',
          profile.family_name || '',
          profile.picture || '',
          profile.sub,
          nowIso(),
        )
        .run()
      googleUser = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first()
      await pushNotification(env, id, {
        title: 'Google',
        body: `${googleUser.first_name || 'User'}, Google orqali kirdingiz.`,
      })
    } else {
      await env.DB.prepare(
        `UPDATE users SET google_id = ?, first_name = ?, last_name = ?, picture = ?, login = ?, role = 'user'
         WHERE id = ?`,
      )
        .bind(
          profile.sub,
          profile.given_name || googleUser.first_name || '',
          profile.family_name || googleUser.last_name || '',
          profile.picture || googleUser.picture || '',
          loginKey,
          googleUser.id,
        )
        .run()
      googleUser = await env.DB.prepare('SELECT * FROM users WHERE id = ?')
        .bind(googleUser.id)
        .first()
    }

    const session = await createSession(env, googleUser.id)
    return json(
      { ok: true, user: (await import('./utils.js')).safeUser(googleUser) },
      200,
      { 'Set-Cookie': sessionCookie(session.token, SESSION_DAYS * 86400, secure) },
    )
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    await destroySession(env, request)
    return json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie(secure) })
  }

  if (path === '/api/users/me' && method === 'PATCH') {
    const denied = requireUser(user)
    if (denied) return denied
    const body = await readJson(request)
    await env.DB.prepare(
      `UPDATE users SET
        first_name = COALESCE(?, first_name),
        last_name = COALESCE(?, last_name),
        phone = COALESCE(?, phone)
       WHERE id = ?`,
    )
      .bind(
        body?.firstName != null ? String(body.firstName).trim() : null,
        body?.lastName != null ? String(body.lastName).trim() : null,
        body?.phone != null ? String(body.phone).trim() : null,
        user.id,
      )
      .run()
    const fresh = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first()
    return json({ ok: true, user: (await import('./utils.js')).safeUser(fresh) })
  }

  // ---- Projects ----
  if (path === '/api/projects' && method === 'GET') {
    const projects = await listProjects(env)
    return json({ ok: true, projects })
  }

  if (path === '/api/projects' && method === 'POST') {
    const denied = requireOwner(user)
    if (denied) return denied

    const form = await request.formData()
    const category = String(form.get('category') || '')
    if (!['interior', 'exterior'].includes(category)) return error(400, 'validation')

    const name = String(form.get('name') || '').trim()
    const description = String(form.get('description') || '').trim()
    const tagline = String(form.get('tagline') || name).trim()
    const price = Number(form.get('price'))
    const areaSqm = Number(form.get('areaSqm'))
    if (!name || !description || !price || price < 1 || !areaSqm || areaSqm < 1) {
      return error(400, 'validation')
    }

    const id = uid('custom')
    const imageFile = form.get('imageFile')
    const pdfFile = form.get('pdfFile')
    const zipFile = form.get('zipFile')
    const cadastreFile = form.get('cadastreFile')

    let coverImageKey = ''

    async function storeFile(file, kind) {
      if (!file || typeof file === 'string' || !file.size) return null
      const limit = FILE_LIMITS[kind]
      if (file.size > limit) return { error: `${kind}_size` }

      if (kind === 'pdf') {
        if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
          return { error: 'pdf_type' }
        }
      }
      if (kind === 'zip') {
        const zipOk = (file.type || '').includes('zip') || file.name.toLowerCase().endsWith('.zip')
        if (!zipOk) return { error: 'zip_type' }
      }
      if (kind === 'cadastre') {
        const nameLower = file.name.toLowerCase()
        const isPdf = file.type === 'application/pdf' || nameLower.endsWith('.pdf')
        const isImage =
          (file.type || '').startsWith('image/') || /\.(jpe?g|png|webp|gif)$/i.test(nameLower)
        if (!isPdf && !isImage) return { error: 'cadastre_type' }
      }
      if (kind === 'image' && !(file.type || '').startsWith('image/')) {
        return { error: 'image_type' }
      }

      const fileId = `${id}-${kind}`
      const r2Key = `projects/${id}/${kind}/${file.name || kind}`
      const bytes = await file.arrayBuffer()
      await env.FILES.put(r2Key, bytes, {
        httpMetadata: { contentType: file.type || 'application/octet-stream' },
      })
      await env.DB.prepare(
        `INSERT INTO project_files (id, project_id, kind, r2_key, file_name, mime, size, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          fileId,
          id,
          kind,
          r2Key,
          file.name || kind,
          file.type || 'application/octet-stream',
          file.size,
          nowIso(),
        )
        .run()

      if (kind === 'image') {
        coverImageKey = r2Key
        // Also store a cover alias for preview streaming
        await env.FILES.put(`projects/${id}/cover.jpg`, bytes, {
          httpMetadata: { contentType: file.type || 'image/jpeg' },
        })
        coverImageKey = `projects/${id}/cover.jpg`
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

    await insertProjectRow(env, {
      id,
      name,
      category,
      accent: ACCENT_BY_CATEGORY[category],
      tone: TONE_BY_CATEGORY[category],
      style: String(form.get('style') || 'modern').trim(),
      price,
      areaSqm,
      bedrooms: Math.max(0, Number(form.get('bedrooms')) || 0),
      bathrooms: Math.max(0, Number(form.get('bathrooms')) || 0),
      stories: Math.max(1, Number(form.get('stories')) || 1),
      widthM: Math.max(0, Number(form.get('widthM')) || 0),
      depthM: Math.max(0, Number(form.get('depthM')) || 0),
      garageCars: Math.max(0, Number(form.get('garageCars')) || 0),
      coverImageKey,
      isCustom: 1,
      ownerId: user.id,
      createdAt: nowIso(),
      tagline: { uz: tagline, ru: tagline, en: tagline },
      description: { uz: description, ru: description, en: description },
    })

    const row = await env.DB.prepare('SELECT * FROM projects WHERE id = ?').bind(id).first()
    const project = await mapProject(env, row)
    return json({ ok: true, project })
  }

  const projectDelete = path.match(/^\/api\/projects\/([^/]+)$/)
  if (projectDelete && method === 'DELETE') {
    const denied = requireOwner(user)
    if (denied) return denied
    const projectId = decodeURIComponent(projectDelete[1])
    const row = await env.DB.prepare('SELECT * FROM projects WHERE id = ? AND is_custom = 1')
      .bind(projectId)
      .first()
    if (!row) return error(404, 'not_found')

    const { results: files } = await env.DB.prepare(
      'SELECT r2_key FROM project_files WHERE project_id = ?',
    )
      .bind(projectId)
      .all()
    for (const f of files || []) {
      await env.FILES.delete(f.r2_key)
    }
    if (row.cover_image_key && !row.cover_image_key.startsWith('/')) {
      await env.FILES.delete(row.cover_image_key)
    }
    await env.DB.prepare('DELETE FROM projects WHERE id = ?').bind(projectId).run()
    return json({ ok: true })
  }

  // ---- Files ----
  if (path === '/api/files/cover' && method === 'GET') {
    const key = url.searchParams.get('key')
    if (!key || key.startsWith('/')) return error(400, 'validation')
    const obj = await env.FILES.get(key)
    if (!obj) return error(404, 'not_found')
    const headers = new Headers()
    obj.writeHttpMetadata(headers)
    headers.set('cache-control', 'public, max-age=86400')
    return new Response(obj.body, { headers })
  }

  const fileMatch = path.match(/^\/api\/files\/([^/]+)$/)
  if (fileMatch && method === 'GET') {
    const fileId = decodeURIComponent(fileMatch[1])
    const meta = await env.DB.prepare('SELECT * FROM project_files WHERE id = ?')
      .bind(fileId)
      .first()
    if (!meta) return error(404, 'not_found')
    const obj = await env.FILES.get(meta.r2_key)
    if (!obj) return error(404, 'not_found')
    const headers = new Headers()
    obj.writeHttpMetadata(headers)
    headers.set(
      'content-disposition',
      `attachment; filename="${(meta.file_name || 'download').replace(/"/g, '')}"`,
    )
    return new Response(obj.body, { headers })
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

  // ---- Cart ----
  if (path === '/api/cart' && method === 'GET') {
    const denied = requireUser(user)
    if (denied) return denied
    return json({ ok: true, items: await getCart(env, user.id) })
  }

  if (path === '/api/cart' && method === 'PUT') {
    const denied = requireUser(user)
    if (denied) return denied
    const body = await readJson(request)
    const items = Array.isArray(body?.items) ? body.items : []
    await setCart(env, user.id, items)
    return json({ ok: true, items: await getCart(env, user.id) })
  }

  // ---- Orders ----
  if (path === '/api/checkout' && method === 'POST') {
    const denied = requireUser(user)
    if (denied) return denied
    const items = await getCart(env, user.id)
    if (!items.length) return error(400, 'empty')
    const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0)
    const orderId = uid('ord')
    await env.DB.prepare(
      `INSERT INTO orders (id, user_id, type, status, total, payload, created_at)
       VALUES (?, ?, NULL, 'received', ?, NULL, ?)`,
    )
      .bind(orderId, user.id, total, nowIso())
      .run()
    for (const item of items) {
      await env.DB.prepare(
        `INSERT INTO order_items (order_id, item_id, name, price, quantity, tone, meta)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(orderId, item.id, item.name, item.price, item.quantity, item.tone, item.meta)
        .run()
    }
    await setCart(env, user.id, [])
    await pushNotification(env, user.id, {
      title: 'Buyurtma',
      body: `Buyurtma #${orderId.slice(-6)} qabul qilindi. Jami: $${total}`,
    })
    return json({
      ok: true,
      order: { id: orderId, items, total, createdAt: nowIso(), status: 'received' },
    })
  }

  if (path === '/api/orders/service' && method === 'POST') {
    const denied = requireUser(user)
    if (denied) return denied
    const payload = await readJson(request)
    const area = Number(payload?.area)
    if (!payload?.name?.trim() || !payload?.phone?.trim() || !area || area < 1) {
      return error(400, 'validation')
    }
    const price = Number(payload.pricePerMeter) * area
    const cartItem = {
      id: `service-${payload.service}-${payload.plan}-${area}-${Date.now()}`,
      name: `${payload.serviceLabel} · ${payload.planLabel} (${area} m²)`,
      price,
      quantity: 1,
      tone:
        payload.service === 'interior' ? 'blue' : payload.service === 'exterior' ? 'ember' : 'indigo',
      meta: payload.brief || '',
    }
    const cart = await getCart(env, user.id)
    const existing = cart.find((entry) => entry.id === cartItem.id)
    const nextCart = existing
      ? cart.map((entry) =>
          entry.id === cartItem.id
            ? { ...entry, quantity: Math.min(99, entry.quantity + 1) }
            : entry,
        )
      : [...cart, cartItem]
    await setCart(env, user.id, nextCart)

    const orderId = uid('svc')
    await env.DB.prepare(
      `INSERT INTO orders (id, user_id, type, status, total, payload, created_at)
       VALUES (?, ?, 'service', 'draft', ?, ?, ?)`,
    )
      .bind(orderId, user.id, price, JSON.stringify(payload), nowIso())
      .run()

    await pushNotification(env, user.id, {
      title: 'Loyiha buyurtmasi',
      body: `${cartItem.name} savatga qo‘shildi.`,
    })
    return json({ ok: true, items: nextCart })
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
    const name = String(body?.name || '').trim()
    const email = String(body?.email || '').trim()
    const phone = String(body?.phone || '').trim()
    const message = String(body?.message || '').trim()
    if (!name || !email || !message) return error(400, 'validation')
    const id = uid('msg')
    await env.DB.prepare(
      `INSERT INTO contact_messages (id, name, email, phone, message, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind(id, name, email, phone, message, nowIso())
      .run()
    if (user) {
      await pushNotification(env, user.id, {
        title: 'Aloqa',
        body: 'Xabaringiz yuborildi. Tez orada bog‘lanamiz.',
      })
    }
    return json({ ok: true })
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
         WHERE thread_user_id = ? AND from_role != 'owner'`,
      )
        .bind(threadUserId)
        .run()
    } else {
      await env.DB.prepare(
        `UPDATE chat_messages SET read = 1
         WHERE thread_user_id = ? AND from_role = 'owner'`,
      )
        .bind(threadUserId)
        .run()
    }

    const { results } = await env.DB.prepare(
      `SELECT * FROM chat_messages WHERE thread_user_id = ?
       ORDER BY created_at ASC LIMIT 200`,
    )
      .bind(threadUserId)
      .all()

    return json({
      ok: true,
      messages: (results || []).map((m) => ({
        id: m.id,
        createdAt: m.created_at,
        fromId: m.from_id,
        fromRole: m.from_role,
        fromName: m.from_name,
        text: m.text,
        read: Boolean(m.read),
      })),
    })
  }

  if (path === '/api/chat' && method === 'POST') {
    const denied = requireUser(user)
    if (denied) return denied
    const body = await readJson(request)
    const text = String(body?.text || '').trim()
    if (!text) return error(400, 'validation')

    const isOwner = user.role === 'owner'
    const threadUserId = isOwner ? body?.targetUserId : user.id
    if (!threadUserId) return error(400, 'validation')
    if (isOwner && threadUserId === user.id) return error(400, 'validation')

    const owner = await env.DB.prepare(
      `SELECT * FROM users WHERE login = ? OR role = 'owner' LIMIT 1`,
    )
      .bind(OWNER_LOGIN)
      .first()
    if (!owner) return error(500, 'owner')

    const id = uid('c')
    await env.DB.prepare(
      `INSERT INTO chat_messages
        (id, thread_user_id, from_id, from_role, from_name, text, read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
    )
      .bind(
        id,
        threadUserId,
        user.id,
        isOwner ? 'owner' : 'user',
        `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.login,
        text,
        nowIso(),
      )
      .run()

    const recipientId = isOwner ? threadUserId : owner.id
    await pushNotification(env, recipientId, {
      title: isOwner ? 'Owner xabari' : 'Yangi chat',
      body: text.slice(0, 80),
    })

    return json({ ok: true })
  }

  // ---- Admin ----
  if (path === '/api/admin/users' && method === 'GET') {
    const denied = requireOwner(user)
    if (denied) return denied
    const { results } = await env.DB.prepare(
      `SELECT id, login, first_name, last_name, phone, provider
       FROM users WHERE role != 'owner' AND login != ?
       ORDER BY created_at DESC`,
    )
      .bind(OWNER_LOGIN)
      .all()
    return json({
      ok: true,
      users: (results || []).map((u) => ({
        id: u.id,
        login: u.login,
        firstName: u.first_name,
        lastName: u.last_name,
        phone: u.phone,
        provider: u.provider,
      })),
    })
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
    return json({
      ok: true,
      stats: {
        users: Number(users?.c || 0),
        projects: Number(projects?.c || 0),
        customProjects: Number(custom?.c || 0),
        orders: Number(orders?.c || 0),
        contactMessages: Number(contact?.c || 0),
      },
    })
  }

  return error(404, 'not_found')
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)

    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env)
      } catch (err) {
        console.error(err)
        return error(500, 'server', { message: String(err?.message || err) })
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request)
    }
    return new Response('Not found', { status: 404 })
  },
}
