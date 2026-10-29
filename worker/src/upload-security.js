const UPLOAD_CHUNK_BYTES = 16 * 1024 * 1024
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024
const BLOCKED_EXTENSIONS = new Set([
  'aab', 'apk', 'apks', 'app', 'asp', 'aspx', 'bat', 'bash', 'class', 'cmd', 'com',
  'dll', 'dmg', 'exe', 'hta', 'html', 'htm', 'jar', 'js', 'jse', 'lnk', 'msi', 'msp',
  'php', 'ps1', 'psm1', 'reg', 'scr', 'sh', 'svg', 'sys', 'vbe', 'vbs', 'wsf', 'wsh',
  'xapk',
])

const SOCIAL_MIME_TYPES = new Set([
  'image/avif',
  'image/gif',
  'image/jpeg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/quicktime',
  'video/webm',
])

function fileExtension(fileName) {
  const name = String(fileName || '').trim().toLowerCase()
  const dot = name.lastIndexOf('.')
  return dot < 0 ? '' : name.slice(dot + 1)
}

function hasControlCharacters(value) {
  for (const char of value) {
    const code = char.charCodeAt(0)
    if (code < 32 || code === 127) return true
  }
  return false
}

function startsWith(bytes, expected) {
  return expected.every((byte, index) => bytes[index] === byte)
}

function asciiAt(bytes, offset, value) {
  return [...value].every((char, index) => bytes[offset + index] === char.charCodeAt(0))
}

function imageMatchesMime(bytes, mime) {
  if (mime === 'image/jpeg') return startsWith(bytes, [0xff, 0xd8, 0xff])
  if (mime === 'image/png') {
    return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  }
  if (mime === 'image/gif') return asciiAt(bytes, 0, 'GIF87a') || asciiAt(bytes, 0, 'GIF89a')
  if (mime === 'image/webp') return asciiAt(bytes, 0, 'RIFF') && asciiAt(bytes, 8, 'WEBP')
  if (mime === 'image/avif') {
    return asciiAt(bytes, 4, 'ftyp') && (asciiAt(bytes, 8, 'avif') || asciiAt(bytes, 8, 'avis'))
  }
  return false
}

function videoMatchesMime(bytes, mime) {
  if (mime === 'video/webm') return startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3])
  if (mime === 'video/mp4') return asciiAt(bytes, 4, 'ftyp')
  if (mime === 'video/quicktime') return asciiAt(bytes, 4, 'ftyp') && asciiAt(bytes, 8, 'qt  ')
  return false
}

function isExecutableOrActiveContent(bytes) {
  if (
    startsWith(bytes, [0x4d, 0x5a])
    || startsWith(bytes, [0x7f, 0x45, 0x4c, 0x46])
    || startsWith(bytes, [0xfe, 0xed, 0xfa, 0xce])
    || startsWith(bytes, [0xfe, 0xed, 0xfa, 0xcf])
    || startsWith(bytes, [0xce, 0xfa, 0xed, 0xfe])
    || startsWith(bytes, [0xcf, 0xfa, 0xed, 0xfe])
    || startsWith(bytes, [0xca, 0xfe, 0xba, 0xbe])
    || startsWith(bytes, [0x23, 0x21])
  ) return true
  const text = new TextDecoder().decode(bytes).trimStart().slice(0, 200).toLowerCase()
  return /^<!doctype\s+html|^<html[\s>]|^<svg[\s>]|^<script[\s>]|^<\?xml/i.test(text)
}

