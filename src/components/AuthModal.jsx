import { useEffect, useState } from 'react'
import { useApp } from '../context/useApp'
import Spinner from './Spinner'

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M9 7.2v3.5h4.9c-.2 1.2-1.5 3.5-4.9 3.5A5.6 5.6 0 1 1 9 3.4c1.6 0 2.7.7 3.3 1.3l2.2-2.2A9 9 0 1 0 9 18c5.2 0 8.7-3.6 8.7-8.7 0-.6-.1-1-.2-1.5H9z"
      />
    </svg>
  )
}

const emptyForm = {
  firstName: '',
  lastName: '',
  phone: '',
  login: '',
  password: '',
}

export default function AuthModal() {
  const {
    authOpen,
    authMode,
    closeAuth,
    switchAuthMode,
    login,
    register,
    loginWithGoogle,
    t,
  } = useApp()
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!authOpen) return undefined
    document.body.classList.add('modal-open')
    const onKey = (e) => {
      if (e.key === 'Escape') closeAuth()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.classList.remove('modal-open')
      window.removeEventListener('keydown', onKey)
    }
  }, [authOpen, closeAuth])

  if (!authOpen) return null

  const isLogin = authMode === 'login'

  const resetFields = () => {
    setError('')
    setForm(emptyForm)
  }

  const setField = (key) => (event) => {
    setForm((prev) => ({ ...prev, [key]: event.target.value }))
  }

  const changeMode = (mode) => {
    resetFields()
    switchAuthMode(mode)
  }

  const onClose = () => {
    resetFields()
    closeAuth()
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const result = isLogin
      ? await login({ login: form.login, password: form.password })
      : await register(form)
    setBusy(false)
    if (!result.ok) {
      if (result.error === 'exists') setError(t('auth.errorExists'))
      else if (result.error === 'invalid') setError(t('auth.errorInvalid'))
      else setError(t('auth.errorValidation'))
    }
  }

  const onGoogle = async () => {
    setBusy(true)
    setError('')
    const result = await loginWithGoogle()
    setBusy(false)
    if (!result?.ok) {
      if (result?.error === 'missing_client_id') setError(t('auth.googleNeedSetup'))
      else if (result?.error === 'cancelled') setError(t('auth.googleCancelled'))
      else if (result?.error === 'gis_load') setError(t('auth.googleLoadFail'))
      else setError(t('auth.googleFail'))
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className={`modal-panel ${isLogin ? 'is-login' : 'is-register'}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
      >
        <button type="button" className="modal-close" onClick={onClose} aria-label={t('auth.close')}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
            <path d="M2 2l10 10M12 2 2 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>

        <img className="auth-logo" src="/kamol-project-logo.png" alt="Kamol Project" />
        <h2 id="auth-title" className="modal-title">
          {isLogin ? t('auth.welcome') : t('auth.create')}
        </h2>
        <p className="modal-subtitle">
          {isLogin ? t('auth.loginSubtitle') : t('auth.registerSubtitle')}
        </p>

        <button
          type="button"
          className="btn-google auth-google-top"
          onClick={onGoogle}
          disabled={busy}
        >
          {busy ? <Spinner /> : <GoogleIcon />}
          {busy ? t('ui.loading') : t('auth.google')}
        </button>

        <div className="auth-divider">{t('auth.or')}</div>

        <form className="auth-form" onSubmit={onSubmit}>
          {!isLogin ? (
            <>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="firstName">{t('auth.firstName')}</label>
                  <input
                    id="firstName"
                    name="firstName"
                    type="text"
                    value={form.firstName}
                    onChange={setField('firstName')}
                    autoComplete="given-name"
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="lastName">{t('auth.lastName')}</label>
                  <input
                    id="lastName"
                    name="lastName"
                    type="text"
                    value={form.lastName}
                    onChange={setField('lastName')}
                    autoComplete="family-name"
                    required
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="phone">{t('auth.phone')}</label>
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  value={form.phone}
                  onChange={setField('phone')}
                  placeholder="+998 91 201 71 74"
                  autoComplete="tel"
                  required
                />
              </div>
            </>
          ) : null}

          <div className="field">
            <label htmlFor="login">{t('auth.login')}</label>
            <input
              id="login"
              name="login"
              type="text"
              value={form.login}
              onChange={setField('login')}
              placeholder={t('auth.loginPlaceholder')}
              autoComplete="username"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="password">{t('auth.password')}</label>
            <input
              id="password"
              name="password"
              type="password"
              value={form.password}
              onChange={setField('password')}
              placeholder="••••••••"
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              required
              minLength={isLogin ? 4 : 8}
            />
          </div>

          {error ? <p className="form-error">{error}</p> : null}

          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? (
              <>
                <Spinner />
                {t('ui.loading')}
              </>
            ) : isLogin ? t('auth.loginButton') : t('auth.registerButton')}
          </button>
        </form>

        <p className="auth-switch">
          {isLogin ? t('auth.new') : t('auth.already')}
          <button
            type="button"
            onClick={() => changeMode(isLogin ? 'register' : 'login')}
            disabled={busy}
          >
            {isLogin ? t('auth.register') : t('auth.loginButton')}
          </button>
        </p>
      </div>
    </div>
  )
}
