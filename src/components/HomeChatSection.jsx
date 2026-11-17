import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Reveal from './Reveal'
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
    <section className="editorial-cta editorial-cta-chat" aria-labelledby="home-chat-title">
      <div className="editorial-cta-bleed" aria-hidden="true">
        <div className="editorial-cta-orbit" />
      </div>
      <div className="container">
        <Reveal variant="scale" delay={1}>
          <div className="editorial-cta-inner home-chat-head">
            <span className="manifesto-index">{t('home.chatKicker')}</span>
            <h2 id="home-chat-title">
              {isOwner ? t('home.chatOwnerTitle') : t('home.chatTitle')}
            </h2>
            <p className="home-chat-copy">
              {isOwner ? t('home.chatOwnerCopy') : t('home.chatCopy')}
            </p>
            {isOwner ? (
              <div className="inline-actions home-chat-owner-actions">
                <Link to="/owner?tab=chat" className="btn btn-primary">
                  {t('account.messages')}
                </Link>
              </div>
            ) : (
              <div className="home-chat-panel">
                <div className="chat-panel chat-panel-solo home-chat-surface">
                  <div className="chat-panel-head">
                    <div>
                      <strong>{t('chat.withOwner')}</strong>
                      <small>owner</small>
                    </div>
                    <Link to="/messages" className="text-arrow-link home-chat-open-full">
                      {t('home.chatOpenFull')}
                    </Link>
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
            )}
          </div>
        </Reveal>
      </div>
    </section>
  )
}