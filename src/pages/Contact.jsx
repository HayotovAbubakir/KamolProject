import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import Reveal from '../components/Reveal'
import { ComplaintLinks, InstagramLink, MAPS_EMBED_URL, MAPS_URL, TelegramLink } from '../components/Footer'
import { useApp } from '../context/useApp'
import { getPageContent } from '../i18n/translations'
import PhoneField from '../components/PhoneField'

export default function Contact() {
  const { locale, submitContact, t, isOwner, user } = useApp()
  const copy = getPageContent(locale, 'contact')
  const [form, setForm] = useState({ name: '', email: '', phone: '', message: '' })
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const accountName = user
    ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.login
    : ''

  const setField = (key) => (event) => {
    const value = event.target.value
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  if (isOwner) return <Navigate to="/owner?tab=chat" replace />

  const onSubmit = async (e) => {
    e.preventDefault()
    const result = await submitContact(
      user
        ? {
            name: accountName,
            email: user.email || '',
            phone: user.phone || '',
            message: form.message,
          }
        : form,
    )
    if (!result.ok) {
      setSuccess(false)
      if (result.error === 'phone') setError(t('auth.errorPhone'))
      else if (result.error === 'rate_limited') setError(t('auth.errorRateLimited'))
      else setError(t('contact.error'))
      return
    }
    setError('')
    setSuccess(true)
    setForm({ name: '', email: '', phone: '', message: '' })
  }

  return (
    <div className="container page-hero">
      <Reveal variant="blur">
        <span className="section-kicker">{copy.kicker}</span>
        <h1>{copy.title}</h1>
      </Reveal>

      <div className="contact-layout">
        <Reveal variant="left" delay={1}>
          <div className="contact-form-card">
            <h2 className="section-title" style={{ fontSize: '1.8rem' }}>
              {copy.formTitle}
            </h2>
            <p className="section-copy" style={{ marginTop: '0.6rem' }}>
              {copy.formCopy}
            </p>

            <form className="contact-form" onSubmit={onSubmit}>
              {user ? null : (
                <>
                  <div className="field">
                    <label htmlFor="contact-name">{copy.name}</label>
                    <input
                      id="contact-name"
                      name="name"
                      type="text"
                      value={form.name}
                      onChange={setField('name')}
                      placeholder={copy.namePlaceholder}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="contact-email">{copy.email}</label>
                    <input
                      id="contact-email"
                      name="email"
                      type="email"
                      value={form.email}
                      onChange={setField('email')}
                      placeholder="kamolprojectuz@gmail.com"
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="contact-phone">{copy.phone}</label>
                    <PhoneField
                      id="contact-phone"
                      value={form.phone}
                      onChange={(phone) => setForm((prev) => ({ ...prev, phone }))}
                    />
                  </div>
                </>
              )}
              <div className="field">
                <label htmlFor="contact-message">{copy.message}</label>
                <textarea
                  id="contact-message"
                  name="message"
                  value={form.message}
                  onChange={setField('message')}
                  placeholder={copy.messagePlaceholder}
                  required
                />
              </div>
              {error ? <p className="form-error">{error}</p> : null}
              {success ? <p className="form-success">{t('contact.success')}</p> : null}
              <button type="submit" className="btn btn-primary">
                {copy.send}
              </button>
            </form>
          </div>
        </Reveal>

        <div>
          <Reveal variant="right" delay={1}>
            <div className="contact-side-card">
              <h3>{copy.info}</h3>
              <p>
                <a href="mailto:kamolprojectuz@gmail.com">kamolprojectuz@gmail.com</a>
              </p>
              <p>
                <a href="tel:+998912017174">+998 91 201 71 74</a>
              </p>
              <p>
                <a href="tel:+998993677174">+998 99 367 71 74</a>
              </p>
              <p>
                <TelegramLink />
              </p>
              <p>
                <InstagramLink />
              </p>
              <p>{copy.hours}</p>
            </div>
          </Reveal>
          <Reveal variant="right" delay={2}>
            <div className="contact-side-card">
              <h3>{t('footer.complaints')}</h3>
              <ComplaintLinks />
            </div>
          </Reveal>
          <Reveal variant="right" delay={3}>
            <div className="contact-side-card">
              <h3>{copy.location}</h3>
              <p>{t('footer.place')}</p>
              <p>{t('footer.city')}</p>
              <p>
                <a href={MAPS_URL} target="_blank" rel="noreferrer">
                  {t('footer.maps')}
                </a>
              </p>
              <div className="contact-map">
                <iframe
                  title="Kamol Project map"
                  src={MAPS_EMBED_URL}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  allowFullScreen
                />
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </div>
  )
}
