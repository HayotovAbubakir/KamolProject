const SUPPORTED_IMAGE_WIDTHS = new Set([640, 960, 1280])

export function getImageVariantWidth(url) {
  const value = url.searchParams.get('width')
  if (value === null) return undefined

  const width = Number(value)
  return SUPPORTED_IMAGE_WIDTHS.has(width) ? width : null
}

export async function getPublicImageVariant(request, width, executionContext) {
  const imageCache = globalThis.caches?.default
  const cacheKey = imageCache ? new Request(request.url, { method: 'GET' }) : null
  if (cacheKey) {
    try {
      const cached = await imageCache.match(cacheKey)
      if (cached) return cached
    } catch (error) {
      console.error(
        'public_image_variant_cache_read_failed',
        error instanceof Error ? error.name : 'cache_error',
      )
    }
  }

  const sourceUrl = new URL(request.url)
  sourceUrl.searchParams.delete('width')

  let transformed
  try {
    transformed = await fetch(sourceUrl, {
      cf: {
        image: {
          fit: 'scale-down',
          format: 'webp',
          quality: 82,
          width,
        },
      },
    })
  } catch (error) {
    console.error(
      'public_image_variant_transform_failed',
      error instanceof Error ? error.name : 'transform_error',
    )
    return null
  }

  if (
    !transformed.ok
    || transformed.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'image/webp'
  ) {
    console.error('public_image_variant_unavailable', {
      status: transformed.status,
      contentType: transformed.headers.get('content-type') || '',
    })
    return null
  }

  const headers = new Headers(transformed.headers)
  headers.set('cache-control', 'public, max-age=31536000, immutable')
  headers.set('x-content-type-options', 'nosniff')
  headers.delete('content-length')
  const response = new Response(transformed.body, {
    status: transformed.status,
    headers,
  })

  if (cacheKey && executionContext?.waitUntil) {
    executionContext.waitUntil(
      imageCache.put(cacheKey, response.clone()).catch((error) => {
        console.error(
          'public_image_variant_cache_write_failed',
          error instanceof Error ? error.name : 'cache_error',
        )
      }),
    )
  }

  return response
}
