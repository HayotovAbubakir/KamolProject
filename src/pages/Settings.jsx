import { useState } from 'react'
import { Link } from 'react-router-dom'
import Reveal from '../components/Reveal'
import { languages } from '../i18n/translations'
import { useApp } from '../context/useApp'

const PASSWORD_ERRORS = {
  invalid_password: 'settings.passwordInvalid',
  password_short: 'settings.passwordShort',
  password_weak: 'settings.passwordWeak',
  google_account: 'settings.passwordGoogle',
  rate_limited: 'auth.errorRateLimited',
}

const EMPTY_PASSWORD_FORM = { currentPassword: '', newPassword: '', confirmPassword: '' }

function PasswordForm() {
  const { t, user, changePassword, weakPassword } = useApp()
  const [form, setForm] = useState(EMPTY_PASSWORD_FORM)
  const [error, setError] = useState('')
  const update = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))

  return (
    <form
      className="account-form-card settings-card"
      onSubmit={async (e) => {
        e.preventDefault()
        if (form.newPassword.length < 8) return setError(t('settings.passwordShort'))
        if (form.newPassword !== form.confirmPassword) return setError(t('settings.passwordMismatch'))
        const result = await changePassword(form)
        if (!result?.ok) {
          setError(t(PASSWORD_ERRORS[result?.error] || 'auth.errorValidation'))
          return
        }
        setError('')
        setForm(EMPTY_PASSWORD_FORM)
      }}
    >
      {weakPassword ? <p className="form-error">{t('settings.weakPasswordWarning')}</p> : null}
      <input type="text" autoComplete="username" value={user.login} readOnly hidden />
      <label className="field">
        <span>{t('settings.currentPassword')}</span>
        <input
          type="password"
          autoComplete="current-password"
          value={form.currentPassword}
          onChange={update('currentPassword')}
          required
        />
      </label>
      <div className="field-row">
        <label className="field">
          <span>{t('settings.newPassword')}</span>
          <input
            type="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={200}
            value={form.newPassword}
            onChange={update('newPassword')}
            required
          />
        </label>
        <label className="field">
          <span>{t('settings.confirmPassword')}</span>
          <input
            type="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={200}
            value={form.confirmPassword}
            onChange={update('confirmPassword')}
            required
          />
        </label>
      </div>
      {error ? <p className="form-error">{error}</p> : null}
      <div className="inline-actions">
        <button type="submit" className="btn btn-primary">{t('settings.changePassword')}</button>
      </div>
    </form>
  )
}

export default function Settings() {
  const {
    t,
    theme,
    toggleTheme,
    locale,
    setLocale,
    isAuthenticated,
    isOwner,
    openAuth,
    user,
    logout,
    unreadCount,
    unreadChatCount,
  } = useApp()

  const chatTo = isOwner ? '/owner?tab=chat' : '/messages'
  const displayName = isAuthenticated
    ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.login
    : ''

  return (
    <div className="container page-hero account-page">
      <Reveal>
        <h1>{t('settings.title')}</h1>
      </Reveal>

      {isAuthenticated ? (
        <Reveal>
          <h2 className="settings-heading">{t('settings.sectionAccount')}</h2>
          <div className="account-form-card settings-card">
            <div className="settings-meta">
              {user.publicId ? (
                <div>
                  <span>{t('cart.yourId')}</span>
                  <strong>#{user.publicId}</strong>
                </div>
              ) : null}
              <div>
                <span>{t('auth.login')}</span>
                <strong>{user.login}</strong>
              </div>
              <div>
                <span>{t('settings.name')}</span>
                <strong>{displayName}</strong>
              </div>
              <div>
                <span>{t('auth.phone')}</span>
                <strong>{user.phone || '—'}</strong>
              </div>
              <div>
                <span>{t('settings.role')}</span>
                <strong>{isOwner ? t('account.owner') : t('settings.roleUser')}</strong>
              </div>
            </div>
            <Link className="settings-link" to="/profile">
              <span>{t('profile.title')}</span>
              <small>{t('settings.profileHint')}</small>
            </Link>
          </div>
        </Reveal>
      ) : null}

      {isAuthenticated && user.provider !== 'google' ? (
        <Reveal>
          <h2 className="settings-heading">{t('settings.sectionSecurity')}</h2>
          <PasswordForm />
        </Reveal>
      ) : null}

      <Reveal>
        <h2 className="settings-heading">{t('settings.sectionPrefs')}</h2>
        <div className="account-form-card settings-card">
          <div className="account-setting">
            <div>
              <span>{t('account.appearance')}</span>
              <small>{theme === 'dark' ? t('account.dark') : t('account.light')}</small>
            </div>
            <button
              type="button"
              className={`theme-switch ${theme === 'dark' ? 'is-dark' : ''}`}
              onClick={toggleTheme}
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
                >
                  {language.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Reveal>

      {isAuthenticated ? (
        <Reveal>
          <h2 className="settings-heading">{t('settings.sectionMore')}</h2>
          <div className="account-form-card settings-card">
            {isOwner ? (
              <Link className="settings-link" to="/owner">
                <span>{t('account.owner')}</span>
                <small>{t('settings.ownerHint')}</small>
              </Link>
            ) : null}
            <Link className="settings-link" to={chatTo}>
              <span>{t('account.messages')}</span>
              <small>
                {unreadChatCount
                  ? t('settings.unreadChat').replace('{n}', String(unreadChatCount))
                  : t('settings.chatHint')}
              </small>
            </Link>
            <Link className="settings-link" to="/notifications">
              <span>{t('account.notifications')}</span>
              <small>
                {unreadCount
                  ? t('settings.unreadNotif').replace('{n}', String(unreadCount))
                  : t('settings.notifHint')}
              </small>
            </Link>
            <Link className="settings-link" to="/purchases">
              <span>{t('account.purchases')}</span>
              <small>{t('settings.purchasesHint')}</small>
            </Link>
            <Link className="settings-link" to="/saved">
              <span>{t('account.saved')}</span>
              <small>{t('settings.savedHint')}</small>
            </Link>
            <button type="button" className="btn btn-secondary settings-signout" onClick={logout}>
              {t('account.signOut')}
            </button>
          </div>
        </Reveal>
      ) : (
        <Reveal>
          <button type="button" className="btn btn-primary" onClick={() => openAuth('login')}>
            {t('nav.signIn')}
          </button>
        </Reveal>
      )}
    </div>
  )
}
