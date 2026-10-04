import { Fragment, useEffect, useState } from 'react'
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, BadgePercent, Boxes, Check,
  ChevronDown, CirclePlus, ClipboardList, LayoutDashboard, LogOut, Package,
  PackageCheck, Pencil, RefreshCw, Search, Settings2, ShieldCheck, Shirt,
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
const adminLoginImages = ['clothing-014.jpg', 'clothing-015.jpg', 'clothing-016.jpg', 'clothing-017.jpg', 'clothing-018.jpg']

const formatPrice = (amount = 0) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0,
}).format(amount)
const formatDate = (value) => value
  ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
  : '-'
const humanize = (value = '') => value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())

async function getAllProducts() {
  const firstPage = await apiRequest('/products?limit=100')
  const remainingPages = await Promise.all(Array.from(
    { length: Math.max(0, firstPage.pagination.totalPages - 1) },
    (_, index) => apiRequest(`/products?limit=100&page=${index + 2}`),
  ))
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
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  return <main className="login-layout">
    <section className="login-story">
      <div className="login-story-slideshow" aria-hidden="true">
        {adminLoginImages.map((image, index) => <div className="login-story-slide" key={image} style={{ '--slide-image': `url("/clothing-images/${image}")`, '--slide-delay': `${index * 8}s` }} />)}
        <div className="login-story-overlay" />
      </div>
      <div className="login-brand"><span className="brand-mark"><Shirt size={19} /></span><span>COMMON FORM <small>OPERATIONS</small></span></div>
      <div className="login-story-copy"><span className="eyebrow">Back office / 01</span><h1>Good work,<br />well run.</h1><p>One clear view of the store, from the first product to the last mile.</p></div>
      <div className="login-story-foot"><span>STORE OPERATIONS</span><span>EST. 2024</span></div>
    </section>
    <section className="login-panel"><div className="login-panel-inner">
      <span className="eyebrow">Administrator access</span><h2>Sign in</h2><p>Use your staff account to continue.</p>
      <form onSubmit={(event) => { event.preventDefault(); onLogin({ identifier, password }) }}>
        <label className="field">Email or phone<input autoComplete="username" value={identifier} onChange={(event) => setIdentifier(event.target.value)} required /></label>
        <label className="field">Password<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
        {error && <div className="inline-alert error" role="alert">{error}</div>}
        <button className="button button-primary login-submit" disabled={busy}>{busy ? 'Checking access...' : 'Enter dashboard'} <ArrowRight size={16} /></button>
      </form>
      <div className="login-security"><ShieldCheck size={16} /><span>Protected by Common Form staff access</span></div>
    </div></section>
  </main>
}

