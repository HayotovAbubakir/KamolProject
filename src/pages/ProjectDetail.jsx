import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Reveal from '../components/Reveal'
import ProjectVisual from '../components/ProjectVisual'
import { useApp } from '../context/useApp'
import { api } from '../lib/api'
import { isPreviewable, projectAttachments, fileChipLabel } from '../lib/projectFiles'
import { styleLabel } from '../lib/styles'
import SocialRail from '../components/SocialRail'

export default function ProjectDetail() {
  const { id } = useParams()
  const {
    projects,
    locale,
    t,
    addToCart,
    toggleSaved,
    savedIds,
    downloadProjectFile,
    hasPurchased,
    isOwner,
    ready,
    socialContent,
    toggleProjectLike,
  } = useApp()
  const fromList = projects.find((item) => item.id === id)
  const [project, setProject] = useState(fromList || null)
  const [active, setActive] = useState(0)
  const purchased = Boolean(project && hasPurchased(project.id))

  useEffect(() => {
    if (fromList) {
      setProject(fromList)
      return undefined
    }
    let cancelled = false
    api.project(id)
      .then((data) => {
        if (!cancelled) setProject(data.project || null)
      })
      .catch(() => {
        if (!cancelled) setProject(null)
      })
    return () => {
      cancelled = true
    }
  }, [fromList, id])

  const gallery = useMemo(() => {
    if (!project) return []
    const extras = (project.gallery || [])
      .filter((item) => item.showBeforePurchase !== false || purchased || isOwner)
      .map((item) => item.url)
      .filter(Boolean)
    const cover = project.coverImage ? [project.coverImage] : []
    return [...cover, ...extras.filter((url) => url !== project.coverImage)]
  }, [isOwner, project, purchased])

  const description = project?.description?.[locale] || project?.description?.uz || ''
  const current = gallery[active] || project?.coverImage || ''

  if (!ready && !project) {
    return (
      <div className="container page-hero">
        <Reveal>
          <p>{t('projects.loading')}</p>
        </Reveal>
      </div>
    )
  }

  if (!project) {
    return (
      <div className="container page-hero">
        <Reveal>
          <h1>{t('projects.notFound')}</h1>
          <Link to="/projects" className="btn btn-primary">{t('projects.back')}</Link>
        </Reveal>
      </div>
    )
  }

  return (
    <div className="container project-detail">
      <Reveal>
        <Link to="/projects" className="text-arrow-link project-detail-back">
          ← {t('projects.back')}
        </Link>
      </Reveal>

      <div className="project-detail-layout">
        <Reveal>
          <div className="project-detail-media">
            {current ? (
              <img src={current} alt={project.name} />
            ) : (
              <ProjectVisual tone={project.tone} />
            )}
            {gallery.length > 1 ? (
              <div className="project-detail-gallery-nav">
                <button type="button" onClick={() => setActive((active - 1 + gallery.length) % gallery.length)} aria-label="Previous image">‹</button>
                <span>{active + 1} / {gallery.length}</span>
                <button type="button" onClick={() => setActive((active + 1) % gallery.length)} aria-label="Next image">›</button>
              </div>
            ) : null}
            {gallery.length > 1 ? (
              <div className="project-detail-thumbs">
                {gallery.map((src, index) => (
                  <button
                    type="button"
                    key={src}
                    className={index === active ? 'is-active' : ''}
                    onClick={() => setActive(index)}
                  >
                    <img src={src} alt="" />
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </Reveal>

        <Reveal>
          <div className="project-detail-copy">
            <span className="section-kicker">
              {styleLabel(project.style) || project.category}
            </span>
            <h1>{project.name}</h1>
            <button
              type="button"
              className={`project-like-button project-like-button-large${project.likedByUser ? ' is-liked' : ''}`}
              onClick={() => toggleProjectLike(project.id)}
              aria-pressed={Boolean(project.likedByUser)}
            >
              <span aria-hidden="true">{project.likedByUser ? '♥' : '♡'}</span>
              <span>{Number(project.likesCount || 50).toLocaleString()}</span>
            </button>
            <strong className="project-detail-price">
              ${Number(project.price || 0).toLocaleString()}
            </strong>
            <p>{description}</p>

            <div className="plan-specs">
              {project.areaSqm ? (
                <span>
                  <em>{project.areaSqm}</em>
                  {' '}
                  m²
                </span>
              ) : null}
              {project.bedrooms != null ? (
                <span>
                  <em>{project.bedrooms}</em>
                  {' '}
                  {t('plan.beds')}
                </span>
              ) : null}
              {project.bathrooms != null ? (
                <span>
                  <em>{project.bathrooms}</em>
                  {' '}
                  {t('plan.baths')}
                </span>
              ) : null}
              {project.stories != null ? (
                <span>
                  <em>{project.stories}</em>
                  {' '}
                  {t('plan.stories')}
                </span>
              ) : null}
              {project.garageCars != null ? (
                <span>
                  <em>{project.garageCars}</em>
                  {' '}
                  {t('plan.cars')}
                </span>
              ) : null}
              {project.widthM ? (
                <span>
                  <em>{project.widthM}</em>
                  {' '}
                  {t('owner.widthM')}
                </span>
              ) : null}
              {project.depthM ? (
                <span>
                  <em>{project.depthM}</em>
                  {' '}
                  {t('owner.depthM')}
                </span>
              ) : null}
            </div>

            {project.floorDetails?.length ? (
              <section className="project-floor-summary" aria-label={t('owner.floorDetails')}>
                <h2>{t('owner.floorDetails')}</h2>
                {project.floorDetails.map((floor, floorIndex) => {
                  const defaultRooms = [
                    ['bedrooms', t('owner.bedrooms')],
                    ['kidsBedroom', t('owner.kidsBedroom')],
                    ['kitchen', t('owner.kitchen')],
                    ['livingRoom', t('owner.livingRoom')],
                    ['bathroom', t('owner.bathrooms')],
                    ['hall', t('owner.hall')],
                  ]
                  const rooms = defaultRooms
                    .map(([key, label]) => ({ label, value: Number(floor.rooms?.[key] || 0) }))
                    .filter((room) => room.value > 0)
                    .concat(
                      (floor.customRooms || [])
                        .map((room) => ({ label: room.title, value: Number(room.value || 0) }))
                        .filter((room) => room.label && room.value > 0),
                    )
                  if (!rooms.length) return null
                  return (
                    <div className="project-floor-summary-card" key={`floor-${floorIndex + 1}`}>
                      <strong>{floorIndex + 1}-{t('owner.floor')}</strong>
                      <ul>
                        {rooms.map((room) => (
                          <li key={room.label}>
                            <span>{room.label}</span>
                            <b>{room.value}</b>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )
                })}
              </section>
            ) : null}

            <div className="plan-card-files">
              {projectAttachments(project)
                .filter((file) => purchased || isOwner || (file.showBeforePurchase && isPreviewable(file)))
                .map((file) => (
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

            {purchased ? (
              <p className="purchase-badge">{t('projects.purchasedHint')}</p>
            ) : null}

            <div className="inline-actions">
              <button
                type="button"
                className="btn btn-dark"
                onClick={() =>
                  addToCart({
                    id: project.id,
                    name: project.name,
                    price: project.price || 1800,
                    quantity: 1,
                    tone: project.tone,
                    coverImage: project.coverImage || '',
                  })
                }
              >
                {purchased ? t('projects.addCart') : t('projects.buy')}
              </button>
              {!purchased ? (
                <Link to="/cart" className="btn btn-secondary">
                  {t('toast.viewCart')}
                </Link>
              ) : (
                <Link to="/purchases" className="btn btn-secondary">
                  {t('account.purchases')}
                </Link>
              )}
              <button type="button" className="btn btn-secondary" onClick={() => toggleSaved(project.id)}>
                {savedIds.includes(project.id) ? t('projects.saved') : t('projects.save')}
              </button>
            </div>
            <SocialRail
              content={socialContent.projects?.[project.id]}
              scope="project"
              projectId={project.id}
              title={project.name}
            />
          </div>
        </Reveal>
      </div>
    </div>
  )
}
