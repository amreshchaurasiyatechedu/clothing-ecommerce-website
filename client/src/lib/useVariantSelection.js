import { useState } from 'react'
import { getVariantStock } from './inventory.js'

export function useVariantSelection(product) {
  const productId = product?.id ?? product?.productId
  const sizes = Array.isArray(product?.sizes) ? product.sizes : []
  const colors = Array.isArray(product?.colors) ? product.colors : []
  const [selections, setSelections] = useState({})
  const saved = selections[productId] ?? { size: '', color: '' }
  const size = sizes.includes(saved.size) ? saved.size : ''
  const color = colors.includes(saved.color) ? saved.color : ''

  const selectSize = (nextSize) => {
    setSelections((current) => {
      const currentSelection = current[productId] ?? { size: '', color: '' }
      if (!sizes.includes(nextSize)) return current
      const stock = colors.length > 0 && currentSelection.color
        ? getVariantStock(product, nextSize, currentSelection.color)
        : getVariantStock(product, nextSize, colors[0] ?? '')
      if (Number.isInteger(stock) && stock === 0) {
        return { ...current, [productId]: { ...currentSelection, size: nextSize, color: '' } }
      }
      return { ...current, [productId]: { ...currentSelection, size: nextSize } }
    })
  }

  const selectColor = (nextColor) => {
    setSelections((current) => {
      const currentSelection = current[productId] ?? { size: '', color: '' }
      if (!colors.includes(nextColor)) return current
      const stock = sizes.length > 0 && currentSelection.size
        ? getVariantStock(product, currentSelection.size, nextColor)
        : getVariantStock(product, sizes[0] ?? '', nextColor)
      if (Number.isInteger(stock) && stock === 0) {
        return { ...current, [productId]: { ...currentSelection, size: '', color: nextColor } }
      }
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
