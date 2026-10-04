const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1').replace(/\/$/, '')

export function apiAssetUrl(path) {
  if (!path) return ''
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  if (normalizedPath.startsWith('/uploads/products/')) return `${new URL(API_BASE_URL).origin}${normalizedPath}`
  if (normalizedPath.startsWith('/clothing-images/')) return `${import.meta.env.BASE_URL}${normalizedPath.slice(1)}`
  return ''
}

let accessToken = null
let refreshInFlight = null

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function send(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    credentials: 'include',
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })
  const payload = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) throw new ApiError(payload?.error || 'The request could not be completed.', response.status)
  return payload
}

async function refreshAccessToken() {
  if (!refreshInFlight) {
    refreshInFlight = send('/auth/refresh', { method: 'POST', auth: false })
      .then((payload) => {
        accessToken = payload.accessToken
        return payload
      })
      .finally(() => { refreshInFlight = null })
  }
  return refreshInFlight
}

export async function apiRequest(path, options = {}) {
  try {
    return await send(path, options)
  } catch (error) {
    if (error.status !== 401 || !accessToken || options.auth === false || path === '/auth/refresh') throw error
    await refreshAccessToken()
    return send(path, options)
  }
}

export async function restoreSession() {
  try {
    return await refreshAccessToken()
  } catch {
    accessToken = null
    return null
  }
}

export async function login(credentials) {
  const payload = await send('/auth/login', { method: 'POST', body: credentials, auth: false })
  accessToken = payload.accessToken
  return payload
}

export async function register(details) {
  const payload = await send('/auth/register', { method: 'POST', body: details, auth: false })
  accessToken = payload.accessToken
  return payload
}

export function requestOtp(details) {
  return send('/auth/otp/request', { method: 'POST', body: details, auth: false })
}

export async function verifyLoginOtp(details) {
  const payload = await send('/auth/otp/verify', { method: 'POST', body: details, auth: false })
  accessToken = payload.accessToken
  return payload
}

export function requestPasswordReset(details) {
  return send('/auth/forgot-password', { method: 'POST', body: details, auth: false })
}

export function resetPassword(details) {
  return send('/auth/reset-password', { method: 'POST', body: details, auth: false })
}

export async function logout() {
  try {
    await send('/auth/logout', { method: 'POST' })
  } finally {
    accessToken = null
  }
}