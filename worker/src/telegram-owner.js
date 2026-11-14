/** Comma/space-separated Telegram user IDs allowed to use owner bot commands and buttons. */
export function ownerTelegramUserIds(env) {
  const raw = String(env.TELEGRAM_OWNER_USER_ID || '').trim()
  if (!raw) return []
  return [...new Set(
    raw.split(/[,\s]+/).map((part) => part.trim()).filter((part) => /^\d+$/.test(part)),
  )]
}

/** true / false if list is configured; null if empty list → legacy behaviour. */
export function isAllowedOwnerTelegramUser(env, telegramUserId) {
  const ids = ownerTelegramUserIds(env)
  if (!ids.length) return null
  return ids.includes(String(telegramUserId || ''))
}

export function primaryOwnerChatId(env) {
  return String(env.TELEGRAM_CHAT_ID || '').trim()
}

/** Main owner chat + optional TELEGRAM_EXTRA_CHAT_IDS (e.g. partner DM copies). */
export function ownerNotifyChatIds(env) {
  const primary = primaryOwnerChatId(env)
  const extra = String(env.TELEGRAM_EXTRA_CHAT_IDS || '').trim()
  const ids = []
  if (primary) ids.push(primary)
  if (extra) {
    for (const part of extra.split(/[,\s]+/)) {
      const id = part.trim()
      if (id) ids.push(id)
    }
  }
  return [...new Set(ids)]
}