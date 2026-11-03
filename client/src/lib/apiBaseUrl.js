const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1'])
const DEFAULT_API_BASE_URL = 'http://localhost:5000/api/v1'

export function resolveApiBaseUrl(configuredApiUrl, pageOrigin) {
  const apiUrl = new URL(configuredApiUrl || DEFAULT_API_BASE_URL)
  const pageUrl = new URL(pageOrigin)

  if (LOCAL_HOSTS.has(pageUrl.hostname) && LOCAL_HOSTS.has(apiUrl.hostname)) {
    apiUrl.hostname = pageUrl.hostname
  }

  return apiUrl.href.replace(/\/$/, '')
}
