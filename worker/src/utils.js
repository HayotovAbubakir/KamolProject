export const OWNER_LOGIN = 'owner'
export const SESSION_COOKIE = 'kamol_session'
export const SESSION_DAYS = 30

export const ACCENT_BY_CATEGORY = {
  interior: '#2f6fed',
  exterior: '#c45d26',
  technical: '#5b4cdb',
}

export const TONE_BY_CATEGORY = {
  interior: 'blue',
  exterior: 'ember',
  technical: 'indigo',
}

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'x-content-type-options': 'nosniff',
      ...headers,
    },
  })
}

export function error(status, errorCode, extra = {}) {
  return json({ ok: false, error: errorCode, ...extra }, status)
}

export function normalizeEmail(input) {
  const email = String(input || '').trim().toLowerCase()
  if (!email || email.length > 254 || !email.includes('@')) return ''
  const [local, domain] = email.split('@')
  if (!local || !domain || !domain.includes('.')) return ''
  if (/\s/.test(email)) return ''
  return email
}

export function normalizeLoginUsername(input) {
  const login = String(input || '').trim().toLowerCase()
  if (!login || login.includes('@')) return ''
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(login)) return ''
  return login
}

export function randomVerificationCode() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000
  return String(n).padStart(6, '0')
}

export async function hashVerificationCode(code, email) {
  return sha256Hex(`kamol-verify:${email}:${String(code).trim()}`)
}

export const SERVICE_RATES = {
  interior: { basic: 12, optimal: 16, premium: 20 },
  exterior: { basic: 6, optimal: 8, premium: 10 },
  technical: { technical: 1, basic: 1, optimal: 1, premium: 1 },
}

function bytesToHex(bytes) {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function hexToBytes(hex) {
  const clean = String(hex || '')
  const out = new Uint8Array(clean.length / 2)
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16)
  }
  return out
}

function timingSafeEqual(a, b) {
  const left = String(a || '')
  const right = String(b || '')
  if (left.length !== right.length) return false
  let diff = 0
  for (let i = 0; i < left.length; i += 1) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i)
  }
  return diff === 0
}

async function sha256Hex(value) {
  const data = new TextEncoder().encode(value)
  const buffer = await crypto.subtle.digest('SHA-256', data)
  return bytesToHex(new Uint8Array(buffer))
}

async function pbkdf2Hex(password, saltBytes, iterations = 100000) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: saltBytes, iterations },
    key,
    256,
  )
  return bytesToHex(new Uint8Array(bits))
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iterations = 100000
  const hash = await pbkdf2Hex(password, salt, iterations)
  return `pbkdf2$${iterations}$${bytesToHex(salt)}$${hash}`
}

export async function verifyPassword(password, stored) {
  const value = String(stored || '')
  if (value.startsWith('pbkdf2$')) {
    const [, iterRaw, saltHex, hashHex] = value.split('$')
    const iterations = Number(iterRaw) || 100000
    const computed = await pbkdf2Hex(password, hexToBytes(saltHex), iterations)
    return timingSafeEqual(computed, hashHex)
  }
  const legacy = await sha256Hex(`kamol:${password}`)
  return timingSafeEqual(legacy, value)
}

export function isLegacyPasswordHash(stored) {
  const value = String(stored || '')
  return Boolean(value) && !value.startsWith('pbkdf2$')
}

export function checkoutOrigin(env, request) {
  const url = new URL(request.url)
  const self = `${url.protocol}//${url.host}`
  const configured = String(env.APP_ORIGIN || '').replace(/\/$/, '')
  const extras = String(env.APP_ORIGINS || '')
    .split(',')
    .map((item) => item.trim().replace(/\/$/, ''))
    .filter(Boolean)
  const allowed = new Set([self, ...extras])
  if (configured) allowed.add(configured)

  const origin = String(request.headers.get('Origin') || '').replace(/\/$/, '')
  if (origin && allowed.has(origin)) return origin

  // Custom domain (or any non-workers.dev host) is the public site.
  if (!url.hostname.endsWith('.workers.dev')) return self
  return configured || self
}

export function safeDownloadName(name) {
  return String(name || 'download')
    .replace(/[\r\n"]/g, '')
    .replace(/[\\/]/g, '_')
    .slice(0, 180) || 'download'
}

export function uid(prefix) {
  return `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`
}

export function nowIso() {
  return new Date().toISOString()
}

export function parseCookies(request) {
  const header = request.headers.get('Cookie') || ''
  const out = {}
  header.split(';').forEach((part) => {
    const [k, ...rest] = part.trim().split('=')
    if (!k) return
    out[k] = decodeURIComponent(rest.join('=') || '')
  })
  return out
}

export function sessionCookie(token, maxAgeSeconds, secure = true) {
  const securePart = secure ? 'Secure; ' : ''
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; ${securePart}SameSite=Lax; Max-Age=${maxAgeSeconds}`
}

export function clearSessionCookie(secure = true) {
  const securePart = secure ? 'Secure; ' : ''
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; ${securePart}SameSite=Lax; Max-Age=0`
}

export function safeUser(row) {
  if (!row) return null
  const email = row.email || (String(row.login || '').includes('@') ? row.login : '')
  return {
    id: row.id,
    publicId: row.public_id ? String(row.public_id) : null,
    login: row.login,
    email,
    firstName: row.first_name || '',
    lastName: row.last_name || '',
    phone: row.phone || '',
    phoneVerified: Boolean(row.phone_verified_at),
    region: row.region || '',
    country: row.country || '',
    provider: row.provider || 'local',
    hasPassword: Boolean(String(row.password_hash || '').trim()),
    emailVerified:
      row.email_verified == null
        ? (row.provider || 'local') !== 'google'
        : Number(row.email_verified) === 1,
    picture: row.picture || '',
    role: row.login === OWNER_LOGIN || row.role === 'owner' ? 'owner' : 'user',
  }
}

export function coverUrl(key) {
  if (!key) return ''
  if (key.startsWith('/') || key.startsWith('http')) return key
  return `/api/files/cover?key=${encodeURIComponent(key)}`
}
