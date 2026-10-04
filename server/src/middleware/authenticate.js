import jwt from 'jsonwebtoken'
import AuthSession from '../models/AuthSession.js'
import User from '../models/User.js'

export async function authenticate(request, response, next) {
  const authorization = request.get('authorization') || ''
  const [scheme, token] = authorization.split(' ')
  if (scheme !== 'Bearer' || !token) return response.status(401).json({ error: 'Authentication is required.' })

  let claims
  try {
    claims = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] })
  } catch {
    return response.status(401).json({ error: 'Authentication is required.' })
  }

  if (typeof claims.sub !== 'string' || typeof claims.sid !== 'string' || !Number.isInteger(claims.ver)) {
    return response.status(401).json({ error: 'Authentication is required.' })
  }

  const [user, session] = await Promise.all([
    User.findById(claims.sub).select('+tokenVersion'),
    AuthSession.findOne({ _id: claims.sid, user: claims.sub, revokedAt: null, expiresAt: { $gt: new Date() } }).select('_id'),
  ])
  if (!user || !session || user.tokenVersion !== claims.ver) {
    return response.status(401).json({ error: 'Authentication is required.' })
  }

  request.user = user.toJSON()
  request.user.id = String(user._id)
  return next()
}

export function requireAdmin(request, response, next) {
  if (request.user?.role !== 'admin') return response.status(403).json({ error: 'Administrator access is required.' })
  return next()
}