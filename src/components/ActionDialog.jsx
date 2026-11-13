import { useEffect } from 'react'
import { useApp } from '../context/useApp'
import ModalPortal from './ModalPortal'

export default function ActionDialog({ title, children, actions, onClose, busy = false }) {
  const { t } = useApp()

  useEffect(() => {
    document.body.classList.add('modal-open')
    const onKey = (event) => {
      if (event.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.classList.remove('modal-open')
      window.removeEventListener('keydown', onKey)
    }
  }, [busy, onClose])

  return (
    <ModalPortal>
      <div
        className="action-dialog-backdrop"
        onClick={(event) => {
          event.stopPropagation()
          if (!busy) onClose()
        }}
      >
        <div
          className="action-dialog"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="action-dialog-head">
            <h2>{title}</h2>
            <button type="button" onClick={onClose} disabled={busy} aria-label={t('auth.close')}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <div className="action-dialog-body">{children}</div>
          <div className="action-dialog-actions">{actions}</div>
        </div>
      </div>
    </ModalPortal>
  )
}
