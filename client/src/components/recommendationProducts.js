import { normalizeCatalogProduct } from '../lib/catalogProducts.js'

export function mapRecommendationProduct(record) {
  if (!record || typeof (record.productId ?? record.id) !== 'string') return null
  return normalizeCatalogProduct({ ...record, productId: record.productId ?? record.id })
}

export function mapRecommendationProducts(records = []) {
  return (Array.isArray(records) ? records : []).map(mapRecommendationProduct).filter(Boolean)
}
