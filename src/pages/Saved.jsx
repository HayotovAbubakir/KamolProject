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
          <section className="project-empty-state" aria-labelledby="saved-empty-title">
            <div className="project-empty-icon" aria-hidden="true">
              <svg viewBox="0 0 48 48" fill="none">
                <path d="M14 10h20a2 2 0 0 1 2 2v26l-12-7-12 7V12a2 2 0 0 1 2-2Z" />
              </svg>
            </div>
            <div className="project-empty-copy">
              <h2 id="saved-empty-title">{t('saved.empty')}</h2>
            </div>
            <Link to="/projects" className="project-empty-reset">
              {t('nav.projects')}
              <span aria-hidden="true">↗</span>
            </Link>
          </section>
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
