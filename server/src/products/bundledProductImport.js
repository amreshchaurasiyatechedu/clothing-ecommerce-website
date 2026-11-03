const PRODUCT_FITS = new Set([
  'Slim Fit', 'Regular Fit', 'Relaxed Fit', 'Oversized Fit', 'Loose Fit',
  'Skinny Fit', 'Straight Fit', 'Tapered Fit', 'Wide Fit',
])

export function createBundledProductDocuments(products) {
  if (!Array.isArray(products)) throw new TypeError('The bundled catalogue must be an array.')

  const seenIds = new Set()
  return products.map((product, index) => {
    const productId = typeof product?.id === 'string' ? product.id.trim().toLowerCase() : ''
    if (!productId || seenIds.has(productId)) {
      throw new Error(`Bundled product at index ${index} has a missing or duplicate product ID.`)
    }
    seenIds.add(productId)

    for (const field of ['name', 'description', 'category']) {
      if (typeof product[field] !== 'string' || !product[field].trim()) {
        throw new Error(`Bundled product "${productId}" has no valid ${field}.`)
      }
    }
    if (!Number.isFinite(product.price) || product.price < 0) {
      throw new Error(`Bundled product "${productId}" has no valid price.`)
    }

    const hasDiscount = Number.isFinite(product.compareAt) && product.compareAt > product.price
    const colors = Array.isArray(product.colors) ? product.colors.filter((color) => typeof color === 'string' && color.trim()) : []
    const sizes = Array.isArray(product.sizes) ? product.sizes.filter((size) => typeof size === 'string' && size.trim()) : []
    const images = Array.isArray(product.images)
      ? product.images.filter((image) => typeof image === 'string' && image.trim())
      : [product.image, product.alternate].filter((image) => typeof image === 'string' && image.trim())

    return {
      productId,
      slug: productId,
      name: product.name.trim(),
      description: product.description.trim(),
      category: product.category.trim(),
      subcategory: typeof product.subcategory === 'string' ? product.subcategory : '',
      fabric: typeof product.material === 'string' ? product.material : '',
      material: typeof product.material === 'string' ? product.material : '',
      fit: PRODUCT_FITS.has(product.fit) ? product.fit : 'Regular Fit',
      occasion: Array.isArray(product.occasion) ? product.occasion : [],
      season: Array.isArray(product.season) ? product.season : [],
      brand: typeof product.brand === 'string' && product.brand.trim() ? product.brand.trim() : 'YaariFits',
      price: hasDiscount ? product.compareAt : product.price,
      discountPrice: hasDiscount ? product.price : null,
      discountPercentage: hasDiscount ? Math.round((1 - product.price / product.compareAt) * 100) : 0,
      images,
      sizes,
      colors,
      swatchColors: Array.isArray(product.swatchColors) ? product.swatchColors : [],
      colorFilters: Array.isArray(product.colorFilters) ? product.colorFilters : colors,
      fabricFilters: Array.isArray(product.fabricFilters) ? product.fabricFilters : [],
      occasionFilters: Array.isArray(product.occasionFilters) ? product.occasionFilters : Array.isArray(product.occasion) ? product.occasion : [],
      stock: 0,
      gender: 'Men',
      tags: Array.isArray(product.tags) ? product.tags : [],
      rating: Number.isFinite(product.rating) ? product.rating : 0,
      isFeatured: Boolean(product.isFeatured),
      isBestSeller: Boolean(product.isBestSeller),
      isNewArrival: Boolean(product.isNew ?? product.isNewArrival),
      isTrending: Boolean(product.isTrending),
      isOnSale: hasDiscount,
      isClearance: Boolean(product.isClearance),
      collectionSlugs: Array.isArray(product.collectionSlugs) ? product.collectionSlugs : [],
      isVisible: true,
    }
  })
}

export function createBundledProductUpserts(products) {
  return products.map((product) => ({
    updateOne: {
      filter: { productId: product.productId },
      update: { $setOnInsert: product },
      upsert: true,
    },
  }))
}
