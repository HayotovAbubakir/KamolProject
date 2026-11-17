import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Reveal from '../components/Reveal'
import { useApp } from '../context/useApp'
import PhoneField from '../components/PhoneField'
import SuggestField from '../components/SuggestField'
import {
  browserCountryHint,
  listCountryOptions,
  requiresUzbekPhone,
} from '../lib/countries'
import { normalizePhone, normalizeUzPhone } from '../lib/phone'
import { phoneAuthErrorMessage } from '../lib/firebasePhoneAuth'
import { smsErrorMessage } from '../lib/smsErrorMessage'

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

function profileFormFromUser(user) {
  return {
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    phone: user?.phone || '',
    region: user?.region || '',
    country: user?.country || (String(user?.phone || '').startsWith('+998') ? 'UZ' : browserCountryHint()),
    login: String(user?.login || '').includes('@') ? '' : (user?.login || ''),
  }
}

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
    userInitials,
    showToast,
    locale,
    t,
    savedIds,
    cartCount,
    purchases,
  } = useApp()
  const [form, setForm] = useState(() => profileFormFromUser(user))
  const [error, setError] = useState('')
  const [phoneCode, setPhoneCode] = useState('')
  const [phoneCodeSent, setPhoneCodeSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const countries = useMemo(() => listCountryOptions(locale), [locale])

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
  const phoneRequired = requiresUzbekPhone(form.country, user.phone)
  const needsPhoneVerification = phoneRequired && (
    (Boolean(normalizedPhone)
      && (!user.phoneVerified || normalizedPhone !== normalizePhone(user.phone || '')))
    || !user.phoneVerified
  )

  const saveProfile = async (event) => {
    event.preventDefault()
    setError('')
    setBusy(true)
    if (!form.country) {
      setBusy(false)
      setError(t('auth.errorCountryRequired'))
      return
    }
    if (form.phone && !normalizedPhone) {
      setBusy(false)
      setError(t('auth.errorPhone'))
      return
    }
    if (requiresUzbekPhone(form.country, user.phone) && !normalizeUzPhone(form.phone)) {
      setBusy(false)
      setError(t('auth.errorPhone'))
      return
    }

    if (needsPhoneVerification && !phoneCodeSent) {
      const result = await startPhoneVerification(normalizedPhone)
      if (!result.ok) {
        setBusy(false)
        setError(
          result.error === 'phone_exists'
            ? t('auth.errorPhoneExists')
            : smsErrorMessage(result.error, t) ||
              phoneAuthErrorMessage(result.error, t) || t('auth.errorPhoneAuth'),
        )
        return
      }
      setPhoneCodeSent(true)
      setBusy(false)
      return
    }

    let phoneCodeValue
    if (needsPhoneVerification) {
      const verification = await confirmPhoneVerification(normalizedPhone, phoneCode)
      if (!verification.ok) {
        setBusy(false)
        setError(phoneAuthErrorMessage(verification.error, t) || t('auth.errorPhoneAuth'))
        return
      }
      phoneCodeValue = verification.phoneCode
    }

    const result = await updateProfile({
      ...form,
      login: String(form.login || '').trim(),
      phone: phoneRequired ? normalizedPhone || '' : undefined,
      phoneCode: phoneCodeValue,
    })
    if (!result?.ok) {
      setBusy(false)
      setError(
        result?.error === 'code_invalid'
          ? t('auth.errorPhoneCode')
          : result?.error === 'code_expired'
            ? t('auth.errorCodeExpired')
            : result?.error === 'phone'
          ? t('auth.errorPhone')
          : result?.error === 'phone_exists'
            ? t('auth.errorPhoneExists')
            : result?.error === 'phone_verification_required'
              ? t('auth.errorPhoneVerificationRequired')
              : result?.error === 'invalid_login'
                ? t('auth.errorLoginFormat')
                : result?.error === 'login_exists'
                  ? t('auth.errorLoginExists')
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
          <label className="field">
            <span>{t('auth.username')}</span>
            <input
              value={form.login}
              onChange={(e) => setForm((prev) => ({ ...prev, login: e.target.value }))}
              placeholder={t('auth.usernamePlaceholder')}
              autoComplete="username"
              minLength={3}
              maxLength={32}
              required
            />
          </label>
          <div className={`field-row${phoneRequired ? '' : ' profile-contact-email-only'}`}>
            {phoneRequired ? (
              <label className="field">
                <span>{t('auth.phone')}</span>
                <PhoneField
                  id="profile-phone"
                  value={form.phone}
                  required
                  defaultCountryId="UZ"
                  countryLocked
                  onChange={(phone) => {
                    setForm((prev) => ({ ...prev, phone }))
                    setPhoneCode('')
                    setPhoneCodeSent(false)
                    setError('')
                  }}
                />
              </label>
            ) : null}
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
                  const result = await startPhoneVerification(normalizedPhone)
                  setBusy(false)
                  if (!result.ok) {
                    setError(
                      result.error === 'phone_exists'
                        ? t('auth.errorPhoneExists')
                        : smsErrorMessage(result.error, t) ||
                          phoneAuthErrorMessage(result.error, t) || t('auth.errorPhoneAuth'),
                    )
                  }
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
                required
                disabled={requiresUzbekPhone(user.country, user.phone)}
                onChange={(country) => {
                  setForm((prev) => ({
                    ...prev,
                    country,
                    region: country === prev.country ? prev.region : '',
                  }))
                  setPhoneCode('')
                  setPhoneCodeSent(false)
                  setError('')
                }}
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
      </div>
    </div>
  )
}
