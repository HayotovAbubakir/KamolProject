import assert from 'node:assert/strict'
import test from 'node:test'
import { getImageVariantWidth, getPublicImageVariant } from '../src/image-variants.js'

test('accepts only the supported responsive image widths', () => {
  assert.equal(getImageVariantWidth(new URL('https://example.test/image')), undefined)
  assert.equal(getImageVariantWidth(new URL('https://example.test/image?width=640')), 640)
  assert.equal(getImageVariantWidth(new URL('https://example.test/image?width=960')), 960)
  assert.equal(getImageVariantWidth(new URL('https://example.test/image?width=1280')), 1280)
  assert.equal(getImageVariantWidth(new URL('https://example.test/image?width=800')), null)
  assert.equal(getImageVariantWidth(new URL('https://example.test/image?width=640%2C960')), null)
})

test('transforms source images, removes the variant query, and caches the result', async () => {
  const originalFetch = globalThis.fetch
  const originalCaches = globalThis.caches
  const cacheWrites = []
  let fetchCount = 0
  let cachedResponse
  const waitUntilPromises = []

  globalThis.caches = {
    default: {
      async match() {
        return cachedResponse?.clone()
      },
      async put(_request, response) {
        cacheWrites.push(response)
        cachedResponse = response
      },
    },
  }
  globalThis.fetch = async (input, options) => {
    fetchCount += 1
    assert.equal(new URL(input).searchParams.has('width'), false)
    assert.equal(options.cf.image.width, 960)
    assert.equal(options.cf.image.format, 'webp')
    return new Response('optimized image', {
      headers: { 'content-type': 'image/webp' },
    })
  }

  try {
    const request = new Request('https://example.test/api/files/cover?key=projects%2Fcover.jpg&width=960')
    const executionContext = {
      waitUntil(promise) {
        waitUntilPromises.push(promise)
      },
    }

    const first = await getPublicImageVariant(request, 960, executionContext)
    assert.equal(first.headers.get('content-type'), 'image/webp')
    assert.equal(first.headers.get('cache-control'), 'public, max-age=31536000, immutable')
    assert.equal(await first.text(), 'optimized image')

    await Promise.all(waitUntilPromises)
    assert.equal(cacheWrites.length, 1)

    const second = await getPublicImageVariant(request, 960, executionContext)
    assert.equal(await second.text(), 'optimized image')
    assert.equal(fetchCount, 1)
  } finally {
    globalThis.fetch = originalFetch
    if (originalCaches === undefined) delete globalThis.caches
    else globalThis.caches = originalCaches
  }
})
