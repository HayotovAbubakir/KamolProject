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
  if (!local) return '+998 '
  if (local.length <= 2) return `+998 ${local}`
  if (local.length <= 5) return `+998 ${local.slice(0, 2)} ${local.slice(2)}`
  if (local.length <= 7) {
    return `+998 ${local.slice(0, 2)} ${local.slice(2, 5)} ${local.slice(5)}`
  }
  return `+998 ${local.slice(0, 2)} ${local.slice(2, 5)} ${local.slice(5, 7)} ${local.slice(7, 9)}`
}
