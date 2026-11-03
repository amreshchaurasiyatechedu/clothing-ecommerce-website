import { useState } from 'react'
import { isVariantOptionOutOfStock } from './inventory.js'

export function useVariantSelection(product) {
  const productId = product?.id ?? product?.productId
  const sizes = Array.isArray(product?.sizes) ? product.sizes : []
  const colors = Array.isArray(product?.colors) ? product.colors : []
  const [selections, setSelections] = useState({})
  const saved = selections[productId] ?? { size: '', color: '' }
  const size = sizes.includes(saved.size) ? saved.size : ''
  const color = colors.includes(saved.color) ? saved.color : ''

  const selectSize = (nextSize) => {
    if (!sizes.includes(nextSize) || isVariantOptionOutOfStock(product, 'size', nextSize)) return
    setSelections((current) => {
      const currentSelection = current[productId] ?? { size: '', color: '' }
      return { ...current, [productId]: { ...currentSelection, size: nextSize } }
    })
  }

  const selectColor = (nextColor) => {
    if (!colors.includes(nextColor) || isVariantOptionOutOfStock(product, 'color', nextColor)) return
    setSelections((current) => {
      const currentSelection = current[productId] ?? { size: '', color: '' }
      return { ...current, [productId]: { ...currentSelection, color: nextColor } }
    })
  }

  return {
    size: size || (sizes.length === 1 ? sizes[0] : ''),
    color: color || (colors.length === 1 ? colors[0] : ''),
    selectSize,
    selectColor,
  }
}
