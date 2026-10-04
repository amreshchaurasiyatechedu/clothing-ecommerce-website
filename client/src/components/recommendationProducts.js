import { products } from '../data/products.js'
import { apiAssetUrl } from '../lib/authApi.js'

export function mapRecommendationProduct(record) {
  const productId = record.productId ?? record.id
  const localProduct = products.find((product) => product.id === productId)
  if (!localProduct) return null
  const hasServerPrice = record.price !== undefined
  const hasDiscount = record.discountPrice !== null && record.discountPrice !== undefined
  const image = localProduct.image
  return {
    ...localProduct,
    ...record,
    id: productId,
    productId,
    name: record.name || localProduct.name,
    brand: record.brand || localProduct.brand,
    image: apiAssetUrl(image),
    images: localProduct.images,
    colors: record.colors?.length ? record.colors : localProduct.colors,
    color: record.colors?.[0] || localProduct.color,
    sizes: record.sizes?.length ? record.sizes : localProduct.sizes,
    price: hasDiscount ? record.discountPrice : record.price ?? localProduct.price,
    compareAt: hasDiscount ? record.price : hasServerPrice ? null : localProduct.compareAt,
    discountPercent: record.discountPercentage ?? (hasDiscount ? Math.round((1 - record.discountPrice / record.price) * 100) : 0),
    reviewCount: record.reviewCount ?? localProduct.reviewCount ?? 0,
  }
}

export function mapRecommendationProducts(records = []) {
  return records.map(mapRecommendationProduct).filter(Boolean)
}
