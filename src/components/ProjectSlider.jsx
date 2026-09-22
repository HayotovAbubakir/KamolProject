import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import ProjectVisual from './ProjectVisual'

export default function ProjectSlider({ projects, locale, viewLabel }) {
  const [activeIndex, setActiveIndex] = useState(0)
  const [dragOffset, setDragOffset] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const dragStart = useRef(0)
  const didDrag = useRef(false)

  useEffect(() => {
    if (isDragging) return undefined

    const timer = window.setTimeout(() => {
      setActiveIndex((current) => (current + 1) % projects.length)
    }, 4000)

    return () => window.clearTimeout(timer)
  }, [activeIndex, isDragging, projects.length])

  const goTo = (index) => {
    setActiveIndex((index + projects.length) % projects.length)
  }

  const handlePointerDown = (event) => {
    if (event.button !== undefined && event.button !== 0) return
    dragStart.current = event.clientX
    didDrag.current = false
    setDragOffset(0)
    setIsDragging(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handlePointerMove = (event) => {
    if (!isDragging) return
    const rawDistance = event.clientX - dragStart.current
    const atStart = activeIndex === 0 && rawDistance > 0
    const atEnd = activeIndex === projects.length - 1 && rawDistance < 0
    const distance = atStart || atEnd ? rawDistance * 0.18 : rawDistance
    if (Math.abs(distance) > 5) didDrag.current = true
    setDragOffset(distance)
  }

  const finishDrag = (event) => {
    if (!isDragging) return
    const threshold = Math.min(90, event.currentTarget.clientWidth * 0.12)

    if (dragOffset < -threshold && activeIndex < projects.length - 1) {
      setActiveIndex(activeIndex + 1)
    }
    if (dragOffset > threshold && activeIndex > 0) {
      setActiveIndex(activeIndex - 1)
    }

    setDragOffset(0)
    setIsDragging(false)
    window.setTimeout(() => {
      didDrag.current = false
    }, 0)
  }

  return (
    <div
      className={`project-slider ${isDragging ? 'is-dragging' : ''}`}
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
          transform: `translateX(calc(-${activeIndex * 100}% + ${dragOffset}px))`,
        }}
      >
        {projects.map((project, index) => (
          <article
            key={project.id}
            className={`project-slide ${index === activeIndex ? 'is-active' : ''}`}
            aria-hidden={index !== activeIndex}
          >
            <div className="project-slide-media">
              <ProjectVisual tone={project.tone} />
              <div className="project-slide-grid" />
              <span className="project-slide-number">0{index + 1}</span>
            </div>

            <div className="project-slide-copy">
              <span>Residence · 2026</span>
              <h3>{project.name}</h3>
              <p>{project.description[locale] || project.description.uz}</p>
              <Link
                to="/projects"
                className="text-arrow-link"
                tabIndex={index === activeIndex ? 0 : -1}
              >
                {viewLabel} <span>↗</span>
              </Link>
            </div>
          </article>
        ))}
      </div>

      <div className="project-slider-controls">
        <div className="project-slider-dots" aria-label="Project slides">
          {projects.map((project, index) => (
            <button
              key={project.id}
              type="button"
              className={index === activeIndex ? 'is-active' : ''}
              onClick={() => goTo(index)}
              aria-label={`${index + 1}: ${project.name}`}
              aria-current={index === activeIndex ? 'true' : undefined}
            >
              <span />
            </button>
          ))}
        </div>

        <div className="project-slider-arrows">
          <button type="button" onClick={() => goTo(activeIndex - 1)} aria-label="Previous project">
            ←
          </button>
          <span>
            {String(activeIndex + 1).padStart(2, '0')} / {String(projects.length).padStart(2, '0')}
          </span>
          <button type="button" onClick={() => goTo(activeIndex + 1)} aria-label="Next project">
            →
          </button>
        </div>
      </div>
    </div>
  )
}
