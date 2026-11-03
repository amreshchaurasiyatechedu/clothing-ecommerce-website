const DEFAULT_CLIENT_ORIGINS = 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174'

export function getAllowedOrigins() {
  return (process.env.CLIENT_ORIGINS || DEFAULT_CLIENT_ORIGINS)
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}