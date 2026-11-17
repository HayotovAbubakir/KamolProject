import { Link } from 'react-router-dom'
import Reveal from '../components/Reveal'
import { InstagramLink, MAPS_EMBED_URL, MAPS_URL, TelegramLink } from '../components/Footer'
import { useApp } from '../context/useApp'
import { getPageContent } from '../i18n/translations'

export default function Studio() {
  const { locale, t, isOwner, isAuthenticated } = useApp()
  const copy = getPageContent(locale, 'studio')
  const contactTo = isOwner ? '/owner?tab=chat' : isAuthenticated ? '/messages' : '/contact'

  return (
    <div className="container page-hero">
      <Reveal variant="blur">
        <span className="section-kicker">{copy.kicker}</span>
        <h1>{copy.title}</h1>
      </Reveal>

      <div className="studio-layout">
        <article className="studio-visual">
          <img
            src="/kamol-studio-office.webp"
            alt={t('footer.place')}
            width="1512"
            height="2016"
          />
        </article>

        <div className="studio-facts">
          <div className="contact-side-card">
            <h2>{copy.visitTitle}</h2>
            <p>{copy.visitCopy}</p>
            <p>
              <strong>{t('footer.place')}</strong>
              <br />
              {t('footer.city')}
            </p>
            <p>{t('footer.hours')}</p>
            <p>
              <a href="tel:+998912017174">+998 91 201 71 74</a>
              <br />
              <a href="tel:+998993677174">+998 99 367 71 74</a>
            </p>
            <p>
              <TelegramLink />
            </p>
            <p>
              <InstagramLink />
            </p>
            <div className="inline-actions">
              <a className="btn btn-primary" href={MAPS_URL} target="_blank" rel="noreferrer">
                {t('footer.maps')}
              </a>
              <Link to={contactTo} className="btn btn-secondary">
                {t(isAuthenticated ? 'account.messages' : 'home.contact')}
              </Link>
            </div>
          </div>

          <div className="studio-map contact-map">
            <iframe
              title="Kamol Project map"
              src={MAPS_EMBED_URL}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </div>
        </div>
      </div>
    </div>
  )
}
