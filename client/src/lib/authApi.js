import { resolveApiBaseUrl } from './apiBaseUrl.js'

const API_BASE_URL = resolveApiBaseUrl(import.meta.env.VITE_API_URL, window.location.origin)
const API_REQUEST_TIMEOUT_MS = 15_000

export function apiAssetUrl(path) {
  if (!path) return ''
  if (/^https?:\/\//i.test(path)) return path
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

  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(), API_REQUEST_TIMEOUT_MS)
  let response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      credentials: 'include',
      signal: controller.signal,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    })
  } catch (error) {
    window.clearTimeout(timeoutId)
    if (error.name === 'AbortError') {
      throw new ApiError('The store API did not respond within 15 seconds. Check that the backend and MongoDB are running, then retry.', 504)
    }
    throw new ApiError('Could not reach the store API. Check VITE_API_URL, that the backend is running, and that the frontend origin is allowed by API CORS.', 0)
  }
  try {
    let payload = null
    if (response.status !== 204) {
      try {
        payload = await response.json()
      } catch {
        if (controller.signal.aborted) {
          throw new ApiError('The store API did not respond within 15 seconds. Check that the backend and MongoDB are running, then retry.', 504)
        }
        if (response.ok) throw new ApiError('The store API returned an invalid response. Please retry.', 502)
      }
    }
    if (!response.ok) throw new ApiError(payload?.error || 'The request could not be completed.', response.status)
    return payload
  } finally {
    window.clearTimeout(timeoutId)
  }
}

function setAccessToken(payload) {
  if (typeof payload?.accessToken !== 'string' || !payload.accessToken || typeof payload.user?.id !== 'string') {
    accessToken = null
    throw new ApiError('The API returned an invalid sign-in session.', 502)
  }
  accessToken = payload.accessToken
  return payload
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
  } catch (error) {
    if (error.status === 401) return null
    throw error
  }
}

export async function login(credentials) {
  return setAccessToken(await send('/auth/login', { method: 'POST', body: credentials, auth: false }))
}

export async function register(details) {
  return setAccessToken(await send('/auth/register', { method: 'POST', body: details, auth: false }))
}

export function requestOtp(details) {
  return send('/auth/otp/request', { method: 'POST', body: details, auth: false })
}

export function requestPhoneVerification(phone) {
  return apiRequest('/users/me/phone/request', { method: 'POST', body: { phone } })
}

export function verifyProfilePhone(phone, code) {
  return apiRequest('/users/me/phone/verify', { method: 'POST', body: { phone, code } })
}

export async function verifyLoginOtp(details) {
  return setAccessToken(await send('/auth/otp/verify', { method: 'POST', body: details, auth: false }))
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