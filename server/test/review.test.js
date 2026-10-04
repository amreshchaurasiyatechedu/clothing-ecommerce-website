import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import test from 'node:test'
import Product from '../src/models/Product.js'
import { buildQualifyingPurchaseQuery, validateReviewPayload } from '../src/controllers/reviewController.js'

test('review payloads require an integer 1-5 rating and written comment', () => {
  assert.deepEqual(validateReviewPayload({ rating: 5, comment: '  Great fit.  ' }), { rating: 5, comment: 'Great fit.' })
  for (const rating of [0, 6, 3.5, '5']) assert.throws(() => validateReviewPayload({ rating, comment: 'Review' }), /whole number from 1 to 5/)
  assert.throws(() => validateReviewPayload({ rating: 4, comment: '   ' }), /Comment is required/)
  assert.throws(() => validateReviewPayload({ rating: 4, comment: 'Review', userId: 'forged' }), /Unsupported review fields/)
})

test('qualifying purchases require a paid order or delivered COD order and exclude returned orders', () => {
  assert.deepEqual(buildQualifyingPurchaseQuery('user-1', 'product-1'), {
    user: 'user-1',
    'items.productId': 'product-1',
    status: { $nin: ['cancelled', 'returned', 'refunded'] },
    $or: [{ paymentStatus: 'paid' }, { paymentMethod: 'cod', status: 'delivered' }],
  })
})

test('embedded reviews store ownership but omit user IDs from product JSON', async () => {
  const userId = new mongoose.Types.ObjectId()
  const product = new Product({
    name: 'Review Test Shirt', description: 'A reviewable shirt.', category: 'Shirts', brand: 'Common Form',
    price: 100, stock: 2, reviews: [{ userId, reviewerName: 'Customer', rating: 4, comment: 'Good.', isApproved: false }],
  })
  await product.validate()
  const reviewSchema = Product.schema.path('reviews').schema
  assert.equal(reviewSchema.path('userId').options.ref, 'User')
  assert.equal(product.toJSON().reviews[0].userId, undefined)
  assert.equal(product.toJSON().reviews[0].isApproved, false)
})