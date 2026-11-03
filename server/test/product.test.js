import assert from 'node:assert/strict'
import test from 'node:test'
import Product from '../src/models/Product.js'
import { buildProductQuery, buildProductSort, parseCategorySlug, parsePagination, ProductQueryError } from '../src/products/productQuery.js'
import { createBundledProductDocuments, createBundledProductUpserts } from '../src/products/bundledProductImport.js'
import {
  readBundledProductNameCorrections,
  readBundledProductNameManualReviewIds,
} from '../src/scripts/importBundledProducts.js'
import { buildProductCategoryAudit, productCategoryCorrections, productCategoryManualReview } from '../src/products/productCategoryCorrections.js'

test('maps bundled catalogue data to stable product documents with unknown stock at zero', () => {
  const [product] = createBundledProductDocuments([{
    id: 'stable-shirt-id',
    name: 'Cotton Shirt',
    description: 'A cotton shirt.',
    category: 'Shirts',
    subcategory: 'Casual Shirts',
    material: 'Cotton',
    fit: 'Regular Fit',
    brand: 'YaariFits',
    price: 800,
    compareAt: 1000,
    images: ['/clothing-images/shirt.jpg', '/clothing-images/shirt-back.jpg'],
    sizes: ['S', 'M'],
    colors: ['Blue'],
    swatchColors: ['#123456'],
    colorFilters: ['Blue', 'Navy Blue'],
    fabricFilters: ['100% Cotton'],
    occasion: ['Casual'],
    occasionFilters: ['Casual', 'Daily Wear'],
    season: ['Summer'],
    isBestSeller: true,
    collectionSlugs: ['summer-edit'],
    stock: 29,
  }])

  assert.equal(product.productId, 'stable-shirt-id')
  assert.equal(product.name, 'Cotton Shirt')
  assert.equal(product.price, 1000)
  assert.equal(product.discountPrice, 800)
  assert.equal(product.stock, 0)
  assert.deepEqual(product.images, ['/clothing-images/shirt.jpg', '/clothing-images/shirt-back.jpg'])
  assert.deepEqual(product.sizes, ['S', 'M'])
  assert.deepEqual(product.colors, ['Blue'])
  assert.deepEqual(product.swatchColors, ['#123456'])
  assert.deepEqual(product.colorFilters, ['Blue', 'Navy Blue'])
  assert.deepEqual(product.fabricFilters, ['100% Cotton'])
  assert.deepEqual(product.occasionFilters, ['Casual', 'Daily Wear'])
  assert.deepEqual(product.collectionSlugs, ['summer-edit'])
})

test('rejects duplicate or incomplete bundled product records', () => {
  const product = { id: 'one', name: 'Name', description: 'Details', category: 'Shirts', price: 10 }
  assert.throws(() => createBundledProductDocuments([product, product]), /duplicate product ID/)
  assert.throws(() => createBundledProductDocuments([{ ...product, price: undefined }]), /valid price/)
})

test('builds insert-only product upserts so reruns cannot replace admin changes', () => {
  const [operation] = createBundledProductUpserts([{ productId: 'stable-id', name: 'Imported name', stock: 0 }])
  assert.deepEqual(operation.updateOne.filter, { productId: 'stable-id' })
  assert.deepEqual(operation.updateOne.update, { $setOnInsert: { productId: 'stable-id', name: 'Imported name', stock: 0 } })
  assert.equal(operation.updateOne.upsert, true)
})

test('bundled title corrections cover the reviewed catalogue and identify shared images', async () => {
  const [corrections, manualReviewIds] = await Promise.all([
    readBundledProductNameCorrections(),
    readBundledProductNameManualReviewIds(),
  ])
  const correctionIds = corrections.map(({ productId }) => productId)

  assert.equal(corrections.length, 171)
  assert.equal(new Set(correctionIds).size, corrections.length)
  assert.equal(corrections.filter(({ productId }) => productId.startsWith('mens-zip-')).length, 107)
  assert.ok(corrections.every(({ expectedName, name }) => expectedName && name))
  assert.equal(manualReviewIds.length, 44)
  assert.ok(manualReviewIds.includes('classic-sherwani'))
})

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
  assert.deepEqual(query.$and[0].$or, [
    { discountPrice: null, price: { $gte: 40, $lte: 150 } },
    { discountPrice: { $gte: 40, $lte: 150 } },
  ])
  assert.deepEqual(query.rating, { $gte: 4 })
})

test('category matching keeps Shirts and T-Shirts separate alongside other filters', () => {
  const shirts = buildProductQuery({ category: 'Shirts', minPrice: '500', maxPrice: '2000', size: 'M' })
  const tShirts = buildProductQuery({ category: 'T-Shirts', minPrice: '500', maxPrice: '2000', size: 'M' })

  assert.equal(shirts.category.test('Shirts'), true)
  assert.equal(shirts.category.test('T-Shirts'), false)
  assert.equal(tShirts.category.test('T-Shirts'), true)
  assert.equal(tShirts.category.test('Shirts'), false)
  assert.deepEqual(shirts.$and[0].$or, [
    { discountPrice: null, price: { $gte: 500, $lte: 2000 } },
    { discountPrice: { $gte: 500, $lte: 2000 } },
  ])
  assert.equal(shirts.sizes.$in[0].test('M'), true)
  assert.equal(parseCategorySlug('T-Shirts'), 't-shirts')
  assert.throws(() => parseCategorySlug('shirts?'), ProductQueryError)
})

