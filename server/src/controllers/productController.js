import Product from '../models/Product.js'
import Order from '../models/Order.js'
import Category from '../models/Category.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { buildProductQuery, buildProductSort, parseCategorySlug, parsePagination } from '../products/productQuery.js'

const createFields = new Set([
  'productId', 'name', 'description', 'category', 'subcategory', 'fabric', 'material', 'fit', 'occasion', 'season', 'brand', 'price', 'discountPrice',
  'images', 'sizes', 'colors', 'variantInventory', 'swatchColors', 'colorFilters', 'fabricFilters', 'occasionFilters', 'stock', 'gender', 'sku', 'barcode', 'tags', 'rating', 'reviews', 'isFeatured', 'isBestSeller', 'isNewArrival', 'isTrending', 'isOnSale', 'isClearance', 'isAvailable', 'collectionSlugs', 'isVisible',
])
const updateFields = new Set([...createFields, 'isArchived'].filter((field) => field !== 'productId' && field !== 'rating' && field !== 'reviews'))

function productPayload(body, allowedFields) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    const error = new Error('Request body must be a JSON object.')
    error.statusCode = 400
    throw error
  }

  const unknownFields = Object.keys(body).filter((field) => !allowedFields.has(field))
  if (unknownFields.length) {
    const error = new Error(`Unsupported product fields: ${unknownFields.join(', ')}.`)
    error.statusCode = 400
    throw error
  }
  if ('isAvailable' in body && typeof body.isAvailable !== 'boolean') {
    const error = new Error('isAvailable must be a boolean.')
    error.statusCode = 400
    throw error
  }
  return body
}

export const getProducts = asyncHandler(async (request, response) => {
  const { page, limit } = parsePagination(request.query)
  const sort = buildProductSort(request.query.sort, request.query.order)
  let query = request.query
  if (request.query.categorySlug !== undefined) {
    const categorySlug = parseCategorySlug(request.query.categorySlug)
    const category = await Category.findOne({ slug: categorySlug, isActive: true }).select('name').lean()
    if (!category) {
      return response.json({ data: [], pagination: { page, limit, total: 0, totalPages: 0 } })
    }
    query = { ...request.query, category: category.name }
  }
  const filter = { ...buildProductQuery(query), isVisible: { $ne: false }, isArchived: { $ne: true } }
  const [data, total] = await Promise.all([
    Product.find(filter).select('-reviews.userId').sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    Product.countDocuments(filter),
  ])

  response.json({
    data,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  })
})

export const getAdminProducts = asyncHandler(async (request, response) => {
  const { page, limit } = parsePagination(request.query)
  const sort = buildProductSort(request.query.sort, request.query.order)
  let query = request.query
  if (request.query.categorySlug !== undefined) {
    const categorySlug = parseCategorySlug(request.query.categorySlug)
    const category = await Category.findOne({ slug: categorySlug }).select('name').lean()
    if (!category) return response.json({ data: [], pagination: { page, limit, total: 0, totalPages: 0 } })
    query = { ...request.query, category: category.name }
  }
  const filter = buildProductQuery(query)
  const [data, total] = await Promise.all([
    Product.find(filter).select('-reviews.userId').sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    Product.countDocuments(filter),
  ])
  response.json({ data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } })
})

export const makeAllActiveProductsAvailable = asyncHandler(async (request, response) => {
  const isAvailable = typeof request.body?.isAvailable === 'boolean'
    ? request.body.isAvailable
    : true
  const result = await Product.updateMany(
    { isVisible: { $ne: false }, isArchived: { $ne: true } },
    { $set: { isAvailable } },
  )

  return response.json({
    data: {
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount,
    },
    message: `${result.modifiedCount} active products marked ${isAvailable ? 'available' : 'unavailable'} successfully.`,
  })
})

export const getProduct = asyncHandler(async (request, response) => {
  const product = await Product.findOne({
    $or: [{ productId: request.params.productId }, { slug: request.params.productId }],
    isVisible: { $ne: false },
    isArchived: { $ne: true },
  })
  if (!product) return response.status(404).json({ error: 'Product not found.' })
  return response.json({ data: product })
})

export const createProduct = asyncHandler(async (request, response) => {
  const payload = productPayload(request.body, createFields)
  if (Array.isArray(payload.variantInventory) && payload.variantInventory.length) {
    payload.stock = payload.variantInventory.reduce((total, variant) => total + (Number.isInteger(variant.stock) ? variant.stock : 0), 0)
  }
  const product = await Product.create(payload)
  response.status(201).json({ data: product })
})

export const createProductImageUploads = asyncHandler(async (request, response) => {
  if (!request.files?.length) {
    return response.status(400).json({ error: 'Select at least one product image to upload.' })
  }

  return response.status(201).json({
    data: request.files.map((file) => `/uploads/products/${file.filename}`),
  })
})

