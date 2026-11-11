export function getProjectRenderImages(project) {
  return (project?.gallery || [])
    .filter((item) => (typeof item === 'string' ? Boolean(item) : item?.showBeforePurchase !== false))
    .map((item) => (typeof item === 'string' ? item : item?.url))
    .filter(Boolean)
}
