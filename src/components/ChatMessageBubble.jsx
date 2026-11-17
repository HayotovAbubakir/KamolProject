import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/useApp'
import ModalPortal from './ModalPortal'
import ChatImageViewer from './ChatImageViewer'
import { encodeReply, replyPreview } from '../lib/chatReply'

function ChatText({ text, stamp }) {
  const { t } = useApp()
  const lines = String(text || '').split('\n')
  return (
    <div className="chat-text">
      {lines.map((line, index) => {
        const open = line.match(/^→\s+(\/projects\/\S+)$/)
        if (open) {
          return (
            <Link key={index} to={open[1]} className="btn btn-primary chat-project-link">
              {t('chat.openFiles')}
            </Link>
          )
        }
        if (!line) return <br key={index} />
        return (
          <span key={index}>
            {line}
            {index < lines.length - 1 ? <br /> : null}
          </span>
        )
      })}
      {stamp}
    </div>
  )
}

const REACTIONS = ['👍', '❤️', '🔥', '😂', '😮', '😢', '👏']

function MoreIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <circle cx="3" cy="8" r="1.35" />
      <circle cx="8" cy="8" r="1.35" />
      <circle cx="13" cy="8" r="1.35" />
    </svg>
  )
}

function formatClock(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.max(0, Math.round(seconds))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

function voiceBars(seedText) {
  let seed = 2166136261
  const source = String(seedText || 'voice')
  for (let i = 0; i < source.length; i += 1) {
    seed ^= source.charCodeAt(i)
    seed = Math.imul(seed, 16777619)
  }
  return Array.from({ length: 26 }, () => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822519) >>> 0
    return 28 + (seed % 72)
  })
}

function VoiceNote({ src, mine }) {
  const { t } = useApp()
  const audioRef = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const bars = useMemo(() => voiceBars(src), [src])
  const progress = duration > 0 ? Math.min(1, time / duration) : 0

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return undefined
    const onPlay = (event) => {
      if (event.detail !== audio) audio.pause()
    }
    window.addEventListener('chat-voice-play', onPlay)
    return () => window.removeEventListener('chat-voice-play', onPlay)
  }, [])

  const rememberDuration = () => {
    const audio = audioRef.current
    if (!audio || !audio.paused) return
    if (Number.isFinite(audio.duration) && audio.duration > 0 && audio.duration < 1e5) {
      setDuration(audio.duration)
      return
    }
    if (audio.dataset.probed === '1') return
    audio.dataset.probed = '1'
    const onTime = () => {
      audio.removeEventListener('timeupdate', onTime)
      if (Number.isFinite(audio.duration) && audio.duration < 1e5) setDuration(audio.duration)
      audio.currentTime = 0
    }
    audio.addEventListener('timeupdate', onTime)
    try { audio.currentTime = 1e101 } catch { /* metadata has no length yet */ }
  }

  const toggle = () => {
    const audio = audioRef.current
    if (!audio) return
    if (audio.paused) {
      window.dispatchEvent(new CustomEvent('chat-voice-play', { detail: audio }))
      audio.play()
    } else {
      audio.pause()
    }
  }

  const seek = (event) => {
    const audio = audioRef.current
    const total = duration || audio?.duration
    if (!audio || !Number.isFinite(total) || total <= 0) return
    const rect = event.currentTarget.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    audio.currentTime = ratio * total
    setTime(audio.currentTime)
  }

  return (
    <div className={`chat-voice ${mine ? 'is-mine' : ''}`}>
      <button
        type="button"
        className="chat-voice-play"
        onClick={(event) => {
          event.stopPropagation()
          toggle()
        }}
        aria-label={playing ? t('chat.voicePause') : t('chat.voicePlay')}
      >
        {playing ? (
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <rect x="2.2" y="1.6" width="3.2" height="10.8" rx="1" fill="currentColor" />
            <rect x="8.6" y="1.6" width="3.2" height="10.8" rx="1" fill="currentColor" />
          </svg>
        ) : (
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M4 2.2v9.6l8-4.8-8-4.8Z" fill="currentColor" />
          </svg>
        )}
      </button>
      <div className="chat-voice-main">
        <button type="button" className="chat-voice-bars" onClick={seek}>
          {bars.map((height, index) => (
            <i
              key={index}
              className={index / bars.length < progress ? 'is-on' : ''}
              style={{ height: `${height}%` }}
            />
          ))}
        </button>
        <span className="chat-voice-time">{formatClock(playing || time > 0 ? time : duration)}</span>
      </div>
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={rememberDuration}
        onDurationChange={rememberDuration}
        onTimeUpdate={() => setTime(audioRef.current?.currentTime || 0)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false)
          setTime(0)
          if (audioRef.current) audioRef.current.currentTime = 0
        }}
      />
    </div>
  )
}

function ReactIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6.15" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="5.7" cy="6.7" r="0.75" fill="currentColor" />
      <circle cx="10.3" cy="6.7" r="0.75" fill="currentColor" />
      <path d="M5.3 9.3c.7.95 1.55 1.4 2.7 1.4s2-.45 2.7-1.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}

