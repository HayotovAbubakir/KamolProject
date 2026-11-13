import { useEffect } from 'react'
import { useApp } from '../context/useApp'
import ModalPortal from './ModalPortal'

export default function ChatImageViewer({ src, name, onClose }) {
  const { t } = useApp()

  useEffect(() => {
    document.body.classList.add('modal-open')
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.classList.remove('modal-open')
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  return (
    <ModalPortal>
      <div className="chat-image-viewer" role="dialog" aria-modal="true" aria-label={name}
        onClick={(event) => {
          event.stopPropagation()
          onClose()
        }}
      >
        <div className="chat-image-viewer-bar" onClick={(event) => event.stopPropagation()}>
          <span>{name}</span>
          <a href={src} download={name} aria-label={t('preview.download')} title={t('preview.download')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </a>
          <button type="button" onClick={onClose} aria-label={t('auth.close')} title={t('auth.close')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <img src={src} alt={name} onClick={(event) => event.stopPropagation()} />
      </div>
    </ModalPortal>
  )
}
