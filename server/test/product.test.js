import assert from 'node:assert/strict'
import test from 'node:test'
import Product from '../src/models/Product.js'
import { buildProductQuery, buildProductSort, parsePagination, ProductQueryError } from '../src/products/productQuery.js'

test('builds category, style, fabric, occasion, season, fit, size, color, brand, price, and rating filters', () => {
  const query = buildProductQuery({
    category: 'shirts',
    subcategory: 'Linen Shirts',
    material: 'Linen-cotton',
    occasion: 'Office, Wedding',
    season: 'Summer',
    fit: 'Slim Fit,Relaxed Fit',
    size: 'M, L',
    color: 'Olive',
    brand: 'Common Form',
    minPrice: '40',
    maxPrice: '150',
    rating: '4',
  })

  assert.equal(query.category.test('SHIRTS'), true)
  assert.equal(query.subcategory.test('linen shirts'), true)
  assert.equal(query.material.test('LINEN-COTTON'), true)
  assert.equal(query.occasion.$in.length, 2)
  assert.equal(query.season.$in[0].test('summer'), true)
  assert.equal(query.fit.$in.length, 2)
  assert.equal(query.fit.$in[0].test('slim fit'), true)
  assert.equal(query.brand.test('common form'), true)
  assert.equal(query.sizes.$in.length, 2)
  assert.equal(query.sizes.$in[0].test('m'), true)
  assert.equal(query.colors.$in[0].test('OLIVE'), true)
  assert.deepEqual(query.price, { $gte: 40, $lte: 150 })
  assert.deepEqual(query.rating, { $gte: 4 })
})

test('escapes search terms and supports an exact price filter', () => {
  const query = buildProductQuery({ q: 'linen.*', price: '99' })
  assert.equal(query.$or[0].name.source, 'linen\\.\\*')
  assert.deepEqual(query.price, { $eq: 99 })
})

test('sorts only by supported fields and validates pagination', () => {
  assert.deepEqual(buildProductSort('price', 'asc'), { price: 1 })
  assert.deepEqual(buildProductSort(undefined, undefined), { createdAt: -1 })
  assert.deepEqual(parsePagination({ page: '2', limit: '12' }), { page: 2, limit: 12 })
  assert.throws(() => buildProductSort('stock', 'desc'), ProductQueryError)
  assert.throws(() => parsePagination({ limit: '101' }), ProductQueryError)
})

test('rejects invalid price ranges and ratings', () => {
  assert.throws(() => buildProductQuery({ minPrice: '200', maxPrice: '100' }), /minPrice cannot be greater/)
  assert.throws(() => buildProductQuery({ rating: '6' }), /rating must be a number/)
})

test('schema includes requested fields, timestamps, and generated product ids', async () => {
  const requiredFields = [
    'productId', 'name', 'description', 'category', 'subcategory', 'fabric', 'material', 'fit', 'occasion', 'season', 'brand', 'price', 'discountPrice', 'discountPercentage',
    'images', 'sizes', 'colors', 'stock', 'gender', 'sku', 'barcode', 'rating', 'reviewCount', 'tags', 'isFeatured', 'isBestSeller', 'isNewArrival', 'isTrending', 'isOnSale', 'createdAt', 'updatedAt',
  ]
  for (const field of requiredFields) assert.ok(Product.schema.path(field), `Missing schema field: ${field}`)
  assert.deepEqual(Product.schema.path('fit').enumValues, ['Slim Fit', 'Regular Fit', 'Relaxed Fit', 'Oversized Fit', 'Loose Fit', 'Skinny Fit', 'Straight Fit', 'Tapered Fit', 'Wide Fit'])
  assert.equal(Product.schema.options.timestamps, true)

  const product = new Product({
    name: 'Relaxed Oxford Shirt',
    description: 'Cotton oxford shirt.',
    category: 'Shirts',
    brand: 'Common Form',
    price: 80,
    discountPrice: 70,
    stock: 5,
  })
  await product.validate()
  assert.equal(product.productId, 'relaxed-oxford-shirt')
  assert.equal(product.fit, 'Regular Fit')
})

test('rejects a discount price that is not below the regular price', async () => {
  const product = new Product({
    name: 'Field Jacket',
    description: 'Canvas field jacket.',
    category: 'Outerwear',
    brand: 'Common Form',
    price: 100,
    discountPrice: 100,
    stock: 2,
  })
  await assert.rejects(product.validate(), /Discount price must be lower/)
})

test('rejects product fits outside the supported fit system', async () => {
  const product = new Product({
    name: 'Unclassified Shirt',
    description: 'Cotton shirt.',
    category: 'Shirts',
    brand: 'Common Form',
    price: 80,
    stock: 5,
    fit: 'Athletic',
  })
  await assert.rejects(product.validate())
})

test('derives discount percentage and approved review count while syncing fabric compatibility', async () => {
  const product = new Product({
    name: 'Linen Shirt', description: 'A breathable shirt.', category: 'Shirts', brand: 'Common Form',
    price: 2000, discountPrice: 1500, fabric: 'Linen', stock: 5,
    reviews: [{ rating: 5, isApproved: true }, { rating: 2, isApproved: false }],
  })
  await product.validate()
  assert.equal(product.discountPercentage, 25)
  assert.equal(product.reviewCount, 1)
  assert.equal(product.material, 'Linen')
  assert.equal(product.gender, 'Men')
})