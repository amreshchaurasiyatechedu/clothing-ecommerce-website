import { Eye, Heart, ShoppingBag, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../context/StoreContext.jsx'
import { formatPrice } from '../data/products.js'

export function ProductCard({ product, rating = product.rating ?? 0, reviewCount = product.reviewCount ?? product.reviews?.length ?? 0 }) {
  const { addToCart, wishlist, toggleWishlist } = useStore()
  const isSaved = wishlist.includes(product.id)
  const discountPercent = product.discountPercent ?? (product.compareAt > product.price ? Math.round((1 - product.price / product.compareAt) * 100) : 0)
  const colors = product.colors?.length ? product.colors : [product.color].filter(Boolean)
  const sizes = product.sizes?.length ? product.sizes : ['One size']
  const [selectedColor, setSelectedColor] = useState(colors[0] ?? 'Default')
  const [selectedSize, setSelectedSize] = useState(sizes.includes('M') ? 'M' : sizes[0])
  const quickViewRef = useRef(null)
  const roundedRating = Math.round(Number(rating) || 0)
  const stock = product.stock ?? 10
  const addSelectedProduct = async () => {
    const added = await addToCart(product, selectedSize, selectedColor)
    if (added) quickViewRef.current?.close()
  }

  return (
    <article className="product-card">
      <div className="product-image-wrap">
        <Link to={`/products/${product.id}`} className="product-image-link" aria-label={`View ${product.name}`}>
          <img src={product.image} alt={`${product.name} in ${product.color}`} loading="lazy" />
        </Link>
        {(discountPercent > 0 || product.isClearance || product.label) && <span className={`product-tag${discountPercent > 0 || product.isClearance ? ' product-tag-sale' : ''}`}>{product.isClearance ? `Clearance${discountPercent > 0 ? ` · ${discountPercent}% off` : ''}` : discountPercent > 0 ? `${discountPercent}% off` : product.label}</span>}
        <button className={`icon-button save-button${isSaved ? ' is-saved' : ''}`} type="button" onClick={() => toggleWishlist(product)} aria-label={isSaved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}>
          <Heart size={18} fill={isSaved ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="product-card-copy">
        <div className="product-card-heading"><span className="product-brand">{product.brand}</span><Link to={`/products/${product.id}`} className="product-name">{product.name}</Link></div>
        <div className="product-rating" aria-label={rating > 0 ? `${Number(rating).toFixed(1)} out of 5 stars, ${reviewCount} reviews` : `No ratings, ${reviewCount} reviews`}><span className="rating-stars" aria-hidden="true">{'★'.repeat(roundedRating)}{'☆'.repeat(5 - roundedRating)}</span><span>{rating > 0 ? Number(rating).toFixed(1) : 'No rating'}</span><span>{reviewCount} reviews</span></div>
        <div className="product-card-price"><div className="product-price">{product.compareAt > product.price && <del aria-label={`Original price ${formatPrice(product.compareAt)}`}>{formatPrice(product.compareAt)}</del>}<strong aria-label={`Discounted price ${formatPrice(product.price)}`}>{formatPrice(product.price)}</strong></div>{discountPercent > 0 && <span className="product-savings">{discountPercent}% OFF</span>}</div>
        <div className="product-availability"><div className="product-color-availability"><span>Available in {colors.length} {colors.length === 1 ? 'color' : 'colors'}</span><div className="product-swatches">{colors.slice(0, 5).map((color, index) => <span key={color} style={{ '--swatch-color': product.swatchColors?.[index] ?? '#777' }} title={color} />)}{colors.length > 5 && <small>+{colors.length - 5}</small>}</div></div><div className="product-size-availability"><span>Sizes</span><p>{sizes.slice(0, 6).join(' · ')}{sizes.length > 6 ? ` +${sizes.length - 6}` : ''}</p></div></div>
        <div className="product-card-actions"><button type="button" className="button button-dark product-add-button" onClick={() => addToCart(product, selectedSize, selectedColor)} disabled={stock <= 0}><ShoppingBag size={15} /> Add to Cart</button><button type="button" className="button button-outline product-quick-view-button" onClick={() => quickViewRef.current?.showModal()}><Eye size={15} /> Quick View</button></div>
      </div>
      <dialog ref={quickViewRef} className="product-quick-view" aria-labelledby={`quick-view-title-${product.id}`} onClick={(event) => { if (event.target === event.currentTarget) quickViewRef.current?.close() }}>
        <div className="quick-view-content"><button className="icon-button quick-view-close" type="button" aria-label="Close quick view" onClick={() => quickViewRef.current?.close()}><X size={18} /></button><img className="quick-view-image" src={product.image} alt={`${product.name} in ${product.color}`} /><div className="quick-view-details"><span className="product-brand">{product.brand}</span><h2 id={`quick-view-title-${product.id}`}>{product.name}</h2><div className="product-rating"><span className="rating-stars">{'★'.repeat(roundedRating)}{'☆'.repeat(5 - roundedRating)}</span><span>{rating > 0 ? Number(rating).toFixed(1) : 'No rating'}</span><span>{reviewCount} reviews</span></div><div className="quick-view-price"><strong>{formatPrice(product.price)}</strong>{product.compareAt > product.price && <del>{formatPrice(product.compareAt)}</del>}{discountPercent > 0 && <span>{discountPercent}% OFF</span>}</div><p className="quick-view-fabric">Fabric: {product.material}</p><label className="quick-view-select">Color<select value={selectedColor} onChange={(event) => setSelectedColor(event.target.value)}>{colors.map((color) => <option key={color} value={color}>{color}</option>)}</select></label><label className="quick-view-select">Size<select value={selectedSize} onChange={(event) => setSelectedSize(event.target.value)}>{sizes.map((size) => <option key={size} value={size}>{size}</option>)}</select></label><button className="button button-dark quick-view-add" type="button" disabled={stock <= 0} onClick={addSelectedProduct}><ShoppingBag size={15} /> Add to Cart</button><Link className="text-link" to={`/products/${product.id}`} onClick={() => quickViewRef.current?.close()}>View full details</Link></div></div>
      </dialog>
    </article>
  )
}