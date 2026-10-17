import { useEffect, useRef, useState } from 'react'

export default function GalleryOrderList({ items, onReorder, renderItem, label }) {
  const [orderedItems, setOrderedItems] = useState(items)
  const [dragKey, setDragKey] = useState('')
  const orderedItemsRef = useRef(items)
  const dragKeyRef = useRef('')
  const didReorderRef = useRef(false)

  useEffect(() => {
    if (dragKeyRef.current) return
    orderedItemsRef.current = items
    setOrderedItems(items)
  }, [items])

  const keyOf = (item, index) => String(item.id || item.key || index)

  const startDrag = (item, index) => {
    const key = keyOf(item, index)
    dragKeyRef.current = key
    didReorderRef.current = false
    setDragKey(key)
  }

  const moveTo = (toIndex) => {
    const currentItems = orderedItemsRef.current
    const fromIndex = currentItems.findIndex(
      (item, index) => keyOf(item, index) === dragKeyRef.current,
    )
    if (fromIndex < 0 || toIndex === fromIndex || toIndex < 0 || toIndex >= currentItems.length) return
    const nextItems = [...currentItems]
    const [item] = nextItems.splice(fromIndex, 1)
    nextItems.splice(toIndex, 0, item)
    orderedItemsRef.current = nextItems
    didReorderRef.current = true
    setOrderedItems(nextItems)
  }

  const endDrag = (cancelled = false) => {
    if (cancelled) {
      orderedItemsRef.current = items
      setOrderedItems(items)
    } else if (didReorderRef.current) {
      onReorder(orderedItemsRef.current)
    }
    dragKeyRef.current = ''
    didReorderRef.current = false
    setDragKey('')
  }

  const keys = orderedItems.map((item, index) => keyOf(item, index))

  return (
    <div className="gallery-previews gallery-order-list">
      {orderedItems.map((item, index) => (
        <div
          key={keys[index]}
          data-gallery-index={index}
          className={`gallery-order-item${dragKey === keys[index] ? ' is-dragging' : ''}`}
          draggable
          onDragStart={(event) => {
            startDrag(item, index)
            event.dataTransfer.effectAllowed = 'move'
          }}
          onDragOver={(event) => {
            event.preventDefault()
            moveTo(Number(event.currentTarget.dataset.galleryIndex))
          }}
          onDragEnd={() => endDrag()}
        >
          <button
            type="button"
            className="gallery-order-handle"
            aria-label={label}
            onPointerDown={(event) => {
              if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return
              event.preventDefault()
              event.currentTarget.setPointerCapture(event.pointerId)
              startDrag(item, index)
            }}
            onPointerMove={(event) => {
              if (!dragKeyRef.current) return
              const target = document
                .elementFromPoint(event.clientX, event.clientY)
                ?.closest('[data-gallery-index]')
              if (target) moveTo(Number(target.getAttribute('data-gallery-index')))
            }}
            onPointerUp={() => endDrag()}
            onPointerCancel={() => endDrag(true)}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <circle cx="5" cy="3" r="1" />
              <circle cx="11" cy="3" r="1" />
              <circle cx="5" cy="8" r="1" />
              <circle cx="11" cy="8" r="1" />
              <circle cx="5" cy="13" r="1" />
              <circle cx="11" cy="13" r="1" />
            </svg>
          </button>
          {renderItem(item, index)}
        </div>
      ))}
    </div>
  )
}
