import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../context/useApp'
import { replyPreview } from '../lib/chatReply'
import TelegramPurchaseRequests from './TelegramPurchaseRequests'

function pickFileFromClipboard(event) {
  const dt = event.clipboardData
  if (!dt) return null
  if (dt.files?.length) return dt.files[0]
  for (const item of dt.items || []) {
    if (item.kind === 'file') {
      const file = item.getAsFile()
      if (file) return file
    }
  }
  return null
}

function AttachIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M14.5 6.5l-5.2 5.2a2.5 2.5 0 0 0 3.5 3.5l5.8-5.8a4 4 0 0 0-5.7-5.7L7.2 9.2"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function SendIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="m5 12 14-7-4 7 4 7-14-7Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function MicIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" stroke="currentColor" strokeWidth="1.8" />
      <path d="M6.5 11.5a5.5 5.5 0 0 0 11 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M12 17v3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function voiceMime() {
  if (typeof MediaRecorder === 'undefined') return ''
  if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) return 'audio/webm;codecs=opus'
  if (MediaRecorder.isTypeSupported('audio/webm')) return 'audio/webm'
  if (MediaRecorder.isTypeSupported('audio/mp4')) return 'audio/mp4'
  return ''
}

function formatVoiceTime(seconds) {
  const m = Math.floor(seconds / 60)
  const s = String(seconds % 60).padStart(2, '0')
  return `${m}:${s}`
}

