export class CartError extends Error {
  constructor(message, statusCode = 400) {
    super(message)
    this.name = 'CartError'
    this.statusCode = statusCode
  }
}

export function getProductStock(product) {
  if (!Number.isInteger(product?.stock) || product.stock < 0) return null
  if (!Array.isArray(product.variantInventory) || product.variantInventory.length === 0) {
    const hasVariantOptions = product.sizes?.length > 0 && product.colors?.length > 0
    return hasVariantOptions ? null : product.stock
  }
  if (!Array.isArray(product.sizes) || !Array.isArray(product.colors)) return null
  if (product.variantInventory.some((variant) => !variant
    || typeof variant.size !== 'string'
    || typeof variant.color !== 'string'
    || !Number.isInteger(variant.stock)
    || variant.stock < 0)) return null
  const expected = new Set(product.sizes.flatMap((size) => product.colors.map((color) => `${size}\u0000${color}`)))
  const actual = new Set(product.variantInventory.map(({ size, color }) => `${size}\u0000${color}`))
  if (!expected.size || expected.size !== product.variantInventory.length
    || actual.size !== product.variantInventory.length
    || [...expected].some((variant) => !actual.has(variant))) return null
  const variantStock = product.variantInventory.reduce((total, variant) => total + variant.stock, 0)
  return variantStock === product.stock ? variantStock : null
}

export function getVariantStock(product, size, color) {
  if (!Array.isArray(product.variantInventory) || product.variantInventory.length === 0) {
    const hasVariantOptions = product?.sizes?.length > 0 && product?.colors?.length > 0
    return hasVariantOptions ? null : Number.isInteger(product?.stock) && product.stock >= 0 ? product.stock : null
  }
  if (!product?.sizes?.includes(size) || !product?.colors?.includes(color)) return null
  const variant = product.variantInventory.find((entry) => entry.size === size && entry.color === color)
  return Number.isInteger(variant?.stock) && variant.stock >= 0 ? variant.stock : null
}

export function validateQuantity(value, stock) {
  if (!Number.isInteger(value) || value < 1) throw new CartError('Quantity must be a positive whole number.')
  if (stock === null) return value
  if (!Number.isInteger(stock) || stock < 0) throw new CartError('Product inventory is invalid. Please contact support.', 409)
  if (stock === 0) throw new CartError('This product is out of stock.', 409)
  if (value > stock) throw new CartError(`Only ${stock} of this product are currently available.`, 409)
  return value
}

export function validateVariant(product, size, color) {
  if (product?.isAvailable !== true) throw new CartError('This product is currently unavailable.', 409)
  const sizes = Array.isArray(product.sizes) ? product.sizes : []
  const colors = Array.isArray(product.colors) ? product.colors : []
  if (sizes.length > 0 && (typeof size !== 'string' || !sizes.includes(size))) {
    throw new CartError('Choose an available size for this product.')
  }
  if (colors.length > 0 && (typeof color !== 'string' || !colors.includes(color))) {
    throw new CartError('Choose an available color for this product.')
  }
  const sizesComplete = Array.isArray(product.sizes) && product.sizes.length > 0
  const colorsComplete = Array.isArray(product.colors) && product.colors.length > 0
  const expectedVariants = sizesComplete && colorsComplete
    ? new Set(product.sizes.flatMap((size) => product.colors.map((color) => `${size}\u0000${color}`)))
    : null
  const actualVariants = Array.isArray(product.variantInventory) && expectedVariants
    ? new Set(product.variantInventory.map((variant) => `${variant?.size}\u0000${variant?.color}`))
    : new Set()
  const completeVariantInventory = Boolean(expectedVariants
    && product.variantInventory?.length === expectedVariants.size
    && actualVariants.size === expectedVariants.size
    && [...expectedVariants].every((variant) => actualVariants.has(variant)))
  if (completeVariantInventory) {
    const selectedSize = sizes.length > 0 ? size : ''
    const selectedColor = colors.length > 0 ? color : ''
    const variants = product.variantInventory.filter((variant) =>
      (!selectedSize || variant.size === selectedSize)
      && (!selectedColor || variant.color === selectedColor),
    )
    if (variants.length === 0) throw new CartError('Choose a valid size and color combination for this product.', 409)
    if (variants.every((variant) => Number.isInteger(variant.stock) && variant.stock === 0)) {
      throw new CartError('This size and color combination is out of stock.', 409)
    }
  }
}

export function mergeCartItems(currentItems, guestItems, productsById) {
  const merged = currentItems.map((item) => ({
    productId: item.productId,
    size: item.size,
    color: item.color,
    quantity: item.quantity,
  }))
  const itemIndex = new Map(merged.map((item, index) => [
    `${item.productId}\u0000${item.size}\u0000${item.color}`,
    index,
  ]))

  for (const guestItem of guestItems) {
    if (!guestItem || typeof guestItem !== 'object' || Array.isArray(guestItem)
      || Object.keys(guestItem).some((key) => !['productId', 'size', 'color', 'quantity'].includes(key))
      || typeof guestItem.productId !== 'string' || !guestItem.productId.trim()
      || typeof guestItem.size !== 'string' || typeof guestItem.color !== 'string') {
      throw new CartError('A saved bag item is invalid.')
    }

    const productId = guestItem.productId.trim()
    const product = productsById.get(productId)
    if (!product || product.isVisible === false || product.isArchived === true) {
      throw new CartError(`Product ${productId} is no longer available.`, 409)
    }
    validateVariant(product, guestItem.size, guestItem.color)

    const key = `${productId}\u0000${guestItem.size}\u0000${guestItem.color}`
    const existingIndex = itemIndex.get(key)
    if (existingIndex === undefined) {
      validateQuantity(guestItem.quantity, null)
      itemIndex.set(key, merged.length)
      merged.push({ productId, size: guestItem.size, color: guestItem.color, quantity: guestItem.quantity })
      continue
    }

    const item = merged[existingIndex]
    item.quantity += guestItem.quantity
    validateQuantity(item.quantity, null)
  }

  return merged
}

export function calculateCartSummary(items, { freeShippingThreshold = 5000, deliveryCharge = 149 } = {}) {
  const originalSubtotal = items.reduce((sum, item) => sum + item.regularPrice * item.quantity, 0)
  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  const discount = originalSubtotal - subtotal
  const shipping = subtotal === 0 || subtotal >= freeShippingThreshold ? 0 : deliveryCharge
  return {
    originalSubtotal,
    subtotal,
    discount,
    deliveryCharge: shipping,
    total: subtotal + shipping,
  }
}