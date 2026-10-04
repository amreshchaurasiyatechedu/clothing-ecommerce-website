import { Router } from 'express'
import { cancelCheckoutOrder, createCheckoutOrder, verifyCheckoutPayment } from '../controllers/checkoutController.js'
import { authenticate } from '../middleware/authenticate.js'

const router = Router()

router.use(authenticate)
router.post('/orders', createCheckoutOrder)
router.post('/orders/:orderNumber/verify', verifyCheckoutPayment)
router.post('/orders/:orderNumber/cancel', cancelCheckoutOrder)

export default router