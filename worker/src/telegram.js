function welcomeText() {
  return [
    '🏛 Kamol Project',
    '',
    'Keling, birga loyihalashtirib quramiz.',
    '',
    'Aqlli insonlar avval loyihalaydi, keyin quradi. Bu yo‘lda biz sizga yelkadosh bo‘lamiz.',
    '',
    '✅ Bot ishlayapti. Yangi loyiha buyurtmasi tushsa, xabar shu yerga keladi.',
  ].join('\n')
}

function orderText(order) {
  const lines = [
    '📋 Yangi loyiha buyurtmasi',
    '',
    `👤  ${order.name || '—'}`,
    `📞  ${order.phone || '—'}`,
    `🏠  ${order.service || '—'}`,
    `✨  ${order.plan || '—'}`,
    `📐  ${Math.round(Number(order.area) || 0)} m²`,
  ]
  const brief = String(order.brief || '').trim()
  if (brief) lines.push('', `💬  ${brief.slice(0, 500)}`)
  if (order.orderId) lines.push('', `🔖  ${order.orderId}`)
  return lines.join('\n')
}

async function sendTelegram(token, chatId, text) {
  if (!token || !chatId || !text) return false
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: text.slice(0, 4000),
        disable_web_page_preview: true,
      }),
    })
    if (!response.ok) {
      const detail = await response.json().catch(() => null)
      console.warn('telegram', response.status, detail?.description || '')
      return false
    }
    return true
  } catch (err) {
    console.warn('telegram', err instanceof Error ? err.message : 'send_failed')
    return false
  }
}

export async function notifyProjectOrder(env, order) {
  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim()
  const chatId = String(env.TELEGRAM_CHAT_ID || '').trim()
  await sendTelegram(token, chatId, orderText(order))
}

export async function handleTelegramWebhook(request, env) {
  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim()
  const secret = String(env.TELEGRAM_WEBHOOK_SECRET || '').trim()
  if (secret && request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== secret) {
    return new Response('forbidden', { status: 403 })
  }
  const update = await request.json().catch(() => null)
  const message = update?.message
  const text = String(message?.text || '').trim()
  const chatId = message?.chat?.id
  const command = text.split(/\s+/)[0]
  if (command === '/start' || command.startsWith('/start@')) {
    const sent = await sendTelegram(token, chatId, welcomeText())
    if (!sent) return new Response('send_failed', { status: 500 })
  }
  return new Response('ok')
}
