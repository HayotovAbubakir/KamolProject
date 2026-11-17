import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Reveal from '../components/Reveal'
import ConstructionFilm from '../components/ConstructionFilm'
import HeroRenderCarousel from '../components/HeroRenderCarousel'
import ProjectSlider from '../components/ProjectSlider'
import SocialRail from '../components/SocialRail'
import HomeChatSection from '../components/HomeChatSection'
import { useApp } from '../context/useApp'
import { getProjectRenderImages } from '../lib/projectRenders'

const HERO_BACKGROUND_KEY = 'kp-hero-background'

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
  const { projects, locale, t, theme, isOwner, isAuthenticated, socialContent } = useApp()
  const contactTo = isOwner
    ? '/owner?tab=chat'
    : (isAuthenticated ? '/messages' : '/contact')
  const [activePath, setActivePath] = useState('exterior')
  const [heroBackgroundImage, setHeroBackgroundImage] = useState(null)
  const [heroRandomSeed] = useState(() => Math.random())
  const initialHeroBackground = useMemo(() => {
    const renders = projects.flatMap((project) => getProjectRenderImages(project))
    if (!renders.length) return null
    let saved
    try {
      saved = window.localStorage.getItem(HERO_BACKGROUND_KEY)
    } catch {
      saved = null
    }
    return renders.includes(saved) ? saved : renders[Math.floor(heroRandomSeed * renders.length)]
  }, [heroRandomSeed, projects])
  useEffect(() => {
    if (!initialHeroBackground) return
    try {
      window.localStorage.setItem(HERO_BACKGROUND_KEY, initialHeroBackground)
    } catch {
      return
    }
  }, [initialHeroBackground])
  const selectHeroBackground = (image) => {
    setHeroBackgroundImage(image)
    try {
      window.localStorage.setItem(HERO_BACKGROUND_KEY, image)
    } catch {
      return
    }
  }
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
        <ConstructionFilm backgroundImage={heroBackgroundImage || initialHeroBackground} />

        <HeroRenderCarousel
          initialBackgroundImage={initialHeroBackground}
          onSelectBackground={selectHeroBackground}
        />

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
                  alt={t(`home.path.${activePath}.imageAlt`)}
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
                        {t(isAuthenticated ? 'account.messages' : 'home.contact')}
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
                          {t(isAuthenticated ? 'account.messages' : 'home.contact')}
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

      {isAuthenticated ? (
        <HomeChatSection />
      ) : (
        <section className="home-close">
          <div className="container">
            <article className="home-close-card">
              <div className="home-close-copy">
                <span className="section-kicker">{t('home.next')}</span>
                <h2>
                  {t('home.lets')}
                  {' '}
                  <em>{t('home.build')}</em>
                </h2>
                <p>{t('home.ctaCopy')}</p>
              </div>
              <Link to={contactTo} className="home-close-action hero-circle-link light">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M7 17 17 7M9 7h8v8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>{t('home.contact')}</span>
              </Link>
            </article>
          </div>
        </section>
      )}

    </>
  )
}
