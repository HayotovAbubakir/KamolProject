import { useEffect, useRef, useState } from 'react'
import { useApp } from '../context/useApp'
import { api } from '../lib/api'
import Spinner from './Spinner'
import ModalPortal from './ModalPortal'

function mapCodeError(t, codeName) {
  if (codeName === 'code_expired') return t('auth.errorCodeExpired')
  if (codeName === 'email_not_configured') return t('auth.errorEmailNotConfigured')
  if (codeName === 'email_send_failed') return t('auth.errorEmailSend')
  if (codeName === 'rate_limited') return t('auth.errorRateLimited')
  return t('auth.errorCode')
}

function mapPasswordError(t, codeName) {
  if (codeName === 'password_short') return t('settings.passwordShort')
  if (codeName === 'password_weak') return t('settings.passwordWeak')
  if (codeName === 'rate_limited') return t('auth.errorRateLimited')
  return t('auth.errorValidation')
}

export default function EmailVerifyModal() {
  const { emailPromptOpen, user, locale, t, verifyEmailCode, setAccountPassword, logout } = useApp()
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const sentFor = useRef('')
  const needsPassword = Boolean(user && !user.hasPassword)

  useEffect(() => {
    if (!emailPromptOpen) return undefined
    document.body.classList.add('modal-open')
    return () => document.body.classList.remove('modal-open')
  }, [emailPromptOpen])

  useEffect(() => {
    if (!emailPromptOpen || !user?.id || !user.hasPassword || user.emailVerified) return undefined
    if (sentFor.current === user.id) return undefined
    sentFor.current = user.id
    setCode('')
    setError('')
    setInfo('')
    let cancel = false
    api.sendEmailCode(locale, false).catch((err) => {
      if (cancel) return
      sentFor.current = ''
      setError(mapCodeError(t, err.code))
    })
    return () => {
      cancel = true
    }
  }, [emailPromptOpen, locale, t, user?.id, user?.hasPassword, user?.emailVerified])

  if (!emailPromptOpen || !user) return null

  const onSavePassword = async (event) => {
    event.preventDefault()
    if (password.length < 8) {
      setError(t('settings.passwordShort'))
      return
    }
    if (password !== confirm) {
      setError(t('settings.passwordMismatch'))
      return
    }
    setBusy(true)
    setError('')
    const result = await setAccountPassword(password)
    setBusy(false)
    if (!result?.ok) setError(mapPasswordError(t, result?.error))
    else {
      setPassword('')
      setConfirm('')
    }
  }

  const onSubmit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    const result = await verifyEmailCode(code.trim())
    setBusy(false)
    if (!result?.ok) setError(mapCodeError(t, result?.error))
  }

  const onResend = async () => {
    setBusy(true)
    setError('')
    setInfo('')
    try {
      await api.sendEmailCode(locale, true)
      setInfo(t('auth.codeSent'))
    } catch (err) {
      setError(mapCodeError(t, err.code))
    }
    setBusy(false)
  }

  return (
    <ModalPortal>
      <div className="modal-backdrop profile-complete-backdrop email-verify-backdrop" role="presentation">
        <div
          className="modal-panel profile-complete-panel"
          role="dialog"
          aria-modal="true"
          aria-labelledby="email-verify-title"
        >
          <img className="auth-logo" src="/kamol-project-logo.png" alt="Kamol Project" />
          <h2 id="email-verify-title" className="modal-title">
            {needsPassword ? t('auth.setPasswordTitle') : t('auth.googleVerifyTitle')}
          </h2>
          {needsPassword || error ? null : (
            <p className="modal-subtitle">
              {t('auth.verifySubtitle').replace('{email}', user.email || user.login || '')}
            </p>
          )}

          {needsPassword ? (
            <form className="auth-form" onSubmit={onSavePassword}>
              <div className="field">
                <label htmlFor="google-password">{t('auth.password')}</label>
                <input
                  id="google-password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={200}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="google-password-confirm">{t('settings.confirmPassword')}</label>
                <input
                  id="google-password-confirm"
                  name="confirm"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={200}
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  required
                />
              </div>
              {error ? <p className="form-error">{error}</p> : null}
              <button type="submit" className="btn btn-primary btn-block" disabled={busy || password.length < 8}>
                {busy ? (
                  <>
                    <Spinner />
                    {t('ui.loading')}
                  </>
                ) : (
                  t('auth.savePassword')
                )}
              </button>
            </form>
          ) : (
          <form className="auth-form" onSubmit={onSubmit}>
            <div className="field">
              <label htmlFor="google-email-code">{t('auth.verifyCode')}</label>
              <input
                id="google-email-code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                required
              />
            </div>

            {error ? <p className="form-error">{error}</p> : null}
            {info ? <p className="form-note">{info}</p> : null}

            <button type="submit" className="btn btn-primary btn-block" disabled={busy || code.length !== 6}>
              {busy ? (
                <>
                  <Spinner />
                  {t('ui.loading')}
                </>
              ) : (
                t('auth.confirmRegister')
              )}
            </button>
            <button type="button" className="btn btn-secondary btn-block" onClick={onResend} disabled={busy}>
              {t('auth.resendCode')}
            </button>
          </form>
          )}
          <p className="auth-switch">
            <button type="button" onClick={() => logout()} disabled={busy}>
              {t('auth.leaveAccount')}
            </button>
          </p>
        </div>
      </div>
    </ModalPortal>
  )
}
