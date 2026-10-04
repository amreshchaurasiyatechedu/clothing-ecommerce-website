export class CartError extends Error {
  constructor(message, statusCode = 400) {
    super(message)
    this.name = 'CartError'
    this.statusCode = statusCode
  }
}

export function validateQuantity(value, stock) {
  if (!Number.isInteger(value) || value < 1) throw new CartError('Quantity must be a positive whole number.')
  if (value > stock) throw new CartError(`Only ${stock} of this product are currently available.`, 409)
  return value
}

export function validateVariant(product, size, color) {
  if (typeof size !== 'string' || !product.sizes.includes(size)) {
    throw new CartError('Choose an available size for this product.')
  }
  if (typeof color !== 'string' || !product.colors.includes(color)) {
    throw new CartError('Choose an available color for this product.')
  }
  if (product.stock < 1) throw new CartError('This product is out of stock.', 409)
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