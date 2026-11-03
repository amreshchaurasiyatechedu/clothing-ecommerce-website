const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1').replace(/\/$/, '')
const API_ORIGIN = new URL(API_BASE_URL, window.location.origin).origin
const API_REQUEST_TIMEOUT_MS = 15_000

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
  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(), API_REQUEST_TIMEOUT_MS)
  let response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method, headers, credentials: 'include',
      signal: controller.signal,
      ...(body !== undefined ? { body: isFormData ? body : JSON.stringify(body) } : {}),
    })
  } catch (error) {
    window.clearTimeout(timeoutId)
    if (error.name === 'AbortError') {
      throw new AdminApiError('The admin API did not respond within 15 seconds. Check that the backend and MongoDB are running, then retry.', 504)
    }
    throw new AdminApiError('Could not reach the admin API. Check VITE_API_URL, API availability, and the API CORS origins.', 0)
  }
  try {
    const payload = response.status === 204 ? null : await response.json().catch(() => null)
    if (!response.ok) throw new AdminApiError(payload?.error || 'The request could not be completed.', response.status)
    return payload
  } finally {
    window.clearTimeout(timeoutId)
  }
}

function setAccessToken(payload) {
  if (typeof payload?.accessToken !== 'string' || !payload.accessToken || typeof payload.user?.id !== 'string') {
    accessToken = null
    throw new AdminApiError('The API returned an invalid sign-in session.', 502)
  }
  accessToken = payload.accessToken
  return payload
}

function notifyAdminSessionInvalid() {
  accessToken = null
  window.dispatchEvent(new Event('admin:session-expired'))
}

async function refreshAccessToken() {
  if (!refreshInFlight) {
    refreshInFlight = send('/auth/refresh', { method: 'POST', auth: false })
      .then(setAccessToken)
      .catch((error) => {
        if (error.status === 401) accessToken = null
        throw error
      })
      .finally(() => { refreshInFlight = null })
  }
  return refreshInFlight
}

export async function apiRequest(path, options = {}) {
  try { return await send(path, options) } catch (error) {
    if (error.status === 403 && accessToken && options.auth !== false) {
      notifyAdminSessionInvalid()
      throw error
    }
    if (error.status !== 401 || !accessToken || options.auth === false || path === '/auth/refresh') throw error
    try {
      await refreshAccessToken()
    } catch (refreshError) {
      if (refreshError.status === 401 || refreshError.status === 403) notifyAdminSessionInvalid()
      throw refreshError
    }
    try {
      return await send(path, options)
    } catch (retryError) {
      if (retryError.status === 401 || retryError.status === 403) notifyAdminSessionInvalid()
      throw retryError
    }
  }
}

async function verifyAdmin() {
  const result = await apiRequest('/admin/me')
  return result.user
}

export async function loginAdmin(credentials) {
  const session = await send('/auth/admin/login', { method: 'POST', body: credentials, auth: false })
  setAccessToken(session)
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
    if (error.status === 401 || error.status === 403) return null
    throw error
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