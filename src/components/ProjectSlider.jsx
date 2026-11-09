import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import ProjectVisual from './ProjectVisual'
import { useApp } from '../context/useApp'
import { imageSrcSet, withImageWidth } from '../lib/imageVariants'

const PLACEHOLDER_TONES = ['teal', 'blue', 'ember']

function buildPlaceholders(labels) {
  return PLACEHOLDER_TONES.map((tone, index) => ({
    id: `placeholder-${index + 1}`,
    name: labels.title,
    description: {
      uz: labels.copy,
      ru: labels.copy,
      en: labels.copy,
    },
    tone,
    placeholder: true,
  }))
}

export default function ProjectSlider({ projects, locale, viewLabel, emptyTitle, emptyCopy }) {
  const { toggleProjectLike } = useApp()
  const slides = useMemo(() => {
    if (projects?.length) return projects
    return buildPlaceholders({
      title: emptyTitle || 'Tez orada',
      copy: emptyCopy || 'Yangi loyihalar qo‘shilmoqda.',
    })
  }, [projects, emptyTitle, emptyCopy])

  const [activeIndex, setActiveIndex] = useState(0)
  const [dragOffset, setDragOffset] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const dragStart = useRef(0)
  const didDrag = useRef(false)
  const count = slides.length
  const selectedIndex = Math.min(activeIndex, count - 1)

  useEffect(() => {
    if (isDragging || count < 2) return undefined

    const timer = window.setTimeout(() => {
      setActiveIndex((current) => (Math.min(current, count - 1) + 1) % count)
    }, 4000)

    return () => window.clearTimeout(timer)
  }, [activeIndex, isDragging, count])

  const goTo = (index) => {
    if (!count) return
    setActiveIndex((index + count) % count)
  }

  const handlePointerDown = (event) => {
    if (event.button !== undefined && event.button !== 0) return
    if (
      event.target instanceof Element
      && event.target.closest('a, button, input, select, textarea, [role="button"]')
    ) {
      return
    }
    dragStart.current = event.clientX
    didDrag.current = false
    setDragOffset(0)
    setIsDragging(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handlePointerMove = (event) => {
    if (!isDragging) return
    const rawDistance = event.clientX - dragStart.current
    const atStart = selectedIndex === 0 && rawDistance > 0
    const atEnd = selectedIndex === count - 1 && rawDistance < 0
    const distance = atStart || atEnd ? rawDistance * 0.18 : rawDistance
    if (Math.abs(distance) > 5) didDrag.current = true
    setDragOffset(distance)
  }

  const finishDrag = (event) => {
    if (!isDragging) return
    const threshold = Math.min(90, event.currentTarget.clientWidth * 0.12)

    if (dragOffset < -threshold && selectedIndex < count - 1) {
      setActiveIndex(selectedIndex + 1)
    }
    if (dragOffset > threshold && selectedIndex > 0) {
      setActiveIndex(selectedIndex - 1)
    }

    setDragOffset(0)
    setIsDragging(false)
    window.setTimeout(() => {
      didDrag.current = false
    }, 0)
  }

  return (
    <div
      className={`project-slider ${isDragging ? 'is-dragging' : ''}${
        projects?.length ? '' : ' is-empty'
      }`}
      aria-roledescription="carousel"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onClickCapture={(event) => {
        if (didDrag.current) {
          event.preventDefault()
          event.stopPropagation()
        }
      }}
    >
      <div
        className="project-slider-track"
        style={{
          transform: `translateX(calc(-${selectedIndex * 100}% + ${dragOffset}px))`,
        }}
      >
        {slides.map((project, index) => (
          <article
            key={project.id}
            className={`project-slide ${index === selectedIndex ? 'is-active' : ''}${
              project.placeholder ? ' is-placeholder' : ''
            }`}
            aria-hidden={index !== selectedIndex}
          >
            <div className="project-slide-media">
              {project.coverImage && !project.placeholder ? (
                <img
                  src={withImageWidth(project.coverImage, 1280)}
                  srcSet={imageSrcSet(project.coverImage)}
                  sizes="(max-width: 760px) calc(100vw - 2rem), 60vw"
                  alt={project.name}
                  loading={index === selectedIndex ? 'eager' : 'lazy'}
                  decoding="async"
                  fetchPriority={index === selectedIndex ? 'high' : 'auto'}
                />
              ) : (
                <ProjectVisual tone={project.tone} />
              )}
              <div className="project-slide-grid" />
              <span className="project-slide-number">0{index + 1}</span>
              {project.placeholder ? (
                <span className="project-slide-soon">{emptyTitle || 'Tez orada'}</span>
              ) : null}
            </div>

            <div className="project-slide-copy">
              <span>{project.placeholder ? 'Soon · 2026' : 'Residence · 2026'}</span>
              <h3>{project.name}</h3>
              {!project.placeholder ? (
                <button
                  type="button"
                  className={`project-like-button${project.likedByUser ? ' is-liked' : ''}`}
                  onClick={() => toggleProjectLike(project.id)}
                  aria-pressed={Boolean(project.likedByUser)}
                >
                  <span aria-hidden="true">{project.likedByUser ? '♥' : '♡'}</span>
                  <span>{Number(project.likesCount || 50).toLocaleString()}</span>
                </button>
              ) : null}
              <p>{project.description?.[locale] || project.description?.uz || ''}</p>
              <Link
                to={project.placeholder ? '/projects' : `/projects/${encodeURIComponent(project.id)}`}
                className="text-arrow-link"
                tabIndex={index === selectedIndex ? 0 : -1}
              >
                {viewLabel} <span>↗</span>
              </Link>
            </div>
          </article>
        ))}
      </div>

      <div className="project-slider-controls">
        <div className="project-slider-dots" aria-label="Project slides">
          {slides.map((project, index) => (
            <button
              key={project.id}
              type="button"
              className={index === selectedIndex ? 'is-active' : ''}
              onClick={() => goTo(index)}
              aria-label={`${index + 1}: ${project.name}`}
              aria-current={index === selectedIndex ? 'true' : undefined}
            >
              <span />
            </button>
          ))}
        </div>

        <div className="project-slider-arrows">
          <button type="button" onClick={() => goTo(selectedIndex - 1)} aria-label="Previous project">
            ←
          </button>
          <span>
            {String(selectedIndex + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
          </span>
          <button type="button" onClick={() => goTo(selectedIndex + 1)} aria-label="Next project">
            →
          </button>
        </div>
      </div>
    </div>
  )
}
