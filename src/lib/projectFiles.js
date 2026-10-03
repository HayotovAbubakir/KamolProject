const DOWNLOAD_KINDS = new Set(['pdf', 'zip', 'cadastre', 'file'])

export function projectAttachments(project) {
  if (!project) return []
  if (Array.isArray(project.attachments) && project.attachments.length) {
    return project.attachments.filter((item) => item?.id && DOWNLOAD_KINDS.has(item.kind || 'file'))
  }
  const list = []
  if (project.pdfFileId) {
    list.push({ id: project.pdfFileId, kind: 'pdf', name: project.pdfName || 'PDF' })
  }
  if (project.zipFileId) {
    list.push({ id: project.zipFileId, kind: 'zip', name: project.zipName || 'ZIP' })
  }
  if (project.cadastreFileId) {
    list.push({
      id: project.cadastreFileId,
      kind: 'cadastre',
      name: project.cadastreName || 'Cadastre',
    })
  }
  return list
}

export function fileChipLabel(file) {
  const name = file?.name || ''
  if (file?.kind === 'pdf') return name ? `PDF · ${name}` : 'PDF'
  if (file?.kind === 'zip') return name ? `ZIP · ${name}` : 'ZIP'
  return name || file?.kind || 'file'
}

export function previewType(file) {
  const name = String(file?.name || '').toLowerCase()
  const mime = String(file?.mime || '').toLowerCase()
  const kind = String(file?.kind || '')
  if (kind === 'pdf' || mime.includes('pdf') || name.endsWith('.pdf')) return 'pdf'
  if (/\.svg$/i.test(name) || mime.includes('svg')) return null
  if (mime.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(name)) return 'image'
  if (mime.startsWith('audio/') || /\.(mp3|m4a|aac|wav|ogg|oga|flac|opus)$/i.test(name)) return 'audio'
  if (mime.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv)$/i.test(name)) return 'video'
  if (mime.startsWith('text/plain') || /\.(txt|csv|md|log|json)$/i.test(name)) return 'text'
  return null
}

export function isPreviewable(file) {
  return Boolean(previewType(file))
}

export function kindFromFileName(fileName = '', mime = '') {
  const name = String(fileName).toLowerCase()
  const type = String(mime).toLowerCase()
  if (type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf'
  if (type.includes('zip') || name.endsWith('.zip')) return 'zip'
  if (type.startsWith('image/')) return 'gallery'
  return 'file'
}
