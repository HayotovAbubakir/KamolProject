const PRIVATE_FILE_FIELDS = [
  'imageFileId',
  'imageName',
  'imageMime',
  'pdfFileId',
  'pdfName',
  'zipFileId',
  'zipName',
  'cadastreFileId',
  'cadastreName',
]

export function filterProjectFiles(project, { isOwner = false, purchased = false } = {}) {
  if (!project || isOwner || purchased) return project

  const publicProject = { ...project }
  for (const field of PRIVATE_FILE_FIELDS) delete publicProject[field]
  return {
    ...publicProject,
    gallery: (project.gallery || []).filter((file) => file.showBeforePurchase),
    attachments: (project.attachments || []).filter((file) => file.showBeforePurchase),
  }
}

export async function isRegisteredProjectCover(env, key) {
  const cover = await env.DB.prepare(
    'SELECT 1 AS is_cover FROM projects WHERE cover_image_key = ? LIMIT 1',
  )
    .bind(key)
    .first()
  return Boolean(cover)
}
