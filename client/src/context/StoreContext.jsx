import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { apiRequest, logout as endSession, restoreSession } from '../lib/authApi.js'

const StoreContext = createContext(null)

function readSaved(key, fallback) {
  try {
    const saved = window.localStorage.getItem(key)
    return saved ? JSON.parse(saved) : fallback
  } catch {
    return fallback
  }
}

export function StoreProvider({ children }) {
  const [cart, setCart] = useState(() => readSaved('common-form-cart', []))
  const [cartSummary, setCartSummary] = useState(null)
  const [cartLoading, setCartLoading] = useState(false)
  const [wishlist, setWishlist] = useState(() => readSaved('common-form-wishlist', []))
  const [customer, setCustomerState] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [lastOrder, setLastOrder] = useState(() => readSaved('common-form-order', null))
  const [notice, setNotice] = useState('')

  const setCustomer = useCallback((nextCustomer) => {
    setCustomerState(nextCustomer)
    setCartLoading(Boolean(nextCustomer))
    if (nextCustomer) setWishlist(nextCustomer.wishlist ?? [])
  }, [])

  useEffect(() => window.localStorage.setItem('common-form-cart', JSON.stringify(cart)), [cart])
  useEffect(() => window.localStorage.setItem('common-form-wishlist', JSON.stringify(wishlist)), [wishlist])
  useEffect(() => window.localStorage.setItem('common-form-order', JSON.stringify(lastOrder)), [lastOrder])

  useEffect(() => {
    let active = true
    restoreSession().then((session) => {
      if (active && session?.user) setCustomer(session.user)
    }).finally(() => {
      if (active) setAuthLoading(false)
    })
    return () => { active = false }
  }, [setCustomer])

  useEffect(() => {
    if (!customer?.id) return undefined
    let active = true
    apiRequest('/cart').then((result) => {
      if (!active) return
      setCart(result.data.items.map((item) => ({ ...item, id: item.productId })))
      setCartSummary(result.data.summary)
    }).catch((error) => {
      if (active) setNotice(error.message || 'Could not load your saved cart.')
    }).finally(() => {
      if (active) setCartLoading(false)
    })
    return () => { active = false }
  }, [customer?.id])

  const logout = async () => {
    try {
      await endSession()
    } catch {
    } finally {
      setCustomer(null)
      setCart([])
      setCartSummary(null)
      setCartLoading(false)
      setWishlist([])
    }
  }

  const applyCartResponse = (result) => {
    setCart(result.data.items.map((item) => ({ ...item, id: item.productId })))
    setCartSummary(result.data.summary)
  }

  const refreshCart = async () => {
    if (!customer?.id) return false
    setCartLoading(true)
    try {
      const result = await apiRequest('/cart')
      applyCartResponse(result)
      return true
    } catch (error) {
      setNotice(error.message || 'Could not refresh your cart.')
      return false
    } finally {
      setCartLoading(false)
    }
  }

  const addToCart = async (product, size, color, quantity = 1) => {
    const selectedSize = size ?? (product.sizes?.includes('M') ? 'M' : product.sizes?.[0] ?? 'One size')
    const selectedColor = color ?? product.colors?.[0] ?? product.color ?? 'Default'
    const quantityToAdd = Math.max(1, Math.floor(Number(quantity) || 1))
    const id = product.productId ?? product.id
    if (customer) {
      try {
        const result = await apiRequest('/cart/items', { method: 'POST', body: { productId: id, size: selectedSize, color: selectedColor, quantity: quantityToAdd } })
        applyCartResponse(result)
      } catch (error) {
        setNotice(error.message || 'Could not add this item to your cart.')
        return false
      }
    } else {
      const existing = cart.find((item) => item.id === id && item.size === selectedSize && item.color === selectedColor)
      const nextQuantity = (existing?.quantity ?? 0) + quantityToAdd
      if (nextQuantity > (product.stock ?? 10)) {
        setNotice(`Only ${product.stock ?? 10} of this product are currently available.`)
        return false
      }
      setCart(existing
        ? cart.map((item) => item === existing ? { ...item, quantity: nextQuantity } : item)
        : [...cart, { id, size: selectedSize, color: selectedColor, quantity: quantityToAdd }])
    }
    setNotice(`${product.name} added to your bag`)
    return true
  }

  const updateCartItem = async (item, updates) => {
    if (customer) {
      try {
        const result = await apiRequest(`/cart/items/${item.itemId}`, { method: 'PATCH', body: updates })
        applyCartResponse(result)
        return true
      } catch (error) {
        setNotice(error.message || 'Could not update this cart item.')
        return false
      }
    }

    const sameLine = (other) => item.itemId
      ? other.itemId === item.itemId
      : other.id === item.id && other.size === item.size && other.color === item.color
    const current = cart.find(sameLine)
    if (!current) return false
    const product = item.product ?? current.product
    const size = updates.size ?? item.size
    const color = updates.color ?? item.color
    const quantity = updates.quantity ?? item.quantity
    if (quantity > (product.stock ?? 10)) {
      setNotice(`Only ${product.stock ?? 10} of this product are currently available.`)
      return false
    }
    const duplicate = cart.find((other) => !sameLine(other) && other.id === item.id && other.size === size && other.color === color)
    if (duplicate) {
      const mergedQuantity = duplicate.quantity + quantity
      if (mergedQuantity > (product.stock ?? 10)) {
        setNotice(`Only ${product.stock ?? 10} of this product are currently available.`)
        return false
      }
      setCart(cart.filter((other) => !sameLine(other)).map((other) => other === duplicate ? { ...other, quantity: mergedQuantity } : other))
    } else {
      setCart(cart.map((other) => sameLine(other) ? { ...other, size, color, quantity } : other))
    }
    return true
  }

  const updateQuantity = (item, quantity) => updateCartItem(item, { quantity })
  const updateVariant = (item, variant) => updateCartItem(item, variant)

  const removeCartItem = async (item) => {
    if (customer) {
      try {
        const result = await apiRequest(`/cart/items/${item.itemId}`, { method: 'DELETE' })
        applyCartResponse(result)
      } catch (error) {
        setNotice(error.message || 'Could not remove this item.')
        return false
      }
    } else {
      const sameLine = (current) => item.itemId
        ? current.itemId === item.itemId
        : current.id === item.id && current.size === item.size && current.color === item.color
      setCart(cart.filter((current) => !sameLine(current)))
    }
    setNotice('Item removed from your bag')
    return true
  }

  const toggleWishlist = async (product) => {
    const isSaved = wishlist.includes(product.id)
    if (customer) {
      try {
        await apiRequest(`/users/me/wishlist/${encodeURIComponent(product.id)}`, { method: isSaved ? 'DELETE' : 'PUT' })
      } catch (error) {
        setNotice(error.message || 'Could not update your wishlist.')
        return
      }
    }
    setWishlist((current) => isSaved ? current.filter((id) => id !== product.id) : [...current, product.id])
    setNotice(isSaved ? 'Removed from your saved pieces' : 'Saved to your wishlist')
  }

  const placeOrder = (details, total) => {
    const order = {
      id: `CF-${Date.now().toString().slice(-7)}`,
      name: details.name,
      email: details.email,
      total,
      status: 'Order confirmed',
      placedAt: new Date().toISOString(),
    }
    setLastOrder(order)
    setCart([])
    return order
  }

  const cartCount = cart.reduce((total, item) => total + item.quantity, 0)

  return (
    <StoreContext.Provider value={{ cart, cartCount, cartSummary, cartLoading, wishlist, customer, setCustomer, authLoading, logout, lastOrder, notice, setNotice, addToCart, updateQuantity, updateVariant, removeCartItem, toggleWishlist, placeOrder, refreshCart }}>
      {children}
    </StoreContext.Provider>
  )
}

export function useStore() {
  const context = useContext(StoreContext)
  if (!context) throw new Error('useStore must be used within StoreProvider')
  return context
}