import Product from '../models/Product.js'
import Order from '../models/Order.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { buildProductQuery, buildProductSort, parsePagination } from '../products/productQuery.js'

const createFields = new Set([
  'productId', 'name', 'description', 'category', 'subcategory', 'fabric', 'material', 'fit', 'occasion', 'season', 'brand', 'price', 'discountPrice',
  'images', 'sizes', 'colors', 'stock', 'gender', 'sku', 'barcode', 'tags', 'rating', 'reviews', 'isFeatured', 'isBestSeller', 'isNewArrival', 'isTrending', 'isOnSale',
])
const updateFields = new Set([...createFields].filter((field) => field !== 'productId' && field !== 'rating' && field !== 'reviews'))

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
  return body
}

export const getProducts = asyncHandler(async (request, response) => {
  const filter = buildProductQuery(request.query)
  const sort = buildProductSort(request.query.sort, request.query.order)
  const { page, limit } = parsePagination(request.query)
  const [data, total] = await Promise.all([
    Product.find(filter).select('-reviews.userId').sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    Product.countDocuments(filter),
  ])

  response.json({
    data,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  })
})

export const getProduct = asyncHandler(async (request, response) => {
  const product = await Product.findOne({ productId: request.params.productId })
  if (!product) return response.status(404).json({ error: 'Product not found.' })
  return response.json({ data: product })
})

export const createProduct = asyncHandler(async (request, response) => {
  const payload = productPayload(request.body, createFields)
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

  product.set(updates)
  await product.save()
  return response.json({ data: product })
})

export const deleteProduct = asyncHandler(async (request, response) => {
  const product = await Product.findOneAndDelete({ productId: request.params.productId })
  if (!product) return response.status(404).json({ error: 'Product not found.' })
  return response.json({ data: { productId: product.productId }, message: 'Product deleted.' })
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
  const found = await Product.find({ productId: { $in: ids }, stock: { $gt: 0 } }).select('-reviews.userId').lean()
  const byId = new Map(found.map((product) => [product.productId, product]))
  return ids.map((id) => byId.get(id)).filter(Boolean)
}

export const getRecommendationFeed = asyncHandler(async (request, response) => {
  const feed = request.query.type
  let data
  if (feed === 'trending') {
    const orderedIds = await getOrderedProductIds({ recent: true })
    const flagged = await Product.find({ isTrending: true, stock: { $gt: 0 } }).select('-reviews.userId').sort({ updatedAt: -1 }).limit(12).lean()
    const byId = new Map(flagged.map((product) => [product.productId, product]))
    for (const product of await productsInOrder(orderedIds)) byId.set(product.productId, product)
    data = [...orderedIds.map((id) => byId.get(id)), ...flagged].filter(Boolean).filter((product, index, all) => all.findIndex((item) => item.productId === product.productId) === index).slice(0, 12)
  } else if (feed === 'best-sellers') {
    const orderedIds = await getOrderedProductIds()
    data = await productsInOrder(orderedIds)
    if (!data.length) data = await Product.find({ isBestSeller: true, stock: { $gt: 0 } }).select('-reviews.userId').sort({ rating: -1 }).limit(12).lean()
  } else if (feed === 'new-arrivals') {
    data = await Product.find({ isNewArrival: true, stock: { $gt: 0 } }).select('-reviews.userId').sort({ createdAt: -1 }).limit(12).lean()
  } else {
    return response.status(400).json({ error: 'type must be trending, best-sellers, or new-arrivals.' })
  }
  response.json({ data })
})

export const getProductRecommendations = asyncHandler(async (request, response) => {
  if (request.query.type !== 'customers-also-bought') return response.status(400).json({ error: 'type must be customers-also-bought.' })
  const product = await Product.findOne({ productId: request.params.productId }).select('productId')
  if (!product) return response.status(404).json({ error: 'Product not found.' })
  const ids = await getOrderedProductIds({ productId: product.productId })
  response.json({ data: await productsInOrder(ids) })
})