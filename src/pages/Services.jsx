import { Link } from 'react-router-dom'
import Reveal from '../components/Reveal'
import SoonMedia from '../components/SoonMedia'
import { useApp } from '../context/useApp'
import { getPageContent } from '../i18n/translations'
import { photoForCategory } from '../lib/projectPhotos'

const FALLBACKS = {
  technical: '/kamol-cadastre-day.png',
}

export default function Services() {
  const { locale, projects, t, isOwner, isAuthenticated } = useApp()
  const copy = getPageContent(locale, 'services')
  const contactTo = isOwner ? '/owner?tab=chat' : isAuthenticated ? '/messages' : '/contact'

  return (
    <div className="container page-hero">
      <Reveal variant="blur">
        <span className="section-kicker">{copy.kicker}</span>
        <h1>{copy.title}</h1>
      </Reveal>

      <div className="service-page-list">
        {copy.items.map((item) => {
          const photo = photoForCategory(projects, item.id, FALLBACKS[item.id])
          const to = item.id === 'technical' ? contactTo : `/projects?category=${item.id}`
          return (
            <article key={item.id} className="service-page-card">
              {photo ? (
                <Link to={photo.href} className="about-media" aria-label={photo.alt || item.title}>
                  <img src={photo.src} alt={photo.alt || item.title} loading="lazy" />
                </Link>
              ) : (
                <SoonMedia to={to} label={item.title} />
              )}
              <div className="about-copy">
                <span className="section-kicker">{item.kicker}</span>
                <h2>{item.title}</h2>
                <p>{item.copy}</p>
                <ul className="about-points">
                  {item.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
                <div className="inline-actions">
                  <Link to={to} className="btn btn-primary">
                    {item.cta}
                  </Link>
                  {item.id !== 'technical' ? (
                    <Link to={contactTo} className="btn btn-secondary">
                      {t(isAuthenticated ? 'account.messages' : 'home.contact')}
                    </Link>
                  ) : null}
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
