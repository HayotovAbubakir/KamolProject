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

function PasswordResetForm() {
  const {
    t,
    user,
    startPasswordReset,
    completePasswordReset,
    showToast,
    logout,
  } = useApp()
  const [open, setOpen] = useState(false)
  const [codeSent, setCodeSent] = useState(false)
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const errorMessage = (codeValue) => {
    const key = {
      code_invalid: 'auth.errorCode',
      code_expired: 'auth.errorCodeExpired',
      password_short: 'settings.passwordShort',
      password_weak: 'settings.passwordWeak',
      rate_limited: 'auth.errorRateLimited',
      sms_not_configured: 'auth.errorSmsNotConfigured',
    }[codeValue]
    return t(key || 'auth.errorValidation')
  }

  const sendCode = async () => {
    setBusy(true)
    setError('')
    const result = await startPasswordReset(user.phone)
    setBusy(false)
    if (!result.ok) {
      setError(errorMessage(result.error))
      return
    }
    setCodeSent(true)
  }

  const resetPassword = async (event) => {
    event.preventDefault()
    if (newPassword.length < 8) {
      setError(t('settings.passwordShort'))
      return
    }
    setBusy(true)
    setError('')
    const result = await completePasswordReset({
      phone: user.phone,
      code,
      newPassword,
    })
    setBusy(false)
    if (!result.ok) {
      setError(errorMessage(result.error))
      return
    }
    setOpen(false)
    setCodeSent(false)
    setCode('')
    setNewPassword('')
    await logout()
    showToast(t('auth.resetDone'))
  }

  return (
    <div className="settings-password-reset">
      {!open ? (
        <button
          type="button"
          className="settings-password-reset-trigger"
          onClick={() => {
            setOpen(true)
            setError('')
          }}
        >
          <span>{t('auth.forgotPassword')}</span>
          <span aria-hidden="true">→</span>
        </button>
      ) : (
        <form
          className="settings-password-reset-form"
          onSubmit={resetPassword}
        >
          <div className="settings-password-reset-copy">
            <strong>{t('auth.resetTitle')}</strong>
            <span>
              {t('settings.passwordResetPhone').replace('{phone}', user.phone || '—')}
            </span>
          </div>
          {!codeSent ? (
            <button type="button" className="btn btn-secondary" onClick={sendCode} disabled={busy}>
              {busy ? t('ui.loading') : t('auth.sendCode')}
            </button>
          ) : (
            <>
              <label className="field">
                <span>{t('auth.verifyPhoneCode')}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d{6}"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  placeholder="123456"
                  required
                />
              </label>
              <label className="field">
                <span>{t('auth.newPassword')}</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={200}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                />
              </label>
              <div className="settings-password-reset-actions">
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? t('ui.loading') : t('auth.resetPassword')}
                </button>
                <button type="button" className="auth-resend-link" onClick={sendCode} disabled={busy}>
                  {t('auth.resendPhoneCode')}
                </button>
              </div>
            </>
          )}
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <button
            type="button"
            className="auth-resend-link"
            onClick={() => {
              setOpen(false)
              setCodeSent(false)
              setCode('')
              setNewPassword('')
              setError('')
            }}
            disabled={busy}
          >
            {t('settings.cancel')}
          </button>
        </form>
      )}
    </div>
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
  } = useApp()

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
              {user.email ? (
                <div>
                  <span>{t('settings.email')}</span>
                  <strong>{user.email}</strong>
                </div>
              ) : null}
              <div>
                <span>{t('settings.name')}</span>
                <strong>{displayName}</strong>
              </div>
              <div>
                <span>{t('auth.phone')}</span>
                <strong>{user.phone || '—'}</strong>
              </div>
              {isOwner ? (
                <div>
                  <span>{t('settings.role')}</span>
                  <strong>{t('account.owner')}</strong>
                </div>
              ) : null}
            </div>
            <Link className="settings-link" to="/profile">
              <span>{t('profile.title')}</span>
              <small>{t('settings.profileHint')}</small>
            </Link>
          </div>
        </Reveal>
      ) : null}

      {isAuthenticated && user.hasPassword ? (
        <Reveal>
          <h2 className="settings-heading">{t('settings.sectionSecurity')}</h2>
          <PasswordForm />
          {user.phoneVerified && user.phone ? <PasswordResetForm /> : null}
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
          <button type="button" className="btn btn-secondary settings-signout" onClick={logout}>
            {t('account.signOut')}
          </button>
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
