import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import test from 'node:test'
import Cart from '../src/models/Cart.js'
import { calculateCartSummary, CartError, getVariantStock, mergeCartItems, validateQuantity, validateVariant } from '../src/cart/cartLogic.js'

const sampleProduct = {
  sizes: ['S', 'M', 'L'],
  colors: ['Olive', 'Navy'],
  stock: 3,
  isAvailable: true,
  variantInventory: [
    { size: 'S', color: 'Olive', stock: 1 }, { size: 'S', color: 'Navy', stock: 0 },
    { size: 'M', color: 'Olive', stock: 1 }, { size: 'M', color: 'Navy', stock: 0 },
    { size: 'L', color: 'Olive', stock: 1 }, { size: 'L', color: 'Navy', stock: 0 },
  ],
}

test('cart validation uses product availability while validating variants and positive quantities', () => {
  assert.doesNotThrow(() => validateVariant(sampleProduct, 'M', 'Olive'))
  assert.equal(validateQuantity(300, null), 300)
  assert.throws(() => validateVariant(sampleProduct, 'XXL', 'Olive'), CartError)
  assert.throws(() => validateVariant(sampleProduct, 'M', 'Black'), CartError)
  assert.throws(() => validateQuantity(1.5, sampleProduct.stock), /positive whole number/)
  assert.throws(() => validateVariant({
    ...sampleProduct,
    isAvailable: false,
  }, 'M', 'Olive'), (error) => error.statusCode === 409 && /unavailable/.test(error.message))
})

test('legacy stock records do not restrict products using product-level availability', () => {
  assert.equal(getVariantStock(sampleProduct, 'S', 'Olive'), 1)
  assert.equal(getVariantStock(sampleProduct, 'S', 'Navy'), 0)
  assert.equal(getVariantStock({ ...sampleProduct, variantInventory: [] }, 'M', 'Olive'), null)
  assert.doesNotThrow(() => validateVariant({ ...sampleProduct, variantInventory: [] }, 'M', 'Olive'))
})

test('partial variant records do not disable product-level availability', () => {
  const partiallyVerified = {
    ...sampleProduct,
    variantInventory: sampleProduct.variantInventory.map((variant, index) => (
      index === 1 ? { ...variant, stock: null } : variant
    )),
  }
  assert.equal(getVariantStock(partiallyVerified, 'S', 'Olive'), 1)
  assert.doesNotThrow(() => validateVariant(partiallyVerified, 'S', 'Olive'))
  assert.equal(getVariantStock(partiallyVerified, 'S', 'Navy'), null)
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

test('guest cart migration merges matching variants and validates availability', () => {
  const product = {
    productId: 'shirt',
    sizes: ['S', 'M'],
    colors: ['Olive'],
    stock: 4,
    isAvailable: true,
    variantInventory: [
      { size: 'S', color: 'Olive', stock: 1 },
      { size: 'M', color: 'Olive', stock: 3 },
    ],
  }
  const productsById = new Map([['shirt', product]])
  const merged = mergeCartItems(
    [{ productId: 'shirt', size: 'M', color: 'Olive', quantity: 1 }],
    [{ productId: 'shirt', size: 'M', color: 'Olive', quantity: 2 }],
    productsById,
  )
  assert.deepEqual(merged, [{ productId: 'shirt', size: 'M', color: 'Olive', quantity: 3 }])
  assert.deepEqual(mergeCartItems([], [
    { productId: 'shirt', size: 'M', color: 'Olive', quantity: 5 },
  ], productsById), [{ productId: 'shirt', size: 'M', color: 'Olive', quantity: 5 }])
  assert.throws(() => mergeCartItems([], [
    { productId: 'shirt', size: 'M', color: 'Olive', quantity: 1 },
  ], new Map([['shirt', { ...product, isAvailable: false }]])), (error) => error.statusCode === 409)
  assert.throws(() => mergeCartItems([], [
    { productId: 'shirt', size: 'XL', color: 'Olive', quantity: 1 },
  ], productsById), CartError)
  assert.throws(() => mergeCartItems([], [
    { productId: 'shirt', size: 'M', color: 'Olive', quantity: 1, unitPrice: 1 },
  ], productsById), CartError)
})

test('cart is unique per user and stores product variants with integer quantity', () => {
  assert.equal(Cart.schema.path('user').options.unique, true)
  assert.ok(Cart.schema.path('items.productId'))
  assert.ok(Cart.schema.path('items.size'))
  assert.ok(Cart.schema.path('items.color'))
  assert.ok(Cart.schema.path('items.quantity'))
  assert.ok(Cart.schema.path('lastGuestCartMigrationId'))
  assert.ok(Cart.schema.path('items').schema.path('_id'))
  assert.ok(mongoose.Types.ObjectId)
})