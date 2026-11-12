import { Link } from 'react-router-dom'
import Reveal from '../components/Reveal'
import PlanCard from '../components/PlanCard'
import { useApp } from '../context/useApp'

export default function Saved() {
  const {
    projects,
    savedIds,
    toggleSaved,
    addToCart,
    hasPurchased,
    downloadProjectFile,
    locale,
    t,
    isAuthenticated,
    openAuth,
    isOwner,
  } = useApp()

  const savedProjects = projects.filter(
    (project) => savedIds.includes(project.id) && project.category !== 'technical',
  )
  const categoryCopy = {
    interior: t('owner.catInterior'),
    exterior: t('owner.catExterior'),
    technical: t('owner.catTechnical'),
  }

  if (!isAuthenticated) {
    return (
      <div className="container page-hero">
        <Reveal>
          <h1>{t('saved.title')}</h1>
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
        <h1>{t('saved.title')}</h1>
      </Reveal>

      {!savedProjects.length ? (
        <Reveal>
          <div className="project-empty-state">
            <div className="project-empty-icon" aria-hidden="true">
              <svg viewBox="0 0 48 48" fill="none">
                <path d="M14 9h20v30l-10-6-10 6V9Z" />
                <path d="M19 15h10" />
              </svg>
            </div>
            <div className="project-empty-copy">
              <span className="project-empty-eyebrow">{t('saved.title')}</span>
              <h2>{t('saved.empty')}</h2>
              <p>{t('saved.emptyHint')}</p>
            </div>
            <Link to="/projects" className="project-empty-reset">
              {t('nav.projects')}
              <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </Reveal>
      ) : (
        <div className="plan-grid">
          {savedProjects.map((project) => (
            <Reveal key={project.id}>
              <PlanCard
                project={project}
                locale={locale}
                t={t}
                copy={categoryCopy}
                saved
                purchased={hasPurchased(project.id)}
                isOwner={isOwner}
                onAddCart={() =>
                  addToCart({
                    id: project.id,
                    name: project.name,
                    price: project.price || 1800,
                    quantity: 1,
                    tone: project.tone,
                    coverImage: project.coverImage || '',
                  })
                }
                onToggleSave={() => toggleSaved(project.id)}
                onDownloadFile={(file) => downloadProjectFile(project, file)}
              />
            </Reveal>
          ))}
        </div>
      )}
    </div>
  )
}
