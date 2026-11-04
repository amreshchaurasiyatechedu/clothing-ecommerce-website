import { useCallback, useEffect, useRef, useState } from 'react'
import { apiRequest, logout as endSession, restoreSession } from '../lib/authApi.js'
import { normalizeCatalogProduct } from '../lib/catalogProducts.js'
import { isProductActive, isVariantPurchasable } from '../lib/inventory.js'
import { StoreContext } from './StoreContext.js'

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
  const cartRef = useRef(cart)
  const [cartSummary, setCartSummary] = useState(null)
  const [cartLoading, setCartLoading] = useState(false)
  const [wishlist, setWishlist] = useState(() => readSaved('common-form-wishlist', []))
  const [customer, setCustomerState] = useState(null)
  const customerIdRef = useRef(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [catalogProducts, setCatalogProducts] = useState([])
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [catalogError, setCatalogError] = useState('')
  const catalogRequest = useRef(null)
  const [lastOrder, setLastOrder] = useState(() => readSaved('common-form-order', null))
  const [notice, setNotice] = useState('')

  const fetchCatalog = useCallback(async () => {
    if (catalogRequest.current) return catalogRequest.current
    catalogRequest.current = (async () => {
      const firstPage = await apiRequest('/products?page=1&limit=100', { auth: false })
      if (!Array.isArray(firstPage?.data) || !Number.isInteger(firstPage.pagination?.totalPages)) {
        throw new Error('The store API returned an invalid product catalogue.')
      }
      const pages = await Promise.all(Array.from({ length: Math.max(0, firstPage.pagination.totalPages - 1) }, (_, index) =>
        apiRequest(`/products?page=${index + 2}&limit=100`, { auth: false }),
      ))
      if (pages.some((page) => !Array.isArray(page?.data))) {
        throw new Error('The store API returned an incomplete product catalogue.')
      }
      return [...firstPage.data, ...pages.flatMap((page) => page.data)]
        .map(normalizeCatalogProduct)
        .filter((product) => product.id)
    })()
    try {
      return await catalogRequest.current
    } finally {
      catalogRequest.current = null
    }
  }, [])

  const reloadCatalog = useCallback(async () => {
    setCatalogLoading(true)
    setCatalogError('')
    try {
      setCatalogProducts(await fetchCatalog())
    } catch (error) {
      setCatalogError(error.message || 'Could not load products from the store API.')
    } finally {
      setCatalogLoading(false)
    }
  }, [fetchCatalog])

  const syncGuestCart = useCallback(async (guestItems) => {
    if (!guestItems.length) return true
    let migrationId
    try {
      migrationId = window.localStorage.getItem('common-form-cart-migration-id')
      if (!migrationId) {
        migrationId = window.crypto.randomUUID()
        window.localStorage.setItem('common-form-cart-migration-id', migrationId)
      }
    } catch (error) {
      setNotice(`Could not prepare your saved bag for sign-in: ${error.message}`)
      return false
    }

    setCartLoading(true)
    try {
      const result = await apiRequest('/cart/merge-guest', {
        method: 'POST',
        body: {
          migrationId,
          items: guestItems.map((item) => ({
            productId: item.productId ?? item.id,
            size: item.size,
            color: item.color,
            quantity: item.quantity,
          })),
        },
      })
      setCart(result.data.items.map((item) => ({ ...item, id: item.productId })))
      setCartSummary(result.data.summary)
      window.localStorage.removeItem('common-form-cart-migration-id')
      setNotice('Your saved bag is now synced to your account.')
      return true
    } catch (error) {
      setNotice(error.message || 'Could not sync your saved bag. Retry from your bag before checkout.')
      return false
    } finally {
      setCartLoading(false)
    }
  }, [])

  const setCustomer = useCallback((nextCustomer) => {
    const nextCustomerId = nextCustomer?.id ?? null
    const changedCustomer = customerIdRef.current !== nextCustomerId
    customerIdRef.current = nextCustomerId
    setCustomerState(nextCustomer)
    if (changedCustomer) setCartLoading(Boolean(nextCustomer))
    if (nextCustomer) setWishlist(nextCustomer.wishlist ?? [])
  }, [])

  useEffect(() => {
    cartRef.current = cart
    window.localStorage.setItem('common-form-cart', JSON.stringify(cart))
  }, [cart])
  useEffect(() => window.localStorage.setItem('common-form-wishlist', JSON.stringify(wishlist)), [wishlist])
  useEffect(() => window.localStorage.setItem('common-form-order', JSON.stringify(lastOrder)), [lastOrder])

  useEffect(() => {
    let active = true
    fetchCatalog().then((products) => {
      if (active) setCatalogProducts(products)
    }).catch((error) => {
      if (active) setCatalogError(error.message || 'Could not load products from the store API.')
    }).finally(() => {
      if (active) setCatalogLoading(false)
    })
    return () => { active = false }
  }, [fetchCatalog])

  useEffect(() => {
    const refreshWhenFocused = () => { void reloadCatalog() }
    window.addEventListener('focus', refreshWhenFocused)
    return () => window.removeEventListener('focus', refreshWhenFocused)
  }, [reloadCatalog])

  useEffect(() => {
    let active = true
    restoreSession().then((session) => {
      if (active && session?.user) setCustomer(session.user)
    }).catch((error) => {
      if (active) setNotice(error.message || 'Could not restore your sign-in session. Please try signing in again.')
    }).finally(() => {
      if (active) setAuthLoading(false)
    })
    return () => { active = false }
  }, [setCustomer])

  useEffect(() => {
    if (!customer?.id) return undefined
    let active = true
    const guestItems = cartRef.current.filter((item) => !item.itemId)
    const loadCart = async () => {
      if (guestItems.length) {
        const synced = await syncGuestCart(guestItems)
        if (!active || synced) return
      }
      try {
        const result = await apiRequest('/cart')
        if (active) {
          const serverItems = result.data.items.map((item) => ({ ...item, id: item.productId }))
          setCart(guestItems.length ? [...serverItems, ...guestItems] : serverItems)
          setCartSummary(result.data.summary)
        }
      } catch (error) {
        if (active) setNotice(error.message || 'Could not load your saved cart.')
      } finally {
        if (active) setCartLoading(false)
      }
    }
    void loadCart()
    return () => { active = false }
  }, [customer?.id, syncGuestCart])

  const logout = async () => {
    try {
      await endSession()
    } catch (error) {
      setNotice(error.message || 'Could not reach the API to end your session.')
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
    const selectedSize = size
    const selectedColor = color
    const quantityToAdd = Number(quantity)
    const id = product.productId ?? product.id
    if (!id) {
      setNotice('This product could not be identified. Please refresh and try again.')
      return false
    }
    if (!isProductActive(product) || product.isAvailable !== true) {
      setNotice('This product is currently unavailable.')
      return false
    }
    if (!Number.isInteger(quantityToAdd) || quantityToAdd < 1) {
      setNotice('Choose a valid whole-number quantity.')
      return false
    }
    if (!isVariantPurchasable(product, selectedSize, selectedColor, quantityToAdd)) {
      if (product.isAvailable !== true) setNotice('This product is currently unavailable.')
      else {
        const missing = [
          Array.isArray(product.sizes) && product.sizes.length > 0 && !selectedSize ? 'size' : '',
          Array.isArray(product.colors) && product.colors.length > 0 && !selectedColor ? 'color' : '',
        ].filter(Boolean)
        setNotice(missing.length ? `Choose a ${missing.join(' and ')} for this product.` : 'Choose a valid, available size and color combination.')
      }
      return false
    }
    if (customer) {
      const pendingGuestItems = cart.filter((item) => !item.itemId)
      if (pendingGuestItems.length && !(await syncGuestCart(pendingGuestItems))) return false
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
      if (!isVariantPurchasable(product, selectedSize, selectedColor, nextQuantity)) {
        setNotice(product.isAvailable !== true ? 'This product is currently unavailable.' : 'Choose a valid size and color for this product.')
        return false
      }
      setCart(existing
        ? cart.map((item) => item === existing ? { ...item, quantity: nextQuantity } : item)
        : [...cart, { id, size: selectedSize, color: selectedColor, quantity: quantityToAdd }])
    }
    setNotice('Added to your bag successfully!')
    return true
  }

  const updateCartItem = async (item, updates) => {
    if (customer && item.itemId) {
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
    const product = item.product ?? current.product ?? catalogProducts.find((entry) => entry.id === (item.productId ?? item.id))
    if (!product) {
      setNotice('Product details are unavailable. Reload the shop and try again.')
      return false
    }
    const size = updates.size ?? item.size
    const color = updates.color ?? item.color
    const quantity = updates.quantity ?? item.quantity
    if (!isVariantPurchasable(product, size, color, quantity)) {
      setNotice(product.isAvailable !== true ? 'This product is currently unavailable.' : 'Choose a valid size and color for this product.')
      return false
    }
    const duplicate = cart.find((other) => !sameLine(other) && other.id === item.id && other.size === size && other.color === color)
    if (duplicate) {
      const mergedQuantity = duplicate.quantity + quantity
      if (!isVariantPurchasable(product, size, color, mergedQuantity)) {
        setNotice(product.isAvailable !== true ? 'This product is currently unavailable.' : 'Choose a valid size and color for this product.')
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
    if (customer && item.itemId) {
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

  const clearCart = async () => {
    setCartLoading(true)
    if (customer) {
      try {
        const result = await apiRequest('/cart', { method: 'DELETE' })
        applyCartResponse(result)
      } catch (error) {
        setNotice(error.message || 'Could not clear your bag.')
        return false
      } finally {
        setCartLoading(false)
      }
    } else {
      setCart([])
      setCartLoading(false)
    }
    setCartSummary(null)
    window.localStorage.removeItem('common-form-cart-migration-id')
    setNotice('Your bag has been cleared.')
    return true
  }

  const retryGuestCartSync = useCallback(() => {
    const guestItems = cart.filter((item) => !item.itemId)
    return syncGuestCart(guestItems)
  }, [cart, syncGuestCart])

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
    <StoreContext.Provider value={{ cart, cartCount, cartSummary, cartLoading, wishlist, customer, setCustomer, authLoading, catalogProducts, catalogLoading, catalogError, reloadCatalog, logout, lastOrder, notice, setNotice, addToCart, updateQuantity, updateVariant, removeCartItem, clearCart, retryGuestCartSync, toggleWishlist, placeOrder, refreshCart }}>
      {children}
    </StoreContext.Provider>
  )
}