export const updateProduct = asyncHandler(async (request, response) => {
  const updates = productPayload(request.body, updateFields)
  if (!Object.keys(updates).length) return response.status(400).json({ error: 'Provide at least one product field to update.' })

  const product = await Product.findOne({ productId: request.params.productId })
  if (!product) return response.status(404).json({ error: 'Product not found.' })
  if (Array.isArray(updates.variantInventory) && updates.variantInventory.length) {
    updates.stock = updates.variantInventory.reduce((total, variant) => total + (Number.isInteger(variant.stock) ? variant.stock : 0), 0)
  } else if ('variantInventory' in updates && updates.variantInventory.length === 0 && !('stock' in updates)) {
    updates.stock = product.stock
  } else if (!('variantInventory' in updates) && product.variantInventory.length && ('sizes' in updates || 'colors' in updates)) {
    throw Object.assign(new Error('Update the full size/color inventory matrix when changing product sizes or colors.'), { statusCode: 400 })
  }

  product.set(updates)
  await product.save()
  return response.json({ data: product })
})

export const deleteProduct = asyncHandler(async (request, response) => {
  const product = await Product.findOneAndUpdate(
    { productId: request.params.productId },
    { $set: { isArchived: true, isVisible: false } },
    { new: true },
  )
  if (!product) return response.status(404).json({ error: 'Product not found.' })
  return response.json({ data: { productId: product.productId, isArchived: true }, message: 'Product archived. Existing order history is preserved.' })
})

const eligibleOrder = {
  status: { $nin: ['cancelled', 'refunded', 'returned'] },
  $or: [{ paymentStatus: 'paid' }, { paymentMethod: 'cod', status: 'delivered' }],
}

async function getOrderedProductIds({ productId, recent = false } = {}) {
  const match = { ...eligibleOrder }
  if (productId) match['items.productId'] = productId
  if (recent) match.createdAt = { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
  const rows = await Order.aggregate([
    { $match: match },
    { $unwind: '$items' },
    ...(productId ? [{ $match: { 'items.productId': { $ne: productId } } }] : []),
    { $group: { _id: '$items.productId', quantity: { $sum: '$items.quantity' } } },
    { $sort: { quantity: -1 } },
    { $limit: 12 },
  ])
  return rows.map((row) => row._id)
}

async function productsInOrder(ids) {
  if (!ids.length) return []
  const found = await Product.find({ productId: { $in: ids }, isAvailable: true, isVisible: { $ne: false }, isArchived: { $ne: true } }).select('-reviews.userId').lean()
  const byId = new Map(found.map((product) => [product.productId, product]))
  return ids.map((id) => byId.get(id)).filter(Boolean)
}

export const getRecommendationFeed = asyncHandler(async (request, response) => {
  const feed = request.query.type
  let data
  if (feed === 'trending') {
    const orderedIds = await getOrderedProductIds({ recent: true })
    const flagged = await Product.find({ isTrending: true, isAvailable: true, isVisible: { $ne: false }, isArchived: { $ne: true } }).select('-reviews.userId').sort({ updatedAt: -1 }).limit(12).lean()
    const byId = new Map(flagged.map((product) => [product.productId, product]))
    for (const product of await productsInOrder(orderedIds)) byId.set(product.productId, product)
    data = [...orderedIds.map((id) => byId.get(id)), ...flagged].filter(Boolean).filter((product, index, all) => all.findIndex((item) => item.productId === product.productId) === index).slice(0, 12)
  } else if (feed === 'best-sellers') {
    const orderedIds = await getOrderedProductIds()
    data = await productsInOrder(orderedIds)
    if (!data.length) data = await Product.find({ isBestSeller: true, isAvailable: true, isVisible: { $ne: false }, isArchived: { $ne: true } }).select('-reviews.userId').sort({ rating: -1 }).limit(12).lean()
  } else if (feed === 'new-arrivals') {
    data = await Product.find({ isNewArrival: true, isAvailable: true, isVisible: { $ne: false }, isArchived: { $ne: true } }).select('-reviews.userId').sort({ createdAt: -1 }).limit(12).lean()
  } else {
    return response.status(400).json({ error: 'type must be trending, best-sellers, or new-arrivals.' })
  }
  response.json({ data })
})

export const getProductRecommendations = asyncHandler(async (request, response) => {
  if (request.query.type !== 'customers-also-bought') return response.status(400).json({ error: 'type must be customers-also-bought.' })
  const product = await Product.findOne({ productId: request.params.productId, isVisible: { $ne: false }, isArchived: { $ne: true } }).select('productId')
  if (!product) return response.status(404).json({ error: 'Product not found.' })
  const ids = await getOrderedProductIds({ productId: product.productId })
  response.json({ data: await productsInOrder(ids) })
})