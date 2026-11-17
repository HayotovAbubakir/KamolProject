import { useState } from 'react'
import { Link } from 'react-router-dom'
import Reveal from '../components/Reveal'
import { useApp } from '../context/useApp'
import { getPageContent } from '../i18n/translations'

export default function Faq() {
  const { locale, isOwner, isAuthenticated, t } = useApp()
  const copy = getPageContent(locale, 'faq')
  const [open, setOpen] = useState(0)
  const contactTo = isOwner ? '/owner?tab=chat' : isAuthenticated ? '/messages' : '/contact'

  return (
    <div className="container page-hero">
      <Reveal variant="blur">
        <span className="section-kicker">{copy.kicker}</span>
        <h1>{copy.title}</h1>
      </Reveal>

      <div className="faq-list">
        {copy.items.map((item, index) => {
          const isOpen = open === index
          return (
            <article key={item.q} className={`faq-item ${isOpen ? 'is-open' : ''}`}>
              <button
                type="button"
                className="faq-q"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? -1 : index)}
              >
                <span>{item.q}</span>
                <i aria-hidden="true" />
              </button>
              {isOpen ? <p className="faq-a">{item.a}</p> : null}
            </article>
          )
        })}
      </div>

      <div className="faq-foot">
        <p>{copy.more}</p>
        <div className="inline-actions">
          <Link to={contactTo} className="btn btn-primary">
            {t(isAuthenticated ? 'account.messages' : 'home.contact')}
          </Link>
          <Link to="/studio" className="btn btn-secondary">
            {t('nav.studio')}
          </Link>
        </div>
      </div>
    </div>
  )
}
