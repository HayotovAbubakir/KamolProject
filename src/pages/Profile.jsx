import { useState } from 'react'
import { Link } from 'react-router-dom'
import Reveal from '../components/Reveal'
import { useApp } from '../context/useApp'

export default function Profile() {
  const { user, isAuthenticated, openAuth, updateProfile, t } = useApp()
  const [form, setForm] = useState(() => ({
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    phone: user?.phone || '',
  }))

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
          onSubmit={(e) => {
            e.preventDefault()
            updateProfile(form)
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
              value={form.phone}
              onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
            />
          </label>
          <div className="inline-actions">
            <button type="submit" className="btn btn-primary">{t('profile.save')}</button>
            <Link to="/settings" className="btn btn-secondary">{t('settings.title')}</Link>
          </div>
        </form>
      </Reveal>
    </div>
  )
}
