import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Reveal from '../components/Reveal'
import ProjectVisual from '../components/ProjectVisual'
import { useApp } from '../context/useApp'
import { api } from '../lib/api'
import { projectAttachments, fileChipLabel } from '../lib/projectFiles'

export default function Purchases() {
  const {
    t,
    isAuthenticated,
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
    if (!isAuthenticated) return undefined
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

  return (
    <div className="container page-hero">
      <Reveal>
        <h1>{t('purchases.title')}</h1>
        <p>{t('purchases.intro')}</p>
      </Reveal>

      {confirming ? (
        <Reveal>
          <div className="project-empty-state">
            <p>{t('purchases.confirming')}</p>
          </div>
        </Reveal>
      ) : !purchases.length ? (
        <Reveal>
          <div className="project-empty-state">
            <p>{t('purchases.empty')}</p>
            <Link to="/projects" className="btn btn-primary">
              {t('nav.projects')}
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
                <article className="cart-item">
                  <div className="cart-thumb" aria-hidden="true">
                    {project.coverImage ? (
                      <img src={project.coverImage} alt="" />
                    ) : (
                      <ProjectVisual tone={project.tone || 'teal'} />
                    )}
                  </div>
                  <div>
                    <h3>
                      <Link to={`/projects/${project.id}`}>{project.name}</Link>
                    </h3>
                    {description ? <p className="price">{description}</p> : null}
                    <p className="price">
                      {t('purchases.boughtOn')}{' '}
                      {new Date(entry.createdAt).toLocaleDateString(locale)}
                    </p>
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
                </article>
              </Reveal>
            )
          })}
        </div>
      )}
    </div>
  )
}
