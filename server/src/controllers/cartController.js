import Cart from '../models/Cart.js'
import Product from '../models/Product.js'
import { CartError, calculateCartSummary, validateQuantity, validateVariant } from '../cart/cartLogic.js'
import { releaseExpiredOrders } from './checkoutController.js'
import { asyncHandler } from '../utils/asyncHandler.js'

function positiveSetting(name, fallback) {
  const value = Number(process.env[name])
  return Number.isFinite(value) && value >= 0 ? value : fallback
}

async function findOrCreateCart(userId) {
  try {
    return await Cart.findOneAndUpdate(
      { user: userId },
      { $setOnInsert: { user: userId, items: [] } },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    )
  } catch (error) {
    if (error.code !== 11000) throw error
    return Cart.findOne({ user: userId })
  }
}

async function serializeCart(cart) {
  const productIds = [...new Set(cart.items.map((item) => item.productId))]
  const products = await Product.find({ productId: { $in: productIds } }).lean()
  const productById = new Map(products.map((product) => [product.productId, product]))
  const items = cart.items.flatMap((item) => {
    const product = productById.get(item.productId)
    if (!product) return []
    const unitPrice = product.discountPrice ?? product.price
    return [{
      itemId: String(item._id),
      productId: product.productId,
      name: product.name,
      image: product.images?.[0] ?? '',
      sizes: product.sizes,
      colors: product.colors,
      size: item.size,
      color: item.color,
      quantity: item.quantity,
      availableStock: product.stock,
      exceedsStock: item.quantity > product.stock,
      unitPrice,
      regularPrice: product.price,
      lineSubtotal: unitPrice * item.quantity,
      lineDiscount: (product.price - unitPrice) * item.quantity,
    }]
  })

  const summary = calculateCartSummary(items, {
    freeShippingThreshold: positiveSetting('FREE_SHIPPING_THRESHOLD', 5000),
    deliveryCharge: positiveSetting('DELIVERY_CHARGE', 149),
  })
  return { items, summary }
}

async function respondWithCart(cart, response, status = 200) {
  const data = await serializeCart(cart)
  response.status(status).json({ data })
}

async function getProductVariant(productId, size, color) {
  const product = await Product.findOne({ productId })
  if (!product) throw new CartError('Product not found.', 404)
  validateVariant(product, size, color)
  return product
}

export const getCart = asyncHandler(async (request, response) => {
  await releaseExpiredOrders(request.user.id)
  const cart = await findOrCreateCart(request.user.id)
  await respondWithCart(cart, response)
})

export const addCartItem = asyncHandler(async (request, response) => {
  const { productId, size, color } = request.body ?? {}
  if (typeof productId !== 'string' || !productId.trim()) throw new CartError('productId is required.')
  const quantity = request.body.quantity ?? 1
  const product = await getProductVariant(productId.trim(), size, color)
  const cart = await findOrCreateCart(request.user.id)
  const existing = cart.items.find((item) => item.productId === product.productId && item.size === size && item.color === color)
  const nextQuantity = (existing?.quantity ?? 0) + quantity
  validateQuantity(nextQuantity, product.stock)

  if (existing) existing.quantity = nextQuantity
  else cart.items.push({ productId: product.productId, size, color, quantity })
  await cart.save()
  await respondWithCart(cart, response, 201)
})

export const updateCartItem = asyncHandler(async (request, response) => {
  const { itemId } = request.params
  const cart = await Cart.findOne({ user: request.user.id })
  const item = cart?.items.id(itemId)
  if (!cart || !item) throw new CartError('Cart item not found.', 404)

  const size = request.body?.size ?? item.size
  const color = request.body?.color ?? item.color
  const quantity = request.body?.quantity ?? item.quantity
  const product = await getProductVariant(item.productId, size, color)
  validateQuantity(quantity, product.stock)
  const duplicate = cart.items.find((other) => !other._id.equals(item._id)
    && other.productId === item.productId && other.size === size && other.color === color)

  if (duplicate) {
    const mergedQuantity = duplicate.quantity + quantity
    validateQuantity(mergedQuantity, product.stock)
    duplicate.quantity = mergedQuantity
    item.deleteOne()
  } else {
    item.set({ size, color, quantity })
  }

  await cart.save()
  await respondWithCart(cart, response)
})

export const removeCartItem = asyncHandler(async (request, response) => {
  const cart = await Cart.findOne({ user: request.user.id })
  const item = cart?.items.id(request.params.itemId)
  if (!cart || !item) throw new CartError('Cart item not found.', 404)
  item.deleteOne()
  await cart.save()
  await respondWithCart(cart, response)
})

export const clearCart = asyncHandler(async (request, response) => {
  const cart = await findOrCreateCart(request.user.id)
  cart.items = []
  await cart.save()
  await respondWithCart(cart, response)
})