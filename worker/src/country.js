export function detectRequestCountry(request) {
  const country = String(request?.cf?.country || '').trim().toUpperCase()
  return /^[A-Z]{2}$/.test(country) && country !== 'XX' ? country : ''
}
