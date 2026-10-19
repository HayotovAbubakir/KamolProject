let firebaseAuthState = null
let phoneConfirmation = null
let phoneVerifier = null
let pendingPhone = ''
let verifiedPhoneIdToken = ''

function withTimeout(promise, milliseconds, code) {
  let timeoutId
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(Object.assign(new Error(code), { code }))
    }, milliseconds)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId))
}

function firebaseErrorCode(error) {
  if (error?.code === 'auth/invalid-verification-code') return 'phone_code_invalid'
  if (error?.code === 'auth/code-expired') return 'phone_code_expired'
  if (error?.code === 'auth/operation-not-allowed') return 'phone_auth_setup_required'
  if (error?.code === 'auth/billing-not-enabled') return 'phone_auth_billing_required'
  if (error?.code === 'auth/too-many-requests' || error?.code === 'auth/quota-exceeded') {
    return 'rate_limited'
  }
  if (error?.code === 'auth/invalid-phone-number') return 'phone'
  if (
    error?.code === 'auth/app-not-authorized' ||
    error?.code === 'auth/unauthorized-domain'
  ) {
    return 'phone_auth_domain_not_authorized'
  }
  if (
    error?.code === 'auth/captcha-check-failed' ||
    error?.code === 'auth/invalid-app-credential' ||
    error?.code === 'auth/missing-app-credential' ||
    error?.code === 'auth/missing-recaptcha-token' ||
    error?.code === 'auth/invalid-recaptcha-token' ||
    error?.code === 'auth/invalid-recaptcha-action' ||
    error?.code === 'auth/argument-error'
  ) {
    return 'phone_auth_captcha_failed'
  }
  if (error?.code === 'auth/network-request-failed' || error?.code === 'auth/timeout') {
    return 'phone_auth_network_error'
  }
  if (error?.code === 'auth/invalid-api-key' || error?.code === 'auth/invalid-app-id') {
    return 'phone_auth_config_invalid'
  }
  if (error?.code === 'phone_auth_captcha_timeout') return error.code
  if (error?.code === 'phone_auth_send_timeout') return error.code
  return 'phone_auth_failed'
}

export function phoneAuthErrorMessage(code, t) {
  const keys = {
    phone_code_invalid: 'auth.errorPhoneCode',
    phone_code_expired: 'auth.errorCodeExpired',
    phone_auth_setup_required: 'auth.errorPhoneSetupRequired',
    phone_auth_billing_required: 'auth.errorPhoneBillingRequired',
    phone_auth_not_configured: 'auth.errorPhoneAuthNotConfigured',
    phone_auth_domain_not_authorized: 'auth.errorPhoneDomainNotAuthorized',
    phone_auth_captcha_failed: 'auth.errorPhoneCaptcha',
    phone_auth_network_error: 'auth.errorPhoneNetwork',
    phone_auth_config_invalid: 'auth.errorPhoneConfigInvalid',
    phone_auth_captcha_timeout: 'auth.errorPhoneCaptchaTimeout',
    phone_auth_send_timeout: 'auth.errorPhoneSendTimeout',
    phone_auth_failed: 'auth.errorPhoneAuth',
    rate_limited: 'auth.errorPhoneLimit',
  }
  const key = keys[code]
  return key ? t(key) : null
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
  const verifier = phoneVerifier
  phoneVerifier = null
  phoneConfirmation = null
  pendingPhone = ''
  verifiedPhoneIdToken = ''
  if (verifier) {
    try {
      verifier.clear()
    } catch (error) {
      console.error('[Firebase phone auth] reCAPTCHA cleanup failed', {
        code: error?.code || 'unknown',
      })
    }
  }
}

export async function sendFirebasePhoneCode(
  config,
  phone,
  containerId = 'firebase-recaptcha-container',
) {
  try {
    clearPhoneChallenge()
    const [{ RecaptchaVerifier, signInWithPhoneNumber }, auth] = await Promise.all([
      import('@firebase/auth'),
      getFirebaseAuth(config),
    ])
    const container = document.getElementById(containerId)
    if (!container) {
      throw Object.assign(new Error('Phone verification widget is not available'), {
        code: 'auth/argument-error',
      })
    }
    phoneVerifier = new RecaptchaVerifier(auth, container, { size: 'invisible' })
    await withTimeout(phoneVerifier.render(), 15000, 'phone_auth_captcha_timeout')
    phoneConfirmation = await withTimeout(
      signInWithPhoneNumber(auth, phone, phoneVerifier),
      25000,
      'phone_auth_send_timeout',
    )
    pendingPhone = phone
    return { ok: true }
  } catch (error) {
    console.error('[Firebase phone auth] Sending verification code failed', {
      code: error?.code || 'unknown',
    })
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
    console.error('[Firebase phone auth] Confirming verification code failed', {
      code: error?.code || 'unknown',
    })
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
