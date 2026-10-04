import { useEffect, useState } from 'react'
import { ArrowUpRight, Heart, Menu, Search, ShoppingBag, X } from 'lucide-react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useStore } from '../context/StoreContext.jsx'
import { apiAssetUrl, apiRequest } from '../lib/authApi.js'

const menuDefaults = [
  { name: 'Shirts', menuLabel: 'Shirts', subcategories: ['Formal Shirts', 'Casual Shirts', 'Checked Shirts', 'Printed Shirts', 'Linen Shirts'] },
  { name: 'T-Shirts', menuLabel: 'T-Shirts', subcategories: ['Basic T-Shirts', 'Printed T-Shirts', 'Oversized T-Shirts', 'Polo T-Shirts', 'Graphic T-Shirts'] },
  { name: 'Jeans', menuLabel: 'Jeans', subcategories: ['Slim Fit Jeans', 'Straight Fit Jeans', 'Baggy Jeans', 'Cargo Jeans'] },
  { name: 'Trousers & Pants', menuLabel: 'Trousers', subcategories: ['Formal Trousers', 'Chinos', 'Cargo Pants', 'Joggers'] },
  { name: 'Hoodies & Sweatshirts', menuLabel: 'Hoodies', subcategories: ['Pullover Hoodies', 'Zip-Up Hoodies', 'Oversized Hoodies'] },
  { name: 'Jackets', menuLabel: 'Jackets', subcategories: ['Denim Jackets', 'Bomber Jackets', 'Blazers'] },
  { name: 'Shorts', menuLabel: 'Shorts', subcategories: ['Casual Shorts', 'Cargo Shorts', 'Sports Shorts'] },
  { name: 'Activewear & Sportswear', menuLabel: 'Activewear', subcategories: ['Gym T-Shirts', 'Track Pants', 'Joggers'] },
  { name: 'Indian Wear', menuLabel: 'Indian Wear', subcategories: ['Kurta', 'Sherwani', 'Nehru Jackets', 'Indo-Western'] },
  { name: 'Shoes', menuLabel: 'Footwear', subcategories: ['Sneakers', 'Casual Shoes', 'Formal Shoes', 'Loafers', 'Sandals', 'Slippers', 'Boots'] },
  { name: 'Accessories', menuLabel: 'Accessories', subcategories: ['Belts', 'Wallets', 'Watches', 'Sunglasses', 'Caps', 'Hats', 'Backpacks', 'Sling Bags', 'Socks', 'Ties', 'Pocket Squares'] },
]

function categoryLink(category, subcategory) {
  const params = new URLSearchParams({ category: category.name })
  if (subcategory) params.set('subcategory', subcategory)
  return `/shop?${params}`
}

