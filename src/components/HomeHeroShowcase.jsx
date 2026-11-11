import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/useApp'
import { imageSrcSet, withImageWidth } from '../lib/imageVariants'

const EMPTY_SHOWCASE = [
  {
    id: 'showcase-exterior',
    image: '/kamol-modern-villa-day.png',
    darkImage: '/kamol-modern-villa.png',
    titleKey: 'home.path.exterior.title',
    descriptionKey: 'home.path.exterior.copy',
  },
  {
    id: 'showcase-interior',
    image: '/kamol-interior-day.png',
    darkImage: '/kamol-interior-night.png',
    titleKey: 'home.path.interior.title',
    descriptionKey: 'home.path.interior.copy',
  },
  {
    id: 'showcase-technical',
    image: '/kamol-cadastre-day.png',
    darkImage: '/kamol-cadastre-night.png',
    titleKey: 'home.path.technical.title',
    descriptionKey: 'home.path.technical.copy',
  },
]

function projectImage(project) {
  if (project.coverImage) return project.coverImage
  const preview = (project.gallery || []).find((item) => {
    if (typeof item === 'string') return Boolean(item)
    return item?.showBeforePurchase !== false && Boolean(item?.url)
  })
  return typeof preview === 'string' ? preview : preview?.url || ''
}

function randomId(items) {
  if (!items.length) return null
  return items[Math.floor(Math.random() * items.length)].id
}

