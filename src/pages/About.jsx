import Reveal from '../components/Reveal'
import { useApp } from '../context/useApp'
import { getPageContent } from '../i18n/translations'

export default function About() {
  const { locale } = useApp()
  const copy = getPageContent(locale, 'about')

  return (
    <div className="container page-hero">
      <Reveal variant="blur">
        <span className="section-kicker">{copy.kicker}</span>
        <h1>{copy.title}</h1>
        <p>{copy.intro}</p>
      </Reveal>

      <div className="about-stack">
        {copy.sections.map(([title, body, points], index) => (
          <Reveal
            key={title}
            delay={(index % 4) + 1}
            variant={index % 2 === 0 ? 'left' : 'right'}
          >
            <article className="about-block">
              <div className="lux-media">
                <div className={`about-media m${index + 1}`} aria-hidden="true" />
              </div>
              <div className="about-copy">
                <h2>{title}</h2>
                <p>{body}</p>
                <ul className="about-points">
                  {points.map((point) => (
                    <li key={point} className="stagger-child">{point}</li>
                  ))}
                </ul>
              </div>
            </article>
          </Reveal>
        ))}
      </div>
    </div>
  )
}
