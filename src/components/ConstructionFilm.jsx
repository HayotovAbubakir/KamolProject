import { useEffect, useRef, useState } from 'react'
import { withImageWidth } from '../lib/imageVariants'

const BACKGROUND_TRANSITION_MS = 750

export default function ConstructionFilm({ backgroundImage, transitionOrigin }) {
  const requestedImage = backgroundImage || null
  const currentImageRef = useRef(requestedImage)
  const currentLayerRef = useRef(null)
  const revealAnimationRef = useRef(null)
  const [currentImage, setCurrentImage] = useState(requestedImage)
  const [previousImage, setPreviousImage] = useState(null)
  const [currentOrigin, setCurrentOrigin] = useState(null)
  const [animationKey, setAnimationKey] = useState(0)
  const currentImageSrc = currentImage ? withImageWidth(currentImage, 1280) : null
  const previousImageSrc = previousImage ? withImageWidth(previousImage, 1280) : null

  useEffect(() => {
    if (requestedImage === currentImageRef.current && !transitionOrigin) return undefined

    setPreviousImage(currentImageRef.current)
    currentImageRef.current = requestedImage
    setCurrentImage(requestedImage)
    setCurrentOrigin(transitionOrigin)
    setAnimationKey((current) => current + 1)

    const timer = window.setTimeout(() => {
      revealAnimationRef.current?.cancel()
      revealAnimationRef.current = null
      currentLayerRef.current?.style.removeProperty('clip-path')
      setPreviousImage(null)
      setCurrentOrigin(null)
    }, BACKGROUND_TRANSITION_MS)

    return () => window.clearTimeout(timer)
  }, [requestedImage, transitionOrigin])

  useEffect(() => {
    if (!currentOrigin) return undefined

    const layer = currentLayerRef.current
    if (!layer || typeof layer.animate !== 'function') {
      layer?.style.setProperty('clip-path', 'none')
      return undefined
    }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return undefined
    }

    const origin = `${currentOrigin.x}px ${currentOrigin.y}px`
    const animation = layer.animate(
      [
        { clipPath: `circle(0 at ${origin})` },
        { clipPath: `circle(150vmax at ${origin})` },
      ],
      { duration: 700, easing: 'cubic-bezier(0.2, 0.72, 0.24, 1)', fill: 'forwards' },
    )
    revealAnimationRef.current = animation

    return () => animation.cancel()
  }, [animationKey, currentOrigin])

  return (
    <div className="construction-film" aria-hidden="true">
      <div className="construction-grade" />

      <div className="real-villa-build">
        <div className="villa-ambient" />
        {previousImage && (
          <div
            className="hero-backdrop-image hero-backdrop-image-previous"
          >
            <div
              className="hero-backdrop-image-fill"
              style={{ backgroundImage: `url("${previousImageSrc}")` }}
            />
            <img src={previousImageSrc} alt="" decoding="async" draggable={false} />
          </div>
        )}
        {currentImage && (
          <div
            key={`${currentImage}-${animationKey}`}
            ref={currentLayerRef}
            className={`hero-backdrop-image hero-backdrop-image-current${currentOrigin ? ' is-revealing' : ''}`}
            style={
              currentOrigin
                ? {
                    '--hero-reveal-x': `${currentOrigin.x}px`,
                    '--hero-reveal-y': `${currentOrigin.y}px`,
                  }
                : undefined
            }
          >
            <div
              className="hero-backdrop-image-fill"
              style={{ backgroundImage: `url("${currentImageSrc}")` }}
            />
            <img src={currentImageSrc} alt="" decoding="async" draggable={false} fetchPriority="high" />
          </div>
        )}
      </div>
    </div>
  )
}
