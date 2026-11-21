import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/useApp'
import { imageSrcSet, withImageWidth } from '../lib/imageVariants'
import { getProjectRenderImages } from '../lib/projectRenders'

const FALLBACK_MEDIA = {
  interior: '/kamol-interior-day.png',
  technical: '/kamol-modern-villa-day.png',
  exterior: '/kamol-modern-villa-day.png',
}
const FALLBACK_DEFAULT = '/kamol-modern-villa-day.png'
const FALLBACK_IMAGES = [FALLBACK_MEDIA.interior, FALLBACK_DEFAULT]
const VISIBLE_CARDS = 3
const AUTOPLAY_MS = 3000

function localizedText(value, locale) {
  if (typeof value === 'string') return value
  return value?.[locale] || value?.uz || value?.en || value?.ru || ''
}

function fallbackFor(project) {
  return FALLBACK_MEDIA[project?.category] || FALLBACK_DEFAULT
}

function makeProjectSlide(project, src, index, isRender) {
  return {
    id: `${project.id}-${isRender ? 'render' : 'intro'}-${index}`,
    project,
    projectName: project.name,
    src,
    isRender,
  }
}

function makeFallbackSlide(project, index) {
  return {
    id: `intro-${project?.id || 'projects'}-${index}`,
    project,
    projectName: project?.name || '',
    src: project ? fallbackFor(project) : FALLBACK_IMAGES[index % FALLBACK_IMAGES.length],
    isRender: false,
  }
}

