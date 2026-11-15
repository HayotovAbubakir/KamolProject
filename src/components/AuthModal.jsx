import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../context/useApp'
import Spinner from './Spinner'
import ModalPortal from './ModalPortal'
import PhoneField from './PhoneField'
import SuggestField from './SuggestField'
import {
  browserCountryHint,
  countryLabel,
  isUzbekCountry,
  listCountryOptions,
} from '../lib/countries'
import { phoneAuthErrorMessage } from '../lib/firebasePhoneAuth'
import { smsErrorMessage } from '../lib/smsErrorMessage'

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
  country: '',
  email: '',
  login: '',
  password: '',
  code: '',
  phoneCode: '',
}

function maskPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '')
  if (digits.length < 4) return phone
  return `+998 ** *** **${digits.slice(-2)}`
}

export default function AuthModal() {
  const {
    authOpen,
    authMode,
    closeAuth,
    switchAuthMode,
    login,
    startPasswordReset,
    completePasswordReset,
    startPhoneLogin,
    loginWithPhone,
    startRegister,
    completeRegister,
    loginWithGoogle,
    googleEnabled,
    detectedCountry,
    locale,
    t,
    showToast,
  } = useApp()
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [autofillGuard, setAutofillGuard] = useState(true)
  const [registerStep, setRegisterStep] = useState('details')
  const [pendingEmail, setPendingEmail] = useState('')
  const [pendingPhone, setPendingPhone] = useState('')
  const [registerVerifyPhone, setRegisterVerifyPhone] = useState(false)
  const [resetStep, setResetStep] = useState('closed')
  const [resetPhone, setResetPhone] = useState('')
  const [resetCode, setResetCode] = useState('')
  const [resetPassword, setResetPassword] = useState('')
  const [phoneLoginStep, setPhoneLoginStep] = useState('closed')
  const [phoneLoginPhone, setPhoneLoginPhone] = useState('')
  const [phoneLoginCode, setPhoneLoginCode] = useState('')
  const countries = useMemo(() => listCountryOptions(locale), [locale])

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
  const isReset = isLogin && resetStep !== 'closed'
  const isPhoneLogin = isLogin && phoneLoginStep !== 'closed'
  const requiresPhone = isUzbekCountry(detectedCountry || form.country)
  const canUseUzbekSms = isUzbekCountry(detectedCountry || browserCountryHint())
  const registerPayload = {
    ...form,
    country: detectedCountry || form.country,
    phone: isUzbekCountry(detectedCountry || form.country) ? form.phone : '',
  }

  const resetFields = () => {
    setError('')
    setForm({ ...emptyForm, country: detectedCountry || browserCountryHint() })
    setAutofillGuard(true)
    setResetStep('closed')
    setResetPhone('')
    setResetCode('')
    setResetPassword('')
    setPhoneLoginStep('closed')
    setPhoneLoginPhone('')
    setPhoneLoginCode('')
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
    setRegisterVerifyPhone(false)
    setResetStep('closed')
    setPhoneLoginStep('closed')
    switchAuthMode(mode)
  }

  const mapRegisterError = (code) => {
    const phoneError = phoneAuthErrorMessage(code, t)
    if (phoneError) return phoneError
    if (code === 'phone') return t('auth.errorPhone')
    if (code === 'phone_country_not_supported') return t('auth.errorPhoneCountryNotSupported')
    if (code === 'country_required') return t('auth.errorCountryRequired')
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
    const smsError = smsErrorMessage(code, t)
    if (smsError) return smsError
    if (code === 'invalid_phone_account') return t('auth.errorPhoneAccountNotFound')
    if (code === 'rate_limited') return t('auth.errorRateLimited')
    if (code === 'service_unavailable') return t('auth.errorServiceUnavailable')
    return t('auth.errorValidation')
  }

  const onClose = () => {
    resetFields()
    closeAuth()
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    if (isPhoneLogin) {
      if (phoneLoginStep === 'phone') {
        const result = await startPhoneLogin(phoneLoginPhone)
        setBusy(false)
        if (!result.ok) {
          setError(mapRegisterError(result.error))
          return
        }
        setPhoneLoginStep('verify')
        return
      }

      const result = await loginWithPhone({ phone: phoneLoginPhone, code: phoneLoginCode })
      setBusy(false)
      if (!result.ok) setError(mapRegisterError(result.error))
      return
    }

    if (isReset) {
      if (resetStep === 'phone') {
        const result = await startPasswordReset(resetPhone)
        setBusy(false)
        if (!result.ok) {
          setError(mapRegisterError(result.error))
          return
        }
        setResetStep('verify')
        return
      }

      const result = await completePasswordReset({
        phone: resetPhone,
        code: resetCode,
        newPassword: resetPassword,
      })
      setBusy(false)
      if (!result.ok) {
        setError(
          result.error === 'password_short'
            ? t('auth.errorValidation')
            : result.error === 'password_weak'
              ? t('settings.passwordWeak')
              : mapRegisterError(result.error),
        )
        return
      }
      setResetStep('closed')
      setResetPhone('')
      setResetCode('')
      setResetPassword('')
      showToast(t('auth.resetDone'))
      return
    }

    if (isLogin) {
      const result = await login({ login: form.login, password: form.password })
      setBusy(false)
      if (!result.ok) {
        if (result.error === 'invalid') setError(t('auth.errorInvalid'))
        else if (result.error === 'owner_password_rotation_required') {
          setError(t('auth.errorOwnerPasswordRotation'))
        }
        else if (result.error === 'rate_limited') setError(t('auth.errorRateLimited'))
        else if (result.error === 'service_unavailable') {
          setError(t('auth.errorServiceUnavailable'))
        }
        else setError(t('auth.errorValidation'))
      }
      return
    }

    if (registerStep === 'verify') {
      const result = await completeRegister({
        email: pendingEmail,
        code: registerVerifyPhone ? '' : form.code,
        phoneCode: form.phoneCode,
      })
      setBusy(false)
      if (!result.ok) setError(mapRegisterError(result.error))
      return
    }

    const result = await startRegister(registerPayload)
    setBusy(false)
    if (!result.ok) {
      setError(mapRegisterError(result.error))
      return
    }
    setPendingEmail(String(result.email || form.email || '').trim().toLowerCase())
    setPendingPhone(registerPayload.phone)
    setRegisterVerifyPhone(Boolean(result.verifyPhone))
    setRegisterStep('verify')
    setForm((prev) => ({ ...prev, code: '', phoneCode: '' }))
  }

  const resendCode = async () => {
    setBusy(true)
    setError('')
    const result = await startRegister(registerPayload)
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
        className={[
          'modal-panel',
          isLogin ? 'is-login' : 'is-register',
          isPhoneLogin ? 'is-phone-login' : '',
          isPhoneLogin && phoneLoginStep === 'verify' ? 'is-phone-verify' : '',
        ].filter(Boolean).join(' ')}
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
        {!isReset && !isPhoneLogin ? (
          <div className="auth-tabs" role="tablist" aria-label={t('auth.welcome')}>
            <button
              type="button"
              role="tab"
              aria-selected={isLogin}
              className={isLogin ? 'is-active' : ''}
              onClick={() => changeMode('login')}
              disabled={busy}
            >
              {t('auth.loginButton')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={!isLogin}
              className={!isLogin ? 'is-active' : ''}
              onClick={() => changeMode('register')}
              disabled={busy}
            >
              {t('auth.register')}
            </button>
          </div>
        ) : null}
        <h2 id="auth-title" className="modal-title">
          {isReset
            ? t('auth.resetTitle')
            : isPhoneLogin
              ? t('auth.phoneLogin')
              : isLogin ? t('auth.welcome') : t('auth.create')}
        </h2>
        {!isPhoneLogin ? (
          <p className="modal-subtitle">
          {isReset
            ? resetStep === 'phone'
              ? t('auth.resetSubtitle')
              : t('auth.resetCodeSubtitle')
            : isLogin
            ? t('auth.loginSubtitle')
            : registerStep === 'verify'
                ? registerVerifyPhone
                  ? t('auth.verifyPhoneSubtitle').replace('{phone}', maskPhone(pendingPhone))
                  : t('auth.verifySubtitle').replace('{email}', pendingEmail)
              : requiresPhone
                ? t('auth.registerSubtitleUz')
                : t('auth.registerSubtitleAbroad')}
          </p>
        ) : phoneLoginStep === 'verify' ? (
          <p className="modal-subtitle auth-phone-code-info" aria-live="polite">
            {t('auth.phoneCodeInfo').replace('{phone}', maskPhone(phoneLoginPhone))}
          </p>
        ) : null}

        {!isReset && !isPhoneLogin && googleEnabled && (isLogin || registerStep === 'details') ? (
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
          {(isReset && resetStep === 'phone') || (isPhoneLogin && phoneLoginStep === 'phone') ? (
            <div className="field">
              <label htmlFor={isReset ? 'reset-phone' : 'login-phone'}>{t('auth.phone')}</label>
              <PhoneField
                id={isReset ? 'reset-phone' : 'login-phone'}
                value={isReset ? resetPhone : phoneLoginPhone}
                required
                defaultCountryId="UZ"
                countryLocked
                onChange={isReset ? setResetPhone : setPhoneLoginPhone}
              />
            </div>
          ) : null}
          {isPhoneLogin && phoneLoginStep === 'verify' ? (
            <div className="field auth-phone-code-field">
              <label htmlFor="phone-login-code">{t('auth.verifyPhoneCode')}</label>
              <input
                id="phone-login-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                value={phoneLoginCode}
                onChange={(event) => setPhoneLoginCode(event.target.value)}
                placeholder="123456"
                required
              />
              <div className="auth-phone-code-actions">
                <button
                  type="button"
                  className="auth-phone-code-resend"
                  onClick={async () => {
                    setBusy(true)
                    setError('')
                    const result = await startPhoneLogin(phoneLoginPhone)
                    setBusy(false)
                    if (!result.ok) setError(mapRegisterError(result.error))
                  }}
                  disabled={busy}
                >
                  {t('auth.resendPhoneCode')}
                </button>
                <button
                  type="button"
                  className="auth-phone-code-change"
                  onClick={() => {
                    setError('')
                    setPhoneLoginCode('')
                    setPhoneLoginStep('phone')
                  }}
                  disabled={busy}
                >
                  {t('auth.changePhone')}
                </button>
              </div>
            </div>
          ) : null}
          {isReset && resetStep === 'verify' ? (
            <>
              <div className="field">
                <label htmlFor="reset-code">{t('auth.verifyPhoneCode')}</label>
                <input
                  id="reset-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d{6}"
                  maxLength={6}
                  value={resetCode}
                  onChange={(event) => setResetCode(event.target.value)}
                  placeholder="123456"
                  required
                />
                <button
                  type="button"
                  className="auth-resend-link"
                  onClick={async () => {
                    setBusy(true)
                    setError('')
                    const result = await startPasswordReset(resetPhone)
                    setBusy(false)
                    if (!result.ok) setError(mapRegisterError(result.error))
                  }}
                  disabled={busy}
                >
                  {t('auth.resendPhoneCode')}
                </button>
              </div>
              <div className="field">
                <label htmlFor="reset-password">{t('auth.newPassword')}</label>
                <input
                  id="reset-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={200}
                  value={resetPassword}
                  onChange={(event) => setResetPassword(event.target.value)}
                  required
                />
              </div>
            </>
          ) : null}

          {!isReset && !isLogin && registerStep === 'verify' ? (
            <>
              {registerVerifyPhone ? (
                <div className="field auth-phone-code-field">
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
              ) : (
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
              )}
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

          {!isReset && !isLogin && registerStep === 'details' ? (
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
              <label className="field">
                <span>{t('profile.country')}</span>
                {detectedCountry ? (
                  <input value={countryLabel(detectedCountry, locale)} readOnly aria-readonly="true" />
                ) : (
                  <SuggestField
                    value={form.country}
                    options={countries}
                    placeholder={t('profile.countryPlaceholder')}
                    required
                    onChange={(country) => setForm((prev) => ({
                      ...prev,
                      country,
                      phone: '',
                      phoneCode: '',
                    }))}
                  />
                )}
              </label>
              {requiresPhone ? (
                <div className="field">
                  <label htmlFor="phone">{t('auth.phone')}</label>
                  <PhoneField
                    id="phone"
                    value={form.phone}
                    required
                    defaultCountryId="UZ"
                    countryLocked
                    onChange={(phone) => setForm((prev) => ({ ...prev, phone }))}
                  />
                </div>
              ) : null}
              {!requiresPhone ? (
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
              ) : null}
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

          {!isReset && !isPhoneLogin && isLogin ? (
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

          {!isReset && !isPhoneLogin && (isLogin || (!isLogin && registerStep === 'details')) ? (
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
          {isLogin && !isReset && !isPhoneLogin && canUseUzbekSms ? (
            <button
              type="button"
              className="auth-resend-link auth-forgot-link"
              onClick={() => {
                setError('')
                setResetStep('phone')
              }}
              disabled={busy}
            >
              {t('auth.forgotPassword')}
            </button>
          ) : null}
          {!isReset && !isPhoneLogin && isLogin && canUseUzbekSms ? (
            <button
              type="button"
              className="auth-phone-login-trigger"
              onClick={() => {
                setError('')
                setPhoneLoginStep('phone')
              }}
              disabled={busy}
            >
              <span className="auth-phone-login-icon" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                  <rect
                    x="6.5"
                    y="2.75"
                    width="11"
                    height="18.5"
                    rx="2.5"
                    stroke="currentColor"
                    strokeWidth="1.7"
                  />
                  <path
                    d="M10 5.75h4M11 18h2"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              <span className="auth-phone-login-copy">
                <strong>{t('auth.phoneLogin')}</strong>
                <span>{t('auth.phoneLoginHint')}</span>
              </span>
              <svg
                className="auth-phone-login-arrow"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="m9 18 6-6-6-6"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          ) : null}
          {(isReset || isPhoneLogin) ? (
            <button
              type="button"
              className="auth-resend-link auth-flow-back"
              onClick={() => {
                setError('')
                setResetStep('closed')
                setPhoneLoginStep('closed')
              }}
              disabled={busy}
            >
              {t('auth.backToLogin')}
            </button>
          ) : null}

          {error ? <p className="form-error">{error}</p> : null}

          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? (
              <>
                <Spinner />
                {t('ui.loading')}
              </>
            ) : isReset
              ? resetStep === 'phone' ? t('auth.sendCode') : t('auth.resetPassword')
              : isPhoneLogin
                ? phoneLoginStep === 'phone' ? t('auth.sendCode') : t('auth.phoneVerify')
                : isLogin
                ? t('auth.loginButton')
              : registerStep === 'verify'
                ? t('auth.confirmRegister')
                : t('auth.sendCode')}
          </button>
        </form>
      </div>
    </div>
    </ModalPortal>
  )
}
