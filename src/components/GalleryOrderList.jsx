import { useEffect, useLayoutEffect, useRef, useState } from 'react'

export default function GalleryOrderList({
  items,
  onReorder,
  renderItem,
  label,
}) {
  const [orderedItems, setOrderedItems] = useState(items)
  const [dragKey, setDragKey] = useState('')
  const orderedItemsRef = useRef(items)
  const dragKeyRef = useRef('')
  const didReorderRef = useRef(false)
  const itemElementsRef = useRef(new Map())
  const previousRectsRef = useRef(null)
  const animationFrameRef = useRef(0)
  const animationTimeoutRef = useRef(0)
  const animatedElementsRef = useRef(new Set())

  useEffect(() => {
    if (dragKeyRef.current) return
    orderedItemsRef.current = items
    setOrderedItems(items)
  }, [items])

  const keyOf = (item, index) => String(item.id || item.key || index)
  const keys = orderedItems.map((item, index) => keyOf(item, index))

  useLayoutEffect(() => {
    const previousRects = previousRectsRef.current
    previousRectsRef.current = null
    if (!previousRects) return

    window.cancelAnimationFrame(animationFrameRef.current)
    window.clearTimeout(animationTimeoutRef.current)
    animatedElementsRef.current.forEach((element) => {
      element.style.transition = ''
      element.style.transform = ''
      element.style.willChange = ''
    })
    animatedElementsRef.current.clear()

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return
    }

    const movedItems = []
    orderedItems.forEach((item, index) => {
      const key = String(item.id || item.key || index)
      const element = itemElementsRef.current.get(key)
      const previousRect = previousRects.get(key)
      if (!element || !previousRect) return
      const rect = element.getBoundingClientRect()
      const x = previousRect.left - rect.left
      const y = previousRect.top - rect.top
      if (x === 0 && y === 0) return
      element.style.transition = 'none'
      element.style.willChange = 'transform'
      element.style.transform = `translate3d(${x}px, ${y}px, 0)`
      movedItems.push(element)
      animatedElementsRef.current.add(element)
    })

    if (!movedItems.length) return
    movedItems[0].getBoundingClientRect()
    animationFrameRef.current = window.requestAnimationFrame(() => {
      movedItems.forEach((element) => {
        element.style.transition = 'transform 220ms cubic-bezier(0.2, 0.75, 0.25, 1)'
        element.style.transform = ''
      })
      animationTimeoutRef.current = window.setTimeout(() => {
        movedItems.forEach((element) => {
          element.style.transition = ''
          element.style.willChange = ''
        })
        animatedElementsRef.current.clear()
      }, 240)
    })
  }, [orderedItems])

  useEffect(() => () => {
    window.cancelAnimationFrame(animationFrameRef.current)
    window.clearTimeout(animationTimeoutRef.current)
    animatedElementsRef.current.forEach((element) => {
      element.style.transition = ''
      element.style.transform = ''
      element.style.willChange = ''
    })
  }, [])

  const rememberPositions = () => {
    previousRectsRef.current = new Map(
      orderedItemsRef.current.map((item, index) => {
        const key = keyOf(item, index)
        return [key, itemElementsRef.current.get(key)?.getBoundingClientRect()]
      }).filter(([, rect]) => rect),
    )
  }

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
    rememberPositions()
    orderedItemsRef.current = nextItems
    didReorderRef.current = true
    setOrderedItems(nextItems)
  }

  const endDrag = (cancelled = false) => {
    if (cancelled) {
      rememberPositions()
      orderedItemsRef.current = items
      setOrderedItems(items)
    } else if (didReorderRef.current) {
      onReorder(orderedItemsRef.current)
    }
    dragKeyRef.current = ''
    didReorderRef.current = false
    setDragKey('')
  }

  return (
    <div className="gallery-previews gallery-order-list">
      {orderedItems.map((item, index) => (
        <div
          key={keys[index]}
          ref={(element) => {
            if (element) itemElementsRef.current.set(keys[index], element)
            else itemElementsRef.current.delete(keys[index])
          }}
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
