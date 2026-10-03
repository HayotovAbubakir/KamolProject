import { Link } from 'react-router-dom'
import { useApp } from '../context/useApp'

export const MAPS_URL =
  'https://www.google.com/maps/place/Kamol+Project+Arxitektura+instituti/@40.5494816,70.9227697,19.71z/data=!4m6!3m5!1s0x38baef005312d92f:0xd7445db41702c4a1!8m2!3d40.5494709!4d70.9228078!16s%2Fg%2F11mzjc1ryj'
export const MAPS_EMBED_URL =
  'https://www.google.com/maps?q=Kamol+Project+Arxitektura+instituti&ll=40.5494709,70.9228078&z=19&output=embed'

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

        <div className="footer-col">
          <h4>{t('footer.navigate')}</h4>
          <Link to="/">{t('nav.home')}</Link>
          <Link to="/projects">{t('nav.projects')}</Link>
          <Link to="/about">{t('nav.about')}</Link>
          {isOwner ? (
            <Link to="/owner?tab=chat">{t('owner.tabChat')}</Link>
          ) : (
            <Link to="/contact">{t('nav.contact')}</Link>
          )}
          <Link to="/cart">{t('nav.cart')}</Link>
        </div>

        <div className="footer-col">
          <h4>{t('footer.contact')}</h4>
          <p>
            <a href="mailto:kamolprojectuz@gmail.com">kamolprojectuz@gmail.com</a>
          </p>
          <p>
            <a href="tel:+998912017174">+998 91 201 71 74</a>
          </p>
          <p>
            <a href="tel:+998993677174">+998 99 367 71 74</a>
          </p>
          <p>{t('footer.hours')}</p>
        </div>

        <div className="footer-col">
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
