import assert from 'node:assert/strict'
import test from 'node:test'
import {
  expectedUploadPartCount,
  expectedUploadPartSize,
  isAllowedInlineFile,
  validateUploadContentSize,
  validateUploadMetadata,
  validateUploadSignature,
} from '../src/upload-security.js'

test('blocks executable and active-content extensions regardless of MIME type', () => {
  for (const fileName of [
    'installer.apk',
    'installer.apk.',
    'payload.exe',
    'page.svg',
    'script.js',
    'archive.zip.exe',
    'report.exe.pdf',
  ]) {
    assert.equal(validateUploadMetadata({
      kind: 'file',
      fileName,
      mime: 'application/octet-stream',
      size: 100,
    }), 'file_type')
  }
  assert.equal(validateUploadMetadata({
    kind: 'file',
    fileName: 'document.txt',
    mime: 'text/html',
    size: 100,
  }), 'file_type')
})

test('requires narrow media formats and enforces practical size limits', () => {
  assert.equal(validateUploadMetadata({
    kind: 'image',
    fileName: 'vector.svg',
    mime: 'image/svg+xml',
    size: 100,
  }), 'file_type')
  assert.equal(validateUploadMetadata({
    kind: 'image',
    fileName: 'cover.png',
    mime: 'image/png',
    size: 26 * 1024 * 1024,
  }), 'file_too_large')
  assert.equal(validateUploadMetadata({
    kind: 'pdf',
    fileName: 'plan.pdf',
    mime: 'application/pdf',
    size: 1024,
  }), null)
  assert.equal(validateUploadMetadata({
    kind: 'pdf',
    fileName: 'plan.exe',
    mime: 'application/pdf',
    size: 1024,
  }), 'file_type')
})

test('validates content signatures to catch MIME-spoofed uploads', () => {
  assert.equal(validateUploadSignature({
    kind: 'image',
    mime: 'image/png',
    bytes: new Uint8Array([0x4d, 0x5a, 0x00, 0x00]),
  }), 'file_type')
  assert.equal(validateUploadSignature({
    kind: 'image',
    mime: 'image/png',
    bytes: new TextEncoder().encode('<svg onload="alert(1)">'),
  }), 'file_type')
  assert.equal(validateUploadSignature({
    kind: 'pdf',
    mime: 'application/pdf',
    bytes: new TextEncoder().encode('<html>not a pdf'),
  }), 'file_type')
  assert.equal(validateUploadSignature({
    kind: 'image',
    mime: 'image/png',
    bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  }), null)
})

test('limits multipart chunk numbers and exact byte sizes', () => {
  const size = 17 * 1024 * 1024
  assert.equal(expectedUploadPartCount(size), 2)
  assert.equal(expectedUploadPartSize(size, 1), 16 * 1024 * 1024)
  assert.equal(expectedUploadPartSize(size, 2), 1024 * 1024)
  assert.equal(expectedUploadPartSize(size, 3), 0)
  assert.equal(validateUploadContentSize(size, 1, 16 * 1024 * 1024), true)
  assert.equal(validateUploadContentSize(size, 1, 1), false)
})

test('allows only expected raster images and PDFs to render inline', () => {
  assert.equal(isAllowedInlineFile('gallery', 'image/png', 'cover.png'), true)
  assert.equal(isAllowedInlineFile('gallery', 'image/png', 'cover.jpg'), false)
  assert.equal(isAllowedInlineFile('file', 'image/svg+xml', 'graphic.svg'), false)
  assert.equal(isAllowedInlineFile('file', 'text/html', 'page.html'), false)
  assert.equal(isAllowedInlineFile('chat', 'text/html', 'page.html'), false)
  assert.equal(isAllowedInlineFile('pdf', 'application/pdf', 'plan.pdf'), true)
  assert.equal(isAllowedInlineFile('file', 'application/pdf', 'plan.pdf'), true)
})
