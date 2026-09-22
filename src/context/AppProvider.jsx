import { useCallback, useEffect, useMemo, useState } from 'react'
import { translate } from '../i18n/translations'
import { AppContext } from './app-context'
import { api, fileDownloadUrl } from '../lib/api'

const OWNER_LOGIN = 'owner'

function initialsFrom(user) {
  if (!user) return 'KP'
  const a = (user.firstName || '').trim()
  const b = (user.lastName || '').trim()
  if (a || b) return `${a[0] || ''}${b[0] || ''}`.toUpperCase() || 'KP'
  return (user.login || 'KP').slice(0, 2).toUpperCase()
}

function withRole(user) {
  if (!user) return null
  return {
    ...user,
    role: user.login === OWNER_LOGIN || user.role === 'owner' ? 'owner' : 'user',
  }
}

export function AppProvider({ children }) {
  const [ready, setReady] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState('login')
  const [user, setUser] = useState(null)
  const [projects, setProjects] = useState([])
  const [chatTick, setChatTick] = useState(0)
  const [chatThreads, setChatThreads] = useState({})
  const [unreadChatCount, setUnreadChatCount] = useState(0)
  const [adminUsers, setAdminUsers] = useState([])
  const [ownerStats, setOwnerStats] = useState(null)
  const [cartItems, setCartItems] = useState([])
  const [savedIds, setSavedIds] = useState([])
  const [notifications, setNotifications] = useState([])
  const [toast, setToast] = useState(null)
  const [locale, setLocale] = useState(() => {
    try {
      return localStorage.getItem('kamol-locale') || 'uz'
    } catch {
      return 'uz'
    }
  })
  const [theme, setTheme] = useState(() => {
    try {
      const stored = localStorage.getItem('kamol-theme')
      if (stored) return stored
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    } catch {
      return 'light'
    }
  })

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() })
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

  const hydrateUserData = useCallback(
    async (nextUser) => {
      const safe = withRole(nextUser)
      setUser(safe)
      if (!safe) {
        setSavedIds([])
        setNotifications([])
        setCartItems([])
        setAdminUsers([])
        setOwnerStats(null)
        setUnreadChatCount(0)
        setChatThreads({})
        return
      }
      try {
        const [saved, cart, notes] = await Promise.all([
          api.getSaved(),
          api.getCart(),
          api.getNotifications(),
        ])
        setSavedIds(saved.ids || [])
        setCartItems(cart.items || [])
        setNotifications(notes.notifications || [])
        await refreshChatUnread()
        if (safe.role === 'owner') await refreshOwnerData()
      } catch {
        /* keep empty local state */
      }
    },
    [refreshChatUnread, refreshOwnerData],
  )

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const [me, projectList] = await Promise.all([api.me(), api.projects()])
        if (!alive) return
        setProjects(projectList.projects || [])
        if (me.user) await hydrateUserData(me.user)
      } catch {
        if (alive) showToast('Cloud API ulanmadi. Wrangler/deploy tekshiring.', 'error')
      } finally {
        if (alive) setReady(true)
      }
    })()
    return () => {
      alive = false
    }
  }, [hydrateUserData, showToast])

  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!ready || user) return undefined
    const seen = sessionStorage.getItem('kamol-auth-seen') === '1'
    if (seen) return undefined
    const timer = window.setTimeout(() => {
      setAuthMode('register')
      setAuthOpen(true)
    }, 700)
    return () => window.clearTimeout(timer)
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
    setCartItems(items)
    if (!user) return
    try {
      await api.putCart(items)
    } catch {
      /* ignore */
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

  const register = useCallback(async ({ firstName, lastName, phone, login, password }) => {
    try {
      const data = await api.register({ firstName, lastName, phone, login, password })
      await hydrateUserData(data.user)
      closeAuth()
      showToast(translate(locale, 'toast.registered'))
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err.code || 'validation' }
    }
  }, [closeAuth, hydrateUserData, locale, showToast])

  const login = useCallback(async ({ login: loginValue, password }) => {
    try {
      const data = await api.login({ login: loginValue, password })
      await hydrateUserData(data.user)
      closeAuth()
      showToast(translate(locale, 'toast.loggedIn'))
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err.code || 'invalid' }
    }
  }, [closeAuth, hydrateUserData, locale, showToast])

  const loginWithGoogle = useCallback(async () => {
    try {
      const { signInWithGoogleAccount } = await import('../lib/googleAuth')
      const result = await signInWithGoogleAccount()
      if (!result.ok) return result
      if (!result.accessToken) return { ok: false, error: 'google' }
      const data = await api.loginGoogle(result.accessToken)
      await hydrateUserData(data.user)
      closeAuth()
      showToast(translate(locale, 'toast.googleIn'))
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err.code || 'google' }
    }
  }, [closeAuth, hydrateUserData, locale, showToast])

  const logout = useCallback(async () => {
    try {
      await api.logout()
    } catch {
      /* ignore */
    }
    await hydrateUserData(null)
    showToast(translate(locale, 'toast.loggedOut'))
  }, [hydrateUserData, locale, showToast])

  const updateProfile = useCallback(async (patch) => {
    if (!user) return { ok: false }
    try {
      const data = await api.updateProfile(patch)
      await hydrateUserData(data.user)
      showToast(translate(locale, 'toast.profileSaved'))
      return { ok: true }
    } catch {
      return { ok: false }
    }
  }, [hydrateUserData, locale, showToast, user])

  const addToCart = useCallback(async (item) => {
    if (!user) {
      openAuth('login')
      showToast(translate(locale, 'toast.needAuth'), 'error')
      return false
    }
    const existing = cartItems.find((entry) => entry.id === item.id)
    const next = existing
      ? cartItems.map((entry) =>
          entry.id === item.id
            ? { ...entry, quantity: Math.min(99, entry.quantity + (item.quantity || 1)) }
            : entry,
        )
      : [
          ...cartItems,
          {
            id: item.id,
            name: item.name,
            price: item.price,
            quantity: item.quantity || 1,
            tone: item.tone || 'teal',
            meta: item.meta || '',
          },
        ]
    await syncCart(next)
    showToast(translate(locale, 'toast.addedToCart'))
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

  const checkout = useCallback(async () => {
    if (!cartItems.length) return { ok: false, error: 'empty' }
    if (!user) {
      openAuth('login')
      return { ok: false, error: 'auth' }
    }
    try {
      const data = await api.checkout()
      setCartItems([])
      await refreshNotifications()
      showToast(translate(locale, 'toast.checkout'))
      return { ok: true, order: data.order }
    } catch (err) {
      return { ok: false, error: err.code || 'empty' }
    }
  }, [cartItems.length, locale, openAuth, refreshNotifications, showToast, user])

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
    try {
      await api.contact(payload)
      if (user) await refreshNotifications()
      showToast(translate(locale, 'toast.messageSent'))
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err.code || 'validation' }
    }
  }, [locale, refreshNotifications, showToast, user])

  const submitOrder = useCallback(async (payload) => {
    const area = Number(payload.area)
    if (!payload.name?.trim() || !payload.phone?.trim() || !area || area < 1) {
      return { ok: false, error: 'validation' }
    }
    if (!user) {
      openAuth('login')
      return { ok: false, error: 'auth' }
    }
    try {
      const data = await api.submitServiceOrder(payload)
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
    const form = new FormData()
    const fields = [
      'name', 'description', 'tagline', 'category', 'style', 'price', 'areaSqm',
      'bedrooms', 'bathrooms', 'stories', 'widthM', 'depthM', 'garageCars',
    ]
    for (const key of fields) {
      if (payload[key] != null && payload[key] !== '') form.append(key, String(payload[key]))
    }
    if (payload.imageFile) form.append('imageFile', payload.imageFile)
    if (payload.pdfFile) form.append('pdfFile', payload.pdfFile)
    if (payload.zipFile) form.append('zipFile', payload.zipFile)
    if (payload.cadastreFile) form.append('cadastreFile', payload.cadastreFile)

    try {
      const data = await api.createProject(form)
      setProjects((list) => [data.project, ...list.filter((p) => p.id !== data.project.id)])
      if (isOwner) await refreshOwnerData()
      showToast(translate(locale, 'toast.projectAdded'))
      return { ok: true, project: data.project }
    } catch (err) {
      return { ok: false, error: err.code || 'files' }
    }
  }, [isOwner, locale, refreshOwnerData, showToast])

  const removeProject = useCallback(async (projectId) => {
    if (!isOwner) return { ok: false, error: 'forbidden' }
    try {
      await api.deleteProject(projectId)
      setProjects((list) => list.filter((item) => item.id !== projectId))
      if (isOwner) await refreshOwnerData()
      showToast(translate(locale, 'toast.projectRemoved'))
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err.code || 'forbidden' }
    }
  }, [isOwner, locale, refreshOwnerData, showToast])

  const downloadProjectFile = useCallback(async (project, kind) => {
    if (!project) return false
    const fileId =
      kind === 'pdf'
        ? project.pdfFileId
        : kind === 'cadastre'
          ? project.cadastreFileId
          : project.zipFileId
    if (!fileId) {
      showToast(translate(locale, 'projects.noFile'), 'error')
      return false
    }
    window.location.assign(fileDownloadUrl(fileId))
    return true
  }, [locale, showToast])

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
      const messages = data.messages || []
      setChatThreads((prev) => ({ ...prev, [userId]: messages }))
      setChatTick((n) => n + 1)
      await refreshChatUnread()
      return messages
    } catch {
      return []
    }
  }, [refreshChatUnread, user])

  const sendChat = useCallback(async (text, targetUserId) => {
    const body = (text || '').trim()
    if (!body || !user) return { ok: false, error: 'validation' }
    const threadUserId = isOwner ? targetUserId : user.id
    if (!threadUserId) return { ok: false, error: 'validation' }
    try {
      await api.sendChat({ text: body, targetUserId: isOwner ? targetUserId : undefined })
      await openChatThread(threadUserId)
      if (user) await refreshNotifications()
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err.code || 'validation' }
    }
  }, [isOwner, openChatThread, refreshNotifications, user])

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
    register,
    login,
    loginWithGoogle,
    logout,
    updateProfile,
    cartItems,
    cartCount: cartItems.reduce((sum, item) => sum + item.quantity, 0),
    cartTotal: cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
    addToCart,
    updateQuantity,
    removeItem,
    clearCart,
    checkout,
    savedIds,
    toggleSaved,
    notifications,
    unreadCount: notifications.filter((item) => !item.read).length,
    markNotificationsRead,
    submitContact,
    submitOrder,
    addProject,
    removeProject,
    downloadProjectFile,
    listUsers,
    getThread,
    sendChat,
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
  }), [
    authOpen,
    authMode,
    openAuth,
    closeAuth,
    user,
    isOwner,
    register,
    login,
    loginWithGoogle,
    logout,
    updateProfile,
    cartItems,
    addToCart,
    updateQuantity,
    removeItem,
    clearCart,
    checkout,
    savedIds,
    toggleSaved,
    notifications,
    markNotificationsRead,
    submitContact,
    submitOrder,
    addProject,
    removeProject,
    downloadProjectFile,
    listUsers,
    getThread,
    sendChat,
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
  ])

  return (
    <AppContext.Provider value={value}>
      {children}
      {toast ? (
        <div className={`app-toast is-${toast.type}`} role="status">
          {toast.message}
        </div>
      ) : null}
    </AppContext.Provider>
  )
}
