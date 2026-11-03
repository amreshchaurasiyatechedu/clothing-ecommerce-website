import assert from 'node:assert/strict'
import test from 'node:test'
import { getColorSwatch, getOverallStock, getProductAvailabilityStatus, getVariantStock, isVariantOptionOutOfStock, isVariantPurchasable } from '../src/lib/inventory.js'

const partialProduct = {
  sizes: ['S', 'M'],
  colors: ['Black', 'White'],
  stock: 2,
  isAvailable: true,
  variantInventory: [
    { size: 'S', color: 'Black', stock: 2 },
    { size: 'S', color: 'White', stock: 0 },
    { size: 'M', color: 'Black', stock: null },
    { size: 'M', color: 'White', stock: 0 },
  ],
}

test('legacy stock lookup does not control product-level availability', () => {
  assert.equal(getVariantStock(partialProduct, 'S', 'Black'), 2)
  assert.equal(getVariantStock(partialProduct, 'S', 'White'), 0)
  assert.equal(getVariantStock(partialProduct, 'M', 'Black'), null)
  assert.equal(getOverallStock(partialProduct), null)
  assert.equal(isVariantPurchasable(partialProduct, 'S', 'Black'), true)
})

test('all configured size and color options remain selectable independently of stock records', () => {
  assert.equal(isVariantOptionOutOfStock(partialProduct, 'color', 'White'), false)
  assert.equal(isVariantOptionOutOfStock(partialProduct, 'color', 'Black'), false)
  assert.equal(isVariantOptionOutOfStock(partialProduct, 'size', 'M'), false)
})

test('available products accept positive quantities while unavailable products cannot be purchased', () => {
  const completeProduct = {
    ...partialProduct,
    stock: 3,
    variantInventory: partialProduct.variantInventory.map((variant) => ({
      ...variant,
      stock: variant.stock ?? 1,
    })),
  }
  assert.equal(getOverallStock(completeProduct), 3)
  assert.equal(isVariantPurchasable(completeProduct, 'S', 'Black', 2), true)
  assert.equal(isVariantPurchasable(completeProduct, 'S', 'Black', 300), true)
  assert.equal(isVariantPurchasable({ ...completeProduct, isAvailable: false }, 'S', 'Black', 1), false)
  assert.equal(isVariantPurchasable({ ...completeProduct, isAvailable: null }, 'S', 'Black', 1), false)
  assert.equal(isVariantPurchasable(completeProduct, '', ''), false)
})

test('availability distinguishes explicit unavailable products from products needing admin review', () => {
  const product = { sizes: ['M'], colors: ['Black'] }

  assert.equal(getProductAvailabilityStatus({ ...product, isAvailable: true }), 'available')
  assert.equal(getProductAvailabilityStatus({ ...product, isAvailable: false }), 'unavailable')
  assert.equal(getProductAvailabilityStatus(product), 'unavailable')
  assert.equal(getProductAvailabilityStatus({ ...product, isAvailable: null }), 'unavailable')
})

test('product-level availability allows supported variants despite legacy inventory metadata', () => {
  const product = {
    sizes: ['S', 'M'],
    colors: ['Black', 'White'],
    stock: 0,
    isAvailable: true,
    variantInventory: [{ size: 'S', color: 'Black', stock: null }],
  }

  assert.equal(isVariantPurchasable(product, 'M', 'White'), true)
  assert.equal(isVariantPurchasable(product, 'XL', 'White'), false)
  assert.equal(isVariantPurchasable({ ...product, isAvailable: false }, 'M', 'White'), false)
})

test('available products remain purchasable with zero or unknown quantity records', () => {
  const product = {
    sizes: ['M'],
    colors: ['Royal Blue'],
    stock: 0,
    isAvailable: true,
    variantInventory: [{ size: 'M', color: 'Royal Blue', stock: null }],
  }

  assert.equal(isVariantPurchasable(product, 'M', 'Royal Blue'), true)
  assert.equal(isVariantPurchasable({ ...product, variantInventory: [] }, 'M', 'Royal Blue'), true)
})

test('products without configured options and one-size products use shared purchase validation', () => {
  assert.equal(isVariantPurchasable({ sizes: [], colors: [], isAvailable: true }, '', ''), true)
  assert.equal(isVariantPurchasable({ sizes: ['One size'], colors: [], isAvailable: true }, 'One size', ''), true)
  assert.equal(isVariantPurchasable({ sizes: ['One size'], colors: [], isAvailable: true }, '', ''), false)
  assert.equal(isVariantPurchasable({ sizes: [], colors: ['Navy'], isAvailable: true }, '', 'Navy'), true)
})

test('color swatches use the named product color rather than unrelated fallback palette values', () => {
  assert.equal(getColorSwatch('Royal Blue'), '#315b9a')
  assert.equal(getColorSwatch('Sand'), '#d6c3a2')
  assert.equal(getColorSwatch('Forest Green'), '#355b43')
  assert.equal(getColorSwatch('Unlisted shade'), '#777777')
})
