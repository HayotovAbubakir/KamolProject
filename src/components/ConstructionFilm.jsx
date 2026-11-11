import { useEffect, useRef, useState } from 'react'
import { withImageWidth } from '../lib/imageVariants'

const BACKGROUND_TRANSITION_MS = 450

export default function ConstructionFilm({ backgroundImage }) {
  const requestedImage = backgroundImage || null
  const currentImageRef = useRef(requestedImage)
  const [currentImage, setCurrentImage] = useState(requestedImage)
  const [previousImage, setPreviousImage] = useState(null)
  const currentImageSrc = currentImage ? withImageWidth(currentImage, 1280) : null
  const previousImageSrc = previousImage ? withImageWidth(previousImage, 1280) : null

  useEffect(() => {
    if (requestedImage === currentImageRef.current) return undefined

    setPreviousImage(currentImageRef.current)
    currentImageRef.current = requestedImage
    setCurrentImage(requestedImage)

    const timer = window.setTimeout(() => setPreviousImage(null), BACKGROUND_TRANSITION_MS)
    return () => window.clearTimeout(timer)
  }, [requestedImage])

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
            <img src={previousImageSrc} alt="" decoding="async" />
          </div>
        )}
        {currentImage && (
          <div
            key={currentImage}
            className="hero-backdrop-image hero-backdrop-image-current"
          >
            <div
              className="hero-backdrop-image-fill"
              style={{ backgroundImage: `url("${currentImageSrc}")` }}
            />
            <img src={currentImageSrc} alt="" decoding="async" fetchPriority="high" />
          </div>
        )}
      </div>
    </div>
  )
}
