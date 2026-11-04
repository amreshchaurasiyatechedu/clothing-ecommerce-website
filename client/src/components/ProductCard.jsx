import { ArrowRight, Eye, Heart, Minus, Plus, ShoppingBag, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useStore } from '../context/useStore.js'
import { formatPrice } from '../data/products.js'
import { getColorSwatch, getProductAvailabilityStatus, isVariantOptionOutOfStock, isVariantPurchasable } from '../lib/inventory.js'
import { useVariantSelection } from '../lib/useVariantSelection.js'

export function ProductCard({ product, rating = product.rating ?? 0, reviewCount = product.reviewCount ?? product.reviews?.length ?? 0 }) {
  const { addToCart, wishlist, toggleWishlist, customer } = useStore()
  const navigate = useNavigate()
  const isSaved = wishlist.includes(product.id)
  const discountPercent = product.discountPercent ?? (product.compareAt > product.price ? Math.round((1 - product.price / product.compareAt) * 100) : 0)
  const colors = product.colors?.length ? product.colors : [product.color].filter(Boolean)
  const sizes = product.sizes?.length ? product.sizes : []
  const { size: selectedSize, color: selectedColor, selectSize, selectColor } = useVariantSelection(product)
  const isSizeAvailable = (size) => !isVariantOptionOutOfStock(product, 'size', size, selectedColor)
  const isColorAvailable = (color) => !isVariantOptionOutOfStock(product, 'color', color, selectedSize)
  const [adding, setAdding] = useState(false)
  const [quantity, setQuantity] = useState(1)
  const quickViewRef = useRef(null)
  const roundedRating = Math.round(Number(rating) || 0)
  const availabilityStatus = getProductAvailabilityStatus(product)
  const isAvailable = availabilityStatus === 'available'
  const canPurchase = isVariantPurchasable(product, selectedSize, selectedColor)
  const missingOptions = [
    sizes.length > 0 && !selectedSize ? 'size' : '',
    colors.length > 0 && !selectedColor ? 'color' : '',
  ].filter(Boolean)
  const addSelectedProduct = async (buyNow = false) => {
    if (adding || !isVariantPurchasable(product, selectedSize, selectedColor, quantity)) return
    setAdding(true)
    try {
      const added = await addToCart(product, selectedSize, selectedColor, quantity)
      if (added) quickViewRef.current?.close()
      if (added && buyNow) {
        if (customer) navigate('/checkout')
        else navigate('/login', { state: { from: '/checkout', message: 'Sign in to continue with your purchase.' } })
      }
    } finally {
      setAdding(false)
    }
  }
  const stockLabel = !isAvailable
      ? 'Unavailable'
      : missingOptions.length
        ? `Choose a ${missingOptions.join(' and ')}`
        : 'Available'
  const handleCardPurchase = () => {
    if (!isAvailable) return
    if (missingOptions.length) {
      quickViewRef.current?.showModal()
      return
    }
    void addSelectedProduct()
  }

  return (
    <article className="product-card">
      <div className="product-image-wrap">
        <Link to={`/products/${product.routeSlug ?? product.id}`} className="product-image-link" aria-label={`View ${product.name}`}>
          <img src={product.image} alt={`${product.name} in ${product.color}`} loading="lazy" />
        </Link>
        {availabilityStatus === 'unavailable' && <span className="product-stock-badge">OUT OF STOCK</span>}
        {(discountPercent > 0 || product.isClearance || product.label || product.isNewArrival || product.isBestSeller) && <div className="product-badges">
          {(discountPercent > 0 || product.isClearance || product.label) && <span className={`product-tag${discountPercent > 0 || product.isClearance ? ' product-tag-sale' : ''}`}>{product.isClearance ? `Clearance${discountPercent > 0 ? ` · ${discountPercent}% off` : ''}` : discountPercent > 0 ? `${discountPercent}% off` : product.label}</span>}
          {product.isNewArrival && <span className="product-tag product-tag-new">New arrival</span>}
          {product.isBestSeller && <span className="product-tag product-tag-best">Best seller</span>}
        </div>}
        <button className={`icon-button save-button${isSaved ? ' is-saved' : ''}`} type="button" onClick={() => toggleWishlist(product)} aria-label={isSaved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}>
          <Heart size={18} fill={isSaved ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="product-card-copy">
        <div className="product-card-heading"><span className="product-brand">{product.brand}</span><Link to={`/products/${product.routeSlug ?? product.id}`} className="product-name">{product.name}</Link></div>
        <div className="product-rating" aria-label={rating > 0 ? `${Number(rating).toFixed(1)} out of 5 stars, ${reviewCount} reviews` : `No ratings, ${reviewCount} reviews`}><span className="rating-stars" aria-hidden="true">{'★'.repeat(roundedRating)}{'☆'.repeat(5 - roundedRating)}</span><span>{rating > 0 ? Number(rating).toFixed(1) : 'No rating'}</span><span>{reviewCount} reviews</span></div>
        <div className="product-card-price"><div className="product-price">{product.compareAt > product.price && <del aria-label={`Original price ${formatPrice(product.compareAt)}`}>{formatPrice(product.compareAt)}</del>}<strong aria-label={`Discounted price ${formatPrice(product.price)}`}>{formatPrice(product.price)}</strong></div>{discountPercent > 0 && <span className="product-savings">{discountPercent}% OFF</span>}</div>
        <div className="product-availability">
          <div className="product-color-availability">
            <span>Color{selectedColor ? `: ${selectedColor}` : ' — choose one'}</span>
            <div className="product-swatches" role="group" aria-label={`Choose a color for ${product.name}`}>
              {colors.map((color) => <button key={color} type="button" className={`product-swatch-option${selectedColor === color ? ' selected' : ''}`} style={{ '--swatch-color': getColorSwatch(color) }} title={color} aria-label={color} aria-pressed={selectedColor === color} disabled={!isColorAvailable(color)} onClick={() => selectColor(color)}><span /></button>)}
            </div>
          </div>
          <div className="product-size-availability">
            <span>Size{selectedSize ? `: ${selectedSize}` : ' — choose one'}</span>
            <div className="product-size-options" role="group" aria-label={`Choose a size for ${product.name}`}>
              {sizes.map((size) => <button key={size} type="button" className={selectedSize === size ? 'selected' : ''} aria-pressed={selectedSize === size} disabled={!isSizeAvailable(size)} onClick={() => selectSize(size)}>{size}</button>)}
            </div>
          </div>
        </div>
        <p className={`product-selection-status${availabilityStatus !== 'available' ? ` ${availabilityStatus}` : ''}`} role="status">{stockLabel}</p>
        <div className="product-card-actions">
          <button type="button" className="button button-dark product-add-button" onClick={handleCardPurchase} disabled={!isAvailable || adding}>
            <ShoppingBag size={15} /> {adding ? 'Adding…' : !isAvailable ? 'Unavailable' : canPurchase ? 'Add to Cart' : 'Choose Options'}
          </button>
          <button type="button" className="button button-outline product-quick-view-button" onClick={() => quickViewRef.current?.showModal()}><Eye size={15} /> Quick View</button>
        </div>
      </div>
      <dialog ref={quickViewRef} className="product-quick-view" aria-labelledby={`quick-view-title-${product.id}`} onClick={(event) => { if (event.target === event.currentTarget) quickViewRef.current?.close() }}>
        <div className="quick-view-content">
          <button className="icon-button quick-view-close" type="button" aria-label="Close quick view" onClick={() => quickViewRef.current?.close()}><X size={18} /></button>
          <img className="quick-view-image" src={product.image} alt={`${product.name} in ${selectedColor || product.color}`} />
          {availabilityStatus === 'unavailable' && <span className="product-stock-badge">UNAVAILABLE</span>}
          <div className="quick-view-details">
            <span className="product-brand">{product.brand}</span>
            <h2 id={`quick-view-title-${product.id}`}>{product.name}</h2>
            <div className="product-rating"><span className="rating-stars">{'★'.repeat(roundedRating)}{'☆'.repeat(5 - roundedRating)}</span><span>{rating > 0 ? Number(rating).toFixed(1) : 'No rating'}</span><span>{reviewCount} reviews</span></div>
            <div className="quick-view-price"><strong>{formatPrice(product.price)}</strong>{product.compareAt > product.price && <del>{formatPrice(product.compareAt)}</del>}{discountPercent > 0 && <span>{discountPercent}% OFF</span>}</div>
            <p className="quick-view-fabric">Fabric: {product.material}</p>
            <p className={`quick-view-stock${availabilityStatus !== 'available' ? ` ${availabilityStatus}` : ''}`} role="status">{stockLabel}</p>
            {colors.length > 0 && <label className="quick-view-select">Color<select value={selectedColor} onChange={(event) => selectColor(event.target.value)}><option value="">Choose a color</option>{colors.map((color) => <option key={color} value={color} disabled={!isColorAvailable(color)}>{color}{isColorAvailable(color) ? '' : ' - Out of Stock'}</option>)}</select></label>}
            {sizes.length > 0 && <label className="quick-view-select">Size<select value={selectedSize} onChange={(event) => selectSize(event.target.value)}><option value="">Choose a size</option>{sizes.map((size) => <option key={size} value={size} disabled={!isSizeAvailable(size)}>{size}{isSizeAvailable(size) ? '' : ' - Out of Stock'}</option>)}</select></label>}
            <div className="quantity-selector" aria-label="Quantity">
              <button type="button" aria-label="Decrease quantity" disabled={quantity <= 1} onClick={() => setQuantity((current) => Math.max(1, current - 1))}><Minus size={15} /></button>
              <span>{quantity}</span>
              <button type="button" aria-label="Increase quantity" onClick={() => setQuantity((current) => current + 1)}><Plus size={15} /></button>
            </div>
            <button className="button button-dark quick-view-add" type="button" disabled={!canPurchase || adding} onClick={() => void addSelectedProduct()}>
              <ShoppingBag size={15} /> {adding ? 'Adding…' : !isAvailable ? 'Unavailable' : canPurchase ? 'Add to Cart' : 'Choose options'}
            </button>
            <button className="button button-buy-now quick-view-add" type="button" disabled={!canPurchase || adding} onClick={() => void addSelectedProduct(true)}>
              {adding ? 'Adding…' : !isAvailable ? 'Unavailable' : canPurchase ? 'Buy now' : 'Choose options'} <ArrowRight size={16} />
            </button>
            <Link className="text-link" to={`/products/${product.routeSlug ?? product.id}`} onClick={() => quickViewRef.current?.close()}>View full details</Link>
          </div>
        </div>
      </dialog>
    </article>
  )
}