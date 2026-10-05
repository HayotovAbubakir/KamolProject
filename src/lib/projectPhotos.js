export function projectPreview(project, usedUrls) {
  const src = project?.coverImage
  if (!src || usedUrls?.has(src)) return null
  usedUrls?.add(src)
  return {
    src,
    alt: project.name,
    href: `/projects/${encodeURIComponent(project.id)}`,
  }
}

export function photoForCategory(projects, category, fallback) {
  for (const project of (projects || []).filter((item) => item.category === category)) {
    const photo = projectPreview(project)
    if (photo) return photo
  }
  return fallback ? { src: fallback, alt: '', href: '/projects' } : null
}