function AdminSidebar({ user, active, onNavigate, onLogout }) {
  const groups = [...new Set(navigation.map((item) => item.group))]
  return <aside className="admin-sidebar">
    <div className="sidebar-brand"><span className="brand-mark"><Shirt size={18} /></span><span>COMMON FORM<small>ADMIN STUDIO</small></span></div>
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
  const lowStock = data.products.filter((product) => product.stock <= (stats.lowStockThreshold ?? 5)).sort((a, b) => a.stock - b.stock).slice(0, 5)
  const cards = [
    { label: 'Total products', value: stats.totalProducts ?? 0, icon: ShoppingBag, tone: 'green', note: 'Active catalogue' },
    { label: 'Total orders', value: stats.totalOrders ?? 0, icon: ClipboardList, tone: 'peach', note: 'All time' },
    { label: 'Total customers', value: stats.totalCustomers ?? 0, icon: UsersRound, tone: 'blue', note: 'Registered accounts' },
    { label: 'Total revenue', value: formatPrice(stats.totalRevenue), icon: Wallet, tone: 'gold', note: 'Recognized sales' },
    { label: 'Pending orders', value: stats.pendingOrders ?? 0, icon: Activity, tone: 'lavender', note: 'Awaiting next step' },
    { label: 'Delivered orders', value: stats.deliveredOrders ?? 0, icon: PackageCheck, tone: 'green', note: 'Completed deliveries' },
    { label: 'Low stock products', value: stats.lowStockProducts ?? 0, icon: Boxes, tone: 'peach', note: `At or below ${stats.lowStockThreshold ?? 5} units` },
  ]
  return <>
    <PageHeading eyebrow="Store overview" title="Dashboard" detail="A considered view of what needs attention today." action={<button className="button button-quiet" onClick={() => onNavigate('analytics')}><Activity size={16} /> View analytics</button>} />
    <div className="stats-grid">{cards.map((card) => <StatCard key={card.label} {...card} />)}</div>
    <div className="dashboard-grid">
      <section className="panel sales-panel"><div className="panel-heading"><div><span className="eyebrow">Last 14 days</span><h2>Revenue movement</h2></div><span className="panel-unit">INR</span></div><SalesChart daily={data.analytics?.daily} /></section>
      <section className="panel attention-panel"><div className="panel-heading"><div><span className="eyebrow">Stock watch</span><h2>Needs a restock</h2></div><button className="text-button" onClick={() => onNavigate('inventory')}>Inventory <ArrowRight size={14} /></button></div>
        {lowStock.length ? lowStock.map((product) => <div className="attention-row" key={product.productId}><div className="product-mini-image">{product.images?.[0] ? <img src={product.images[0]} alt="" /> : <Package size={16} />}</div><div><strong>{product.name}</strong><small>{product.category}</small></div><span className={`stock-chip${product.stock === 0 ? ' empty' : ''}`}>{product.stock} left</span></div>) : <p className="empty-inline">Stock levels look healthy.</p>}
      </section>
      <section className="panel recent-orders"><div className="panel-heading"><div><span className="eyebrow">Latest activity</span><h2>Recent orders</h2></div><button className="text-button" onClick={() => onNavigate('orders')}>All orders <ArrowRight size={14} /></button></div><OrdersTable orders={data.orders.slice(0, 5)} compact /></section>
      <section className="panel top-products"><div className="panel-heading"><div><span className="eyebrow">By units sold</span><h2>Top products</h2></div><button className="text-button" onClick={() => onNavigate('analytics')}>Full report <ArrowRight size={14} /></button></div>
        {(data.analytics?.topProducts || []).slice(0, 5).map((product, index) => <div className="rank-row" key={product._id}><span className="rank-number">{String(index + 1).padStart(2, '0')}</span><strong>{product.name}</strong><span>{product.quantity} sold</span></div>)}
        {!data.analytics?.topProducts?.length && <p className="empty-inline">Sales will appear once orders are placed.</p>}
      </section>
    </div>
  </>
}

