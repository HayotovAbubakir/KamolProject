const GIS_SRC = 'https://accounts.google.com/gsi/client'

let scriptPromise = null

function getClientId(override) {
  const fromOverride = String(override || '').trim()
  if (fromOverride) return fromOverride
  return (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim()
}

export function hasGoogleClientId(override) {
  return Boolean(getClientId(override))
}

function loadGisScript() {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  if (scriptPromise) return scriptPromise

  scriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SRC}"]`)
    if (existing) {
      existing.addEventListener('load', () => resolve())
      existing.addEventListener('error', () => reject(new Error('gis-load')))
      if (window.google?.accounts?.oauth2) resolve()
      return
    }

    const script = document.createElement('script')
    script.src = GIS_SRC
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('gis-load'))
    document.head.appendChild(script)
  })

  return scriptPromise
}

/**
 * Opens the real Google account chooser, then returns profile info.
 * Requires VITE_GOOGLE_CLIENT_ID in .env
 */
export async function signInWithGoogleAccount(clientIdOverride) {
  const clientId = getClientId(clientIdOverride)
  if (!clientId) {
    return { ok: false, error: 'missing_client_id' }
  }

  try {
    await loadGisScript()
  } catch {
    return { ok: false, error: 'gis_load' }
  }

  if (!window.google?.accounts?.oauth2) {
    return { ok: false, error: 'gis_load' }
  }

  return new Promise((resolve) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: 'openid email profile',
      prompt: 'select_account',
      callback: async (tokenResponse) => {
        if (tokenResponse.error) {
          resolve({
            ok: false,
            error: tokenResponse.error === 'access_denied' || tokenResponse.error === 'popup_closed_by_user'
              ? 'cancelled'
              : 'oauth',
          })
          return
        }

        try {
          const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
          })
          if (!res.ok) {
            resolve({ ok: false, error: 'profile' })
            return
          }
          const profile = await res.json()
          resolve({
            ok: true,
            accessToken: tokenResponse.access_token,
            profile: {
              id: profile.sub,
              email: profile.email,
              firstName: profile.given_name || profile.name?.split(' ')[0] || 'Google',
              lastName: profile.family_name || profile.name?.split(' ').slice(1).join(' ') || 'User',
              picture: profile.picture || '',
            },
          })
        } catch {
          resolve({ ok: false, error: 'profile' })
        }
      },
      error_callback: (err) => {
        const type = err?.type || ''
        if (type === 'popup_closed' || type === 'popup_failed_to_open') {
          resolve({ ok: false, error: 'cancelled' })
          return
        }
        resolve({ ok: false, error: 'oauth' })
      },
    })

    client.requestAccessToken({ prompt: 'select_account' })
  })
}
