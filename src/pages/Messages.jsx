import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Reveal from '../components/Reveal'
import { useApp } from '../context/useApp'

export default function Messages() {
  const {
    isAuthenticated,
    isOwner,
    openAuth,
    t,
    user,
    getThread,
    sendChat,
    openChatThread,
  } = useApp()
  const [draft, setDraft] = useState('')

  useEffect(() => {
    if (user?.id && !isOwner) openChatThread(user.id)
  }, [user?.id, isOwner, openChatThread])

  if (!isAuthenticated) {
    return (
      <div className="container page-hero">
        <Reveal>
          <h1>{t('chat.title')}</h1>
          <p>{t('toast.needAuth')}</p>
          <button type="button" className="btn btn-primary" onClick={() => openAuth('login')}>
            {t('nav.signIn')}
          </button>
        </Reveal>
      </div>
    )
  }

  if (isOwner) {
    return (
      <div className="container page-hero">
        <Reveal>
          <h1>{t('chat.title')}</h1>
          <p>{t('chat.ownerHint')}</p>
          <Link to="/owner" className="btn btn-primary">{t('owner.title')}</Link>
        </Reveal>
      </div>
    )
  }

  const thread = getThread(user.id)

  const onSend = (event) => {
    event.preventDefault()
    if (!draft.trim()) return
    sendChat(draft)
    setDraft('')
  }

  return (
    <div className="container page-hero">
      <Reveal>
        <h1>{t('chat.title')}</h1>
        <p className="section-copy">{t('chat.intro')}</p>
      </Reveal>

      <div className="chat-panel chat-panel-solo">
        <div className="chat-panel-head">
          <strong>{t('chat.withOwner')}</strong>
          <small>owner</small>
        </div>
        <div className="chat-thread">
          {!thread.length ? (
            <p className="chat-empty">{t('chat.empty')}</p>
          ) : (
            thread.map((message) => (
              <div
                key={message.id}
                className={`chat-bubble ${message.fromRole === 'user' ? 'is-mine' : ''}`}
              >
                <p>{message.text}</p>
                <small>{new Date(message.createdAt).toLocaleString()}</small>
              </div>
            ))
          )}
        </div>
        <form className="chat-compose" onSubmit={onSend}>
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t('chat.placeholder')}
          />
          <button type="submit" className="btn btn-primary">
            {t('owner.send')}
          </button>
        </form>
      </div>
    </div>
  )
}
