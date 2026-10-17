import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Reveal from '../components/Reveal'
import { useApp } from '../context/useApp'
import PhoneField from '../components/PhoneField'
import SuggestField from '../components/SuggestField'
import { listCountryOptions } from '../lib/countries'
import { normalizePhone } from '../lib/phone'

const UZ_REGIONS = [
  'Andijon',
  'Buxoro',
  'Farg‘ona',
  'Jizzax',
  'Xorazm',
  'Namangan',
  'Navoiy',
  'Qashqadaryo',
  'Qoraqalpog‘iston',
  'Samarqand',
  'Sirdaryo',
  'Surxondaryo',
  'Toshkent viloyati',
  'Toshkent shahri',
]

function accountEmail(user) {
  if (!user) return ''
  if (user.email) return user.email
  const login = String(user.login || '')
  return login.includes('@') ? login : ''
}

function StatRow({ label, value }) {
  return (
    <div className="profile-stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

export default function Profile() {
  const {
    user,
    isAuthenticated,
    isOwner,
    openAuth,
    updateProfile,
    startPhoneVerification,
    confirmPhoneVerification,
    firebaseConfig,
    userInitials,
    showToast,
    locale,
    t,
    savedIds,
    cartCount,
    purchases,
  } = useApp()
  const [form, setForm] = useState(() => ({
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    phone: user?.phone || '',
    region: user?.region || '',
    country: user?.country || '',
  }))
  const [error, setError] = useState('')
  const [phoneCode, setPhoneCode] = useState('')
  const [phoneCodeSent, setPhoneCodeSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const countries = useMemo(() => listCountryOptions(locale), [locale])

  useEffect(() => {
    if (!user) return
    setForm({
      firstName: user.firstName || '',
      lastName: user.lastName || '',
      phone: user.phone || '',
      region: user.region || '',
      country: user.country || '',
    })
    setPhoneCode('')
    setPhoneCodeSent(false)
  }, [user])

  if (!isAuthenticated) {
    return (
      <div className="container page-hero account-page profile-page">
        <Reveal>
          <span className="section-kicker">{t('profile.kicker')}</span>
          <h1>{t('profile.title')}</h1>
        </Reveal>
        <Reveal>
          <div className="account-form-card profile-guest-card">
            <p>{t('toast.needAuth')}</p>
            <button type="button" className="btn btn-primary" onClick={() => openAuth('login')}>
              {t('nav.signIn')}
            </button>
          </div>
        </Reveal>
      </div>
    )
  }

  const displayName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.login
  const email = accountEmail(user)
  const loginIsEmail = String(user.login || '').includes('@')
  const normalizedPhone = normalizePhone(form.phone)
  const needsPhoneVerification =
    !user.phoneVerified || normalizedPhone !== normalizePhone(user.phone || '')

  const saveProfile = async (event) => {
    event.preventDefault()
    setError('')
    setBusy(true)
    if (!normalizedPhone) {
      setBusy(false)
      setError(t('auth.errorPhone'))
      return
    }

    if (needsPhoneVerification && !phoneCodeSent) {
      const result = await startPhoneVerification(normalizedPhone, 'profile-recaptcha')
      if (!result.ok) {
        setBusy(false)
        setError(
          result.error === 'phone_auth_setup_required'
            ? t('auth.errorPhoneSetupRequired')
            : result.error === 'phone_auth_not_configured'
              ? t('auth.errorPhoneAuthNotConfigured')
              : result.error === 'rate_limited'
                ? t('auth.errorPhoneLimit')
                : t('auth.errorPhoneAuth'),
        )
        return
      }
      setPhoneCodeSent(true)
      setBusy(false)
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
    if (!result?.ok) {
      setBusy(false)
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
    setBusy(false)
  }

  return (
    <div className="container page-hero account-page profile-page">
      <Reveal>
        <span className="section-kicker">{t('profile.kicker')}</span>
        <h1>{t('profile.title')}</h1>
      </Reveal>

      <div className="profile-dashboard">
        <aside className="profile-side account-form-card">
          <span className="account-avatar profile-side-avatar">
            {user.picture ? (
              <img src={user.picture} alt="" referrerPolicy="no-referrer" />
            ) : (
              userInitials
            )}
          </span>
          <strong>{displayName}</strong>
          {loginIsEmail ? null : <p className="profile-side-handle">@{user.login}</p>}
          <div className="profile-stats">
            <StatRow label={t('account.purchases')} value={purchases.length} />
            <StatRow label={t('account.saved')} value={savedIds.length} />
            <StatRow label={t('nav.cart')} value={cartCount} />
          </div>
          <div className="profile-side-meta">
            {user.publicId ? (
              <button
                type="button"
                className="profile-id-copy"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(String(user.publicId))
                    showToast(t('profile.idCopied'))
                  } catch {
                    showToast(t('profile.idCopyFail'), 'error')
                  }
                }}
              >
                {t('cart.yourId')} #{user.publicId}
              </button>
            ) : null}
            {isOwner ? <span>{t('account.owner')}</span> : null}
          </div>
        </aside>

        <form
          className="profile-main account-form-card"
          onSubmit={saveProfile}
        >
          <h2>{t('profile.sectionDetails')}</h2>
          <div className="field-row">
            <label className="field">
              <span>{t('auth.firstName')}</span>
              <input
                value={form.firstName}
                onChange={(e) => setForm((prev) => ({ ...prev, firstName: e.target.value }))}
                autoComplete="given-name"
                required
              />
            </label>
            <label className="field">
              <span>{t('auth.lastName')}</span>
              <input
                value={form.lastName}
                onChange={(e) => setForm((prev) => ({ ...prev, lastName: e.target.value }))}
                autoComplete="family-name"
                required
              />
            </label>
          </div>
          <div className="field-row">
            <label className="field">
              <span>{t('auth.phone')}</span>
              <PhoneField
                id="profile-phone"
                value={form.phone}
                required
                onChange={(phone) => {
                  setForm((prev) => ({ ...prev, phone }))
                  setPhoneCode('')
                  setPhoneCodeSent(false)
                  setError('')
                }}
              />
            </label>
            <label className="field">
              <span>{t('settings.email')}</span>
              <input value={email || '—'} readOnly tabIndex={-1} />
            </label>
          </div>
          {phoneCodeSent ? (
            <div className="field">
              <label htmlFor="profile-phone-code">{t('auth.verifyPhoneCode')}</label>
              <input
                id="profile-phone-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                value={phoneCode}
                onChange={(event) =>
                  setPhoneCode(event.target.value.replace(/\D/g, '').slice(0, 6))
                }
                placeholder="123456"
                required
              />
              <button
                type="button"
                className="auth-resend-link"
                onClick={async () => {
                  setBusy(true)
                  setError('')
                  const result = await startPhoneVerification(normalizedPhone, 'profile-recaptcha')
                  setBusy(false)
                  if (!result.ok) setError(t('auth.errorPhoneAuth'))
                }}
                disabled={busy}
              >
                {t('auth.resendPhoneCode')}
              </button>
            </div>
          ) : null}
          <div className="field-row">
            <label className="field">
              <span>{t('profile.country')}</span>
              <SuggestField
                value={form.country}
                options={countries}
                placeholder={t('profile.countryPlaceholder')}
                onChange={(country) => setForm((prev) => ({
                  ...prev,
                  country,
                  region: country === prev.country ? prev.region : '',
                }))}
              />
            </label>
            <label className="field">
              <span>{t('profile.region')}</span>
              {form.country === 'UZ' ? (
                <SuggestField
                  value={form.region}
                  options={UZ_REGIONS.map((region) => ({ value: region, label: region }))}
                  placeholder={t('profile.regionPlaceholder')}
                  onChange={(region) => setForm((prev) => ({ ...prev, region }))}
                />
              ) : (
                <input
                  value={form.region}
                  placeholder={form.country ? t('profile.regionPlaceholder') : t('profile.regionWait')}
                  disabled={!form.country}
                  onChange={(e) => setForm((prev) => ({ ...prev, region: e.target.value }))}
                  autoComplete="address-level1"
                />
              )}
            </label>
          </div>
          {error ? <p className="form-error">{error}</p> : null}
          <div className="inline-actions profile-form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {phoneCodeSent
                ? t('auth.phoneVerify')
                : needsPhoneVerification
                  ? t('auth.phoneSendCode')
                  : t('profile.save')}
            </button>
            <Link to="/settings" className="btn btn-secondary">{t('settings.title')}</Link>
          </div>
        </form>
        {firebaseConfig ? <div id="profile-recaptcha" /> : null}
      </div>
    </div>
  )
}
