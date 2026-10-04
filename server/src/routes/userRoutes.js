import { Router } from 'express'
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
  removeWishlistItem,
  setDefaultAddress,
  updateAddress,
  updateProfile,
} from '../controllers/userController.js'
import { getMyProductReview } from '../controllers/reviewController.js'
import { authenticate } from '../middleware/authenticate.js'

const router = Router()

router.use(authenticate)
router.get('/me/dashboard', getDashboard)
router.patch('/me', updateProfile)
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