import { useCallback, useEffect, useMemo, useState } from 'react'
import { translate } from '../i18n/translations'
import { AppContext } from './app-context'
import { api, fileDownloadUrl, filePreviewUrl } from '../lib/api'
import { uploadProjectFile } from '../lib/upload'
import { kindFromFileName, previewType, projectAttachments } from '../lib/projectFiles'
import { normalizePhone } from '../lib/phone'
import { decodeReply, encodeReply } from '../lib/chatReply'
import { preloadFilmStages } from '../lib/filmStages'

const OWNER_LOGIN = 'owner'
const PROJECTS_CACHE_KEY = 'kamol-projects'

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
  for (const file of payload.galleryFiles || []) jobs.push({ kind: 'gallery', file })
  for (const file of payload.pdfFiles || []) jobs.push({ kind: 'pdf', file })
  if (payload.pdfFile) jobs.push({ kind: 'pdf', file: payload.pdfFile })
  for (const file of payload.zipFiles || []) jobs.push({ kind: 'zip', file })
  if (payload.zipFile) jobs.push({ kind: 'zip', file: payload.zipFile })
  for (const file of payload.extraFiles || []) {
    const kind = kindFromFileName(file.name, file.type)
    jobs.push({ kind: kind === 'gallery' ? 'file' : kind, file })
  }
  return jobs
}

function withRole(user) {
  if (!user) return null
  return {
    ...user,
    role: user.login === OWNER_LOGIN || user.role === 'owner' ? 'owner' : 'user',
  }
}

function userNeedsEmailCode(user) {
  if (!user || user.role === 'owner') return false
  return user.provider === 'google' && (!user.hasPassword || !user.emailVerified)
}

function userNeedsProfile(user) {
  if (!user || user.role === 'owner') return false
  const firstName = String(user.firstName || '').trim()
  const lastName = String(user.lastName || '').trim()
  return !firstName || !lastName || !normalizePhone(user.phone || '')
}

