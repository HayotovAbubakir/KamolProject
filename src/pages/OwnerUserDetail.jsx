import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import Reveal from '../components/Reveal'
import Spinner from '../components/Spinner'
import ModalPortal from '../components/ModalPortal'
import ProjectVisual from '../components/ProjectVisual'
import { useApp } from '../context/useApp'
import { filterProjectsBySearch } from '../lib/projectSearch'
import { getPageContent } from '../i18n/translations'

const BACK_HREF = '/owner?tab=users'

function displayName(user) {
  return `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.login
}

function formatMoney(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value)
}

function DetailView({ user, projects, locale }) {
  const {
    t,
    grantProjectToUser,
    revokeProjectFromUser,
  } = useApp()
  const copy = getPageContent(locale, 'projects')
  const [query, setQuery] = useState('')
  const [grantingId, setGrantingId] = useState('')
  const [pending, setPending] = useState(null)
  const [busyRevoke, setBusyRevoke] = useState(false)
  const [wait, setWait] = useState(3)

  const owned = useMemo(() => user.purchases || [], [user.purchases])
  const catalog = useMemo(
    () => {
      const ownedIds = new Set(owned.map((item) => item.projectId))
      return projects.filter((p) => p.category !== 'technical' && !ownedIds.has(p.id))
    },
    [owned, projects],
  )
  const grantPool = useMemo(
    () => filterProjectsBySearch(catalog, query, locale, copy),
    [catalog, query, locale, copy],
  )

  useEffect(() => {
    if (!pending) return undefined
    const timer = window.setInterval(() => setWait((n) => Math.max(0, n - 1)), 1000)
    document.body.classList.add('modal-open')
    const onKey = (e) => {
      if (e.key === 'Escape' && !busyRevoke) setPending(null)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearInterval(timer)
      document.body.classList.remove('modal-open')
      window.removeEventListener('keydown', onKey)
    }
  }, [busyRevoke, pending])

  const grant = async (projectId) => {
    setGrantingId(projectId)
    await grantProjectToUser(user.id, projectId)
    setGrantingId('')
  }

  const confirmRevoke = async () => {
    if (!pending?.projectId) return
    setBusyRevoke(true)
    const result = await revokeProjectFromUser(user.id, pending.projectId)
    setBusyRevoke(false)
    if (result?.ok) setPending(null)
  }

  return (
    <div className="owner-user-detail">
      <Reveal>
        <Link to={BACK_HREF} className="owner-edit-back">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          {t('owner.backToUsers')}
        </Link>

        <header className="owner-user-detail-head">
          <div>
            <span className="owner-user-id-pill owner-user-id-pill-lg">#{user.publicId || '—'}</span>
            <h1>{displayName(user)}</h1>
            <p className="owner-user-detail-meta">
              {user.login}
              {user.phone ? ` · ${user.phone}` : ''}
            </p>
          </div>
          <Link
            to={`/owner?tab=chat&user=${encodeURIComponent(user.id)}`}
            className="btn btn-primary"
          >
            {t('owner.userChat')}
          </Link>
        </header>
      </Reveal>

      <div className="owner-user-detail-grid">
        <section className="account-form-card owner-user-owned-panel">
          <h2>{t('owner.userOwned')}</h2>
          {!owned.length ? (
            <p className="owner-users-empty-inline">{t('owner.userNoOwned')}</p>
          ) : (
            <ul className="owner-user-owned-list">
              {owned.map((item) => {
                const project = projects.find((p) => p.id === item.projectId)
                const name = project?.name || item.projectId
                return (
                  <li key={item.projectId}>
                    <div className="owner-user-owned-thumb">
                      {project?.coverImage ? (
                        <img src={project.coverImage} alt="" />
                      ) : (
                        <ProjectVisual tone={project?.tone || 'teal'} />
                      )}
                    </div>
                    <div className="owner-user-owned-copy">
                      <strong>{name}</strong>
                      {project?.price != null ? (
                        <span>{formatMoney(project.price)}</span>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      className="owner-icon-btn is-danger"
                      aria-label={t('owner.revokeTitle')}
                      onClick={() => {
                        setPending({ projectId: item.projectId, name })
                        setWait(3)
                      }}
                    >
                      ×
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="account-form-card owner-user-grant-panel">
          <div className="owner-user-grant-head">
            <h2>{t('owner.grantBtn')}</h2>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('owner.grantSearch')}
              aria-label={t('owner.grantSearch')}
            />
          </div>

          {!grantPool.length ? (
            <p className="owner-users-empty-inline">{t('owner.grantNone')}</p>
          ) : (
            <ul className="owner-grant-list">
              {grantPool.map((project) => (
                <li key={project.id}>
                  <div className="owner-grant-thumb">
                    {project.coverImage ? (
                      <img src={project.coverImage} alt="" />
                    ) : (
                      <ProjectVisual tone={project.tone || 'teal'} />
                    )}
                  </div>
                  <div className="owner-grant-copy">
                    <strong>{project.name}</strong>
                    <span>{formatMoney(project.price)}</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={Boolean(grantingId)}
                    onClick={() => grant(project.id)}
                  >
                    {grantingId === project.id ? <Spinner /> : null}
                    {t('owner.grantBtn')}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {pending ? (
        <ModalPortal>
          <div className="modal-backdrop confirm-backdrop" onClick={() => {
            if (!busyRevoke) {
              setPending(null)
              setWait(3)
            }
          }}>
            <div
              className="confirm-dialog"
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="confirm-icon" aria-hidden="true">
                !
              </span>
              <h2>{t('owner.revokeTitle')}</h2>
              <p>
                {t('owner.revokeConfirm')} <strong>{pending.name}</strong>
              </p>
              <div className="confirm-actions">
                <button type="button" className="btn btn-secondary" disabled={busyRevoke} onClick={() => {
                  setPending(null)
                  setWait(3)
                }}>
                  {t('owner.dismiss')}
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={wait > 0 || busyRevoke}
                  onClick={confirmRevoke}
                >
                  {busyRevoke ? <Spinner /> : null}
                  {wait > 0 ? `${t('owner.deleteYes')} (${wait})` : t('owner.deleteYes')}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      ) : null}
    </div>
  )
}

export default function OwnerUserDetail() {
  const { userId } = useParams()
  const { isAuthenticated, isOwner, openAuth, listUsers, projects, ready, locale, t } = useApp()
  const users = listUsers()
  const user = users.find((item) => item.id === userId)

  if (!isAuthenticated) {
    return (
      <div className="container page-hero">
        <Reveal>
          <h1>{t('owner.title')}</h1>
          <p>{t('toast.needAuth')}</p>
          <button type="button" className="btn btn-primary" onClick={() => openAuth('login')}>
            {t('nav.signIn')}
          </button>
        </Reveal>
      </div>
    )
  }
  if (!isOwner) return <Navigate to="/" replace />
  if (!user) {
    if (!ready) return null
    return <Navigate to={BACK_HREF} replace />
  }

  return (
    <div className="container page-hero owner-page owner-page-wide">
      <DetailView key={user.id} user={user} projects={projects} locale={locale} />
    </div>
  )
}