export function validateUploadMetadata({ kind, fileName, mime, size, social = false }) {
  const name = String(fileName || '').trim()
  const contentType = String(mime || '').trim().toLowerCase()
  const extension = fileExtension(name)
  const bytes = Number(size)
  const extensions = name.toLowerCase().split('.').slice(1)

  if (
    !name
    || name.length > 180
    || hasControlCharacters(name)
    || !Number.isSafeInteger(bytes)
    || bytes < 1
  ) return 'validation'

  const maxBytes = social
    ? contentType.startsWith('video/') ? 250 * 1024 * 1024 : 25 * 1024 * 1024
    : kind === 'image' || kind === 'gallery' ? 25 * 1024 * 1024
      : kind === 'pdf' ? 100 * 1024 * 1024
        : kind === 'zip' || kind === 'file' ? 500 * 1024 * 1024 : MAX_UPLOAD_BYTES
  if (bytes > Math.min(maxBytes, MAX_UPLOAD_BYTES)) return 'file_too_large'
  if (extensions.some((value) => BLOCKED_EXTENSIONS.has(value)) || /[. ]$/.test(name)) {
    return 'file_type'
  }
  if (/^(text\/html|image\/svg\+xml|application\/(x-)?javascript)$/i.test(contentType)) {
    return 'file_type'
  }

  if (social) {
    if (!SOCIAL_MIME_TYPES.has(contentType)) return 'story_media_type'
    return null
  }
  if (kind === 'image' || kind === 'gallery') {
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'].includes(contentType)) {
      return 'image_type'
    }
  }
  if (kind === 'pdf') {
    if (extension !== 'pdf' || (contentType && contentType !== 'application/pdf')) return 'pdf_type'
  }
  if (kind === 'zip') {
    const zipMime = !contentType
      || contentType === 'application/octet-stream'
      || contentType === 'application/zip'
      || contentType === 'application/x-zip-compressed'
    if (extension !== 'zip' || !zipMime) return 'zip_type'
  }

  return null
}

export function validateUploadSignature({ kind, mime, bytes, social = false }) {
  const sample = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || [])
  if (!sample.length) return 'file_content_invalid'
  if (isExecutableOrActiveContent(sample)) return 'file_type'

  const contentType = String(mime || '').toLowerCase()
  if (contentType === 'application/pdf' || kind === 'pdf') {
    return asciiAt(sample, 0, '%PDF-') ? null : 'file_content_invalid'
  }
  if (
    contentType === 'application/zip'
    || contentType === 'application/x-zip-compressed'
    || kind === 'zip'
  ) {
    return startsWith(sample, [0x50, 0x4b, 0x03, 0x04])
      || startsWith(sample, [0x50, 0x4b, 0x05, 0x06])
      || startsWith(sample, [0x50, 0x4b, 0x07, 0x08])
      ? null
      : 'file_content_invalid'
  }
  if (contentType.startsWith('image/') && contentType !== 'image/svg+xml') {
    return imageMatchesMime(sample, contentType) ? null : 'file_content_invalid'
  }
  if (kind === 'image' || kind === 'gallery' || kind === 'cadastre') {
    return imageMatchesMime(sample, contentType) ? null : 'file_content_invalid'
  }
  if (social) {
    return contentType.startsWith('image/')
      ? imageMatchesMime(sample, contentType) ? null : 'file_content_invalid'
      : videoMatchesMime(sample, contentType) ? null : 'file_content_invalid'
  }
  return null
}

export function isAllowedInlineFile(kind, mime, fileName) {
  const contentType = String(mime || '').toLowerCase()
  const extension = fileExtension(fileName)
  const extensionsByMime = {
    'image/jpeg': ['jpg', 'jpeg'],
    'image/png': ['png'],
    'image/webp': ['webp'],
    'image/gif': ['gif'],
    'image/avif': ['avif'],
  }
  if (extensionsByMime[contentType]) return extensionsByMime[contentType].includes(extension)
  return contentType === 'application/pdf'
    && extension === 'pdf'
    && (kind === 'pdf' || kind === 'cadastre' || kind === 'file')
}

export function expectedUploadPartSize(totalSize, partNumber) {
  const totalParts = Math.ceil(totalSize / UPLOAD_CHUNK_BYTES)
  if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > totalParts) return 0
  return partNumber === totalParts
    ? totalSize - (totalParts - 1) * UPLOAD_CHUNK_BYTES
    : UPLOAD_CHUNK_BYTES
}

export function expectedUploadPartCount(totalSize) {
  return Math.ceil(totalSize / UPLOAD_CHUNK_BYTES)
}

export function validateUploadContentSize(totalSize, partNumber, partSize) {
  const expected = expectedUploadPartSize(totalSize, partNumber)
  return expected > 0 && partSize === expected
}
