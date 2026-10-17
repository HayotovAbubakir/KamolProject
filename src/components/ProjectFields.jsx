import { useId, useMemo, useRef, useState } from 'react'
import { HOUSE_STYLES } from '../lib/styles'
import { DEFAULT_ROOM_TYPES, resizeFloorDetails } from '../lib/floorDetails'
import SelectMenu from './SelectMenu'

const CUSTOM_STYLES_KEY = 'kamol-custom-house-styles'

function readCustomStyles() {
  try {
    const stored = JSON.parse(localStorage.getItem(CUSTOM_STYLES_KEY) || '[]')
    return Array.isArray(stored)
      ? stored.filter((style) => typeof style === 'string' && style.trim()).slice(0, 100)
      : []
  } catch {
    return []
  }
}

function NumberField({ label, field, form, setForm, min = '0', max, step, required = false }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={form[field]}
        onChange={(event) => setForm((prev) => ({ ...prev, [field]: event.target.value }))}
        required={required}
      />
    </label>
  )
}

function StyleField({ value, onChange, label, placeholder }) {
  const listId = useId()
  const inputRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [customStyles, setCustomStyles] = useState(readCustomStyles)
  const options = useMemo(() => [
    ...HOUSE_STYLES.map((style) => ({
      value: style.id,
      label: style.labels.uz || style.id,
      searchText: [
        style.id,
        ...Object.values(style.labels),
        ...style.aliases,
      ].join(' ').toLocaleLowerCase(),
    })),
    ...customStyles.map((style) => ({
      value: style,
      label: style,
      searchText: style.toLocaleLowerCase(),
    })),
  ], [customStyles])
  const visibleOptions = query.trim()
    ? options.filter((option) => option.searchText.includes(query.trim().toLocaleLowerCase()))
    : options

  const saveCustom = () => {
    const style = String(value || '').trim()
    if (!style || options.some((option) => option.value.toLowerCase() === style.toLowerCase())) {
      setOpen(false)
      return
    }
    const next = [style, ...customStyles].slice(0, 100)
    setCustomStyles(next)
    try {
      localStorage.setItem(CUSTOM_STYLES_KEY, JSON.stringify(next))
    } catch {
      // The style remains usable for this project if browser storage is unavailable.
    }
    setOpen(false)
  }

  return (
    <label className="field">
      <span>{label}</span>
      <div className={`style-picker${open ? ' is-open' : ''}`}>
        <input
          ref={inputRef}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          value={value || ''}
          placeholder={placeholder}
          onFocus={() => {
            setQuery('')
            setOpen(true)
          }}
          onChange={(event) => {
            onChange(event.target.value)
            setQuery(event.target.value)
            setOpen(true)
          }}
          onBlur={() => window.setTimeout(saveCustom, 120)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setOpen(false)
              inputRef.current?.blur()
            }
            if (event.key === 'ArrowDown' && !open) setOpen(true)
          }}
        />
        <button
          type="button"
          className="style-picker-toggle"
          aria-label={placeholder}
          aria-expanded={open}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (open) {
              setOpen(false)
            } else {
              setQuery('')
              setOpen(true)
              inputRef.current?.focus()
            }
          }}
        >
          <svg width="14" height="14" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="m2.5 4.5 3.5 3 3.5-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
        {open ? (
          <div className="style-picker-options" id={listId} role="listbox" aria-label={label}>
            {visibleOptions.length ? visibleOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={String(value).toLowerCase() === option.value.toLowerCase()}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onChange(option.value)
                  setQuery('')
                  setOpen(false)
                  inputRef.current?.focus()
                }}
              >
                <span>{option.label}</span>
                {String(value).toLowerCase() === option.value.toLowerCase() ? <em>✓</em> : null}
              </button>
            )) : <p>{placeholder}</p>}
          </div>
        ) : null}
      </div>
    </label>
  )
}

