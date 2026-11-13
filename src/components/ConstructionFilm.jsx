import { useEffect, useRef, useState } from 'react'
import { withImageWidth } from '../lib/imageVariants'

const BACKGROUND_TRANSITION_MS = 450

function heroSrc(image) {
  return withImageWidth(image, 1280)
}

function fillSrc(image) {
  return withImageWidth(image, 640)
}

export default function ConstructionFilm({ backgroundImage }) {
  const requestedImage = backgroundImage || null
  const currentImageRef = useRef(requestedImage)
  const [currentImage, setCurrentImage] = useState(requestedImage)
  const [previousImage, setPreviousImage] = useState(null)

  useEffect(() => {
    if (!requestedImage || requestedImage === currentImageRef.current) return undefined

    let cancelled = false
    const show = () => {
      if (cancelled || requestedImage === currentImageRef.current) return
      setPreviousImage(currentImageRef.current)
      currentImageRef.current = requestedImage
      setCurrentImage(requestedImage)
    }

    const preload = new Image()
    const timeout = window.setTimeout(show, 800)
    preload.onload = () => {
      window.clearTimeout(timeout)
      show()
    }
    preload.onerror = () => {
      window.clearTimeout(timeout)
      show()
    }
    preload.src = heroSrc(requestedImage)

    return () => {
      cancelled = true
      window.clearTimeout(timeout)
    }
  }, [requestedImage])

  useEffect(() => {
    if (!previousImage) return undefined
    const timer = window.setTimeout(() => setPreviousImage(null), BACKGROUND_TRANSITION_MS)
    return () => window.clearTimeout(timer)
  }, [currentImage, previousImage])

  return (
    <div className="construction-film" aria-hidden="true">
      <div className="construction-grade" />

      <div className="real-villa-build">
        <div className="villa-ambient" />
        {previousImage ? (
          <div className="hero-backdrop-image hero-backdrop-image-previous">
            <div className="hero-backdrop-image-fill" style={{ backgroundImage: `url("${fillSrc(previousImage)}")` }} />
            <img src={heroSrc(previousImage)} alt="" draggable={false} />
          </div>
        ) : null}
        {currentImage ? (
          <div key={currentImage} className="hero-backdrop-image hero-backdrop-image-current">
            <div className="hero-backdrop-image-fill" style={{ backgroundImage: `url("${fillSrc(currentImage)}")` }} />
            <img src={heroSrc(currentImage)} alt="" draggable={false} fetchPriority="high" decoding="async" />
          </div>
        ) : null}
      </div>
    </div>
  )
}
