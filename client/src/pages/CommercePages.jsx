import { ArrowRight, Check, Heart, Minus, PackageCheck, Plus, ShoppingBag, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ProductCard } from '../components/ProductCard.jsx'
import { mapRecommendationProducts } from '../components/recommendationProducts.js'
import { CatalogStatus } from '../components/CatalogStatus.jsx'
import { useStore } from '../context/useStore.js'
import { apiAssetUrl, apiRequest } from '../lib/authApi.js'
import { formatPrice } from '../data/products.js'

function OrderSummary({ summary, subtotal = 0, shipping = 0 }) {
  const totals = summary ?? { originalSubtotal: subtotal, discount: 0, deliveryCharge: shipping, total: subtotal + shipping }
  return <div className="order-summary"><div><span>Subtotal</span><strong>{formatPrice(totals.originalSubtotal)}</strong></div>{totals.discount > 0 && <div className="discount-total"><span>Discount</span><strong>−{formatPrice(totals.discount)}</strong></div>}<div><span>Delivery</span><strong>{totals.deliveryCharge ? formatPrice(totals.deliveryCharge) : 'Complimentary'}</strong></div><div className="summary-total"><span>Total</span><strong>{formatPrice(totals.total)}</strong></div><p>Taxes calculated at checkout.</p></div>
}

function getCartLines(cart, products) {
  return cart.map((item) => {
    const id = item.productId ?? item.id
    const catalogProduct = products.find((product) => product.id === id)
    if (!catalogProduct && !item.name) return null
    const color = catalogProduct?.colors?.length
      ? catalogProduct.colors.includes(item.color) ? item.color : catalogProduct.colors[0]
      : item.color ?? catalogProduct?.color ?? ''
    const unitPrice = catalogProduct?.price ?? item.unitPrice ?? 0
    const regularPrice = catalogProduct?.compareAt ?? item.regularPrice ?? unitPrice
    const product = {
      ...catalogProduct,
      id,
      name: catalogProduct?.name ?? item.name ?? id,
      image: catalogProduct?.image || apiAssetUrl(item.image),
      category: catalogProduct?.category ?? item.category ?? 'Clothing',
      price: unitPrice,
      compareAt: regularPrice > unitPrice ? regularPrice : null,
      stock: catalogProduct?.stock ?? item.availableStock ?? null,
      variantInventory: catalogProduct?.variantInventory ?? [],
      isAvailable: catalogProduct?.isAvailable ?? item.isAvailable === true,
      sizes: catalogProduct?.sizes?.length ? catalogProduct.sizes : item.sizes ?? [],
      colors: catalogProduct?.colors?.length ? catalogProduct.colors : item.colors ?? [],
      color,
    }
    const availableStock = null
    const isAvailable = catalogProduct?.isAvailable ?? item.isAvailable === true
    const exceedsStock = !isAvailable || (Number.isInteger(availableStock) && item.quantity > availableStock)
    return { ...item, id, itemId: item.itemId ?? null, color, availableStock, isAvailable, exceedsStock, product }
  }).filter(Boolean)
}

function getCartSummary(lines, serverSummary) {
  if (serverSummary) return serverSummary
  const originalSubtotal = lines.reduce((total, item) => total + (item.product.compareAt ?? item.product.price) * item.quantity, 0)
  const subtotal = lines.reduce((total, item) => total + item.product.price * item.quantity, 0)
  const discount = originalSubtotal - subtotal
  const deliveryCharge = subtotal === 0 || subtotal >= 5000 ? 0 : 149
  return { originalSubtotal, subtotal, discount, deliveryCharge, total: subtotal + deliveryCharge }
}

