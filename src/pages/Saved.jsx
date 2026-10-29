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
            <p>{t('saved.empty')}</p>
            <Link to="/projects" className="btn btn-primary">{t('nav.projects')}</Link>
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
