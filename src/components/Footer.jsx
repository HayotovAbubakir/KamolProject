import { Link } from 'react-router-dom'
import { useApp } from '../context/useApp'

export const MAPS_URL =
  'https://www.google.com/maps/place/Kamol+Project+Arxitektura+instituti/@40.5494816,70.9227697,19.71z/data=!4m6!3m5!1s0x38baef005312d92f:0xd7445db41702c4a1!8m2!3d40.5494709!4d70.9228078!16s%2Fg%2F11mzjc1ryj'
export const MAPS_EMBED_URL =
  'https://www.google.com/maps?q=Kamol+Project+Arxitektura+instituti&ll=40.5494709,70.9228078&z=19&output=embed'
export const INSTAGRAM_URL = 'https://www.instagram.com/kamolproject/'
export const TELEGRAM_URL = 'https://t.me/AbdullohZiyo_1030'

export function TelegramLink({ href = TELEGRAM_URL, label = '@AbdullohZiyo_1030' }) {
  return (
    <a className="social-link" href={href} target="_blank" rel="noreferrer">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 4 3 11.2l6.3 2.3L19 7l-7.6 7.9.1 5.1 3.2-3.6 4.1 3.1z" />
      </svg>
      {label}
    </a>
  )
}

export function InstagramLink({ href = INSTAGRAM_URL, label = '@kamolproject' }) {
  return (
    <a className="social-link" href={href} target="_blank" rel="noreferrer">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4.2" />
        <circle cx="17.4" cy="6.6" r="1" fill="currentColor" stroke="none" />
      </svg>
      {label}
    </a>
  )
}

export const COMPLAINT_EMAIL = 'hayotovabubakir@gmail.com'

export function ComplaintLinks() {
  return (
    <>
      <p>
        <TelegramLink href="https://t.me/abucha_o8" label="@abucha_o8" />
      </p>
      <p>
        <InstagramLink href="https://www.instagram.com/_abuchao8_/" label="@_abuchao8_" />
      </p>
      <p className="footer-wide">
        <a href={`mailto:${COMPLAINT_EMAIL}`}>{COMPLAINT_EMAIL}</a>
      </p>
    </>
  )
}

export default function Footer() {
  const year = new Date().getFullYear()
  const { t, isOwner } = useApp()

  return (
    <footer className="footer">
      <div className="container footer-grid">
        <div>
          <Link to="/" className="footer-logo" aria-label="Kamol Project home">
            <img src="/kamol-project-logo-light.png" alt="Kamol Project" />
          </Link>
        </div>

        <div className="footer-col footer-nav">
          <h4>{t('footer.navigate')}</h4>
          <Link to="/">{t('nav.home')}</Link>
          <Link to="/projects">{t('nav.projects')}</Link>
          <Link to="/services">{t('nav.services')}</Link>
          <Link to="/about">{t('nav.about')}</Link>
          <Link to="/studio">{t('nav.studio')}</Link>
          <Link to="/faq">{t('nav.faq')}</Link>
          {isOwner ? (
            <Link to="/owner?tab=chat">{t('owner.tabChat')}</Link>
          ) : (
            <Link to="/contact">{t('nav.contact')}</Link>
          )}
          <Link to="/cart">{t('nav.cart')}</Link>
        </div>

        <div className="footer-col footer-contact">
          <h4>{t('footer.contact')}</h4>
          <p className="footer-wide">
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
          <p className="footer-wide">{t('footer.hours')}</p>
          <h4>{t('footer.complaints')}</h4>
          <ComplaintLinks />
        </div>

        <div className="footer-col footer-place">
          <h4>{t('footer.location')}</h4>
          <p>{t('footer.place')}</p>
          <p>{t('footer.city')}</p>
          <p>
            <a href={MAPS_URL} target="_blank" rel="noreferrer">
              {t('footer.maps')}
            </a>
          </p>
        </div>
      </div>

      <div className="container footer-bottom">
        <span>© {year} Kamol Project. {t('footer.rights')}</span>
      </div>
    </footer>
  )
}