test('category audit corrects evidenced product types and leaves conflicts for manual review', () => {
  const audit = buildProductCategoryAudit([
    { productId: 'mens-zip-002', name: 'Pink Casual Shirt', category: 'T-Shirts', subcategory: 'Basic T-Shirts' },
    { productId: 'mens-zip-020', name: 'Sand Hoodie', category: 'T-Shirts', subcategory: 'Oversized T-Shirts' },
    { productId: 'mens-zip-074', name: 'Taupe Crewneck Sweater', category: 'T-Shirts', subcategory: 'Basic T-Shirts' },
    { productId: 'suede-loafers', name: 'Black Hooded Jacket', category: 'Shoes', subcategory: 'Loafers' },
    { productId: 'mens-zip-011', name: 'Taupe Polo Shirt', category: 'T-Shirts', subcategory: 'Polo T-Shirts' },
  ])

  assert.deepEqual(audit.changes.map(({ productId, after }) => [productId, after.category]), [
    ['mens-zip-002', 'Shirts'],
    ['mens-zip-020', 'Hoodies & Sweatshirts'],
  ])
  assert.equal(audit.manualReview.length, 2)
  assert.equal(audit.unchanged.length, 1)
  assert.equal(productCategoryCorrections['suede-loafers'], undefined)
  assert.ok(productCategoryManualReview['suede-loafers'])
})

test('escapes search terms and supports an exact price filter', () => {
  const query = buildProductQuery({ q: 'linen.*', price: '99' })
  assert.equal(query.$or[0].name.source, 'linen\\.\\*')
  assert.deepEqual(query.$and[0].$or, [
    { discountPrice: null, price: { $eq: 99 } },
    { discountPrice: { $eq: 99 } },
  ])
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
    'images', 'sizes', 'colors', 'variantInventory', 'swatchColors', 'colorFilters', 'fabricFilters', 'occasionFilters', 'stock', 'gender', 'sku', 'barcode', 'rating', 'reviewCount', 'tags', 'isFeatured', 'isBestSeller', 'isNewArrival', 'isTrending', 'isOnSale', 'isClearance', 'isAvailable', 'collectionSlugs', 'isVisible', 'isArchived', 'createdAt', 'updatedAt',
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
  assert.equal(product.isVisible, true)
  assert.equal(product.isArchived, false)
  assert.equal(product.isAvailable, false)
})

test('variant inventory requires a complete size/color matrix and derives total stock', async () => {
  const product = new Product({
    productId: 'variant-shirt',
    name: 'Variant Shirt',
    description: 'A shirt with size and color stock.',
    category: 'Shirts',
    brand: 'YaariFits',
    price: 800,
    sizes: ['S', 'M'],
    colors: ['Blue'],
    stock: 0,
    variantInventory: [
      { size: 'S', color: 'Blue', stock: 2 },
      { size: 'M', color: 'Blue', stock: 0 },
    ],
  })

  await product.validate()
  assert.equal(product.stock, 2)

  product.variantInventory = [{ size: 'S', color: 'Blue', stock: 2 }]
  await assert.rejects(product.validate(), /every size and color combination/)

  const untrackedAvailable = new Product({
    productId: 'untracked-shirt',
    name: 'Untracked Shirt',
    description: 'Inventory has not been counted by size and color.',
    category: 'Shirts',
    brand: 'YaariFits',
    price: 800,
    sizes: ['S'],
    colors: ['Blue'],
    stock: 2,
  })
  await assert.rejects(untrackedAvailable.validate(), /Set stock for every size and color combination/)
})

test('variant inventory can save explicit partial verification without making the product purchasable', async () => {
  const product = new Product({
    productId: 'partially-verified-shirt',
    name: 'Partially Verified Shirt',
    description: 'Some size and color counts are still unknown.',
    category: 'Shirts',
    brand: 'YaariFits',
    price: 800,
    sizes: ['S', 'M'],
    colors: ['Black', 'White'],
    variantInventory: [
      { size: 'S', color: 'Black', stock: 5 },
      { size: 'S', color: 'White', stock: null },
      { size: 'M', color: 'Black', stock: 0 },
      { size: 'M', color: 'White', stock: null },
    ],
  })

  await product.validate()
  assert.equal(product.stock, 5)
  assert.equal(product.variantInventory[1].stock, null)
  assert.equal(product.variantInventory[3].stock, null)

  product.variantInventory[0].stock = 1.5
  await assert.rejects(product.validate())
})

test('availability-only updates do not validate legacy variant inventory', async () => {
  const product = Product.hydrate({
    productId: 'legacy-shirt',
    name: 'Legacy Shirt',
    description: 'A product with legacy inventory metadata.',
    category: 'Shirts',
    brand: 'YaariFits',
    price: 800,
    stock: 0,
    sizes: ['S', 'M'],
    colors: ['Black', 'White'],
    variantInventory: [{ size: 'S', color: 'Black', stock: 2 }],
    isAvailable: false,
    isVisible: true,
    isArchived: false,
  })

  product.isAvailable = true
  await product.validate()
  assert.equal(product.isAvailable, true)
  assert.equal(product.stock, 0)
})

test('validates product IDs and bounded sizes, colors, and image uploads', async () => {
  const product = new Product({
    productId: 'not a valid id',
    name: 'Cotton Shirt',
    description: 'A cotton shirt.',
    category: 'Shirts',
    brand: 'YaariFits',
    price: 800,
    stock: 0,
    images: Array.from({ length: 9 }, (_, index) => `/uploads/products/${index}.jpg`),
    sizes: Array.from({ length: 21 }, (_, index) => `Size ${index}`),
    colors: Array.from({ length: 21 }, (_, index) => `Color ${index}`),
  })

  await assert.rejects(product.validate())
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