export function SiteLayout() {
  const { cartCount, notice, setNotice } = useStore()
  const [search, setSearch] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [categories, setCategories] = useState(menuDefaults)
  const navigate = useNavigate()

  useEffect(() => {
    if (!notice) return undefined
    const timeout = window.setTimeout(() => setNotice(''), 2600)
    return () => window.clearTimeout(timeout)
  }, [notice, setNotice])

  useEffect(() => {
    let active = true
    apiRequest('/categories', { auth: false }).then((result) => {
      if (active && result.data?.length) setCategories(result.data)
    }).catch(() => {})
    return () => { active = false }
  }, [])

  const submitSearch = (event) => {
    event.preventDefault()
    navigate(`/shop${search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ''}`)
    setMenuOpen(false)
  }

  return (
    <>
      <div className="announcement"><span>Complimentary shipping on orders over ₹5,000</span><Link to="/shop">Shop the edit <ArrowUpRight size={13} /></Link></div>
      <header className="site-header">
        <button className="icon-button menu-toggle" type="button" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={21} /> : <Menu size={21} />}</button>
        <Link to="/" className="wordmark" onClick={() => setMenuOpen(false)} aria-label="Common Form home"><span>COMMON</span><span>FORM<span className="wordmark-dot">.</span></span></Link>
        <nav className={`primary-nav${menuOpen ? ' is-open' : ''}`} aria-label="Main navigation">
          <details className="men-mega-menu"><summary>Men</summary><div className="mega-menu-panel"><div className="mega-menu-links"><Link to="/shop?category=New%20arrivals" onClick={(event) => { event.currentTarget.closest('details').removeAttribute('open'); setMenuOpen(false) }}>New arrivals <span>Just landed</span></Link><Link to="/shop" onClick={(event) => { event.currentTarget.closest('details').removeAttribute('open'); setMenuOpen(false) }}>Shop all <span>Every category</span></Link></div><div className="mega-menu-categories">{categories.filter((category) => category.isActive !== false && category.inNavigation !== false).map((category) => <section className="mega-menu-category" key={category.id ?? category.slug ?? category.name}><Link className="mega-category-title" to={categoryLink(category)} onClick={(event) => { event.currentTarget.closest('details').removeAttribute('open'); setMenuOpen(false) }}>{category.imageUrl && <img src={apiAssetUrl(category.imageUrl)} alt="" loading="lazy" />}<span>{category.menuLabel || category.name}</span></Link>{(category.subcategories ?? []).filter((subcategory) => subcategory.isActive !== false).map((subcategory) => <Link key={subcategory.id ?? subcategory.slug ?? subcategory.name ?? subcategory} to={categoryLink(category, subcategory.name ?? subcategory)} onClick={(event) => { event.currentTarget.closest('details').removeAttribute('open'); setMenuOpen(false) }}>{(subcategory.name ?? subcategory) === 'Cargo Pants' ? 'Cargo' : subcategory.name ?? subcategory}</Link>)}</section>)}</div></div></details>
          <NavLink className="sale-nav-link" to="/shop?discount=sale" onClick={() => setMenuOpen(false)}>Sale</NavLink>
          <NavLink className="mobile-auth-link" to="/login" onClick={() => setMenuOpen(false)}>Login / Register</NavLink>
        </nav>
        <form className="header-search" role="search" onSubmit={submitSearch}><Search size={17} /><input aria-label="Search products" placeholder="Search pieces" value={search} onChange={(event) => setSearch(event.target.value)} /></form>
        <div className="header-actions">
          <Link className="icon-button account-link" to="/login" aria-label="Login or register"><span className="account-word">Login / Register</span></Link>
          <Link className="icon-button header-wishlist" to="/wishlist" aria-label="Wishlist"><Heart size={19} /></Link>
          <Link className="icon-button bag-link" to="/cart" aria-label={`Shopping bag, ${cartCount} items`}><ShoppingBag size={19} /><span className="bag-count">{cartCount}</span></Link>
        </div>
      </header>
      <main className="site-main"><Outlet /></main>
      <footer className="site-footer">
        <div className="footer-top">
          <div className="footer-brand"><Link to="/" className="wordmark footer-wordmark"><span>COMMON</span><span>FORM<span className="wordmark-dot">.</span></span></Link><p>Fewer, better things. Made for the everyday, wherever it takes you.</p></div>
          <div className="footer-column"><span className="footer-label">Explore</span><Link to="/shop">Shop all</Link><Link to="/shop">New arrivals</Link><Link to="/wishlist">Saved pieces</Link></div>
          <div className="footer-column"><span className="footer-label">Your order</span><Link to="/account">My account</Link><Link to="/orders/track">Track an order</Link><Link to="/cart">Shopping bag</Link></div>
          <NewsletterForm />
        </div>
        <div className="footer-bottom"><span>© 2026 Common Form Supply</span><span>Thoughtfully made. Ready to be worn.</span><Link to="/shop">Back to the good stuff ↑</Link></div>
      </footer>
      {notice && <div className="toast" role="status">{notice}</div>}
    </>
  )
}

function NewsletterForm() {
  const [subscribed, setSubscribed] = useState(false)
  return (
    <form className="newsletter" onSubmit={(event) => { event.preventDefault(); setSubscribed(true) }}>
      <label className="footer-label" htmlFor="newsletter-email">Notes from the good side of getting dressed.</label>
      <div className="newsletter-input"><input id="newsletter-email" type="email" placeholder="Your email address" required /><button type="submit" aria-label="Subscribe to the newsletter"><ArrowUpRight size={18} /></button></div>
      {subscribed && <span className="newsletter-success" role="status">You're on the list. See you soon.</span>}
    </form>
  )
}