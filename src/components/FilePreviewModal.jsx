import { useEffect, useState } from 'react'
import ModalPortal from './ModalPortal'
import { useApp } from '../context/useApp'

export default function FilePreviewModal() {
  const { filePreview, closeFilePreview, t } = useApp()
  const [videoErrorUrl, setVideoErrorUrl] = useState('')

  useEffect(() => {
    if (!filePreview) return undefined
    document.body.classList.add('modal-open')
    const onKey = (event) => {
      if (event.key === 'Escape') closeFilePreview()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.classList.remove('modal-open')
      window.removeEventListener('keydown', onKey)
    }
  }, [filePreview, closeFilePreview])

  if (!filePreview) return null
  const { type, name, url, downloadUrl, canDownload = true } = filePreview
  const videoError = videoErrorUrl === url

  return (
    <ModalPortal>
      <div className="modal-backdrop file-preview-backdrop" onClick={closeFilePreview}>
        <div
          className={`file-preview is-${type}`}
          role="dialog"
          aria-modal="true"
          aria-label={name}
          onClick={(event) => event.stopPropagation()}
        >
          <header className="file-preview-head">
            <strong title={name}>{name}</strong>
            <div className="file-preview-actions">
              {canDownload ? (
                <a className="btn btn-secondary" href={downloadUrl} download={name}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 19h14"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  {t('preview.download')}
                </a>
              ) : null}
              <button
                type="button"
                className="file-preview-close"
                aria-label={t('auth.close')}
                onClick={closeFilePreview}
              >
                ×
              </button>
            </div>
          </header>
          <div className="file-preview-body">
            {type === 'image' ? <img src={url} alt={name} /> : null}
            {type === 'pdf' || type === 'text' ? <iframe src={url} title={name} /> : null}
            {type === 'video' ? (
              <>
                <video
                  src={url}
                  controls
                  autoPlay
                  playsInline
                  onError={() => setVideoErrorUrl(url)}
                >
                  <track kind="captions" />
                </video>
                {videoError ? <p className="file-preview-error">{t('preview.videoUnsupported')}</p> : null}
              </>
            ) : null}
            {type === 'audio' ? (
              <div className="file-preview-audio">
                <span aria-hidden="true">♪</span>
                <audio src={url} controls autoPlay />
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </ModalPortal>
  )
}
