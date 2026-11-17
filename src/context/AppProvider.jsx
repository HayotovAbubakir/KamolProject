import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { translate } from '../i18n/translations'
import { AppContext } from './app-context'
import { api, fileDownloadUrl, filePreviewUrl } from '../lib/api'
import {
  optimizeProjectImage,
  uploadProjectFile,
  UPLOAD_CHUNK_SIZE,
} from '../lib/upload'
import {
  listProjectUploads,
  removeProjectUpload,
  saveProjectUpload,
} from '../lib/projectUploadQueue'
import { kindFromFileName, previewType, projectAttachments } from '../lib/projectFiles'
import { normalizePhone, normalizeUzPhone } from '../lib/phone'
import {
  browserCountryHint,
  isUzbekCountry,
  requiresUzbekPhone,
} from '../lib/countries'
import { decodeReply, encodeReply } from '../lib/chatReply'
import { playNotificationSound } from '../lib/notificationSound'

const OWNER_LOGIN = 'owner'
const PROJECTS_CACHE_KEY = 'kamol-projects'

function sameChatMessages(left, right) {
  if (left === right) return true
  if (!left || left.length !== right.length) return false
  return left.every((message, index) => {
    const next = right[index]
    if (
      message.id !== next.id
      || message.createdAt !== next.createdAt
      || message.editedAt !== next.editedAt
      || message.deletedAt !== next.deletedAt
      || message.deleted !== next.deleted
      || message.fromId !== next.fromId
      || message.fromRole !== next.fromRole
      || message.fromName !== next.fromName
      || message.text !== next.text
      || message.read !== next.read
      || message.reply?.fromName !== next.reply?.fromName
      || message.reply?.text !== next.reply?.text
    ) return false

    const attachment = message.attachment
    const nextAttachment = next.attachment
    if (
      Boolean(attachment) !== Boolean(nextAttachment)
      || attachment?.key !== nextAttachment?.key
      || attachment?.name !== nextAttachment?.name
      || attachment?.mime !== nextAttachment?.mime
      || attachment?.size !== nextAttachment?.size
      || attachment?.url !== nextAttachment?.url
    ) return false

    const reactions = message.reactions || []
    const nextReactions = next.reactions || []
    return reactions.length === nextReactions.length
      && reactions.every((reaction, reactionIndex) => {
        const nextReaction = nextReactions[reactionIndex]
        return reaction.emoji === nextReaction.emoji
          && reaction.count === nextReaction.count
          && reaction.mine === nextReaction.mine
      })
  })
}

function readCachedProjects() {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(PROJECTS_CACHE_KEY) || '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeCachedProjects(list) {
  try {
    sessionStorage.setItem(PROJECTS_CACHE_KEY, JSON.stringify(list || []))
  } catch {
    /* ignore */
  }
}

