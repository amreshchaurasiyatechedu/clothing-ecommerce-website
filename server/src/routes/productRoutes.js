import { Router } from 'express'
import { createProduct, deleteProduct, getProduct, getProductRecommendations, getProducts, getRecommendationFeed, updateProduct } from '../controllers/productController.js'
import { createProductReview, deleteProductReview, getProductReviews, updateProductReview } from '../controllers/reviewController.js'
import { authenticate, requireAdmin } from '../middleware/authenticate.js'

const router = Router()

router.get('/search', getProducts)
router.get('/filter', getProducts)
router.get('/recommendations', getRecommendationFeed)
router.get('/', getProducts)
router.get('/:productId/recommendations', getProductRecommendations)
router.get('/:productId/reviews', getProductReviews)
router.post('/:productId/reviews', authenticate, createProductReview)
router.patch('/:productId/reviews/:reviewId', authenticate, updateProductReview)
router.delete('/:productId/reviews/:reviewId', authenticate, deleteProductReview)
router.get('/:productId', getProduct)
router.post('/', authenticate, requireAdmin, createProduct)
router.patch('/:productId', authenticate, requireAdmin, updateProduct)
router.delete('/:productId', authenticate, requireAdmin, deleteProduct)

export default router