export default function HomeHeroShowcase({ projects, locale }) {
  const { t, theme, savedIds, toggleSaved } = useApp()
  const sectionRef = useRef(null)
  const wipeRef = useRef(null)
  const cardRefs = useRef({})
  const focusSelectedCard = useRef(false)
  const slides = useMemo(() => {
    const projectSlides = projects
      .filter((project) => project.category !== 'technical')
      .map((project) => ({
        id: project.id,
        project,
        image: projectImage(project),
        title: project.name,
        description:
          project.description?.[locale] || project.description?.uz || t('home.heroCopy'),
      }))
      .filter((slide) => slide.image)

    if (projectSlides.length) return projectSlides

    return EMPTY_SHOWCASE.map((item) => ({
      ...item,
      image: theme === 'dark' ? item.darkImage : item.image,
      title: t(item.titleKey),
      description: t(item.descriptionKey),
      isFallback: true,
    }))
  }, [locale, projects, t, theme])

  const defaultActiveId = useMemo(() => randomId(slides), [slides])
  const [activeId, setActiveId] = useState(null)
  const [wipe, setWipe] = useState(null)
  const [wipeReady, setWipeReady] = useState(false)
  const [isTransitioning, setIsTransitioning] = useState(false)
  const selectedId = slides.some((slide) => slide.id === activeId) ? activeId : defaultActiveId
  const activeIndex = Math.max(0, slides.findIndex((slide) => slide.id === selectedId))
  const activeSlide = slides[activeIndex]
  const visibleSlides = Array.from(
    { length: Math.min(3, slides.length) },
    (_, offset) => slides[(activeIndex + offset) % slides.length],
  )

  useEffect(() => {
    if (!activeId || !focusSelectedCard.current) return
    const selectedCard = cardRefs.current[activeId]
    if (selectedCard) {
      selectedCard.focus()
      focusSelectedCard.current = false
    }
  }, [activeId])

  useEffect(() => {
    if (!wipe || !wipeReady || !wipeRef.current) return undefined

    const node = wipeRef.current
    const radius = Math.max(window.innerWidth, window.innerHeight) * 1.5
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const animation = node.animate(
      [
        { clipPath: `circle(0px at ${wipe.x}px ${wipe.y}px)` },
        { clipPath: `circle(${radius}px at ${wipe.x}px ${wipe.y}px)` },
      ],
      {
        duration: reducedMotion ? 0 : 1050,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
        fill: 'forwards',
      },
    )

    animation.onfinish = () => {
      setActiveId(wipe.slide.id)
      setWipe(null)
      setWipeReady(false)
      setIsTransitioning(false)
    }

    return () => animation.cancel()
  }, [wipe, wipeReady])

  const selectSlide = (slide, source) => {
    if (!slide || slide.id === selectedId || isTransitioning) return

    const sectionRect = sectionRef.current?.getBoundingClientRect()
    const sourceRect = source?.getBoundingClientRect()
    const x = sourceRect && sectionRect
      ? sourceRect.left + sourceRect.width / 2 - sectionRect.left
      : window.innerWidth / 2
    const y = sourceRect && sectionRect
      ? sourceRect.top + sourceRect.height / 2 - sectionRect.top
      : window.innerHeight / 2

    setIsTransitioning(true)
    setWipe({ slide, x, y })
  }

  const moveSlide = (direction, source, shouldFocusCard = false) => {
    if (slides.length < 2 || isTransitioning) return
    const nextIndex = (activeIndex + direction + slides.length) % slides.length
    const nextSlide = slides[nextIndex]
    focusSelectedCard.current = shouldFocusCard
    selectSlide(nextSlide, cardRefs.current[nextSlide.id] || source)
  }

  const handleKeyDown = (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (event.target instanceof HTMLElement && event.target.isContentEditable) return
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return

    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      moveSlide(-1, event.target, true)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      moveSlide(1, event.target, true)
    }
  }

  const saved = activeSlide?.project && savedIds.includes(activeSlide.project.id)
  const title = activeSlide?.isFallback
    ? `${t('home.titleA')} ${t('home.titleB')}`
    : activeSlide?.title || `${t('home.titleA')} ${t('home.titleB')}`

  return (
    <section
      ref={sectionRef}
      className="home-showcase-hero"
      aria-labelledby="home-showcase-title"
    >
      {activeSlide ? (
        <img
          key={activeSlide.id}
          className="home-showcase-background"
          src={withImageWidth(activeSlide.image, 1920)}
          srcSet={imageSrcSet(activeSlide.image)}
          sizes="100vw"
          alt={`${activeSlide.title} — ${t('home.showcaseImageAlt')}`}
          fetchPriority="high"
          decoding="async"
        />
      ) : null}

      {wipe ? (
        <div ref={wipeRef} className="home-showcase-wipe" aria-hidden="true">
          <img
            src={withImageWidth(wipe.slide.image, 1920)}
            srcSet={imageSrcSet(wipe.slide.image)}
            sizes="100vw"
            alt=""
            onLoad={() => setWipeReady(true)}
            onError={() => {
              setWipe(null)
              setWipeReady(false)
              setIsTransitioning(false)
            }}
          />
        </div>
      ) : null}

      <div className="home-showcase-copy">
        <h1 id="home-showcase-title">{title}</h1>
        <p>{activeSlide?.description || t('home.heroCopy')}</p>
        <div className="home-showcase-actions">
          {activeSlide?.project ? (
            <>
              <button
                type="button"
                className={`home-showcase-save${saved ? ' is-saved' : ''}`}
                aria-pressed={Boolean(saved)}
                onClick={() => toggleSaved(activeSlide.project.id)}
              >
                <svg viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'} aria-hidden="true">
                  <path
                    d="M6 4.75h12v15l-6-3.8-6 3.8v-15Z"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinejoin="round"
                  />
                </svg>
                {saved ? t('projects.saved') : t('projects.save')}
              </button>
              <Link
                to={`/projects/${encodeURIComponent(activeSlide.project.id)}`}
                className="home-showcase-open"
              >
                {t('home.viewProject')}
                <span aria-hidden="true">↗</span>
              </Link>
            </>
          ) : (
            <Link to="/projects" className="home-showcase-open">
              {t('home.projectsCta')}
              <span aria-hidden="true">↗</span>
            </Link>
          )}
        </div>
      </div>

      <div
        className={`home-showcase-rail${isTransitioning ? ' is-transitioning' : ''}`}
        role="region"
        aria-roledescription="carousel"
        aria-label={t('home.projectCarousel')}
        aria-busy={isTransitioning}
        onKeyDown={handleKeyDown}
      >
        <div className="home-showcase-cards">
          {visibleSlides.map((slide) => (
            <button
              key={slide.id}
              ref={(node) => {
                if (node) cardRefs.current[slide.id] = node
                else delete cardRefs.current[slide.id]
              }}
              type="button"
              className={`home-showcase-card${slide.id === selectedId ? ' is-active' : ''}`}
              aria-label={`${t('home.viewProject')}: ${slide.title}`}
              aria-pressed={slide.id === selectedId}
              aria-disabled={isTransitioning}
              onClick={(event) => selectSlide(slide, event.currentTarget)}
            >
              <img
                src={withImageWidth(slide.image, 640)}
                srcSet={imageSrcSet(slide.image)}
                sizes="(max-width: 760px) 65vw, 19vw"
                alt=""
                loading="lazy"
                decoding="async"
                draggable="false"
              />
              <span className="home-showcase-card-shade" />
              <span className="home-showcase-card-title">{slide.title}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="home-showcase-controls">
        <button
          type="button"
          aria-label={t('home.previousProject')}
          aria-disabled={slides.length < 2 || isTransitioning}
          onClick={(event) => moveSlide(-1, event.currentTarget)}
        >
          <span aria-hidden="true">←</span>
        </button>
        <span className="home-showcase-count">
          {String(activeIndex + 1).padStart(2, '0')}
          <i />
          {String(slides.length).padStart(2, '0')}
        </span>
        <button
          type="button"
          aria-label={t('home.nextProject')}
          aria-disabled={slides.length < 2 || isTransitioning}
          onClick={(event) => moveSlide(1, event.currentTarget)}
        >
          <span aria-hidden="true">→</span>
        </button>
      </div>
      <span className="home-showcase-announcement" role="status" aria-atomic="true">
        {activeSlide?.title}, {activeIndex + 1} / {slides.length}
      </span>
    </section>
  )
}
