import Order from '../models/Order.js'
import Product from '../models/Product.js'
import { asyncHandler } from '../utils/asyncHandler.js'

export class ReviewError extends Error {
  constructor(message, statusCode = 400) {
    super(message)
    this.name = 'ReviewError'
    this.statusCode = statusCode
  }
}

export function validateReviewPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ReviewError('Review must be a JSON object.')
  const unknownFields = Object.keys(body).filter((field) => !['rating', 'comment'].includes(field))
  if (unknownFields.length) throw new ReviewError(`Unsupported review fields: ${unknownFields.join(', ')}.`)
  if (!Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5) {
    throw new ReviewError('Rating must be a whole number from 1 to 5.')
  }
  if (typeof body.comment !== 'string' || !body.comment.trim() || body.comment.trim().length > 2000) {
    throw new ReviewError('Comment is required and must be 2000 characters or fewer.')
  }
  return { rating: body.rating, comment: body.comment.trim() }
}

export function buildQualifyingPurchaseQuery(userId, productId) {
  return {
    user: userId,
    'items.productId': productId,
    status: { $nin: ['cancelled', 'returned', 'refunded'] },
    $or: [
      { paymentStatus: 'paid' },
      { paymentMethod: 'cod', status: 'delivered' },
    ],
  }
}

function hasQualifyingPurchase(userId, productId) {
  return Order.exists(buildQualifyingPurchaseQuery(userId, productId))
}

function updateProductRating(product) {
  const approvedReviews = product.reviews.filter((review) => review.isApproved !== false)
  product.rating = approvedReviews.length
    ? Math.round((approvedReviews.reduce((sum, review) => sum + review.rating, 0) / approvedReviews.length) * 10) / 10
    : 0
}

function reviewResponse(review) {
  return {
    id: String(review._id),
    reviewerName: review.reviewerName || 'Customer',
    rating: review.rating,
    comment: review.comment,
    createdAt: review.createdAt,
    isApproved: review.isApproved,
  }
}

export const getProductReviews = asyncHandler(async (request, response) => {
  const product = await Product.findOne({ productId: request.params.productId }).select('rating reviews')
  if (!product) throw new ReviewError('Product not found.', 404)
  const reviews = product.reviews.filter((review) => review.isApproved !== false).sort((left, right) => right.createdAt - left.createdAt)
  return response.json({ data: {
    rating: product.rating,
    reviewCount: reviews.length,
    reviews: reviews.map(reviewResponse),
  } })
})

export const getMyProductReview = asyncHandler(async (request, response) => {
  const product = await Product.findOne({ productId: request.params.productId })
  if (!product) throw new ReviewError('Product not found.', 404)
  const [eligible, existingReview] = await Promise.all([
    hasQualifyingPurchase(request.user.id, product.productId),
    Promise.resolve(product.reviews.find((review) => String(review.userId) === request.user.id)),
  ])
  return response.json({ data: { eligible: Boolean(eligible), review: existingReview ? reviewResponse(existingReview) : null } })
})

export const createProductReview = asyncHandler(async (request, response) => {
  const payload = validateReviewPayload(request.body)
  const product = await Product.findOne({ productId: request.params.productId })
  if (!product) throw new ReviewError('Product not found.', 404)
  if (!await hasQualifyingPurchase(request.user.id, product.productId)) {
    throw new ReviewError('You can review this product after a qualifying purchase.', 403)
  }
  if (product.reviews.some((review) => String(review.userId) === request.user.id)) {
    throw new ReviewError('You already reviewed this product. Edit your existing review instead.', 409)
  }

  product.reviews.push({
    ...payload,
    userId: request.user.id,
    reviewerName: request.user.name,
    isApproved: false,
  })
  updateProductRating(product)
  await product.save()
  return response.status(201).json({ data: reviewResponse(product.reviews.at(-1)) })
})

export const updateProductReview = asyncHandler(async (request, response) => {
  const updates = validateReviewPayload(request.body)
  const product = await Product.findOne({ productId: request.params.productId })
  const review = product?.reviews.id(request.params.reviewId)
  if (!review || String(review.userId) !== request.user.id) throw new ReviewError('Review not found.', 404)

  review.rating = updates.rating
  review.comment = updates.comment
  review.isApproved = false
  updateProductRating(product)
  await product.save()
  return response.json({ data: reviewResponse(review) })
})

export const deleteProductReview = asyncHandler(async (request, response) => {
  const product = await Product.findOne({ productId: request.params.productId })
  const review = product?.reviews.id(request.params.reviewId)
  if (!review || String(review.userId) !== request.user.id) throw new ReviewError('Review not found.', 404)

  review.deleteOne()
  updateProductRating(product)
  await product.save()
  return response.status(204).end()
})