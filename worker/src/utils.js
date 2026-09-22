export const FILE_LIMITS = {
  image: 4 * 1024 * 1024,
  pdf: 12 * 1024 * 1024,
  zip: 25 * 1024 * 1024,
  cadastre: 12 * 1024 * 1024,
}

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

export const SEED_PROJECTS = [
  {
    id: 'nexus-commerce',
    name: 'Nur Residence',
    tagline: {
      uz: 'Tabiat bilan uyg‘un zamonaviy uy',
      ru: 'Современный дом в гармонии с природой',
      en: 'A modern home in harmony with nature',
    },
    description: {
      uz: 'Tabiiy yorug‘lik, ochiq reja va sokin materiallar asosida qurilgan zamonaviy oilaviy qarorgoh.',
      ru: 'Современная семейная резиденция с естественным светом, открытой планировкой и спокойными материалами.',
      en: 'A modern family residence shaped by natural light, an open plan, and quiet materials.',
    },
    accent: '#1a9b8e',
    tone: 'teal',
    category: 'exterior',
    price: 2400,
    areaSqm: 280,
    bedrooms: 4,
    bathrooms: 3,
    stories: 2,
    widthM: 14,
    depthM: 18,
    garageCars: 2,
    style: 'modern',
    coverImage: '/kamol-modern-villa-day.png',
  },
  {
    id: 'pulse-analytics',
    name: 'Atlas House',
    tagline: {
      uz: 'Aniq geometriya, erkin hayot',
      ru: 'Чистая геометрия, свободная жизнь',
      en: 'Clear geometry, effortless living',
    },
    description: {
      uz: 'Keng konsollar, yashil hovli va ichki-tashqi makon o‘rtasidagi uzluksiz aloqa.',
      ru: 'Широкие консоли, зелёный двор и непрерывная связь между интерьером и внешним пространством.',
      en: 'Generous cantilevers, a green courtyard, and a seamless connection between inside and out.',
    },
    accent: '#2f6fed',
    tone: 'blue',
    category: 'interior',
    price: 1800,
    areaSqm: 195,
    bedrooms: 3,
    bathrooms: 2,
    stories: 1,
    widthM: 16,
    depthM: 12,
    garageCars: 1,
    style: 'modern',
    coverImage: '/kamol-villa-stage-3-shell-day.png',
  },
  {
    id: 'atelier-studio',
    name: 'Sahro Villa',
    tagline: {
      uz: 'Iqlim uchun o‘ylangan arxitektura',
      ru: 'Архитектура, созданная для климата',
      en: 'Architecture designed for its climate',
    },
    description: {
      uz: 'Issiq iqlimga mos soyalar, tabiiy tosh va energiya tejamkor muhandislik yechimlari.',
      ru: 'Глубокая тень, натуральный камень и энергоэффективные инженерные решения для жаркого климата.',
      en: 'Deep shade, natural stone, and energy-efficient engineering designed for a warm climate.',
    },
    accent: '#c45d26',
    tone: 'ember',
    category: 'exterior',
    price: 3200,
    areaSqm: 420,
    bedrooms: 5,
    bathrooms: 4,
    stories: 2,
    widthM: 22,
    depthM: 20,
    garageCars: 3,
    style: 'contemporary',
    coverImage: '/kamol-modern-villa.png',
  },
  {
    id: 'orbit-platform',
    name: 'Oqtepa Courtyard',
    tagline: {
      uz: 'An’ana va modernizm uchrashuvi',
      ru: 'Встреча традиции и модернизма',
      en: 'Where tradition meets modernism',
    },
    description: {
      uz: 'Mahalliy hovli madaniyatini zamonaviy shakl, ritm va xususiylik bilan qayta talqin qilgan loyiha.',
      ru: 'Современное прочтение местной культуры двора через форму, ритм и приватность.',
      en: 'A contemporary reading of local courtyard culture through form, rhythm, and privacy.',
    },
    accent: '#c45d26',
    tone: 'ember',
    category: 'exterior',
    price: 900,
    areaSqm: 160,
    bedrooms: 3,
    bathrooms: 2,
    stories: 1,
    widthM: 12,
    depthM: 14,
    garageCars: 0,
    style: 'courtyard',
    coverImage: '/kamol-villa-stage-2-first-floor-day.png',
  },
]

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      ...headers,
    },
  })
}

export function error(status, errorCode, extra = {}) {
  return json({ ok: false, error: errorCode, ...extra }, status)
}

export async function hashPassword(password) {
  const data = new TextEncoder().encode(`kamol:${password}`)
  const buffer = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('')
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
  return {
    id: row.id,
    login: row.login,
    firstName: row.first_name || '',
    lastName: row.last_name || '',
    phone: row.phone || '',
    provider: row.provider || 'local',
    picture: row.picture || '',
    googleId: row.google_id || '',
    role: row.login === OWNER_LOGIN || row.role === 'owner' ? 'owner' : 'user',
  }
}

export function coverUrl(key) {
  if (!key) return ''
  if (key.startsWith('/') || key.startsWith('http')) return key
  return `/api/files/cover?key=${encodeURIComponent(key)}`
}