export function CartPage() {
  const { cart, cartSummary, cartLoading, catalogProducts, catalogLoading, catalogError, reloadCatalog, updateQuantity, updateVariant, removeCartItem, clearCart, retryGuestCartSync, customer } = useStore()
  const navigate = useNavigate()
  const lines = getCartLines(cart, catalogProducts)
  const hasPendingGuestItems = Boolean(customer && lines.some((line) => !line.itemId))
  const summary = getCartSummary(lines, customer && !hasPendingGuestItems ? cartSummary : null)
  const hasStockIssue = lines.some((line) => line.exceedsStock) || hasPendingGuestItems
  if (catalogLoading || catalogError || catalogProducts.length === 0) return <CatalogStatus loading={catalogLoading} error={catalogError} empty={catalogProducts.length === 0} onRetry={() => void reloadCatalog()} />
  if (cartLoading) return <section className="empty-state page-shell"><span className="eyebrow">Your bag</span><h1>One moment.</h1><p>Loading your saved cart.</p></section>
  if (!lines.length) return <section className="empty-state page-shell"><span className="eyebrow">Your bag / 00</span><ShoppingBag size={30} strokeWidth={1.2} /><h1>Room for something good.</h1><p>Your bag is taking a breather. Let's find it a few things to do.</p><Link to="/shop" className="button button-dark">Explore the collection <ArrowRight size={17} /></Link></section>

  return <section className="page-shell commerce-page"><div className="page-title-row"><div><span className="eyebrow">Your bag / {String(lines.length).padStart(2, '0')}</span><h1>The good stuff.</h1></div><div className="cart-page-actions"><Link to="/shop" className="text-link">Keep browsing <ArrowRight size={16} /></Link><button type="button" className="text-link" disabled={cartLoading} onClick={() => void clearCart()}>Clear bag</button></div></div><div className="cart-layout"><div className="cart-lines">{lines.map((line) => <CartItemRow key={`${line.product.id}-${line.itemId ?? `${line.size}-${line.color}`}`} line={line} updateQuantity={updateQuantity} updateVariant={updateVariant} removeCartItem={removeCartItem} />)}</div><aside className="cart-sidebar"><span className="eyebrow">A good choice</span><h2>Order summary</h2><OrderSummary summary={summary} />{hasPendingGuestItems && <div className="cart-stock-warning" role="alert"><p>Your saved items still need to sync to your account.</p><button type="button" className="text-link" disabled={cartLoading} onClick={() => void retryGuestCartSync()}>Retry bag sync</button></div>}{hasStockIssue && !hasPendingGuestItems && <p className="cart-stock-warning" role="alert">Update unavailable quantities before checkout.</p>}<button type="button" className="button button-dark checkout-button" disabled={hasStockIssue} onClick={() => navigate('/checkout')}>Continue to checkout <ArrowRight size={16} /></button><p className="secure-note">Secure checkout · Easy 30-day returns</p></aside></div></section>
}

function CartItemRow({ line, updateQuantity, updateVariant, removeCartItem }) {
  const { product, quantity, size, color, availableStock } = line
  return <article className="cart-line"><Link to={`/products/${product.routeSlug ?? product.id}`} className="cart-line-image"><img src={product.image} alt={product.name} /></Link>  <div className="cart-line-info"><span className="eyebrow">{product.category}</span><Link className="cart-line-name" to={`/products/${product.routeSlug ?? product.id}`}>{product.name}</Link><div className="cart-variant-controls"><label>Color<select aria-label={`Color for ${product.name}`} value={color} onChange={(event) => void updateVariant(line, { color: event.target.value })}>{product.colors.map((option) => <option key={option} value={option}>{option}</option>)}</select></label><label>Size<select aria-label={`Size for ${product.name}`} value={size} onChange={(event) => void updateVariant(line, { size: event.target.value })}>{product.sizes.map((option) => <option key={option} value={option}>{option}</option>)}</select></label></div><span className={`cart-stock${line.exceedsStock ? ' cart-stock-warning' : ''}`}>{!line.isAvailable ? 'Out of stock' : Number.isInteger(availableStock) ? line.exceedsStock ? `Only ${availableStock} currently available` : `${availableStock} available` : 'Available · quantity not tracked'}</span><div className="quantity-control"><button type="button" aria-label={`Decrease quantity for ${product.name}`} onClick={() => void (quantity === 1 ? removeCartItem(line) : updateQuantity(line, quantity - 1))}>{quantity === 1 ? <Trash2 size={14} /> : <Minus size={14} />}</button><span>{quantity}</span><button type="button" aria-label={`Increase quantity for ${product.name}`} disabled={!line.isAvailable || (Number.isInteger(availableStock) && quantity >= availableStock)} onClick={() => void updateQuantity(line, quantity + 1)}><Plus size={14} /></button></div><button type="button" className="cart-remove-button" onClick={() => void removeCartItem(line)}>Remove</button></div><strong className="cart-line-price">{formatPrice(product.price * quantity)}</strong></article>
}