export default function ChatCompose({
  placeholder,
  disabled = false,
  busy = false,
  t,
  onSend,
  reply = null,
  onCancelReply,
}) {
  const [draft, setDraft] = useState('')
  const [pendingFile, setPendingFile] = useState(null)
  const [recording, setRecording] = useState(false)
  const previewUrl = useMemo(() => {
    if (!pendingFile || !(pendingFile.type || '').startsWith('image/')) return ''
    return URL.createObjectURL(pendingFile)
  }, [pendingFile])
  const [seconds, setSeconds] = useState(0)
  const fileRef = useRef(null)
  const inputRef = useRef(null)
  const sendingRef = useRef(false)
  const [willCancel, setWillCancel] = useState(false)
  const recorderRef = useRef(null)
  const streamRef = useRef(null)
  const chunksRef = useRef([])
  const timerRef = useRef(null)
  const discardRef = useRef(false)
  const holdingRef = useRef(false)
  const startingRef = useRef(false)
  const startedAtRef = useRef(0)
  const cancelArmedRef = useRef(false)
  const pendingStopRef = useRef(null)
  const clearHoldRef = useRef(null)
  const { showToast } = useApp()

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  useEffect(() => {
    if (reply) inputRef.current?.focus()
  }, [reply])

  const canSend = Boolean(draft.trim() || pendingFile) && !disabled && !busy && !recording

  const releaseMic = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    window.clearInterval(timerRef.current)
    timerRef.current = null
  }

  const stopRecording = (discard) => {
    discardRef.current = discard
    const recorder = recorderRef.current
    if (recorder && recorder.state === 'recording') {
      recorder.stop()
      return
    }
    releaseMic()
    setRecording(false)
    setSeconds(0)
  }

  const startRecording = async () => {
    if (disabled || busy || recording || canSend || startingRef.current) return
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast(t('chat.voiceDenied'), 'error')
      holdingRef.current = false
      return
    }
    startingRef.current = true
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!holdingRef.current && pendingStopRef.current !== 'send') {
        stream.getTracks().forEach((track) => track.stop())
        startingRef.current = false
        pendingStopRef.current = null
        return
      }
      streamRef.current = stream
      const mime = voiceMime()
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream)
      chunksRef.current = []
      discardRef.current = false
      recorder.ondataavailable = (event) => {
        if (event.data?.size) chunksRef.current.push(event.data)
      }
      recorder.onstop = async () => {
        const blobType = recorder.mimeType || 'audio/webm'
        const chunks = chunksRef.current
        releaseMic()
        recorderRef.current = null
        setRecording(false)
        setSeconds(0)
        setWillCancel(false)
        if (discardRef.current) return
        const blob = new Blob(chunks, { type: blobType })
        if (!blob.size) return
        const ext = blobType.includes('mp4') ? 'm4a' : 'webm'
        const file = new File([blob], `voice-${Date.now()}.${ext}`, { type: blobType.split(';')[0] })
        const result = await onSend({ text: '', file })
        if (result && result.ok === false) showToast(t('chat.sendFailed'), 'error')
      }
      recorderRef.current = recorder
      recorder.start(250)
      startedAtRef.current = Date.now()
      setRecording(true)
      setSeconds(0)
      timerRef.current = window.setInterval(() => {
        setSeconds((value) => value + 1)
      }, 1000)
      startingRef.current = false
      if (pendingStopRef.current) {
        const discard = pendingStopRef.current === 'cancel'
        pendingStopRef.current = null
        stopRecording(discard)
      }
    } catch {
      startingRef.current = false
      holdingRef.current = false
      pendingStopRef.current = null
      releaseMic()
      setRecording(false)
      showToast(t('chat.voiceDenied'), 'error')
    }
  }

  const clearHoldListeners = () => {
    clearHoldRef.current?.()
    clearHoldRef.current = null
  }

  const onMicPointerDown = (event) => {
    if (disabled || busy || recording || canSend || startingRef.current) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    event.preventDefault()
    holdingRef.current = true
    cancelArmedRef.current = false
    pendingStopRef.current = null
    startedAtRef.current = 0
    setWillCancel(false)
    const originX = event.clientX
    const move = (ev) => {
      const cancel = ev.clientX - originX < -72
      cancelArmedRef.current = cancel
      setWillCancel(cancel)
    }
    const up = (ev) => {
      clearHoldListeners()
      holdingRef.current = false
      const held = startedAtRef.current ? Date.now() - startedAtRef.current : 0
      const discard = ev.type === 'pointercancel' || cancelArmedRef.current || held < 400
      if (recorderRef.current?.state === 'recording') {
        stopRecording(discard)
        return
      }
      pendingStopRef.current = discard ? 'cancel' : 'send'
      setWillCancel(false)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    clearHoldRef.current = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    startRecording()
  }

  useEffect(() => {
    if (!recording || seconds < 180) return
    discardRef.current = false
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
  }, [recording, seconds])

  useEffect(() => () => {
    discardRef.current = true
    clearHoldRef.current?.()
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
    streamRef.current?.getTracks().forEach((track) => track.stop())
    window.clearInterval(timerRef.current)
  }, [])

  const clearFile = () => {
    setPendingFile(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  const setFile = (file) => {
    if (!file) return
    setPendingFile(file)
  }

  const onSubmit = async (event) => {
    event.preventDefault()
    if (!canSend || sendingRef.current) return
    sendingRef.current = true
    const text = draft.trim()
    const file = pendingFile
    setDraft('')
    clearFile()
    inputRef.current?.focus()
    try {
      const result = await onSend({ text, file })
      if (result?.ok === false) {
        showToast(t('chat.sendFailed'), 'error')
        setDraft((current) => current || text)
        if (file) setPendingFile((current) => current || file)
      }
    } finally {
      sendingRef.current = false
    }
  }

  const onPaste = (event) => {
    const file = pickFileFromClipboard(event)
    if (!file) return
    event.preventDefault()
    setFile(file)
  }

  return (
    <>
    <TelegramPurchaseRequests compact />
    <form className="chat-compose chat-compose-telegram" onSubmit={onSubmit}>
      {reply ? (
        <div className="chat-compose-reply">
          <div>
            <strong>{t('chat.reply')}</strong>
            <span>
              {reply.fromName}
              {reply.text ? ` · ${replyPreview(reply.text, t('chat.voice'))}` : ''}
            </span>
          </div>
          <button type="button" onClick={onCancelReply} aria-label={t('owner.dismiss')}>
            ×
          </button>
        </div>
      ) : null}

      {pendingFile ? (
        <div className="chat-compose-preview">
          {previewUrl ? (
            <img src={previewUrl} alt="" />
          ) : (
            <span className="chat-compose-file-name">{pendingFile.name}</span>
          )}
          <button type="button" className="chat-compose-preview-clear" onClick={clearFile}>
            ×
          </button>
        </div>
      ) : null}

      <div className="chat-compose-row">
        <input
          ref={fileRef}
          type="file"
          className="chat-compose-file-input"
          tabIndex={-1}
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />
        <button
          type="button"
          className="chat-compose-attach"
          onClick={() => fileRef.current?.click()}
          disabled={disabled || busy || recording}
          aria-label={t('chat.attach')}
        >
          <AttachIcon />
        </button>
        {recording ? (
          <div className={`chat-compose-recording${willCancel ? ' is-cancel' : ''}`} aria-live="polite">
            <span className="chat-compose-rec-dot" />
            <span>{formatVoiceTime(seconds)}</span>
            <span className="chat-compose-rec-hint">
              {willCancel ? t('chat.voiceCancel') : t('chat.voiceSlide')}
            </span>
          </div>
        ) : (
          <input
            ref={inputRef}
            type="text"
            className="chat-compose-field"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onPaste={onPaste}
            placeholder={placeholder}
            disabled={disabled || busy}
          />
        )}
        {canSend ? (
          <button type="submit" className="chat-compose-send" disabled={busy} aria-label={t('chat.send')}>
            <SendIcon />
          </button>
        ) : (
          <button
            type="button"
            className={`chat-compose-send chat-compose-mic${recording ? ' is-holding' : ''}${willCancel ? ' is-cancel' : ''}`}
            disabled={disabled || busy}
            aria-label={t('chat.voice')}
            onPointerDown={onMicPointerDown}
            onContextMenu={(event) => event.preventDefault()}
          >
            <MicIcon />
          </button>
        )}
      </div>
    </form>
    </>
  )
}
