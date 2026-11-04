export function getOverallStock(product) {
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
  const actual = new Set(product.variantInventory.map((variant) => `${variant.size}\u0000${variant.color}`))
  if (!expected.size || expected.size !== product.variantInventory.length
    || actual.size !== product.variantInventory.length
    || [...expected].some((variant) => !actual.has(variant))) return null
  const totalStock = product.variantInventory.reduce((total, variant) => total + variant.stock, 0)
  return totalStock === product.stock ? totalStock : null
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

function hasCompleteVariantInventory(product) {
  if (!Array.isArray(product?.variantInventory) || product.variantInventory.length === 0
    || !Array.isArray(product?.sizes) || !Array.isArray(product?.colors)) return false
  const expected = new Set(product.sizes.flatMap((size) => product.colors.map((color) => `${size}\u0000${color}`)))
  const actual = new Set(product.variantInventory.map((variant) => `${variant?.size}\u0000${variant?.color}`))
  return expected.size > 0
    && expected.size === product.variantInventory.length
    && actual.size === product.variantInventory.length
    && [...expected].every((variant) => actual.has(variant))
}

export function isVariantOptionOutOfStock(product, dimension, value, selectedOtherOption = '') {
  if (!hasCompleteVariantInventory(product)) return false
  const variants = product.variantInventory.filter((variant) => variant?.[dimension] === value)
  const matchingVariants = selectedOtherOption
    ? variants.filter((variant) => {
        const otherDimension = dimension === 'size' ? 'color' : 'size'
        return variant?.[otherDimension] === selectedOtherOption
      })
    : variants

  if (matchingVariants.length === 0) return true
  return matchingVariants.every((variant) => Number.isInteger(variant?.stock) && variant.stock === 0)
}

export function getColorSwatch(color) {
  const name = String(color ?? '').trim().toLowerCase()
  const semanticColors = [
    [/\broyal blue\b/, '#315b9a'], [/\bforest green\b/, '#355b43'], [/\bsandstone\b/, '#c4aa82'],
    [/\bnatural\b|\bstone\b/, '#b4a78d'], [/\bcharcoal\b/, '#454746'],
    [/\bblack\b/, '#171817'], [/\bwhite\b/, '#f8f7f2'], [/\bivory\b|\boff[- ]white\b|\bcream\b/, '#eee8d8'],
    [/\bnavy\b/, '#26364c'], [/\bsky blue\b/, '#87b9d1'], [/\blight blue\b/, '#8eb8d0'],
    [/\bblue\b|\bdenim\b/, '#426b91'], [/\bgrey\b|\bgray\b/, '#858782'],
    [/\btaupe\b/, '#9a8877'], [/\bsand\b/, '#d6c3a2'], [/\bbeige\b/, '#d6c5a5'],
    [/\bbrown\b|\bchocolate\b/, '#6e4c37'], [/\bcamel\b|\btan\b/, '#b98a5b'],
    [/\brust\b|\bterracotta\b/, '#a9573e'], [/\bburgundy\b|\bmaroon\b/, '#713b48'],
    [/\bred\b/, '#a83d3d'], [/\bpink\b/, '#d8899b'], [/\borange\b/, '#d77b32'],
    [/\byellow\b|\bmustard\b/, '#d2aa39'], [/\bolive\b/, '#68724a'], [/\bgreen\b/, '#55735d'],
    [/\bteal\b/, '#397a78'], [/\bpurple\b|\blavender\b/, '#79618a'],
  ]
  const semanticColor = semanticColors.find(([pattern]) => pattern.test(name))
  return semanticColor?.[1] ?? '#777777'
}

export function isProductActive(product) {
  return product?.isVisible !== false && product?.isArchived !== true
}

export function getProductAvailabilityStatus(product) {
  if (!isProductActive(product) || product?.isAvailable === false) return 'unavailable'
  if (product?.isAvailable === true) return 'available'
  return 'unavailable'
}

export function isVariantPurchasable(product, size, color, quantity = 1) {
  if (getProductAvailabilityStatus(product) !== 'available'
    || !Number.isInteger(quantity)
    || quantity <= 0) return false

  const sizes = Array.isArray(product?.sizes) ? product.sizes : []
  const colors = Array.isArray(product?.colors) ? product.colors : []
  const sizeValid = sizes.length === 0 || (typeof size === 'string' && sizes.includes(size))
  const colorValid = colors.length === 0 || (typeof color === 'string' && colors.includes(color))
  if (!sizeValid || !colorValid) return false

  const selectedSize = sizes.length > 0 ? size : ''
  const selectedColor = colors.length > 0 ? color : ''
  if (hasCompleteVariantInventory(product)) {
    const variants = product.variantInventory.filter((variant) =>
      (!selectedSize || variant.size === selectedSize)
      && (!selectedColor || variant.color === selectedColor),
    )
    if (variants.length === 0) return false
    return variants.every((variant) => !(Number.isInteger(variant?.stock) && variant.stock === 0))
  }
  return true
}
