import { Link, useNavigate } from 'react-router-dom'
import ProjectVisual from './ProjectVisual'
import { isPreviewable, projectAttachments, fileChipLabel } from '../lib/projectFiles'
import { imageSrcSet, withImageWidth } from '../lib/imageVariants'
import { styleLabel } from '../lib/styles'
import { useApp } from '../context/useApp'

export default function PlanCard({
  project,
  locale,
  t,
  copy,
  saved,
  purchased,
  isOwner = false,
  onAddCart,
  onToggleSave,
  onDownloadFile,
}) {
  const description = project.description?.[locale] || project.description?.uz || ''
  const hasImage = Boolean(project.coverImage)
  const href = `/projects/${encodeURIComponent(project.id)}`
  const navigate = useNavigate()
  const { toggleProjectLike } = useApp()

  const openProject = (event) => {
    if (event.target.closest('a, button')) return
    navigate(href)
  }

  return (
    <article
      className="plan-card is-clickable"
      onClick={openProject}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          navigate(href)
        }
      }}
    >
      <Link to={href} className={`plan-card-media${hasImage ? ' has-image' : ''}`}>
        {hasImage ? (
          <img
            src={withImageWidth(project.coverImage, 1280)}
            srcSet={imageSrcSet(project.coverImage)}
            sizes="(max-width: 640px) 100vw, (max-width: 1100px) 50vw, 33vw"
            alt={project.name}
            loading="lazy"
            decoding="async"
            draggable="false"
          />
        ) : (
          <ProjectVisual tone={project.tone} />
        )}
        <span className="plan-card-badge">{copy[project.category] || project.category}</span>
        {purchased ? <span className="plan-card-owned">{t('projects.purchased')}</span> : null}
        {project.style && !purchased ? (
          <span className="plan-card-style">{styleLabel(project.style)}</span>
        ) : null}
      </Link>

      <div className="plan-card-body">
        <div className="plan-card-top">
          <h3>
            <Link to={href}>{project.name}</Link>
          </h3>
          <strong>${Number(project.price || 0).toLocaleString()}</strong>
        </div>
        {project.projectCode ? (
          <small className="project-public-code">{t('cart.projectId')} #{project.projectCode}</small>
        ) : null}
        <button
          type="button"
          className={`project-like-button${project.likedByUser ? ' is-liked' : ''}`}
          onClick={() => toggleProjectLike(project.id)}
          aria-pressed={Boolean(project.likedByUser)}
          aria-label={project.likedByUser ? t('social.unlike') : t('social.like')}
        >
          <span aria-hidden="true">{project.likedByUser ? '♥' : '♡'}</span>
          <span>{Number(project.likesCount || 50).toLocaleString()}</span>
        </button>
        <p>{description}</p>

        <div className="plan-specs" aria-label="Project specs">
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
          {project.widthM && project.depthM ? (
            <span>
              <em>
                {project.widthM}
                ×
                {project.depthM}
              </em>
              {' '}
              m
            </span>
          ) : null}
        </div>

        <div className="plan-card-files">
          {projectAttachments(project)
            .filter((file) => purchased || (file.showBeforePurchase && isPreviewable(file)))
            .map((file) => (
                <button
                  key={file.id}
                  type="button"
                  className="file-chip"
                  onClick={() => onDownloadFile(file)}
                >
                  {fileChipLabel(file)}
                </button>
              ))}
        </div>

        <div className="inline-actions plan-card-actions">
          <Link to={href} className="btn btn-secondary">
            {t('projects.details')}
          </Link>
          {isOwner ? (
            <Link to="/owner?tab=projects" className="btn btn-dark">
              {t('owner.tabProjects')}
            </Link>
          ) : (
            <button type="button" className="btn btn-dark" onClick={onAddCart}>
              {purchased ? t('projects.addCart') : t('projects.buy')}
            </button>
          )}
          <button
            type="button"
            className={`btn-icon-save ${saved ? 'is-saved' : ''}`}
            onClick={onToggleSave}
            aria-label={saved ? t('projects.saved') : t('projects.save')}
            title={saved ? t('projects.saved') : t('projects.save')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'} aria-hidden="true">
              <path
                d="M6 4h12v16l-6-4-6 4V4Z"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>
    </article>
  )
}
