import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import test from 'node:test'
import Cart from '../src/models/Cart.js'
import { calculateCartSummary, CartError, validateQuantity, validateVariant } from '../src/cart/cartLogic.js'

const sampleProduct = {
  sizes: ['S', 'M', 'L'],
  colors: ['Olive', 'Navy'],
  stock: 3,
}

test('cart validation accepts available variants and rejects unavailable or overstock selections', () => {
  assert.doesNotThrow(() => validateVariant(sampleProduct, 'M', 'Olive'))
  assert.equal(validateQuantity(3, sampleProduct.stock), 3)
  assert.throws(() => validateVariant(sampleProduct, 'XXL', 'Olive'), CartError)
  assert.throws(() => validateVariant(sampleProduct, 'M', 'Black'), CartError)
  assert.throws(() => validateQuantity(4, sampleProduct.stock), (error) => error.statusCode === 409)
  assert.throws(() => validateQuantity(1.5, sampleProduct.stock), /positive whole number/)
})

test('cart summary calculates discounts, delivery, and final total from server prices', () => {
  const summary = calculateCartSummary([
    { regularPrice: 100, unitPrice: 80, quantity: 1 },
    { regularPrice: 50, unitPrice: 50, quantity: 1 },
  ], { freeShippingThreshold: 150, deliveryCharge: 8 })
  assert.deepEqual(summary, { originalSubtotal: 150, subtotal: 130, discount: 20, deliveryCharge: 8, total: 138 })

  const freeDelivery = calculateCartSummary([{ regularPrice: 160, unitPrice: 150, quantity: 1 }], { freeShippingThreshold: 150, deliveryCharge: 8 })
  assert.deepEqual(freeDelivery, { originalSubtotal: 160, subtotal: 150, discount: 10, deliveryCharge: 0, total: 150 })
})

test('cart is unique per user and stores product variants with integer quantity', () => {
  assert.equal(Cart.schema.path('user').options.unique, true)
  assert.ok(Cart.schema.path('items.productId'))
  assert.ok(Cart.schema.path('items.size'))
  assert.ok(Cart.schema.path('items.color'))
  assert.ok(Cart.schema.path('items.quantity'))
  assert.ok(Cart.schema.path('items').schema.path('_id'))
  assert.ok(mongoose.Types.ObjectId)
})