export default function ProjectFields({ form, setForm, t }) {
  const stories = Math.min(12, Math.max(1, Math.floor(Number(form.stories) || 1)))
  const floorDetails = resizeFloorDetails(form.floorDetails, stories, {
    bedrooms: form.bedrooms,
    bathrooms: form.bathrooms,
  })
  const roomLabels = {
    bedrooms: t('owner.bedrooms'),
    kidsBedroom: t('owner.kidsBedroom'),
    kitchen: t('owner.kitchen'),
    livingRoom: t('owner.livingRoom'),
    bathroom: t('owner.bathrooms'),
    hall: t('owner.hall'),
  }

  const updateFloor = (floorIndex, update) => {
    setForm((prev) => {
      const floors = resizeFloorDetails(prev.floorDetails, prev.stories, {
        bedrooms: prev.bedrooms,
        bathrooms: prev.bathrooms,
      })
      floors[floorIndex] = update(floors[floorIndex])
      return { ...prev, floorDetails: floors }
    })
  }

  const updateStories = (value) => {
    if (value === '') {
      setForm((prev) => ({ ...prev, stories: value }))
      return
    }
    const storiesValue = Math.min(12, Math.max(1, Math.floor(Number(value) || 1)))
    setForm((prev) => ({
      ...prev,
      stories: value,
      floorDetails: resizeFloorDetails(prev.floorDetails, storiesValue, {
        bedrooms: prev.bedrooms,
        bathrooms: prev.bathrooms,
      }),
    }))
  }

  return (
    <>
      <section className="project-form-section">
        <header className="project-form-section-heading">
          <span>01</span>
          <div><h3>{t('owner.projectBasics')}</h3><p>{t('owner.projectBasicsHint')}</p></div>
        </header>
        <div className="field-row">
          <label className="field">
            <span>{t('owner.projectName')}</span>
            <input
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
              required
            />
          </label>
        </div>

        <div className="field-row">
          <div className="field">
            <span>{t('owner.projectCategory')}</span>
            <SelectMenu
              value={form.category}
              onChange={(category) => setForm((prev) => ({ ...prev, category }))}
              options={[
                { value: 'interior', label: t('owner.catInterior') },
                { value: 'exterior', label: t('owner.catExterior') },
              ]}
              aria-label={t('owner.projectCategory')}
            />
          </div>
          <StyleField
            label={t('owner.style')}
            placeholder={t('owner.stylePlaceholder')}
            value={form.style}
            onChange={(style) => setForm((prev) => ({ ...prev, style }))}
          />
        </div>

        <div className="field-row triple">
          <NumberField label={t('owner.projectPrice')} field="price" form={form} setForm={setForm} min="1" required />
          <NumberField label={t('owner.areaSqm')} field="areaSqm" form={form} setForm={setForm} min="1" required />
          <label className="field">
            <span>{t('owner.stories')}</span>
            <input
              type="number"
              min="1"
              max="12"
              step="1"
              value={form.stories}
              onChange={(event) => updateStories(event.target.value)}
            />
          </label>
        </div>
      </section>

      <section className="floor-details-list" aria-label={t('owner.floorDetails')}>
        <header className="project-form-section-heading">
          <span>02</span>
          <div><h3>{t('owner.floorDetails')}</h3><p>{t('owner.floorDetailsHint')}</p></div>
        </header>
        {floorDetails.map((floor, floorIndex) => (
          <article className="floor-details-card" key={`floor-${floorIndex + 1}`}>
            <h3>{floorIndex + 1}-{t('owner.floor')}</h3>
            <div className="field-row triple">
              {DEFAULT_ROOM_TYPES.map((roomType) => (
                <NumberField
                  key={roomType}
                  label={roomLabels[roomType]}
                  field={roomType}
                  form={floor.rooms}
                  setForm={(update) =>
                    updateFloor(floorIndex, (current) => ({
                      ...current,
                      rooms: { ...current.rooms, ...update(current.rooms) },
                    }))
                  }
                />
              ))}
            </div>
            {floor.customRooms.map((room, roomIndex) => (
              <div className="field-row custom-room-row" key={`custom-${floorIndex}-${roomIndex}`}>
                <label className="field">
                  <span>{t('owner.roomTitle')}</span>
                  <input
                    value={room.title}
                    onChange={(event) =>
                      updateFloor(floorIndex, (current) => ({
                        ...current,
                        customRooms: current.customRooms.map((item, index) =>
                          index === roomIndex ? { ...item, title: event.target.value } : item,
                        ),
                      }))
                    }
                  />
                </label>
                <NumberField
                  label={t('owner.roomValue')}
                  field="value"
                  form={room}
                  setForm={(update) =>
                    updateFloor(floorIndex, (current) => ({
                      ...current,
                      customRooms: current.customRooms.map((item, index) =>
                        index === roomIndex ? { ...item, ...update(item) } : item,
                      ),
                    }))
                  }
                />
                <button
                  type="button"
                  className="btn btn-secondary custom-room-remove"
                  aria-label={t('owner.removeRoom')}
                  onClick={() =>
                    updateFloor(floorIndex, (current) => ({
                      ...current,
                      customRooms: current.customRooms.filter((_, index) => index !== roomIndex),
                    }))
                  }
                >
                  ×
                </button>
              </div>
            ))}
            <button
              type="button"
              className="btn btn-secondary floor-add-room"
              onClick={() =>
                updateFloor(floorIndex, (current) => ({
                  ...current,
                  customRooms: [...current.customRooms, { title: '', value: '0' }],
                }))
              }
            >
              <span aria-hidden="true">+</span> {t('owner.addRoom')}
            </button>
          </article>
        ))}
      </section>

      <div className="field-row">
        <NumberField label={t('owner.widthM')} field="widthM" form={form} setForm={setForm} step="0.1" />
        <NumberField label={t('owner.depthM')} field="depthM" form={form} setForm={setForm} step="0.1" />
      </div>

      <label className="field">
        <span>{t('owner.projectDesc')}</span>
        <textarea
          value={form.description}
          onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
          required
        />
      </label>
    </>
  )
}
