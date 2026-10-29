export const UPLOAD_CHUNK_SIZE = 16 * 1024 * 1024
const PART_CONCURRENCY = 3

async function optimizeGalleryImage(file) {
  if (
    typeof createImageBitmap !== 'function'
    || !file.type.startsWith('image/')
    || file.type === 'image/svg+xml'
    || file.type === 'image/gif'
  ) return file

  const bitmap = await createImageBitmap(file)
  try {
    const longestSide = Math.max(bitmap.width, bitmap.height)
    if (longestSide <= 2400 && file.size <= 1_500_000) return file

    const scale = Math.min(1, 2400 / longestSide)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('gallery_image_optimization_failed')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const optimized = await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob)
        else reject(new Error('gallery_image_optimization_failed'))
      }, 'image/webp', 0.88)
    })
    if (optimized.type !== 'image/webp' || optimized.size >= file.size) return file

    const name = file.name.replace(/\.[^.]+$/, '') || 'gallery-image'
    return new File([optimized], `${name}.webp`, {
      type: optimized.type,
      lastModified: file.lastModified,
    })
  } finally {
    bitmap.close()
  }
}

function uploadPart(uploadId, partNumber, chunk, onProgress) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('PUT', `/api/uploads/${encodeURIComponent(uploadId)}/parts/${partNumber}`)
    request.withCredentials = true
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded)
    }
    request.onerror = () => {
      const error = new Error('upload_network_error')
      error.code = 'upload_network_error'
      reject(error)
    }
    request.onabort = () => {
      const error = new Error('upload_aborted')
      error.code = 'upload_aborted'
      reject(error)
    }
    request.onload = () => {
      let body
      try {
        body = JSON.parse(request.responseText)
      } catch {
        body = null
      }
      if (request.status < 200 || request.status >= 300) {
        const error = new Error(body?.error || 'upload_part')
        error.code = body?.error || 'upload_part'
        reject(error)
        return
      }
      resolve(body)
    }
    request.send(chunk)
  })
}

export async function uploadProjectFile({
  projectId,
  kind,
  file,
  showBeforePurchase,
  social,
  uploadId: savedUploadId,
  completedParts: savedParts = [],
  onState,
  onProgress,
}) {
  if (!file) return null
  const uploadFile = kind === 'gallery' ? await optimizeGalleryImage(file) : file

  const initRes = await fetch('/api/uploads', {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      projectId,
      kind,
      fileName: uploadFile.name || kind,
      mime: uploadFile.type || 'application/octet-stream',
      size: uploadFile.size || 0,
      showBeforePurchase,
      clientUploadId: savedUploadId || undefined,
      ...(social ? { social } : {}),
    }),
  })
  const init = await initRes.json()
  if (!initRes.ok) {
    const err = new Error(init?.error || 'upload_init')
    err.code = init?.error || 'upload_init'
    throw err
  }

  const uploadId = init.uploadId
  let parts = [...savedParts]
  const completedPartNumbers = new Set(parts.map((part) => Number(part.partNumber)))
  const totalParts = Math.max(1, Math.ceil((uploadFile.size || 1) / UPLOAD_CHUNK_SIZE))
  let completedBytes = [...completedPartNumbers].reduce((total, partNumber) => {
    const start = (partNumber - 1) * UPLOAD_CHUNK_SIZE
    return total + Math.min(UPLOAD_CHUNK_SIZE, Math.max(0, uploadFile.size - start))
  }, 0)
  await onState?.({ uploadId, completedParts: parts })
  onProgress?.(Math.min(1, completedBytes / uploadFile.size), uploadFile.name)

  const pendingParts = Array.from({ length: totalParts }, (_, index) => index + 1)
    .filter((partNumber) => !completedPartNumbers.has(partNumber))
  let nextPartIndex = 0
  const inFlightBytes = new Map()
  const reportProgress = () => {
    const uploadedBytes = completedBytes
      + [...inFlightBytes.values()].reduce((sum, value) => sum + value, 0)
    onProgress?.(Math.min(1, uploadedBytes / uploadFile.size), uploadFile.name)
  }
  const uploadNextPart = async () => {
    while (nextPartIndex < pendingParts.length) {
      const partNumber = pendingParts[nextPartIndex]
      nextPartIndex += 1
      const chunk = uploadFile.slice(
        (partNumber - 1) * UPLOAD_CHUNK_SIZE,
        partNumber * UPLOAD_CHUNK_SIZE,
      )
      try {
        const part = await uploadPart(uploadId, partNumber, chunk, (loadedBytes) => {
          inFlightBytes.set(partNumber, Math.min(chunk.size, loadedBytes))
          reportProgress()
        })
        parts = [
          ...parts.filter((entry) => Number(entry.partNumber) !== partNumber),
          { partNumber, etag: part?.etag },
        ].sort((left, right) => left.partNumber - right.partNumber)
        completedBytes += chunk.size
        inFlightBytes.delete(partNumber)
        reportProgress()
        await onState?.({ uploadId, completedParts: parts })
      } catch (error) {
        inFlightBytes.delete(partNumber)
        reportProgress()
        throw error
      }
    }
  }
  const partResults = await Promise.allSettled(
    Array.from(
      { length: Math.min(PART_CONCURRENCY, pendingParts.length) },
      () => uploadNextPart(),
    ),
  )
  const failedPart = partResults.find((result) => result.status === 'rejected')
  if (failedPart) throw failedPart.reason

  const doneRes = await fetch(
    `/api/uploads/${encodeURIComponent(uploadId)}/complete`,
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
