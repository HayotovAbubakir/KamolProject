import { useEffect, useRef, useState } from 'react'
import { useApp } from '../context/useApp'
import { FILM_STAGES, filmStageSrc } from '../lib/filmStages'

const PHASE_HOLD_MS = 4500
const HOLD_AFTER_CLICK_MS = 10000

export default function ConstructionFilm() {
  const { t, theme } = useApp()
  const [activePhase, setActivePhase] = useState(0)
  const [loadedStages, setLoadedStages] = useState(() => new Set([0, 1]))
  const activeRef = useRef(0)
  const holdUntil = useRef(0)
  const autoTimer = useRef(0)

  const phases = [
    { number: '01', label: t('film.earth') },
    { number: '02', label: t('film.foundation') },
    { number: '03', label: t('film.firstFloor') },
    { number: '04', label: t('film.frame') },
    { number: '05', label: t('film.facade') },
    { number: '06', label: t('film.finished') },
  ]

  const goToPhase = (index, { hold = false } = {}) => {
    const next = Math.max(0, Math.min(FILM_STAGES.length - 1, index))
    if (next === activeRef.current) return
    if (hold) holdUntil.current = performance.now() + HOLD_AFTER_CLICK_MS
    setLoadedStages((current) => {
      const nextIndex = (next + 1) % FILM_STAGES.length
      if (current.has(next) && current.has(nextIndex)) return current
      const loaded = new Set(current)
      loaded.add(next)
      loaded.add(nextIndex)
      return loaded
    })
    activeRef.current = next
    setActivePhase(next)
  }

  useEffect(() => {
    const tick = () => {
      autoTimer.current = window.setTimeout(() => {
        if (performance.now() >= holdUntil.current) {
          const current = activeRef.current
          goToPhase(current >= FILM_STAGES.length - 1 ? 0 : current + 1)
        }
        tick()
      }, PHASE_HOLD_MS)
    }
    tick()
    return () => window.clearTimeout(autoTimer.current)
  }, [])

  return (
    <div className="construction-film" data-phase={activePhase}>
      <div className="construction-grade" />

      <div className="real-villa-build" aria-hidden="true">
        <div className="villa-ambient" />
        <div className="villa-night-glow" />
        {FILM_STAGES.map((stage, index) => (
          <div
            key={stage.id}
            className={`villa-stage ${stage.className} ${index === activePhase ? 'is-active' : ''}`}
            style={{
              backgroundImage: loadedStages.has(index)
                ? `url("${filmStageSrc(stage, theme)}")`
                : 'none',
            }}
          />
        ))}
      </div>

      <div className="construction-status">
        <span className="status-pulse" aria-hidden="true" />
        <span>{t('film.process')}</span>
      </div>

      <div className="construction-phases" aria-label="Qurilish bosqichlari" role="tablist">
        {phases.map((phase, index) => (
          <button
            key={phase.number}
            type="button"
            role="tab"
            aria-selected={index === activePhase}
            className={[
              'construction-phase',
              index === activePhase ? 'is-active' : '',
              index < activePhase ? 'is-done' : '',
            ].filter(Boolean).join(' ')}
            onClick={() => goToPhase(index, { hold: true })}
          >
            <span>{phase.number}</span>
            <strong>{phase.label}</strong>
          </button>
        ))}
      </div>

      <div className="construction-progress" aria-hidden="true">
        <span style={{ width: `${((activePhase + 1) / FILM_STAGES.length) * 100}%` }} />
      </div>
    </div>
  )
}
