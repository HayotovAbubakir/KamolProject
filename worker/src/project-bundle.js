import { zipSync } from 'fflate'
import { isOwnerUser } from './authorization.js'
import { userOwnsPurchase } from './db.js'
import { safeDownloadName } from './utils.js'

const MAX_BUNDLE_BYTES = 180 * 1024 * 1024

const ZIP_KINDS = new Set(['pdf', 'zip', 'file', 'cadastre', 'gallery', 'image'])

function uniquePath(used, folder, name) {
  const base = safeDownloadName(name || 'file')
  let path = `${folder}/${base}`
  let i = 2
  while (used.has(path)) {
    const dot = base.lastIndexOf('.')
    const stem = dot > 0 ? base.slice(0, dot) : base
    const ext = dot > 0 ? base.slice(dot) : ''
    path = `${folder}/${stem}-${i}${ext}`
    i += 1
  }
  used.add(path)
  return path
}

export async function buildProjectBundle(env, projectId, user) {
  if (!user) return { ok: false, error: 'auth' }
  const row = await env.DB.prepare('SELECT id, name FROM projects WHERE id = ?')
    .bind(projectId)
    .first()
  if (!row) return { ok: false, error: 'not_found' }
  const owns = isOwnerUser(user) || await userOwnsPurchase(env, user.id, projectId)
  if (!owns) return { ok: false, error: 'purchase_required' }

  const { results: files } = await env.DB.prepare(
    `SELECT id, kind, r2_key, file_name, mime, sort_order
     FROM project_files
     WHERE project_id = ?
     ORDER BY kind, sort_order, created_at`,
  )
    .bind(projectId)
    .all()

  const zipEntries = {}
  const used = new Set()
  let total = 0

  for (const meta of files || []) {
    if (!meta?.r2_key || !ZIP_KINDS.has(String(meta.kind || ''))) continue
    const obj = await env.FILES.get(meta.r2_key)
    if (!obj) continue
    const buf = new Uint8Array(await obj.arrayBuffer())
    total += buf.byteLength
    if (total > MAX_BUNDLE_BYTES) return { ok: false, error: 'bundle_too_large' }
    const folder = meta.kind === 'gallery' || meta.kind === 'image' ? 'rasmlar' : 'fayllar'
    const name = meta.file_name || `${meta.kind}-${meta.id}`
    const path = uniquePath(used, folder, name)
    zipEntries[path] = buf
  }

  if (!Object.keys(zipEntries).length) return { ok: false, error: 'not_found' }

  const zipped = zipSync(zipEntries, { level: 1 })
  const slug = safeDownloadName(String(row.name || 'loyiha').replace(/\s+/g, '-')).slice(0, 60)
  const fileName = `${slug || 'loyiha'}-fayllar.zip`

  return {
    ok: true,
    body: zipped,
    fileName,
  }
}