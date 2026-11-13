import { useEffect, useMemo, useRef, useState } from 'react'
import ChatMessageBubble from './ChatMessageBubble'
import { replySnippet } from '../lib/chatReply'
import ModalPortal from './ModalPortal'
import { useApp } from '../context/useApp'

function dayKey(value) {
  const date = new Date(value)
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}

function dayLabel(value, locale, t) {
  const date = new Date(value)
  const start = (item) => new Date(item.getFullYear(), item.getMonth(), item.getDate())
  const diff = Math.round((start(new Date()) - start(date)) / 86400000)
  if (diff === 0) return t('chat.today')
  if (diff === 1) return t('chat.yesterday')
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'long' })
}

export default function ChatThread({ messages, mineRole, emptyLabel, onEdit, onDelete, onReact, onReply }) {
  const { t, locale, showToast } = useApp()
  const threadRef = useRef(null)
  const previousLastMessageRef = useRef(null)
  const initializedScrollRef = useRef(false)
  const nearBottomRef = useRef(true)
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState(() => new Set())
  const [pending, setPending] = useState(null)
  const [busy, setBusy] = useState(false)
  const [showJump, setShowJump] = useState(false)

  useEffect(() => {
    const el = threadRef.current
    if (!el || selecting) return
    const lastMessageId = messages.at(-1)?.id || null
    if (!initializedScrollRef.current) {
      initializedScrollRef.current = true
      previousLastMessageRef.current = lastMessageId
      el.scrollTop = el.scrollHeight
      return
    }
    if (!previousLastMessageRef.current && lastMessageId) {
      previousLastMessageRef.current = lastMessageId
      el.scrollTop = el.scrollHeight
      return
    }
    const hasNewMessage = lastMessageId && lastMessageId !== previousLastMessageRef.current
    previousLastMessageRef.current = lastMessageId
    const ownMessage = messages.at(-1)?.fromRole === mineRole
    if (hasNewMessage && (nearBottomRef.current || ownMessage)) {
      nearBottomRef.current = true
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    }
  }, [messages, mineRole, selecting])

  useEffect(() => {
    if (!pending) return undefined
    document.body.classList.add('modal-open')
    return () => document.body.classList.remove('modal-open')
  }, [pending])

  useEffect(() => {
    if (!selecting) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setSelecting(false)
        setSelected(new Set())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selecting])

  const rows = useMemo(() => {
    const items = []
    let lastDay = ''
    messages.forEach((message) => {
      if (message.deleted) return
      const key = dayKey(message.createdAt)
      if (key !== lastDay) {
        items.push({ type: 'day', id: `day-${key}`, label: dayLabel(message.createdAt, locale, t) })
        lastDay = key
      }
      items.push({ type: 'message', id: message.id, message })
    })
    return items
  }, [locale, messages, t])

  const selectableRef = useRef([])
  const messagesRef = useRef(messages)
  const selectedRef = useRef(selected)
  const onReplyRef = useRef(onReply)
  const mineRoleRef = useRef(mineRole)
  const tRef = useRef(t)

  useEffect(() => {
    selectableRef.current = messages
      .filter((message) => message.fromRole === mineRole && !message.deleted)
      .map((message) => message.id)
  }, [messages, mineRole])

  useEffect(() => {
    messagesRef.current = messages
  }, [messages])

  useEffect(() => {
    selectedRef.current = selected
  }, [selected])

  useEffect(() => {
    onReplyRef.current = onReply
  }, [onReply])

  useEffect(() => {
    mineRoleRef.current = mineRole
  }, [mineRole])

  useEffect(() => {
    tRef.current = t
  }, [t])

  useEffect(() => {
    const root = threadRef.current
    if (!root) return undefined
    let drag = null

    const rowAt = (clientX, clientY, attr, testX) => {
      const rows = root.querySelectorAll(`[${attr}]`)
      let best = null
      let bestDist = Infinity
      rows.forEach((row) => {
        const rect = row.getBoundingClientRect()
        if (clientY < rect.top - 8 || clientY > rect.bottom + 8) return
        if (testX && !testX(rect, clientX)) return
        const dist = Math.abs(clientY - (rect.top + rect.height / 2))
        if (dist < bestDist) {
          bestDist = dist
          best = row.getAttribute(attr)
        }
      })
      return best
    }

    const selectAt = (clientX, clientY, sideOnly) => rowAt(
      clientX,
      clientY,
      'data-select-id',
      sideOnly ? (rect, x) => x >= rect.left - 64 && x <= rect.left + 10 : null,
    )

    const replyAt = (clientX, clientY) => rowAt(
      clientX,
      clientY,
      'data-reply-id',
      (rect, x) => x >= rect.right - 8 && x <= rect.right + 72,
    )

    const startReply = (id) => {
      const message = messagesRef.current.find((item) => item.id === id)
      if (!message || message.deleted || message.fromRole === mineRoleRef.current) return
      onReplyRef.current?.({
        id: message.id,
        fromName: message.fromName || '',
        text: replySnippet(message, tRef.current('chat.voice')),
      })
    }

    const selectRange = (anchor, current) => {
      const ids = selectableRef.current
      const start = ids.indexOf(anchor)
      const end = ids.indexOf(current)
      if (start < 0 || end < 0) return
      const [from, to] = start < end ? [start, end] : [end, start]
      setSelected(new Set(ids.slice(from, to + 1)))
      setSelecting(true)
    }

    const onHover = (event) => {
      if (drag) return
      const replying = Boolean(replyAt(event.clientX, event.clientY))
      root.classList.toggle('is-reply-hot', replying)
      root.classList.toggle('is-select-hot', !replying && Boolean(selectAt(event.clientX, event.clientY, true)))
    }

    const onDown = (event) => {
      if (event.button !== 0) return
      if (event.target.closest('button, a, input, textarea, audio, video')) return
      const replyId = replyAt(event.clientX, event.clientY)
      if (replyId) {
        drag = { kind: 'reply', id: replyId, x: event.clientX, y: event.clientY, fired: false }
        return
      }
      const id = selectAt(event.clientX, event.clientY, true)
      if (!id) return
      event.preventDefault()
      drag = {
        kind: 'select',
        anchor: id,
        y: event.clientY,
        active: false,
        last: id,
        before: new Set(selectedRef.current),
      }
    }

    const onDblClick = (event) => {
      if (event.target.closest('button, a, input, textarea, audio, video')) return
      const id = replyAt(event.clientX, event.clientY)
      if (!id) return
      event.preventDefault()
      startReply(id)
    }

    const onDrag = (event) => {
      if (!drag) return
      if (drag.kind === 'reply') {
        const dx = event.clientX - drag.x
        const dy = event.clientY - drag.y
        if (!drag.fired && dx > 28 && Math.abs(dy) < 42) {
          drag.fired = true
          document.body.classList.add('chat-drag-reply')
          startReply(drag.id)
        }
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) event.preventDefault()
        return
      }
      if (!drag.active && Math.abs(event.clientY - drag.y) < 6) return
      drag.active = true
      document.body.classList.add('chat-drag-select')
      const current = selectAt(event.clientX, event.clientY, false)
      if (current) drag.last = current
      selectRange(drag.anchor, drag.last)
      event.preventDefault()
    }

    const finishSelect = (gesture) => {
      const ids = selectableRef.current
      const start = ids.indexOf(gesture.anchor)
      const end = ids.indexOf(gesture.last)
      if (start < 0 || end < 0) return
      const [from, to] = start < end ? [start, end] : [end, start]
      const range = ids.slice(from, to + 1)
      const same = range.length === gesture.before.size && range.every((id) => gesture.before.has(id))
      if (same) {
        setSelected(new Set())
        setSelecting(false)
        return
      }
      if (range.length === 1 && gesture.before.has(range[0])) {
        const next = new Set(gesture.before)
        next.delete(range[0])
        setSelected(next)
        setSelecting(next.size > 0)
        return
      }
      setSelected(new Set(range))
      setSelecting(true)
    }

    const onUp = () => {
      if (drag?.kind === 'select' && drag.active) finishSelect(drag)
      drag = null
      document.body.classList.remove('chat-drag-select')
      document.body.classList.remove('chat-drag-reply')
      root.classList.remove('is-select-hot')
      root.classList.remove('is-reply-hot')
    }

    root.addEventListener('pointermove', onHover)
    root.addEventListener('pointerdown', onDown)
    root.addEventListener('dblclick', onDblClick)
    window.addEventListener('pointermove', onDrag, { passive: false })
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      root.removeEventListener('pointermove', onHover)
      root.removeEventListener('pointerdown', onDown)
      root.removeEventListener('dblclick', onDblClick)
      window.removeEventListener('pointermove', onDrag)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      document.body.classList.remove('chat-drag-select')
      document.body.classList.remove('chat-drag-reply')
    }
  }, [])

  const askDelete = (ids) => {
    const list = ids.filter(Boolean)
    if (!list.length) return
    setPending(list)
  }

  const confirmDelete = async () => {
    if (!pending?.length) return
    setBusy(true)
    let failed = false
    for (const id of pending) {
      const result = await onDelete(id)
      if (!result?.ok) failed = true
    }
    setBusy(false)
    setPending(null)
    if (failed) {
      showToast(t('chat.deleteFailed'), 'error')
      return
    }
    setSelected(new Set())
    setSelecting(false)
  }

  return (
    <div className="chat-thread-wrap">
      {selecting ? (
        <div className="chat-select-bar">
          <strong>{t('chat.selected').replace('{n}', String(selected.size))}</strong>
          <div>
            <button
              type="button"
              className="btn btn-danger btn-compact"
              disabled={!selected.size}
              onClick={() => askDelete([...selected])}
            >
              {t('chat.delete')}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-compact"
              onClick={() => {
                setSelecting(false)
                setSelected(new Set())
              }}
            >
              {t('owner.dismiss')}
            </button>
          </div>
        </div>
      ) : null}

      <div
        className="chat-thread"
        ref={threadRef}
        onScroll={(event) => {
          const element = event.currentTarget
          const distance = element.scrollHeight - element.scrollTop - element.clientHeight
          nearBottomRef.current = distance < 120
          setShowJump(distance > 240)
        }}
      >
        {!messages.length ? (
          <p className="chat-empty">{emptyLabel}</p>
        ) : (
          rows.map((row) => (
            row.type === 'day' ? (
              <div className="chat-day" key={row.id}>{row.label}</div>
            ) : (
              <ChatMessageBubble
                key={row.id}
                message={row.message}
                isMine={row.message.fromRole === mineRole}
                selecting={selecting}
                selected={selected.has(row.message.id)}
                onStartSelect={(id) => {
                  const next = new Set(selected)
                  if (next.has(id)) next.delete(id)
                  else next.add(id)
                  setSelected(next)
                  setSelecting(next.size > 0)
                }}
                onEdit={onEdit}
                onRequestDelete={askDelete}
                onReact={onReact}
              />
            )
          ))
        )}
      </div>

      {showJump ? (
        <button
          type="button"
          className="chat-jump"
          aria-label={t('chat.scrollDown')}
          onClick={() => threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: 'smooth' })}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 5v14m0 0-6-6m6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      ) : null}

      {pending ? (
        <ModalPortal>
          <div
            className="modal-backdrop confirm-backdrop"
            onClick={() => {
              if (!busy) setPending(null)
            }}
          >
            <div
              className="confirm-dialog"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="chat-delete-title"
              onClick={(event) => event.stopPropagation()}
            >
              <span className="confirm-icon" aria-hidden="true">!</span>
              <h2 id="chat-delete-title">{t('chat.deleteTitle')}</h2>
              <p>
                {pending.length > 1
                  ? t('chat.deleteMany').replace('{n}', String(pending.length))
                  : t('chat.deleteConfirm')}
              </p>
              <div className="confirm-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={() => setPending(null)}
                >
                  {t('owner.dismiss')}
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={busy}
                  onClick={confirmDelete}
                >
                  {t('chat.delete')}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      ) : null}
    </div>
  )
}
