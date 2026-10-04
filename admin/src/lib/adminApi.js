const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1').replace(/\/$/, '')
const API_ORIGIN = new URL(API_BASE_URL, window.location.origin).origin

let accessToken = null
let refreshInFlight = null

export class AdminApiError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'AdminApiError'
    this.status = status
  }
}

async function send(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { Accept: 'application/json' }
  const isFormData = body instanceof FormData
  if (body !== undefined && !isFormData) headers['Content-Type'] = 'application/json'
  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method, headers, credentials: 'include',
    ...(body !== undefined ? { body: isFormData ? body : JSON.stringify(body) } : {}),
  })
  const payload = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) throw new AdminApiError(payload?.error || 'The request could not be completed.', response.status)
  return payload
}

async function refreshAccessToken() {
  if (!refreshInFlight) {
    refreshInFlight = send('/auth/refresh', { method: 'POST', auth: false })
      .then((payload) => { accessToken = payload.accessToken; return payload })
      .finally(() => { refreshInFlight = null })
  }
  return refreshInFlight
}

export async function apiRequest(path, options = {}) {
  try { return await send(path, options) } catch (error) {
    if (error.status !== 401 || !accessToken || options.auth === false || path === '/auth/refresh') throw error
    await refreshAccessToken()
    return send(path, options)
  }
}

async function verifyAdmin() {
  const result = await apiRequest('/admin/me')
  return result.user
}

export async function loginAdmin(credentials) {
  const session = await send('/auth/login', { method: 'POST', body: credentials, auth: false })
  accessToken = session.accessToken
  try { return await verifyAdmin() } catch (error) {
    accessToken = null
    if (error.status === 403) {
      await send('/auth/logout', { method: 'POST', auth: false }).catch(() => {})
      throw new AdminApiError('This account does not have administrator access.', 403)
    }
    throw error
  }
}

export async function restoreAdminSession() {
  try {
    await refreshAccessToken()
    return await verifyAdmin()
  } catch (error) {
    accessToken = null
    if (error.status === 403) await send('/auth/logout', { method: 'POST', auth: false }).catch(() => {})
    return null
  }
}

export async function logoutAdmin() {
  try { await apiRequest('/auth/logout', { method: 'POST' }) } finally { accessToken = null }
}

export async function uploadAdminProductImages(files) {
  const body = new FormData()
  for (const file of files) body.append('images', file)
  const result = await apiRequest('/admin/products/images', { method: 'POST', body })
  return result.data.map((imagePath) => new URL(imagePath, API_ORIGIN).href)
}