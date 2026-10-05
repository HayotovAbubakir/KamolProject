import { useState } from 'react'
import { Link } from 'react-router-dom'
import Reveal from '../components/Reveal'
import { useApp } from '../context/useApp'
import { formatUzPhone } from '../lib/phone'

export default function Profile() {
  const { user, isAuthenticated, openAuth, updateProfile, t } = useApp()
  const [form, setForm] = useState(() => ({
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    phone: user?.phone ? formatUzPhone(user.phone) : '',
  }))
  const [error, setError] = useState('')

  if (!isAuthenticated) {
    return (
      <div className="container page-hero">
        <Reveal>
          <h1>{t('profile.title')}</h1>
          <p>{t('toast.needAuth')}</p>
          <button type="button" className="btn btn-primary" onClick={() => openAuth('login')}>
            {t('nav.signIn')}
          </button>
        </Reveal>
      </div>
    )
  }

  return (
    <div className="container page-hero account-page">
      <Reveal>
        <h1>{t('profile.title')}</h1>
        <p className="section-copy">{user.login}</p>
      </Reveal>
      <Reveal>
        <form
          className="account-form-card"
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
          <div className="field-row">
            <label className="field">
              <span>{t('auth.firstName')}</span>
              <input
                value={form.firstName}
                onChange={(e) => setForm((prev) => ({ ...prev, firstName: e.target.value }))}
                required
              />
            </label>
            <label className="field">
              <span>{t('auth.lastName')}</span>
              <input
                value={form.lastName}
                onChange={(e) => setForm((prev) => ({ ...prev, lastName: e.target.value }))}
                required
              />
            </label>
          </div>
          <label className="field">
            <span>{t('auth.phone')}</span>
            <input
              type="tel"
              inputMode="numeric"
              placeholder="+998 91 201 71 74"
              value={form.phone}
              onChange={(e) => setForm((prev) => ({ ...prev, phone: formatUzPhone(e.target.value) }))}
              required
            />
          </label>
          {error ? <p className="form-error">{error}</p> : null}
          <div className="inline-actions">
            <button type="submit" className="btn btn-primary">{t('profile.save')}</button>
            <Link to="/settings" className="btn btn-secondary">{t('settings.title')}</Link>
          </div>
        </form>
      </Reveal>
    </div>
  )
}
