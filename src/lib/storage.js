const KEYS = {
  users: 'kamol-users',
  session: 'kamol-session',
  cart: 'kamol-cart',
  saved: 'kamol-saved',
  notifications: 'kamol-notifications',
  orders: 'kamol-orders',
  messages: 'kamol-messages',
  customProjects: 'kamol-custom-projects',
  chats: 'kamol-chats',
}

export const OWNER_LOGIN = 'owner'

export function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

export function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* ignore quota / private mode */
  }
}

export async function hashPassword(password) {
  const data = new TextEncoder().encode(`kamol:${password}`)
  const buffer = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function getUsers() {
  return readJson(KEYS.users, [])
}

export function saveUsers(users) {
  writeJson(KEYS.users, users)
}

export async function ensureOwnerAccount() {
  const users = getUsers()
  const passwordHash = await hashPassword('owner123')
  const existing = users.find((item) => item.login === OWNER_LOGIN)

  if (existing) {
    const next = users.map((item) =>
      item.login === OWNER_LOGIN
        ? {
            ...item,
            role: 'owner',
            passwordHash,
            provider: 'local',
            firstName: item.firstName || 'Kamol',
            lastName: item.lastName || 'Owner',
          }
        : { ...item, role: item.role === 'owner' && item.login !== OWNER_LOGIN ? 'user' : item.role || 'user' },
    )
    saveUsers(next)
    return next.find((item) => item.login === OWNER_LOGIN)
  }

  const owner = {
    id: 'owner-1',
    firstName: 'Kamol',
    lastName: 'Owner',
    phone: '+998 91 201 71 74',
    login: OWNER_LOGIN,
    passwordHash,
    provider: 'local',
    role: 'owner',
    createdAt: new Date().toISOString(),
  }
  saveUsers([owner, ...users.map((item) => ({ ...item, role: item.role || 'user' }))])
  return owner
}

export function getSession() {
  return readJson(KEYS.session, null)
}

export function saveSession(user) {
  if (!user) {
    try {
      localStorage.removeItem(KEYS.session)
    } catch {
      /* ignore */
    }
    return
  }
  const safe = {
    id: user.id,
    login: user.login,
    firstName: user.firstName || '',
    lastName: user.lastName || '',
    phone: user.phone || '',
    provider: user.provider || 'local',
    picture: user.picture || '',
    googleId: user.googleId || '',
    role: user.role === 'owner' ? 'owner' : 'user',
  }
  writeJson(KEYS.session, safe)
}

export function getCart() {
  return readJson(KEYS.cart, [])
}

export function saveCart(items) {
  writeJson(KEYS.cart, items)
}

export function getSaved(userId) {
  const all = readJson(KEYS.saved, {})
  return all[userId] || []
}

export function saveSaved(userId, ids) {
  const all = readJson(KEYS.saved, {})
  all[userId] = ids
  writeJson(KEYS.saved, all)
}

export function getNotifications(userId) {
  const all = readJson(KEYS.notifications, {})
  return all[userId] || []
}

export function saveNotifications(userId, list) {
  const all = readJson(KEYS.notifications, {})
  all[userId] = list
  writeJson(KEYS.notifications, all)
}

export function pushNotification(userId, notification) {
  const list = getNotifications(userId)
  const next = [
    {
      id: `n-${Date.now()}`,
      read: false,
      createdAt: new Date().toISOString(),
      ...notification,
    },
    ...list,
  ].slice(0, 40)
  saveNotifications(userId, next)
  return next
}

export function getOrders(userId) {
  const all = readJson(KEYS.orders, {})
  return all[userId] || []
}

export function saveOrders(userId, orders) {
  const all = readJson(KEYS.orders, {})
  all[userId] = orders
  writeJson(KEYS.orders, all)
}

export function getAllOrders() {
  return readJson(KEYS.orders, {})
}

export function getMessages() {
  return readJson(KEYS.messages, [])
}

export function saveMessages(messages) {
  writeJson(KEYS.messages, messages)
}

export function getCustomProjects() {
  return readJson(KEYS.customProjects, [])
}

export function saveCustomProjects(list) {
  writeJson(KEYS.customProjects, list)
}

/** Chat threads keyed by regular user id */
export function getChats() {
  return readJson(KEYS.chats, {})
}

export function saveChats(chats) {
  writeJson(KEYS.chats, chats)
}

export function getChatThread(userId) {
  const chats = getChats()
  return chats[userId] || []
}

export function appendChatMessage(userId, message) {
  const chats = getChats()
  const thread = [
    ...(chats[userId] || []),
    {
      id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
      ...message,
    },
  ].slice(-200)
  chats[userId] = thread
  saveChats(chats)
  return thread
}

export function markChatRead(userId, readerRole) {
  const chats = getChats()
  const thread = (chats[userId] || []).map((item) => {
    if (readerRole === 'owner' && item.fromRole !== 'owner') {
      return { ...item, read: true }
    }
    if (readerRole === 'user' && item.fromRole === 'owner') {
      return { ...item, read: true }
    }
    return item
  })
  chats[userId] = thread
  saveChats(chats)
  return thread
}

export { KEYS }
