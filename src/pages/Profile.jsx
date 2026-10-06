import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Reveal from '../components/Reveal'
import { useApp } from '../context/useApp'
import PhoneField from '../components/PhoneField'
import SuggestField from '../components/SuggestField'
import { listCountryOptions } from '../lib/countries'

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
  const roleLabel = isOwner ? t('account.owner') : t('settings.roleUser')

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
            <span>{roleLabel}</span>
          </div>
        </aside>

        <form
          className="profile-main account-form-card"
          onSubmit={async (e) => {
            e.preventDefault()
            const result = await updateProfile(form)
            if (!result?.ok) {
              setError(result?.error === 'phone' ? t('auth.errorPhone') : t('auth.errorValidation'))
              return
            }
            setError('')
          }}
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
                onChange={(phone) => setForm((prev) => ({ ...prev, phone }))}
              />
            </label>
            <label className="field">
              <span>{t('settings.email')}</span>
              <input value={email || '—'} readOnly tabIndex={-1} />
            </label>
          </div>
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
            <button type="submit" className="btn btn-primary">{t('profile.save')}</button>
            <Link to="/settings" className="btn btn-secondary">{t('settings.title')}</Link>
          </div>
        </form>
      </div>
    </div>
  )
}
