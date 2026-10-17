import { useEffect, useState } from 'react'

export function useChatFullscreen() {
  const [isFullscreen, setIsFullscreen] = useState(false)

  useEffect(() => {
    if (!isFullscreen) return undefined

    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setIsFullscreen(false)
    }

    document.body.classList.add('chat-fullscreen-open')
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.body.classList.remove('chat-fullscreen-open')
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [isFullscreen])

  return [isFullscreen, setIsFullscreen]
}
