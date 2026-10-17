let firebaseAuthState = null
let phoneConfirmation = null
let phoneVerifier = null
let pendingPhone = ''
let verifiedPhoneIdToken = ''

function firebaseErrorCode(error) {
  if (error?.code === 'auth/invalid-verification-code') return 'phone_code_invalid'
  if (error?.code === 'auth/code-expired') return 'phone_code_expired'
  if (error?.code === 'auth/operation-not-allowed') return 'phone_auth_setup_required'
  if (error?.code === 'auth/too-many-requests' || error?.code === 'auth/quota-exceeded') {
    return 'rate_limited'
  }
  if (error?.code === 'auth/invalid-phone-number') return 'phone'
  return 'phone_auth_failed'
}

function normalizeFirebaseError(error) {
  if (error?.code === 'phone_auth_not_configured') return error.code
  if (error?.code === 'phone_code_invalid') return error.code
  if (error?.code === 'phone_code_expired') return error.code
  return firebaseErrorCode(error)
}

async function getFirebaseAuth(config) {
  const required = ['apiKey', 'authDomain', 'projectId', 'appId']
  if (!config || required.some((key) => !String(config[key] || '').trim())) {
    throw Object.assign(new Error('Firebase phone authentication is not configured'), {
      code: 'phone_auth_not_configured',
    })
  }

  const configKey = JSON.stringify(config)
  if (firebaseAuthState?.configKey === configKey) return firebaseAuthState.auth

  const [{ initializeApp, getApps }, { getAuth, inMemoryPersistence, setPersistence }] =
    await Promise.all([import('@firebase/app'), import('@firebase/auth')])
  const appName = `phone-verification-${config.projectId}`
  const app = getApps().find((item) => item.name === appName) || initializeApp(config, appName)
  const auth = getAuth(app)
  await setPersistence(auth, inMemoryPersistence)
  firebaseAuthState = { configKey, auth }
  return auth
}

function clearPhoneChallenge() {
  if (phoneVerifier) phoneVerifier.clear()
  phoneVerifier = null
  phoneConfirmation = null
  pendingPhone = ''
  verifiedPhoneIdToken = ''
}

export async function sendFirebasePhoneCode(
  config,
  phone,
  containerId = 'firebase-recaptcha-container',
) {
  clearPhoneChallenge()
  try {
    const [{ RecaptchaVerifier, signInWithPhoneNumber }, auth] = await Promise.all([
      import('@firebase/auth'),
      getFirebaseAuth(config),
    ])
    const container = document.getElementById(containerId)
    if (!container) throw new Error('Phone verification widget is not available')
    phoneVerifier = new RecaptchaVerifier(auth, container, { size: 'invisible' })
    phoneConfirmation = await signInWithPhoneNumber(auth, phone, phoneVerifier)
    pendingPhone = phone
    return { ok: true }
  } catch (error) {
    clearPhoneChallenge()
    return { ok: false, error: normalizeFirebaseError(error) }
  }
}

export async function confirmFirebasePhoneCode(code) {
  if (verifiedPhoneIdToken) return { ok: true, phoneIdToken: verifiedPhoneIdToken }
  if (!phoneConfirmation || !pendingPhone) {
    return { ok: false, error: 'phone_code_expired' }
  }

  try {
    const { signOut } = await import('@firebase/auth')
    const result = await phoneConfirmation.confirm(code)
    if (!result.user.phoneNumber || result.user.phoneNumber !== pendingPhone) {
      return { ok: false, error: 'phone_code_invalid' }
    }
    const phoneIdToken = await result.user.getIdToken()
    await signOut(firebaseAuthState.auth)
    if (phoneVerifier) phoneVerifier.clear()
    phoneVerifier = null
    phoneConfirmation = null
    pendingPhone = ''
    verifiedPhoneIdToken = phoneIdToken
    return { ok: true, phoneIdToken }
  } catch (error) {
    return { ok: false, error: normalizeFirebaseError(error) }
  }
}

export async function resetFirebasePhoneCode() {
  const auth = firebaseAuthState?.auth
  clearPhoneChallenge()
  if (auth?.currentUser) {
    const { signOut } = await import('@firebase/auth')
    await signOut(auth)
  }
}