export function AppProvider({ children }) {
  const cachedProjects = readCachedProjects()
  const [ready, setReady] = useState(false)
  const [pending, setPending] = useState(0)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState('login')
  const [user, setUser] = useState(null)
  const [projects, setProjects] = useState(cachedProjects)
  const [chatTick, setChatTick] = useState(0)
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
  const [toast, setToast] = useState(null)
  const [weakPassword, setWeakPassword] = useState(false)
  const [phonePromptOpen, setPhonePromptOpen] = useState(false)
  const [emailPromptOpen, setEmailPromptOpen] = useState(false)
  const [googleClientId, setGoogleClientId] = useState(() =>
    String(import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim(),
  )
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

  const showToast = useCallback((message, type = 'success', options = {}) => {
    setToast({
      message,
      type,
      id: Date.now(),
      href: options.href || '',
      actionLabel: options.actionLabel || '',
    })
  }, [])

  const runBusy = useCallback(async (task) => {
    setPending((count) => count + 1)
    try {
      return await task()
    } finally {
      setPending((count) => Math.max(0, count - 1))
    }
  }, [])

  const refreshNotifications = useCallback(async () => {
    try {
      const data = await api.getNotifications()
      setNotifications(data.notifications || [])
    } catch {
      setNotifications([])
    }
  }, [])

  const refreshChatUnread = useCallback(async () => {
    try {
      const data = await api.chatUnread()
      setUnreadChatCount(Number(data.count || 0))
    } catch {
      setUnreadChatCount(0)
    }
  }, [])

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

  const refreshPurchases = useCallback(async () => {
    try {
      const data = await api.getPurchases()
      setPurchases(data.purchases || [])
      setPurchasedIds(data.ids || [])
      return data
    } catch {
      setPurchases([])
      setPurchasedIds([])
      return { purchases: [], ids: [] }
    }
  }, [])

  const applyWorkspace = useCallback((data) => {
    setSavedIds(data.savedIds || [])
    setCartItems(data.cartItems || [])
    setNotifications(data.notifications || [])
    setPurchases(data.purchases || [])
    setPurchasedIds(data.purchaseIds || data.ids || [])
    setUnreadChatCount(Number(data.unreadChatCount || 0))
    setAdminUsers(data.adminUsers || [])
    setOwnerStats(data.ownerStats || null)
  }, [])

  const hydrateUserData = useCallback(
    async (nextUser) => {
      const safe = withRole(nextUser)
      setUser(safe)
      if (!safe) {
        setSavedIds([])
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
          setProjects(data.projects)
          writeCachedProjects(data.projects)
        }
        setUser(withRole(data.user || safe))
        applyWorkspace(data)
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
            cartItems: cart.items,
            notifications: notes.notifications,
            purchases: bought.purchases,
            purchaseIds: bought.ids,
            unreadChatCount: unread.count,
          })
          if (safe.role === 'owner') await refreshOwnerData()
        } catch {
          /* keep empty local state */
        }
      }
    },
    [applyWorkspace, refreshOwnerData],
  )

  useEffect(() => {
    let alive = true
    const path = window.location.pathname.replace(/\/+$/, '') || '/'
    let storedTheme = 'light'
    try {
      storedTheme = localStorage.getItem('kamol-theme') === 'dark' ? 'dark' : 'light'
    } catch {
      storedTheme = 'light'
    }
    const imagesReady = path === '/' ? preloadFilmStages(storedTheme) : Promise.resolve()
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
        const list = data.projects || []
        setProjects(list)
        writeCachedProjects(list)
        if (data.publicConfig?.googleClientId) {
          setGoogleClientId(String(data.publicConfig.googleClientId).trim())
        }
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
          showToast('Cloud API ulanmadi. Wrangler/deploy tekshiring.', 'error')
        }
      }
      if (alive) {
        const knownClientId =
          String(import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim() ||
          String(data?.publicConfig?.googleClientId || '').trim()
        if (!knownClientId) {
          try {
            const cfg = await api.config()
            if (alive && cfg?.googleClientId) {
              setGoogleClientId(String(cfg.googleClientId).trim())
            }
          } catch {
            /* worker may not have /api/config yet */
          }
        }
        await imagesReady
        if (alive) setReady(true)
      }
    })()
    return () => {
      alive = false
    }
  }, [applyWorkspace, hydrateUserData, showToast])

  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!ready) return
    const needsCode = userNeedsEmailCode(user)
    setEmailPromptOpen(needsCode)
    setPhonePromptOpen(!needsCode && userNeedsProfile(user))
  }, [ready, user])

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

  const startRegister = useCallback(async ({ firstName, lastName, phone, email, login, password }) => {
    const cleanPhone = normalizePhone(phone)
    if (!cleanPhone) return { ok: false, error: 'phone' }
    return runBusy(async () => {
      try {
        await api.registerStart({
          firstName,
          lastName,
          phone: cleanPhone,
          email,
          login,
          password,
          locale,
        })
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err.code || 'validation' }
      }
    })
  }, [locale, runBusy])

  const completeRegister = useCallback(async ({ email, code }) => {
    return runBusy(async () => {
      try {
        const data = await api.registerComplete({ email, code })
        await hydrateUserData(data.user)
        closeAuth()
        showToast(translate(locale, 'toast.registered'))
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err.code || 'validation' }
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

  const loginWithGoogle = useCallback(async () => {
    return runBusy(async () => {
      try {
        const { signInWithGoogleAccount } = await import('../lib/googleAuth')
        const result = await signInWithGoogleAccount(googleClientId)
        if (!result.ok) return result
        if (!result.accessToken) return { ok: false, error: 'google' }
        const data = await api.loginGoogle(result.accessToken, locale)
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
  }, [closeAuth, googleClientId, hydrateUserData, locale, runBusy, showToast])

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
    if (patch.phone != null) {
      const cleanPhone = normalizePhone(patch.phone)
      if (!cleanPhone) return { ok: false, error: 'phone' }
      next.phone = cleanPhone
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
          provider === 'click'
            ? await api.checkoutClick()
            : provider === 'paynet'
              ? await api.checkoutPaynet()
              : await api.checkoutLemon()
        if (data.url) {
          window.location.assign(data.url)
          return { ok: true, redirect: true, provider }
        }
        return { ok: false, error: 'checkout_error' }
      })
    } catch (err) {
      const code = err.code || 'checkout_error'
      if (
        code === 'lemonsqueezy_not_configured' ||
        code === 'paynet_not_configured' ||
        code === 'click_not_configured'
      ) {
        showToast(translate(locale, 'toast.paymentMissing'), 'error')
      } else {
        showToast(translate(locale, 'toast.checkoutFailed'), 'error')
      }
      return { ok: false, error: code }
    }
  }, [cartItems.length, locale, openAuth, runBusy, showToast, user])

  const hasPurchased = useCallback(
    (projectId) => {
      if (!projectId) return false
      return purchasedIds.includes(projectId)
    },
    [purchasedIds],
  )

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

  const markNotificationsRead = useCallback(async () => {
    setNotifications((list) => list.map((item) => ({ ...item, read: true })))
    try {
      await api.readNotifications()
    } catch {
      /* ignore */
    }
  }, [])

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
    const phone = normalizePhone(payload.phone)
    if (!payload.name?.trim() || !phone || !area || area < 1) {
      return { ok: false, error: phone ? 'validation' : 'phone' }
    }
    if (!user) {
      openAuth('login')
      return { ok: false, error: 'auth' }
    }
    try {
      const data = await api.submitServiceOrder({ ...payload, phone })
      setCartItems(data.items || [])
      await refreshNotifications()
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err.code || 'validation' }
    }
  }, [openAuth, refreshNotifications, user])

  const isOwner = user?.role === 'owner'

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
    }

    return runBusy(async () => {
    try {
      const data = await api.createProject(fields)
      let project = data.project
      const jobs = buildUploadJobs(payload)

      for (let index = 0; index < jobs.length; index += 1) {
        payload.onProgress?.({
          current: index + 1,
          total: jobs.length,
          name: jobs[index].file.name,
        })
        const uploaded = await uploadProjectFile({
          projectId: project.id,
          kind: jobs[index].kind,
          file: jobs[index].file,
        })
        if (uploaded?.project) project = uploaded.project
      }

      setProjects((list) => [project, ...list.filter((item) => item.id !== project.id)])
      if (isOwner) await refreshOwnerData()
      showToast(translate(locale, 'toast.projectAdded'))
      return { ok: true, project }
    } catch (err) {
      return { ok: false, error: err.code || 'files' }
    }
    })
  }, [isOwner, locale, refreshOwnerData, runBusy, showToast])

  const addProjectFiles = useCallback(async (projectId, files, forcedKind = '') => {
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
            file: jobs[index].file,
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
    if (!user) {
      openAuth('login')
      showToast(translate(locale, 'toast.needAuth'), 'error')
      return false
    }
    if (!purchasedIds.includes(project.id) && !isOwner) {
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

  const listUsers = useCallback(() => {
    if (!isOwner) return []
    return adminUsers
  }, [adminUsers, isOwner])

  const getThread = useCallback((userId) => {
    if (!userId) return []
    return chatThreads[userId] || []
  }, [chatThreads])

  const openChatThread = useCallback(async (userId) => {
    if (!userId || !user) return []
    try {
      const data = await api.getChat(userId)
      const messages = (data.messages || []).map((message) => {
        if (message.reply || !message.text) return message
        const decoded = decodeReply(message.text)
        if (!decoded.reply) return message
        return { ...message, text: decoded.text, reply: decoded.reply }
      })
      setChatThreads((prev) => ({ ...prev, [userId]: messages }))
      setChatTick((n) => n + 1)
      await refreshChatUnread()
      return messages
    } catch {
      return []
    }
  }, [refreshChatUnread, user])

  const sendChat = useCallback(async (payload, targetUserId) => {
    const text = typeof payload === 'string' ? payload.trim() : String(payload?.text || '').trim()
    const file = typeof payload === 'object' && payload?.file ? payload.file : null
    const reply = typeof payload === 'object' ? payload.reply : null
    const packed = encodeReply(text, reply)
    if ((!packed && !file) || !user) return { ok: false, error: 'validation' }
    const threadUserId = isOwner ? targetUserId : user.id
    if (!threadUserId) return { ok: false, error: 'validation' }
    try {
      await api.sendChat(
        { text: packed, targetUserId: isOwner ? targetUserId : undefined },
        file,
      )
      await openChatThread(threadUserId)
      if (user) await refreshNotifications()
      return { ok: true }
    } catch (err) {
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
      await api.reactChatMessage(messageId, emoji)
      await openChatThread(threadUserId)
      return { ok: true }
    } catch (err) {
      showToast(translate(locale, 'chat.reactFailed'), 'error')
      return { ok: false, error: err.code || 'validation' }
    }
  }, [locale, openChatThread, showToast])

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

  useEffect(() => {
    if (!isOwner) return
    refreshOwnerData()
  }, [isOwner, refreshOwnerData, projects.length])

  const value = useMemo(() => ({
    projects,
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
    notifications: notifications.filter(
      (item) => item.title !== 'Owner xabari' && item.title !== 'Yangi chat',
    ),
    unreadCount: notifications.filter(
      (item) => !item.read && item.title !== 'Owner xabari' && item.title !== 'Yangi chat',
    ).length,
    markNotificationsRead,
    submitContact,
    submitOrder,
    addProject,
    addProjectFiles,
    removeProjectFile,
    removeProject,
    downloadProjectFile,
    filePreview,
    closeFilePreview,
    updateProject,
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
    chatTick,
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
    loginWithGoogle,
    logout,
    updateProfile,
    changePassword,
    weakPassword,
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
    hasPurchased,
    refreshPurchases,
    savedIds,
    toggleSaved,
    notifications,
    markNotificationsRead,
    submitContact,
    submitOrder,
    addProject,
    addProjectFiles,
    removeProjectFile,
    removeProject,
    downloadProjectFile,
    filePreview,
    closeFilePreview,
    updateProject,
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
    chatTick,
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
