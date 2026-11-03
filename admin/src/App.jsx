import { Fragment, useEffect, useState } from 'react'
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, BadgePercent, Boxes, Check,
  ChevronDown, CirclePlus, ClipboardList, LayoutDashboard, LogOut, Package,
  PackageCheck, Pencil, RefreshCw, Search, Settings2, Shirt, Eye, EyeOff,
  ShoppingBag, Star, Tags, Trash2, Upload, UsersRound, Wallet, X,
} from 'lucide-react'
import { apiRequest, loginAdmin, logoutAdmin, restoreAdminSession, uploadAdminProductImages } from './lib/adminApi.js'
import './admin.css'
import './admin-login.css'

const navigation = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'Workspace' },
  { key: 'products', label: 'Products', icon: Package, group: 'Workspace' },
  { key: 'addProduct', label: 'Add product', icon: CirclePlus, group: 'Workspace' },
  { key: 'categories', label: 'Categories', icon: Tags, group: 'Workspace' },
  { key: 'brands', label: 'Brands', icon: Tags, group: 'Workspace' },
  { key: 'inventory', label: 'Inventory', icon: Boxes, group: 'Workspace' },
  { key: 'orders', label: 'Orders', icon: ClipboardList, group: 'Commerce' },
  { key: 'customers', label: 'Customers', icon: UsersRound, group: 'Commerce' },
  { key: 'reviews', label: 'Reviews', icon: Star, group: 'Commerce' },
  { key: 'coupons', label: 'Coupons', icon: BadgePercent, group: 'Commerce' },
  { key: 'analytics', label: 'Analytics', icon: Activity, group: 'Manage' },
  { key: 'settings', label: 'Settings', icon: Settings2, group: 'Manage' },
]

const statusTransitions = {
  pending: ['confirmed', 'cancelled'], pending_payment: ['processing', 'cancelled'],
  confirmed: ['processing', 'cancelled'], paid: ['processing', 'cancelled'], processing: ['packed', 'cancelled'],
  packed: ['shipped', 'cancelled'], shipped: ['out_for_delivery', 'delivered'],
  out_for_delivery: ['delivered'], delivered: ['returned'], cancelled: ['refunded'], returned: ['refunded'],
}
const orderStatuses = ['pending', 'pending_payment', 'confirmed', 'paid', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'returned', 'refunded']
const paymentStatuses = ['pending', 'paid', 'failed', 'refunded']
const brandCategories = ['In-house brand', 'Premium', 'Budget', 'Sports', 'Casual', 'Formal', 'Other']
const formatPrice = (amount = 0) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0,
}).format(amount)
const formatDate = (value) => value
  ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
  : '-'
const humanize = (value = '') => value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())

async function getAllProducts() {
  const firstPage = await apiRequest('/admin/products?limit=100')
  if (!Array.isArray(firstPage.data) || !Number.isInteger(firstPage.pagination?.totalPages)) {
    throw new Error('The admin API returned an invalid product catalogue.')
  }
  const remainingPages = await Promise.all(Array.from(
    { length: Math.max(0, firstPage.pagination.totalPages - 1) },
    (_, index) => apiRequest(`/admin/products?limit=100&page=${index + 2}`),
  ))
  if (remainingPages.some((page) => !Array.isArray(page.data))) throw new Error('The admin API returned an incomplete product catalogue.')
  return [...firstPage.data, ...remainingPages.flatMap((page) => page.data)]
}

async function loadAdminData() {
  const [overview, analytics, products, orders, customers, categories, brands, reviews, coupons, settings] = await Promise.all([
    apiRequest('/admin/overview'), apiRequest('/admin/analytics?days=14'), getAllProducts(),
    apiRequest('/admin/orders'), apiRequest('/admin/customers'), apiRequest('/admin/categories'),
    apiRequest('/admin/brands'),
    apiRequest('/admin/reviews'), apiRequest('/admin/coupons'), apiRequest('/admin/settings'),
  ])
  return {
    overview: overview.data, analytics: analytics.data, products, orders: orders.data,
    customers: customers.data, categories: categories.data, brands: brands.data, reviews: reviews.data,
    coupons: coupons.data, settings: settings.data,
  }
}

