import { useEffect, useState } from 'react'
import { ArrowRight, Check, CreditCard, Heart, KeyRound, LogOut, MapPin, Package, Plus, Trash2, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ProductCard } from '../components/ProductCard.jsx'
import { mapRecommendationProducts } from '../components/recommendationProducts.js'
import { useStore } from '../context/StoreContext.jsx'
import { apiRequest } from '../lib/authApi.js'
import { formatPrice } from '../data/products.js'

const dashboardTabs = [
  { id: 'overview', label: 'Overview', icon: CreditCard },
  { id: 'profile', label: 'Profile', icon: UserRound },
  { id: 'addresses', label: 'Addresses', icon: MapPin },
  { id: 'wishlist', label: 'Wishlist', icon: Heart },
  { id: 'orders', label: 'Orders', icon: Package },
  { id: 'security', label: 'Security', icon: KeyRound },
]

export function ProfilePage() {
  const { customer, setCustomer, logout, authLoading } = useStore()
  const [dashboard, setDashboard] = useState(null)
  const [activeTab, setActiveTab] = useState('overview')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const customerId = customer?.id

  useEffect(() => {
    if (!customerId) return undefined
    let active = true
    apiRequest('/users/me/dashboard').then((result) => {
      if (!active) return
      const wishlist = mapRecommendationProducts(result.wishlist)
      setDashboard({ ...result, wishlist })
      setCustomer(result.user)
    }).catch((requestError) => {
      if (active) setError(requestError.message)
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [customerId, setCustomer])

  if (authLoading) return <section className="empty-state page-shell"><span className="eyebrow">Your account</span><h1>One moment.</h1><p>Checking your account details.</p></section>
  if (!customer) return <section className="empty-state page-shell"><UserRound size={30} strokeWidth={1.2} /><span className="eyebrow">Your account</span><h1>Make yourself at home.</h1><p>Sign in to find your details and order history.</p><Link className="button button-dark" to="/login">Sign in <ArrowRight size={17} /></Link><Link className="text-link register-link" to="/register">Create an account</Link></section>

  const addresses = dashboard?.user.addresses ?? []
  const orders = dashboard?.orders ?? []

  return <section className="page-shell dashboard-page">
    <header className="dashboard-heading"><div><span className="eyebrow">Your corner of the store</span><h1>Good to see you, {customer.name}.</h1><p>Manage your details, addresses, and orders.</p></div><button type="button" className="text-link signout-button" onClick={() => void logout()}><LogOut size={15} /> Sign out</button></header>
    <div className="dashboard-layout">
      <nav className="dashboard-nav" aria-label="Account sections" role="tablist">{dashboardTabs.map(({ id, label, icon: Icon }) => <button key={id} type="button" className={`dashboard-tab${activeTab === id ? ' active' : ''}`} role="tab" aria-selected={activeTab === id} onClick={() => setActiveTab(id)}><Icon size={16} /><span>{label}</span>{id === 'orders' && orders.length > 0 && <small>{orders.length}</small>}</button>)}</nav>
      <div className="dashboard-content">
        {error && <p className="dashboard-error" role="alert">{error}</p>}
        {loading ? <div className="dashboard-loading"><span className="eyebrow">Your account</span><p>Loading your details…</p></div> : <>
          {activeTab === 'overview' && <OverviewPanel customer={customer} addresses={addresses} orders={orders} wishlist={dashboard?.wishlist ?? []} onSelectTab={setActiveTab} />}
          {activeTab === 'profile' && <ProfilePanel customer={customer} onSaved={(user) => { setCustomer(user); setDashboard((current) => ({ ...current, user })) }} />}
          {activeTab === 'addresses' && <AddressesPanel addresses={addresses} onChange={(nextAddresses) => setDashboard((current) => ({ ...current, user: { ...current.user, addresses: nextAddresses } }))} />}
          {activeTab === 'wishlist' && <WishlistPanel products={dashboard?.wishlist ?? []} />}
          {activeTab === 'orders' && <OrdersPanel orders={orders} />}
          {activeTab === 'security' && <SecurityPanel onPasswordChanged={() => { void logout() }} />}
        </>}
      </div>
    </div>
  </section>
}

function OverviewPanel({ customer, addresses, orders, wishlist, onSelectTab }) {
  const latestOrder = orders[0]
  return <div className="dashboard-panel">
    <div className="dashboard-panel-heading"><div><span className="eyebrow">At a glance</span><h2>Your dashboard.</h2></div></div>
    <div className="dashboard-stats"><button type="button" onClick={() => onSelectTab('orders')}><span className="eyebrow">Orders</span><strong>{orders.length}</strong><small>View your history <ArrowRight size={13} /></small></button><button type="button" onClick={() => onSelectTab('wishlist')}><span className="eyebrow">Saved pieces</span><strong>{wishlist.length}</strong><small>Open your wishlist <ArrowRight size={13} /></small></button><button type="button" onClick={() => onSelectTab('addresses')}><span className="eyebrow">Addresses</span><strong>{addresses.length}</strong><small>Manage delivery details <ArrowRight size={13} /></small></button></div>
    <div className="dashboard-overview-grid">
      <section className="dashboard-info-block"><div className="dashboard-block-heading"><div><span className="eyebrow">Your details</span><h3>{customer.name}</h3></div><button type="button" className="text-link" onClick={() => onSelectTab('profile')}>Edit <ArrowRight size={14} /></button></div><p>{customer.email}</p><p>{customer.phone}</p></section>
      <section className="dashboard-info-block"><div className="dashboard-block-heading"><div><span className="eyebrow">Latest order</span><h3>{latestOrder?.orderNumber ?? 'No orders yet'}</h3></div>{latestOrder && <Link className="text-link" to={`/account/orders/${encodeURIComponent(latestOrder.orderNumber)}`}>Track <ArrowRight size={14} /></Link>}</div><p>{latestOrder ? `${formatPrice(latestOrder.total)} · ${humanizeStatus(latestOrder.status)}` : 'Your first good thing is out there.'}</p></section>
    </div>
  </div>
}

function ProfilePanel({ customer, onSaved }) {
  const [values, setValues] = useState({ name: customer.name ?? '', profileImage: customer.profileImage ?? '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await apiRequest('/users/me', { method: 'PATCH', body: values })
      onSaved(result.user)
      setMessage('Your profile has been updated.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }
  return <div className="dashboard-panel"><div className="dashboard-panel-heading"><div><span className="eyebrow">Personal details</span><h2>Edit your profile.</h2></div></div><form className="dashboard-form" onSubmit={submit}><label className="field">Full name<input value={values.name} onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))} autoComplete="name" minLength="2" required /></label><label className="field">Email address<input value={customer.email ?? ''} readOnly disabled /></label><label className="field">Phone number<input value={customer.phone ?? ''} readOnly disabled /></label><label className="field field-wide">Profile image URL<input type="url" value={values.profileImage} onChange={(event) => setValues((current) => ({ ...current, profileImage: event.target.value }))} placeholder="https://…" /></label>{error && <p className="form-error" role="alert">{error}</p>}{message && <p className="auth-message" role="status">{message}</p>}<button className="button button-dark" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'} <Check size={16} /></button></form></div>
}

const emptyAddress = { label: '', fullName: '', phone: '', houseBuilding: '', street: '', city: '', state: '', pincode: '', country: '', isDefault: false }
const addressFields = [
  ['fullName', 'Full name', 'name'], ['phone', 'Phone', 'tel'], ['houseBuilding', 'House / Building', 'address-line1'],
  ['street', 'Street', 'address-line2'], ['city', 'City', 'address-level2'], ['state', 'State', 'address-level1'],
  ['pincode', 'Pincode', 'postal-code'], ['country', 'Country', 'country-name'],
]

function AddressesPanel({ addresses, onChange }) {
  const [editing, setEditing] = useState(null)
  const [values, setValues] = useState(emptyAddress)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const beginAdd = () => { setEditing('new'); setValues({ ...emptyAddress }); setError(''); setMessage('') }
  const beginEdit = (address) => { setEditing(address._id); setValues({ ...emptyAddress, ...address }); setError(''); setMessage('') }

  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const isNew = editing === 'new'
      const result = await apiRequest(isNew ? '/users/me/addresses' : `/users/me/addresses/${editing}`, { method: isNew ? 'POST' : 'PATCH', body: values })
      const next = isNew ? [...addresses, result.data] : addresses.map((address) => address._id === editing ? result.data : address)
      onChange(next.map((address) => result.data.isDefault ? { ...address, isDefault: address._id === result.data._id } : address))
      setEditing(null)
      setMessage(isNew ? 'Address saved.' : 'Address updated.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const setDefault = async (address) => {
    try {
      await apiRequest(`/users/me/addresses/${address._id}/default`, { method: 'PATCH' })
      onChange(addresses.map((item) => ({ ...item, isDefault: item._id === address._id })))
    } catch (requestError) { setError(requestError.message) }
  }

  const remove = async (address) => {
    try {
      await apiRequest(`/users/me/addresses/${address._id}`, { method: 'DELETE' })
      const remaining = addresses.filter((item) => item._id !== address._id)
      if (address.isDefault && remaining.length) remaining[0].isDefault = true
      onChange(remaining)
    } catch (requestError) { setError(requestError.message) }
  }

  return <div className="dashboard-panel"><div className="dashboard-panel-heading"><div><span className="eyebrow">Delivery details</span><h2>Saved addresses.</h2></div><button type="button" className="button button-outline address-add-button" onClick={beginAdd}><Plus size={15} /> Add address</button></div>{error && <p className="form-error" role="alert">{error}</p>}{message && <p className="auth-message" role="status">{message}</p>}
    {editing && <form className="dashboard-form address-form" onSubmit={submit}><label className="field">Address label<input value={values.label} onChange={(event) => setValues((current) => ({ ...current, label: event.target.value }))} placeholder="Home, Work…" /></label>{addressFields.map(([field, label, autocomplete]) => <label className="field" key={field}>{label}<input value={values[field]} onChange={(event) => setValues((current) => ({ ...current, [field]: event.target.value }))} autoComplete={autocomplete} required /></label>)}<label className="default-address-check"><input type="checkbox" checked={values.isDefault} onChange={(event) => setValues((current) => ({ ...current, isDefault: event.target.checked }))} /> Set as default address</label><div className="address-form-actions"><button className="button button-dark" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save address'}</button><button className="text-link" type="button" onClick={() => setEditing(null)}>Cancel</button></div></form>}
    {addresses.length ? <div className="address-grid">{addresses.map((address) => <article className="address-card" key={address._id}><div className="address-card-heading"><div><span className="eyebrow">{address.label || 'Saved address'}</span>{address.isDefault && <span className="default-address-tag">Default</span>}</div><div className="address-card-actions"><button type="button" aria-label="Edit address" onClick={() => beginEdit(address)}>Edit</button><button type="button" aria-label="Delete address" onClick={() => void remove(address)}><Trash2 size={14} /></button></div></div><strong>{address.fullName}</strong><p>{address.phone}</p><p>{address.houseBuilding}, {address.street}</p><p>{address.city}, {address.state} {address.pincode}</p><p>{address.country}</p>{!address.isDefault && <button type="button" className="text-link set-default-button" onClick={() => void setDefault(address)}>Make default</button>}</article>)}</div> : !editing && <EmptyPanel title="No saved addresses yet." text="Add a delivery address to make your next order easier." action={beginAdd} actionLabel="Add your first address" />}
  </div>
}

function WishlistPanel({ products }) {
  return <div className="dashboard-panel"><div className="dashboard-panel-heading"><div><span className="eyebrow">The pieces you picked out</span><h2>Your wishlist.</h2></div><Link to="/wishlist" className="text-link">Open wishlist page <ArrowRight size={14} /></Link></div>{products.length ? <div className="product-grid catalog-grid">{products.map((product) => <ProductCard key={product.productId ?? product.id} product={product} />)}</div> : <EmptyPanel title="Nothing saved just yet." text="Tap the heart on a piece to keep it close." actionHref="/shop" actionLabel="Browse the collection" />}</div>
}

function OrdersPanel({ orders }) {
  return <div className="dashboard-panel"><div className="dashboard-panel-heading"><div><span className="eyebrow">Every good thing, in one place</span><h2>Order history.</h2></div></div>{orders.length ? <div className="order-history-list">{orders.map((order) => <article className="order-history-row" key={order.orderNumber}><div className="order-history-icon"><Package size={18} /></div><div className="order-history-info"><strong>{order.orderNumber}</strong><span>{new Date(order.createdAt).toLocaleDateString()} · {order.items.length} {order.items.length === 1 ? 'item' : 'items'}</span></div><span className={`order-status status-${order.status}`}>{humanizeStatus(order.status)}</span><strong className="order-history-total">{formatPrice(order.total)}</strong><Link className="text-link" to={`/account/orders/${encodeURIComponent(order.orderNumber)}`}>Track <ArrowRight size={14} /></Link></article>)}</div> : <EmptyPanel title="No orders to show." text="When you place an order, it will appear here." actionHref="/shop" actionLabel="Find something good" />}</div>
}

function SecurityPanel({ onPasswordChanged }) {
  const [values, setValues] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const submit = async (event) => {
    event.preventDefault()
    if (values.newPassword !== values.confirmPassword) { setError('New passwords do not match.'); return }
    setBusy(true)
    setError('')
    try {
      await apiRequest('/users/me/password', { method: 'PATCH', body: { currentPassword: values.currentPassword, newPassword: values.newPassword } })
      setMessage('Password changed. Sign in again with your new password.')
      setValues({ currentPassword: '', newPassword: '', confirmPassword: '' })
      onPasswordChanged()
    } catch (requestError) { setError(requestError.message) }
    finally { setBusy(false) }
  }
  return <div className="dashboard-panel"><div className="dashboard-panel-heading"><div><span className="eyebrow">Keep your account yours</span><h2>Change password.</h2></div></div><form className="dashboard-form security-form" onSubmit={submit}><label className="field field-wide">Current password<input type="password" value={values.currentPassword} onChange={(event) => setValues((current) => ({ ...current, currentPassword: event.target.value }))} autoComplete="current-password" required /></label><label className="field">New password<span className="field-hint">12 characters minimum</span><input type="password" value={values.newPassword} onChange={(event) => setValues((current) => ({ ...current, newPassword: event.target.value }))} autoComplete="new-password" minLength="12" maxLength="128" required /></label><label className="field">Confirm new password<input type="password" value={values.confirmPassword} onChange={(event) => setValues((current) => ({ ...current, confirmPassword: event.target.value }))} autoComplete="new-password" minLength="12" maxLength="128" required /></label>{error && <p className="form-error" role="alert">{error}</p>}{message && <p className="auth-message" role="status">{message}</p>}<button className="button button-dark" type="submit" disabled={busy}>{busy ? 'Updating…' : 'Change password'} <ArrowRight size={16} /></button></form></div>
}

function EmptyPanel({ title, text, action, actionHref, actionLabel }) {
  return <div className="dashboard-empty"><h3>{title}</h3><p>{text}</p>{action ? <button className="button button-outline" type="button" onClick={action}>{actionLabel}</button> : <Link className="button button-outline" to={actionHref}>{actionLabel} <ArrowRight size={15} /></Link>}</div>
}

function humanizeStatus(status = '') {
  return status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}