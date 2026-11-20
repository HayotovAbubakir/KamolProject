import { zipSync } from 'fflate'
import { fileDownloadUrl } from './api'
import { projectAttachments } from './projectFiles'

function safeName(name) {
  const cleaned = String(name || 'file').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim()
  return cleaned.slice(0, 120) || 'file'
}

function uniquePath(used, folder, name) {
  const base = safeName(name)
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

export function bundleSources(project) {
  const sources = []
  const seen = new Set()
  const add = (id, folder, name) => {
    if (!id || seen.has(id)) return
    seen.add(id)
    sources.push({ id, folder, name: name || 'file' })
  }

  for (const item of project?.gallery || []) {
    add(item?.id, 'rasmlar', item?.name)
  }
  add(project?.imageFileId, 'rasmlar', project?.imageName || 'cover')
  for (const file of projectAttachments(project)) {
    add(file.id, 'fayllar', file.name)
  }
  return sources
}

export async function zipProjectFiles(project) {
  const sources = bundleSources(project)
  if (!sources.length) return null

  const used = new Set()
  const entries = {}
  for (const source of sources) {
    const res = await fetch(fileDownloadUrl(source.id), { credentials: 'include' })
    if (!res.ok) {
      const err = new Error('request_failed')
      err.status = res.status
      throw err
    }
    entries[uniquePath(used, source.folder, source.name)] = new Uint8Array(await res.arrayBuffer())
  }

  return zipSync(entries, { level: 0 })
}
