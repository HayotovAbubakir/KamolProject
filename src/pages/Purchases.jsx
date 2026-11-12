import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import Reveal from '../components/Reveal'
import ProjectVisual from '../components/ProjectVisual'
import { useApp } from '../context/useApp'
import { api } from '../lib/api'
import { projectAttachments, fileChipLabel } from '../lib/projectFiles'

export default function Purchases() {
  const {
    t,
    isAuthenticated,
    isOwner,
    openAuth,
    downloadProjectFile,
    refreshPurchases,
    purchases,
    showToast,
    locale,
    setCartItems,
    refreshNotifications,
  } = useApp()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState(false)
  const paid = searchParams.get('paid') === '1'
  const orderId = searchParams.get('order_id')
  const sessionId = searchParams.get('session_id')

  useEffect(() => {
    if (!isAuthenticated || isOwner) return undefined
    let alive = true
    ;(async () => {
      if (!paid) {
        await refreshPurchases()
        return
      }
      setConfirming(true)
      try {
        if (orderId) {
          // Poll a few times while webhook settles
          for (let i = 0; i < 5; i += 1) {
            const conf = await api.confirmCheckout(orderId)
            if (conf.status === 'paid') break
            await new Promise((r) => setTimeout(r, 1200))
          }
        } else if (sessionId) {
          // legacy stripe return
          await api.confirmCheckout(sessionId).catch(() => null)
        }
        await refreshPurchases()
        setCartItems([])
        await refreshNotifications()
        showToast(t('toast.paymentSuccess'))
      } catch {
        showToast(t('toast.paymentPending'), 'error')
      } finally {
        if (alive) {
          setConfirming(false)
          navigate('/purchases', { replace: true })
        }
      }
    })()
    return () => {
      alive = false
    }
  }, [
    isAuthenticated,
    isOwner,
    navigate,
    orderId,
    paid,
    refreshNotifications,
    refreshPurchases,
    sessionId,
    setCartItems,
    showToast,
    t,
  ])

  if (!isAuthenticated) {
    return (
      <div className="container page-hero">
        <Reveal>
          <h1>{t('purchases.title')}</h1>
          <p>{t('toast.needAuth')}</p>
          <button type="button" className="btn btn-primary" onClick={() => openAuth('login')}>
            {t('nav.signIn')}
          </button>
        </Reveal>
      </div>
    )
  }

  if (isOwner) return <Navigate to="/owner" replace />

  return (
    <div className="container page-hero">
      <Reveal>
        <h1>{t('purchases.title')}</h1>
      </Reveal>

      {confirming ? (
        <Reveal>
          <div className="project-empty-state project-empty-state-confirming" role="status">
            <div className="project-empty-icon" aria-hidden="true">
              <svg viewBox="0 0 48 48" fill="none">
                <circle cx="24" cy="24" r="13" />
                <path d="M24 16v8l5 3" />
              </svg>
            </div>
            <div className="project-empty-copy">
              <span className="project-empty-eyebrow">{t('purchases.title')}</span>
              <h2>{t('purchases.confirming')}</h2>
            </div>
          </div>
        </Reveal>
      ) : !purchases.length ? (
        <Reveal>
          <div className="project-empty-state">
            <div className="project-empty-icon" aria-hidden="true">
              <svg viewBox="0 0 48 48" fill="none">
                <path d="M10 14h28v23H10z" />
                <path d="M10 20h28M17 14v23m14-23v23M15 27h4m10 0h4" />
              </svg>
            </div>
            <div className="project-empty-copy">
              <span className="project-empty-eyebrow">{t('purchases.title')}</span>
              <h2>{t('purchases.empty')}</h2>
              <p>{t('purchases.emptyHint')}</p>
            </div>
            <Link to="/projects" className="project-empty-reset">
              {t('nav.projects')}
              <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </Reveal>
      ) : (
        <div className="cart-list">
          {purchases.map((entry) => {
            const project = entry.project
            if (!project) return null
            const description =
              project.description?.[locale] || project.description?.uz || project.tagline?.[locale] || ''
            return (
              <Reveal key={entry.id}>
                <article className="cart-item purchase-item">
                  <div className="cart-thumb" aria-hidden="true">
                    {project.coverImage ? (
                      <img src={project.coverImage} alt="" />
                    ) : (
                      <ProjectVisual tone={project.tone || 'teal'} />
                    )}
                  </div>
                  <div className="purchase-item-content">
                    <h3>
                      <Link to={`/projects/${project.id}`}>{project.name}</Link>
                    </h3>
                    <div className="purchase-library-ready" role="status">
                      <span className="purchase-library-check" aria-hidden="true">✓</span>
                      <span>
                        <strong>{t('projects.purchased')}</strong>
                        <small>
                          {(project.gallery?.length || 0) + Number(Boolean(project.imageFileId))}
                          {' '}
                          {t('projects.purchaseImages')}
                          {' · '}
                          {projectAttachments(project).length}
                          {' '}
                          {t('projects.purchaseFiles')}
                        </small>
                      </span>
                    </div>
                    {description ? <p className="price">{description}</p> : null}
                    <div className="plan-card-files">
                      {projectAttachments(project).map((file) => (
                        <button
                          key={file.id}
                          type="button"
                          className="file-chip"
                          onClick={() => downloadProjectFile(project, file)}
                        >
                          {fileChipLabel(file)}
                        </button>
                      ))}
                    </div>
                  </div>
                  <aside className="purchase-item-actions">
                    <div className="purchase-meta">
                      {entry.price != null ? (
                        <strong className="purchase-paid">
                          {t('purchases.paidAmount')}{' '}
                          {new Intl.NumberFormat(locale, {
                            style: 'currency',
                            currency: 'USD',
                            maximumFractionDigits: 0,
                          }).format(Number(entry.price))}
                        </strong>
                      ) : null}
                      <span>
                        {t('purchases.boughtOn')}{' '}
                        {new Date(entry.createdAt).toLocaleDateString(locale)}
                      </span>
                    </div>
                    <Link to={`/projects/${project.id}`} className="purchase-open-link">
                      <span>{t('purchases.openProject')}</span>
                      <span className="purchase-open-arrow" aria-hidden="true">→</span>
                    </Link>
                  </aside>
                </article>
              </Reveal>
            )
          })}
        </div>
      )}
    </div>
  )
}
