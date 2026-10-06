import { useEffect, useId, useRef, useState } from 'react'
import { placeMenu } from '../lib/menuPlacement'

export default function SelectMenu({
  value,
  onChange,
  options = [],
  placeholder = '',
  disabled = false,
  className = '',
  'aria-label': ariaLabel,
}) {
  const [open, setOpen] = useState(false)
  const [opensUp, setOpensUp] = useState(false)
  const rootRef = useRef(null)
  const panelRef = useRef(null)
  const listId = useId()
  const selected = options.find((item) => String(item.value) === String(value))
  const label = selected?.label || placeholder || '—'

  useEffect(() => {
    if (!open) return undefined

    setOpensUp(placeMenu(rootRef.current))
    const onPointer = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('pointerdown', onPointer)
    window.addEventListener('keydown', onKey)
    panelRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div
      className={`select-menu ${open ? 'is-open' : ''} ${opensUp ? 'is-up' : ''} ${disabled ? 'is-disabled' : ''} ${className}`.trim()}
      ref={rootRef}
    >
      <button
        type="button"
        className="select-menu-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel || label}
        disabled={disabled}
        onClick={() => {
          if (!disabled) setOpen((current) => !current)
        }}
      >
        <span>{label}</span>
        <svg width="14" height="14" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path d="m2.5 4.5 3.5 3 3.5-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>

      {open ? (
        <div
          ref={panelRef}
          className="select-menu-panel"
          role="listbox"
          id={listId}
          aria-label={ariaLabel || label}
        >
          {options.map((option) => {
            const active = String(option.value) === String(value)
            return (
              <button
                type="button"
                key={String(option.value)}
                role="option"
                aria-selected={active}
                className={`${active ? 'is-active' : ''} ${option.hint ? 'has-hint' : ''}`.trim()}
                onClick={() => {
                  onChange(option.value)
                  setOpen(false)
                }}
              >
                <span className="select-menu-option">
                  <strong>{option.label}</strong>
                  {option.hint ? <small>{option.hint}</small> : null}
                </span>
                {active ? <em>✓</em> : null}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
