import { useEffect, useState } from 'react'
import { useApp } from '../context/useApp'
import Spinner from './Spinner'
import ModalPortal from './ModalPortal'
import PhoneField from './PhoneField'
import { normalizeUzPhone } from '../lib/phone'

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  )
}

const emptyForm = {
  firstName: '',
  lastName: '',
  phone: '',
  email: '',
  login: '',
  password: '',
  code: '',
  phoneCode: '',
}

export default function AuthModal() {
  const {
    authOpen,
    authMode,
    closeAuth,
    switchAuthMode,
    login,
    startRegister,
    completeRegister,
    startPhoneLogin,
    startPhoneVerification,
    loginWithPhone,
    firebaseConfig,
    loginWithGoogle,
    googleEnabled,
    t,
  } = useApp()
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [autofillGuard, setAutofillGuard] = useState(true)
  const [registerStep, setRegisterStep] = useState('details')
  const [loginMethod, setLoginMethod] = useState('password')
  const [phoneLoginStep, setPhoneLoginStep] = useState('phone')
  const [pendingEmail, setPendingEmail] = useState('')
  const [pendingPhone, setPendingPhone] = useState('')

  useEffect(() => {
    if (!authOpen) return undefined
    setForm(emptyForm)
    setError('')
    setAutofillGuard(true)
    setRegisterStep('details')
    setLoginMethod('password')
    setPhoneLoginStep('phone')
    setPendingEmail('')
    setPendingPhone('')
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
    setAutofillGuard(true)
  }

  const releaseAutofill = () => {
    setAutofillGuard(false)
  }

  const setField = (key) => (event) => {
    const value = event.target.value
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const changeMode = (mode) => {
    resetFields()
    setRegisterStep('details')
    setPendingEmail('')
    setPendingPhone('')
    setLoginMethod('password')
    setPhoneLoginStep('phone')
    switchAuthMode(mode)
  }

  const mapRegisterError = (code) => {
    if (code === 'phone') return t('auth.errorPhone')
    if (code === 'phone_code_invalid') return t('auth.errorPhoneCode')
    if (code === 'phone_code_expired') return t('auth.errorCodeExpired')
    if (code === 'phone_auth_setup_required') return t('auth.errorPhoneSetupRequired')
    if (code === 'phone_auth_not_configured') return t('auth.errorPhoneAuthNotConfigured')
    if (code === 'phone_auth_failed') return t('auth.errorPhoneAuth')
    if (code === 'phone_exists') return t('auth.errorPhoneExists')
    if (code === 'phone_verification_required') return t('auth.errorPhoneVerificationRequired')
    if (code === 'invalid_email') return t('auth.errorEmailInvalid')
    if (code === 'invalid_login') return t('auth.errorLoginFormat')
    if (code === 'login_exists') return t('auth.errorLoginExists')
    if (code === 'email_exists') return t('auth.errorEmailExists')
    if (code === 'code_invalid') return t('auth.errorCode')
    if (code === 'code_expired') return t('auth.errorCodeExpired')
    if (code === 'email_not_configured') return t('auth.errorEmailNotConfigured')
    if (code === 'email_send_failed') return t('auth.errorEmailSend')
    if (code === 'rate_limited') return t('auth.errorRateLimited')
    return t('auth.errorValidation')
  }

  const mapPhoneLoginError = (code) => {
    if (code === 'phone') return t('auth.errorPhoneLoginFormat')
    if (code === 'phone_code_invalid') return t('auth.errorPhoneCode')
    if (code === 'phone_code_expired') return t('auth.errorCodeExpired')
    if (code === 'rate_limited') return t('auth.errorPhoneLimit')
    if (code === 'phone_auth_setup_required') return t('auth.errorPhoneSetupRequired')
    if (code === 'invalid_phone_account') return t('auth.errorPhoneAccountNotFound')
    if (code === 'phone_auth_not_configured') return t('auth.errorPhoneAuthNotConfigured')
    if (code === 'phone_auth_failed') return t('auth.errorPhoneAuth')
    return mapRegisterError(code)
  }

  const onClose = () => {
    resetFields()
    closeAuth()
  }

  const resendPhoneLoginCode = async () => {
    setBusy(true)
    setError('')
    const result = await startPhoneLogin(pendingPhone)
    setBusy(false)
    if (!result.ok) setError(mapPhoneLoginError(result.error))
  }

  const editPhoneLoginNumber = () => {
    setPhoneLoginStep('phone')
    setPendingPhone('')
    setForm((prev) => ({ ...prev, phone: '', phoneCode: '' }))
    setError('')
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    if (isLogin) {
      if (loginMethod === 'phone') {
        if (phoneLoginStep === 'phone') {
          const result = await startPhoneLogin(form.phone)
          setBusy(false)
          if (!result.ok) {
            setError(mapPhoneLoginError(result.error))
            return
          }
          const normalizedPhone = normalizeUzPhone(form.phone)
          setPendingPhone(normalizedPhone)
          setPhoneLoginStep('verify')
          setForm((prev) => ({ ...prev, phone: normalizedPhone, phoneCode: '' }))
          return
        }

        const result = await loginWithPhone({
          phone: pendingPhone,
          phoneCode: form.phoneCode,
        })
        setBusy(false)
        if (!result.ok) setError(mapPhoneLoginError(result.error))
        return
      }

      const result = await login({ login: form.login, password: form.password })
      setBusy(false)
      if (!result.ok) {
        if (result.error === 'invalid') setError(t('auth.errorInvalid'))
        else if (result.error === 'rate_limited') setError(t('auth.errorRateLimited'))
        else setError(t('auth.errorValidation'))
      }
      return
    }

    if (registerStep === 'verify') {
      const result = await completeRegister({
        email: pendingEmail,
        code: form.code,
        phoneCode: form.phoneCode,
      })
      setBusy(false)
      if (!result.ok) setError(mapRegisterError(result.error))
      return
    }

    const result = await startRegister(form)
    setBusy(false)
    if (!result.ok) {
      setError(mapRegisterError(result.error))
      return
    }
    setPendingEmail(String(form.email || '').trim().toLowerCase())
    setPendingPhone(form.phone)
    setRegisterStep('verify')
    setForm((prev) => ({ ...prev, code: '', phoneCode: '' }))
  }

  const resendCode = async () => {
    setBusy(true)
    setError('')
    const result = await startRegister(form)
    setBusy(false)
    if (!result.ok) setError(mapRegisterError(result.error))
  }

  const resendRegisterPhoneCode = async () => {
    setBusy(true)
    setError('')
    const result = await startPhoneVerification(pendingPhone, 'auth-phone-recaptcha')
    setBusy(false)
    if (!result.ok) setError(mapRegisterError(result.error))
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
    <ModalPortal>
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
          {isLogin
            ? t('auth.loginSubtitle')
            : registerStep === 'verify'
              ? `${t('auth.verifySubtitle').replace('{email}', pendingEmail)} ${t('auth.phoneNeedsVerification')}`
              : t('auth.registerSubtitle')}
        </p>

        {googleEnabled && (isLogin || registerStep === 'details') ? (
          <>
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
          </>
        ) : null}

        {isLogin ? (
          <div className="auth-login-methods">
            <button
              type="button"
              className="auth-resend-link"
              onClick={() => {
                setLoginMethod(loginMethod === 'password' ? 'phone' : 'password')
                setPhoneLoginStep('phone')
                setForm((prev) => ({ ...prev, phone: '', phoneCode: '' }))
                setError('')
              }}
              disabled={busy}
            >
              {loginMethod === 'password' ? t('auth.phoneLogin') : t('auth.passwordLogin')}
            </button>
          </div>
        ) : null}

        <form className="auth-form" onSubmit={onSubmit} autoComplete={isLogin ? 'off' : 'on'}>
          <input
            type="text"
            name="fake_username"
            autoComplete="username"
            tabIndex={-1}
            aria-hidden="true"
            className="auth-autofill-trap"
          />
          <input
            type="password"
            name="fake_password"
            autoComplete="current-password"
            tabIndex={-1}
            aria-hidden="true"
            className="auth-autofill-trap"
          />
          {!isLogin && registerStep === 'verify' ? (
            <>
              <div className="field">
                <label htmlFor="auth-code">{t('auth.verifyCode')}</label>
                <input
                  id="auth-code"
                  name="code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d{6}"
                  maxLength={6}
                  value={form.code}
                  onChange={setField('code')}
                  placeholder="123456"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="auth-register-phone-code">{t('auth.verifyPhoneCode')}</label>
                <input
                  id="auth-register-phone-code"
                  name="phoneCode"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d{6}"
                  maxLength={6}
                  value={form.phoneCode}
                  onChange={setField('phoneCode')}
                  placeholder="123456"
                  required
                />
              </div>
              <button
                type="button"
                className="auth-resend-link"
                onClick={resendCode}
                disabled={busy}
              >
                {t('auth.resendCode')}
              </button>
              <button
                type="button"
                className="auth-resend-link"
                onClick={resendRegisterPhoneCode}
                disabled={busy}
              >
                {t('auth.resendPhoneCode')}
              </button>
              <button
                type="button"
                className="auth-resend-link"
                onClick={() => {
                  setRegisterStep('details')
                  setError('')
                }}
                disabled={busy}
              >
                {t('auth.backToDetails')}
              </button>
            </>
          ) : null}

          {!isLogin && registerStep === 'details' ? (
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
                <PhoneField
                  id="phone"
                  value={form.phone}
                  required
                  onChange={(phone) => setForm((prev) => ({ ...prev, phone }))}
                />
              </div>
              <div className="field">
                <label htmlFor="auth-email">{t('auth.email')}</label>
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={setField('email')}
                  placeholder="siz@example.com"
                  autoComplete="email"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="auth-username">{t('auth.username')}</label>
                <input
                  id="auth-username"
                  name="kp_login"
                  type="text"
                  value={form.login}
                  onChange={setField('login')}
                  placeholder={t('auth.usernamePlaceholder')}
                  autoComplete="username"
                  required
                  minLength={3}
                  maxLength={32}
                />
              </div>
            </>
          ) : null}

          {isLogin && loginMethod === 'phone' ? (
            phoneLoginStep === 'phone' ? (
              <div className="field">
                <label htmlFor="auth-phone-login">{t('auth.phone')}</label>
                <div className="phone-field">
                  <span className="phone-field-code">
                    <span className="phone-field-flag" aria-hidden="true">🇺🇿</span>
                    <span>+998</span>
                  </span>
                  <input
                    id="auth-phone-login"
                    name="phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    value={form.phone.replace(/\D/g, '').replace(/^998/, '').slice(0, 9)}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        phone: event.target.value.replace(/\D/g, '').replace(/^998/, '').slice(0, 9),
                      }))
                    }
                    placeholder="90 123 45 67"
                    maxLength={9}
                  />
                </div>
              </div>
            ) : (
              <>
                <p className="modal-subtitle">{pendingPhone}</p>
                <div className="field">
                  <label htmlFor="auth-phone-login-code">{t('auth.verifyPhoneCode')}</label>
                  <input
                    id="auth-phone-login-code"
                    name="phoneCode"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="\d{6}"
                    maxLength={6}
                    value={form.phoneCode}
                    onChange={setField('phoneCode')}
                    placeholder="123456"
                    required
                  />
                </div>
                <button
                  type="button"
                  className="auth-resend-link"
                  onClick={resendPhoneLoginCode}
                  disabled={busy}
                >
                  {t('auth.resendCode')}
                </button>
                <button
                  type="button"
                  className="auth-resend-link"
                  onClick={editPhoneLoginNumber}
                  disabled={busy}
                >
                  {t('auth.backToDetails')}
                </button>
              </>
            )
          ) : null}

          {isLogin && loginMethod === 'password' ? (
            <div className="field">
              <label htmlFor="auth-login">{t('auth.login')}</label>
              <input
                id="auth-login"
                name="kp_login"
                type="text"
                value={form.login}
                onChange={setField('login')}
                onFocus={releaseAutofill}
                readOnly={autofillGuard}
                placeholder={t('auth.loginPlaceholder')}
                autoComplete="off"
                required
              />
            </div>
          ) : null}

          {(isLogin && loginMethod === 'password') || (!isLogin && registerStep === 'details') ? (
            <div className="field">
              <label htmlFor="auth-password">{t('auth.password')}</label>
              <input
                id="auth-password"
                name="kp_password"
                type="password"
                value={form.password}
                onChange={setField('password')}
                onFocus={releaseAutofill}
                readOnly={isLogin && autofillGuard}
                placeholder="••••••••"
                autoComplete={isLogin ? 'new-password' : 'new-password'}
                required
                minLength={isLogin ? 4 : 8}
              />
            </div>
          ) : null}

          {error ? <p className="form-error">{error}</p> : null}

          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? (
              <>
                <Spinner />
                {t('ui.loading')}
              </>
            ) : isLogin
              ? loginMethod === 'phone'
                ? phoneLoginStep === 'verify'
                  ? t('auth.phoneVerify')
                  : t('auth.phoneSendCode')
                : t('auth.loginButton')
              : registerStep === 'verify'
                ? t('auth.confirmRegister')
                : t('auth.sendCode')}
          </button>
        </form>
        {firebaseConfig ? <div id="auth-phone-recaptcha" /> : null}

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
    </ModalPortal>
  )
}