function ProductEditor({ product, categories, brands, onCancel, onSave, busy }) {
  const toForm = (item) => ({
    name: item?.name || '', brand: item?.brand || '', category: item?.category || '', subcategory: item?.subcategory || '', material: item?.fabric || item?.material || '', fit: item?.fit || 'Regular Fit',
    occasion: item?.occasion?.join(', ') || '', season: item?.season?.join(', ') || '',
    description: item?.description || '', price: item?.price ?? '', discountPrice: item?.discountPrice ?? '', stock: item?.stock ?? 0,
    gender: item?.gender || 'Men', sku: item?.sku || '', barcode: item?.barcode || '', tags: item?.tags?.join(', ') || '',
    images: item?.images?.join('\n') || '', sizes: item?.sizes?.join(', ') || '', colors: item?.colors?.join(', ') || '',
    isFeatured: item?.isFeatured || false, isBestSeller: item?.isBestSeller || false, isNewArrival: item?.isNewArrival || false,
    isTrending: item?.isTrending || false, isOnSale: item?.isOnSale || false,
  })
  const [form, setForm] = useState(() => toForm(product))
  const [uploading, setUploading] = useState(false)
  const [validationError, setValidationError] = useState('')
  const update = (event) => {
    const { name, value, checked, type } = event.target
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
    setValidationError('')
  }
  const imageList = form.images.split(/[\n,]+/).map((value) => value.trim()).filter(Boolean)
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
    const stock = Number(form.stock)
    const sizes = form.sizes.split(',').map((value) => value.trim()).filter(Boolean)
    const colors = form.colors.split(',').map((value) => value.trim()).filter(Boolean)
    const occasions = form.occasion.split(',').map((value) => value.trim()).filter(Boolean)
    const seasons = form.season.split(',').map((value) => value.trim()).filter(Boolean)
    const validImageUrl = (value) => {
      try {
        const url = new URL(value)
        return ['http:', 'https:'].includes(url.protocol)
      } catch {
        return value.startsWith('/uploads/products/')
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
    setValidationError('')
    onSave({
      name: form.name.trim(), brand: form.brand.trim(), category: form.category.trim(), subcategory: form.subcategory.trim(),
      description: form.description.trim(), price, discountPrice,
      stock, images: imageList, sizes, colors, material: form.material.trim(), fabric: form.material.trim(), fit: form.fit, occasion: occasions, season: seasons,
      gender: form.gender, sku: form.sku.trim() || undefined, barcode: form.barcode.trim() || undefined,
      tags: form.tags.split(',').map((value) => value.trim()).filter(Boolean),
      isFeatured: form.isFeatured, isBestSeller: form.isBestSeller, isNewArrival: form.isNewArrival,
      isTrending: form.isTrending, isOnSale: form.isOnSale || discountPrice !== null,
    })
  }
  return <section className="panel editor-panel"><div className="panel-heading"><div><span className="eyebrow">Catalogue / {product ? 'Edit' : 'New'}</span><h2>{product ? 'Edit product' : 'Add product'}</h2></div><button className="icon-button" title="Close editor" onClick={onCancel}><X size={18} /></button></div>
    <form className="product-form" onSubmit={submit}>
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
      <label className="field">Price (INR)<input name="price" type="number" min="0" step="1" value={form.price} onChange={update} required /></label>
      <label className="field">Sale price (INR)<input name="discountPrice" type="number" min="0" step="1" max={form.price === '' ? undefined : Math.max(0, Number(form.price) - 1)} value={form.discountPrice} onChange={update} aria-describedby="discount-help" /><small id="discount-help">Leave blank for no discount; sale price must be below regular price.</small></label>
      <label className="field">Stock on hand<input name="stock" type="number" min="0" step="1" value={form.stock} onChange={update} required /></label>
      <label className="field field-wide">Description<textarea name="description" value={form.description} onChange={update} required rows="4" maxLength="10000" /></label>
      <label className="field field-wide">Upload product images<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={uploadImages} disabled={uploading || busy} /><small>JPEG, PNG, WebP, or GIF. Up to 8 images, 5 MB each.{uploading ? ' Uploading...' : ''}</small></label>
      <label className="field field-wide">Image URLs<textarea name="images" value={form.images} onChange={update} rows="3" placeholder="Uploaded image URLs appear here; remote HTTP(S) URLs are also accepted" /></label>
      {imageList.length > 0 && <div className="product-image-previews field-wide" aria-label="Product image previews">{imageList.map((image) => <div className="product-image-preview" key={image}><img src={image} alt="Product preview" /><button type="button" className="icon-button danger-icon" title="Remove image" aria-label="Remove image" onClick={() => removeImage(image)}><X size={14} /></button></div>)}</div>}
      <label className="field">Sizes<input name="sizes" value={form.sizes} onChange={update} maxLength="1000" placeholder="S, M, L" /><small>Up to 20 comma-separated sizes.</small></label>
      <label className="field">Colors<input name="colors" value={form.colors} onChange={update} maxLength="1000" placeholder="Olive, Navy" /><small>Up to 20 comma-separated colors.</small></label>
      <div className="form-checks"><label><input type="checkbox" name="isFeatured" checked={form.isFeatured} onChange={update} /> Featured</label><label><input type="checkbox" name="isBestSeller" checked={form.isBestSeller} onChange={update} /> Best seller</label><label><input type="checkbox" name="isNewArrival" checked={form.isNewArrival} onChange={update} /> New arrival</label><label><input type="checkbox" name="isTrending" checked={form.isTrending} onChange={update} /> Trending</label><label><input type="checkbox" name="isOnSale" checked={form.isOnSale || form.discountPrice !== ''} onChange={update} /> On sale</label></div>
      {validationError && <p className="form-validation-error" role="alert">{validationError}</p>}
      <div className="form-actions"><button type="button" className="button button-quiet" onClick={onCancel}>Discard</button><button className="button button-primary" disabled={busy || uploading}>{busy ? 'Saving...' : product ? 'Save changes' : 'Create product'} <Check size={15} /></button></div>
    </form>
  </section>
}

function ProductsView({ products, categories, search, onEdit, onDelete, onAdd, working }) {
  const filtered = products.filter((product) => `${product.name} ${product.brand} ${product.category} ${product.productId}`.toLowerCase().includes(search.toLowerCase()))
  return <>
    <PageHeading eyebrow="Catalogue" title="Products" detail={`${products.length} items in the store catalogue.`} action={<button className="button button-primary" onClick={onAdd}><CirclePlus size={16} /> Add product</button>} />
    <section className="panel table-panel"><div className="table-heading"><div><span className="eyebrow">All products</span><h2>Product catalogue</h2></div><span className="table-count">{filtered.length} results</span></div>
      <div className="table-scroll"><table><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Visibility</th><th aria-label="Actions" /></tr></thead><tbody>
        {filtered.map((product) => <tr key={product.productId}><td><div className="product-cell"><div className="product-mini-image">{product.images?.[0] ? <img src={product.images[0]} alt="" /> : <Package size={15} />}</div><div><strong>{product.name}</strong><small>{product.brand} · {product.productId}</small></div></div></td><td>{product.category}</td><td>{formatPrice(product.discountPrice ?? product.price)}{product.discountPrice && <small className="was-price">{formatPrice(product.price)}</small>}</td><td><span className={`stock-chip${product.stock <= 5 ? ' empty' : ''}`}>{product.stock} units</span></td><td><div className="product-flags">{product.isFeatured && <span className="status-badge status-confirmed">Featured</span>}{product.isBestSeller && <span className="status-badge status-confirmed">Best seller</span>}{product.isNewArrival && <span className="status-badge status-processing">New arrival</span>}{product.isTrending && <span className="status-badge status-processing">Trending</span>}{product.isOnSale && <span className="status-badge status-pending_payment">On sale</span>}{!product.isFeatured && !product.isBestSeller && !product.isNewArrival && !product.isTrending && !product.isOnSale && <span className="status-badge">Standard</span>}</div></td><td><div className="row-actions"><button className="icon-button" title="Edit product" onClick={() => onEdit(product)}><Pencil size={15} /></button><button className="icon-button danger-icon" title="Delete product" disabled={working} onClick={() => onDelete(product)}><Trash2 size={15} /></button></div></td></tr>)}
        {!filtered.length && <tr><td colSpan="6"><p className="empty-inline">No products match this search.</p></td></tr>}
      </tbody></table></div><div className="category-hint"><Tags size={14} /> Categories are derived from product records. Add one by assigning it to a product.</div>
    </section>
    {categories.length > 0 && <div className="category-strip">{categories.slice(0, 4).map((category) => <span key={category.name}>{category.name}<small>{category.products} products</small></span>)}</div>}
  </>
}

function InventoryView({ products, threshold, onSave, working }) {
  const [drafts, setDrafts] = useState({})
  const lowStock = products.filter((product) => product.stock <= threshold).length
  const stockValue = products.reduce((total, product) => total + product.stock * (product.discountPrice ?? product.price), 0)
  return <>
    <PageHeading eyebrow="Stock control" title="Inventory" detail="Update on-hand quantities and catch low stock before it runs out." />
    <div className="inventory-summary"><article><span>Tracked units</span><strong>{products.reduce((total, product) => total + product.stock, 0).toLocaleString()}</strong></article><article><span>At or below threshold</span><strong className={lowStock ? 'text-alert' : ''}>{lowStock}</strong></article><article><span>Retail value on hand</span><strong>{formatPrice(stockValue)}</strong></article></div>
    <section className="panel table-panel"><div className="table-heading"><div><span className="eyebrow">Stock ledger</span><h2>Current inventory</h2></div><span className="table-count">Alert at {threshold} units</span></div>
      <div className="table-scroll"><table><thead><tr><th>Product</th><th>SKU</th><th>Stock status</th><th>Quantity</th><th /></tr></thead><tbody>
        {products.slice().sort((a, b) => a.stock - b.stock).map((product) => {
          const quantity = drafts[product.productId] ?? product.stock
          return <tr key={product.productId}><td><div className="product-cell"><div className="product-mini-image">{product.images?.[0] ? <img src={product.images[0]} alt="" /> : <Package size={15} />}</div><div><strong>{product.name}</strong><small>{product.category}</small></div></div></td><td className="mono-cell">{product.productId}</td><td><span className={`stock-chip${product.stock <= threshold ? ' empty' : ''}`}>{product.stock <= threshold ? 'Restock' : 'Healthy'}</span></td><td><input className="stock-input" type="number" min="0" step="1" aria-label={`Stock for ${product.name}`} value={quantity} onChange={(event) => setDrafts((current) => ({ ...current, [product.productId]: Number(event.target.value) }))} /></td><td><button className="button button-small button-quiet" disabled={working || quantity === product.stock} onClick={() => onSave(product, quantity)}>Update <Check size={13} /></button></td></tr>
        })}
      </tbody></table></div>
    </section>
  </>
}

function OrdersTable({ orders, compact = false, onUpdate, onCancel, drafts = {}, setDrafts = () => {}, working }) {
  const [expanded, setExpanded] = useState({})
  return <div className="table-scroll"><table><thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th><th>Payment</th>{!compact && <th>Manage</th>}</tr></thead><tbody>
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
        <tr><td><strong className="mono-cell">{order.orderNumber}</strong><small className="cell-subtitle">{formatDate(order.createdAt)} · {order.items?.length || 0} items</small>{!compact && <button className="text-button order-detail-toggle" aria-expanded={Boolean(expanded[order.orderNumber])} onClick={() => setExpanded((current) => ({ ...current, [order.orderNumber]: !current[order.orderNumber] }))}>{expanded[order.orderNumber] ? 'Hide details' : 'View details'} <ChevronDown size={13} /></button>}</td><td><strong>{order.customer?.name || order.shippingAddress?.fullName || 'Customer'}</strong><small className="cell-subtitle">{order.customer?.email || order.shippingAddress?.phone || 'No contact details'}</small><small className="cell-subtitle">{order.customer?.phone || ''}</small></td><td>{formatPrice(order.total)}</td><td><span className={`status-badge status-${order.status.replaceAll('_', '-')}`}>{humanize(order.status)}</span></td><td><span className={`status-badge ${order.paymentStatus === 'paid' ? 'status-confirmed' : order.paymentStatus === 'failed' || order.paymentStatus === 'refunded' ? 'status-cancelled' : 'status-processing'}`}>{humanize(order.paymentStatus)}</span><small className="cell-subtitle">{humanize(order.paymentMethod)}</small></td>{!compact && <td className="order-edit-cell">
          <label className="order-control-label">Order status<select value={draft.orderStatus} disabled={working} onChange={(event) => setDraft('orderStatus', event.target.value)}>{statusChoices.map((status) => <option key={status} value={status}>{humanize(status)}</option>)}</select></label>
          <label className="order-control-label">Payment status<select value={draft.paymentStatus} disabled={working} onChange={(event) => setDraft('paymentStatus', event.target.value)}>{paymentChoices.map((status) => <option key={status} value={status}>{humanize(status)}</option>)}</select></label>
          {order.paymentStatus === 'paid' && ['cancelled', 'returned'].includes(order.status) && <small className="payment-refund-note">Complete the provider refund before recording it here.</small>}
          <div className="order-action-row"><button className="button button-small button-quiet" disabled={working} onClick={() => onUpdate(order, draft)}><Check size={13} /> Save</button>{canCancel && <button className="text-button danger-text" disabled={working} onClick={() => onCancel(order)}><X size={14} /> Cancel</button>}</div>
          <details className="tracking-edit"><summary>Shipment details <ChevronDown size={13} /></summary><label>Carrier<input value={draft.carrier} maxLength="80" onChange={(event) => setDraft('carrier', event.target.value)} /></label><label>Tracking number<input value={draft.trackingNumber} maxLength="100" onChange={(event) => setDraft('trackingNumber', event.target.value)} /></label><label>HTTPS tracking URL<input type="url" value={draft.trackingUrl} maxLength="2048" onChange={(event) => setDraft('trackingUrl', event.target.value)} /></label></details>
        </td>}</tr>
        {!compact && expanded[order.orderNumber] && <tr className="order-detail-row"><td colSpan="6"><div className="order-detail-grid"><section><span className="eyebrow">Items</span>{order.items?.map((item, index) => <div className="order-detail-item" key={`${item.productId}-${index}`}><div><strong>{item.name}</strong><small>{item.productId} · {item.color || 'No color'} · Size {item.size} · Qty {item.quantity}</small></div><strong>{formatPrice(item.unitPrice * item.quantity)}</strong></div>)}<div className="order-total-lines"><span>Subtotal {formatPrice(order.subtotal)}</span><span>Discount -{formatPrice(order.discount)}</span><span>Shipping {formatPrice(order.shipping)}</span><strong>Total {formatPrice(order.total)}</strong></div></section><section><span className="eyebrow">Customer and delivery</span><strong>{order.shippingAddress?.fullName}</strong><p>{order.customer?.email || 'No email on account'} · {order.shippingAddress?.phone}</p><p>{order.shippingAddress?.houseBuilding}, {order.shippingAddress?.street}</p><p>{order.shippingAddress?.city}, {order.shippingAddress?.state} {order.shippingAddress?.pincode}</p><p>{order.shippingAddress?.country}</p><span className="eyebrow order-detail-subhead">Payment and tracking</span><p>{humanize(order.paymentMethod)} · {humanize(order.paymentStatus)}</p>{order.paymentId && <p>Payment reference: {order.paymentId}</p>}<p>Carrier: {order.carrier || 'Not set'} · Tracking: {order.trackingNumber || 'Not set'}</p>{order.trackingUrl && <a href={order.trackingUrl} target="_blank" rel="noreferrer">Open tracking link</a>}</section></div></td></tr>}
      </Fragment>
    })}
    {!orders.length && <tr><td colSpan={compact ? 5 : 6}><p className="empty-inline">No orders match these filters.</p></td></tr>}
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
  const filtered = customers.filter((customer) => `${customer.name} ${customer.email} ${customer.phone}`.toLowerCase().includes(search.toLowerCase()))
  return <><PageHeading eyebrow="Customer book" title="Customers" detail="Verified accounts registered with the store." /><section className="panel table-panel"><div className="table-heading"><div><span className="eyebrow">Customer records</span><h2>All customers</h2></div><span className="table-count">{filtered.length} customers</span></div><div className="table-scroll"><table><thead><tr><th>Customer</th><th>Email</th><th>Phone</th><th>Joined</th><th>Verification</th></tr></thead><tbody>{filtered.map((customer) => <tr key={customer.id}><td><div className="customer-cell"><span className="user-avatar">{customer.name?.slice(0, 1).toUpperCase()}</span><strong>{customer.name}</strong></div></td><td>{customer.email || '-'}</td><td>{customer.phone || '-'}</td><td>{formatDate(customer.createdAt)}</td><td><span className={`status-badge ${customer.emailVerified && customer.phoneVerified ? 'status-confirmed' : 'status-pending_payment'}`}>{customer.emailVerified && customer.phoneVerified ? 'Verified' : 'Incomplete'}</span></td></tr>)}{!filtered.length && <tr><td colSpan="5"><p className="empty-inline">No customers match this search.</p></td></tr>}</tbody></table></div></section></>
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
    let active = true
    restoreAdminSession().then((admin) => {
      if (!active) return
      setUser(admin)
      if (!admin) setLoadingData(false)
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
    try { setLoadingData(true); setUser(await loginAdmin(credentials)) } catch (loginFailure) { setLoadingData(false); setLoginError(loginFailure.message) } finally { setLoginBusy(false) }
  }
  const handleLogout = async () => { await logoutAdmin(); setUser(null); setData(null); setLoadingData(false); setSection('dashboard') }
  const saveProduct = async (payload) => {
    const editing = productDraft && productDraft !== null
    const ok = await runMutation(() => apiRequest(editing ? `/products/${encodeURIComponent(productDraft.productId)}` : '/products', { method: editing ? 'PATCH' : 'POST', body: payload }), editing ? 'Product updated.' : 'Product created.')
    if (ok) setProductDraft(undefined)
  }
  const deleteProduct = async (product) => {
    if (!window.confirm(`Delete ${product.name}? This cannot be undone.`)) return
    await runMutation(() => apiRequest(`/products/${encodeURIComponent(product.productId)}`, { method: 'DELETE' }), 'Product deleted.')
  }
  const saveStock = (product, stock) => runMutation(() => apiRequest(`/products/${encodeURIComponent(product.productId)}`, { method: 'PATCH', body: { stock } }), `Inventory updated for ${product.name}.`)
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
    if (section === 'products') return productDraft !== undefined ? <ProductEditor key={productDraft?.productId ?? 'new-product'} product={productDraft} categories={data.categories} brands={data.brands} onCancel={() => setProductDraft(undefined)} onSave={saveProduct} busy={working} /> : <ProductsView products={data.products} categories={data.categories} search={search} onAdd={() => setProductDraft(null)} onEdit={setProductDraft} onDelete={deleteProduct} working={working} />
    if (section === 'inventory') return <InventoryView products={data.products} threshold={threshold} onSave={saveStock} working={working} />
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
      <header className="admin-topbar"><div className="topbar-breadcrumb"><span>Common Form</span><ArrowRight size={13} /><strong>{activePage?.label || 'Products'}</strong></div><div className="topbar-tools"><label className="workspace-search"><Search size={16} /><input aria-label="Search current section" placeholder={`Search ${activePage?.label?.toLowerCase() || 'products'}...`} value={search} onChange={(event) => setSearch(event.target.value)} /></label><span className="topbar-date">{todayLabel}</span><button className="icon-button" title="Refresh dashboard data" disabled={loadingData} onClick={() => loadAdminData().then(setData).catch((loadError) => setError(loadError.message))}><RefreshCw size={16} /></button></div></header>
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
