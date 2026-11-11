import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../context/useApp'
import { FILM_STAGES, filmStageSrc } from '../lib/filmStages'

const PHASE_HOLD_MS = 4500

export default function ConstructionFilm() {
  const { t, theme } = useApp()
  const [activePhase, setActivePhase] = useState(0)
  const [isPlaying, setIsPlaying] = useState(() =>
    typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [loadedStages, setLoadedStages] = useState(() => new Set([0, 1]))
  const activeRef = useRef(0)
  const autoTimer = useRef(0)

  const phases = [
    { number: '01', label: t('film.earth') },
    { number: '02', label: t('film.foundation') },
    { number: '03', label: t('film.firstFloor') },
    { number: '04', label: t('film.frame') },
    { number: '05', label: t('film.facade') },
    { number: '06', label: t('film.finished') },
  ]

  const goToPhase = useCallback((index) => {
    const next = Math.max(0, Math.min(FILM_STAGES.length - 1, index))
    if (next === activeRef.current) return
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
  }, [])

  useEffect(() => {
    if (!isPlaying) return undefined
    autoTimer.current = window.setTimeout(() => {
      const current = activeRef.current
      goToPhase(current >= FILM_STAGES.length - 1 ? 0 : current + 1)
    }, PHASE_HOLD_MS)
    return () => window.clearTimeout(autoTimer.current)
  }, [activePhase, goToPhase, isPlaying])

  return (
    <div className="construction-film" data-phase={activePhase}>
      <div className="construction-grade" />

      <div className="real-villa-build" id="construction-film-stages" aria-hidden="true">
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
        <button
          type="button"
          className="construction-play-toggle"
          onClick={() => setIsPlaying((playing) => !playing)}
          aria-controls="construction-film-stages"
        >
          {t(isPlaying ? 'film.pause' : 'film.play')}
        </button>
      </div>

      <div className="construction-phases" aria-label={t('film.phases')} role="group">
        {phases.map((phase, index) => (
          <button
            key={phase.number}
            type="button"
            aria-current={index === activePhase ? 'step' : undefined}
            aria-label={`${phase.number} — ${phase.label}`}
            className={[
              'construction-phase',
              index === activePhase ? 'is-active' : '',
              index < activePhase ? 'is-done' : '',
            ].filter(Boolean).join(' ')}
            onClick={() => goToPhase(index)}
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