function LoginScreen({ onLogin, error, busy }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  return <main className="login-layout login-layout-minimal">
    <section className="login-card">
      <div className="login-card-brand">YAARI FITS</div>
      <h1>Sign in</h1>
      <form onSubmit={(event) => { event.preventDefault(); onLogin({ identifier: username, password }) }}>
        <label className="field">Username<input autoComplete="username" placeholder="Email address" value={username} onChange={(event) => setUsername(event.target.value)} required /></label>
        <label className="field">Password<span className="admin-login-password"><input type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /><button type="button" className="admin-login-password-toggle" onClick={() => setShowPassword((current) => !current)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>
        {error && <div className="inline-alert error" role="alert">{error}</div>}
        <button className="button button-primary login-submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign In'}</button>
      </form>
    </section>
  </main>
}

function AdminSidebar({ user, active, onNavigate, onLogout }) {
  const groups = [...new Set(navigation.map((item) => item.group))]
  return <aside className="admin-sidebar">
    <div className="sidebar-brand"><span className="brand-mark"><Shirt size={18} /></span><span>YAARIFITS<small>ADMIN STUDIO</small></span></div>
    <nav className="sidebar-nav" aria-label="Admin sections">
      {groups.map((group) => <div className="nav-group" key={group}><span className="nav-group-label">{group}</span>
        {navigation.filter((item) => item.group === group).map(({ key, label, icon: Icon }) => <button key={key} className={`nav-item${active === key ? ' active' : ''}`} onClick={() => onNavigate(key)}><Icon size={17} strokeWidth={1.8} /><span>{label}</span></button>)}
      </div>)}
    </nav>
    <div className="sidebar-user"><div className="user-avatar">{(user?.name || 'A').slice(0, 1).toUpperCase()}</div><div className="sidebar-user-copy"><strong>{user?.name || 'Administrator'}</strong><span>Store admin</span></div><button className="icon-button sidebar-logout" title="Sign out" onClick={onLogout}><LogOut size={16} /></button></div>
  </aside>
}

function PageHeading({ eyebrow, title, detail, action }) {
  return <div className="page-heading"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1>{detail && <p>{detail}</p>}</div>{action}</div>
}

function StatCard({ label, value, icon: Icon, tone, note }) {
  return <article className={`stat-card tone-${tone}`}><div className="stat-card-top"><span>{label}</span><span className="stat-icon"><Icon size={17} /></span></div><strong>{value}</strong><small>{note}</small></article>
}

function SalesChart({ daily = [] }) {
  const maxRevenue = Math.max(1, ...daily.map((entry) => entry.revenue))
  return <div className="sales-chart" role="img" aria-label="Daily revenue chart for the last two weeks">
    {daily.map((entry) => <div className="chart-column" key={entry._id} title={`${formatDate(entry._id)} · ${formatPrice(entry.revenue)}`}><div className="chart-track"><span style={{ height: `${Math.max(4, (entry.revenue / maxRevenue) * 100)}%` }} /></div><small>{new Date(`${entry._id}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</small></div>)}
    {!daily.length && <p className="empty-inline">No sales in this period.</p>}
  </div>
}

function DashboardView({ data, onNavigate }) {
  const stats = data.overview || {}
  const lowStockThreshold = stats.lowStockThreshold ?? 5
  const lowStockProducts = data.products
    .map((product) => ({ product, stock: verifiedProductStock(product) }))
    .filter(({ stock }) => stock !== null && stock <= lowStockThreshold)
    .sort((a, b) => a.stock - b.stock)
  const missingInventoryCount = data.products.filter((product) => verifiedProductStock(product) === null).length
  const lowStock = lowStockProducts.slice(0, 5)
  const cards = [
    { label: 'Total products', value: stats.totalProducts ?? 0, icon: ShoppingBag, tone: 'green', note: 'Active catalogue' },
    { label: 'Total orders', value: stats.totalOrders ?? 0, icon: ClipboardList, tone: 'peach', note: 'All time' },
    { label: 'Total customers', value: stats.totalCustomers ?? 0, icon: UsersRound, tone: 'blue', note: 'Registered accounts' },
    { label: 'Total revenue', value: formatPrice(stats.totalRevenue), icon: Wallet, tone: 'gold', note: 'Recognized sales' },
    { label: 'Pending orders', value: stats.pendingOrders ?? 0, icon: Activity, tone: 'lavender', note: 'Awaiting next step' },
    { label: 'Delivered orders', value: stats.deliveredOrders ?? 0, icon: PackageCheck, tone: 'green', note: 'Completed deliveries' },
    { label: 'Low quantity records', value: lowStockProducts.length, icon: Boxes, tone: 'peach', note: `At or below ${lowStockThreshold} recorded units` },
    { label: 'Products without quantity records', value: missingInventoryCount, icon: Package, tone: 'lavender', note: 'Optional; availability is managed separately' },
  ]
  return <>
    <PageHeading eyebrow="Store overview" title="Dashboard" detail="A considered view of what needs attention today." action={<button className="button button-quiet" onClick={() => onNavigate('analytics')}><Activity size={16} /> View analytics</button>} />
    <div className="stats-grid">{cards.map((card) => <StatCard key={card.label} {...card} />)}</div>
    <div className="dashboard-grid">
      <section className="panel sales-panel"><div className="panel-heading"><div><span className="eyebrow">Last 14 days</span><h2>Revenue movement</h2></div><span className="panel-unit">INR</span></div><SalesChart daily={data.analytics?.daily} /></section>
      <section className="panel attention-panel"><div className="panel-heading"><div><span className="eyebrow">Quantity records</span><h2>Lowest recorded quantities</h2></div><button className="text-button" onClick={() => onNavigate('inventory')}>Inventory <ArrowRight size={14} /></button></div>
        {lowStock.length ? lowStock.map(({ product, stock }) => <div className="attention-row" key={product.productId}><div className="product-mini-image">{product.images?.[0] ? <img src={product.images[0]} alt="" /> : <Package size={16} />}</div><div><strong>{product.name}</strong><small>{product.category}</small></div><span className={`stock-chip${stock === 0 ? ' empty' : ''}`}>{stock} recorded</span></div>) : missingInventoryCount ? <p className="empty-inline">{missingInventoryCount} products have no quantity record. This does not block sales when they are marked Available. <button className="text-button" onClick={() => onNavigate('inventory')}>Manage availability <ArrowRight size={14} /></button></p> : <p className="empty-inline">Quantity records are up to date.</p>}
      </section>
      <section className="panel recent-orders"><div className="panel-heading"><div><span className="eyebrow">Latest activity</span><h2>Recent orders</h2></div><button className="text-button" onClick={() => onNavigate('orders')}>All orders <ArrowRight size={14} /></button></div><OrdersTable orders={data.orders.slice(0, 5)} compact /></section>
      <section className="panel top-products"><div className="panel-heading"><div><span className="eyebrow">By units sold</span><h2>Top products</h2></div><button className="text-button" onClick={() => onNavigate('analytics')}>Full report <ArrowRight size={14} /></button></div>
        {(data.analytics?.topProducts || []).slice(0, 5).map((product, index) => <div className="rank-row" key={product._id}><span className="rank-number">{String(index + 1).padStart(2, '0')}</span><strong>{product.name}</strong><span>{product.quantity} sold</span></div>)}
        {!data.analytics?.topProducts?.length && <p className="empty-inline">Sales will appear once orders are placed.</p>}
      </section>
    </div>
  </>
}

function ProductEditor({ product, categories, brands, onCancel, onSave, busy, trackVariantInventory = false }) {
  const toForm = (item) => ({
    productId: item?.productId || '',
    name: item?.name || '', brand: item?.brand || '', category: item?.category || '', subcategory: item?.subcategory || '', material: item?.fabric || item?.material || '', fit: item?.fit || 'Regular Fit',
    occasion: item?.occasion?.join(', ') || '', season: item?.season?.join(', ') || '',
    description: item?.description || '', price: item?.price ?? '', discountPrice: item?.discountPrice ?? '', stock: item?.stock ?? '',
    gender: item?.gender || 'Men', sku: item?.sku || '', barcode: item?.barcode || '', tags: item?.tags?.join(', ') || '',
    images: item?.images?.join('\n') || '', sizes: item?.sizes?.join(', ') || '', colors: item?.colors?.join(', ') || '',
    collectionSlugs: item?.collectionSlugs?.join(', ') || '',
    isFeatured: item?.isFeatured || false, isBestSeller: item?.isBestSeller || false, isNewArrival: item?.isNewArrival || false,
    isTrending: item?.isTrending || false, isOnSale: item?.isOnSale || false, isClearance: item?.isClearance || false,
    isAvailable: item
      ? typeof item.isAvailable === 'boolean' ? item.isAvailable : ''
      : false,
    isVisible: item?.isVisible !== false, isArchived: item?.isArchived || false,
  })
  const [form, setForm] = useState(() => toForm(product))
  const [trackVariants, setTrackVariants] = useState(() => Boolean(
    product?.variantInventory?.length
      || trackVariantInventory,
  ))
  const [variantStockDrafts, setVariantStockDrafts] = useState(() => Object.fromEntries(
    (product?.variantInventory ?? []).filter((variant) => variant && typeof variant.size === 'string' && typeof variant.color === 'string')
      .map(({ size, color, stock }) => [`${size}\u0000${color}`, stock]),
  ))
  const [uploading, setUploading] = useState(false)
  const [validationError, setValidationError] = useState('')
  const update = (event) => {
    const { name, value, checked, type } = event.target
    const updatedValue = name === 'isAvailable'
      ? value === '' ? '' : value === 'available'
      : type === 'checkbox' ? checked : value
    setForm((current) => ({ ...current, [name]: updatedValue }))
    if (name === 'sizes' || name === 'colors') {
      const sizes = name === 'sizes' ? value.split(',').map((entry) => entry.trim()).filter(Boolean) : form.sizes.split(',').map((entry) => entry.trim()).filter(Boolean)
      const colors = name === 'colors' ? value.split(',').map((entry) => entry.trim()).filter(Boolean) : form.colors.split(',').map((entry) => entry.trim()).filter(Boolean)
      if (sizes.length && colors.length) setTrackVariants(true)
      const currentCombinations = new Set(sizes.flatMap((size) => colors.map((color) => `${size}\u0000${color}`)))
      setVariantStockDrafts((current) => Object.fromEntries(
        Object.entries(current).filter(([combination]) => currentCombinations.has(combination)),
      ))
    }
    setValidationError('')
  }
  const imageList = form.images.split(/[\n,]+/).map((value) => value.trim()).filter(Boolean)
  const editorSizes = form.sizes.split(',').map((value) => value.trim()).filter(Boolean)
  const editorColors = form.colors.split(',').map((value) => value.trim()).filter(Boolean)
  const hasVariantOptions = form.sizes.split(',').some((value) => value.trim())
    && form.colors.split(',').some((value) => value.trim())
  const variantCombinations = editorSizes.flatMap((size) => editorColors.map((color) => {
    const key = `${size}\u0000${color}`
    const quantity = variantStockDrafts[key] ?? ''
    const saved = product?.variantInventory?.find((variant) => variant.size === size && variant.color === color)
    const verified = Number.isInteger(quantity) && saved?.stock === quantity
    return { key, size, color, quantity, verified }
  }))
  const savedVerifiedCount = variantCombinations.filter(({ verified }) => verified).length
  const savedVerifiedStock = (product?.variantInventory ?? []).reduce(
    (total, variant) => total + (Number.isInteger(variant.stock) && variant.stock >= 0 ? variant.stock : 0),
    0,
  )
  const draftVerifiedStock = variantCombinations.reduce(
    (total, variant) => total + (Number.isInteger(variant.quantity) && variant.quantity >= 0 ? variant.quantity : 0),
    0,
  )
  const removeImage = (image) => setForm((current) => ({
    ...current,
    images: current.images.split(/[\n,]+/).map((value) => value.trim()).filter((value) => value && value !== image).join('\n'),
  }))
  const uploadImages = async (event) => {
    const input = event.currentTarget
    const files = Array.from(input.files || [])
    input.value = ''
    if (!files.length) return
    if (imageList.length + files.length > 8) {
      setValidationError('A product can have up to 8 images.')
      return
    }
    if (files.some((file) => file.size > 5 * 1024 * 1024)) {
      setValidationError('Each image must be 5 MB or smaller.')
      return
    }
    setValidationError('')
    setUploading(true)
    try {
      const uploadedImages = await uploadAdminProductImages(files)
      setForm((current) => ({ ...current, images: [...current.images.split(/[\n,]+/).map((value) => value.trim()).filter(Boolean), ...uploadedImages].join('\n') }))
    } catch (uploadError) {
      setValidationError(uploadError.message)
    } finally {
      setUploading(false)
    }
  }
  const submit = (event) => {
    event.preventDefault()
    if (!event.currentTarget.reportValidity()) return
    const price = Number(form.price)
    const discountPrice = form.discountPrice === '' ? null : Number(form.discountPrice)
    const sizes = form.sizes.split(',').map((value) => value.trim()).filter(Boolean)
    const colors = form.colors.split(',').map((value) => value.trim()).filter(Boolean)
    let variantInventory
    let stock
    if (trackVariants) {
      if (!sizes.length || !colors.length) {
        setValidationError('Add at least one size and one color before tracking stock per variant.')
        return
      }
      variantInventory = sizes.flatMap((size) => colors.map((color) => {
        const quantity = variantStockDrafts[`${size}\u0000${color}`]
        return { size, color, stock: quantity === '' || quantity === null || quantity === undefined ? null : quantity }
      }))
      if (variantInventory.some(({ stock: quantity }) => quantity !== null && (!Number.isInteger(quantity) || quantity < 0))) {
        setValidationError('Stock must be a non-negative whole number. Leave an unknown quantity blank until it is physically verified; use 0 only when the variant is confirmed unavailable.')
        return
      }
      stock = variantInventory.reduce((total, variant) => total + (Number.isInteger(variant.stock) ? variant.stock : 0), 0)
    } else {
      stock = form.stock === '' ? product?.stock ?? 0 : Number(form.stock)
    }
    const occasions = form.occasion.split(',').map((value) => value.trim()).filter(Boolean)
    const seasons = form.season.split(',').map((value) => value.trim()).filter(Boolean)
    const collectionSlugs = form.collectionSlugs.split(',').map((value) => value.trim().toLowerCase()).filter(Boolean)
    const validImageUrl = (value) => {
      try {
        const url = new URL(value)
        return ['http:', 'https:'].includes(url.protocol)
      } catch {
        return value.startsWith('/uploads/products/') || value.startsWith('/clothing-images/')
      }
    }
    if (discountPrice !== null && (discountPrice < 0 || discountPrice >= price)) {
      setValidationError('Sale price must be lower than the regular price.')
      return
    }
    if (!Number.isInteger(stock) || stock < 0) {
      setValidationError('Stock must be a whole number of zero or more.')
      return
    }
    if (imageList.length > 8 || imageList.some((image) => !validImageUrl(image))) {
      setValidationError('Use valid HTTP(S) image URLs and add no more than 8 images.')
      return
    }
    if (sizes.length > 20 || colors.length > 20 || [...sizes, ...colors].some((value) => value.length > 40)) {
      setValidationError('Add up to 20 sizes and 20 colors, with each value 40 characters or fewer.')
      return
    }
    if (form.productId && !/^[a-z0-9][a-z0-9-]{0,99}$/.test(form.productId)) {
      setValidationError('Product ID must use lowercase letters, numbers, and hyphens only.')
      return
    }
    if (typeof form.isAvailable !== 'boolean') {
      setValidationError('Choose Available or Unavailable before saving this product.')
      return
    }
    setValidationError('')
    onSave({
      ...(!product && form.productId ? { productId: form.productId.trim() } : {}),
      name: form.name.trim(), brand: form.brand.trim(), category: form.category.trim(), subcategory: form.subcategory.trim(),
      description: form.description.trim(), price, discountPrice,
      stock, ...(trackVariants ? { variantInventory } : product?.variantInventory?.length ? { variantInventory: [] } : {}),
      images: imageList, sizes, colors, material: form.material.trim(), fabric: form.material.trim(), fit: form.fit, occasion: occasions, season: seasons,
      gender: form.gender, sku: form.sku.trim() || undefined, barcode: form.barcode.trim() || undefined,
      tags: form.tags.split(',').map((value) => value.trim()).filter(Boolean),
      colorFilters: colors, fabricFilters: form.material.trim() ? [form.material.trim()] : [], occasionFilters: occasions,
      collectionSlugs,
      isFeatured: form.isFeatured, isBestSeller: form.isBestSeller, isNewArrival: form.isNewArrival,
      isTrending: form.isTrending, isOnSale: form.isOnSale || discountPrice !== null, isClearance: form.isClearance,
      isAvailable: form.isAvailable, isVisible: form.isVisible,
      ...(product ? { isArchived: form.isArchived } : {}),
    })
  }
  return <section className="panel editor-panel"><div className="panel-heading"><div><span className="eyebrow">Catalogue / {product ? 'Edit' : 'New'}</span><h2>{product ? 'Edit product' : 'Add product'}</h2></div><button className="icon-button" title="Close editor" onClick={onCancel}><X size={18} /></button></div>
    <form className="product-form" onSubmit={submit}>
      <label className="field">{product ? 'Product ID' : 'Product ID (optional)'}<input name="productId" value={form.productId} onChange={update} required={Boolean(product)} readOnly={Boolean(product)} pattern="[a-z0-9][a-z0-9-]{0,99}" maxLength="100" placeholder="Generated from the product name if blank" /><small>Product IDs stay fixed after creation so cart and order references remain valid.</small></label>
      <label className="field">Product name<input name="name" value={form.name} onChange={update} required maxLength="160" /></label>
      <label className="field">Brand<select name="brand" value={form.brand} onChange={update} required><option value="">Select a managed brand</option>{brands.filter((brand) => brand.isActive || brand.name === form.brand).map((brand) => <option key={brand.id} value={brand.name}>{brand.name} · {brand.category}</option>)}</select></label>
      <label className="field">Category<input name="category" value={form.category} onChange={update} required maxLength="80" list="known-categories" /><datalist id="known-categories">{categories.map((item) => <option value={item.name} key={item.name} />)}</datalist></label>
      <label className="field">Subcategory<input name="subcategory" value={form.subcategory} onChange={update} maxLength="80" /></label>
      <label className="field">Fabric<input name="material" value={form.material} onChange={update} maxLength="120" placeholder="Cotton-linen" /></label>
      <label className="field">Fit<select name="fit" value={form.fit} onChange={update} required><option value="Slim Fit">Slim Fit</option><option value="Regular Fit">Regular Fit</option><option value="Relaxed Fit">Relaxed Fit</option><option value="Oversized Fit">Oversized Fit</option><option value="Loose Fit">Loose Fit</option><option value="Skinny Fit">Skinny Fit</option><option value="Straight Fit">Straight Fit</option><option value="Tapered Fit">Tapered Fit</option><option value="Wide Fit">Wide Fit</option></select></label>
      <label className="field">Occasions<input name="occasion" value={form.occasion} onChange={update} maxLength="1000" placeholder="Office, Diwali, Wedding" /></label>
      <label className="field">Seasons<input name="season" value={form.season} onChange={update} maxLength="500" placeholder="Summer, Monsoon" /></label>
      <label className="field">Gender<select name="gender" value={form.gender} onChange={update}><option>Men</option><option>Women</option><option>Unisex</option><option>Boys</option><option>Girls</option></select></label>
      <label className="field">SKU<input name="sku" value={form.sku} onChange={update} maxLength="80" /></label>
      <label className="field">Barcode<input name="barcode" value={form.barcode} onChange={update} maxLength="80" /></label>
      <label className="field">Tags<input name="tags" value={form.tags} onChange={update} maxLength="1000" placeholder="linen, summer, office" /></label>
      <label className="field">Collection slugs<input name="collectionSlugs" value={form.collectionSlugs} onChange={update} maxLength="1000" placeholder="summer-essentials, festive-edit" /></label>
      <label className="field">Price (INR)<input name="price" type="number" min="0" step="1" value={form.price} onChange={update} required /></label>
      <label className="field">Sale price (INR)<input name="discountPrice" type="number" min="0" step="1" max={form.price === '' ? undefined : Math.max(0, Number(form.price) - 1)} value={form.discountPrice} onChange={update} aria-describedby="discount-help" /><small id="discount-help">Leave blank for no discount; sale price must be below regular price.</small></label>
      <label className="field">Store availability<select name="isAvailable" value={form.isAvailable === true ? 'available' : form.isAvailable === false ? 'unavailable' : ''} onChange={update} required><option value="" disabled>Choose availability</option><option value="unavailable">Unavailable</option><option value="available">Available</option></select><small>Without a complete verified stock count, availability is a manual store-level decision and does not create quantity data.</small></label>
      {!trackVariants && !hasVariantOptions && <label className="field">Stock record<input name="stock" type="number" min="0" step="1" value={form.stock} onChange={update} /><small>Optional quantity record. Customer availability is managed separately; orders are not capped by this count.</small></label>}
      {!trackVariants && hasVariantOptions && <p className="field-wide inventory-notice">Variant quantities are optional records. Customer availability is managed separately and orders are not capped by these counts.</p>}
      <label className="field field-wide">Description<textarea name="description" value={form.description} onChange={update} required rows="4" maxLength="10000" /></label>
      <label className="field field-wide">Upload product images<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={uploadImages} disabled={uploading || busy} /><small>JPEG, PNG, WebP, or GIF. Up to 8 images, 5 MB each.{uploading ? ' Uploading...' : ''}</small></label>
      <label className="field field-wide">Image URLs<textarea name="images" value={form.images} onChange={update} rows="3" placeholder="Uploaded image URLs appear here; remote HTTP(S) URLs are also accepted" /></label>
      {imageList.length > 0 && <div className="product-image-previews field-wide" aria-label="Product image previews">{imageList.map((image) => <div className="product-image-preview" key={image}><img src={image} alt="Product preview" /><button type="button" className="icon-button danger-icon" title="Remove image" aria-label="Remove image" onClick={() => removeImage(image)}><X size={14} /></button></div>)}</div>}
      <label className="field">Sizes<input name="sizes" value={form.sizes} onChange={update} maxLength="1000" placeholder="S, M, L" /><small>Up to 20 comma-separated sizes. Add or remove values here; removed combinations are excluded from the next saved matrix.</small></label>
      <label className="field">Colors<input name="colors" value={form.colors} onChange={update} maxLength="1000" placeholder="Olive, Navy" /><small>Up to 20 comma-separated colors. Add or remove values here; removed combinations are excluded from the next saved matrix.</small></label>
      <label className="field field-wide"><span><input type="checkbox" checked={trackVariants} disabled={Boolean(trackVariants && hasVariantOptions)} onChange={(event) => { const enabled = event.target.checked; if (!enabled) { const sizes = form.sizes.split(',').map((value) => value.trim()).filter(Boolean); const colors = form.colors.split(',').map((value) => value.trim()).filter(Boolean); const counts = sizes.flatMap((size) => colors.map((color) => variantStockDrafts[`${size}\u0000${color}`])); if (counts.length && counts.every((count) => Number.isInteger(count) && count >= 0)) setForm((current) => ({ ...current, stock: counts.reduce((total, count) => total + count, 0) })); else setForm((current) => ({ ...current, stock: '' })) } setTrackVariants(enabled); setValidationError('') }} /> Track stock separately for each size and color</span><small>Optional quantity records for internal reference; they do not control availability or cap orders.</small></label>
      {trackVariants && <section className="field-wide variant-inventory-editor"><div><strong>Variant quantity records</strong><p>Counts are optional and do not control customer availability or limit order quantities. Leave unknown amounts blank; enter only physically verified counts.</p></div>{variantCombinations.length > 0 && <div className="variant-inventory-summary" role="status"><span>Saved verified: {savedVerifiedCount}/{variantCombinations.length} combinations · {savedVerifiedStock} units</span><span>Draft total of entered counts: {draftVerifiedStock} units</span>{savedVerifiedCount !== variantCombinations.length && <span className="inventory-notice">Unverified combinations: {variantCombinations.filter(({ verified }) => !verified).map(({ size, color, quantity }) => `${color} / ${size}${Number.isInteger(quantity) ? ` (entered ${quantity}; save to verify)` : ''}`).join(', ')}</span>}{savedVerifiedCount === variantCombinations.length && <span>All configured counts are saved and verified.</span>}</div>}<div className="table-scroll"><table className="variant-stock-table"><thead><tr><th>Size</th>{editorColors.map((color) => <th key={color}>{color}</th>)}</tr></thead><tbody>{editorSizes.map((size) => <tr key={size}><th>{size}</th>{editorColors.map((color) => { const key = `${size}\u0000${color}`; const quantity = variantStockDrafts[key] ?? ''; const saved = product?.variantInventory?.find((variant) => variant.size === size && variant.color === color); const status = quantity === '' ? 'Missing stock' : Number.isInteger(quantity) && saved?.stock === quantity ? `Verified: ${quantity}` : `Entered: ${quantity} · save to verify`; return <td key={key}><input aria-label={`Stock for ${size}, ${color}`} type="number" min="0" step="1" placeholder="Count" value={quantity} onChange={(event) => { const value = event.target.value; setVariantStockDrafts((current) => ({ ...current, [key]: value === '' ? '' : Number(value) })); setValidationError('') }} /><small className={quantity === '' ? 'variant-stock-missing' : ''}>{status}</small></td> })}</tr>)}</tbody></table></div></section>}
      <div className="form-checks"><label><input type="checkbox" name="isFeatured" checked={form.isFeatured} onChange={update} /> Featured</label><label><input type="checkbox" name="isBestSeller" checked={form.isBestSeller} onChange={update} /> Best seller</label><label><input type="checkbox" name="isNewArrival" checked={form.isNewArrival} onChange={update} /> New arrival</label><label><input type="checkbox" name="isTrending" checked={form.isTrending} onChange={update} /> Trending</label><label><input type="checkbox" name="isOnSale" checked={form.isOnSale || form.discountPrice !== ''} onChange={update} /> On sale</label><label><input type="checkbox" name="isClearance" checked={form.isClearance} onChange={update} /> Clearance</label><label><input type="checkbox" name="isVisible" checked={form.isVisible} onChange={update} /> Visible in customer catalogue</label>{product?.isArchived && <label><input type="checkbox" name="isArchived" checked={form.isArchived} onChange={update} /> Archived (uncheck to restore)</label>}</div>
      {validationError && <p className="form-validation-error" role="alert">{validationError}</p>}
      <div className="form-actions"><button type="button" className="button button-quiet" onClick={onCancel}>Discard</button><button className="button button-primary" disabled={busy || uploading}>{busy ? 'Saving...' : product ? 'Save changes' : 'Create product'} <Check size={15} /></button></div>
    </form>
  </section>
}

function ProductsView({ products, categories, search, onEdit, onDelete, onAdd, onSetAvailability, onMakeAllAvailable, onMakeAllUnavailable, working }) {
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [availabilityFilter, setAvailabilityFilter] = useState('all')
  const categoryCounts = products.reduce((counts, product) => {
    counts.set(product.category, (counts.get(product.category) ?? 0) + 1)
    return counts
  }, new Map())
  const filtered = products.filter((product) => {
    const matchesText = `${product.name} ${product.brand} ${product.category} ${product.productId}`.toLowerCase().includes(search.toLowerCase())
    return matchesText
      && (categoryFilter === 'all' || product.category === categoryFilter)
      && (availabilityFilter === 'all'
        || (availabilityFilter === 'available' && product.isAvailable === true)
        || (availabilityFilter === 'unavailable' && product.isAvailable === false)
        || (availabilityFilter === 'review' && typeof product.isAvailable !== 'boolean'))
  })
  const needsAvailabilityReview = products.filter((product) => typeof product.isAvailable !== 'boolean')
  return <>
    <PageHeading eyebrow="Catalogue" title="Products" detail={`${products.length} items in the store catalogue.`} action={<div className="page-heading-actions"><button className="button button-primary" type="button" disabled={working} onClick={onMakeAllAvailable}>MAKE ALL ACTIVE PRODUCTS AVAILABLE</button><button className="button button-danger" type="button" disabled={working} onClick={onMakeAllUnavailable}>MAKE ALL ACTIVE PRODUCTS UNAVAILABLE</button><button className="button button-primary" onClick={onAdd}><CirclePlus size={16} /> Add product</button></div>} />
    {needsAvailabilityReview.length > 0 && <section className="panel table-panel availability-review-panel"><div className="table-heading"><div><span className="eyebrow">Admin review</span><h2>Availability needs a decision</h2><p className="empty-inline">These products have no stored availability value. Choose Available or Unavailable for each; this does not change stock or other product details.</p></div><span className="table-count">{needsAvailabilityReview.length} to review</span></div>
      <div className="table-scroll"><table><thead><tr><th>Product</th><th>Price</th><th>Store availability</th><th /></tr></thead><tbody>{needsAvailabilityReview.map((product) => <tr key={product.productId}><td><div className="product-cell"><div className="product-mini-image">{product.images?.[0] ? <img src={product.images[0]} alt="" /> : <Package size={15} />}</div><div><strong>{product.name}</strong><small>{product.productId}</small></div></div></td><td>{formatPrice(product.discountPrice ?? product.price)}</td><td><select aria-label={`Review availability for ${product.name}`} value="" disabled={working} onChange={(event) => onSetAvailability(product, event.target.value === 'available')}><option value="" disabled>Choose availability</option><option value="available">Available</option><option value="unavailable">Unavailable</option></select></td><td><button className="button button-small button-quiet" type="button" onClick={() => onEdit(product)}>Edit product <Pencil size={13} /></button></td></tr>)}</tbody></table></div>
    </section>}
    <section className="panel table-panel"><div className="table-heading"><div><span className="eyebrow">All products</span><h2>Product catalogue</h2></div><span className="table-count">{filtered.length} results</span></div>
      <div className="inventory-filters"><label>Category<select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="all">All categories</option>{categories.map((category) => <option key={category.id ?? category.name} value={category.name}>{category.name}</option>)}</select></label><label>Availability<select value={availabilityFilter} onChange={(event) => setAvailabilityFilter(event.target.value)}><option value="all">All availability states</option><option value="available">Available</option><option value="unavailable">Unavailable</option><option value="review">Needs review</option></select></label></div>
      <div className="table-scroll"><table><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Availability</th><th>Stock record</th><th>Visibility</th><th aria-label="Actions" /></tr></thead><tbody>
        {filtered.map((product) => { const stock = verifiedProductStock(product); return <tr key={product.productId}><td><div className="product-cell"><div className="product-mini-image">{product.images?.[0] ? <img src={product.images[0]} alt="" /> : <Package size={15} />}</div><div><strong>{product.name}</strong><small>{product.brand} · {product.productId}</small></div></div></td><td>{product.category}</td><td>{formatPrice(product.discountPrice ?? product.price)}{product.discountPrice && <small className="was-price">{formatPrice(product.price)}</small>}</td><td><select aria-label={`Availability for ${product.name}`} value={product.isAvailable === true ? 'available' : product.isAvailable === false ? 'unavailable' : ''} disabled={working} onChange={(event) => onSetAvailability(product, event.target.value === 'available')}><option value="" disabled>Needs review</option><option value="available">Available</option><option value="unavailable">Unavailable</option></select></td><td><span className={`stock-chip stock-chip-${stock === null ? 'unknown' : stock === 0 ? 'out' : stock <= 5 ? 'low' : 'in'}`}>{stock === null ? 'Not recorded' : `${stock} units`}</span></td><td><div className="product-flags">{product.isArchived && <span className="status-badge status-cancelled">Archived</span>}{product.isVisible === false && !product.isArchived && <span className="status-badge status-processing">Hidden</span>}{product.isVisible !== false && !product.isArchived && <span className="status-badge status-confirmed">Visible</span>}{product.isFeatured && <span className="status-badge status-confirmed">Featured</span>}{product.isBestSeller && <span className="status-badge status-confirmed">Best seller</span>}{product.isNewArrival && <span className="status-badge status-processing">New arrival</span>}{product.isTrending && <span className="status-badge status-processing">Trending</span>}{product.isOnSale && <span className="status-badge status-pending_payment">On sale</span>}{product.isClearance && <span className="status-badge status-pending_payment">Clearance</span>}</div></td><td><div className="row-actions"><button className="icon-button" title={product.isArchived ? 'Edit or restore product' : 'Edit product'} onClick={() => onEdit(product)}><Pencil size={15} /></button>{!product.isArchived && <button className="icon-button danger-icon" title="Archive product" disabled={working} onClick={() => onDelete(product)}><Trash2 size={15} /></button>}</div></td></tr> }) }
        {!filtered.length && <tr><td colSpan="7"><p className="empty-inline">No products match this search.</p></td></tr>}
      </tbody></table></div><div className="category-hint"><Tags size={14} /> Categories are derived from product records. Add one by assigning it to a product.</div>
    </section>
    {categories.length > 0 && <div className="category-strip">{categories.map((category) => <span key={category.id ?? category.name}>{category.name}<small>{categoryCounts.get(category.name) ?? 0} products</small></span>)}</div>}
  </>
}

function hasVariantOptions(product) {
  return product.sizes?.length > 0 && product.colors?.length > 0
}

function verifiedProductStock(product) {
  if (hasVariantOptions(product)) {
    const expected = new Set(product.sizes.flatMap((size) => product.colors.map((color) => `${size}\u0000${color}`)))
    const inventory = product.variantInventory
    if (!Array.isArray(inventory) || inventory.length !== expected.size
      || inventory.some((variant) => !variant || !expected.has(`${variant.size}\u0000${variant.color}`)
        || !Number.isInteger(variant.stock) || variant.stock < 0)
      || new Set(inventory.map(({ size, color }) => `${size}\u0000${color}`)).size !== inventory.length) return null
    return inventory.reduce((total, variant) => total + variant.stock, 0)
  }
  return Number.isInteger(product.stock) && product.stock >= 0 ? product.stock : null
}

function InventoryView({ products, threshold, onSave, onSetAvailability, onEdit, working }) {
  const [drafts, setDrafts] = useState({})
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const stockOf = verifiedProductStock
  const statusOf = (product) => {
    const stock = stockOf(product)
    if (stock === null) return 'unknown'
    if (stock === 0) return 'out'
    return stock <= threshold ? 'low' : 'in'
  }
  const lowStock = products.filter((product) => statusOf(product) === 'low').length
  const outOfStock = products.filter((product) => statusOf(product) === 'out').length
  const missingStock = products.filter((product) => statusOf(product) === 'unknown').length
  const normalizedSearch = search.trim().toLowerCase()
  const categories = [...new Set(products.map((product) => product.category).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  const filteredProducts = products.filter((product) => {
    const queryMatch = !normalizedSearch || [product.name, product.productId, product.sku].filter(Boolean).join(' ').toLowerCase().includes(normalizedSearch)
    return queryMatch
      && (categoryFilter === 'all' || product.category === categoryFilter)
      && (statusFilter === 'all' || statusOf(product) === statusFilter)
  }).sort((a, b) => (stockOf(a) ?? Number.MAX_SAFE_INTEGER) - (stockOf(b) ?? Number.MAX_SAFE_INTEGER))
  return <>
    <PageHeading eyebrow="Stock control" title="Inventory" detail="Availability controls customer purchasing. Without verified quantity tracking, available products have no quantity limit." />
    <div className="inventory-summary"><article><span>Recorded units</span><strong>{products.reduce((total, product) => total + (stockOf(product) ?? 0), 0).toLocaleString()}</strong></article><article><span>Low quantity · {threshold} or fewer</span><strong className={lowStock ? 'text-alert' : ''}>{lowStock}</strong></article><article><span>Zero recorded quantity</span><strong className={outOfStock ? 'text-alert' : ''}>{outOfStock}</strong></article><article><span>Missing quantity data</span><strong className={missingStock ? 'text-alert' : ''}>{missingStock}</strong></article></div>
    <section className="panel table-panel"><div className="table-heading"><div><span className="eyebrow">Stock ledger</span><h2>Current inventory</h2></div><span className="table-count">{filteredProducts.length} of {products.length} products</span></div>
      <div className="inventory-filters"><label>Search products<input type="search" placeholder="Name, SKU or product ID" value={search} onChange={(event) => setSearch(event.target.value)} /></label><label>Category<select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="all">All categories</option>{categories.map((category) => <option key={category} value={category}>{category}</option>)}</select></label><label>Quantity record status<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All record states</option><option value="in">Above threshold</option><option value="low">Low quantity</option><option value="out">Zero recorded</option><option value="unknown">Missing quantity data</option></select></label></div>
      <div className="table-scroll"><table><thead><tr><th>Product</th><th>SKU</th><th>Availability</th><th>Stock status</th><th>Quantity</th><th /></tr></thead><tbody>
        {filteredProducts.map((product) => {
          const currentStock = stockOf(product)
          const quantity = Object.prototype.hasOwnProperty.call(drafts, product.productId) ? drafts[product.productId] : currentStock ?? ''
          const status = statusOf(product)
          const tracksVariants = hasVariantOptions(product)
          return <tr key={product.productId}><td><div className="product-cell"><div className="product-mini-image">{product.images?.[0] ? <img src={product.images[0]} alt="" /> : <Package size={15} />}</div><div><strong>{product.name}</strong><small>{product.category}</small></div></div></td><td className="mono-cell">{product.sku || product.productId}</td><td><select aria-label={`Availability for ${product.name}`} value={product.isAvailable === true ? 'available' : product.isAvailable === false ? 'unavailable' : ''} disabled={working} onChange={(event) => onSetAvailability(product, event.target.value === 'available')}><option value="" disabled>Needs review</option><option value="available">Available</option><option value="unavailable">Unavailable</option></select></td><td><span className={`stock-chip stock-chip-${status}`}>{status === 'out' ? '0 recorded' : status === 'low' ? 'Low quantity' : status === 'unknown' ? 'Not recorded' : 'Recorded'}</span></td><td>{tracksVariants ? <button className="text-button" type="button" onClick={() => onEdit(product)}>Edit size/color counts</button> : <div className="stock-adjuster"><button type="button" className="stock-step-button" aria-label={`Decrease stock for ${product.name}`} disabled={working || currentStock === null || quantity <= 0} onClick={() => setDrafts((current) => ({ ...current, [product.productId]: Math.max(0, quantity - 1) }))}>−</button><input className="stock-input" type="number" min="0" step="1" aria-label={`Verified quantity for ${product.name}`} placeholder="Count" value={quantity} onChange={(event) => setDrafts((current) => ({ ...current, [product.productId]: event.target.value === '' ? '' : Number(event.target.value) }))} /><button type="button" className="stock-step-button" aria-label={`Increase stock for ${product.name}`} disabled={working || currentStock === null} onClick={() => setDrafts((current) => ({ ...current, [product.productId]: (Number(current[product.productId] ?? currentStock) || 0) + 1 }))}>+</button></div>}</td><td>{tracksVariants ? <button className="button button-small button-quiet" type="button" onClick={() => onEdit(product)}>Edit variants <Pencil size={13} /></button> : <button className="button button-small button-quiet" disabled={working || !Number.isInteger(quantity) || quantity < 0 || quantity === currentStock} onClick={() => onSave(product, quantity)}>Update <Check size={13} /></button>}</td></tr>
        })}
        {!filteredProducts.length && <tr><td colSpan="5"><p className="empty-inline">No products match these inventory filters.</p></td></tr>}
      </tbody></table></div>
    </section>
  </>
}

function OrdersTable({ orders, compact = false, onUpdate, onCancel, drafts = {}, setDrafts = () => {}, working }) {
  const [expanded, setExpanded] = useState({})
  return <div className="table-scroll"><table><thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th><th>Payment</th>{!compact && <><th>Delivery / messages</th><th>Manage</th></>}</tr></thead><tbody>
    {orders.map((order) => {
      const draft = drafts[order.orderNumber] || { orderStatus: order.status, paymentStatus: order.paymentStatus, carrier: order.carrier || '', trackingNumber: order.trackingNumber || '', trackingUrl: order.trackingUrl || '' }
      const canCancel = ['pending', 'pending_payment', 'confirmed', 'paid', 'processing', 'packed'].includes(order.status)
      const statusChoices = [order.status, ...(statusTransitions[order.status] || [])]
      if (order.status === 'pending_payment' && draft.paymentStatus !== 'paid') statusChoices.splice(1, 1)
      const paymentChoices = order.paymentMethod === 'cod'
        ? (order.status === 'delivered' && order.paymentStatus === 'pending' ? ['pending', 'paid'] : [order.paymentStatus])
        : order.paymentStatus === 'pending'
          ? ['pending', 'paid', 'failed']
          : order.paymentStatus === 'paid' && ['cancelled', 'returned'].includes(order.status)
            ? ['paid', 'refunded']
            : [order.paymentStatus]
      const setDraft = (field, value) => setDrafts((current) => ({ ...current, [order.orderNumber]: { ...draft, [field]: value } }))
      return <Fragment key={order.orderNumber}>
        <tr><td><strong className="mono-cell">{order.orderNumber}</strong><small className="cell-subtitle">{formatDate(order.createdAt)} · {order.items?.length || 0} items</small>{!compact && <button className="text-button order-detail-toggle" aria-expanded={Boolean(expanded[order.orderNumber])} onClick={() => setExpanded((current) => ({ ...current, [order.orderNumber]: !current[order.orderNumber] }))}>{expanded[order.orderNumber] ? 'Hide details' : 'View details'} <ChevronDown size={13} /></button>}</td><td><strong>{order.customer?.name || order.shippingAddress?.fullName || 'Customer'}</strong><small className="cell-subtitle">{order.customer?.email || order.shippingAddress?.phone || 'No contact details'}</small><small className="cell-subtitle">{order.customer?.phone || ''}</small></td><td>{formatPrice(order.total)}</td><td><span className={`status-badge status-${order.status.replaceAll('_', '-')}`}>{humanize(order.status)}</span></td><td><span className={`status-badge ${order.paymentStatus === 'paid' ? 'status-confirmed' : order.paymentStatus === 'failed' || order.paymentStatus === 'refunded' ? 'status-cancelled' : 'status-processing'}`}>{humanize(order.paymentStatus)}</span><small className="cell-subtitle">{humanize(order.paymentMethod)}</small></td>{!compact && <td className="notification-status-cell"><small className="cell-subtitle">ETA: {order.estimatedDeliveryAt ? formatDate(order.estimatedDeliveryAt) : 'Not set'}</small>{order.notifications?.length ? order.notifications.map((notification, index) => <span className="cell-subtitle notification-result" key={`${notification.event}-${notification.channel}-${index}`}><small>{humanize(notification.event)} · {humanize(notification.channel)}: {humanize(notification.status)}</small>{notification.attempts > 0 && <small>{notification.attempts} attempt(s)</small>}{notification.failureReason && <small className="notification-failure">{notification.failureReason}</small>}</span>) : <small className="cell-subtitle">No notifications queued</small>}</td>}{!compact && <td className="order-edit-cell">
          <label className="order-control-label">Order status<select value={draft.orderStatus} disabled={working} onChange={(event) => setDraft('orderStatus', event.target.value)}>{statusChoices.map((status) => <option key={status} value={status}>{humanize(status)}</option>)}</select></label>
          <label className="order-control-label">Payment status<select value={draft.paymentStatus} disabled={working} onChange={(event) => setDraft('paymentStatus', event.target.value)}>{paymentChoices.map((status) => <option key={status} value={status}>{humanize(status)}</option>)}</select></label>
          {order.paymentStatus === 'paid' && ['cancelled', 'returned'].includes(order.status) && <small className="payment-refund-note">Complete the provider refund before recording it here.</small>}
          <div className="order-action-row"><button className="button button-small button-quiet" disabled={working} onClick={() => onUpdate(order, draft)}><Check size={13} /> Save</button>{canCancel && <button className="text-button danger-text" disabled={working} onClick={() => onCancel(order)}><X size={14} /> Cancel</button>}</div>
          <details className="tracking-edit"><summary>Shipment details <ChevronDown size={13} /></summary><label>Carrier<input value={draft.carrier} maxLength="80" onChange={(event) => setDraft('carrier', event.target.value)} /></label><label>Tracking number<input value={draft.trackingNumber} maxLength="100" onChange={(event) => setDraft('trackingNumber', event.target.value)} /></label><label>HTTPS tracking URL<input type="url" value={draft.trackingUrl} maxLength="2048" onChange={(event) => setDraft('trackingUrl', event.target.value)} /></label></details>
        </td>}</tr>
        {!compact && expanded[order.orderNumber] && <tr className="order-detail-row"><td colSpan="7"><div className="order-detail-grid"><section><span className="eyebrow">Items</span>{order.items?.map((item, index) => <div className="order-detail-item" key={`${item.productId}-${index}`}><div><strong>{item.name}</strong><small>{item.productId} · {item.color || 'No color'} · Size {item.size} · Qty {item.quantity}</small></div><strong>{formatPrice(item.unitPrice * item.quantity)}</strong></div>)}<div className="order-total-lines"><span>Subtotal {formatPrice(order.subtotal)}</span><span>Discount -{formatPrice(order.discount)}</span><span>Shipping {formatPrice(order.shipping)}</span><strong>Total {formatPrice(order.total)}</strong></div></section><section><span className="eyebrow">Customer and delivery</span><strong>{order.shippingAddress?.fullName}</strong><p>{order.customer?.email || 'No email on account'} · {order.shippingAddress?.phone}</p><p>{order.shippingAddress?.houseBuilding}, {order.shippingAddress?.street}</p><p>{order.shippingAddress?.city}, {order.shippingAddress?.state} {order.shippingAddress?.pincode}</p><p>{order.shippingAddress?.country}</p><p>Estimated delivery: {order.estimatedDeliveryAt ? formatDate(order.estimatedDeliveryAt) : 'Not set'}</p><span className="eyebrow order-detail-subhead">Payment and tracking</span><p>{humanize(order.paymentMethod)} · {humanize(order.paymentStatus)}</p>{order.paymentId && <p>Payment reference: {order.paymentId}</p>}<p>Carrier: {order.carrier || 'Not set'} · Tracking: {order.trackingNumber || 'Not set'}</p>{order.trackingUrl && <a href={order.trackingUrl} target="_blank" rel="noreferrer">Open tracking link</a>}</section></div></td></tr>}
      </Fragment>
    })}
    {!orders.length && <tr><td colSpan={compact ? 5 : 7}><p className="empty-inline">No orders match these filters.</p></td></tr>}
  </tbody></table></div>
}

function OrdersView({ orders, search, drafts, setDrafts, onUpdate, onCancel, working }) {
  const [statusFilter, setStatusFilter] = useState('all')
  const [paymentFilter, setPaymentFilter] = useState('all')
  const [methodFilter, setMethodFilter] = useState('all')
  const normalizedSearch = search.trim().toLowerCase()
  const filtered = orders.filter((order) => {
    const orderText = [order.orderNumber, order.customer?.name, order.customer?.email, order.customer?.phone, order.shippingAddress?.fullName, order.shippingAddress?.phone, ...(order.items || []).map((item) => item.name)].filter(Boolean).join(' ').toLowerCase()
    return (!normalizedSearch || orderText.includes(normalizedSearch))
      && (statusFilter === 'all' || order.status === statusFilter)
      && (paymentFilter === 'all' || order.paymentStatus === paymentFilter)
      && (methodFilter === 'all' || order.paymentMethod === methodFilter)
  })
  return <><PageHeading eyebrow="Fulfillment" title="Orders" detail="Search the full order history, inspect customer and delivery details, and manage fulfillment." /><section className="panel table-panel"><div className="table-heading"><div><span className="eyebrow">All orders</span><h2>Order queue</h2></div><span className="table-count">{filtered.length} of {orders.length} orders</span></div><div className="order-filters"><label>Status<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All statuses</option>{orderStatuses.map((status) => <option key={status} value={status}>{humanize(status)}</option>)}</select></label><label>Payment<select value={paymentFilter} onChange={(event) => setPaymentFilter(event.target.value)}><option value="all">All payment states</option>{paymentStatuses.map((status) => <option key={status} value={status}>{humanize(status)}</option>)}</select></label><label>Method<select value={methodFilter} onChange={(event) => setMethodFilter(event.target.value)}><option value="all">All methods</option>{['razorpay', 'upi', 'google_pay', 'cod'].map((method) => <option key={method} value={method}>{humanize(method)}</option>)}</select></label></div><OrdersTable orders={filtered} drafts={drafts} setDrafts={setDrafts} onUpdate={onUpdate} onCancel={onCancel} working={working} /></section></>
}

function CustomersView({ customers, search }) {
  const filtered = customers.filter((customer) => `${customer.name ?? ''} ${customer.email ?? ''} ${customer.phone ?? ''}`.toLowerCase().includes(search.toLowerCase()))
  return <><PageHeading eyebrow="Customer book" title="Customers" detail="Accounts registered with the store." /><section className="panel table-panel"><div className="table-heading"><div><span className="eyebrow">Customer records</span><h2>All customers</h2></div><span className="table-count">{filtered.length} customers</span></div><div className="table-scroll"><table><thead><tr><th>Customer</th><th>Email</th><th>Phone</th><th>Joined</th><th>Verification</th></tr></thead><tbody>{filtered.map((customer) => <tr key={customer.id}><td><div className="customer-cell"><span className="user-avatar">{(customer.name || customer.email || '?').slice(0, 1).toUpperCase()}</span><strong>{customer.name || 'Customer'}</strong></div></td><td>{customer.email || '-'}</td><td>{customer.phone || '-'}</td><td>{formatDate(customer.createdAt)}</td><td><span className={`status-badge ${customer.emailVerified && customer.phoneVerified ? 'status-confirmed' : 'status-pending_payment'}`}>{customer.emailVerified && customer.phoneVerified ? 'Verified' : 'Incomplete'}</span></td></tr>)}{!filtered.length && <tr><td colSpan="5"><p className="empty-inline">No customers match this search.</p></td></tr>}</tbody></table></div></section></>
}

function CategoriesView({ categories, busy, onCreate, onUpdate, onDelete, onCreateSubcategory, onUpdateSubcategory, onDeleteSubcategory }) {
  const [newCategory, setNewCategory] = useState({ name: '', menuLabel: '', description: '' })
  const [newSubcategories, setNewSubcategories] = useState({})
  const [drafts, setDrafts] = useState(() => Object.fromEntries(categories.map((category) => [category.id, { ...category }])))
  const updateDraft = (category, field, value) => setDrafts((current) => ({ ...current, [category.id]: { ...current[category.id], [field]: value } }))
  const uploadCategoryImage = async (category, field, input) => {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    try {
      const [imageUrl] = await uploadAdminProductImages([file])
      updateDraft(category, field, imageUrl)
    } catch (uploadError) {
      window.alert(uploadError.message)
    }
  }
  const totalProducts = categories.reduce((sum, category) => sum + category.products, 0)
  return <><PageHeading eyebrow="Merchandising" title="Categories" detail="Build and arrange the store’s product taxonomy." />
    <section className="panel category-create"><div className="panel-heading"><div><span className="eyebrow">Category tree</span><h2>Create category</h2></div><Tags size={19} /></div><form className="category-create-form" onSubmit={async (event) => { event.preventDefault(); if (await onCreate(newCategory)) setNewCategory({ name: '', menuLabel: '', description: '' }) }}>
      <label className="field">Category name<input value={newCategory.name} onChange={(event) => setNewCategory((current) => ({ ...current, name: event.target.value }))} maxLength="80" required /></label>
      <label className="field">Navigation label<input value={newCategory.menuLabel} onChange={(event) => setNewCategory((current) => ({ ...current, menuLabel: event.target.value }))} maxLength="80" placeholder="Optional" /></label>
      <label className="field">Description<input value={newCategory.description} onChange={(event) => setNewCategory((current) => ({ ...current, description: event.target.value }))} maxLength="500" /></label>
      <button className="button button-primary" disabled={busy}><CirclePlus size={15} /> Create category</button>
    </form></section>
    <div className="category-manager-summary"><span>{categories.length} categories</span><span>{totalProducts} products classified</span></div>
    <div className="category-manager-list">{categories.map((category, index) => {
      const draft = drafts[category.id] ?? category
      const subcategoryName = newSubcategories[category.id] ?? ''
      return <article className="panel category-manager-card" key={category.id}><div className="category-manager-heading"><div><span className="eyebrow">Category / {String(index + 1).padStart(2, '0')} · {category.products} products</span><h2>{draft.name}</h2></div><span className={`status-badge ${draft.isActive ? 'status-confirmed' : 'status-cancelled'}`}>{draft.isActive ? 'Enabled' : 'Disabled'}</span></div>
        <div className="category-edit-grid"><label className="field">Name<input value={draft.name} onChange={(event) => updateDraft(category, 'name', event.target.value)} maxLength="80" /></label><label className="field">Navigation label<input value={draft.menuLabel ?? ''} onChange={(event) => updateDraft(category, 'menuLabel', event.target.value)} maxLength="80" /></label><label className="field">Order<input type="number" min="0" max="1000" value={draft.position} onChange={(event) => updateDraft(category, 'position', Number(event.target.value))} /></label><label className="field category-edit-wide">Description<textarea rows="2" value={draft.description ?? ''} onChange={(event) => updateDraft(category, 'description', event.target.value)} maxLength="500" /></label>
          <label className="field">Category image URL<input value={draft.imageUrl ?? ''} onChange={(event) => updateDraft(category, 'imageUrl', event.target.value)} /><span className="category-upload-control"><Upload size={13} /> Upload image<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(event) => uploadCategoryImage(category, 'imageUrl', event.currentTarget)} /></span></label>
          <label className="field">Category banner URL<input value={draft.bannerUrl ?? ''} onChange={(event) => updateDraft(category, 'bannerUrl', event.target.value)} /><span className="category-upload-control"><Upload size={13} /> Upload banner<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(event) => uploadCategoryImage(category, 'bannerUrl', event.currentTarget)} /></span></label>
        </div>
        <div className="category-manager-flags"><label><input type="checkbox" checked={draft.isActive} onChange={(event) => updateDraft(category, 'isActive', event.target.checked)} /> Enabled</label><label><input type="checkbox" checked={draft.inNavigation} onChange={(event) => updateDraft(category, 'inNavigation', event.target.checked)} /> Show in MEN navigation</label><button className="button button-small button-primary" disabled={busy} onClick={() => onUpdate(category, { name: draft.name, menuLabel: draft.menuLabel, description: draft.description, imageUrl: draft.imageUrl, bannerUrl: draft.bannerUrl, isActive: draft.isActive, inNavigation: draft.inNavigation, position: draft.position })}><Check size={13} /> Save category</button><button className="text-button danger-text" disabled={busy} onClick={() => onDelete(category)}><Trash2 size={14} /> Delete category</button></div>
        <div className="subcategory-manager"><div className="subcategory-heading"><strong>Subcategories</strong><span>{draft.subcategories.length}</span></div>{draft.subcategories.map((subcategory) => <div className="subcategory-edit-row" key={subcategory.id}><input aria-label={`${subcategory.name} name`} value={subcategory.name} onChange={(event) => setDrafts((current) => ({ ...current, [category.id]: { ...current[category.id], subcategories: current[category.id].subcategories.map((item) => item.id === subcategory.id ? { ...item, name: event.target.value } : item) } }))} maxLength="80" /><input aria-label={`${subcategory.name} order`} type="number" min="0" max="1000" value={subcategory.position} onChange={(event) => setDrafts((current) => ({ ...current, [category.id]: { ...current[category.id], subcategories: current[category.id].subcategories.map((item) => item.id === subcategory.id ? { ...item, position: Number(event.target.value) } : item) } }))} /><label><input type="checkbox" checked={subcategory.isActive} onChange={(event) => onUpdateSubcategory(category, subcategory, { isActive: event.target.checked })} /> Enabled</label><span className="subcategory-product-count">{subcategory.products} products</span><button className="icon-button" title={`Save ${subcategory.name}`} disabled={busy} onClick={() => onUpdateSubcategory(category, subcategory, { name: subcategory.name, position: subcategory.position })}><Check size={14} /></button><button className="icon-button danger-icon" title={`Delete ${subcategory.name}`} disabled={busy} onClick={() => onDeleteSubcategory(category, subcategory)}><Trash2 size={14} /></button></div>)}
          <form className="subcategory-create-form" onSubmit={async (event) => { event.preventDefault(); if (await onCreateSubcategory(category, { name: subcategoryName })) setNewSubcategories((current) => ({ ...current, [category.id]: '' })) }}><input aria-label={`New subcategory for ${category.name}`} placeholder="Add a subcategory" value={subcategoryName} onChange={(event) => setNewSubcategories((current) => ({ ...current, [category.id]: event.target.value }))} maxLength="80" required /><button className="button button-small button-quiet" disabled={busy}><CirclePlus size={13} /> Add subcategory</button></form>
        </div>
      </article>
    })}</div>
  </>
}

function BrandsView({ brands, working, onCreate, onUpdate, onDelete }) {
  const [form, setForm] = useState({ name: '', category: 'Casual', description: '' })
  const [drafts, setDrafts] = useState(() => Object.fromEntries(brands.map((brand) => [brand.id, { ...brand }])))
  const updateDraft = (brand, field, value) => setDrafts((current) => ({ ...current, [brand.id]: { ...current[brand.id], [field]: value } }))
  return <><PageHeading eyebrow="Merchandising" title="Brands" detail="Manage the brands available to assign to products." />
    <section className="panel brand-create"><div className="panel-heading"><div><span className="eyebrow">Brand book</span><h2>Add a brand</h2></div><Tags size={19} /></div><form className="brand-create-form" onSubmit={async (event) => { event.preventDefault(); if (await onCreate(form)) setForm({ name: '', category: 'Casual', description: '' }) }}>
      <label className="field">Brand name<input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} maxLength="100" required /></label>
      <label className="field">Brand category<select value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}>{brandCategories.map((category) => <option key={category}>{category}</option>)}</select></label>
      <label className="field">Description<input value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} maxLength="500" /></label>
      <button className="button button-primary" disabled={working}><CirclePlus size={15} /> Add brand</button>
    </form></section>
    <section className="panel table-panel brand-list"><div className="table-heading"><div><span className="eyebrow">Catalogue brands</span><h2>Manage brands</h2></div><span className="table-count">{brands.length} brands</span></div><div className="table-scroll"><table><thead><tr><th>Name</th><th>Category</th><th>Description</th><th>Status</th><th /></tr></thead><tbody>{brands.map((brand) => {
      const draft = drafts[brand.id] ?? brand
      return <tr key={brand.id}><td><input aria-label={`${brand.name} name`} value={draft.name} onChange={(event) => updateDraft(brand, 'name', event.target.value)} maxLength="100" /></td><td><select aria-label={`${brand.name} category`} value={draft.category} onChange={(event) => updateDraft(brand, 'category', event.target.value)}>{brandCategories.map((category) => <option key={category}>{category}</option>)}</select></td><td><input aria-label={`${brand.name} description`} value={draft.description ?? ''} onChange={(event) => updateDraft(brand, 'description', event.target.value)} maxLength="500" /></td><td><button className={`status-badge ${draft.isActive ? 'status-confirmed' : 'status-cancelled'}`} disabled={working} onClick={() => updateDraft(brand, 'isActive', !draft.isActive)}>{draft.isActive ? 'Active' : 'Inactive'}</button></td><td><div className="row-actions"><button className="icon-button" title={`Save ${brand.name}`} disabled={working} onClick={() => onUpdate(brand, { name: draft.name, category: draft.category, description: draft.description, isActive: draft.isActive })}><Check size={15} /></button><button className="icon-button danger-icon" title={`Delete ${brand.name}`} disabled={working} onClick={() => onDelete(brand)}><Trash2 size={15} /></button></div></td></tr>
    })}{!brands.length && <tr><td colSpan="5"><p className="empty-inline">No brands have been added.</p></td></tr>}</tbody></table></div></section>
  </>
}

function ReviewsView({ reviews, search, onDelete, onToggleApproval, working }) {
  const filtered = reviews.filter((review) => `${review.reviewerName} ${review.productName} ${review.comment}`.toLowerCase().includes(search.toLowerCase()))
  return <><PageHeading eyebrow="Customer voice" title="Reviews" detail="Approve customer reviews for the storefront or remove inappropriate content." /><section className="review-list">{filtered.map((review) => <article className="panel review-card" key={review.id}><div className="review-top"><div><strong>{review.reviewerName || 'Customer'}</strong><span>{review.productName} · {formatDate(review.createdAt)}</span><span className={`status-badge ${review.isApproved ? 'status-confirmed' : 'status-processing'}`}>{review.isApproved ? 'Published' : 'Needs approval'}</span></div><div className="rating-mark"><Star size={14} fill="currentColor" /> {review.rating}</div></div><p>{review.comment || 'No written comment.'}</p><div className="review-actions"><button className="button button-small button-quiet" disabled={working} onClick={() => onToggleApproval(review)}><Check size={13} /> {review.isApproved ? 'Unpublish' : 'Approve'}</button><button className="text-button danger-text" disabled={working} onClick={() => onDelete(review)}><Trash2 size={14} /> Remove</button></div></article>)}{!filtered.length && <section className="panel empty-panel"><p className="empty-inline">No reviews match this search.</p></section>}</section></>
}

function CouponForm({ onCreate, busy }) {
  const [form, setForm] = useState({ code: '', discountType: 'percentage', discountValue: '', minimumOrder: '', expiresAt: '' })
  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }))
  return <form className="coupon-form" onSubmit={(event) => { event.preventDefault(); onCreate({
    code: form.code, discountType: form.discountType, discountValue: Number(form.discountValue), minimumOrder: Number(form.minimumOrder || 0), expiresAt: form.expiresAt || null,
  }) }}>
    <label className="field">Code<input name="code" value={form.code} onChange={update} placeholder="AUTUMN15" required maxLength="32" /></label>
    <label className="field">Discount<select name="discountType" value={form.discountType} onChange={update}><option value="percentage">Percentage</option><option value="fixed">Fixed INR</option></select></label>
    <label className="field">Value<input name="discountValue" type="number" min="0.01" step="0.01" value={form.discountValue} onChange={update} required /></label>
    <label className="field">Minimum order<input name="minimumOrder" type="number" min="0" step="1" value={form.minimumOrder} onChange={update} /></label>
    <label className="field">Expires<input name="expiresAt" type="date" value={form.expiresAt} onChange={update} /></label>
    <button className="button button-primary" disabled={busy}><CirclePlus size={15} /> Create coupon</button>
  </form>
}

function CouponsView({ coupons, search, onCreate, onToggle, onDelete, working }) {
  const filtered = coupons.filter((coupon) => coupon.code.toLowerCase().includes(search.toLowerCase()))
  return <><PageHeading eyebrow="Promotions" title="Coupons" detail="Create and manage discount codes for upcoming campaigns." /><section className="panel coupon-create"><div className="panel-heading"><div><span className="eyebrow">New campaign code</span><h2>Create coupon</h2></div><BadgePercent size={19} /></div><CouponForm onCreate={onCreate} busy={working} /></section><section className="panel table-panel coupon-list"><div className="table-heading"><div><span className="eyebrow">Promotions</span><h2>Active and archived</h2></div><span className="table-count">{filtered.length} codes</span></div><div className="table-scroll"><table><thead><tr><th>Code</th><th>Offer</th><th>Minimum order</th><th>Expires</th><th>Uses</th><th>Status</th><th /></tr></thead><tbody>{filtered.map((coupon) => <tr key={coupon.id}><td><strong className="coupon-code">{coupon.code}</strong></td><td>{coupon.discountType === 'percentage' ? `${coupon.discountValue}% off` : `${formatPrice(coupon.discountValue)} off`}</td><td>{formatPrice(coupon.minimumOrder)}</td><td>{coupon.expiresAt ? formatDate(coupon.expiresAt) : 'No expiry'}</td><td>{coupon.usageCount}{coupon.usageLimit ? ` / ${coupon.usageLimit}` : ''}</td><td><button className={`status-badge ${coupon.active ? 'status-confirmed' : 'status-cancelled'}`} onClick={() => onToggle(coupon)}>{coupon.active ? 'Active' : 'Paused'}</button></td><td><button className="icon-button danger-icon" title="Delete coupon" disabled={working} onClick={() => onDelete(coupon)}><Trash2 size={15} /></button></td></tr>)}{!filtered.length && <tr><td colSpan="7"><p className="empty-inline">No coupon codes created.</p></td></tr>}</tbody></table></div></section></>
}

function AnalyticsView({ analytics, overview }) {
  const totalRevenue = analytics.daily?.reduce((sum, day) => sum + day.revenue, 0) || 0
  const totalOrders = analytics.daily?.reduce((sum, day) => sum + day.orders, 0) || 0
  return <><PageHeading eyebrow="Performance" title="Analytics" detail="A 14-day view of paid revenue and product movement." /><div className="analytics-summary"><article><span>Revenue in period</span><strong>{formatPrice(totalRevenue)}</strong><small><ArrowUpRight size={13} /> captured and delivered orders</small></article><article><span>Orders in period</span><strong>{totalOrders}</strong><small><ArrowDownRight size={13} /> all non-cancelled orders</small></article><article><span>Lifetime revenue</span><strong>{formatPrice(overview.totalRevenue)}</strong><small>Recognized revenue</small></article></div><section className="panel analytics-chart"><div className="panel-heading"><div><span className="eyebrow">Daily totals</span><h2>Revenue, last 14 days</h2></div><span className="panel-unit">INR</span></div><SalesChart daily={analytics.daily} /></section><section className="panel table-panel"><div className="table-heading"><div><span className="eyebrow">Product mix</span><h2>Top sellers</h2></div></div><div className="table-scroll"><table><thead><tr><th>Rank</th><th>Product</th><th>Units sold</th><th>Sales value</th></tr></thead><tbody>{analytics.topProducts?.map((product, index) => <tr key={product._id}><td>{String(index + 1).padStart(2, '0')}</td><td>{product.name}</td><td>{product.quantity}</td><td>{formatPrice(product.revenue)}</td></tr>)}</tbody></table></div></section></>
}

function SettingsView({ settings, onSave, busy }) {
  const [form, setForm] = useState(() => ({
    lowStockThreshold: settings.lowStockThreshold,
    expectedDeliveryDays: settings.expectedDeliveryDays,
    campaigns: (settings.campaigns ?? []).map((campaign) => ({ ...campaign,
      startsAt: campaign.startsAt ? toDateTimeLocal(campaign.startsAt) : '',
      endsAt: campaign.endsAt ? toDateTimeLocal(campaign.endsAt) : '',
    })),
  }))
  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: Number(event.target.value) }))
  const updateCampaign = (index, field, value) => setForm((current) => ({
    ...current,
    campaigns: current.campaigns.map((campaign, campaignIndex) => campaignIndex === index ? { ...campaign, [field]: value } : campaign),
  }))
  const submit = (event) => {
    event.preventDefault()
    onSave({ ...form, campaigns: form.campaigns.map((campaign) => ({
      ...campaign,
      startsAt: campaign.startsAt ? new Date(campaign.startsAt).toISOString() : null,
      endsAt: campaign.endsAt ? new Date(campaign.endsAt).toISOString() : null,
    })) })
  }
  return <><PageHeading eyebrow="Workspace controls" title="Settings" detail="Tune store operations and schedule storefront campaigns." /><form noValidate onSubmit={submit}>
    <section className="panel settings-panel"><div className="panel-heading"><div><span className="eyebrow">Store operations</span><h2>Operational defaults</h2></div><Settings2 size={19} /></div><div className="settings-form"><label className="field">Low-stock alert threshold<small>Products at or below this quantity are flagged.</small><input type="number" name="lowStockThreshold" value={form.lowStockThreshold} min="0" max="100" onChange={update} required /></label><label className="field">Expected delivery days<small>Calendar days from order placement.</small><input type="number" name="expectedDeliveryDays" value={form.expectedDeliveryDays} min="1" max="30" onChange={update} required /></label></div></section>
    <section className="panel settings-panel campaign-settings"><div className="panel-heading"><div><span className="eyebrow">Storefront promotions</span><h2>Festival and seasonal campaigns</h2></div><Tags size={19} /></div><div className="campaign-admin-list">{form.campaigns.map((campaign, index) => <fieldset className="campaign-admin-item" key={campaign.slug}><legend><label><input type="checkbox" checked={campaign.active} onChange={(event) => updateCampaign(index, 'active', event.target.checked)} />{campaign.title}</label></legend><div className="campaign-admin-fields"><label className="field">Title<input value={campaign.title} onChange={(event) => updateCampaign(index, 'title', event.target.value)} required maxLength="80" /></label><label className="field">Eyebrow<input value={campaign.eyebrow ?? ''} onChange={(event) => updateCampaign(index, 'eyebrow', event.target.value)} maxLength="80" /></label><label className="field campaign-admin-wide">Description<textarea value={campaign.description ?? ''} onChange={(event) => updateCampaign(index, 'description', event.target.value)} maxLength="240" rows="2" /></label><label className="field campaign-admin-wide">Image URL<input type="url" value={campaign.imageUrl ?? ''} onChange={(event) => updateCampaign(index, 'imageUrl', event.target.value)} /></label><label className="field campaign-admin-wide">Store link<input value={campaign.href} onChange={(event) => updateCampaign(index, 'href', event.target.value)} required placeholder="/shop?season=Summer" /></label><label className="field">Starts at<input type="datetime-local" value={campaign.startsAt} onChange={(event) => updateCampaign(index, 'startsAt', event.target.value)} /></label><label className="field">Ends at<input type="datetime-local" value={campaign.endsAt} onChange={(event) => updateCampaign(index, 'endsAt', event.target.value)} /></label><label className="field">Display order<input type="number" min="0" max="100" value={campaign.position} onChange={(event) => updateCampaign(index, 'position', Number(event.target.value))} /></label></div></fieldset>)}</div><button className="button button-primary" disabled={busy}>Save settings and campaigns <Check size={15} /></button></section>
  </form><section className="panel access-panel"><span className="eyebrow">Access control</span><h2>Administrator permissions</h2><p>Product, order, customer, coupon, and settings APIs require an authenticated account with the admin role. Staff credentials are managed by the store owner.</p></section></>
}

function toDateTimeLocal(value) {
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

function App() {
  const [user, setUser] = useState(null)
  const [booting, setBooting] = useState(true)
  const [loginBusy, setLoginBusy] = useState(false)
  const [loginError, setLoginError] = useState('')
  const [section, setSection] = useState('dashboard')
  const [data, setData] = useState(null)
  const [loadingData, setLoadingData] = useState(true)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [todayLabel] = useState(() => new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }))
  const [productDraft, setProductDraft] = useState(undefined)
  const [orderDrafts, setOrderDrafts] = useState({})

  useEffect(() => {
    const handleSessionExpired = () => {
      setUser(null)
      setData(null)
      setLoadingData(false)
      setSection('dashboard')
      setError('')
      setLoginError('Your administrator session is no longer authorized. Please sign in again.')
    }
    window.addEventListener('admin:session-expired', handleSessionExpired)
    return () => window.removeEventListener('admin:session-expired', handleSessionExpired)
  }, [])

  useEffect(() => {
    let active = true
    restoreAdminSession().then((admin) => {
      if (!active) return
      setUser(admin)
      if (!admin) setLoadingData(false)
    }).catch((restoreError) => {
      if (active) {
        setLoginError(restoreError.message || 'Could not restore the administrator session. Please try signing in again.')
        setLoadingData(false)
      }
    }).finally(() => { if (active) setBooting(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!user) return undefined
    let active = true
    loadAdminData().then((nextData) => { if (active) setData(nextData) }).catch((loadError) => { if (active) setError(loadError.message) }).finally(() => { if (active) setLoadingData(false) })
    return () => { active = false }
  }, [user])

  const reloadData = async () => setData(await loadAdminData())
  const runMutation = async (action, message) => {
    setWorking(true)
    setError('')
    setNotice('')
    try { await action(); await reloadData(); setNotice(message); return true } catch (requestError) { setError(requestError.message); return false } finally { setWorking(false) }
  }
  const navigate = (key) => {
    setSearch(''); setError(''); setNotice('')
    if (key === 'addProduct') { setProductDraft(null); setSection('products'); return }
    setProductDraft(undefined); setSection(key)
  }
  const handleLogin = async (credentials) => {
    setLoginBusy(true); setLoginError('')
    try { setLoadingData(true); setUser(await loginAdmin(credentials))     } catch (loginFailure) {
      setLoadingData(false)
      setLoginError(loginFailure.status === 401 ? 'Incorrect username or password.' : loginFailure.message)
    } finally { setLoginBusy(false) }
  }
  const handleLogout = async () => {
    setLoginError('')
    try {
      await logoutAdmin()
    } catch (logoutError) {
      setLoginError(logoutError.message || 'Could not reach the API to end your session.')
    } finally {
      setUser(null); setData(null); setLoadingData(false); setSection('dashboard')
    }
  }
  const saveProduct = async (payload) => {
    const editing = productDraft && productDraft !== null
    const ok = await runMutation(() => apiRequest(editing ? `/products/${encodeURIComponent(productDraft.productId)}` : '/products', { method: editing ? 'PATCH' : 'POST', body: payload }), editing ? 'Product updated.' : 'Product created.')
    if (ok) setProductDraft(undefined)
  }
  const deleteProduct = async (product) => {
    if (!window.confirm(`Archive ${product.name}? It will be removed from the customer catalogue, while existing order history remains intact. You can restore it later by editing the product.`)) return
    await runMutation(() => apiRequest(`/products/${encodeURIComponent(product.productId)}`, { method: 'DELETE' }), 'Product archived. Existing order history is preserved.')
  }
  const saveStock = (product, stock) => runMutation(() => apiRequest(`/products/${encodeURIComponent(product.productId)}`, { method: 'PATCH', body: { stock } }), `Inventory updated for ${product.name}.`)
  const setProductAvailability = (product, isAvailable) => runMutation(
    () => apiRequest(`/products/${encodeURIComponent(product.productId)}`, { method: 'PATCH', body: { isAvailable } }),
    `${product.name} marked ${isAvailable ? 'available' : 'unavailable'}.`,
  )
  const makeAllProductsAvailable = async () => {
    if (!window.confirm('Are you sure you want to make all active products available?')) return
    setWorking(true)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest('/admin/products/availability/all', { method: 'PATCH' })
      await loadAdminData().then(setData)
      setNotice(`${result.data.modifiedCount} products updated successfully.`)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setWorking(false)
    }
  }
  const makeAllProductsUnavailable = async () => {
    if (!window.confirm('Are you sure you want to make all active products unavailable?')) return
    setWorking(true)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest('/admin/products/availability/all', { method: 'PATCH', body: { isAvailable: false } })
      await loadAdminData().then(setData)
      setNotice(`${result.data.modifiedCount} products updated successfully.`)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setWorking(false)
    }
  }
  const updateOrder = async (order, draft) => {
    const updates = {}
    if (draft.orderStatus !== order.status) updates.orderStatus = draft.orderStatus
    if (draft.paymentStatus !== order.paymentStatus) updates.paymentStatus = draft.paymentStatus
    for (const field of ['carrier', 'trackingNumber', 'trackingUrl']) if ((draft[field] || '') !== (order[field] || '')) updates[field] = draft[field] || ''
    if (!Object.keys(updates).length) return
    const ok = await runMutation(() => apiRequest(`/admin/orders/${encodeURIComponent(order.orderNumber)}/status`, { method: 'PATCH', body: updates }), 'Order details updated.')
    if (ok) setOrderDrafts((current) => { const next = { ...current }; delete next[order.orderNumber]; return next })
  }
  const cancelOrder = async (order) => {
    if (!window.confirm(`Cancel order ${order.orderNumber}? Reserved stock will be returned to inventory.`)) return
    await runMutation(() => apiRequest(`/admin/orders/${encodeURIComponent(order.orderNumber)}/status`, { method: 'PATCH', body: { orderStatus: 'cancelled' } }), `Order ${order.orderNumber} cancelled.`)
    setOrderDrafts((current) => { const next = { ...current }; delete next[order.orderNumber]; return next })
  }

  if (booting) return <main className="boot-screen"><span className="brand-mark"><Shirt size={19} /></span><p>Opening the admin studio...</p></main>
  if (!user) return <LoginScreen onLogin={handleLogin} error={loginError} busy={loginBusy} />
  if (!data) return <main className="boot-screen"><span className="brand-mark"><Shirt size={19} /></span><p>{loadingData ? 'Loading store data...' : error || 'Store data is unavailable.'}</p><button className="button button-quiet" onClick={() => loadAdminData().then(setData).catch((loadError) => setError(loadError.message))}><RefreshCw size={15} /> Retry</button><button className="text-button" onClick={handleLogout}>Sign out</button></main>

  const activePage = navigation.find((item) => item.key === section)
  const threshold = data.overview?.lowStockThreshold ?? data.settings.lowStockThreshold ?? 5
  const renderSection = () => {
    if (section === 'dashboard') return <DashboardView data={data} onNavigate={navigate} />
    if (section === 'products') return productDraft !== undefined ? <ProductEditor key={productDraft?.productId ?? 'new-product'} product={productDraft} categories={data.categories} brands={data.brands} onCancel={() => setProductDraft(undefined)} onSave={saveProduct} busy={working} /> : <ProductsView products={data.products} categories={data.categories} search={search} onAdd={() => setProductDraft(null)} onEdit={setProductDraft} onDelete={deleteProduct} onSetAvailability={setProductAvailability} onMakeAllAvailable={makeAllProductsAvailable} onMakeAllUnavailable={makeAllProductsUnavailable} working={working} />
    if (section === 'inventory') return productDraft !== undefined
      ? <ProductEditor key={productDraft?.productId ?? 'new-product'} product={productDraft} categories={data.categories} brands={data.brands} onCancel={() => setProductDraft(undefined)} onSave={saveProduct} busy={working} trackVariantInventory />
      : <InventoryView products={data.products} threshold={threshold} onSave={saveStock} onSetAvailability={setProductAvailability} onEdit={(product) => setProductDraft(product)} working={working} />
    if (section === 'brands') return <BrandsView key={data.brands.map((brand) => `${brand.id}:${brand.updatedAt}`).join('|')} brands={data.brands} working={working} onCreate={(body) => runMutation(() => apiRequest('/admin/brands', { method: 'POST', body }), 'Brand created.')} onUpdate={(brand, body) => runMutation(() => apiRequest(`/admin/brands/${brand.id}`, { method: 'PATCH', body }), 'Brand updated.')} onDelete={(brand) => window.confirm(`Remove ${brand.name}?`) && runMutation(() => apiRequest(`/admin/brands/${brand.id}`, { method: 'DELETE' }), 'Brand removed.')} />
    if (section === 'orders') return <OrdersView orders={data.orders} search={search} drafts={orderDrafts} setDrafts={setOrderDrafts} onUpdate={updateOrder} onCancel={cancelOrder} working={working} />
    if (section === 'customers') return <CustomersView customers={data.customers} search={search} />
    if (section === 'categories') return <CategoriesView key={data.categories.map((category) => `${category.id}:${category.updatedAt}`).join('|')} categories={data.categories} busy={working}
      onCreate={(body) => runMutation(() => apiRequest('/admin/categories', { method: 'POST', body }), 'Category created.')}
      onUpdate={(category, body) => runMutation(() => apiRequest(`/admin/categories/${category.id}`, { method: 'PATCH', body }), 'Category updated.')}
      onDelete={(category) => window.confirm(`Delete ${category.name}? Categories assigned to products cannot be deleted.`) && runMutation(() => apiRequest(`/admin/categories/${category.id}`, { method: 'DELETE' }), 'Category deleted.')}
      onCreateSubcategory={(category, body) => runMutation(() => apiRequest(`/admin/categories/${category.id}/subcategories`, { method: 'POST', body }), 'Subcategory created.')}
      onUpdateSubcategory={(category, subcategory, body) => runMutation(() => apiRequest(`/admin/categories/${category.id}/subcategories/${subcategory.id}`, { method: 'PATCH', body }), 'Subcategory updated.')}
      onDeleteSubcategory={(category, subcategory) => window.confirm(`Delete ${subcategory.name}? Subcategories assigned to products cannot be deleted.`) && runMutation(() => apiRequest(`/admin/categories/${category.id}/subcategories/${subcategory.id}`, { method: 'DELETE' }), 'Subcategory deleted.')} />
    if (section === 'reviews') return <ReviewsView reviews={data.reviews} search={search} working={working} onToggleApproval={(review) => runMutation(() => apiRequest(`/admin/reviews/${encodeURIComponent(review.productId)}/${encodeURIComponent(review.id)}`, { method: 'PATCH', body: { isApproved: !review.isApproved } }), `Review ${review.isApproved ? 'unpublished' : 'approved'}.`)} onDelete={(review) => window.confirm('Remove this review permanently?') && runMutation(() => apiRequest(`/admin/reviews/${encodeURIComponent(review.productId)}/${encodeURIComponent(review.id)}`, { method: 'DELETE' }), 'Review removed.')} />
    if (section === 'coupons') return <CouponsView coupons={data.coupons} search={search} working={working} onCreate={(body) => runMutation(() => apiRequest('/admin/coupons', { method: 'POST', body }), 'Coupon created.')} onToggle={(coupon) => runMutation(() => apiRequest(`/admin/coupons/${coupon.id}`, { method: 'PATCH', body: { active: !coupon.active } }), `Coupon ${coupon.active ? 'paused' : 'activated'}.`)} onDelete={(coupon) => window.confirm(`Delete ${coupon.code}?`) && runMutation(() => apiRequest(`/admin/coupons/${coupon.id}`, { method: 'DELETE' }), 'Coupon deleted.')} />
    if (section === 'analytics') return <AnalyticsView analytics={data.analytics} overview={data.overview} />
    return <SettingsView key={data.settings.updatedAt} settings={data.settings} busy={working} onSave={(body) => runMutation(() => apiRequest('/admin/settings', { method: 'PATCH', body }), 'Settings saved.')} />
  }

  return <div className="admin-app">
    <AdminSidebar user={user} active={productDraft !== undefined ? 'products' : section} onNavigate={navigate} onLogout={handleLogout} />
    <main className="admin-main">
      <header className="admin-topbar"><div className="topbar-breadcrumb"><span>YaariFits</span><ArrowRight size={13} /><strong>{activePage?.label || 'Products'}</strong></div><div className="topbar-tools"><label className="workspace-search"><Search size={16} /><input aria-label="Search current section" placeholder={`Search ${activePage?.label?.toLowerCase() || 'products'}...`} value={search} onChange={(event) => setSearch(event.target.value)} /></label><span className="topbar-date">{todayLabel}</span><button className="icon-button" title="Refresh dashboard data" disabled={loadingData} onClick={() => loadAdminData().then(setData).catch((loadError) => setError(loadError.message))}><RefreshCw size={16} /></button></div></header>
      <div className="admin-content">
        {error && <div className="inline-alert error" role="alert">{error}<button className="alert-dismiss" aria-label="Dismiss error" onClick={() => setError('')}><X size={15} /></button></div>}
        {notice && <div className="inline-alert success" role="status"><Check size={15} />{notice}<button className="alert-dismiss" aria-label="Dismiss message" onClick={() => setNotice('')}><X size={15} /></button></div>}
        {loadingData && <div className="refresh-line"><RefreshCw size={13} /> Updating store data</div>}
        {renderSection()}
      </div>
    </main>
  </div>
}

export default App
