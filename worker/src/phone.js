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

export function normalizePhone(input) {
  const digits = String(input || '').replace(/\D/g, '')
  if (!digits) return null
  if (digits.startsWith('998') || digits.length <= 9) {
    return normalizeUzPhone(digits.startsWith('998') ? `+${digits}` : digits)
  }
  if (digits.length < 8 || digits.length > 15) return null
  return `+${digits}`
}

export function normalizeUzPhone(input) {
  let digits = String(input || '').replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.startsWith('998')) digits = digits.slice(3)
  else if (digits.length === 10 && digits.startsWith('8')) digits = digits.slice(1)
  if (digits.length !== 9) return null
  if (!UZ_MOBILE_PREFIXES.has(digits.slice(0, 2))) return null
  return `+998${digits}`
}
