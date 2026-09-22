const API_BASE = ''

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) }
  if (options.body && !(options.body instanceof FormData)) {
    headers['content-type'] = 'application/json'
  }

  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    ...options,
    headers,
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
  me: () => request('/api/auth/me'),
  register: (body) => request('/api/auth/register', { method: 'POST', body }),
  login: (body) => request('/api/auth/login', { method: 'POST', body }),
  loginGoogle: (accessToken) =>
    request('/api/auth/google', { method: 'POST', body: { accessToken } }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  updateProfile: (body) => request('/api/users/me', { method: 'PATCH', body }),

  projects: () => request('/api/projects'),
  createProject: (formData) => request('/api/projects', { method: 'POST', body: formData }),
  deleteProject: (id) => request(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getSaved: () => request('/api/saved'),
  saveProject: (id) => request(`/api/saved/${encodeURIComponent(id)}`, { method: 'POST' }),
  unsaveProject: (id) =>
    request(`/api/saved/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getCart: () => request('/api/cart'),
  putCart: (items) => request('/api/cart', { method: 'PUT', body: { items } }),
  checkout: () => request('/api/checkout', { method: 'POST' }),
  submitServiceOrder: (payload) =>
    request('/api/orders/service', { method: 'POST', body: payload }),

  getNotifications: () => request('/api/notifications'),
  readNotifications: () => request('/api/notifications/read-all', { method: 'POST' }),

  contact: (body) => request('/api/contact', { method: 'POST', body }),

  getChat: (userId) => request(`/api/chat/${encodeURIComponent(userId)}`),
  sendChat: (body) => request('/api/chat', { method: 'POST', body }),
  chatUnread: () => request('/api/chat/unread-count'),

  adminUsers: () => request('/api/admin/users'),
  adminStats: () => request('/api/admin/stats'),
}

export function fileDownloadUrl(fileId) {
  return `/api/files/${encodeURIComponent(fileId)}`
}
