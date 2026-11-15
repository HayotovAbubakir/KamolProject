import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { languages } from '../i18n/translations'
import { useApp } from '../context/useApp'

function MenuIcon({ type }) {
  const paths = {
    profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm7 8a7 7 0 0 0-14 0',
    saved: 'M6 4h12v16l-6-4-6 4V4Z',
    purchases: 'M4 7h16v12H4V7Zm3-3h10l1 3H6l1-3Z',
    bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',
    chat: 'M4 5h16v11H8l-4 3V5Z',
    settings: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm7-3.5 2-1-2-3-2 .2-1.4-1.4.2-2L12 3 9.2 5l.2 2L8 8.2 6 8 4 11l2 1-2 1 2 3 2-.2 1.4 1.4-.2 2L12 21l2.8-1.8-.2-2 1.4-1.4 2 .2 2-3-1-1Z',
  }

  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d={paths[type]}
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export default function AccountMenu() {
  const {
    locale,
    setLocale,
    theme,
    toggleTheme,
    openAuth,
    t,
    user,
    isAuthenticated,
    userInitials,
    logout,
    savedIds,
    unreadChatCount,
    isOwner,
  } = useApp()
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const closeOutside = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  const displayName = isAuthenticated
    ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.login
    : t('account.guest')

  const face = (
    <>
      <span className="account-avatar">
        {user?.picture ? (
          <img src={user.picture} alt="" referrerPolicy="no-referrer" />
        ) : (
          userInitials
        )}
      </span>
      <span className="account-trigger-label">
        {isAuthenticated ? displayName.split(' ')[0] : t('nav.signIn')}
      </span>
    </>
  )

  return (
    <div className="account-menu-root" ref={rootRef}>
      <button
        type="button"
        className={`account-trigger ${open ? 'is-open' : ''}`}
        aria-label={isAuthenticated ? t('nav.account') : t('nav.signIn')}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="account-trigger-main">{face}</span>
        <span className="account-trigger-chevron" aria-hidden="true">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="m3 4.5 3 3 3-3" stroke="currentColor" strokeWidth="1.4" />
          </svg>
        </span>
      </button>

      {open ? (
        <div className="account-popover">
          {isAuthenticated ? (
          <Link to="/profile" className="account-head" onClick={() => setOpen(false)}>
            <span className="account-avatar large">
              {user?.picture ? (
                <img src={user.picture} alt="" referrerPolicy="no-referrer" />
              ) : (
                userInitials
              )}
            </span>
            <div>
              <strong>{displayName}</strong>
              <small>
                {user.publicId ? `ID #${user.publicId} · ` : ''}
                {user.login}
              </small>
            </div>
          </Link>
          ) : (
            <div className="account-guest-auth">
              <button
                type="button"
                className="btn btn-secondary btn-block"
                onClick={() => {
                  setOpen(false)
                  openAuth('register')
                }}
              >
                {t('auth.register')}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-block"
                onClick={() => {
                  setOpen(false)
                  openAuth('login')
                }}
              >
                {t('nav.signIn')}
              </button>
            </div>
          )}

          {isAuthenticated ? (
          <div className="account-links">
            {isOwner ? (
              <Link to="/owner" onClick={() => setOpen(false)}>
                <MenuIcon type="settings" />
                {t('account.owner')}
              </Link>
            ) : null}
            {isOwner ? (
              <Link to="/owner/sales" onClick={() => setOpen(false)}>
                <MenuIcon type="purchases" />
                {t('sales.title')}
              </Link>
            ) : null}
            <Link to={isOwner ? '/owner?tab=chat' : '/messages'} onClick={() => setOpen(false)}>
              <MenuIcon type="chat" />
              {t('account.messages')}
              {unreadChatCount ? <em>{unreadChatCount}</em> : null}
            </Link>
            <Link to="/profile" onClick={() => setOpen(false)}>
              <MenuIcon type="profile" />
              {t('account.profile')}
            </Link>
            <Link to="/saved" onClick={() => setOpen(false)}>
              <MenuIcon type="saved" />
              {t('account.saved')}
              {savedIds.length ? <em>{savedIds.length}</em> : null}
            </Link>
            {!isOwner ? (
              <Link to="/purchases" onClick={() => setOpen(false)}>
                <MenuIcon type="purchases" />
                {t('account.purchases')}
              </Link>
            ) : null}
            <Link to="/settings" onClick={() => setOpen(false)}>
              <MenuIcon type="settings" />
              {t('account.settings')}
            </Link>
          </div>
          ) : null}

          <div className="account-setting">
            <div>
              <span>{t('account.appearance')}</span>
              <small>{theme === 'dark' ? t('account.dark') : t('account.light')}</small>
            </div>
            <button
              type="button"
              className={`theme-switch ${theme === 'dark' ? 'is-dark' : ''}`}
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t('account.light') : t('account.dark')}
            >
              <span />
            </button>
          </div>

          <div className="account-language">
            <span>{t('account.language')}</span>
            <div>
              {languages.map((language) => (
                <button
                  type="button"
                  key={language.code}
                  className={locale === language.code ? 'is-active' : ''}
                  onClick={() => setLocale(language.code)}
                  title={language.name}
                >
                  {language.label}
                </button>
              ))}
            </div>
          </div>

          {isAuthenticated ? (
          <button
            type="button"
            className="account-signout"
            onClick={() => {
              logout()
              setOpen(false)
            }}
          >
            {t('account.signOut')}
          </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
