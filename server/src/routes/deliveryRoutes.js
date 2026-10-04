import { Router } from 'express'
import { checkDeliveryPincode } from '../controllers/deliveryController.js'

const router = Router()

router.get('/pincode/:pincode', checkDeliveryPincode)

export default router