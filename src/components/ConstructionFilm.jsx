import { useEffect, useRef, useState } from 'react'
import { useApp } from '../context/useApp'
import { FILM_STAGES, filmStageSrc } from '../lib/filmStages'

const BACKGROUND_TRANSITION_MS = 450

export default function ConstructionFilm({ backgroundImage }) {
  const { theme } = useApp()
  const defaultImage = filmStageSrc(FILM_STAGES[FILM_STAGES.length - 1], theme)
  const requestedImage = backgroundImage || defaultImage
  const currentImageRef = useRef(requestedImage)
  const [currentImage, setCurrentImage] = useState(requestedImage)
  const [previousImage, setPreviousImage] = useState(null)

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
            style={{ backgroundImage: `url("${previousImage}")` }}
          />
        )}
        <div
          key={currentImage}
          className="hero-backdrop-image hero-backdrop-image-current"
          style={{ backgroundImage: `url("${currentImage}")` }}
        />
      </div>
    </div>
  )
}
