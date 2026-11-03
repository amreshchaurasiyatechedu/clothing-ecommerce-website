import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import {
  addAddress,
  addWishlistItem,
  changePassword,
  deleteAddress,
  getAddresses,
  getDashboard,
  getOrder,
  getOrders,
  getWishlist,
  requestPhoneVerification,
  removeWishlistItem,
  setDefaultAddress,
  updateAddress,
  updateProfile,
  verifyProfilePhone,
} from '../controllers/userController.js'
import { getMyProductReview } from '../controllers/reviewController.js'
import { authenticate } from '../middleware/authenticate.js'

const router = Router()
const phoneOtpRequestLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many phone verification requests. Try again later.' },
})
const phoneOtpVerifyLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many phone verification attempts. Try again later.' },
})

router.use(authenticate)
router.get('/me/dashboard', getDashboard)
router.patch('/me', updateProfile)
router.post('/me/phone/request', phoneOtpRequestLimit, requestPhoneVerification)
router.post('/me/phone/verify', phoneOtpVerifyLimit, verifyProfilePhone)
router.patch('/me/password', changePassword)
router.get('/me/addresses', getAddresses)
router.post('/me/addresses', addAddress)
router.patch('/me/addresses/:addressId', updateAddress)
router.patch('/me/addresses/:addressId/default', setDefaultAddress)
router.delete('/me/addresses/:addressId', deleteAddress)
router.get('/me/wishlist', getWishlist)
router.put('/me/wishlist/:productId', addWishlistItem)
router.delete('/me/wishlist/:productId', removeWishlistItem)
router.get('/me/orders', getOrders)
router.get('/me/orders/:orderNumber', getOrder)
router.get('/me/reviews/:productId', getMyProductReview)

export default router