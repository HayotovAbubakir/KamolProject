import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/useApp'

const FALLBACK_MEDIA = {
  interior: '/kamol-interior-day.png',
  technical: '/kamol-modern-villa-day.png',
  exterior: '/kamol-modern-villa-day.png',
}
const FALLBACK_DEFAULT = '/kamol-modern-villa-day.png'
const FALLBACK_IMAGES = [FALLBACK_MEDIA.interior, FALLBACK_DEFAULT]
const VISIBLE_CARDS = 3
const MIN_CARDS = 15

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

export default function HeroRenderCarousel() {
  const { projects, locale, t } = useApp()
  const [activeIndex, setActiveIndex] = useState(0)
  const slides = useMemo(() => {
    const projectSlides = (projects || []).flatMap((project, projectIndex) => {
      const renders = (project.gallery || [])
        .filter((item) => (typeof item === 'string' ? Boolean(item) : item?.showBeforePurchase !== false))
        .map((item) => (typeof item === 'string' ? item : item?.url))
        .filter(Boolean)

      const renderSlides = renders.map((src, index) =>
        makeProjectSlide(project, src, index, true),
      )
      const projectCards = [...renderSlides]
      for (let index = 0; projectCards.length < 2; index += 1) {
        projectCards.push(makeFallbackSlide(project, `${projectIndex}-${index}`))
      }
      return projectCards
    })

    const minimum = Math.max(MIN_CARDS, (projects || []).length * 2)
    if (!(projects || []).length) {
      return Array.from({ length: minimum }, (_, index) => makeFallbackSlide(null, index))
    }

    const paddedSlides = [...projectSlides]
    let fallbackIndex = 0
    while (paddedSlides.length < minimum) {
      const project = projects[fallbackIndex % projects.length]
      paddedSlides.push(makeFallbackSlide(project, `collection-${fallbackIndex}`))
      fallbackIndex += 1
    }
    return paddedSlides
  }, [projects])

  const currentSlides = Array.from({ length: Math.min(VISIBLE_CARDS, slides.length) }, (_, offset) =>
    slides[((activeIndex % slides.length) + offset) % slides.length],
  )
  const selectedIndex = activeIndex % slides.length

  const move = (direction) => {
    setActiveIndex((current) => (current + direction + slides.length) % slides.length)
  }

  return (
    <div
      className="hero-render-carousel"
      role="region"
      aria-roledescription="carousel"
      aria-label={t('home.heroGallery')}
    >
      <div className="hero-render-cards">
        {currentSlides.map((slide, index) => {
          const projectName = localizedText(slide.projectName, locale)
          const slideNumber = ((selectedIndex + index) % slides.length) + 1
          const description = t(slide.isRender ? 'home.heroRenderType' : 'home.heroFallbackType')
          const linkLabel = projectName
            ? `${projectName} — ${description} ${slideNumber}. ${t('home.heroOpenProject')}`
            : `${description} ${slideNumber}. ${t('home.projectsCta')}`
          const href = slide.project
            ? `/projects/${encodeURIComponent(slide.project.id)}`
            : '/projects'

          return (
            <Link
              key={slide.id}
              className={`hero-render-card hero-render-card-${index + 1}`}
              to={href}
              aria-label={linkLabel}
            >
              <img
                src={slide.src}
                alt=""
                loading={index === 0 ? 'eager' : 'lazy'}
                decoding="async"
                fetchPriority={index === 0 ? 'high' : 'auto'}
              />
            </Link>
          )
        })}
      </div>

      <div className="hero-render-controls">
        <button type="button" onClick={() => move(-1)} aria-label={t('home.heroPrevious')}>
          <span aria-hidden="true">←</span>
        </button>
        <span role="status" aria-live="polite" aria-atomic="true">
          {String(selectedIndex + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
        </span>
        <button type="button" onClick={() => move(1)} aria-label={t('home.heroNext')}>
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </div>
  )
}
