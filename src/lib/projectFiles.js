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

export function isPreviewable(file) {
  const name = String(file?.name || '').toLowerCase()
  const mime = String(file?.mime || '').toLowerCase()
  const kind = String(file?.kind || '')
  if (kind === 'pdf' || mime.includes('pdf') || name.endsWith('.pdf')) return true
  if (mime.startsWith('image/') || /\.(jpe?g|png|webp|gif|svg|bmp|avif)$/i.test(name)) return true
  if (mime.startsWith('text/') || /\.(txt|csv|md|log|json)$/i.test(name)) return true
  return false
}

export function kindFromFileName(fileName = '', mime = '') {
  const name = String(fileName).toLowerCase()
  const type = String(mime).toLowerCase()
  if (type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf'
  if (type.includes('zip') || name.endsWith('.zip')) return 'zip'
  if (type.startsWith('image/')) return 'gallery'
  return 'file'
}
