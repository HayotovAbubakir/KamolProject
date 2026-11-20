import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/useApp'
import { api } from '../lib/api'
import { withImageWidth } from '../lib/imageVariants'
import ModalPortal from './ModalPortal'

function documentNumber(purchase, project) {
  const source = String(purchase?.orderId || purchase?.id || project?.id || '')
  const tail = source.replace(/[^A-Za-z0-9]/g, '').slice(-6).toUpperCase()
  return `KP-${project?.projectCode || 'P'}-${tail || '000000'}`
}

function HandoverBody({ project, purchase, imagesCount, filesCount, onDownload, downloadLabel }) {
  const { t, locale, user } = useApp()
  const ownerName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.login || '—'
  const date = purchase?.createdAt ? new Date(purchase.createdAt) : null
  const dateLabel = date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString(locale === 'en' ? 'en-GB' : locale === 'ru' ? 'ru-RU' : 'uz-UZ', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
    : '—'

  return (
    <>
      <div className="handover-head">
        <span className="handover-kicker">{t('handover.kicker')}</span>
        <span className="handover-seal" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="m5 12.5 4.2 4.2L19 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </div>
      <h2 className="handover-title">{t('handover.title')}</h2>
      <p className="handover-project">
        {project.name}
        {project.projectCode ? <span> · #{project.projectCode}</span> : null}
      </p>
      <p className="handover-text">{t('handover.text')}</p>
      <dl className="handover-meta">
        <div>
          <dt>{t('handover.owner')}</dt>
          <dd>{ownerName}</dd>
        </div>
        <div>
          <dt>{t('handover.date')}</dt>
          <dd>{dateLabel}</dd>
        </div>
        <div>
          <dt>{t('handover.document')}</dt>
          <dd>{documentNumber(purchase, project)}</dd>
        </div>
        <div>
          <dt>{t('handover.contents')}</dt>
          <dd>
            {imagesCount} {t('handover.images')} · {filesCount} {t('handover.files')}
          </dd>
        </div>
      </dl>
      <div className="handover-actions">
        <a
          className="btn btn-primary"
          href="#project-downloads"
          onClick={(event) => {
            event.preventDefault()
            onDownload?.()
          }}
        >
          {downloadLabel || t('projects.downloadAll')}
        </a>
        <Link className="btn btn-secondary" to="/purchases">
          {t('handover.purchases')}
        </Link>
      </div>
      <div className="handover-footer">
        <p>{t('handover.support')}</p>
        <span>— {t('handover.signature')}</span>
      </div>
    </>
  )
}

export default function ProjectHandover({
  project,
  imagesCount,
  filesCount,
  showModal,
  onCloseModal,
  onDownload,
}) {
  const { t, bundleProgress } = useApp()
  const downloadLabel = bundleProgress?.id === project?.id ? `${bundleProgress.percent}%` : ''
  const [purchase, setPurchase] = useState(null)

  useEffect(() => {
    let alive = true
    api.getPurchases()
      .then((data) => {
        if (!alive) return
        const match = (data.purchases || []).find((item) => item.projectId === project.id)
        setPurchase(match || null)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [project.id])

  useEffect(() => {
    if (!showModal) return undefined
    document.body.classList.add('modal-open')
    const onKey = (event) => {
      if (event.key === 'Escape') onCloseModal()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.classList.remove('modal-open')
      window.removeEventListener('keydown', onKey)
    }
  }, [onCloseModal, showModal])

  const cover = project.coverImage ? withImageWidth(project.coverImage, 1280) : ''

  return (
    <>
      <section className="handover-card is-wide" aria-label={t('handover.kicker')}>
        <HandoverBody
          project={project}
          purchase={purchase}
          imagesCount={imagesCount}
          filesCount={filesCount}
          onDownload={onDownload}
          downloadLabel={downloadLabel}
        />
      </section>

      {showModal ? (
        <ModalPortal>
          <div className="modal-backdrop handover-backdrop" onClick={onCloseModal}>
            <div
              className="handover-dialog"
              role="dialog"
              aria-modal="true"
              aria-label={t('handover.title')}
              onClick={(event) => event.stopPropagation()}
            >
              {cover ? (
                <div className="handover-cover">
                  <img src={cover} alt="" decoding="async" />
                </div>
              ) : null}
              <div className="handover-card is-dialog">
                <HandoverBody
                  project={project}
                  purchase={purchase}
                  imagesCount={imagesCount}
                  filesCount={filesCount}
                  onDownload={() => {
                    onCloseModal?.()
                    onDownload?.()
                  }}
                  downloadLabel={downloadLabel}
                />
                <button type="button" className="handover-close-link" onClick={onCloseModal}>
                  {t('handover.close')} →
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      ) : null}
    </>
  )
}
