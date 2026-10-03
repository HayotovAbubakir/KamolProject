import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Reveal from '../components/Reveal'
import ProjectVisual from '../components/ProjectVisual'
import { useApp } from '../context/useApp'
import { api } from '../lib/api'
import { projectAttachments, fileChipLabel } from '../lib/projectFiles'
import { styleLabel } from '../lib/styles'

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
    ready,
  } = useApp()
  const fromList = projects.find((item) => item.id === id)
  const [project, setProject] = useState(fromList || null)
  const [active, setActive] = useState(0)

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
    const extras = (project.gallery || []).map((item) => item.url).filter(Boolean)
    const cover = project.coverImage ? [project.coverImage] : []
    return [...cover, ...extras.filter((url) => url !== project.coverImage)]
  }, [project])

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

            <div className="plan-card-files">
              {hasPurchased(project.id)
                ? projectAttachments(project).map((file) => (
                    <button
                      key={file.id}
                      type="button"
                      className="file-chip"
                      onClick={() => downloadProjectFile(project, file)}
                    >
                      {fileChipLabel(file)}
                    </button>
                  ))
                : null}
            </div>

            {hasPurchased(project.id) ? (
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
                {hasPurchased(project.id) ? t('projects.addCart') : t('projects.buy')}
              </button>
              {!hasPurchased(project.id) ? (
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
          </div>
        </Reveal>
      </div>
    </div>
  )
}
