import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import Reveal from '../components/Reveal'
import { useApp } from '../context/useApp'

function notificationHref(item) {
  if (item.link && String(item.link).startsWith('/')) return item.link
  if (item.chatUserId) {
    return `/owner?tab=chat&user=${encodeURIComponent(item.chatUserId)}`
  }

  const title = String(item.title || '').toLocaleLowerCase()
  if (
    title.includes('лойиҳа берилди') ||
    title.includes('loyiha berildi') ||
    title.includes('тўлов муваффақиятли') ||
    title.includes('to‘lov muvaffaqiyatli') ||
    title.includes('purchases ready') ||
    title.includes('purchase complete')
  ) {
    return '/purchases'
  }
  return ''
}

export default function Notifications() {
  const {
    notifications,
    markNotificationsRead,
    t,
    isAuthenticated,
    openAuth,
  } = useApp()

  useEffect(() => {
    if (!isAuthenticated || !notifications.some((item) => !item.read)) return undefined
    const timer = window.setTimeout(markNotificationsRead, 0)
    return () => window.clearTimeout(timer)
  }, [isAuthenticated, markNotificationsRead, notifications])

  if (!isAuthenticated) {
    return (
      <div className="container page-hero">
        <Reveal>
          <h1>{t('notif.title')}</h1>
          <p>{t('toast.needAuth')}</p>
          <button type="button" className="btn btn-primary" onClick={() => openAuth('login')}>
            {t('nav.signIn')}
          </button>
        </Reveal>
      </div>
    )
  }

  return (
    <div className="container page-hero account-page">
      <Reveal>
        <div className="projects-title-row">
          <h1>{t('notif.title')}</h1>
        </div>
      </Reveal>

      {!notifications.length ? (
        <Reveal>
          <div className="project-empty-state">{t('notif.empty')}</div>
        </Reveal>
      ) : (
        <div className="notif-list">
          {notifications.map((item) => (
            <Reveal key={item.id}>
              {notificationHref(item) ? (
                <Link
                  to={notificationHref(item)}
                  className={`notif-item notif-item-link ${item.read ? '' : 'is-unread'}`}
                >
                  <strong>{item.title}</strong>
                  <p>{item.body}</p>
                  <small>{new Date(item.createdAt).toLocaleString()}</small>
                  <span className="notif-item-action">
                    {item.link?.includes('/projects/')
                      ? t('chat.openFiles')
                      : item.link === '/owner/sales'
                      ? t('sales.open')
                      : item.chatUserId || item.link === '/messages'
                        ? t('chat.title')
                        : t('purchases.openPurchases')}
                  </span>
                </Link>
              ) : (
                <article className={`notif-item ${item.read ? '' : 'is-unread'}`}>
                  <strong>{item.title}</strong>
                  <p>{item.body}</p>
                  <small>{new Date(item.createdAt).toLocaleString()}</small>
                </article>
              )}
            </Reveal>
          ))}
        </div>
      )}
    </div>
  )
}
