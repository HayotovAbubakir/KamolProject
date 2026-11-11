import { useState } from 'react'
import { Link } from 'react-router-dom'
import Reveal from '../components/Reveal'
import ConstructionFilm from '../components/ConstructionFilm'
import HeroRenderCarousel from '../components/HeroRenderCarousel'
import ProjectSlider from '../components/ProjectSlider'
import SocialRail from '../components/SocialRail'
import { useApp } from '../context/useApp'

const PATHS = [
  {
    id: 'interior',
    image: '/kamol-interior-day.png',
    imageDark: '/kamol-interior-night.png',
  },
  {
    id: 'exterior',
    image: '/kamol-modern-villa-day.png',
    imageDark: '/kamol-modern-villa.png',
  },
  {
    id: 'technical',
    image: '/kamol-cadastre-day.png',
    imageDark: '/kamol-cadastre-night.png',
  },
]

function manifestoLines(text, togetherFrom = Infinity) {
  return text.split('\n').map((line, index) =>
    index === 0 ? (
      line
    ) : (
      <span key={index} className={index >= togetherFrom ? 'manifesto-together' : undefined}>
        <br />
        {line}
      </span>
    ),
  )
}

export default function Home() {
  const { projects, locale, t, theme, isOwner, socialContent } = useApp()
  const contactTo = isOwner ? '/owner?tab=chat' : '/contact'
  const [activePath, setActivePath] = useState('exterior')
  const [heroBackgroundImage, setHeroBackgroundImage] = useState(null)
  const catalogProjects = projects.filter((project) => project.category !== 'technical')
  const active = PATHS.find((item) => item.id === activePath) || PATHS[1]
  const points = [
    t(`home.path.${activePath}.p1`),
    t(`home.path.${activePath}.p2`),
    t(`home.path.${activePath}.p3`),
    t(`home.path.${activePath}.p4`),
  ].filter((item) => item && !item.startsWith('home.path.'))

  return (
    <>
      <section className="home-hero editorial-hero" aria-labelledby="home-hero-heading">
        <ConstructionFilm backgroundImage={heroBackgroundImage} />

        <div className="editorial-hero-copy">
          <h1 id="home-hero-heading">
            {t('home.titleA')}
            <span>{t('home.titleB')}</span>
          </h1>
          <div className="editorial-hero-bottom">
            <p>{t('home.heroCopy')}</p>
            <Link to="/projects" className="hero-circle-link" aria-label="Loyihalarni ko‘rish">
              <span>{t('home.projectsCta')}</span>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M5 19 19 5M8 5h11v11" stroke="currentColor" strokeWidth="1.6" />
              </svg>
            </Link>
          </div>
        </div>

        <HeroRenderCarousel onSelectBackground={setHeroBackgroundImage} />

        <div className="hero-scroll-cue" aria-hidden="true">
          <span>Scroll</span>
          <i />
        </div>
      </section>

      <div className="container">
        <SocialRail content={socialContent.brand} scope="brand" />
      </div>

      <section className="home-manifesto">
        <div className="container">
          <Reveal variant="blur">
            <div className="manifesto-grid">
              <span className="manifesto-index">{t('home.approach')}</span>
              <h2>
                {manifestoLines(t('home.manifestoA'))}
                <em>{manifestoLines(t('home.manifestoB'), 1)}</em>
              </h2>
              <p>{t('home.manifestoCopy')}</p>
            </div>
          </Reveal>
        </div>
      </section>

      <div className="kinetic-marquee" aria-hidden="true">
        <div className="kinetic-marquee-track">
          <span>ARCHITECTURE</span>
          <i>✦</i>
          <span>CONSTRUCTION</span>
          <i>✦</i>
          <span>INTERIOR</span>
          <i>✦</i>
          <span>ENGINEERING</span>
          <i>✦</i>
          <span>ARCHITECTURE</span>
          <i>✦</i>
          <span>CONSTRUCTION</span>
          <i>✦</i>
          <span>INTERIOR</span>
          <i>✦</i>
          <span>ENGINEERING</span>
          <i>✦</i>
        </div>
      </div>

      <section className="editorial-projects">
        <div className="container">
          <Reveal variant="left">
            <div className="editorial-section-head">
              <div>
                <span className="manifesto-index">{t('home.selected')}</span>
                <h2>{t('home.builtIdeas')}</h2>
              </div>
              <Link to="/projects" className="text-arrow-link">
                {t('home.allProjects')}
                <span>↗</span>
              </Link>
            </div>
          </Reveal>

          <Reveal variant="scale" delay={1}>
            <ProjectSlider
              projects={catalogProjects}
              locale={locale}
              viewLabel={t('home.viewProject')}
              emptyTitle={t('home.slideSoon')}
              emptyCopy={t('home.slideSoonCopy')}
            />
          </Reveal>
        </div>
      </section>

      <section className="home-paths">
        <div className="container">
          <Reveal variant="up">
            <div className="home-paths-head">
              <div>
                <span className="manifesto-index">{t('home.paths')}</span>
                <h2>{t('home.pathsTitle')}</h2>
                <p>{t('home.pathsCopy')}</p>
              </div>
              <Link to="/services" className="text-arrow-link">
                {t('nav.services')}
                <span>↗</span>
              </Link>
            </div>
          </Reveal>

          <div className="home-paths-layout">
            <Reveal variant="clip" delay={1}>
              <div className="home-paths-visual lux-media" key={activePath}>
                <img
                  src={theme === 'dark' ? active.imageDark : active.image}
                  alt={t(`home.path.${activePath}.title`)}
                />
              </div>
            </Reveal>

            <div className="home-paths-panel">
              <div className="home-paths-tabs" role="tablist" aria-label={t('home.pathsTitle')}>
                {PATHS.map((path) => (
                  <button
                    type="button"
                    key={path.id}
                    role="tab"
                    aria-selected={activePath === path.id}
                    className={activePath === path.id ? 'is-active' : ''}
                    onClick={() => setActivePath(path.id)}
                  >
                    {t(`home.path.${path.id}.title`)}
                  </button>
                ))}
              </div>

              <Reveal variant="right" delay={2}>
                <div className="home-paths-detail" key={activePath}>
                  <h3>{t(`home.path.${activePath}.title`)}</h3>
                  <p>{t(`home.path.${activePath}.copy`)}</p>
                  <ul>
                    {points.map((point) => (
                      <li key={point} className="stagger-child">
                        <span>✓</span>
                        {point}
                      </li>
                    ))}
                  </ul>
                  <div className="inline-actions">
                    {activePath === 'technical' ? (
                      <Link to={contactTo} className="btn btn-primary">
                        {t('home.contact')}
                      </Link>
                    ) : (
                      <>
                        <Link
                          to={`/projects?category=${activePath}`}
                          className="btn btn-primary"
                        >
                          {t('home.pathsCta')}
                        </Link>
                        <Link to={contactTo} className="btn btn-secondary">
                          {t('home.contact')}
                        </Link>
                      </>
                    )}
                  </div>
                </div>
              </Reveal>
            </div>
          </div>
        </div>
      </section>

      <section className="editorial-cta">
        <div className="editorial-cta-bleed" aria-hidden="true">
          <div className="editorial-cta-orbit" />
        </div>
        <div className="container">
          <Reveal variant="scale" delay={1}>
            <div className="editorial-cta-inner">
              <span className="manifesto-index">{t('home.next')}</span>
              <h2>
                {t('home.lets')}
                <em>{t('home.build')}</em>
              </h2>
              <div className="editorial-cta-bottom">
                <p>{t('home.ctaCopy')}</p>
                <div className="hero-circle-wrap">
                  <Link to={contactTo} className="hero-circle-link light">
                    <span>{t('home.contact')}</span>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M5 19 19 5M8 5h11v11" stroke="currentColor" strokeWidth="1.6" />
                    </svg>
                  </Link>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="home-journey" aria-labelledby="home-journey-title">
        <div className="container">
          <div className="home-journey-panel">
            <div className="home-journey-heading">
              <span className="manifesto-index">{t('home.journey')}</span>
              <h2 id="home-journey-title">{t('home.journeyTitle')}</h2>
              <p>{t('home.journeyCopy')}</p>
            </div>

            <div className="home-journey-track" aria-hidden="true">
              <span className="home-journey-track-fill" />
              <span className="home-journey-track-marker" />
              {[1, 2, 3, 4].map((step) => (
                <span className="home-journey-track-node" key={step}>{`0${step}`}</span>
              ))}
            </div>

            <ol className="home-journey-steps">
              {[1, 2, 3, 4].map((step) => (
                <li key={step}>
                  <span className="home-journey-step-number">{`0${step}`}</span>
                  <h3>{t(`home.step${step}`)}</h3>
                  <p>{t(`home.step${step}Copy`)}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>
    </>
  )
}
