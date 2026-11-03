import { apiAssetUrl } from './authApi.js'

export function normalizeCatalogProduct(record) {
  const colors = Array.isArray(record.colors) ? record.colors : []
  const images = (Array.isArray(record.images) ? record.images : []).map(apiAssetUrl).filter(Boolean)
  const regularPrice = Number(record.price) || 0
  const discountPrice = Number.isFinite(record.discountPrice) ? Number(record.discountPrice) : null
  const fabric = record.fabric || record.material || ''

  return {
    ...record,
    id: record.productId ?? record.id,
    productId: record.productId ?? record.id,
    slug: record.slug || record.productId || record.id,
    routeSlug: record.slug || record.productId || record.id,
    price: discountPrice ?? regularPrice,
    compareAt: discountPrice !== null ? regularPrice : null,
    discountPrice: null,
    discountPercent: Number(record.discountPercentage) || 0,
    discountPercentage: Number(record.discountPercentage) || 0,
    image: images[0] ?? '',
    alternate: images[1] ?? images[0] ?? '',
    images,
    color: colors[0] ?? '',
    colors,
    fabric,
    material: fabric,
    colorFilters: Array.isArray(record.colorFilters) ? record.colorFilters : colors,
    fabricFilters: Array.isArray(record.fabricFilters) ? record.fabricFilters : fabric ? [fabric] : [],
    occasion: Array.isArray(record.occasion) ? record.occasion : [],
    occasionFilters: Array.isArray(record.occasionFilters) ? record.occasionFilters : Array.isArray(record.occasion) ? record.occasion : [],
    season: Array.isArray(record.season) ? record.season : [],
    collectionSlugs: Array.isArray(record.collectionSlugs) ? record.collectionSlugs : [],
    label: record.isNewArrival ? 'New arrival' : '',
    isNew: Boolean(record.isNewArrival),
    isClearance: Boolean(record.isClearance),
    sizes: Array.isArray(record.sizes) ? record.sizes : [],
    variantInventory: Array.isArray(record.variantInventory) ? record.variantInventory : [],
    stock: Number.isInteger(record.stock) && record.stock >= 0 ? record.stock : null,
    inventoryStatus: Number.isInteger(record.stock) && record.stock >= 0 ? 'known' : 'missing',
    isAvailable: typeof record.isAvailable === 'boolean' ? record.isAvailable : null,
    isVisible: record.isVisible !== false,
    isArchived: record.isArchived === true,
    fit: record.fit || 'Regular Fit',
    brand: record.brand || '',
  }
}
