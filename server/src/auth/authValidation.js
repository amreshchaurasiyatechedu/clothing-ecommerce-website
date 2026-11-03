import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import { AuthError } from './AuthError.js'

export function normalizeChannel(value) {
  if (value !== 'email' && value !== 'phone') throw new AuthError('channel must be email or phone.')
  return value
}

export function normalizeIdentifier(channel, value) {
  if (typeof value !== 'string') throw new AuthError('A valid email address or phone number is required.')
  const identifier = value.trim()

  if (channel === 'email') {
    const email = identifier.toLowerCase()
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new AuthError('Enter a valid email address.')
    }
    return email
  }

  if (!/^\+[1-9]\d{7,14}$/.test(identifier)) {
    throw new AuthError('Enter a phone number in international E.164 format, such as +14155550123.')
  }
  return identifier
}

export function validatePassword(value) {
  if (typeof value !== 'string' || value.length < 12 || value.length > 128) {
    throw new AuthError('Password must be between 12 and 128 characters.')
  }
  return value
}

export function validateLoginPassword(value) {
  if (typeof value !== 'string' || value.length < 1 || value.length > 128) {
    throw new AuthError('Enter your password (maximum 128 characters).')
  }
  return value
}

export function validateRegistrationDetails(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new AuthError('Registration details must be an object.')
  }
  const unsupportedFields = Object.keys(input).filter((field) => !['email', 'password'].includes(field))
  if (unsupportedFields.length) {
    throw new AuthError(`Registration accepts only email and password; unsupported fields: ${unsupportedFields.join(', ')}.`)
  }

  return {
    email: normalizeIdentifier('email', input.email),
    password: validatePassword(input.password),
  }
}

export function createOtp() {
  return String(randomInt(0, 1_000_000)).padStart(6, '0')
}

export function hashOtp(code, identifier, purpose) {
  const secret = process.env.OTP_PEPPER || process.env.JWT_SECRET
  if (!secret) throw new AuthError('OTP signing is not configured.', 503)
  return createHmac('sha256', secret)
    .update(`${purpose}:${identifier}:${code}`)
    .digest('hex')
}

export function safeHashEquals(first, second) {
  if (typeof first !== 'string' || typeof second !== 'string' || first.length !== second.length) return false
  return timingSafeEqual(Buffer.from(first), Buffer.from(second))
}