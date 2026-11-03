import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import {
  currentUser,
  adminLogin,
  forgotPassword,
  login,
  logout,
  refreshSession,
  register,
  requestOtp,
  resetPassword,
  verifyLoginOtp,
} from '../controllers/authController.js'
import { authenticate } from '../middleware/authenticate.js'
import { requireTrustedOrigin } from '../middleware/requireTrustedOrigin.js'

const router = Router()

const fifteenMinutes = 15 * 60 * 1000

export function createAuthLimiter({ limit, windowMs = fifteenMinutes, message, skipSuccessfulRequests = false }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests,
    handler(request, response) {
      const resetTime = request.rateLimit?.resetTime?.getTime()
      const retryAfterSeconds = Math.max(1, Math.ceil(((resetTime ?? Date.now() + windowMs) - Date.now()) / 1000))
      response.set('Retry-After', String(retryAfterSeconds))
      response.status(429).json({
        error: `${message} Try again in about ${retryAfterSeconds} seconds.`,
        retryAfterSeconds,
      })
    },
  })
}

const otpRequestLimit = createAuthLimiter({
  limit: 5,
  message: 'Too many code requests.',
})
const otpVerifyLimit = createAuthLimiter({
  limit: 10,
  message: 'Too many code verification attempts.',
  skipSuccessfulRequests: true,
})
const registrationLimit = createAuthLimiter({
  limit: 10,
  message: 'Too many registration attempts.',
  skipSuccessfulRequests: true,
})
const loginLimit = createAuthLimiter({
  limit: 10,
  message: 'Too many login attempts.',
  skipSuccessfulRequests: true,
})
const adminLoginLimit = createAuthLimiter({
  limit: 10,
  message: 'Too many administrator login attempts.',
  skipSuccessfulRequests: true,
})
const passwordRequestLimit = createAuthLimiter({
  limit: 5,
  message: 'Too many password recovery requests.',
})
const passwordResetLimit = createAuthLimiter({
  limit: 10,
  message: 'Too many password reset attempts.',
  skipSuccessfulRequests: true,
})
const sessionLimit = createAuthLimiter({
  limit: 60,
  message: 'Too many session requests.',
})

router.post('/otp/request', otpRequestLimit, requestOtp)
router.post('/otp/verify', otpVerifyLimit, verifyLoginOtp)
router.post('/register', registrationLimit, register)
router.post('/login', loginLimit, login)
router.post('/admin/login', adminLoginLimit, adminLogin)
router.post('/logout', sessionLimit, requireTrustedOrigin, logout)
router.post('/refresh', sessionLimit, requireTrustedOrigin, refreshSession)
router.post('/forgot-password', passwordRequestLimit, forgotPassword)
router.post('/reset-password', passwordResetLimit, resetPassword)
router.get('/me', authenticate, currentUser)

export default router