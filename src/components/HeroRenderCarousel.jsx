import { useMemo, useState } from 'react'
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

export default function HeroRenderCarousel({ initialBackgroundImage, onSelectBackground }) {
  const { projects, locale, t, savedIds, toggleSaved } = useApp()
  const [activeIndexOverride, setActiveIndexOverride] = useState(null)
  const [selectedBackgroundId, setSelectedBackgroundId] = useState('')
  const [backgroundAnnouncement, setBackgroundAnnouncement] = useState('')
  const slides = useMemo(() => {
    const projectSlides = (projects || []).flatMap((project, projectIndex) => {
      const renderSlides = getProjectRenderImages(project).map((src, index) =>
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
  if (selectedProject?.bedrooms != null) {
    projectMeta.push(`${selectedProject.bedrooms} ${t('plan.beds')}`)
  }
  if (selectedProject?.stories != null) {
    projectMeta.push(`${selectedProject.stories} ${t('plan.stories')}`)
  }
  if (projectMeta.length < 3 && selectedProject?.projectCode) {
    projectMeta.push(`${t('cart.projectId')} #${selectedProject.projectCode}`)
  }

  const selectSlide = (index, origin = null) => {
    const nextIndex = (index + slides.length) % slides.length
    const slide = slides[nextIndex]
    const projectName = localizedText(slide.projectName, locale)
    const description = t(slide.isRender ? 'home.heroRenderType' : 'home.heroFallbackType')

    setActiveIndexOverride(nextIndex)
    setSelectedBackgroundId(slide.id)
    onSelectBackground(slide.src, origin)
    setBackgroundAnnouncement(
      `${projectName || description}, ${nextIndex + 1} / ${slides.length}. ${t('home.heroBackgroundSelected')}`,
    )
  }

  const move = (direction) => {
    selectSlide(activeIndex + direction)
  }

  return (
    <div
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
                onClick={(event) => {
                  const bounds = event.currentTarget.getBoundingClientRect()
                  const heroBounds = event.currentTarget.closest('.home-hero').getBoundingClientRect()
                  selectSlide(slideIndex, {
                    x: bounds.left + bounds.width / 2 - heroBounds.left,
                    y: bounds.top + bounds.height / 2 - heroBounds.top,
                  })
                }}
              >
                <img
                  src={withImageWidth(slide.src, 640)}
                  srcSet={imageSrcSet(slide.src)}
                  sizes="(max-width: 760px) 30vw, 200px"
                  alt=""
                  loading="eager"
                  decoding="async"
                  draggable={false}
                  fetchPriority={offset === 0 ? 'high' : 'auto'}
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
