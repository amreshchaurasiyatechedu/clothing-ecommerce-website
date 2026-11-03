import { createHash, randomBytes } from 'node:crypto'
import jwt from 'jsonwebtoken'
import AuthSession from '../models/AuthSession.js'
import { AuthError } from '../auth/AuthError.js'

export const ACCESS_TOKEN_TTL = '15m'
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000
export const REFRESH_COOKIE = 'refreshToken'

export function hashRefreshToken(token) {
  return createHash('sha256').update(token).digest('hex')
}

export function refreshCookieOptions() {
  const production = process.env.NODE_ENV === 'production'
  const sameSite = process.env.REFRESH_COOKIE_SAME_SITE || (production ? 'none' : 'lax')
  if (!['strict', 'lax', 'none'].includes(sameSite)) {
    throw new AuthError('REFRESH_COOKIE_SAME_SITE must be strict, lax, or none.', 503)
  }
  return {
    httpOnly: true,
    secure: production || sameSite === 'none',
    sameSite,
    path: '/api/v1/auth',
    maxAge: REFRESH_TOKEN_TTL_MS,
  }
}

export function clearRefreshCookie(response) {
  const { maxAge: _maxAge, ...options } = refreshCookieOptions()
  response.clearCookie(REFRESH_COOKIE, options)
}

export async function issueTokens(user, response) {
  const secret = process.env.JWT_SECRET
  if (!secret || secret.length < 32) throw new AuthError('JWT_SECRET must contain at least 32 characters.', 503)

  const refreshToken = randomBytes(48).toString('base64url')
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS)
  const session = await AuthSession.create({
    user: user._id,
    refreshTokenHash: hashRefreshToken(refreshToken),
    expiresAt,
  })
  const accessToken = jwt.sign({
    ver: user.tokenVersion ?? 0,
    sid: String(session._id),
  }, secret, {
    algorithm: 'HS256',
    subject: String(user._id),
    expiresIn: ACCESS_TOKEN_TTL,
  })

  response.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions())
  return { accessToken, user: user.toJSON() }
}