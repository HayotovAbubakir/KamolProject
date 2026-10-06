const SEP = '\u2063'
const VOICE_FILE = /^voice-\d+\.(webm|m4a|mp4|ogg|opus)$/i

export function replySnippet(message, voiceLabel) {
  const text = String(message?.text || '').trim()
  if (text) return text
  const attachment = message?.attachment
  if (!attachment) return ''
  const name = String(attachment.name || '')
  if ((attachment.mime || '').startsWith('audio/') || VOICE_FILE.test(name)) return voiceLabel
  return name
}

export function replyPreview(text, voiceLabel) {
  const value = String(text || '').trim()
  return VOICE_FILE.test(value) ? voiceLabel : value
}

export function encodeReply(text, reply) {
  const body = String(text || '')
  if (!reply?.id) return body
  const name = String(reply.fromName || '').split(SEP).join('').slice(0, 80)
  const snippet = String(reply.text || '').replace(/\s+/g, ' ').split(SEP).join('').trim().slice(0, 160)
  return `${SEP}${reply.id}${SEP}${name}${SEP}${snippet}${SEP}${body}`
}

export function decodeReply(text) {
  const raw = String(text || '')
  if (!raw.startsWith(SEP)) return { text: raw, reply: null }
  const parts = raw.split(SEP)
  if (parts.length < 5 || !parts[1]) return { text: raw, reply: null }
  return {
    reply: {
      id: parts[1],
      fromName: parts[2] || '',
      text: parts[3] || '',
    },
    text: parts.slice(4).join(SEP),
  }
}
