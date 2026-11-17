import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Reveal from '../components/Reveal'
import ConstructionFilm from '../components/ConstructionFilm'
import HeroRenderCarousel from '../components/HeroRenderCarousel'
import ProjectSlider from '../components/ProjectSlider'
import SocialRail from '../components/SocialRail'
import HomeChatSection from '../components/HomeChatSection'
import { useApp } from '../context/useApp'
import { getProjectRenderImages } from '../lib/projectRenders'

const HERO_BACKGROUND_KEY = 'kp-hero-background'

function ctaCursorEnabled() {
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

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
  const navigate = useNavigate()
  const ctaRef = useRef(null)
  const ctaCursorRef = useRef(null)

  useEffect(() => {
    const section = ctaRef.current
    const cursor = ctaCursorRef.current
    if (!section || !cursor || !ctaCursorEnabled()) return undefined

    const MAGNET_MAX = 156
    const HIT_PAD = { x: 72, top: 48, bottom: 160 }
    let anchorX = 0
    let anchorY = 0
    let x = 0
    let y = 0
    let targetX = 0
    let targetY = 0
    let engaged = false
    let frame = 0

    const syncAnchor = () => {
      x = 0
      y = 0
      targetX = 0
      targetY = 0
      cursor.style.transform = ''
      const rect = cursor.getBoundingClientRect()
      anchorX = rect.left + rect.width / 2
      anchorY = rect.top + rect.height / 2
    }

    const tick = () => {
      x += (targetX - x) * 0.19
      y += (targetY - y) * 0.19
      cursor.style.transform = `translate3d(${x}px, ${y}px, 0)`
      const settling =
        Math.hypot(targetX - x, targetY - y) > 0.35 || Math.hypot(targetX, targetY) > 0.35
      if (engaged || settling) frame = requestAnimationFrame(tick)
      else frame = 0
    }

    const ensureTick = () => {
      if (!frame) frame = requestAnimationFrame(tick)
    }

    const pointInside = (clientX, clientY) => {
      const rect = section.getBoundingClientRect()
      return (
        clientX >= rect.left - HIT_PAD.x
        && clientX <= rect.right + HIT_PAD.x
        && clientY >= rect.top - HIT_PAD.top
        && clientY <= rect.bottom + HIT_PAD.bottom
      )
    }

    const aimAt = (clientX, clientY) => {
      let dx = clientX - anchorX
      let dy = clientY - anchorY
      const distance = Math.hypot(dx, dy)
      if (distance > MAGNET_MAX) {
        const scale = MAGNET_MAX / distance
        dx *= scale
        dy *= scale
      }
      targetX = dx
      targetY = dy
      ensureTick()
    }

    const disengage = () => {
      if (!engaged) return
      engaged = false
      targetX = 0
      targetY = 0
      section.classList.remove('is-cursor-active')
      cursor.classList.remove('is-magnetic-active')
      ensureTick()
    }

    const onSectionEnter = (event) => {
      if (event.pointerType !== 'mouse') return
      engaged = true
      syncAnchor()
      section.classList.add('is-cursor-active')
      cursor.classList.add('is-magnetic-active')
      aimAt(event.clientX, event.clientY)
    }

    const onWindowMove = (event) => {
      if (!engaged || event.pointerType !== 'mouse') return
      if (!pointInside(event.clientX, event.clientY)) {
        disengage()
        return
      }
      if (Math.abs(event.clientX - anchorX) > 0.5 || Math.abs(event.clientY - anchorY) > 0.5) {
        aimAt(event.clientX, event.clientY)
      }
    }

    const onResize = () => {
      if (!engaged) syncAnchor()
      else disengage()
    }

    section.addEventListener('pointerenter', onSectionEnter)
    window.addEventListener('pointermove', onWindowMove, { passive: true })
    window.addEventListener('resize', onResize, { passive: true })
    syncAnchor()

    return () => {
      cancelAnimationFrame(frame)
      section.removeEventListener('pointerenter', onSectionEnter)
      window.removeEventListener('pointermove', onWindowMove)
      window.removeEventListener('resize', onResize)
      section.classList.remove('is-cursor-active')
      cursor.classList.remove('is-magnetic-active')
      cursor.style.transform = ''
    }
  }, [])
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

      {isAuthenticated ? (
        <HomeChatSection />
      ) : (
        <section
          ref={ctaRef}
          className="editorial-cta"
          onClick={(event) => {
            if (!ctaCursorEnabled() || event.target.closest('a, button')) return
            navigate(contactTo)
          }}
        >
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
                  <div className="hero-circle-wrap" ref={ctaCursorRef}>
                    <span className="hero-circle-halo" aria-hidden="true" />
                    <Link to={contactTo} className="hero-circle-link light">
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <path d="M7 17 17 7M9 7h8v8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      <span>{t('home.contact')}</span>
                    </Link>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </section>
      )}

    </>
  )
}
