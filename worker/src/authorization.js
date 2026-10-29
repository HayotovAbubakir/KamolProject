import { OWNER_LOGIN, error } from './utils.js'

export const DEFAULT_OWNER_PASSWORD = 'owner123'

export function isOwnerUser(user) {
  return user?.login === OWNER_LOGIN && user.role === 'owner'
}

export function isDefaultOwnerPassword(user, password) {
  return isOwnerUser(user) && password === DEFAULT_OWNER_PASSWORD
}

export function requiresUzbekPhone(user) {
  const country = String(user?.country || '').trim().toUpperCase()
  if (country) {
    return country === 'UZ'
      || ['UZBEKISTAN', 'O‘ZBEKISTON', "O'ZBEKISTON", 'УЗБЕКИСТАН'].includes(country)
  }
  return String(user?.phone || '').replace(/\D/g, '').startsWith('998')
}

export function requireUser(user, allowUnverifiedPhone = false) {
  if (!user) return error(401, 'auth')
  if (
    !allowUnverifiedPhone
    && requiresUzbekPhone(user)
    && !user.phoneVerified
    && !isOwnerUser(user)
  ) {
    return error(403, 'phone_verification_required')
  }
  return null
}

export function requireShopper(user) {
  const auth = requireUser(user)
  if (auth) return auth
  if (isOwnerUser(user)) return error(403, 'owner_shopping_disabled')
  return null
}

export function requireOwner(user) {
  const auth = requireUser(user)
  if (auth) return auth
  if (!isOwnerUser(user)) return error(403, 'forbidden')
  return null
}
