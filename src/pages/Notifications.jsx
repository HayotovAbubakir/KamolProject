import Reveal from '../components/Reveal'
import { useApp } from '../context/useApp'

export default function Notifications() {
  const {
    notifications,
    markNotificationsRead,
    t,
    isAuthenticated,
    openAuth,
  } = useApp()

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
          {notifications.length ? (
            <button type="button" className="btn btn-secondary" onClick={markNotificationsRead}>
              {t('notif.markRead')}
            </button>
          ) : null}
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
              <article className={`notif-item ${item.read ? '' : 'is-unread'}`}>
                <strong>{item.title}</strong>
                <p>{item.body}</p>
                <small>{new Date(item.createdAt).toLocaleString()}</small>
              </article>
            </Reveal>
          ))}
        </div>
      )}
    </div>
  )
}
