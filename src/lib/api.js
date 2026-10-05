const API_BASE = ''

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) }
  if (options.body && !(options.body instanceof FormData)) {
    headers['content-type'] = 'application/json'
  }

  const timeout = AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    ...options,
    headers,
    signal: options.signal || timeout,
    body:
      options.body && !(options.body instanceof FormData) && typeof options.body !== 'string'
        ? JSON.stringify(options.body)
        : options.body,
  })

  const contentType = res.headers.get('content-type') || ''
  const data = contentType.includes('application/json') ? await res.json() : null

  if (!res.ok) {
    const err = new Error(data?.error || 'request_failed')
    err.status = res.status
    err.code = data?.error || 'request_failed'
    err.data = data
    throw err
  }
  return data
}

export const api = {
  boot: () => request('/api/boot'),
  me: () => request('/api/auth/me'),
  register: (body) => request('/api/auth/register', { method: 'POST', body }),
  login: (body) => request('/api/auth/login', { method: 'POST', body }),
  loginGoogle: (accessToken) =>
    request('/api/auth/google', { method: 'POST', body: { accessToken } }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  updateProfile: (body) => request('/api/users/me', { method: 'PATCH', body }),
  changePassword: (body) => request('/api/users/me/password', { method: 'POST', body }),

  projects: () => request('/api/projects'),
  project: (id) => request(`/api/projects/${encodeURIComponent(id)}`),
  createProject: (body) => request('/api/projects', { method: 'POST', body }),
  deleteProject: (id) => request(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  updateProject: (id, body) =>
    request(`/api/projects/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
  deleteProjectFile: (projectId, fileId) =>
    request(
      `/api/projects/${encodeURIComponent(projectId)}/files/${encodeURIComponent(fileId)}`,
      { method: 'DELETE' },
    ),

  getSaved: () => request('/api/saved'),
  saveProject: (id) => request(`/api/saved/${encodeURIComponent(id)}`, { method: 'POST' }),
  unsaveProject: (id) =>
    request(`/api/saved/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getCart: () => request('/api/cart'),
  putCart: (items) => request('/api/cart', { method: 'PUT', body: { items } }),
  checkoutPaynet: () => request('/api/checkout/paynet', { method: 'POST' }),
  checkoutClick: () => request('/api/checkout/click', { method: 'POST' }),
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
  sendChat: (body) => request('/api/chat', { method: 'POST', body }),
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
