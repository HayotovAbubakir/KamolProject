const CHUNK_SIZE = 8 * 1024 * 1024

export async function uploadProjectFile({ projectId, kind, file, onProgress }) {
  if (!file) return null

  const initRes = await fetch('/api/uploads', {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      projectId,
      kind,
      fileName: file.name || kind,
      mime: file.type || 'application/octet-stream',
      size: file.size || 0,
    }),
  })
  const init = await initRes.json()
  if (!initRes.ok) {
    const err = new Error(init?.error || 'upload_init')
    err.code = init?.error || 'upload_init'
    throw err
  }

  const totalParts = Math.max(1, Math.ceil((file.size || 1) / CHUNK_SIZE))
  const parts = []

  for (let index = 0; index < totalParts; index += 1) {
    const chunk = file.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE)
    const partRes = await fetch(
      `/api/uploads/${encodeURIComponent(init.uploadId)}/parts/${index + 1}`,
      {
        method: 'PUT',
        credentials: 'include',
        body: chunk,
      },
    )
    const part = await partRes.json()
    if (!partRes.ok) {
      const err = new Error(part?.error || 'upload_part')
      err.code = part?.error || 'upload_part'
      throw err
    }
    parts.push({ partNumber: index + 1, etag: part.etag })
    onProgress?.((index + 1) / totalParts, file.name)
  }

  const doneRes = await fetch(
    `/api/uploads/${encodeURIComponent(init.uploadId)}/complete`,
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ parts }),
    },
  )
  const done = await doneRes.json()
  if (!doneRes.ok) {
    const err = new Error(done?.error || 'upload_complete')
    err.code = done?.error || 'upload_complete'
    throw err
  }
  return done
}
