import { useEffect, useState } from 'react'
import { useApp } from '../context/useApp'
import Spinner from './Spinner'
import ModalPortal from './ModalPortal'
import PhoneField from './PhoneField'
import { normalizePhone } from '../lib/phone'

export default function ProfileCompleteModal() {
  const {
    phonePromptOpen,
    user,
    updateProfile,
    startPhoneVerification,
    confirmPhoneVerification,
    firebaseConfig,
    t,
    logout,
  } = useApp()
  const [form, setForm] = useState({ firstName: '', lastName: '', phone: '' })
  const [phoneCode, setPhoneCode] = useState('')
  const [phoneCodeSent, setPhoneCodeSent] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!phonePromptOpen) return undefined
    document.body.classList.add('modal-open')
    return () => document.body.classList.remove('modal-open')
  }, [phonePromptOpen])

  useEffect(() => {
    if (!phonePromptOpen || !user) return
    setForm({
      firstName: user.firstName || '',
      lastName: user.lastName || '',
      phone: user.phone || '',
    })
    setPhoneCode('')
    setPhoneCodeSent(false)
    setError('')
  }, [phonePromptOpen, user])

  if (!phonePromptOpen || !user) return null
  const normalizedPhone = normalizePhone(form.phone)
  const needsPhoneVerification =
    !user.phoneVerified || normalizedPhone !== normalizePhone(user.phone || '')

  const onSubmit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    if (!normalizedPhone) {
      setBusy(false)
      setError(t('auth.errorPhone'))
      return
    }

    if (needsPhoneVerification && !phoneCodeSent) {
      const sent = await startPhoneVerification(normalizedPhone, 'profile-complete-recaptcha')
      setBusy(false)
      if (!sent.ok) {
        setError(
          sent.error === 'phone_auth_setup_required'
            ? t('auth.errorPhoneSetupRequired')
            : sent.error === 'phone_auth_not_configured'
              ? t('auth.errorPhoneAuthNotConfigured')
              : sent.error === 'rate_limited'
                ? t('auth.errorPhoneLimit')
                : t('auth.errorPhoneAuth'),
        )
        return
      }
      setPhoneCodeSent(true)
      return
    }

    let phoneIdToken
    if (needsPhoneVerification) {
      const verification = await confirmPhoneVerification(phoneCode)
      if (!verification.ok) {
        setBusy(false)
        setError(
          verification.error === 'phone_code_invalid'
            ? t('auth.errorPhoneCode')
            : verification.error === 'phone_code_expired'
              ? t('auth.errorCodeExpired')
              : t('auth.errorPhoneAuth'),
        )
        return
      }
      phoneIdToken = verification.phoneIdToken
    }

    const result = await updateProfile({ ...form, phone: normalizedPhone, phoneIdToken })
    setBusy(false)
    if (!result?.ok) {
      setError(
        result?.error === 'phone'
          ? t('auth.errorPhone')
          : result?.error === 'phone_exists'
            ? t('auth.errorPhoneExists')
            : result?.error === 'phone_verification_required'
              ? t('auth.errorPhoneVerificationRequired')
              : t('auth.errorValidation'),
      )
      return
    }
    setPhoneCode('')
    setPhoneCodeSent(false)
  }

  return (
    <ModalPortal>
      <div className="modal-backdrop profile-complete-backdrop" role="presentation">
        <div
          className="modal-panel profile-complete-panel"
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-complete-title"
        >
          <img className="auth-logo" src="/kamol-project-logo.png" alt="Kamol Project" />
          <h2 id="profile-complete-title" className="modal-title">
            {t('profile.completeTitle')}
          </h2>
          <p className="modal-subtitle">{t('profile.completeSubtitle')}</p>

          <form className="auth-form" onSubmit={onSubmit}>
            <div className="field-row">
              <div className="field">
                <label htmlFor="complete-firstName">{t('auth.firstName')}</label>
                <input
                  id="complete-firstName"
                  name="firstName"
                  type="text"
                  value={form.firstName}
                  onChange={(e) => setForm((prev) => ({ ...prev, firstName: e.target.value }))}
                  autoComplete="given-name"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="complete-lastName">{t('auth.lastName')}</label>
                <input
                  id="complete-lastName"
                  name="lastName"
                  type="text"
                  value={form.lastName}
                  onChange={(e) => setForm((prev) => ({ ...prev, lastName: e.target.value }))}
                  autoComplete="family-name"
                  required
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="complete-phone">{t('auth.phone')}</label>
              <PhoneField
                id="complete-phone"
                value={form.phone}
                required
                onChange={(phone) => {
                  setForm((prev) => ({ ...prev, phone }))
                  setPhoneCode('')
                  setPhoneCodeSent(false)
                  setError('')
                }}
              />
            </div>
            {phoneCodeSent ? (
              <div className="field">
                <label htmlFor="complete-phone-code">{t('auth.verifyPhoneCode')}</label>
                <input
                  id="complete-phone-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d{6}"
                  maxLength={6}
                  value={phoneCode}
                  onChange={(event) => setPhoneCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  required
                />
                <button
                  type="button"
                  className="auth-resend-link"
                  onClick={async () => {
                    setBusy(true)
                    setError('')
                    const result = await startPhoneVerification(
                      normalizePhone(form.phone),
                      'profile-complete-recaptcha',
                    )
                    setBusy(false)
                    if (!result.ok) setError(t('auth.errorPhoneAuth'))
                  }}
                  disabled={busy}
                >
                  {t('auth.resendPhoneCode')}
                </button>
              </div>
            ) : null}

            {error ? <p className="form-error">{error}</p> : null}

            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {busy ? (
                <>
                  <Spinner />
                  {t('ui.loading')}
                </>
              ) : (
                phoneCodeSent
                  ? t('auth.phoneVerify')
                  : needsPhoneVerification
                    ? t('auth.phoneSendCode')
                    : t('profile.completeButton')
              )}
            </button>
          </form>
          {firebaseConfig ? <div id="profile-complete-recaptcha" /> : null}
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
