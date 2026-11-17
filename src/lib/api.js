const API_BASE = ''

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) }
  if (options.body && !(options.body instanceof FormData)) {
    headers['content-type'] = 'application/json'
  }

  const timeout = AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined
  let res
  try {
    res = await fetch(`${API_BASE}${path}`, {
      credentials: 'include',
      ...options,
      headers,
      signal: options.signal || timeout,
      body:
        options.body && !(options.body instanceof FormData) && typeof options.body !== 'string'
          ? JSON.stringify(options.body)
          : options.body,
    })
  } catch {
    const err = new Error('service_unavailable')
    err.code = 'service_unavailable'
    throw err
  }

  const contentType = res.headers.get('content-type') || ''
  const data = contentType.includes('application/json') ? await res.json() : null

  if (!res.ok) {
    const code = data?.error || (res.status >= 500 ? 'service_unavailable' : 'request_failed')
    const err = new Error(code)
    err.status = res.status
    err.code = code
    err.data = data
    throw err
  }
  return data
}

export const api = {
  boot: () => request('/api/boot'),
  devCatalogProjects: () => request('/__dev/catalog/projects'),
  config: () => request('/api/config'),
  me: () => request('/api/auth/me'),
  registerStart: (body) => request('/api/auth/register/start', { method: 'POST', body }),
  registerComplete: (body) => request('/api/auth/register/complete', { method: 'POST', body }),
  startPasswordReset: (body) =>
    request('/api/auth/password/reset/start', { method: 'POST', body }),
  completePasswordReset: (body) =>
    request('/api/auth/password/reset/complete', { method: 'POST', body }),
  sendSmsCode: (body) => request('/api/auth/sms/send', { method: 'POST', body }),
  login: (body) => request('/api/auth/login', { method: 'POST', body }),
  startPhoneLogin: (body) => request('/api/auth/login/phone/start', { method: 'POST', body }),
  loginPhone: (body) => request('/api/auth/login/phone', { method: 'POST', body }),
  loginGoogle: (accessToken, locale, country) =>
    request('/api/auth/google', { method: 'POST', body: { accessToken, locale, country } }),
  sendEmailCode: (locale, force = false) =>
    request('/api/auth/email/send', { method: 'POST', body: { locale, force } }),
  verifyEmailCode: (code) =>
    request('/api/auth/email/verify', { method: 'POST', body: { code } }),
  setPassword: (password) =>
    request('/api/auth/password', { method: 'POST', body: { password } }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  updateProfile: (body) => request('/api/users/me', { method: 'PATCH', body }),
  changePassword: (body) => request('/api/users/me/password', { method: 'POST', body }),

  projects: () => request('/api/projects'),
  project: (id) => request(`/api/projects/${encodeURIComponent(id)}`),
  projectBundle: (id) =>
    fetch(`/api/projects/${encodeURIComponent(id)}/bundle`, { credentials: 'include' }),
  social: () => request('/api/social'),
  socialInteractions: (mediaId) =>
    request(`/api/social/media/${encodeURIComponent(mediaId)}/interactions`),
  likeSocialMedia: (mediaId) =>
    request(`/api/social/media/${encodeURIComponent(mediaId)}/like`, { method: 'POST' }),
  commentSocialMedia: (mediaId, text) =>
    request(`/api/social/media/${encodeURIComponent(mediaId)}/comments`, {
      method: 'POST',
      body: { text },
    }),
  likeProject: (id) => request(`/api/projects/${encodeURIComponent(id)}/like`, { method: 'POST' }),
  deleteSocialMedia: (id) =>
    request(`/api/social/media/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  createProject: (body, requestId) =>
    request('/api/projects', {
      method: 'POST',
      body: { ...body, requestId },
    }),
  deleteProject: (id) => request(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  updateProject: (id, body) =>
    request(`/api/projects/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
  deleteProjectFile: (projectId, fileId) =>
    request(
      `/api/projects/${encodeURIComponent(projectId)}/files/${encodeURIComponent(fileId)}`,
      { method: 'DELETE' },
    ),
  updateProjectFileVisibility: (projectId, fileId, showBeforePurchase) =>
    request(
      `/api/projects/${encodeURIComponent(projectId)}/files/${encodeURIComponent(fileId)}/visibility`,
      { method: 'PATCH', body: { showBeforePurchase } },
    ),
  reorderProjectGallery: (projectId, fileIds) =>
    request(`/api/projects/${encodeURIComponent(projectId)}/gallery-order`, {
      method: 'PATCH',
      body: { fileIds },
    }),

  getSaved: () => request('/api/saved'),
  saveProject: (id) => request(`/api/saved/${encodeURIComponent(id)}`, { method: 'POST' }),
  unsaveProject: (id) =>
    request(`/api/saved/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getCart: () => request('/api/cart'),
  putCart: (items) => request('/api/cart', { method: 'PUT', body: { items } }),
  checkoutPaynet: () => request('/api/checkout/paynet', { method: 'POST' }),
  checkoutClick: () => request('/api/checkout/click', { method: 'POST' }),
  checkoutTelegram: () => request('/api/checkout/telegram', { method: 'POST' }),
  getTelegramRequests: () => request('/api/checkout/telegram/requests'),
  claimTelegramPayment: (orderId, file) => {
    const path = `/api/checkout/telegram/${encodeURIComponent(orderId)}/paid`
    if (!file) return request(path, { method: 'POST' })
    const form = new FormData()
    form.append('file', file)
    const signal = AbortSignal.timeout ? AbortSignal.timeout(120000) : undefined
    return request(path, { method: 'POST', body: form, signal })
  },
  cancelTelegramRequest: (orderId) =>
    request(`/api/checkout/telegram/${encodeURIComponent(orderId)}/cancel`, { method: 'POST' }),
  ownerTelegramRequests: (status = 'open') =>
    request(`/api/owner/telegram-requests?status=${encodeURIComponent(status)}`),
  ownerTelegramAction: (orderId, action) =>
    request(`/api/owner/telegram-requests/${encodeURIComponent(orderId)}/${action}`, { method: 'POST' }),
  checkoutLemon: () => request('/api/checkout/lemonsqueezy', { method: 'POST' }),
  confirmCheckout: (orderId) =>
    request('/api/checkout/confirm', { method: 'POST', body: { orderId } }),
  checkoutStripe: () => request('/api/checkout/stripe', { method: 'POST' }),
  getPurchases: () => request('/api/purchases'),
  submitServiceOrder: (payload) =>
    request('/api/orders/service', { method: 'POST', body: payload }),

  getNotifications: () => request('/api/notifications'),
  readNotifications: () => request('/api/notifications/read-all', { method: 'POST' }),

  contact: (body) => request('/api/contact', { method: 'POST', body }),

  getChat: (userId) => request(`/api/chat/${encodeURIComponent(userId)}`),
  sendChat: (body, file) => {
    if (file) {
      const form = new FormData()
      if (body?.text) form.append('text', body.text)
      if (body?.targetUserId) form.append('targetUserId', body.targetUserId)
      form.append('file', file)
      const signal = AbortSignal.timeout ? AbortSignal.timeout(120000) : undefined
      return request('/api/chat', { method: 'POST', body: form, signal })
    }
    return request('/api/chat', { method: 'POST', body })
  },
  editChatMessage: (messageId, body) =>
    request(`/api/chat/messages/${encodeURIComponent(messageId)}`, { method: 'PATCH', body }),
  deleteChatMessage: (messageId) =>
    request(`/api/chat/messages/${encodeURIComponent(messageId)}`, { method: 'DELETE' }),
  reactChatMessage: (messageId, emoji) =>
    request(`/api/chat/messages/${encodeURIComponent(messageId)}/reactions`, {
      method: 'POST',
      body: { emoji },
    }),
  chatUnread: () => request('/api/chat/unread-count'),

  adminUsers: () => request('/api/admin/users'),
  grantProject: (userId, projectId) =>
    request(`/api/admin/users/${encodeURIComponent(userId)}/projects`, {
      method: 'POST',
      body: { projectId },
    }),
  revokeProject: (userId, projectId) =>
    request(
      `/api/admin/users/${encodeURIComponent(userId)}/projects/${encodeURIComponent(projectId)}`,
      { method: 'DELETE' },
    ),
  adminStats: () => request('/api/admin/stats'),
}

export function fileDownloadUrl(fileId) {
  return `/api/files/${encodeURIComponent(fileId)}`
}

export function filePreviewUrl(fileId) {
  return `/api/files/${encodeURIComponent(fileId)}?inline=1`
}
