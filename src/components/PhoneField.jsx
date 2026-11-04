import { useEffect, useMemo, useRef, useState } from 'react'
import { countryAliases, countryLabel, foldName } from '../lib/countries'
import { placeMenu } from '../lib/menuPlacement'
import { useApp } from '../context/useApp'
import {
  PHONE_COUNTRIES,
  composePhone,
  formatNational,
  phoneCountry,
  splitPhone,
} from '../lib/phone'

export default function PhoneField({
  id,
  value,
  onChange,
  required = false,
  defaultCountryId = 'UZ',
  countryLocked = false,
}) {
  const { locale, t } = useApp()
  const [countryId, setCountryId] = useState(() => splitPhone(value, defaultCountryId).countryId)
  const [open, setOpen] = useState(false)
  const [opensUp, setOpensUp] = useState(false)
  const [query, setQuery] = useState('')
  const rootRef = useRef(null)
  const searchRef = useRef(null)
  const activeCountryId = countryLocked
    ? defaultCountryId
    : value
      ? splitPhone(value, countryId || defaultCountryId).countryId
      : (countryId || defaultCountryId)

  const options = useMemo(() => {
    const collator = new Intl.Collator(locale || 'uz')
    const items = PHONE_COUNTRIES.map((item) => ({
      ...item,
      label: countryLabel(item.id, locale),
      aliases: countryAliases(item.id),
    })).sort((a, b) => collator.compare(a.label, b.label))
    const home = items.findIndex((item) => item.id === 'UZ')
    if (home > 0) items.unshift(items.splice(home, 1)[0])
    return items
  }, [locale])

  useEffect(() => {
    if (!open || !rootRef.current) return undefined
    const close = (event) => {
      if (!rootRef.current?.contains(event.target)) {
        setOpen(false)
        setOpensUp(false)
      }
    }
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setOpen(false)
        setOpensUp(false)
      }
    }
    document.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    const frame = window.requestAnimationFrame(() => searchRef.current?.focus())
    return () => window.cancelAnimationFrame(frame)
  }, [open])

  const country = phoneCountry(activeCountryId)
  const label = countryLabel(country.id, locale)
  const parsedValue = value ? splitPhone(value, activeCountryId) : null
  const national = parsedValue?.countryId === activeCountryId ? parsedValue.national : ''
  const needle = foldName(query.trim())
  const matches = options.filter((item) => {
    if (!needle) return true
    const hay = [item.label, item.dial, ...(item.aliases || [])].map(foldName).join(' ')
    return hay.includes(needle)
  })

  const emit = (nextCountry, nextNational) => {
    onChange(composePhone(nextCountry, nextNational))
  }

  return (
    <div className={`phone-field ${open ? 'is-open' : ''} ${opensUp ? 'is-up' : ''}`} ref={rootRef}>
      {countryLocked ? (
        <span className="phone-field-code is-locked" aria-label={label}>
          <span className="phone-field-flag" aria-hidden="true">{country.flag}</span>
          <span>+{country.dial}</span>
        </span>
      ) : (
        <button
          type="button"
          className="phone-field-code"
          aria-expanded={open}
          aria-label={label}
          onClick={() => {
            setQuery('')
            const nextOpen = !open
            setOpen(nextOpen)
            setOpensUp(nextOpen && rootRef.current ? placeMenu(rootRef.current) : false)
          }}
        >
          <span className="phone-field-flag" aria-hidden="true">{country.flag}</span>
          <span>+{country.dial}</span>
        </button>
      )}
      {!countryLocked && open ? (
        <div className="suggest-field-list phone-code-list">
          <input
            ref={searchRef}
            className="phone-code-search"
            value={query}
            placeholder={t('profile.countryPlaceholder')}
            aria-label={t('profile.country')}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && matches[0]) {
                event.preventDefault()
                setCountryId(matches[0].id)
                emit(matches[0].id, national)
                setOpen(false)
              }
            }}
          />
          <ul>
            {matches.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={item.id === countryId ? 'is-active' : ''}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    setCountryId(item.id)
                    emit(item.id, national)
                    setOpen(false)
                    setOpensUp(false)
                  }}
                >
                  <span className="phone-field-flag" aria-hidden="true">{item.flag}</span>
                  <span>{item.label}</span>
                  <em>+{item.dial}</em>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <input
        id={id}
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        placeholder={country.id === 'UZ' ? '90 123 45 67' : '202 555 0143'}
        value={formatNational(activeCountryId, national)}
        required={required}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, '').slice(0, country.max)
          emit(activeCountryId, digits)
        }}
      />
    </div>
  )
}
