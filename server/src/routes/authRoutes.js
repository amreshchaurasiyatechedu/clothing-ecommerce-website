import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import {
  currentUser,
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

const generalAuthLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Try again later.' },
})

const otpRequestLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many code requests. Try again later.' },
})

router.post('/otp/request', otpRequestLimit, requestOtp)
router.post('/otp/verify', generalAuthLimit, verifyLoginOtp)
router.post('/register', generalAuthLimit, register)
router.post('/login', generalAuthLimit, login)
router.post('/logout', generalAuthLimit, requireTrustedOrigin, logout)
router.post('/refresh', generalAuthLimit, requireTrustedOrigin, refreshSession)
router.post('/forgot-password', generalAuthLimit, forgotPassword)
router.post('/reset-password', generalAuthLimit, resetPassword)
router.get('/me', authenticate, currentUser)

export default router