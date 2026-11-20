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

async function readWithProgress(response, onFileProgress) {
  const declared = Number(response.headers.get('content-length')) || 0
  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer())
    onFileProgress(bytes.byteLength, declared || bytes.byteLength)
    return bytes
  }

  const reader = response.body.getReader()
  const chunks = []
  let received = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    received += value.byteLength
    onFileProgress(received, declared || received)
  }

  const bytes = new Uint8Array(received)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  onFileProgress(received, declared || received)
  return bytes
}

export async function zipProjectFiles(project, onProgress) {
  const sources = bundleSources(project)
  if (!sources.length) return null

  const used = new Set()
  const entries = {}
  const share = 100 / sources.length
  let lastPercent = -1
  const report = (value) => {
    const next = Math.max(0, Math.min(99, Math.round(value)))
    if (next === lastPercent) return
    lastPercent = next
    onProgress?.(next)
  }

  report(0)
  for (let index = 0; index < sources.length; index += 1) {
    const source = sources[index]
    const res = await fetch(fileDownloadUrl(source.id), {
      credentials: 'include',
      signal: AbortSignal.timeout ? AbortSignal.timeout(180000) : undefined,
    })
    if (!res.ok) {
      const err = new Error('request_failed')
      err.status = res.status
      throw err
    }
    entries[uniquePath(used, source.folder, source.name)] = await readWithProgress(
      res,
      (loaded, total) => {
        const fraction = total > 0 ? Math.min(1, loaded / total) : 0
        report(index * share + fraction * share)
      },
    )
    report((index + 1) * share)
  }

  await new Promise((resolve) => window.setTimeout(resolve, 40))
  const zipped = zipSync(entries, { level: 0 })
  onProgress?.(100)
  return zipped
}