export default function HeroRenderCarousel({ initialBackgroundImage, onSelectBackground }) {
  const { projects, locale, t, savedIds, toggleSaved } = useApp()
  const [activeIndexOverride, setActiveIndexOverride] = useState(null)
  const [selectedBackgroundId, setSelectedBackgroundId] = useState('')
  const [backgroundAnnouncement, setBackgroundAnnouncement] = useState('')
  const carouselRef = useRef(null)
  const autoplayPausedRef = useRef(false)
  const activeIndexRef = useRef(0)

  useEffect(() => {
    const carousel = carouselRef.current
    if (!carousel) return undefined

    const panels = Array.from(carousel.querySelectorAll('.hero-render-project-details, .hero-render-strip'))
    let raised = false
    let hovering = false
    let idleTimer = 0

    const setLift = (value) => {
      carousel.style.setProperty('--hero-dock-lift', `${value}px`)
    }
    const neededLift = () => {
      const frame = carousel.getBoundingClientRect()
      const viewBottom = visibleBottom()
      if (frame.top > viewBottom * 0.6) return 0
      const restBottom = Math.max(
        ...panels.map((panel) => frame.bottom - parseFloat(getComputedStyle(panel).bottom || '0')),
      )
      return Math.max(0, Math.round(restBottom - (viewBottom - 24)))
    }
    const visibleBottom = () => {
      const viewportScreenTop = window.screenY + Math.max(0, window.outerHeight - window.innerHeight)
      const screenBottom = (window.screen.availTop || 0) + window.screen.availHeight
      const bottom = Math.min(window.innerHeight, screenBottom - viewportScreenTop)
      return bottom > window.innerHeight * 0.5 ? bottom : window.innerHeight
    }
    const lower = () => {
      if (hovering) return
      raised = false
      carousel.classList.remove('is-raised')
      setLift(0)
    }
    const handleMove = (event) => {
      if (event.pointerType !== 'mouse') return
      const next = neededLift()
      window.clearTimeout(idleTimer)
      if (!next) {
        if (raised) lower()
        return
      }
      raised = true
      carousel.classList.add('is-raised')
      setLift(next)
      idleTimer = window.setTimeout(lower, 1400)
    }
    const handleScroll = () => {
      if (raised) setLift(neededLift())
    }
    const handleEnter = () => {
      hovering = true
      autoplayPausedRef.current = true
      window.clearTimeout(idleTimer)
    }
    const handleLeave = () => {
      hovering = false
      autoplayPausedRef.current = false
      window.clearTimeout(idleTimer)
      idleTimer = window.setTimeout(lower, 1400)
    }

    window.addEventListener('pointermove', handleMove, { passive: true })
    window.addEventListener('scroll', handleScroll, { passive: true })
    panels.forEach((panel) => {
      panel.addEventListener('mouseenter', handleEnter)
      panel.addEventListener('mouseleave', handleLeave)
    })
    return () => {
      window.clearTimeout(idleTimer)
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('scroll', handleScroll)
      panels.forEach((panel) => {
        panel.removeEventListener('mouseenter', handleEnter)
        panel.removeEventListener('mouseleave', handleLeave)
      })
      carousel.style.removeProperty('--hero-dock-lift')
    }
  }, [])
  const slides = useMemo(() => {
    const renderSlides = (projects || []).flatMap((project) =>
      getProjectRenderImages(project).map((src, index) => makeProjectSlide(project, src, index, true)),
    )
    if (renderSlides.length) return renderSlides
    return Array.from({ length: 3 }, (_, index) => makeFallbackSlide(null, index))
  }, [projects])

  const matchingBackgroundIndex = slides.findIndex(
    (slide) => slide.isRender && slide.src === initialBackgroundImage,
  )
  const defaultIndex = matchingBackgroundIndex >= 0 ? matchingBackgroundIndex : 0
  const activeIndex = activeIndexOverride ?? defaultIndex
  const defaultSlide = matchingBackgroundIndex >= 0 ? slides[matchingBackgroundIndex] : null
  const selectedSlide = slides.find((slide) => slide.id === selectedBackgroundId) || defaultSlide
  const effectiveSelectedBackgroundId = selectedSlide?.id || ''

  const currentSlides = Array.from({ length: Math.min(VISIBLE_CARDS, slides.length) }, (_, offset) =>
    slides[((activeIndex % slides.length) + offset) % slides.length],
  )
  const selectedIndex = activeIndex % slides.length
  const detailsSlide = selectedSlide || slides[selectedIndex]
  const selectedProject = detailsSlide?.project
  const selectedProjectName = localizedText(selectedProject?.name, locale)
  const selectedProjectDescription = localizedText(selectedProject?.description, locale)
  const selectedProjectIsSaved = selectedProject ? savedIds.includes(selectedProject.id) : false
  const projectMeta = []

  if (Number(selectedProject?.price) > 0) {
    projectMeta.push(`$${Number(selectedProject.price).toLocaleString(locale)}`)
  }
  if (selectedProject?.areaSqm) projectMeta.push(`${selectedProject.areaSqm} m²`)
  if (selectedProject?.stories != null) {
    projectMeta.push(`${selectedProject.stories} ${t('plan.stories')}`)
  }
  if (projectMeta.length < 3 && selectedProject?.projectCode) {
    projectMeta.push(`${t('cart.projectId')} #${selectedProject.projectCode}`)
  }

  const selectSlide = useCallback((index, { announce = true } = {}) => {
    if (!slides.length) return
    const nextIndex = ((index % slides.length) + slides.length) % slides.length
    const slide = slides[nextIndex]
    const projectName = localizedText(slide.projectName, locale)
    const description = t(slide.isRender ? 'home.heroRenderType' : 'home.heroFallbackType')

    setActiveIndexOverride(nextIndex)
    setSelectedBackgroundId(slide.id)
    onSelectBackground(slide.src)
    if (announce) {
      setBackgroundAnnouncement(
        `${projectName || description}, ${nextIndex + 1} / ${slides.length}. ${t('home.heroBackgroundSelected')}`,
      )
    }
  }, [locale, onSelectBackground, slides, t])

  activeIndexRef.current = activeIndex

  useEffect(() => {
    if (slides.length <= 1) return undefined
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return undefined
    }

    const advance = () => {
      if (autoplayPausedRef.current || document.hidden) return
      const next = (activeIndexRef.current + 1) % slides.length
      selectSlide(next, { announce: false })
    }

    const timer = window.setInterval(advance, AUTOPLAY_MS)
    return () => window.clearInterval(timer)
  }, [selectSlide, slides.length])

  useEffect(() => {
    if (slides.length < 2) return undefined
    const next = slides[(activeIndex + 1) % slides.length]
    if (!next?.src) return undefined
    const img = new Image()
    img.decoding = 'async'
    img.src = withImageWidth(next.src, 1280)
    return undefined
  }, [activeIndex, slides])

  const move = (direction) => {
    selectSlide(activeIndex + direction)
  }

  return (
    <div
      ref={carouselRef}
      className="hero-render-carousel"
      role="region"
      aria-roledescription="carousel"
      aria-label={t('home.heroGallery')}
    >
      <div className="hero-render-project-details">
        <h1 className="hero-render-hidden-heading" id="home-hero-heading">
          {t('home.heroGallery')}
        </h1>
        {selectedProjectDescription ? (
          <p className="hero-render-project-description">{selectedProjectDescription}</p>
        ) : null}
        {projectMeta.length ? (
          <ul className="hero-render-project-meta">
            {projectMeta.slice(0, 3).map((item) => <li key={item}>{item}</li>)}
          </ul>
        ) : null}
        {selectedProject ? (
          <div className="hero-render-project-actions">
            <Link
              className="hero-render-action hero-render-action-open"
              to={`/projects/${encodeURIComponent(selectedProject.id)}`}
            >
              {t('home.heroOpenProject')}
              <span className="hero-render-action-icon" aria-hidden="true">↗</span>
            </Link>
            <button
              type="button"
              className={`hero-render-action hero-render-action-save${selectedProjectIsSaved ? ' is-saved' : ''}`}
              onClick={() => toggleSaved(selectedProject.id)}
              aria-label={`${t('projects.save')}: ${selectedProjectName}`}
              aria-pressed={selectedProjectIsSaved}
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill={selectedProjectIsSaved ? 'currentColor' : 'none'}
                aria-hidden="true"
              >
                <path d="M6 4h12v16l-6-4-6 4V4Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
              </svg>
              {t('projects.save')}
            </button>
          </div>
        ) : null}
      </div>

      <div className="hero-render-strip">
        <div className="hero-render-cards">
          {currentSlides.map((slide, offset) => {
            const projectName = localizedText(slide.projectName, locale)
            const slideIndex = (selectedIndex + offset) % slides.length
            const slideNumber = slideIndex + 1
            const description = t(slide.isRender ? 'home.heroRenderType' : 'home.heroFallbackType')
            const buttonLabel = `${projectName ? `${projectName} — ` : ''}${description} ${slideNumber}. ${t('home.heroSetBackground')}`
            const isSelected = effectiveSelectedBackgroundId === slide.id

            return (
              <button
                key={slide.id}
                type="button"
                className={`hero-render-card hero-render-card-${offset + 1}${isSelected ? ' is-selected' : ''}`}
                aria-label={buttonLabel}
                aria-pressed={isSelected}
                onClick={() => selectSlide(slideIndex)}
              >
                <img
                  src={withImageWidth(slide.src, 640)}
                  srcSet={imageSrcSet(slide.src)}
                  sizes="(max-width: 760px) 30vw, 200px"
                  alt=""
                  loading={offset === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  draggable={false}
                  fetchPriority={offset === 0 ? 'high' : 'low'}
                />
              </button>
            )
          })}
        </div>

        <div className="hero-render-controls">
          <button type="button" onClick={() => move(-1)} aria-label={t('home.heroPrevious')}>
            <span aria-hidden="true">←</span>
          </button>
          <span aria-hidden="true">
            {String(selectedIndex + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
          </span>
          <button type="button" onClick={() => move(1)} aria-label={t('home.heroNext')}>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>
      <span className="hero-render-announcement" role="status" aria-live="polite" aria-atomic="true">
        {backgroundAnnouncement}
      </span>
    </div>
  )
}
