import { Link } from 'react-router-dom'
import Reveal from '../components/Reveal'
import SoonMedia from '../components/SoonMedia'
import { useApp } from '../context/useApp'
import { getPageContent } from '../i18n/translations'
import { projectPreview } from '../lib/projectPhotos'

function pickAboutPhotos(projects, count) {
  const allProjects = [...(projects || [])]
  const catalog = allProjects.filter((project) => project.category !== 'technical')
  const pool = catalog.length ? catalog : projects || []
  const usedUrls = new Set()
  const slots = []
  const prefer = ['exterior', 'interior', 'exterior', 'interior']
  const newestWithCover = allProjects
    .filter((project) => project.coverImage)
    .sort(
      (a, b) =>
        (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0),
    )[0]

  if (count > 0) slots.push(projectPreview(newestWithCover, usedUrls))

  const takeFrom = (list, category) => {
    for (const project of list) {
      if (category && project.category !== category) continue
      const photo = projectPreview(project, usedUrls)
      if (photo) return photo
    }
    return null
  }

  for (let index = slots.length; index < count; index += 1) {
    const category = prefer[index % prefer.length]
    slots.push(takeFrom(pool, category) || takeFrom(pool))
  }

  return slots
}

export default function About() {
  const { locale, projects } = useApp()
  const copy = getPageContent(locale, 'about')
  const photos = pickAboutPhotos(projects, copy.sections.length)

  return (
    <div className="container page-hero">
      <Reveal variant="blur">
        <span className="section-kicker">{copy.kicker}</span>
        <h1>{copy.title}</h1>
      </Reveal>

      <div className="about-stack">
        {copy.sections.map(([title, body, points], index) => {
          const photo = photos[index]
          return (
            <article key={title} className="about-block">
              {photo ? (
                <Link to={photo.href} className="about-media" aria-label={photo.alt || title}>
                  <img src={photo.src} alt={photo.alt || ''} loading="lazy" />
                </Link>
              ) : (
                <SoonMedia label={title} />
              )}
              <div className="about-copy">
                <h2>{title}</h2>
                <p>{body}</p>
                <ul className="about-points">
                  {points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