export function WishlistPage() {
  const { wishlist, customer, authLoading, catalogProducts, catalogLoading, catalogError, reloadCatalog, addToCart, toggleWishlist } = useStore()
  const [savedProducts, setSavedProducts] = useState([])
  const [loadedCustomerId, setLoadedCustomerId] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!customer?.id) return undefined
    let active = true
    apiRequest('/users/me/wishlist').then((result) => {
      if (!active) return
      setSavedProducts(mapRecommendationProducts(result.data))
    }).catch((requestError) => {
      if (active) {
        setSavedProducts([])
        setError(requestError.message || 'Could not load your wishlist.')
      }
    }).finally(() => {
      if (active) setLoadedCustomerId(customer.id)
    })
    return () => { active = false }
  }, [customer?.id, wishlist])

  const visibleProducts = customer ? savedProducts : catalogProducts.filter((product) => wishlist.includes(product.id))
  const loading = Boolean(customer?.id) && loadedCustomerId !== customer.id

  if (catalogLoading || catalogError || catalogProducts.length === 0) return <CatalogStatus loading={catalogLoading} error={catalogError} empty={catalogProducts.length === 0} onRetry={() => void reloadCatalog()} />
  if (authLoading || loading) return <section className="empty-state page-shell"><span className="eyebrow">Your wishlist</span><h1>One moment.</h1><p>Loading your saved pieces.</p></section>

  const moveToCart = async (product) => {
    const added = await addToCart(product)
    if (added) await toggleWishlist(product)
  }

  return <section className="page-shell commerce-page"><div className="page-title-row"><div><span className="eyebrow">The pieces you picked out</span><h1>Your saved list.</h1></div><span className="saved-count">{String(visibleProducts.length).padStart(2, '0')} saved</span></div>{error && <p className="dashboard-error" role="alert">{error}</p>}{visibleProducts.length ? <div className="product-grid catalog-grid">{visibleProducts.map((product) => <article className="wishlist-product" key={product.id}><ProductCard product={product} /><button className="button button-outline wishlist-move-button" type="button" onClick={() => void moveToCart(product)} disabled={product.isAvailable !== true}><ShoppingBag size={15} /> Move to bag</button></article>)}</div> : <div className="empty-state compact-empty"><Heart size={29} strokeWidth={1.2} /><span className="eyebrow">A good thing takes time</span><h2>Keep the ones you love close.</h2><p>Tap the heart on a piece to save it for later.</p><Link to="/shop" className="button button-dark">Find your favorites <ArrowRight size={17} /></Link></div>}</section>
}

