import { useEffect, useRef, useState } from 'react'
import { useApp } from '../context/useApp'

const STAGES = [
  { id: 'empty', className: 'villa-stage-empty' },
  { id: 'foundation', className: 'villa-stage-foundation' },
  { id: 'first-floor', className: 'villa-stage-first-floor' },
  { id: 'frame', className: 'villa-stage-frame' },
  { id: 'shell', className: 'villa-stage-shell' },
  { id: 'complete', className: 'villa-stage-complete' },
]

const PHASE_HOLD_MS = 4500
const HOLD_AFTER_CLICK_MS = 10000

export default function ConstructionFilm() {
  const { t } = useApp()
  const [activePhase, setActivePhase] = useState(0)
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
    const next = Math.max(0, Math.min(STAGES.length - 1, index))
    if (next === activeRef.current) return
    if (hold) holdUntil.current = performance.now() + HOLD_AFTER_CLICK_MS
    activeRef.current = next
    setActivePhase(next)
  }

  useEffect(() => {
    const tick = () => {
      autoTimer.current = window.setTimeout(() => {
        if (performance.now() >= holdUntil.current) {
          const current = activeRef.current
          goToPhase(current >= STAGES.length - 1 ? 0 : current + 1)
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
        {STAGES.map((stage, index) => (
          <div
            key={stage.id}
            className={`villa-stage ${stage.className} ${index === activePhase ? 'is-active' : ''}`}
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
        <span style={{ width: `${((activePhase + 1) / STAGES.length) * 100}%` }} />
      </div>
    </div>
  )
}
