import { useEffect, useState } from 'react'
import { ArrowLeft, Check, PackageCheck } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useStore } from '../context/useStore.js'
import { apiAssetUrl, apiRequest } from '../lib/authApi.js'
import { formatPrice } from '../data/products.js'

const orderProgress = [
  { status: 'placed', label: 'Order placed', detail: 'We have received your order.' },
  { status: 'confirmed', label: 'Confirmed', detail: 'Your order is confirmed.' },
  { status: 'processing', label: 'Processing', detail: 'We are preparing your pieces.' },
  { status: 'packed', label: 'Packed', detail: 'Your order is packed and ready to go.' },
  { status: 'shipped', label: 'Shipped', detail: 'Your order has left us.' },
  { status: 'out_for_delivery', label: 'Out for delivery', detail: 'Your order is on its final delivery route.' },
  { status: 'delivered', label: 'Delivered', detail: 'We hope you love it.' },
]
const progressIndexByStatus = {
  pending: 0,
  pending_payment: 0,
  confirmed: 1,
  paid: 1,
  processing: 2,
  packed: 3,
  shipped: 4,
  out_for_delivery: 5,
  delivered: 6,
}

function formatDate(value) {
  if (!value) return 'Not available'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Not available'
  return new Intl.DateTimeFormat('en-IN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(date)
}

function getExpectedDelivery(order) {
  return formatDate(order.estimatedDeliveryAt)
}

export function OrderTrackingPage() {
  const { orderNumber } = useParams()
  const { customer, authLoading } = useStore()
  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!customer?.id) return undefined
    let active = true
    apiRequest(`/users/me/orders/${encodeURIComponent(orderNumber)}`).then((result) => {
      if (active) setOrder(result.data)
    }).catch((requestError) => {
      if (active) setError(requestError.message)
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [customer?.id, orderNumber])

  if (authLoading || (customer && loading)) return <section className="empty-state page-shell"><span className="eyebrow">Order tracking</span><h1>One moment.</h1><p>Loading your order.</p></section>
  if (!customer) return <section className="empty-state page-shell"><PackageCheck size={30} strokeWidth={1.2} /><span className="eyebrow">Order tracking</span><h1>Sign in to see your order.</h1><Link className="button button-dark" to="/login">Sign in</Link></section>
  if (error || !order) return <section className="empty-state page-shell"><span className="eyebrow">Order / {orderNumber}</span><h1>We couldn't find that order.</h1><p>{error || 'Check the order number and try again.'}</p><Link className="button button-outline" to="/account">Back to your account</Link></section>

  const completedIndex = progressIndexByStatus[order.status] ?? 0
  const isTerminal = ['cancelled', 'refunded', 'returned'].includes(order.status)
  const orderId = order.orderId ?? order.orderNumber
  return <section className="page-shell tracking-page order-detail-page">
    <Link to="/account" className="back-link"><ArrowLeft size={15} /> Back to your account</Link>
    <span className="eyebrow">Order tracking / {orderId}</span>
    <h1>{isTerminal ? 'Order update.' : 'It’s in good hands.'}</h1>
    <p className="tracking-lead">Placed {formatDate(order.createdAt)}</p>
    <div className="tracking-panel">
      <div className="tracking-status">
        <span className="tracking-check"><Check size={20} /></span>
        <div><span className="eyebrow">Current status</span><h2>{humanizeStatus(order.status)}</h2><p>Payment: {humanizeStatus(order.paymentStatus)}</p></div>
      </div>
      <div className="tracking-meta">
        <div><span>Order ID</span><strong>{orderId}</strong></div>
        <div><span>Order date</span><strong>{formatDate(order.createdAt)}</strong></div>
        <div><span>Estimated delivery</span><strong>{getExpectedDelivery(order)}</strong><small>Estimate only; delivery timing may vary.</small></div>
        <div><span>Quantity</span><strong>{order.items.reduce((total, item) => total + item.quantity, 0)}</strong></div>
        <div><span>Payment method</span><strong>{humanizeStatus(order.paymentMethod)}</strong></div>
      </div>
      {isTerminal
        ? <p className="order-terminal-status">This order is {humanizeStatus(order.status).toLowerCase()}.</p>
        : <div className="tracking-steps" aria-label="Order progress">
          {orderProgress.map((step, index) => {
            const complete = index <= completedIndex
            return <div className={`tracking-step${complete ? ' complete' : ''}`} key={step.status} aria-current={index === completedIndex ? 'step' : undefined}>
              <span>{complete ? <Check size={13} /> : String(index + 1).padStart(2, '0')}</span>
              <div><strong>{step.label}</strong><small>{step.detail}</small></div>
            </div>
          })}
        </div>}
      <div className="tracking-shipment">
        <span className="eyebrow">Tracking information</span>
        {order.trackingNumber
          ? <div className="tracking-shipment-detail"><strong>{order.carrier || 'Carrier'} · {order.trackingNumber}</strong>{order.trackingUrl && <a href={order.trackingUrl} target="_blank" rel="noreferrer">Track package</a>}</div>
          : <p>Carrier and tracking details will appear when your order ships.</p>}
      </div>
      <div className="tracking-total"><span>Order total</span><strong>{formatPrice(order.total)}</strong></div>
    </div>
    <div className="order-detail-grid">
      <section className="dashboard-info-block"><span className="eyebrow">In this order</span>{order.items.map((item, index) => <div className="order-detail-item" key={`${item.productId}-${item.size}-${index}`}><img src={apiAssetUrl(item.image)} alt="" /><div><strong>{item.name}</strong><span>{item.color} · Size {item.size} · Qty {item.quantity}</span></div><b>{formatPrice(item.unitPrice * item.quantity)}</b></div>)}</section>
      <section className="dashboard-info-block order-address-block"><span className="eyebrow">Delivery address</span><strong>{order.shippingAddress.fullName}</strong><p>{order.shippingAddress.phone}</p><p>{order.shippingAddress.houseBuilding}, {order.shippingAddress.street}</p><p>{order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.pincode}</p><p>{order.shippingAddress.country}</p></section>
    </div>
  </section>
}

function humanizeStatus(status = '') {
  return status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}