export function CheckoutPage() {
  const { cart, cartSummary, cartLoading, catalogProducts, catalogLoading, catalogError, reloadCatalog, customer, placeOrder } = useStore()
  const navigate = useNavigate()
  const lines = getCartLines(cart, catalogProducts)
  const summary = getCartSummary(lines, customer ? cartSummary : null)
  const subtotal = summary.subtotal
  const shipping = summary.deliveryCharge
  const hasStockIssue = lines.some((line) => line.exceedsStock)
  const [details, setDetails] = useState({ name: '', email: '', address: '', city: '', postal: '' })
  if (catalogLoading || catalogError || catalogProducts.length === 0) return <CatalogStatus loading={catalogLoading} error={catalogError} empty={catalogProducts.length === 0} onRetry={() => void reloadCatalog()} />
  if (cartLoading) return <section className="empty-state page-shell"><span className="eyebrow">Checkout</span><h1>One moment.</h1><p>Loading your saved cart.</p></section>
  if (!lines.length) return <section className="empty-state page-shell"><span className="eyebrow">Checkout</span><h1>Your bag is empty.</h1><p>Add something good before heading this way.</p><Link to="/shop" className="button button-dark">Shop the collection</Link></section>
  if (hasStockIssue) return <section className="empty-state page-shell"><span className="eyebrow">Inventory update</span><h1>Let's adjust your bag.</h1><p>One or more quantities are no longer available. Update your cart before continuing.</p><Link to="/cart" className="button button-dark">Review your cart</Link></section>

  const update = (event) => setDetails({ ...details, [event.target.name]: event.target.value })
  const submitOrder = (event) => {
    event.preventDefault()
    const order = placeOrder(details, subtotal + shipping)
    navigate(`/orders/track?order=${order.id}`)
  }
  return <section className="page-shell commerce-page"><div className="page-title-row"><div><span className="eyebrow">Almost yours</span><h1>Checkout.</h1></div><Link to="/cart" className="text-link">Back to your bag</Link></div><form className="checkout-layout" onSubmit={submitOrder}><div className="checkout-form"><div className="form-section-heading"><span className="step-number">01</span><div><h2>Where should we send it?</h2><p>We'll only use these details for your order.</p></div></div><div className="form-grid"><label className="field field-wide">Full name<input name="name" value={details.name} onChange={update} autoComplete="name" required /></label><label className="field field-wide">Email address<input name="email" type="email" value={details.email} onChange={update} autoComplete="email" required /></label><label className="field field-wide">Street address<input name="address" value={details.address} onChange={update} autoComplete="street-address" required /></label><label className="field">City<input name="city" value={details.city} onChange={update} autoComplete="address-level2" required /></label><label className="field">Postal code<input name="postal" value={details.postal} onChange={update} autoComplete="postal-code" required /></label></div><div className="payment-preview"><span className="step-number">02</span><div><h2>Payment</h2><p>Payment gateway will be connected in a later step.</p></div><span className="payment-pill">Demo checkout</span></div><button className="button button-dark place-order" type="submit">Place demo order <ArrowRight size={17} /></button><p className="demo-disclaimer">This step records a local demo order only. No payment is collected.</p></div><aside className="checkout-sidebar"><span className="eyebrow">In your bag</span><h2>Order summary</h2><div className="checkout-items">{lines.map(({ product, quantity, size, color }) => <div className="checkout-item" key={`${product.id}-${size}-${color}`}><img src={product.image} alt="" /><span>{product.name}<small>{color} · Size {size} · Qty {quantity}</small></span><strong>{formatPrice(product.price * quantity)}</strong></div>)}</div><OrderSummary summary={summary} /></aside></form></section>
}

export function TrackingPage() {
  const { lastOrder } = useStore()
  if (!lastOrder) return <section className="empty-state page-shell"><PackageCheck size={32} strokeWidth={1.2} /><span className="eyebrow">Order tracking</span><h1>Nothing to track yet.</h1><p>Place an order and its progress will show up here.</p><Link to="/shop" className="button button-dark">Browse the collection</Link></section>
  return <section className="page-shell tracking-page"><span className="eyebrow">Your order / {lastOrder.id}</span><h1>It's in good hands.</h1><p className="tracking-lead">Thanks, {lastOrder.name}. Your order is confirmed and we'll send updates to {lastOrder.email}.</p><div className="tracking-panel"><div className="tracking-status"><span className="tracking-check"><Check size={20} /></span><div><span className="eyebrow">Latest update</span><h2>{lastOrder.status}</h2><p>{new Date(lastOrder.placedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</p></div></div><div className="tracking-steps"><div className="tracking-step complete"><span><Check size={13} /></span><div><strong>Order confirmed</strong><small>Your order is with us.</small></div></div><div className="tracking-step"><span>02</span><div><strong>Getting ready</strong><small>We'll pack it with care.</small></div></div><div className="tracking-step"><span>03</span><div><strong>On its way</strong><small>Good things are coming.</small></div></div></div><div className="tracking-total"><span>Order total</span><strong>{formatPrice(lastOrder.total)}</strong></div></div><Link className="text-link" to="/shop">Back to the collection <ArrowRight size={16} /></Link></section>
}