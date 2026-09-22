import ProjectVisual from './ProjectVisual'

export default function PlanCard({
  project,
  locale,
  t,
  copy,
  saved,
  onAddCart,
  onToggleSave,
  onDownloadPdf,
  onDownloadZip,
  onDownloadCadastre,
}) {
  const description = project.description?.[locale] || project.description?.uz || ''
  const hasImage = Boolean(project.coverImage)

  return (
    <article className="plan-card">
      <div className="plan-card-media">
        {hasImage ? (
          <img src={project.coverImage} alt={project.name} loading="lazy" />
        ) : (
          <ProjectVisual tone={project.tone} />
        )}
        <span className="plan-card-badge">{copy[project.category] || project.category}</span>
        {project.style ? <span className="plan-card-style">{project.style}</span> : null}
      </div>

      <div className="plan-card-body">
        <div className="plan-card-top">
          <h3>{project.name}</h3>
          <strong>${Number(project.price || 0).toLocaleString()}</strong>
        </div>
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
          {project.pdfFileId ? (
            <button type="button" className="file-chip" onClick={onDownloadPdf}>
              PDF
              {project.pdfName ? ` · ${project.pdfName}` : ''}
            </button>
          ) : null}
          {project.zipFileId ? (
            <button type="button" className="file-chip" onClick={onDownloadZip}>
              ZIP
              {project.zipName ? ` · ${project.zipName}` : ''}
            </button>
          ) : null}
          {project.cadastreFileId ? (
            <button type="button" className="file-chip" onClick={onDownloadCadastre}>
              {t('owner.cadastreFile')}
              {project.cadastreName ? ` · ${project.cadastreName}` : ''}
            </button>
          ) : null}
        </div>

        <div className="inline-actions">
          <button type="button" className="btn btn-dark" onClick={onAddCart}>
            {t('projects.addCart')}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onToggleSave}>
            {saved ? t('projects.saved') : t('projects.save')}
          </button>
        </div>
      </div>
    </article>
  )
}