export default function ChatMessageBubble({
  message,
  isMine,
  selecting = false,
  selected = false,
  onStartSelect,
  onEdit,
  onRequestDelete,
  onReact,
}) {
  const { t, locale } = useApp()
  const [editing, setEditing] = useState(false)
  const [viewingImage, setViewingImage] = useState(false)
  const [draft, setDraft] = useState(message.text || '')
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuStyle, setMenuStyle] = useState(null)
  const [toolsOpen, setToolsOpen] = useState(false)
  const [reactOpen, setReactOpen] = useState(false)
  const [reactStyle, setReactStyle] = useState(null)
  const rowRef = useRef(null)
  const menuRef = useRef(null)
  const menuPortalRef = useRef(null)
  const reactRef = useRef(null)
  const pickerRef = useRef(null)

  const time = new Date(message.createdAt).toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
  })
  const showEdited = Boolean(message.editedAt) && !message.deleted
  const canEditText = isMine && !message.deleted && Boolean(message.text?.trim())
  const canAct = isMine && !message.deleted && !editing

  useEffect(() => {
    if (!menuOpen) return undefined
    const close = (event) => {
      if (menuRef.current?.contains(event.target) || menuPortalRef.current?.contains(event.target)) return
      setMenuOpen(false)
    }
    const onKey = (event) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  useEffect(() => {
    if (!toolsOpen) return undefined
    const close = (event) => {
      if (!rowRef.current?.contains(event.target) && !pickerRef.current?.contains(event.target)) {
        setToolsOpen(false)
      }
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [toolsOpen])

  useEffect(() => {
    if (!reactOpen) return undefined
    const close = (event) => {
      if (reactRef.current?.contains(event.target) || pickerRef.current?.contains(event.target)) return
      setReactOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [reactOpen])

  const startEdit = () => {
    setDraft(message.text || '')
    setEditing(true)
    setMenuOpen(false)
  }

  const cancelEdit = () => {
    setEditing(false)
    setDraft(message.text || '')
  }

  const saveEdit = async () => {
    const next = draft.trim()
    if (!next || next === message.text) {
      cancelEdit()
      return
    }
    const result = await onEdit(message.id, encodeReply(next, message.reply))
    if (result?.ok !== false) setEditing(false)
  }

  const closeImage = () => setViewingImage(false)
  const attachment = message.attachment
  const isImage = attachment?.mime?.startsWith('image/')
  const isVideo = attachment?.mime?.startsWith('video/')
  const isAudio = attachment?.mime?.startsWith('audio/')
  const reactions = Array.isArray(message.reactions) ? message.reactions : []

  const stamp = (
    <span className="chat-bubble-time">
      {showEdited ? <em>{t('chat.editedShort')}</em> : null}
      {message.deleted ? <em>{t('chat.deletedTag').replace(/^ · /, '')}</em> : null}
      {time}
    </span>
  )

  return (
    <div
      ref={rowRef}
      className={`chat-row ${isMine ? 'is-mine' : ''} ${message.pending ? 'is-pending' : ''} ${selecting ? 'is-selecting' : ''} ${selected ? 'is-selected' : ''} ${toolsOpen ? 'is-tools-open' : ''} ${menuOpen || reactOpen ? 'is-menu-open' : ''}`}
      data-select-id={canAct ? message.id : undefined}
      data-reply-id={!isMine && !message.deleted && !editing ? message.id : undefined}
    >
      <div
        className={`chat-bubble ${isMine ? 'is-mine' : ''} ${message.deleted ? 'is-deleted' : ''}`}
        onClick={(event) => {
          if (selecting || editing || message.deleted) return
          if (event.target.closest('button, a, input, audio, video')) return
          if (!window.matchMedia('(hover: none), (pointer: coarse)').matches) return
          setToolsOpen((open) => !open)
        }}
      >
        {!message.deleted && !editing && !selecting ? (
          <div className="chat-bubble-tools">
            <div className="chat-react-anchor" ref={reactRef}>
              <button
                type="button"
                className="chat-bubble-more chat-react-open"
                aria-label={t('chat.react')}
                aria-expanded={reactOpen}
                onClick={(event) => {
                  event.stopPropagation()
                  const rect = event.currentTarget.getBoundingClientRect()
                  const panel = event.currentTarget.closest('.chat-panel')?.getBoundingClientRect()
                  const limitLeft = (panel?.left ?? 8) + 10
                  const limitRight = (panel?.right ?? window.innerWidth) - 10
                  const width = Math.min(292, Math.max(168, limitRight - limitLeft))
                  let left = rect.left + rect.width / 2 - width / 2
                  left = Math.max(limitLeft, Math.min(left, limitRight - width))
                  const height = 48
                  const limitTop = (panel?.top ?? 8) + 8
                  const limitBottom = (panel?.bottom ?? window.innerHeight) - 8
                  let top = rect.top - height - 8
                  if (top < limitTop) top = rect.bottom + 8
                  if (top + height > limitBottom) top = Math.max(limitTop, limitBottom - height)
                  setReactStyle({ position: 'fixed', top, left, width, zIndex: 230 })
                  setMenuOpen(false)
                  setReactOpen((open) => !open)
                }}
              >
                <ReactIcon />
              </button>
              {reactOpen ? (
                <ModalPortal>
                  <div className="chat-react-picker" role="menu" style={reactStyle} ref={pickerRef}>
                    {REACTIONS.map((emoji) => (
                      <button
                        type="button"
                        key={emoji}
                        onClick={(event) => {
                          event.stopPropagation()
                          setReactOpen(false)
                          onReact?.(message.id, emoji)
                        }}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </ModalPortal>
              ) : null}
            </div>
            {canAct ? (
            <div ref={menuRef}>
            <button
              type="button"
              className="chat-bubble-more"
              aria-label={t('chat.more')}
              aria-expanded={menuOpen}
              onClick={(event) => {
                event.stopPropagation()
                const rect = event.currentTarget.getBoundingClientRect()
                const panel = event.currentTarget.closest('.chat-panel')?.getBoundingClientRect()
                const width = 168
                const height = (canEditText ? 3 : 2) * 36 + 12
                const limitLeft = (panel?.left ?? 8) + 8
                const limitRight = (panel?.right ?? window.innerWidth) - 8
                const limitTop = (panel?.top ?? 8) + 8
                const limitBottom = (panel?.bottom ?? window.innerHeight) - 8
                let left = isMine ? rect.right - width : rect.left
                left = Math.max(limitLeft, Math.min(left, limitRight - width))
                let top = rect.bottom + 6
                if (top + height > limitBottom) top = Math.max(limitTop, rect.top - height - 6)
                setMenuStyle({ position: 'fixed', top, left, width, zIndex: 230 })
                setReactOpen(false)
                setMenuOpen((open) => !open)
              }}
            >
              <MoreIcon />
            </button>
            {menuOpen && menuStyle ? (
              <ModalPortal>
              <div className="chat-bubble-menu" role="menu" style={menuStyle} ref={menuPortalRef}>
                {canEditText ? (
                  <button type="button" role="menuitem" onClick={startEdit}>
                    {t('chat.edit')}
                  </button>
                ) : null}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    onRequestDelete([message.id])
                  }}
                >
                  {t('chat.delete')}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    onStartSelect(message.id)
                  }}
                >
                  {t('chat.select')}
                </button>
              </div>
              </ModalPortal>
            ) : null}
            </div>
            ) : null}
          </div>
        ) : null}
        {message.deleted ? (
          <p className="chat-bubble-deleted">
            {t('chat.deletedPreview')}
            {stamp}
          </p>
        ) : editing ? (
          <div className="chat-bubble-edit">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={2000}
              autoFocus
              onKeyDown={(event) => {
                if (event.key === 'Enter') saveEdit()
                if (event.key === 'Escape') cancelEdit()
              }}
            />
            <div className="chat-bubble-edit-actions">
              <button type="button" className="btn btn-primary btn-compact" onClick={saveEdit}>
                {t('chat.saveEdit')}
              </button>
              <button type="button" className="btn btn-secondary btn-compact" onClick={cancelEdit}>
                {t('owner.dismiss')}
              </button>
            </div>
          </div>
        ) : (
          <>
            {message.reply ? (
              <div className="chat-reply-quote">
                <strong>{message.reply.fromName}</strong>
                <span>{replyPreview(message.reply.text, t('chat.voice'))}</span>
              </div>
            ) : null}
            {attachment ? (
              <div className="chat-bubble-attachment">
                {isImage ? (
                  <button
                    type="button"
                    className="chat-image-open"
                    onClick={() => setViewingImage(true)}
                    aria-label={attachment.name}
                  >
                    <img src={attachment.url} alt={attachment.name} loading="lazy" />
                  </button>
                ) : isVideo ? (
                  <video src={attachment.url} controls preload="metadata" />
                ) : isAudio ? (
                  <VoiceNote src={attachment.url} mine={isMine} />
                ) : (
                  <a href={attachment.url} target="_blank" rel="noreferrer" download={attachment.name}>
                    {attachment.name}
                  </a>
                )}
              </div>
            ) : null}
            {message.text ? (
              <ChatText text={message.text} stamp={stamp} />
            ) : stamp}
            {reactions.length ? (
              <div className="chat-reactions">
                {reactions.map((item) => (
                  <button
                    type="button"
                    key={item.emoji}
                    className={item.mine ? 'is-mine' : ''}
                    onClick={(event) => {
                      event.stopPropagation()
                      onReact?.(message.id, item.emoji)
                    }}
                  >
                    <span>{item.emoji}</span>
                    {item.count > 1 ? <span>{item.count}</span> : null}
                  </button>
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>
      {viewingImage && isImage ? (
        <ChatImageViewer src={attachment.url} name={attachment.name} onClose={closeImage} />
      ) : null}
    </div>
  )
}
