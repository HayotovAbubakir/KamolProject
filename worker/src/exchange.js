const CBU_USD_URL = 'https://cbu.uz/ru/arkhiv-kursov-valyut/json/USD/'
const CACHE_MS = 2 * 60 * 1000

let cached = { rate: 0, source: 'fallback', fetchedAt: 0, date: '' }

function parseFallback(env) {
  const raw =
    env.USD_TO_UZS_FALLBACK
    || env.CLICK_USD_TO_UZS
    || env.PAYME_USD_TO_UZS
    || env.PAYNET_USD_TO_UZS
    || '12500'
  const n = Number(String(raw).replace(/\s/g, ''))
  return Number.isFinite(n) && n > 0 ? n : 12500
}

function parseCbuRate(row) {
  if (!row) return 0
  const nominal = Number(String(row.Nominal || '1').replace(/\s/g, '')) || 1
  const rate = Number(String(row.Rate || '').replace(/\s/g, '').replace(',', '.'))
  if (!Number.isFinite(rate) || rate <= 0) return 0
  return Math.round((rate / nominal) * 100) / 100
}

/**
 * USD → UZS (O‘zMB rasmiy kursi). To‘lov vaqtida yangi so‘rov yuboriladi.
 */
export async function getUsdToUzsRate(env, { bypassCache = false } = {}) {
  const fallback = parseFallback(env)
  const now = Date.now()
  if (!bypassCache && cached.rate > 0 && now - cached.fetchedAt < CACHE_MS) {
    return { ...cached }
  }

  try {
    const res = await fetch(CBU_USD_URL, {
      headers: { Accept: 'application/json' },
    })
    if (res.ok) {
      const data = await res.json()
      const row = Array.isArray(data) ? data[0] : data
      const rate = parseCbuRate(row)
      if (rate > 0) {
        cached = {
          rate: Math.round(rate),
          exact: rate,
          source: 'cbu',
          fetchedAt: now,
          date: row?.Date || '',
        }
        return { ...cached }
      }
    }
  } catch {
    /* fallback below */
  }

  if (cached.rate > 0 && cached.source === 'cbu' && now - cached.fetchedAt < 24 * 60 * 60 * 1000) {
    return { ...cached, stale: true }
  }

  cached = {
    rate: fallback,
    exact: fallback,
    source: 'fallback',
    fetchedAt: now,
    date: '',
  }
  return { ...cached }
}
