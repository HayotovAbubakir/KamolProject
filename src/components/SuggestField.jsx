import { useEffect, useRef, useState } from 'react'
import { foldName } from '../lib/countries'
import { placeMenu } from '../lib/menuPlacement'

export default function SuggestField({
  value,
  onChange,
  options,
  placeholder = '',
  disabled = false,
  required = false,
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [opensUp, setOpensUp] = useState(false)
  const rootRef = useRef(null)
  const selected = options.find((item) => item.value === value)

  useEffect(() => {
    if (!open || !rootRef.current) return undefined
    setOpensUp(placeMenu(rootRef.current))
    const close = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])

  const needle = foldName(query.trim())
  const matches = options.filter((item) => {
    if (!needle) return true
    const hay = [item.label, ...(item.aliases || [])].map(foldName).join(' ')
    return hay.includes(needle)
  })

  return (
    <div className={`suggest-field ${open ? 'is-open' : ''} ${opensUp ? 'is-up' : ''}`} ref={rootRef}>
      <input
        type="text"
        value={open ? query : (selected?.label || '')}
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        autoComplete="off"
        onFocus={() => {
          if (disabled) return
          setQuery('')
          setOpen(true)
        }}
        onChange={(event) => {
          setQuery(event.target.value)
          setOpen(true)
          onChange('')
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false)
          if (event.key === 'Enter' && matches[0]) {
            event.preventDefault()
            onChange(matches[0].value)
            setOpen(false)
          }
        }}
      />
      {open && !disabled && matches.length ? (
        <ul className="suggest-field-list">
          {matches.map((item) => (
            <li key={item.value}>
              <button
                type="button"
                className={item.value === value ? 'is-active' : ''}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onChange(item.value)
                  setQuery('')
                  setOpen(false)
                }}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
