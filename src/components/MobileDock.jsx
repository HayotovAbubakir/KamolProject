import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useApp } from '../context/useApp'
import ModalPortal from './ModalPortal'

const dockItems = [
  { id: 'home', to: '/', label: 'nav.home', end: true },
  { id: 'projects', to: '/projects', label: 'nav.projects' },
  { id: 'services', to: '/services', label: 'nav.services' },
  { id: 'studio', to: '/studio', label: 'nav.studio' },
]

const moreExact = new Set(['/about', '/faq', '/contact', '/owner', '/purchases', '/saved', '/messages', '/notifications', '/profile', '/settings'])

function DockIcon({ id }) {
  const paths = {
    home: 'M4 10.5 12 4l8 6.5V20H4v-9.5Z',
    projects: 'M4 7h16v12H4V7Zm3-3h10l1 3H6l1-3Z',
    services: 'M12 3 4 7v10l8 4 8-4V7l-8-4Zm0 4v10',
    studio: 'M4 20V9l8-5 8 5v11H4Zm4-3h8',
    more: '',
  }
  if (id === 'more') {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="6" cy="12" r="1.7" fill="currentColor" />
        <circle cx="12" cy="12" r="1.7" fill="currentColor" />
        <circle cx="18" cy="12" r="1.7" fill="currentColor" />
      </svg>
    )
  }
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d={paths[id]}
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export default function MobileDock() {
  const { t, isOwner, isAuthenticated, openAuth, unreadChatCount } = useApp()
  const location = useLocation()
  const [moreOpen, setMoreOpen] = useState(false)

  useEffect(() => {
    document.body.classList.toggle('modal-open', moreOpen)
    return () => document.body.classList.remove('modal-open')
  }, [moreOpen])

  const moreActive =
    moreOpen ||
    moreExact.has(location.pathname) ||
    location.pathname.startsWith('/owner')

  const extraLinks = [
    { to: '/about', label: 'nav.about' },
    { to: '/faq', label: 'nav.faq' },
    isOwner
      ? { to: '/owner', label: 'nav.owner' }
      : isAuthenticated
        ? { to: '/messages', label: 'account.messages' }
        : { to: '/contact', label: 'nav.contact' },
    ...(!isOwner ? [{ to: '/cart', label: 'nav.cart' }] : []),
  ]

  const accountLinks = isAuthenticated
    ? [
        { to: '/profile', label: 'account.profile' },
        { to: '/saved', label: 'account.saved' },
        { to: '/purchases', label: 'account.purchases' },
        { to: isOwner ? '/owner?tab=chat' : '/messages', label: 'account.messages', badge: unreadChatCount },
        { to: '/settings', label: 'account.settings' },
      ]
    : []

  return (
    <>
      <nav className="mobile-dock" aria-label={t('nav.more')}>
        {dockItems.map((item) => (
          <NavLink
            key={item.id}
            to={item.to}
            end={item.end}
            className={({ isActive }) => `mobile-dock-item${isActive && !moreOpen ? ' is-active' : ''}`}
          >
            <DockIcon id={item.id} />
            <span>{t(item.label)}</span>
          </NavLink>
        ))}
        <button
          type="button"
          className={`mobile-dock-item${moreActive ? ' is-active' : ''}`}
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen((open) => !open)}
        >
          <DockIcon id="more" />
          <span>{t('nav.more')}</span>
        </button>
      </nav>

      {moreOpen ? (
        <ModalPortal>
          <div className="mobile-sheet" role="dialog" aria-modal="true" aria-labelledby="mobile-sheet-title">
            <div className="mobile-sheet-head">
              <h2 id="mobile-sheet-title">{t('nav.more')}</h2>
              <button type="button" className="mobile-sheet-close" onClick={() => setMoreOpen(false)} aria-label={t('auth.close')}>
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <path d="M2 2l10 10M12 2 2 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            <div className="mobile-sheet-links">
              {extraLinks.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  className={({ isActive }) => `mobile-sheet-link${isActive ? ' is-active' : ''}`}
                  onClick={() => setMoreOpen(false)}
                >
                  {t(link.label)}
                </NavLink>
              ))}
            </div>
            {accountLinks.length ? (
              <div className="mobile-sheet-links is-account">
                {accountLinks.map((link) => (
                  <NavLink
                    key={link.to}
                    to={link.to}
                    className={({ isActive }) => `mobile-sheet-link${isActive ? ' is-active' : ''}`}
                    onClick={() => setMoreOpen(false)}
                  >
                    <span>{t(link.label)}</span>
                    {link.badge ? <em className="nav-badge">{link.badge}</em> : null}
                  </NavLink>
                ))}
              </div>
            ) : (
              <div className="account-guest-auth">
                <button
                  type="button"
                  className="btn btn-secondary btn-block"
                  onClick={() => {
                    setMoreOpen(false)
                    openAuth('register')
                  }}
                >
                  {t('auth.register')}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-block"
                  onClick={() => {
                    setMoreOpen(false)
                    openAuth('login')
                  }}
                >
                  {t('nav.signIn')}
                </button>
              </div>
            )}
          </div>
        </ModalPortal>
      ) : null}
    </>
  )
}
