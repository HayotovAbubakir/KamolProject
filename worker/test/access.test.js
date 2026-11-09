import assert from 'node:assert/strict'
import test from 'node:test'
import { filterProjectFiles, isRegisteredProjectCover } from '../src/access.js'

const project = {
  id: 'project-1',
  pdfFileId: 'project-1-pdf-private',
  pdfName: 'plans.pdf',
  zipFileId: 'project-1-zip-private',
  zipName: 'plans.zip',
  cadastreFileId: 'project-1-cadastre-private',
  cadastreName: 'cadastre.dwg',
  imageFileId: 'project-1-image-private',
  imageName: 'cover.webp',
  imageMime: 'image/webp',
  gallery: [
    { id: 'public-image', showBeforePurchase: true },
    { id: 'private-image', showBeforePurchase: false },
  ],
  attachments: [
    { id: 'public-pdf', showBeforePurchase: true },
    { id: 'private-zip', showBeforePurchase: false },
  ],
}

test('hides private file identifiers and non-public files from non-purchasers', () => {
  const result = filterProjectFiles(project)

  for (const field of [
    'imageFileId',
    'pdfFileId',
    'pdfName',
    'zipFileId',
    'zipName',
    'cadastreFileId',
    'cadastreName',
    'imageName',
    'imageMime',
  ]) {
    assert.equal(Object.hasOwn(result, field), false)
  }
  assert.deepEqual(result.gallery.map((file) => file.id), ['public-image'])
  assert.deepEqual(result.attachments.map((file) => file.id), ['public-pdf'])
})

test('preserves file metadata for purchasers and owners', () => {
  assert.equal(filterProjectFiles(project, { purchased: true }), project)
  assert.equal(filterProjectFiles(project, { isOwner: true }), project)
})

test('only treats a database-registered project cover as public', async () => {
  const knownKey = 'projects/project-1/image/cover.webp'
  let queriedKey = ''
  const env = {
    DB: {
      prepare(sql) {
        assert.match(sql, /cover_image_key = \?/)
        return {
          bind(key) {
            queriedKey = key
            return { first: async () => key === knownKey ? { is_cover: 1 } : null }
          },
        }
      },
    },
  }

  assert.equal(await isRegisteredProjectCover(env, knownKey), true)
  assert.equal(queriedKey, knownKey)
  assert.equal(await isRegisteredProjectCover(env, 'projects/project-1/pdf/paid.pdf'), false)
})
