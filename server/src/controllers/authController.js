import AuthSession from '../models/AuthSession.js'
import User from '../models/User.js'
import { AuthError } from '../auth/AuthError.js'
import {
  normalizeChannel,
  normalizeIdentifier,
  validateLoginPassword,
  validatePassword,
  validateRegistrationDetails,
} from '../auth/authValidation.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { createOtpChallenge, verifyAndConsumeOtp } from '../services/otpService.js'
import { isLocalOtpConsoleEnabled, isOtpDeliveryConfigured } from '../services/otpDelivery.js'
import { sendPasswordResetEmail } from '../services/orderNotification.js'
import {
  clearRefreshCookie,
  hashRefreshToken,
  issueTokens,
  REFRESH_COOKIE,
  REFRESH_TOKEN_TTL_MS,
} from '../services/tokenService.js'

const OTP_PURPOSES = new Set(['login', 'reset-password'])

function normalizeCredentials(channel, identifier) {
  const normalizedChannel = normalizeChannel(channel)
  return { channel: normalizedChannel, identifier: normalizeIdentifier(normalizedChannel, identifier) }
}

function getLoginIdentity(value) {
  if (typeof value !== 'string') throw new AuthError('Enter your email address or phone number.')
  const channel = value.includes('@') ? 'email' : 'phone'
  return normalizeCredentials(channel, value)
}

async function findUser(channel, identifier) {
  return User.findOne({ [channel]: identifier }).select('+tokenVersion')
}

async function tryCreateAccountOtp(user, channel, identifier, purpose) {
  if (!user) return
  if (purpose === 'login' && !user[`${channel}Verified`]) return
  if (channel === 'phone' && !user.phoneVerified) return
  await createOtpChallenge({ channel, identifier, purpose })
}

export const requestOtp = asyncHandler(async (request, response) => {
  const { purpose } = request.body ?? {}
  if (!OTP_PURPOSES.has(purpose)) throw new AuthError('purpose must be login or reset-password.')
  const { channel, identifier } = normalizeCredentials(request.body.channel, request.body.identifier)
  if (!isOtpDeliveryConfigured(channel)) {
    const message = channel === 'email' ? 'Email verification is unavailable right now. Contact support or try again later.' : 'Phone verification is unavailable right now. Contact support or try again later.'
    throw new AuthError(message, 503)
  }

  const user = await findUser(channel, identifier)
  await tryCreateAccountOtp(user, channel, identifier, purpose)

  const message = isLocalOtpConsoleEnabled()
    ? 'Development mode: check the backend terminal for your verification code.'
    : 'If the details are eligible, a verification code has been sent.'
  response.status(202).json({ message })
})

export const register = asyncHandler(async (request, response) => {
  const details = validateRegistrationDetails(request.body ?? {})
  const existingUser = await User.findOne({ email: details.email }).select('_id')
  if (existingUser) throw new AuthError('An account already exists with those details. Please sign in or use different details.', 409)

  const user = await User.create({
    ...details,
    role: 'user',
    emailVerified: false,
  })
  const session = await issueTokens(user, response)
  response.status(201).json(session)
})

async function signIn(request, response, requiredRole) {
  const { channel, identifier } = getLoginIdentity(request.body?.identifier)
  const password = validateLoginPassword(request.body?.password)
  const user = await User.findOne({ [channel]: identifier }).select('+password +tokenVersion')
  const matches = user ? await user.comparePassword(password) : false
  if (!matches || user.role !== requiredRole) throw new AuthError('Invalid email or password.', 401)

  response.json(await issueTokens(user, response))
}

export const login = asyncHandler(async (request, response) => signIn(request, response, 'user'))

export const adminLogin = asyncHandler(async (request, response) => signIn(request, response, 'admin'))

export const verifyLoginOtp = asyncHandler(async (request, response) => {
  const { channel, identifier } = normalizeCredentials(request.body?.channel, request.body?.identifier)
  await verifyAndConsumeOtp({ channel, identifier, purpose: 'login', code: request.body?.code })
  const user = await findUser(channel, identifier)
  if (!user?.[`${channel}Verified`]) throw new AuthError('Invalid or expired verification code.', 401)

  response.json(await issueTokens(user, response))
})

export const forgotPassword = asyncHandler(async (request, response) => {
  const { channel, identifier } = normalizeCredentials(request.body?.channel, request.body?.identifier)
  if (!isOtpDeliveryConfigured(channel)) {
    const message = channel === 'email' ? 'Email password recovery is unavailable because email delivery is not configured.' : 'Phone password recovery is unavailable because phone delivery is not configured.'
    throw new AuthError(message, 503)
  }
  const user = await findUser(channel, identifier)
  await tryCreateAccountOtp(user, channel, identifier, 'reset-password')
  const message = isLocalOtpConsoleEnabled()
    ? 'If an account matches those details, check the backend terminal for a development reset code.'
    : 'If an account matches those details, a reset code has been sent.'
  response.status(202).json({ message })
})

export const resetPassword = asyncHandler(async (request, response) => {
  const { channel, identifier } = normalizeCredentials(request.body?.channel, request.body?.identifier)
  const password = validatePassword(request.body?.password)
  await verifyAndConsumeOtp({ channel, identifier, purpose: 'reset-password', code: request.body?.code })

  const user = await findUser(channel, identifier)
  if (!user) throw new AuthError('Invalid or expired verification code.', 401)
  user.password = password
  if (channel === 'email') user.emailVerified = true
  user.tokenVersion += 1
  await user.save()
  await AuthSession.updateMany({ user: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } })
  await sendPasswordResetEmail(user.email, user)

  response.json({ message: 'Password reset. Sign in with your new password.' })
})

export const refreshSession = asyncHandler(async (request, response) => {
  const refreshToken = request.cookies?.[REFRESH_COOKIE]
  if (!refreshToken) {
    throw new AuthError('Refresh session is not valid.', 401)
  }

  const oldSession = await AuthSession.findOneAndUpdate({
    refreshTokenHash: hashRefreshToken(refreshToken),
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  }, { $set: { revokedAt: new Date() } }, { new: true })

  if (!oldSession) {
    clearRefreshCookie(response)
    throw new AuthError('Refresh session is not valid.', 401)
  }
  const user = await User.findById(oldSession.user).select('+tokenVersion')
  if (!user) {
    clearRefreshCookie(response)
    throw new AuthError('Refresh session is not valid.', 401)
  }

  response.json(await issueTokens(user, response))
})

export const logout = asyncHandler(async (request, response) => {
  const refreshToken = request.cookies?.[REFRESH_COOKIE]
  if (refreshToken) {
    await AuthSession.updateOne(
      { refreshTokenHash: hashRefreshToken(refreshToken), revokedAt: null },
      { $set: { revokedAt: new Date() } },
    )
  }
  clearRefreshCookie(response)
  response.status(204).end()
})

export const currentUser = asyncHandler(async (request, response) => {
  response.json({ user: request.user })
})

export const adminIdentity = asyncHandler(async (request, response) => {
  response.json({ user: request.user, admin: true })
})