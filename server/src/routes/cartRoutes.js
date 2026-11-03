import { Router } from 'express'
import { addCartItem, clearCart, getCart, mergeGuestCart, removeCartItem, updateCartItem } from '../controllers/cartController.js'
import { authenticate } from '../middleware/authenticate.js'

const router = Router()

router.use(authenticate)
router.get('/', getCart)
router.post('/merge-guest', mergeGuestCart)
router.post('/items', addCartItem)
router.patch('/items/:itemId', updateCartItem)
router.delete('/items/:itemId', removeCartItem)
router.delete('/', clearCart)

export default router