import { getAllowedOrigins } from '../config/origins.js'

export function isTrustedOrigin(origin) {
  return typeof origin === 'string' && getAllowedOrigins().includes(origin)
}

export function requireTrustedOrigin(request, response, next) {
  if (!isTrustedOrigin(request.get('origin'))) {
    return response.status(403).json({ error: 'A trusted origin is required for this session request.' })
  }
  return next()
}