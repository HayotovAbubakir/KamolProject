export function withImageWidth(src, width) {
  if (!src) return src
  const separator = src.includes('?') ? '&' : '?'
  return `${src}${separator}width=${width}`
}

export function imageSrcSet(src) {
  return [
    `${withImageWidth(src, 640)} 640w`,
    `${withImageWidth(src, 960)} 960w`,
    `${withImageWidth(src, 1280)} 1280w`,
  ].join(', ')
}
