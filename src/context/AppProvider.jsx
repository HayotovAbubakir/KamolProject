import { useCallback, useEffect, useMemo, useState } from 'react'
import { projects as seedProjects } from '../data/projects'
import { translate } from '../i18n/translations'
import { AppContext } from './app-context'
import {
  OWNER_LOGIN,
  appendChatMessage,
  ensureOwnerAccount,
  getAllOrders,
  getCart,
  getChatThread,
  getChats,
  getCustomProjects,
  getNotifications,
  getOrders,
  getSaved,
  getSession,
  getUsers,
  hashPassword,
  markChatRead,
  pushNotification,
  saveCart,
  saveCustomProjects,
  saveNotifications,
  saveOrders,
  saveSaved,
  saveSession,
  saveUsers,
  getMessages,
  saveMessages,
} from '../lib/storage'

const TONE_BY_CATEGORY = {
  interior: 'blue',
  exterior: 'ember',
  technical: 'indigo',
}

const ACCENT_BY_CATEGORY = {
  interior: '#2f6fed',
  exterior: '#c45d26',
  technical: '#5b4cdb',
}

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
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState('login')
  const [user, setUser] = useState(() => {
    const session = getSession()
    if (session?.provider === 'google' && session.login === 'google.user') {
      saveSession(null)
      return null
    }
    return withRole(session)
  })
  const [customProjects, setCustomProjects] = useState(() => getCustomProjects())
  const [chatTick, setChatTick] = useState(0)
  const [cartItems, setCartItems] = useState(() => {
    const session = getSession()
    if (!session || (session.provider === 'google' && session.login === 'google.user')) {
      return []
    }
    return getCart()
  })
  const [savedIds, setSavedIds] = useState(() => {
    const session = getSession()
    return session ? getSaved(session.id) : []
  })
  const [notifications, setNotifications] = useState(() => {
    const session = getSession()
    return session ? getNotifications(session.id) : []
  })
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

  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (user) return undefined
    const seen = sessionStorage.getItem('kamol-auth-seen') === '1'
    if (seen) return undefined
    const timer = window.setTimeout(() => {
      setAuthMode('register')
      setAuthOpen(true)
    }, 700)
    return () => window.clearTimeout(timer)
  }, [user])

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

  useEffect(() => {
    saveCart(cartItems)
  }, [cartItems])

  useEffect(() => {
    if (!user) return
    saveSaved(user.id, savedIds)
  }, [savedIds, user])

  useEffect(() => {
    if (!user) return
    saveNotifications(user.id, notifications)
  }, [notifications, user])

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

  const hydrateUserData = useCallback((nextUser) => {
    const safe = withRole(nextUser)
    setUser(safe)
    saveSession(safe)
    if (safe) {
      setSavedIds(getSaved(safe.id))
      setNotifications(getNotifications(safe.id))
    } else {
      setSavedIds([])
      setNotifications([])
    }
  }, [])

  useEffect(() => {
    let alive = true
    ensureOwnerAccount().then(() => {
      if (!alive) return
      const session = getSession()
      if (!session) return
      const fresh = getUsers().find((item) => item.id === session.id)
      if (fresh) hydrateUserData(withRole(fresh))
    })
    return () => {
      alive = false
    }
  }, [hydrateUserData])

  useEffect(() => {
    saveCustomProjects(customProjects)
  }, [customProjects])

  const register = useCallback(async ({ firstName, lastName, phone, login, password }) => {
    const cleanLogin = login.trim().toLowerCase()
    if (cleanLogin === OWNER_LOGIN) {
      return { ok: false, error: 'exists' }
    }
    if (!firstName.trim() || !lastName.trim() || !phone.trim() || !cleanLogin || password.length < 4) {
      return { ok: false, error: 'validation' }
    }

    const users = getUsers()
    if (users.some((item) => item.login === cleanLogin)) {
      return { ok: false, error: 'exists' }
    }

    const passwordHash = await hashPassword(password)
    const nextUser = {
      id: `u-${Date.now()}`,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      phone: phone.trim(),
      login: cleanLogin,
      passwordHash,
      provider: 'local',
      role: 'user',
      createdAt: new Date().toISOString(),
    }

    saveUsers([...users, nextUser])
    hydrateUserData(nextUser)
    const notes = pushNotification(nextUser.id, {
      title: 'Welcome',
      body: 'Hisobingiz yaratildi. Loyihalarni saqlashingiz va buyurtma berishingiz mumkin.',
    })
    setNotifications(notes)
    closeAuth()
    showToast(translate(locale, 'toast.registered'))
    return { ok: true }
  }, [closeAuth, hydrateUserData, locale, showToast])

  const login = useCallback(async ({ login: loginValue, password }) => {
    const cleanLogin = loginValue.trim().toLowerCase()
    if (!cleanLogin || !password) return { ok: false, error: 'validation' }

    const users = getUsers()
    const found = users.find((item) => item.login === cleanLogin)
    if (!found || found.provider === 'google') {
      return { ok: false, error: 'invalid' }
    }

    const passwordHash = await hashPassword(password)
    if (found.passwordHash !== passwordHash) {
      return { ok: false, error: 'invalid' }
    }

    hydrateUserData(found)
    closeAuth()
    showToast(translate(locale, 'toast.loggedIn'))
    return { ok: true }
  }, [closeAuth, hydrateUserData, locale, showToast])

  const loginWithGoogle = useCallback(async () => {
    const { signInWithGoogleAccount } = await import('../lib/googleAuth')
    const result = await signInWithGoogleAccount()
    if (!result.ok) return result

    const { profile } = result
    const users = getUsers()
    const loginKey = profile.email.toLowerCase()
    let googleUser = users.find(
      (item) => item.provider === 'google' && (item.googleId === profile.id || item.login === loginKey),
    )

    if (!googleUser) {
      googleUser = {
        id: `g-${profile.id}`,
        googleId: profile.id,
        firstName: profile.firstName,
        lastName: profile.lastName,
        phone: '',
        login: loginKey,
        passwordHash: '',
        provider: 'google',
        role: 'user',
        picture: profile.picture || '',
        createdAt: new Date().toISOString(),
      }
      saveUsers([...users, googleUser])
    } else {
      googleUser = {
        ...googleUser,
        googleId: profile.id,
        firstName: profile.firstName || googleUser.firstName,
        lastName: profile.lastName || googleUser.lastName,
        picture: profile.picture || googleUser.picture || '',
        login: loginKey,
        role: 'user',
      }
      saveUsers(users.map((item) => (item.id === googleUser.id ? googleUser : item)))
    }

    hydrateUserData(googleUser)
    const notes = pushNotification(googleUser.id, {
      title: 'Google',
      body: `${googleUser.firstName}, Google orqali kirdingiz.`,
    })
    setNotifications(notes)
    closeAuth()
    showToast(translate(locale, 'toast.googleIn'))
    return { ok: true }
  }, [closeAuth, hydrateUserData, locale, showToast])

  const logout = useCallback(() => {
    hydrateUserData(null)
    setCartItems([])
    showToast(translate(locale, 'toast.loggedOut'))
  }, [hydrateUserData, locale, showToast])

  const updateProfile = useCallback((patch) => {
    if (!user) return { ok: false }
    const users = getUsers()
    const nextUsers = users.map((item) =>
      item.id === user.id
        ? {
            ...item,
            firstName: patch.firstName?.trim() || item.firstName,
            lastName: patch.lastName?.trim() || item.lastName,
            phone: patch.phone?.trim() ?? item.phone,
          }
        : item,
    )
    const nextUser = nextUsers.find((item) => item.id === user.id)
    saveUsers(nextUsers)
    hydrateUserData(nextUser)
    showToast(translate(locale, 'toast.profileSaved'))
    return { ok: true }
  }, [hydrateUserData, locale, showToast, user])

  const addToCart = useCallback((item) => {
    if (!user) {
      openAuth('login')
      showToast(translate(locale, 'toast.needAuth'), 'error')
      return false
    }
    setCartItems((items) => {
      const existing = items.find((entry) => entry.id === item.id)
      if (existing) {
        return items.map((entry) =>
          entry.id === item.id
            ? { ...entry, quantity: Math.min(99, entry.quantity + (item.quantity || 1)) }
            : entry,
        )
      }
      return [
        ...items,
        {
          id: item.id,
          name: item.name,
          price: item.price,
          quantity: item.quantity || 1,
          tone: item.tone || 'teal',
          meta: item.meta || '',
        },
      ]
    })
    showToast(translate(locale, 'toast.addedToCart'))
    return true
  }, [locale, openAuth, showToast, user])

  const updateQuantity = useCallback((id, next) => {
    setCartItems((items) =>
      items
        .map((item) =>
          item.id === id ? { ...item, quantity: Math.max(1, Math.min(99, next)) } : item,
        )
        .filter((item) => item.quantity > 0),
    )
  }, [])

  const removeItem = useCallback((id) => {
    setCartItems((items) => items.filter((item) => item.id !== id))
  }, [])

  const clearCart = useCallback(() => {
    setCartItems([])
  }, [])

  const checkout = useCallback(() => {
    if (!cartItems.length) return { ok: false, error: 'empty' }
    if (!user) {
      openAuth('login')
      return { ok: false, error: 'auth' }
    }

    const order = {
      id: `ord-${Date.now()}`,
      items: cartItems,
      total: cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
      createdAt: new Date().toISOString(),
      status: 'received',
    }
    const orders = [order, ...getOrders(user.id)].slice(0, 30)
    saveOrders(user.id, orders)
    const notes = pushNotification(user.id, {
      title: 'Buyurtma',
      body: `Buyurtma #${order.id.slice(-6)} qabul qilindi. Jami: $${order.total}`,
    })
    setNotifications(notes)
    setCartItems([])
    showToast(translate(locale, 'toast.checkout'))
    return { ok: true, order }
  }, [cartItems, locale, openAuth, showToast, user])

  const toggleSaved = useCallback((projectId) => {
    if (!user) {
      openAuth('login')
      return false
    }
    setSavedIds((ids) => {
      if (ids.includes(projectId)) {
        showToast(translate(locale, 'toast.unsaved'))
        return ids.filter((id) => id !== projectId)
      }
      showToast(translate(locale, 'toast.saved'))
      return [projectId, ...ids]
    })
    return true
  }, [locale, openAuth, showToast, user])

  const markNotificationsRead = useCallback(() => {
    setNotifications((list) => list.map((item) => ({ ...item, read: true })))
  }, [])

  const submitContact = useCallback((payload) => {
    const { name, email, phone, message } = payload
    if (!name.trim() || !email.trim() || !message.trim()) {
      return { ok: false, error: 'validation' }
    }
    const entry = {
      id: `msg-${Date.now()}`,
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      message: message.trim(),
      createdAt: new Date().toISOString(),
    }
    saveMessages([entry, ...getMessages()].slice(0, 50))
    if (user) {
      const notes = pushNotification(user.id, {
        title: 'Aloqa',
        body: 'Xabaringiz yuborildi. Tez orada bog‘lanamiz.',
      })
      setNotifications(notes)
    }
    showToast(translate(locale, 'toast.messageSent'))
    return { ok: true }
  }, [locale, showToast, user])

  const submitOrder = useCallback((payload) => {
    const area = Number(payload.area)
    if (!payload.name?.trim() || !payload.phone?.trim() || !area || area < 1) {
      return { ok: false, error: 'validation' }
    }
    if (!user) {
      openAuth('login')
      return { ok: false, error: 'auth' }
    }

    const price = Number(payload.pricePerMeter) * area
    const cartItem = {
      id: `service-${payload.service}-${payload.plan}-${area}-${Date.now()}`,
      name: `${payload.serviceLabel} · ${payload.planLabel} (${area} m²)`,
      price,
      quantity: 1,
      tone: payload.service === 'interior' ? 'blue' : payload.service === 'exterior' ? 'ember' : 'indigo',
      meta: payload.brief || '',
    }
    addToCart(cartItem)

    const order = {
      id: `svc-${Date.now()}`,
      type: 'service',
      ...payload,
      total: price,
      createdAt: new Date().toISOString(),
      status: 'draft',
    }
    saveOrders(user.id, [order, ...getOrders(user.id)].slice(0, 30))
    const notes = pushNotification(user.id, {
      title: 'Loyiha buyurtmasi',
      body: `${cartItem.name} savatga qo‘shildi.`,
    })
    setNotifications(notes)
    return { ok: true }
  }, [addToCart, openAuth, user])

  const isOwner = user?.role === 'owner'

  const projects = useMemo(
    () => [...customProjects, ...seedProjects],
    [customProjects],
  )

  const addProject = useCallback(async (payload) => {
    if (!isOwner) return { ok: false, error: 'forbidden' }
    const category = payload.category
    if (!['interior', 'exterior'].includes(category)) {
      return { ok: false, error: 'validation' }
    }
    const name = (payload.name || '').trim()
    const description = (payload.description || '').trim()
    const price = Number(payload.price)
    const areaSqm = Number(payload.areaSqm)
    if (!name || !description || !price || price < 1 || !areaSqm || areaSqm < 1) {
      return { ok: false, error: 'validation' }
    }

    const { putFile, compressImageFile, FILE_LIMITS } = await import('../lib/fileStore')
    const id = `custom-${Date.now()}`
    let coverImage = ''
    let imageFileId = ''
    let pdfFileId = ''
    let pdfName = ''
    let zipFileId = ''
    let zipName = ''
    let cadastreFileId = ''
    let cadastreName = ''

    try {
      if (payload.imageFile) {
        if (payload.imageFile.size > FILE_LIMITS.image) return { ok: false, error: 'image_size' }
        coverImage = await compressImageFile(payload.imageFile)
        imageFileId = `${id}-image`
        await putFile(imageFileId, {
          blob: payload.imageFile,
          name: payload.imageFile.name,
          mime: payload.imageFile.type,
        })
      }
      if (payload.pdfFile) {
        if (payload.pdfFile.size > FILE_LIMITS.pdf) return { ok: false, error: 'pdf_size' }
        if (payload.pdfFile.type !== 'application/pdf' && !payload.pdfFile.name.toLowerCase().endsWith('.pdf')) {
          return { ok: false, error: 'pdf_type' }
        }
        pdfFileId = `${id}-pdf`
        pdfName = payload.pdfFile.name
        await putFile(pdfFileId, {
          blob: payload.pdfFile,
          name: pdfName,
          mime: 'application/pdf',
        })
      }
      if (payload.zipFile) {
        if (payload.zipFile.size > FILE_LIMITS.zip) return { ok: false, error: 'zip_size' }
        const zipOk =
          payload.zipFile.type.includes('zip')
          || payload.zipFile.name.toLowerCase().endsWith('.zip')
        if (!zipOk) return { ok: false, error: 'zip_type' }
        zipFileId = `${id}-zip`
        zipName = payload.zipFile.name
        await putFile(zipFileId, {
          blob: payload.zipFile,
          name: zipName,
          mime: payload.zipFile.type || 'application/zip',
        })
      }
      if (payload.cadastreFile) {
        if (payload.cadastreFile.size > FILE_LIMITS.cadastre) return { ok: false, error: 'cadastre_size' }
        const nameLower = payload.cadastreFile.name.toLowerCase()
        const isPdf =
          payload.cadastreFile.type === 'application/pdf' || nameLower.endsWith('.pdf')
        const isImage =
          payload.cadastreFile.type.startsWith('image/')
          || /\.(jpe?g|png|webp|gif)$/i.test(nameLower)
        if (!isPdf && !isImage) return { ok: false, error: 'cadastre_type' }
        cadastreFileId = `${id}-cadastre`
        cadastreName = payload.cadastreFile.name
        await putFile(cadastreFileId, {
          blob: payload.cadastreFile,
          name: cadastreName,
          mime: payload.cadastreFile.type || (isPdf ? 'application/pdf' : 'image/jpeg'),
        })
      }
    } catch {
      return { ok: false, error: 'files' }
    }

    const project = {
      id,
      name,
      tagline: {
        uz: (payload.tagline || name).trim(),
        ru: (payload.tagline || name).trim(),
        en: (payload.tagline || name).trim(),
      },
      description: {
        uz: description,
        ru: description,
        en: description,
      },
      accent: ACCENT_BY_CATEGORY[category],
      tone: TONE_BY_CATEGORY[category],
      category,
      price,
      areaSqm,
      bedrooms: Math.max(0, Number(payload.bedrooms) || 0),
      bathrooms: Math.max(0, Number(payload.bathrooms) || 0),
      stories: Math.max(1, Number(payload.stories) || 1),
      widthM: Math.max(0, Number(payload.widthM) || 0),
      depthM: Math.max(0, Number(payload.depthM) || 0),
      garageCars: Math.max(0, Number(payload.garageCars) || 0),
      style: (payload.style || 'modern').trim(),
      coverImage,
      imageFileId,
      pdfFileId,
      pdfName,
      zipFileId,
      zipName,
      cadastreFileId,
      cadastreName,
      custom: true,
      createdAt: new Date().toISOString(),
    }
    setCustomProjects((list) => [project, ...list])
    showToast(translate(locale, 'toast.projectAdded'))
    return { ok: true, project }
  }, [isOwner, locale, showToast])

  const removeProject = useCallback(async (projectId) => {
    if (!isOwner) return { ok: false, error: 'forbidden' }
    const target = customProjects.find((item) => item.id === projectId)
    if (target) {
      const { deleteFile } = await import('../lib/fileStore')
      await Promise.all([
        deleteFile(target.imageFileId),
        deleteFile(target.pdfFileId),
        deleteFile(target.zipFileId),
        deleteFile(target.cadastreFileId),
      ])
    }
    setCustomProjects((list) => list.filter((item) => item.id !== projectId))
    showToast(translate(locale, 'toast.projectRemoved'))
    return { ok: true }
  }, [customProjects, isOwner, locale, showToast])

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
    const { downloadStoredFile } = await import('../lib/fileStore')
    const ok = await downloadStoredFile(fileId)
    if (!ok) showToast(translate(locale, 'projects.noFile'), 'error')
    return ok
  }, [locale, showToast])

  const listUsers = useCallback(() => {
    if (!isOwner) return []
    return getUsers()
      .filter((item) => item.role !== 'owner' && item.login !== OWNER_LOGIN)
      .map((item) => ({
        id: item.id,
        login: item.login,
        firstName: item.firstName,
        lastName: item.lastName,
        phone: item.phone,
        provider: item.provider,
      }))
  }, [isOwner])

  const getThread = useCallback((userId) => {
    if (!userId) return []
    return getChatThread(userId)
  }, [])

  const sendChat = useCallback((text, targetUserId) => {
    const body = (text || '').trim()
    if (!body || !user) return { ok: false, error: 'validation' }

    const owner = getUsers().find((item) => item.login === OWNER_LOGIN || item.role === 'owner')
    if (!owner) return { ok: false, error: 'owner' }

    const threadUserId = isOwner ? targetUserId : user.id
    if (!threadUserId) return { ok: false, error: 'validation' }
    if (isOwner && threadUserId === user.id) return { ok: false, error: 'validation' }

    appendChatMessage(threadUserId, {
      fromId: user.id,
      fromRole: isOwner ? 'owner' : 'user',
      fromName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.login,
      text: body,
      read: false,
    })

    const recipientId = isOwner ? threadUserId : owner.id
    pushNotification(recipientId, {
      title: isOwner ? 'Owner xabari' : 'Yangi chat',
      body: body.slice(0, 80),
    })
    if (recipientId === user.id) {
      setNotifications(getNotifications(user.id))
    }

    setChatTick((n) => n + 1)
    return { ok: true }
  }, [isOwner, user])

  const openChatThread = useCallback((userId) => {
    if (!userId || !user) return []
    const role = isOwner ? 'owner' : 'user'
    const thread = markChatRead(userId, role)
    setChatTick((n) => n + 1)
    return thread
  }, [isOwner, user])

  const unreadChatCount = useMemo(() => {
    if (!user) return 0
    const chats = getChats()
    if (isOwner) {
      return Object.values(chats).reduce(
        (sum, thread) => sum + thread.filter((m) => m.fromRole !== 'owner' && !m.read).length,
        0,
      )
    }
    return (chats[user.id] || []).filter((m) => m.fromRole === 'owner' && !m.read).length
  }, [chatTick, isOwner, user])

  const ownerStats = useMemo(() => {
    if (!isOwner) return null
    const ordersMap = getAllOrders()
    const orderCount = Object.values(ordersMap).reduce((sum, list) => sum + list.length, 0)
    return {
      users: getUsers().filter((item) => item.login !== OWNER_LOGIN).length,
      projects: projects.length,
      customProjects: customProjects.length,
      orders: orderCount,
      contactMessages: getMessages().length,
    }
  }, [customProjects.length, isOwner, projects.length])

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
