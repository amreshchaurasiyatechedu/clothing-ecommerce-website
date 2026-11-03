import { Router } from 'express'
import { adminIdentity } from '../controllers/authController.js'
import { createAdminBrand, deleteAdminBrand, getAdminBrands, updateAdminBrand } from '../controllers/brandController.js'
import {
	createAdminCategory,
	createAdminSubcategory,
	deleteAdminCategory,
	deleteAdminSubcategory,
	getCategoryManagerData,
	updateAdminCategory,
	updateAdminSubcategory,
} from '../controllers/categoryController.js'
import {
	createAdminCoupon,
	deleteAdminCoupon,
	deleteAdminReview,
	getAdminAnalytics,
	getAdminCoupons,
	getAdminCustomers,
	getAdminOrders,
	getAdminOverview,
	getAdminReviews,
	getAdminSettings,
	updateAdminReview,
	updateAdminCoupon,
	updateAdminSettings,
} from '../controllers/adminController.js'
import { updateOrderStatus } from '../controllers/orderController.js'
import { createProductImageUploads, getAdminProducts, makeAllActiveProductsAvailable } from '../controllers/productController.js'
import { authenticate, requireAdmin } from '../middleware/authenticate.js'
import { uploadProductImages } from '../middleware/productImageUpload.js'

const router = Router()

router.get('/me', authenticate, requireAdmin, adminIdentity)
router.use(authenticate, requireAdmin)
router.get('/products', getAdminProducts)
router.patch('/products/availability/all', makeAllActiveProductsAvailable)
router.post('/products/images', uploadProductImages, createProductImageUploads)
router.get('/overview', getAdminOverview)
router.get('/analytics', getAdminAnalytics)
router.get('/orders', getAdminOrders)
router.patch('/orders/:orderNumber/status', updateOrderStatus)
router.get('/customers', getAdminCustomers)
router.get('/categories', getCategoryManagerData)
router.post('/categories', createAdminCategory)
router.patch('/categories/:categoryId', updateAdminCategory)
router.delete('/categories/:categoryId', deleteAdminCategory)
router.post('/categories/:categoryId/subcategories', createAdminSubcategory)
router.patch('/categories/:categoryId/subcategories/:subcategoryId', updateAdminSubcategory)
router.delete('/categories/:categoryId/subcategories/:subcategoryId', deleteAdminSubcategory)
router.get('/brands', getAdminBrands)
router.post('/brands', createAdminBrand)
router.patch('/brands/:brandId', updateAdminBrand)
router.delete('/brands/:brandId', deleteAdminBrand)
router.get('/reviews', getAdminReviews)
router.patch('/reviews/:productId/:reviewId', updateAdminReview)
router.delete('/reviews/:productId/:reviewId', deleteAdminReview)
router.get('/coupons', getAdminCoupons)
router.post('/coupons', createAdminCoupon)
router.patch('/coupons/:couponId', updateAdminCoupon)
router.delete('/coupons/:couponId', deleteAdminCoupon)
router.get('/settings', getAdminSettings)
router.patch('/settings', updateAdminSettings)

export default router