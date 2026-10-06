import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import Reveal from '../components/Reveal'
import ChatThread from '../components/ChatThread'
import ChatCompose from '../components/ChatCompose'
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
    editChatMessage,
    deleteChatMessage,
    reactChatMessage,
    openChatThread,
  } = useApp()

  useEffect(() => {
    if (user?.id && !isOwner) openChatThread(user.id)
  }, [user?.id, isOwner, openChatThread])

  useEffect(() => {
    if (!user?.id || isOwner) return undefined
    const timer = window.setInterval(() => openChatThread(user.id), 8000)
    return () => window.clearInterval(timer)
  }, [user?.id, isOwner, openChatThread])

  const thread = user?.id && !isOwner ? getThread(user.id) : []
  const [reply, setReply] = useState(null)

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

  if (isOwner) return <Navigate to="/owner?tab=chat" replace />

  return (
    <div className="container page-hero chat-page">
      <Reveal>
        <h1>{t('chat.title')}</h1>
      </Reveal>

      <div className="chat-panel chat-panel-solo">
        <div className="chat-panel-head">
          <strong>{t('chat.withOwner')}</strong>
          <small>owner</small>
        </div>
        <ChatThread
          messages={thread}
          mineRole="user"
          emptyLabel={t('chat.empty')}
          onEdit={(id, text) => editChatMessage(id, text, user.id)}
          onDelete={(id) => deleteChatMessage(id, user.id)}
          onReact={(id, emoji) => reactChatMessage(id, emoji, user.id)}
          onReply={setReply}
        />
        <ChatCompose
          placeholder={t('chat.placeholder')}
          t={t}
          reply={reply}
          onCancelReply={() => setReply(null)}
          onSend={async (payload) => {
            const result = await sendChat({ ...payload, reply }, user.id)
            if (result?.ok) setReply(null)
            return result
          }}
        />
      </div>
    </div>
  )
}