function mergeDevelopmentCatalog(localProjects, remoteProjects) {
  const localById = new Map(localProjects.map((project) => [project.id, project]))
  const remoteIds = new Set(remoteProjects.map((project) => project.id))
  const developmentAssetUrl = (url) => {
    if (typeof url !== 'string') return url
    const trimmed = url.trim()
    if (!trimmed) return url
    if (/^https?:\/\//i.test(trimmed)) {
      try {
        const parsed = new URL(trimmed)
        if (parsed.origin === 'https://kamolproject.com' || parsed.origin === 'http://kamolproject.com') {
          return parsed.pathname.replace(/^\/api\/files\//, '/__dev/assets/') + parsed.search
        }
      } catch {
        // fall through to the relative path check below
      }
    }
    if (trimmed.startsWith('/api/files/')) {
      return trimmed.replace('/api/files/', '/__dev/assets/')
    }
    return url
  }
  const withDevelopmentAssets = (project) => {
    if (!project) return project
    return {
      ...project,
      coverImage: developmentAssetUrl(project.coverImage),
      gallery: (project.gallery || []).map((image) => {
        if (typeof image === 'string') return developmentAssetUrl(image)
        if (!image || typeof image !== 'object') return image
        return {
          ...image,
          url: developmentAssetUrl(image.url),
        }
      }),
    }
  }

  return [
    ...remoteProjects.map((project) => {
      if (localById.has(project.id)) return localById.get(project.id)
      return withDevelopmentAssets(project)
    }),
    ...localProjects.filter((project) => !remoteIds.has(project.id)),
  ]
}

function initialsFrom(user) {
  if (!user) return 'KP'
  const a = (user.firstName || '').trim()
  const b = (user.lastName || '').trim()
  if (a || b) return `${a[0] || ''}${b[0] || ''}`.toUpperCase() || 'KP'
  return (user.login || 'KP').slice(0, 2).toUpperCase()
}

function buildUploadJobs(payload) {
  const jobs = []
  if (payload.imageFile) jobs.push({ kind: 'image', file: payload.imageFile })
  for (const [index, file] of (payload.galleryFiles || []).entries()) {
    jobs.push({
      kind: 'gallery',
      file,
      showBeforePurchase: payload.galleryVisibility?.[index] ?? true,
    })
  }
  for (const file of payload.pdfFiles || []) jobs.push({ kind: 'file', file })
  if (payload.pdfFile) jobs.push({ kind: 'pdf', file: payload.pdfFile })
  for (const file of payload.zipFiles || []) jobs.push({ kind: 'file', file })
  if (payload.zipFile) jobs.push({ kind: 'zip', file: payload.zipFile })
  for (const entry of payload.attachmentFiles || []) {
    jobs.push({
      kind: 'file',
      file: entry.file,
      showBeforePurchase: Boolean(entry.showBeforePurchase),
    })
  }
  for (const file of payload.extraFiles || []) jobs.push({ kind: 'file', file })
  return jobs
}

function withRole(user) {
  if (!user) return null
  return {
    ...user,
    role: user.login === OWNER_LOGIN && user.role === 'owner' ? 'owner' : 'user',
  }
}

function userNeedsEmailCode(user) {
  if (!user || user.role === 'owner') return false
  return user.provider === 'google' && !user.hasPassword
}

export function AppProvider({ children }) {
  const cachedProjects = readCachedProjects()
  const [ready, setReady] = useState(false)
  const [pending, setPending] = useState(0)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState('login')
  const [user, setUser] = useState(null)
  const [projects, setProjects] = useState(cachedProjects)
  const [projectUploadProgress, setProjectUploadProgress] = useState(null)
  const activeProjectUploadsRef = useRef(new Set())
  const projectsRef = useRef(cachedProjects)
  const [socialContent, setSocialContent] = useState({
    brand: { stories: [], highlights: [] },
    projects: {},
  })
  const [chatThreads, setChatThreads] = useState({})
  const [unreadChatCount, setUnreadChatCount] = useState(0)
  const [adminUsers, setAdminUsers] = useState([])
  const [filePreview, setFilePreview] = useState(null)
  const [ownerStats, setOwnerStats] = useState(null)
  const [cartItems, setCartItems] = useState([])
  const [savedIds, setSavedIds] = useState([])
  const [purchases, setPurchases] = useState([])
  const [purchasedIds, setPurchasedIds] = useState([])
  const [notifications, setNotifications] = useState([])
  const notificationsRef = useRef([])
  const notificationsInitializedRef = useRef(false)
  const [toast, setToast] = useState(null)
  const [weakPassword, setWeakPassword] = useState(false)
  const [googleClientId, setGoogleClientId] = useState(() =>
    String(import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim(),
  )
  const [detectedCountry, setDetectedCountry] = useState('')
  const [locale, setLocale] = useState(() => {
    try {
      return localStorage.getItem('kamol-locale') || 'uz'
    } catch {
      return 'uz'
    }
  })
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('kamol-theme') === 'dark' ? 'dark' : 'light'
    } catch {
      return 'light'
    }
  })
  const emailPromptOpen = Boolean(ready && userNeedsEmailCode(user))
  const phonePromptOpen = Boolean(
    ready
    && !emailPromptOpen
    && user
    && user.role !== 'owner'
    && requiresUzbekPhone(user.country, user.phone)
    && !user.phoneVerified,
  )

  useEffect(() => {
    projectsRef.current = projects
  }, [projects])

  const showToast = useCallback((message, type = 'success', options = {}) => {
    setToast({
      message,
      type,
      id: Date.now(),
      href: options.href || '',
      actionLabel: options.actionLabel || '',
    })
  }, [])

  const loadProjectsForEnvironment = useCallback(async (localProjects) => {
    if (!import.meta.env.DEV) return localProjects
    try {
      const catalog = await api.devCatalogProjects()
      return mergeDevelopmentCatalog(localProjects, catalog.projects || [])
    } catch (error) {
      console.error('Failed to load the read-only production project catalog', error)
      showToast('Production loyihalari localhostga yuklanmadi.', 'error')
      return localProjects
    }
  }, [showToast])

  const runBusy = useCallback(async (task) => {
    setPending((count) => count + 1)
    try {
      return await task()
    } finally {
      setPending((count) => Math.max(0, count - 1))
    }
  }, [])

  const refreshNotifications = useCallback(async ({ playSound = false } = {}) => {
    if (!user?.id || (requiresUzbekPhone(user.country, user.phone) && !user.phoneVerified && user.role !== 'owner')) return
    try {
      const data = await api.getNotifications()
      const nextNotifications = data.notifications || []
      const previousIds = new Set(notificationsRef.current.map((item) => item.id))
      if (
        playSound &&
        notificationsInitializedRef.current &&
        nextNotifications.some((item) => !previousIds.has(item.id))
      ) {
        playNotificationSound()
      }
      notificationsRef.current = nextNotifications
      notificationsInitializedRef.current = true
      setNotifications(nextNotifications)
    } catch {
      notificationsRef.current = []
      notificationsInitializedRef.current = false
      setNotifications([])
    }
  }, [user])

  const refreshChatUnread = useCallback(async () => {
    if (!user?.id || (requiresUzbekPhone(user.country, user.phone) && !user.phoneVerified)) {
      setUnreadChatCount(0)
      return
    }
    try {
      const data = await api.chatUnread()
      const count = Number(data.count || 0)
      setUnreadChatCount((current) => current === count ? current : count)
    } catch {
      setUnreadChatCount((current) => current === 0 ? current : 0)
    }
  }, [user])

  const refreshOwnerData = useCallback(async () => {
    try {
      const [usersRes, statsRes] = await Promise.all([api.adminUsers(), api.adminStats()])
      setAdminUsers(usersRes.users || [])
      setOwnerStats(statsRes.stats || null)
    } catch {
      setAdminUsers([])
      setOwnerStats(null)
    }
  }, [])

  const upsertProject = useCallback((nextProject) => {
    if (!nextProject?.id) return
    setProjects((list) => {
      const exists = list.some((item) => item.id === nextProject.id)
      const merged = exists
        ? list.map((item) => (item.id === nextProject.id ? nextProject : item))
        : [nextProject, ...list]
      writeCachedProjects(merged)
      return merged
    })
  }, [])

  const refreshPurchasedProjects = useCallback(async (ids) => {
    const projectIds = [...new Set((ids || []).filter(Boolean))]
    if (!projectIds.length) return
    const results = await Promise.all(
      projectIds.map((projectId) => api.project(projectId).catch(() => null)),
    )
    results.forEach((data) => {
      if (data?.project) upsertProject(data.project)
    })
  }, [upsertProject])

  const refreshPurchases = useCallback(async () => {
    try {
      const data = await api.getPurchases()
      const ids = data.ids || []
      setPurchases(data.purchases || [])
      setPurchasedIds(ids)
      await refreshPurchasedProjects(ids)
      return data
    } catch {
      setPurchases([])
      setPurchasedIds([])
      return { purchases: [], ids: [] }
    }
  }, [refreshPurchasedProjects])

  const handoverSeenRef = useRef('')
  useEffect(() => {
    const latest = notifications.find((item) => String(item.link || '').includes('handover=1'))
    if (!latest || latest.id === handoverSeenRef.current) return
    handoverSeenRef.current = latest.id
    void refreshPurchases()
  }, [notifications, refreshPurchases])

  const applyWorkspace = useCallback((data, workspaceUser = data.user) => {
    setSavedIds(data.savedIds || [])
    setCartItems(workspaceUser?.role === 'owner' ? [] : data.cartItems || [])
    notificationsRef.current = data.notifications || []
    notificationsInitializedRef.current = true
    setNotifications(data.notifications || [])
    setPurchases(data.purchases || [])
    setPurchasedIds(data.purchaseIds || data.ids || [])
    setUnreadChatCount(Number(data.unreadChatCount || 0))
    setAdminUsers(data.adminUsers || [])
    setOwnerStats(data.ownerStats || null)
    if (data.social) setSocialContent(data.social)
  }, [])

  const hydrateUserData = useCallback(
    async (nextUser) => {
      const safe = withRole(nextUser)
      setUser(safe)
      if (!safe) {
        setSavedIds([])
        notificationsRef.current = []
        notificationsInitializedRef.current = false
        setNotifications([])
        setCartItems([])
        setPurchases([])
        setPurchasedIds([])
        setAdminUsers([])
        setOwnerStats(null)
        setUnreadChatCount(0)
        setChatThreads({})
        return
      }
      try {
        const data = await api.boot()
        if (Array.isArray(data.projects)) {
          const projectList = await loadProjectsForEnvironment(data.projects)
          setProjects(projectList)
          writeCachedProjects(projectList)
        }
        if (data.social) setSocialContent(data.social)
        setUser(withRole(data.user || safe))
        applyWorkspace(data, safe)
      } catch {
        try {
          const [saved, cart, notes, bought, unread] = await Promise.all([
            api.getSaved(),
            api.getCart(),
            api.getNotifications(),
            api.getPurchases(),
            api.chatUnread(),
          ])
          applyWorkspace({
            savedIds: saved.ids,
            cartItems: safe.role === 'owner' ? [] : cart.items,
            notifications: notes.notifications,
            purchases: bought.purchases,
            purchaseIds: bought.ids,
            unreadChatCount: unread.count,
          }, safe)
          if (safe.role === 'owner') await refreshOwnerData()
        } catch {
          /* keep empty local state */
        }
      }
    },
    [applyWorkspace, loadProjectsForEnvironment, refreshOwnerData],
  )

  useEffect(() => {
    let alive = true
    ;(async () => {
      let data = null
      try {
        try {
          data = await api.boot()
        } catch (err) {
          if (err.status !== 404 && err.status !== 405) throw err
          const [me, projectList] = await Promise.all([api.me(), api.projects()])
          data = { user: me.user, projects: projectList.projects || [] }
        }
        if (!alive) return
        const list = await loadProjectsForEnvironment(data.projects || [])
        setProjects(list)
        if (data.social) setSocialContent(data.social)
        writeCachedProjects(list)
        if (data.publicConfig?.googleClientId) {
          setGoogleClientId(String(data.publicConfig.googleClientId).trim())
        }
        const country = String(data.publicConfig?.country || '').trim().toUpperCase()
        if (/^[A-Z]{2}$/.test(country) && country !== 'XX') setDetectedCountry(country)
        if (Array.isArray(data.savedIds) || data.cartItems) {
          setUser(withRole(data.user))
          applyWorkspace(data)
        } else if (data.user) {
          await hydrateUserData(data.user)
        } else {
          setUser(null)
          applyWorkspace({})
        }
      } catch {
        if (alive) {
          if (import.meta.env.DEV) {
            const localProjects = await loadProjectsForEnvironment([])
            if (!alive) return
            setProjects(localProjects)
            writeCachedProjects(localProjects)
          } else {
            showToast('Cloud API ulanmadi. Wrangler/deploy tekshiring.', 'error')
          }
        }
      }
      if (alive) {
        const knownClientId =
          String(import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim() ||
          String(data?.publicConfig?.googleClientId || '').trim()
        if (!knownClientId || !data?.publicConfig?.country) {
          try {
            const cfg = await api.config()
            if (alive && cfg?.googleClientId) {
              setGoogleClientId(String(cfg.googleClientId).trim())
            }
            const country = String(cfg?.country || '').trim().toUpperCase()
            if (alive && /^[A-Z]{2}$/.test(country) && country !== 'XX') {
              setDetectedCountry(country)
            }
          } catch {
            /* The boot response remains the location source when config is unavailable. */
          }
        }
        if (alive) setReady(true)
      }
    })()
    return () => {
      alive = false
    }
  }, [applyWorkspace, hydrateUserData, loadProjectsForEnvironment, showToast])

  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
    try {
      localStorage.setItem('kamol-theme', theme)
    } catch {
      /* ignore */
    }
  }, [theme])

  useEffect(() => {
    document.documentElement.lang = locale
    try {
      localStorage.setItem('kamol-locale', locale)
    } catch {
      /* ignore */
    }
  }, [locale])

  const syncCart = useCallback(async (items) => {
    if (!user) {
      setCartItems(items)
      return
    }
    try {
      const data = await api.putCart(items)
      const fromServer = data.items || []
      setCartItems(
        fromServer.map((item) => ({
          ...item,
          coverImage: items.find((entry) => entry.id === item.id)?.coverImage || item.coverImage || '',
        })),
      )
    } catch {
      /* keep current cart */
    }
  }, [user])

  const openAuth = useCallback((mode = 'login') => {
    setAuthMode(mode)
    setAuthOpen(true)
  }, [])

  const closeAuth = useCallback(() => {
    setAuthOpen(false)
    try {
      sessionStorage.setItem('kamol-auth-seen', '1')
    } catch {
      /* ignore */
    }
  }, [])

  const startRegister = useCallback(async ({
    firstName,
    lastName,
    phone,
    country,
    email,
    login,
    password,
  }) => {
    const selectedCountry = String(country || '').trim().toUpperCase()
    if (!/^[A-Z]{2}$/.test(selectedCountry)) return { ok: false, error: 'country_required' }
    const requiresPhone = isUzbekCountry(selectedCountry)
    if (phone && !requiresPhone) return { ok: false, error: 'phone_country_not_supported' }
    const cleanPhone = phone ? normalizeUzPhone(phone) : null
    if (requiresPhone && !normalizeUzPhone(phone)) return { ok: false, error: 'phone' }
    if (phone && !cleanPhone) return { ok: false, error: 'phone' }
    const cleanEmail = String(email || '').trim().toLowerCase()
    if (!requiresPhone && !cleanEmail) return { ok: false, error: 'invalid_email' }
    return runBusy(async () => {
      try {
        const data = await api.registerStart({
          firstName,
          lastName,
          phone: cleanPhone || '',
          country: selectedCountry,
          email: requiresPhone ? '' : cleanEmail,
          login,
          password,
          locale,
        })
        return {
          ok: true,
          email: String(data?.email || cleanEmail || '').trim().toLowerCase(),
          verifyPhone: Boolean(data?.verifyPhone),
        }
      } catch (err) {
        return { ok: false, error: err.code || 'validation' }
      }
    })
  }, [locale, runBusy])

  const completeRegister = useCallback(async ({ email, code, phoneCode }) => {
    return runBusy(async () => {
      try {
        const data = await api.registerComplete({
          email,
          code,
          phoneCode: phoneCode || '',
        })
        await hydrateUserData(data.user)
        closeAuth()
        showToast(translate(locale, 'toast.registered'))
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err.code || 'validation' }
      }
    })
  }, [closeAuth, hydrateUserData, locale, runBusy, showToast])

  const startPasswordReset = useCallback(async (phone) => {
    try {
      await api.startPasswordReset({ phone, locale })
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err.code || 'validation' }
    }
  }, [locale])

  const completePasswordReset = useCallback(async ({ phone, code, newPassword }) => {
    try {
      await api.completePasswordReset({ phone, code, newPassword })
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err.code || 'validation' }
    }
  }, [])

  const startPhoneLogin = useCallback(async (phone) => {
    try {
      await api.startPhoneLogin({ phone, locale })
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err.code || 'validation' }
    }
  }, [locale])

  const loginWithPhone = useCallback(async ({ phone, code }) => {
    return runBusy(async () => {
      try {
        const data = await api.loginPhone({ phone, code })
        await hydrateUserData(data.user)
        closeAuth()
        showToast(translate(locale, 'toast.loggedIn'))
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err.code || 'invalid_phone_account' }
      }
    })
  }, [closeAuth, hydrateUserData, locale, runBusy, showToast])

  const login = useCallback(async ({ login: loginValue, password }) => {
    return runBusy(async () => {
      try {
        const data = await api.login({ login: loginValue, password })
        await hydrateUserData(data.user)
        closeAuth()
        setWeakPassword(Boolean(data.weakPassword))
        if (data.weakPassword) {
          showToast(translate(locale, 'settings.weakPasswordWarning'), 'error', {
            href: '/settings',
            actionLabel: translate(locale, 'settings.changePassword'),
          })
        } else {
          showToast(translate(locale, 'toast.loggedIn'))
        }
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err.code || 'invalid' }
      }
    })
  }, [closeAuth, hydrateUserData, locale, runBusy, showToast])

  const startPhoneVerification = useCallback(async (phone) => {
    const normalizedPhone = normalizeUzPhone(phone)
    if (!normalizedPhone) return { ok: false, error: 'phone' }
    return runBusy(async () => {
      try {
        await api.sendSmsCode({ phone: normalizedPhone, purpose: 'profile', locale })
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err.code || 'sms_send_failed' }
      }
    })
  }, [locale, runBusy])

  const confirmPhoneVerification = useCallback(async (phone, code) => {
    const normalizedPhone = normalizePhone(phone)
    if (!normalizedPhone || !/^\d{6}$/.test(String(code || ''))) {
      return { ok: false, error: 'phone_code_invalid' }
    }
    return { ok: true, phoneCode: String(code) }
  }, [])

  const loginWithGoogle = useCallback(async () => {
    return runBusy(async () => {
      try {
        const { signInWithGoogleAccount } = await import('../lib/googleAuth')
        const result = await signInWithGoogleAccount(googleClientId)
        if (!result.ok) return result
        if (!result.accessToken) return { ok: false, error: 'google' }
        const data = await api.loginGoogle(
          result.accessToken,
          locale,
          detectedCountry || browserCountryHint(),
        )
        await hydrateUserData(data.user)
        closeAuth()
        if (data.needsPassword) {
          /* parol oynasi o‘zi ochiladi */
        } else if (data.needsEmailCode && data.emailSent === false) {
          const key =
            data.emailError === 'email_not_configured'
              ? 'auth.errorEmailNotConfigured'
              : 'auth.errorEmailSend'
          showToast(translate(locale, key), 'error')
        } else {
          showToast(translate(locale, data.needsEmailCode ? 'auth.codeSent' : 'toast.googleIn'))
        }
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err.code || 'google' }
      }
    })
  }, [closeAuth, detectedCountry, googleClientId, hydrateUserData, locale, runBusy, showToast])

  const logout = useCallback(async () => {
    try {
      await api.logout()
    } catch {
      /* ignore */
    }
    await hydrateUserData(null)
    setWeakPassword(false)
    showToast(translate(locale, 'toast.loggedOut'))
  }, [hydrateUserData, locale, showToast])

  const changePassword = useCallback(async ({ currentPassword, newPassword }) => {
    if (!user) return { ok: false }
    return runBusy(async () => {
      try {
        await api.changePassword({ currentPassword, newPassword })
        setWeakPassword(false)
        showToast(translate(locale, 'settings.passwordChanged'))
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err.code || 'validation' }
      }
    })
  }, [locale, runBusy, showToast, user])

  const updateProfile = useCallback(async (patch) => {
    if (!user) return { ok: false }
    const next = { ...patch }
    const nextCountry = patch.country != null ? String(patch.country).trim().toUpperCase() : user.country
    const requiresPhone = requiresUzbekPhone(nextCountry, patch.phone ?? user.phone)
    if (patch.country != null && !/^[A-Z]{2}$/.test(nextCountry)) {
      return { ok: false, error: 'country_required' }
    }
    if (requiresUzbekPhone(user.country, user.phone) && !isUzbekCountry(nextCountry)) {
      return { ok: false, error: 'country_locked' }
    }
    if (patch.country != null) next.country = nextCountry
    let phoneChanged = false
    if (patch.phone != null) {
      if (patch.phone && !isUzbekCountry(nextCountry)) {
        return { ok: false, error: 'phone_country_not_supported' }
      }
      const cleanPhone = patch.phone ? normalizeUzPhone(patch.phone) : null
      if (patch.phone && !cleanPhone) return { ok: false, error: 'phone' }
      if (requiresPhone && !normalizeUzPhone(patch.phone)) {
        return { ok: false, error: 'phone' }
      }
      next.phone = cleanPhone || ''
      phoneChanged = (cleanPhone || '') !== (normalizePhone(user.phone || '') || '')
    }
    if (
      phoneChanged
      && Boolean(next.phone)
      && !patch.phoneCode
    ) {
      return { ok: false, error: 'phone_verification_required' }
    }
    if (requiresPhone && !next.phone) return { ok: false, error: 'phone' }
    if (Boolean(next.phone) && !user.phoneVerified && !patch.phoneCode) {
      return { ok: false, error: 'phone_verification_required' }
    }
    return runBusy(async () => {
      try {
        const data = await api.updateProfile(next)
        await hydrateUserData(data.user)
        showToast(translate(locale, 'toast.profileSaved'))
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err.code || 'validation' }
      }
    })
  }, [hydrateUserData, locale, runBusy, showToast, user])

  const addToCart = useCallback(async (item) => {
    if (!user) {
      openAuth('login')
      showToast(translate(locale, 'toast.needAuth'), 'error')
      return false
    }
    const existing = cartItems.find((entry) => entry.id === item.id)
    if (existing) {
      showToast(translate(locale, 'toast.alreadyInCart'), 'info', {
        href: '/cart',
        actionLabel: translate(locale, 'toast.viewCart'),
      })
      return true
    }
    const next = [
      ...cartItems,
      {
        id: item.id,
        name: item.name,
        price: item.price,
        quantity: 1,
        tone: item.tone || 'teal',
        meta: item.meta || '',
        coverImage: item.coverImage || '',
      },
    ]
    await syncCart(next)
    showToast(translate(locale, 'toast.addedToCart'), 'success', {
      href: '/cart',
      actionLabel: translate(locale, 'toast.viewCart'),
    })
    return true
  }, [cartItems, locale, openAuth, showToast, syncCart, user])

  const updateQuantity = useCallback(async (id, nextQty) => {
    const next = cartItems
      .map((item) =>
        item.id === id ? { ...item, quantity: Math.max(1, Math.min(99, nextQty)) } : item,
      )
      .filter((item) => item.quantity > 0)
    await syncCart(next)
  }, [cartItems, syncCart])

  const removeItem = useCallback(async (id) => {
    await syncCart(cartItems.filter((item) => item.id !== id))
  }, [cartItems, syncCart])

  const clearCart = useCallback(async () => {
    await syncCart([])
  }, [syncCart])

  const checkout = useCallback(async (provider = 'lemonsqueezy') => {
    if (!cartItems.length) {
      showToast(translate(locale, 'toast.cartEmpty'), 'error')
      return { ok: false, error: 'empty' }
    }
    if (!user) {
      openAuth('login')
      return { ok: false, error: 'auth' }
    }
    try {
      return await runBusy(async () => {
        const data =
          provider === 'telegram'
            ? await api.checkoutTelegram()
            : provider === 'click'
              ? await api.checkoutClick()
              : provider === 'paynet'
                ? await api.checkoutPaynet()
                : await api.checkoutLemon()
        if (provider === 'telegram' && data.ok && !data.url) {
          if (Array.isArray(data.cartItems)) setCartItems(data.cartItems)
          refreshNotifications()
          return { ok: true, requested: true, orderId: data.orderId, provider }
        }
        if (data.url) {
          window.location.assign(data.url)
          return { ok: true, redirect: true, provider }
        }
        return { ok: false, error: 'checkout_error' }
      })
    } catch (err) {
      const code = err.code || 'checkout_error'
      if (Array.isArray(err.data?.cartItems)) setCartItems(err.data.cartItems)
      if (code === 'already_requested' || code === 'already_purchased') {
        showToast(translate(locale, code === 'already_requested' ? 'tgreq.alreadyRequested' : 'tgreq.alreadyPurchased'))
      } else if (code === 'telegram_payment_not_configured') {
        showToast(translate(locale, 'cart.telegramNotConfigured'), 'error')
      } else if (
        code === 'lemonsqueezy_not_configured' ||
        code === 'paynet_not_configured' ||
        code === 'click_not_configured'
      ) {
        showToast(translate(locale, 'toast.paymentMissing'), 'error')
      } else if (code === 'telegram_unavailable') {
        showToast(translate(locale, 'cart.telegramUnavailable'), 'error')
      } else {
        showToast(translate(locale, 'toast.checkoutFailed'), 'error')
      }
      return { ok: false, error: code }
    }
  }, [cartItems.length, locale, openAuth, refreshNotifications, runBusy, showToast, user])

  const hasPurchased = useCallback(
    (projectId) => {
      if (!projectId) return false
      return purchasedIds.includes(projectId)
    },
    [purchasedIds],
  )

  const isOwner = user?.login === OWNER_LOGIN && user.role === 'owner'

  const toggleSaved = useCallback(async (projectId) => {
    if (!user) {
      openAuth('login')
      return false
    }
    try {
      if (savedIds.includes(projectId)) {
        await api.unsaveProject(projectId)
        setSavedIds((ids) => ids.filter((id) => id !== projectId))
        showToast(translate(locale, 'toast.unsaved'))
      } else {
        await api.saveProject(projectId)
        setSavedIds((ids) => [projectId, ...ids])
        showToast(translate(locale, 'toast.saved'))
      }
      return true
    } catch {
      return false
    }
  }, [locale, openAuth, savedIds, showToast, user])

  const toggleProjectLike = useCallback(async (projectId) => {
    if (!user) {
      openAuth('login')
      return { ok: false, error: 'auth' }
    }
    try {
      const data = await api.likeProject(projectId)
      setProjects((items) => items.map((project) =>
        project.id === projectId
          ? { ...project, likedByUser: Boolean(data.liked), likesCount: Number(data.likesCount) }
          : project,
      ))
      return { ok: true, liked: Boolean(data.liked), likesCount: Number(data.likesCount) }
    } catch (err) {
      showToast(translate(locale, 'social.likeFailed'), 'error')
      return { ok: false, error: err.code || 'request_failed' }
    }
  }, [locale, openAuth, showToast, user])

  const refreshSocialContent = useCallback(async () => {
    try {
      const data = await api.social()
      if (data.social) setSocialContent(data.social)
      return data.social || null
    } catch {
      showToast(translate(locale, 'social.loadFailed'), 'error')
      return null
    }
  }, [locale, showToast])

  const getSocialInteractions = useCallback(async (mediaId) => {
    try {
      const data = await api.socialInteractions(mediaId)
      return data.interactions || null
    } catch {
      showToast(translate(locale, 'social.interactionsLoadFailed'), 'error')
      return null
    }
  }, [locale, showToast])

  const toggleSocialLike = useCallback(async (mediaId) => {
    if (!user) {
      openAuth('login')
      return { ok: false, error: 'auth' }
    }
    try {
      const data = await api.likeSocialMedia(mediaId)
      await refreshSocialContent()
      return { ok: true, liked: Boolean(data.liked), interactions: data.interactions }
    } catch (err) {
      showToast(translate(locale, 'social.likeFailed'), 'error')
      return { ok: false, error: err.code || 'request_failed' }
    }
  }, [locale, openAuth, refreshSocialContent, showToast, user])

  const commentSocialMedia = useCallback(async (mediaId, text) => {
    if (!user) {
      openAuth('login')
      return { ok: false, error: 'auth' }
    }
    try {
      const data = await api.commentSocialMedia(mediaId, text)
      await refreshSocialContent()
      return { ok: true, interactions: data.interactions }
    } catch (err) {
      showToast(translate(locale, 'social.commentFailed'), 'error')
      return { ok: false, error: err.code || 'request_failed' }
    }
  }, [locale, openAuth, refreshSocialContent, showToast, user])

  const deleteSocialMedia = useCallback(async (mediaId) => {
    if (!isOwner) return { ok: false, error: 'forbidden' }
    try {
      const data = await api.deleteSocialMedia(mediaId)
      if (data.social) setSocialContent(data.social)
      return { ok: true }
    } catch (err) {
      showToast(translate(locale, 'social.deleteFailed'), 'error')
      return { ok: false, error: err.code || 'request_failed' }
    }
  }, [isOwner, locale, showToast])

  const markNotificationsRead = useCallback(async () => {
    try {
      await api.readNotifications()
    } catch {
      showToast(translate(locale, 'notif.readError'), 'error')
      return
    }
    notificationsRef.current = notificationsRef.current.map((item) => ({ ...item, read: true }))
    setNotifications(notificationsRef.current)
  }, [locale, showToast])

  const submitContact = useCallback(async (payload) => {
    const rawPhone = String(payload.phone || '').trim()
    const phone = rawPhone ? normalizePhone(rawPhone) : ''
    if (rawPhone && !phone) return { ok: false, error: 'phone' }
    try {
      await api.contact({ ...payload, phone: phone || '' })
      if (user) await refreshNotifications()
      showToast(translate(locale, 'toast.messageSent'))
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err.code || 'validation' }
    }
  }, [locale, refreshNotifications, showToast, user])

  const submitOrder = useCallback(async (payload) => {
    const area = Number(payload.area)
    const rawPhone = String(payload.phone || '').trim()
    const phone = rawPhone ? normalizePhone(rawPhone) : null
    const phoneRequired = requiresUzbekPhone(user?.country, user?.phone)
    if (
      !payload.name?.trim()
      || (phoneRequired && !normalizeUzPhone(rawPhone))
      || (rawPhone && !phone)
      || !area
      || area < 1
    ) {
      return { ok: false, error: phoneRequired && !phone ? 'phone' : 'validation' }
    }
    if (!user) {
      openAuth('login')
      return { ok: false, error: 'auth' }
    }
    try {
      await api.submitServiceOrder({ ...payload, phone: phone || '' })
      await refreshNotifications()
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err.code || 'validation' }
    }
  }, [openAuth, refreshNotifications, user])

  useEffect(() => {
    if (
      !user?.id
      || (requiresUzbekPhone(user.country, user.phone) && !user.phoneVerified && user.role !== 'owner')
    ) return undefined
    const initialRefresh = window.setTimeout(refreshChatUnread, 0)
    const timer = window.setInterval(refreshChatUnread, 8000)
    return () => {
      window.clearTimeout(initialRefresh)
      window.clearInterval(timer)
    }
  }, [refreshChatUnread, user?.country, user?.id, user?.phone, user?.phoneVerified, user?.role])

  useEffect(() => {
    if (
      !ready
      || !user?.id
      || (requiresUzbekPhone(user.country, user.phone) && !user.phoneVerified && user.role !== 'owner')
    ) return undefined
    const initialRefresh = window.setTimeout(() => refreshNotifications(), 0)
    const timer = window.setInterval(() => refreshNotifications({ playSound: true }), 8000)
    return () => {
      window.clearTimeout(initialRefresh)
      window.clearInterval(timer)
    }
  }, [
    ready,
    refreshNotifications,
    user?.country,
    user?.id,
    user?.phone,
    user?.phoneVerified,
    user?.role,
  ])

  const runProjectUploadTask = useCallback(async (task, onProgress) => {
    if (activeProjectUploadsRef.current.has(task.requestId)) return { ok: false, error: 'in_progress' }
    activeProjectUploadsRef.current.add(task.requestId)
    const publishProgress = (update) => {
      setProjectUploadProgress({ requestId: task.requestId, ...update })
      onProgress?.(update)
    }
    try {
      return await runBusy(async () => {
        try {
          task.status = 'uploading'
          await saveProjectUpload(task)
          publishProgress({
            status: 'uploading',
            percent: Number(task.percent || 0),
            current: Math.min(task.nextJob + 1, task.jobs.length),
            total: task.jobs.length,
            name: task.jobs[task.nextJob]?.file.name || task.fields.name,
            filePercent: Number(task.filePercent || 0),
          })

          if (!task.projectId) {
            const created = await api.createProject(task.fields, task.requestId)
            task.projectId = created.project.id
            task.project = created.project
            await saveProjectUpload(task)
            setProjects((list) => [
              created.project,
              ...list.filter((item) => item.id !== created.project.id),
            ])
          }

          let project = task.project
            || projectsRef.current.find((item) => item.id === task.projectId)
            || null
          const totalBytes = task.jobs.reduce((sum, job) => sum + Math.max(1, job.file.size), 0)
          let completedBytes = task.jobs
            .slice(0, task.nextJob)
            .reduce((sum, job) => sum + Math.max(1, job.file.size), 0)
          for (let index = task.nextJob; index < task.jobs.length; index += 1) {
            const job = task.jobs[index]
            const savedPartBytes = (job.completedParts || []).reduce((sum, part) => {
              const start = (Number(part.partNumber) - 1) * UPLOAD_CHUNK_SIZE
              return sum + Math.min(UPLOAD_CHUNK_SIZE, Math.max(0, job.file.size - start))
            }, 0)
            publishProgress({
              status: 'uploading',
              percent: Math.min(
                99,
                Math.round(((completedBytes + savedPartBytes) / totalBytes) * 1000) / 10,
              ),
              filePercent: Math.round(
                (savedPartBytes / Math.max(1, job.file.size)) * 1000,
              ) / 10,
              current: index + 1,
              total: task.jobs.length,
              name: job.file.name,
            })
            const uploaded = await uploadProjectFile({
              projectId: task.projectId,
              kind: job.kind,
              file: job.file,
              showBeforePurchase: job.showBeforePurchase,
              uploadId: job.uploadId,
              completedParts: job.completedParts,
              onState: async ({ uploadId, completedParts }) => {
                job.uploadId = uploadId
                job.completedParts = completedParts
                await saveProjectUpload(task)
              },
              onProgress: (fileProgress) => {
                const fileBytes = Math.max(1, job.file.size) * fileProgress
                const percent = Math.min(
                  99,
                  Math.round(((completedBytes + fileBytes) / totalBytes) * 1000) / 10,
                )
                task.percent = percent
                task.filePercent = Math.round(fileProgress * 1000) / 10
                publishProgress({
                  status: 'uploading',
                  percent,
                  filePercent: task.filePercent,
                  current: index + 1,
                  total: task.jobs.length,
                  name: job.file.name,
                })
              },
            })
            completedBytes += Math.max(1, job.file.size)
            task.nextJob = index + 1
            task.percent = Math.min(99, Math.round((completedBytes / totalBytes) * 1000) / 10)
            task.filePercent = 100
            if (uploaded?.project) project = uploaded.project
            task.project = project
            await saveProjectUpload(task)
            if (project) {
              setProjects((list) => [
                project,
                ...list.filter((item) => item.id !== project.id),
              ])
            }
          }

          if (project) {
            setProjects((list) => [project, ...list.filter((item) => item.id !== project.id)])
          }
          await removeProjectUpload(task.requestId)
          publishProgress({
            status: 'complete',
            percent: 100,
            current: task.jobs.length,
            total: task.jobs.length,
            name: task.fields.name,
          })
          await refreshOwnerData()
          showToast(translate(locale, 'toast.projectAdded'))
          return { ok: true, project }
        } catch (err) {
          task.status = 'paused'
          task.error = err.code || err.message || 'files'
          try {
            await saveProjectUpload(task)
          } catch {
            task.error = 'upload_storage_failed'
          }
          publishProgress({
            status: 'paused',
            percent: Number(task.percent || 0),
            current: Math.min(task.nextJob + 1, task.jobs.length),
            total: task.jobs.length,
            name: task.jobs[task.nextJob]?.file?.name || task.fields.name,
            filePercent: Number(task.filePercent || 0),
            error: task.error,
          })
          return { ok: false, error: task.error, resumable: true }
        }
      })
    } finally {
      activeProjectUploadsRef.current.delete(task.requestId)
    }
  }, [locale, refreshOwnerData, runBusy, showToast])

  const resumeProjectUploads = useCallback(async () => {
    if (!isOwner || !ready) return
    let tasks
    try {
      tasks = await listProjectUploads()
    } catch {
      showToast(translate(locale, 'owner.uploadStorageError'), 'error')
      return
    }
    for (const task of tasks) {
      if (!activeProjectUploadsRef.current.has(task.requestId)) {
        await runProjectUploadTask(task)
      }
    }
  }, [isOwner, locale, ready, runProjectUploadTask, showToast])

  useEffect(() => {
    const timer = window.setTimeout(() => void resumeProjectUploads(), 0)
    return () => window.clearTimeout(timer)
  }, [resumeProjectUploads])

  const addProject = useCallback(async (payload) => {
    if (!isOwner) return { ok: false, error: 'forbidden' }
    const fields = {
      name: payload.name,
      description: payload.description,
      tagline: payload.tagline,
      category: payload.category,
      style: payload.style,
      price: payload.price,
      areaSqm: payload.areaSqm,
      bedrooms: payload.bedrooms,
      bathrooms: payload.bathrooms,
      stories: payload.stories,
      widthM: payload.widthM,
      depthM: payload.depthM,
      garageCars: payload.garageCars,
      floorDetails: payload.floorDetails,
    }
    const requestId = crypto.randomUUID()
    const imageJobs = buildUploadJobs(payload)
    setProjectUploadProgress({
      requestId,
      status: 'queued',
      percent: 0,
      current: 0,
      total: imageJobs.length,
      name: fields.name,
    })
    try {
      for (let index = 0; index < imageJobs.length; index += 1) {
        const job = imageJobs[index]
        job.file = await optimizeProjectImage(job.file, job.kind)
        setProjectUploadProgress({
          requestId,
          status: 'queued',
          percent: 0,
          current: index + 1,
          total: imageJobs.length,
          name: job.file.name,
        })
      }
    } catch (err) {
      setProjectUploadProgress({
        requestId,
        status: 'paused',
        percent: 0,
        current: 0,
        total: imageJobs.length,
        name: fields.name,
        error: err.message || 'image_optimization_failed',
      })
      return { ok: false, error: err.message || 'image_optimization_failed' }
    }
    const jobs = imageJobs.map((job) => ({
      ...job,
      uploadId: `up_${crypto.randomUUID()}`,
      completedParts: [],
    }))
    const task = {
      requestId,
      fields,
      jobs,
      projectId: '',
      project: null,
      nextJob: 0,
      percent: 0,
      status: 'queued',
      createdAt: new Date().toISOString(),
    }
    try {
      await saveProjectUpload(task)
    } catch (err) {
      return { ok: false, error: err.message || 'upload_storage_unavailable' }
    }
    setProjectUploadProgress({
      requestId: task.requestId,
      status: 'queued',
      percent: 0,
      current: 0,
      total: jobs.length,
      name: fields.name,
    })
    return runProjectUploadTask(task, payload.onProgress)
  }, [isOwner, runProjectUploadTask])

  const addProjectFiles = useCallback(async (projectId, files, forcedKind = '', showBeforePurchase) => {
    if (!isOwner || !projectId || !files?.length) return { ok: false, error: 'forbidden' }
    return runBusy(async () => {
      try {
        let project = projects.find((item) => item.id === projectId) || null
        for (const file of files) {
          const guessed = kindFromFileName(file.name, file.type)
          const uploaded = await uploadProjectFile({
            projectId,
            kind: forcedKind || (guessed === 'gallery' ? 'file' : guessed),
            file,
            showBeforePurchase,
          })
          if (uploaded?.project) project = uploaded.project
        }
        if (project) {
          setProjects((list) => list.map((item) => (item.id === project.id ? project : item)))
        }
        showToast(translate(locale, 'toast.filesAdded'))
        return { ok: true, project }
      } catch (err) {
        showToast(translate(locale, 'owner.errFiles'), 'error')
        return { ok: false, error: err.code || 'files' }
      }
    })
  }, [isOwner, locale, projects, runBusy, showToast])

  const updateProject = useCallback(async (projectId, payload) => {
    if (!isOwner || !projectId) return { ok: false, error: 'forbidden' }
    return runBusy(async () => {
      try {
        const data = await api.updateProject(projectId, {
          name: payload.name,
          description: payload.description,
          category: payload.category,
          style: payload.style,
          price: payload.price,
          areaSqm: payload.areaSqm,
          bedrooms: payload.bedrooms,
          bathrooms: payload.bathrooms,
          stories: payload.stories,
          widthM: payload.widthM,
          depthM: payload.depthM,
          garageCars: payload.garageCars,
          floorDetails: payload.floorDetails,
        })
        let project = data.project
        const jobs = buildUploadJobs(payload)
        for (let index = 0; index < jobs.length; index += 1) {
          payload.onProgress?.({
            current: index + 1,
            total: jobs.length,
            name: jobs[index].file.name,
          })
          const uploaded = await uploadProjectFile({
            projectId,
            kind: jobs[index].kind,
            file: await optimizeProjectImage(jobs[index].file, jobs[index].kind),
            showBeforePurchase: jobs[index].showBeforePurchase,
          })
          if (uploaded?.project) project = uploaded.project
        }
        setProjects((list) => list.map((item) => (item.id === project.id ? project : item)))
        showToast(translate(locale, 'toast.projectUpdated'))
        return { ok: true, project }
      } catch (err) {
        return { ok: false, error: err.code || 'files' }
      }
    })
  }, [isOwner, locale, runBusy, showToast])

  const closeFilePreview = useCallback(() => setFilePreview(null), [])

  const removeProjectFile = useCallback(async (projectId, fileId) => {
    if (!isOwner) return { ok: false, error: 'forbidden' }
    return runBusy(async () => {
      try {
        const data = await api.deleteProjectFile(projectId, fileId)
        if (data.project) {
          setProjects((list) =>
            list.map((item) => (item.id === data.project.id ? data.project : item)),
          )
        }
        showToast(translate(locale, 'toast.fileRemoved'))
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err.code || 'forbidden' }
      }
    })
  }, [isOwner, locale, runBusy, showToast])

  const updateProjectFileVisibility = useCallback(async (projectId, fileId, showBeforePurchase) => {
    if (!isOwner) return { ok: false, error: 'forbidden' }
    try {
      const data = await api.updateProjectFileVisibility(projectId, fileId, showBeforePurchase)
      if (data.project) {
        setProjects((list) => list.map((item) => (item.id === projectId ? data.project : item)))
      }
      return { ok: true, project: data.project }
    } catch (err) {
      showToast(translate(locale, 'owner.errFiles'), 'error')
      return { ok: false, error: err.code || 'request_failed' }
    }
  }, [isOwner, locale, showToast])

  const reorderProjectGallery = useCallback(async (projectId, fileIds) => {
    if (!isOwner) return { ok: false, error: 'forbidden' }
    try {
      const data = await api.reorderProjectGallery(projectId, fileIds)
      if (data.project) {
        setProjects((list) => list.map((item) => (item.id === projectId ? data.project : item)))
      }
      return { ok: true, project: data.project }
    } catch (err) {
      showToast(translate(locale, 'owner.errFiles'), 'error')
      return { ok: false, error: err.code || 'request_failed' }
    }
  }, [isOwner, locale, showToast])

  const removeProject = useCallback(async (projectId) => {
    if (!isOwner) return { ok: false, error: 'forbidden' }
    return runBusy(async () => {
      try {
        await api.deleteProject(projectId)
        setProjects((list) => list.filter((item) => item.id !== projectId))
        setCartItems((list) => list.filter((item) => item.id !== projectId))
        setSavedIds((list) => list.filter((id) => id !== projectId))
        if (isOwner) await refreshOwnerData()
        showToast(translate(locale, 'toast.projectRemoved'))
        return { ok: true }
      } catch (err) {
        showToast(translate(locale, 'toast.projectRemoveFailed'), 'error')
        return { ok: false, error: err.code || 'forbidden' }
      }
    })
  }, [isOwner, locale, refreshOwnerData, runBusy, showToast])

  const downloadProjectFile = useCallback(async (project, fileOrKind) => {
    if (!project) return false
    const attachments = projectAttachments(project)
    const file =
      fileOrKind && typeof fileOrKind === 'object'
        ? fileOrKind
        : attachments.find((item) => item.kind === fileOrKind) || null
    const fileId = file?.id || ''
    const fileName = file?.name || 'download'
    if (!fileId) {
      showToast(translate(locale, 'projects.noFile'), 'error')
      return false
    }
    const purchased = purchasedIds.includes(project.id) || isOwner
    const mayPreview = file?.showBeforePurchase && previewType(file)
    if (!user && !mayPreview) {
      openAuth('login')
      showToast(translate(locale, 'toast.needAuth'), 'error')
      return false
    }
    if (!purchased && !mayPreview) {
      showToast(translate(locale, 'toast.purchaseRequired'), 'error')
      return false
    }
    try {
      const type = previewType(file)
      if (type) {
        setFilePreview({
          type,
          name: fileName,
          url: filePreviewUrl(fileId),
          downloadUrl: fileDownloadUrl(fileId),
          canDownload: purchased,
        })
        return true
      }
      return await runBusy(async () => {
        const res = await fetch(fileDownloadUrl(fileId), { credentials: 'include' })
        if (!res.ok) {
          let code = 'request_failed'
          try {
            const data = await res.json()
            code = data?.error || code
          } catch {
            /* ignore */
          }
          if (code === 'purchase_required' || res.status === 403) {
            showToast(translate(locale, 'toast.purchaseRequired'), 'error')
          } else if (code === 'auth' || res.status === 401) {
            openAuth('login')
            showToast(translate(locale, 'toast.needAuth'), 'error')
          } else {
            showToast(translate(locale, 'projects.noFile'), 'error')
          }
          return false
        }
        const blob = await res.blob()
        const url = URL.createObjectURL(blob)
        const anchor = document.createElement('a')
        anchor.href = url
        anchor.download = fileName
        document.body.appendChild(anchor)
        anchor.click()
        anchor.remove()
        URL.revokeObjectURL(url)
        return true
      })
    } catch {
      showToast(translate(locale, 'projects.noFile'), 'error')
      return false
    }
  }, [isOwner, locale, openAuth, purchasedIds, runBusy, showToast, user])

  const downloadProjectBundle = useCallback(async (project) => {
    if (!project?.id) return false
    if (!user) {
      openAuth('login')
      showToast(translate(locale, 'toast.needAuth'), 'error')
      return false
    }
    if (!purchasedIds.includes(project.id) && !isOwner) {
      showToast(translate(locale, 'toast.purchaseRequired'), 'error')
      return false
    }
    return runBusy(async () => {
      try {
        const res = await api.projectBundle(project.id)
        if (!res.ok) {
          let code = 'request_failed'
          try {
            const data = await res.json()
            code = data?.error || code
          } catch {
            /* ignore */
          }
          if (code === 'bundle_too_large') {
            showToast(translate(locale, 'projects.bundleTooLarge'), 'error')
          } else if (code === 'purchase_required') {
            showToast(translate(locale, 'toast.purchaseRequired'), 'error')
          } else {
            showToast(translate(locale, 'projects.noFile'), 'error')
          }
          return false
        }
        const blob = await res.blob()
        const slug = String(project.name || 'loyiha').replace(/[^\w.-]+/g, '-').slice(0, 60)
        const fileName = `${slug || 'loyiha'}-fayllar.zip`
        const url = URL.createObjectURL(blob)
        const anchor = document.createElement('a')
        anchor.href = url
        anchor.download = fileName
        document.body.appendChild(anchor)
        anchor.click()
        anchor.remove()
        URL.revokeObjectURL(url)
        showToast(translate(locale, 'projects.bundleReady'))
        return true
      } catch {
        showToast(translate(locale, 'projects.noFile'), 'error')
        return false
      }
    })
  }, [isOwner, locale, openAuth, purchasedIds, runBusy, showToast, user])

  const listUsers = useCallback(() => {
    if (!isOwner) return []
    return adminUsers
  }, [adminUsers, isOwner])

  const getThread = useCallback((userId) => {
    if (!userId) return []
    return chatThreads[userId] || []
  }, [chatThreads])

  const openChatThread = useCallback(async (userId, { settledId = '' } = {}) => {
    if (!userId || !user) return []
    try {
      const data = await api.getChat(userId)
      const messages = (data.messages || []).map((message) => {
        if (message.reply || !message.text) return message
        const decoded = decodeReply(message.text)
        if (!decoded.reply) return message
        return { ...message, text: decoded.text, reply: decoded.reply }
      })
      setChatThreads((prev) => {
        const pendingMessages = (prev[userId] || [])
          .filter((message) => message.pending && message.id !== settledId)
        const next = pendingMessages.length ? [...messages, ...pendingMessages] : messages
        if (sameChatMessages(prev[userId] || [], next)) return prev
        return { ...prev, [userId]: next }
      })
      if (user.role !== 'owner') await refreshChatUnread()
      return messages
    } catch {
      return []
    }
  }, [refreshChatUnread, user])

  useEffect(() => {
    if (!user?.id || user.role === 'owner') return undefined
    const tick = () => {
      if (document.visibilityState !== 'visible') return
      if (!window.location.pathname.startsWith('/messages')) return
      void openChatThread(user.id)
    }
    const timer = window.setInterval(tick, 3000)
    document.addEventListener('visibilitychange', tick)
    window.addEventListener('focus', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
      window.removeEventListener('focus', tick)
    }
  }, [openChatThread, user?.id, user?.role])

  const sendChat = useCallback(async (payload, targetUserId) => {
    const text = typeof payload === 'string' ? payload.trim() : String(payload?.text || '').trim()
    const file = typeof payload === 'object' && payload?.file ? payload.file : null
    const reply = typeof payload === 'object' ? payload.reply : null
    const packed = encodeReply(text, reply)
    if ((!packed && !file) || !user) return { ok: false, error: 'validation' }
    const threadUserId = isOwner ? targetUserId : user.id
    if (!threadUserId) return { ok: false, error: 'validation' }
    const pendingId = `pending-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const dropPending = () => {
      setChatThreads((prev) => ({
        ...prev,
        [threadUserId]: (prev[threadUserId] || []).filter((message) => message.id !== pendingId),
      }))
    }
    setChatThreads((prev) => ({
      ...prev,
      [threadUserId]: [
        ...(prev[threadUserId] || []),
        {
          id: pendingId,
          pending: true,
          fromId: user.id,
          fromRole: isOwner ? 'owner' : 'user',
          fromName: [user.firstName, user.lastName].filter(Boolean).join(' ') || user.login,
          text: text || (file ? `📎 ${file.name}` : ''),
          reply: reply || null,
          read: false,
          reactions: [],
          createdAt: new Date().toISOString(),
        },
      ],
    }))
    try {
      await api.sendChat(
        { text: packed, targetUserId: isOwner ? targetUserId : undefined },
        file,
      )
      await openChatThread(threadUserId, { settledId: pendingId })
      dropPending()
      if (user) void refreshNotifications()
      return { ok: true }
    } catch (err) {
      dropPending()
      return { ok: false, error: err.code || 'validation' }
    }
  }, [isOwner, openChatThread, refreshNotifications, user])

  const editChatMessage = useCallback(async (messageId, text, threadUserId) => {
    const body = (text || '').trim()
    if (!body || !threadUserId) return { ok: false, error: 'validation' }
    try {
      await api.editChatMessage(messageId, { text: body })
      await openChatThread(threadUserId)
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err.code || 'validation' }
    }
  }, [openChatThread])

  const deleteChatMessage = useCallback(async (messageId, threadUserId) => {
    if (!threadUserId) return { ok: false, error: 'validation' }
    try {
      await api.deleteChatMessage(messageId)
      await openChatThread(threadUserId)
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err.code || 'validation' }
    }
  }, [openChatThread])

  const reactChatMessage = useCallback(async (messageId, emoji, threadUserId) => {
    if (!messageId || !emoji || !threadUserId) return { ok: false, error: 'validation' }
    try {
      const data = await api.reactChatMessage(messageId, emoji)
      const reactions = data.reactions || []
      setChatThreads((prev) => {
        const thread = prev[threadUserId]
        if (!thread) return prev
        const index = thread.findIndex((message) => message.id === messageId)
        if (index < 0) return prev
        const nextThread = [...thread]
        nextThread[index] = { ...thread[index], reactions }
        return { ...prev, [threadUserId]: nextThread }
      })
      return { ok: true }
    } catch (err) {
      showToast(translate(locale, 'chat.reactFailed'), 'error')
      return { ok: false, error: err.code || 'validation' }
    }
  }, [locale, showToast])

  const grantProjectToUser = useCallback(async (userId, projectId) => {
    if (!isOwner) return { ok: false, error: 'forbidden' }
    return runBusy(async () => {
      try {
        const data = await api.grantProject(userId, projectId)
        if (Array.isArray(data.users)) setAdminUsers(data.users)
        showToast(
          translate(locale, data.already ? 'toast.grantAlready' : 'toast.granted'),
          data.already ? 'info' : 'success',
        )
        return { ok: true }
      } catch (err) {
        showToast(translate(locale, 'toast.grantFailed'), 'error')
        return { ok: false, error: err.code || 'forbidden' }
      }
    })
  }, [isOwner, locale, runBusy, showToast])

  const revokeProjectFromUser = useCallback(async (userId, projectId) => {
    if (!isOwner) return { ok: false, error: 'forbidden' }
    return runBusy(async () => {
      try {
        const data = await api.revokeProject(userId, projectId)
        if (Array.isArray(data.users)) setAdminUsers(data.users)
        showToast(translate(locale, 'toast.revoked'))
        return { ok: true }
      } catch (err) {
        showToast(translate(locale, 'toast.grantFailed'), 'error')
        return { ok: false, error: err.code || 'forbidden' }
      }
    })
  }, [isOwner, locale, runBusy, showToast])

  const value = useMemo(() => ({
    projects,
    socialContent,
    projectUploadProgress,
    resumeProjectUploads,
    authOpen,
    authMode,
    openAuth,
    closeAuth,
    switchAuthMode: setAuthMode,
    user,
    isAuthenticated: Boolean(user),
    isOwner,
    userInitials: initialsFrom(user),
    startRegister,
    completeRegister,
    login,
    startPasswordReset,
    completePasswordReset,
    startPhoneLogin,
    loginWithPhone,
    startPhoneVerification,
    confirmPhoneVerification,
    loginWithGoogle,
    logout,
    updateProfile,
    changePassword,
    setAccountPassword: async (password) => {
      try {
        const data = await api.setPassword(password)
        if (data.user) setUser(withRole(data.user))
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err.code || 'validation' }
      }
    },
    weakPassword,
    detectedCountry,
    phonePromptOpen,
    emailPromptOpen,
    sendEmailCode: (force = false) => api.sendEmailCode(locale, force),
    verifyEmailCode: async (code) => {
      try {
        const data = await api.verifyEmailCode(code)
        if (data.user) setUser(withRole(data.user))
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err.code || 'code_invalid' }
      }
    },
    googleClientId,
    googleEnabled: Boolean(googleClientId),
    cartItems,
    cartCount: cartItems.reduce((sum, item) => sum + item.quantity, 0),
    cartTotal: cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
    addToCart,
    updateQuantity,
    removeItem,
    clearCart,
    checkout,
    purchases,
    purchasedIds,
    hasPurchased,
    refreshPurchases,
    setCartItems,
    savedIds,
    toggleSaved,
    toggleProjectLike,
    refreshSocialContent,
    getSocialInteractions,
    toggleSocialLike,
    commentSocialMedia,
    deleteSocialMedia,
    notifications,
    unreadCount: notifications.filter((item) => !item.read).length,
    markNotificationsRead,
    submitContact,
    submitOrder,
    addProject,
    addProjectFiles,
    removeProjectFile,
    updateProjectFileVisibility,
    reorderProjectGallery,
    removeProject,
    downloadProjectFile,
    downloadProjectBundle,
    filePreview,
    closeFilePreview,
    updateProject,
    upsertProject,
    listUsers,
    grantProjectToUser,
    revokeProjectFromUser,
    getThread,
    sendChat,
    editChatMessage,
    deleteChatMessage,
    reactChatMessage,
    openChatThread,
    unreadChatCount,
    ownerStats,
    locale,
    setLocale,
    theme,
    toggleTheme: () => setTheme((current) => (current === 'dark' ? 'light' : 'dark')),
    t: (key) => translate(locale, key),
    toast,
    showToast,
    ready,
    pending,
  }), [
    authOpen,
    authMode,
    openAuth,
    closeAuth,
    user,
    isOwner,
    startRegister,
    completeRegister,
    login,
    startPasswordReset,
    completePasswordReset,
    startPhoneLogin,
    loginWithPhone,
    startPhoneVerification,
    confirmPhoneVerification,
    loginWithGoogle,
    logout,
    updateProfile,
    changePassword,
    weakPassword,
    detectedCountry,
    phonePromptOpen,
    emailPromptOpen,
    googleClientId,
    cartItems,
    addToCart,
    updateQuantity,
    removeItem,
    clearCart,
    checkout,
    purchases,
    purchasedIds,
    socialContent,
    projectUploadProgress,
    resumeProjectUploads,
    hasPurchased,
    refreshPurchases,
    savedIds,
    toggleSaved,
    toggleProjectLike,
    refreshSocialContent,
    getSocialInteractions,
    toggleSocialLike,
    commentSocialMedia,
    deleteSocialMedia,
    notifications,
    markNotificationsRead,
    submitContact,
    submitOrder,
    addProject,
    addProjectFiles,
    removeProjectFile,
    updateProjectFileVisibility,
    reorderProjectGallery,
    removeProject,
    downloadProjectFile,
    downloadProjectBundle,
    filePreview,
    closeFilePreview,
    updateProject,
    upsertProject,
    listUsers,
    grantProjectToUser,
    revokeProjectFromUser,
    getThread,
    sendChat,
    editChatMessage,
    deleteChatMessage,
    reactChatMessage,
    openChatThread,
    unreadChatCount,
    ownerStats,
    projects,
    locale,
    theme,
    toast,
    showToast,
    ready,
    pending,
  ])

  return (
    <AppContext.Provider value={value}>
      {children}
    </AppContext.Provider>
  )
}
