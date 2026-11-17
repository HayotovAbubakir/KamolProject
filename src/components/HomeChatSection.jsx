import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ChatThread from './ChatThread'
import ChatCompose from './ChatCompose'
import { useApp } from '../context/useApp'

export default function HomeChatSection() {
  const {
    t,
    user,
    isOwner,
    getThread,
    sendChat,
    editChatMessage,
    deleteChatMessage,
    reactChatMessage,
    openChatThread,
  } = useApp()
  const [reply, setReply] = useState(null)

  useEffect(() => {
    if (user?.id && !isOwner) openChatThread(user.id)
  }, [user?.id, isOwner, openChatThread])

  useEffect(() => {
    if (!user?.id || isOwner) return undefined
    const timer = window.setInterval(() => openChatThread(user.id), 10000)
    return () => window.clearInterval(timer)
  }, [user?.id, isOwner, openChatThread])

  const thread = user?.id && !isOwner ? getThread(user.id) : []

  return (
    <section className="home-close" aria-labelledby="home-chat-title">
      <div className="container">
        <article className="home-close-card is-chat">
          <div className="home-close-copy">
            <span className="section-kicker">{t('home.chatKicker')}</span>
            <h2 id="home-chat-title">
              {isOwner ? t('home.chatOwnerTitle') : t('home.chatTitle')}
            </h2>
            {isOwner ? (
              <Link to="/owner?tab=chat" className="btn btn-primary home-close-owner-link">
                {t('account.messages')}
              </Link>
            ) : (
              <Link to="/messages" className="text-arrow-link home-chat-open-full">
                {t('home.chatOpenFull')}
              </Link>
            )}
          </div>
          {!isOwner ? (
            <div className="chat-panel chat-panel-solo home-chat-surface">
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
          ) : null}
        </article>
      </div>
    </section>
  )
}