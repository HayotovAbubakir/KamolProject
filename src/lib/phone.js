import { COUNTRY_ROWS } from './countries'

const UZ_MOBILE_PREFIXES = new Set([
  '20',
  '33',
  '50',
  '55',
  '77',
  '88',
  '90',
  '91',
  '93',
  '94',
  '95',
  '97',
  '98',
  '99',
])

function localDigits(input) {
  let digits = String(input || '').replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.startsWith('998')) digits = digits.slice(3)
  else if (digits.length === 10 && digits.startsWith('8')) digits = digits.slice(1)
  return digits.slice(0, 9)
}

export function normalizeUzPhone(input) {
  const local = localDigits(input)
  if (local.length !== 9) return null
  if (!UZ_MOBILE_PREFIXES.has(local.slice(0, 2))) return null
  return `+998${local}`
}

export function formatUzPhone(input) {
  const local = localDigits(input)
  if (!local) return ''
  if (local.length <= 2) return `+998 ${local}`
  if (local.length <= 5) return `+998 ${local.slice(0, 2)} ${local.slice(2)}`
  if (local.length <= 7) {
    return `+998 ${local.slice(0, 2)} ${local.slice(2, 5)} ${local.slice(5)}`
  }
  return `+998 ${local.slice(0, 2)} ${local.slice(2, 5)} ${local.slice(5, 7)} ${local.slice(7, 9)}`
}

const NATIONAL_LENGTH = {
  UZ: [9, 9],
  US: [10, 10],
  CA: [10, 10],
  RU: [10, 10],
  KZ: [10, 10],
  KG: [9, 9],
  TJ: [9, 9],
  TM: [8, 8],
  TR: [10, 10],
  AE: [8, 9],
  GB: [10, 10],
  DE: [10, 11],
  KR: [9, 10],
  CN: [11, 11],
}

export const PHONE_COUNTRIES = COUNTRY_ROWS.map((country) => {
  const cap = Math.max(4, 15 - country.dial.length)
  const known = NATIONAL_LENGTH[country.id]
  const min = known ? known[0] : Math.min(6, cap)
  const max = known ? Math.min(known[1], cap) : cap
  return { ...country, min, max }
})

export function phoneCountry(id) {
  return PHONE_COUNTRIES.find((item) => item.id === id) || PHONE_COUNTRIES.find((item) => item.id === 'UZ')
}

function matchCallingCode(digits) {
  return [...PHONE_COUNTRIES]
    .sort((a, b) => b.dial.length - a.dial.length || a.priority - b.priority)
    .find((item) => digits.startsWith(item.dial) && digits.length > item.dial.length)
}

export function splitPhone(value, preferId) {
  const digits = String(value || '').replace(/\D/g, '')
  const preferred = phoneCountry(preferId || 'UZ')
  if (!digits) return { countryId: preferred.id, national: '' }
  if (preferred && digits.startsWith(preferred.dial) && digits.length > preferred.dial.length) {
    return {
      countryId: preferred.id,
      national: digits.slice(preferred.dial.length).slice(0, preferred.max),
    }
  }
  const match = matchCallingCode(digits)
  if (!match) return { countryId: preferred.id, national: digits.slice(0, preferred.max) }
  return {
    countryId: match.id,
    national: digits.slice(match.dial.length).slice(0, match.max),
  }
}

export function composePhone(countryId, national) {
  const country = phoneCountry(countryId)
  const digits = String(national || '').replace(/\D/g, '').slice(0, country.max)
  if (!digits) return ''
  return `+${country.dial}${digits}`
}

export function formatNational(countryId, national) {
  const digits = String(national || '').replace(/\D/g, '')
  if (countryId === 'UZ') {
    if (digits.length <= 2) return digits
    if (digits.length <= 5) return `${digits.slice(0, 2)} ${digits.slice(2)}`
    if (digits.length <= 7) return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5)}`
    return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 7)} ${digits.slice(7, 9)}`
  }
  return digits.replace(/(\d{3})(?=\d)/g, '$1 ').trim()
}

export function normalizePhone(input) {
  const digits = String(input || '').replace(/\D/g, '')
  if (!digits) return null
  if (digits.startsWith('998') || digits.length <= 9) return normalizeUzPhone(digits.startsWith('998') ? `+${digits}` : digits)
  if (digits.length < 8 || digits.length > 15) return null
  return `+${digits}`
}
