import Cart from '../models/Cart.js'
import Product from '../models/Product.js'
import { CartError, calculateCartSummary, mergeCartItems, validateQuantity, validateVariant } from '../cart/cartLogic.js'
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
      isAvailable: product.isAvailable === true && product.isVisible !== false && product.isArchived !== true,
      availableStock: null,
      exceedsStock: product.isAvailable !== true || product.isVisible === false || product.isArchived === true,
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
  if (!product || product.isVisible === false || product.isArchived === true) throw new CartError('This product is no longer available.', 404)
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
  validateQuantity(quantity, null)
  const product = await getProductVariant(productId.trim(), size, color)
  const cart = await findOrCreateCart(request.user.id)
  const existing = cart.items.find((item) => item.productId === product.productId && item.size === size && item.color === color)
  const nextQuantity = (existing?.quantity ?? 0) + quantity
  validateQuantity(nextQuantity, null)

  if (existing) existing.quantity = nextQuantity
  else cart.items.push({ productId: product.productId, size, color, quantity })
  await cart.save()
  await respondWithCart(cart, response, 201)
})

export const mergeGuestCart = asyncHandler(async (request, response) => {
  const { migrationId, items } = request.body ?? {}
  if (typeof migrationId !== 'string' || !/^[0-9a-f-]{36}$/i.test(migrationId)) {
    throw new CartError('A valid bag synchronization ID is required.')
  }
  if (!Array.isArray(items) || items.length > 100) {
    throw new CartError('The saved bag must contain no more than 100 items.')
  }

  const cart = await findOrCreateCart(request.user.id)
  if (cart.lastGuestCartMigrationId === migrationId) {
    await respondWithCart(cart, response)
    return
  }

  const productIds = [...new Set(items.map((item) => item?.productId).filter((id) => typeof id === 'string'))]
  const products = await Product.find({ productId: { $in: productIds } }).lean()
  const productsById = new Map(products.map((product) => [product.productId, product]))
  cart.items = mergeCartItems(cart.items, items, productsById)
  cart.lastGuestCartMigrationId = migrationId
  await cart.save()
  await respondWithCart(cart, response)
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
  validateQuantity(quantity, null)
  const duplicate = cart.items.find((other) => !other._id.equals(item._id)
    && other.productId === item.productId && other.size === size && other.color === color)

  if (duplicate) {
    const mergedQuantity = duplicate.quantity + quantity
    validateQuantity(mergedQuantity, null)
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