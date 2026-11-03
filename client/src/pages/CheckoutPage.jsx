import { useEffect, useState } from 'react'
import { ArrowRight, Banknote, Check, CreditCard, Smartphone } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { CatalogStatus } from '../components/CatalogStatus.jsx'
import { useStore } from '../context/useStore.js'
import { apiAssetUrl, apiRequest } from '../lib/authApi.js'
import { formatPrice } from '../data/products.js'
import { indianStates } from '../data/indianStates.js'

const addressFields = [
  ['fullName', 'Full name', 'name'],
  ['phone', 'Phone', 'tel'],
  ['houseBuilding', 'House / Building', 'address-line1'],
  ['street', 'Street', 'address-line2'],
  ['city', 'City', 'address-level2'],
  ['state', 'State', 'address-level1'],
  ['pincode', 'Pincode', 'postal-code'],
  ['country', 'Country', 'country-name'],
]

const paymentOptions = [
  { id: 'razorpay', title: 'Razorpay', detail: 'Cards, net banking, UPI and wallets', icon: CreditCard },
  { id: 'upi', title: 'UPI', detail: 'Pay using your UPI app', icon: Smartphone },
  { id: 'google_pay', title: 'Google Pay', detail: 'Google Pay via Razorpay UPI', icon: Smartphone },
  { id: 'cod', title: 'Cash on delivery', detail: 'Pay when your order arrives', icon: Banknote },
]

function OrderSummary({ summary }) {
  return <div className="order-summary"><div><span>Subtotal</span><strong>{formatPrice(summary.originalSubtotal)}</strong></div><div className="discount-total"><span>Discount</span><strong>{summary.discount ? `−${formatPrice(summary.discount)}` : formatPrice(0)}</strong></div><div><span>Shipping charges</span><strong>{summary.deliveryCharge ? formatPrice(summary.deliveryCharge) : 'Complimentary'}</strong></div><div className="summary-total"><span>Final total</span><strong>{formatPrice(summary.total)}</strong></div></div>
}

let razorpayScriptPromise

function loadRazorpayCheckout() {
  if (window.Razorpay) return Promise.resolve()
  if (razorpayScriptPromise) return razorpayScriptPromise
  razorpayScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.onload = () => resolve()
    script.onerror = () => {
      razorpayScriptPromise = null
      reject(new Error('Could not load Razorpay Checkout. Check your connection and try again.'))
    }
    document.body.appendChild(script)
  })
  return razorpayScriptPromise
}

function getCheckoutLines(cart, products) {
  return cart.map((item) => {
    const product = products.find((entry) => entry.id === (item.productId ?? item.id))
    const isAvailable = product?.isAvailable ?? item.isAvailable === true
    return {
      ...item,
      name: product?.name ?? item.name ?? item.productId,
      image: product?.image || apiAssetUrl(item.image),
      size: item.size ?? 'One size',
      color: item.color ?? product?.colors?.[0] ?? product?.color ?? '',
      unitPrice: product?.price ?? item.unitPrice ?? 0,
      regularPrice: product?.compareAt ?? item.regularPrice ?? product?.price ?? item.unitPrice ?? 0,
      lineTotal: (product?.price ?? item.unitPrice ?? 0) * item.quantity,
      isAvailable,
      availableStock: null,
      exceedsStock: isAvailable !== true,
    }
  })
}

function checkoutSummary(lines, summary) {
  if (summary) return summary
  const subtotal = lines.reduce((total, item) => total + item.lineTotal, 0)
  const originalSubtotal = lines.reduce((total, item) => total + item.regularPrice * item.quantity, 0)
  const deliveryCharge = subtotal === 0 || subtotal >= 5000 ? 0 : 149
  return { originalSubtotal, subtotal, discount: originalSubtotal - subtotal, deliveryCharge, total: subtotal + deliveryCharge }
}

export function CheckoutPage() {
  const { cart, cartSummary, cartLoading, catalogProducts, catalogLoading, catalogError, reloadCatalog, customer, refreshCart, retryGuestCartSync } = useStore()
  const navigate = useNavigate()
  const [addresses, setAddresses] = useState(() => customer?.addresses ?? [])
  const [selectedAddressId, setSelectedAddressId] = useState(() => customer?.addresses?.find((address) => address.isDefault)?._id ?? 'new')
  const [deliveryAddress, setDeliveryAddress] = useState(() => ({
    fullName: customer?.name ?? '',
    phone: customer?.phone ?? '',
    houseBuilding: '',
    street: '',
    city: '',
    state: '',
    pincode: '',
    country: 'India',
  }))
  const [paymentMethod, setPaymentMethod] = useState('razorpay')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pincodeCheck, setPincodeCheck] = useState({ pincode: '', status: 'idle', message: '' })
  const lines = getCheckoutLines(cart, catalogProducts)
  const hasPendingGuestItems = Boolean(customer && cart.some((item) => !item.itemId))
  const summary = checkoutSummary(lines, customer && !hasPendingGuestItems ? cartSummary : null)
  const selectedAddress = addresses.find((address) => address._id === selectedAddressId)

  useEffect(() => {
    if (!customer?.id) return undefined
    let active = true
    apiRequest('/users/me/addresses').then((result) => {
      if (!active) return
      const savedAddresses = result.data
      setAddresses(savedAddresses)
      setSelectedAddressId((current) => current !== 'new' && savedAddresses.some((address) => address._id === current)
        ? current
        : savedAddresses.find((address) => address.isDefault)?._id ?? savedAddresses[0]?._id ?? 'new')
      setSelectedAddressId((current) => {
        if (current !== 'new' && savedAddresses.some((address) => address._id === current)) return current
        return savedAddresses.find((address) => address.isDefault)?._id ?? savedAddresses[0]?._id ?? 'new'
      })
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Could not load your saved addresses.')
    })
    return () => { active = false }
  }, [customer?.id])

  const updateAddress = (event) => {
    const { name } = event.target
    const value = name === 'pincode' ? event.target.value.replace(/\D/g, '').slice(0, 6) : event.target.value
    setDeliveryAddress((current) => ({ ...current, [name]: value }))
    setError('')
    if (name === 'pincode') setPincodeCheck({ pincode: '', status: 'idle', message: '' })
  }

  const checkDeliveryPincode = async (value = deliveryAddress.pincode) => {
    const pincode = value.replace(/\D/g, '').slice(0, 6)
    if (!/^[1-9]\d{5}$/.test(pincode)) {
      setPincodeCheck({ pincode, status: 'invalid', message: 'Enter a valid 6-digit Indian pincode.' })
      return false
    }
    setPincodeCheck({ pincode, status: 'checking', message: 'Checking delivery availability…' })
    try {
      const result = await apiRequest(`/delivery/pincode/${pincode}`, { auth: false })
      const details = result.data
      setPincodeCheck({ pincode, status: details.available ? 'available' : 'unavailable', message: details.message })
      if (details.available) {
        setDeliveryAddress((current) => ({ ...current, city: details.city || current.city, state: details.state || current.state }))
      }
      return Boolean(details.available)
    } catch (lookupError) {
      const unavailable = lookupError.status === 400 || lookupError.status === 404
      setPincodeCheck({
        pincode,
        status: unavailable ? 'unavailable' : 'error',
        message: unavailable ? lookupError.message : 'We could not check right now. We will confirm delivery availability with your order.',
      })
      return unavailable ? false : null
    }
  }

  const handleRazorpayCheckout = async (orderResult) => {
    const { order, payment } = orderResult
    try {
      await loadRazorpayCheckout()
    } catch (loadError) {
      await apiRequest(`/checkout/orders/${encodeURIComponent(order.orderNumber)}/cancel`, { method: 'POST' })
      await refreshCart()
      throw loadError
    }
    let paymentCallbackStarted = false
    const razorpay = new window.Razorpay({
      key: payment.keyId,
      amount: payment.amount,
      currency: payment.currency,
      name: 'YaariFits',
      description: `Order ${order.orderNumber}`,
      order_id: payment.orderId,
      prefill: { name: customer.name, email: customer.email, contact: customer.phone },
      notes: { orderNumber: order.orderNumber, preferredMethod: payment.preferredMethod },
      method: payment.preferredMethod === 'razorpay'
        ? undefined
        : { upi: true, card: false, netbanking: false, wallet: false },
      theme: { color: '#222722' },
      handler: async (paymentResponse) => {
        paymentCallbackStarted = true
        setBusy(true)
        setError('')
        try {
          await apiRequest(`/checkout/orders/${encodeURIComponent(order.orderNumber)}/verify`, {
            method: 'POST',
            body: paymentResponse,
          })
          await refreshCart()
          navigate(`/account/orders/${encodeURIComponent(order.orderNumber)}`)
        } catch (requestError) {
          setError(`${requestError.message} Your payment may still be processing; please check your order history before retrying.`)
        } finally {
          setBusy(false)
        }
      },
      modal: {
        ondismiss: async () => {
          setBusy(false)
          if (paymentCallbackStarted) return
          try {
            await apiRequest(`/checkout/orders/${encodeURIComponent(order.orderNumber)}/cancel`, { method: 'POST' })
            await refreshCart()
            setNotice('Payment was not completed. Your cart is ready when you are.')
          } catch {
            setError('Checkout was closed. Your reserved items will be restored when the payment hold expires.')
          }
        },
      },
    })
    razorpay.on('payment.failed', async (event) => {
      setError(event.error?.description || 'Payment was not completed. Your reserved items will be returned to your cart.')
      try {
        await apiRequest(`/checkout/orders/${encodeURIComponent(order.orderNumber)}/cancel`, { method: 'POST' })
        await refreshCart()
      } catch {
        setError('Payment could not be completed. Your checkout reservation will expire automatically.')
      }
      setBusy(false)
    })
    razorpay.open()
  }

  const submitOrder = async (event) => {
    event.preventDefault()
    if (!customer) {
      navigate('/login', { state: { message: 'Sign in before placing your order.' } })
      return
    }
    if (!lines.length) {
      setError('Your cart is empty.')
      return
    }
    if (hasPendingGuestItems) {
      setError('Your saved bag has not synced to your account yet. Retry bag sync before checkout.')
      return
    }
    if (lines.some((line) => line.exceedsStock)) {
      setError('Your cart contains an unavailable item. Review your cart before ordering.')
      return
    }

    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (needsNewAddress) {
        const alreadyChecked = pincodeCheck.pincode === deliveryAddress.pincode && pincodeCheck.status === 'available'
        const available = alreadyChecked || await checkDeliveryPincode()
        if (available === false) throw new Error('Check the pincode and enter a deliverable Indian address to continue.')
        if (available === null) setNotice('We could not verify this pincode just now. Delivery availability will be confirmed with your order.')
      }
      const body = {
        paymentMethod,
        ...(selectedAddressId !== 'new' ? { addressId: selectedAddressId } : { deliveryAddress }),
      }
      const result = await apiRequest('/checkout/orders', { method: 'POST', body })
      if (paymentMethod === 'cod') {
        await refreshCart()
        navigate(`/account/orders/${encodeURIComponent(result.order.orderNumber)}`)
        return
      }
      await handleRazorpayCheckout(result)
    } catch (requestError) {
      setError(requestError.message || 'Could not place your order.')
      setBusy(false)
    }
  }

  if (catalogLoading || catalogError || catalogProducts.length === 0) return <CatalogStatus loading={catalogLoading} error={catalogError} empty={catalogProducts.length === 0} onRetry={() => void reloadCatalog()} />
  if (cartLoading) return <section className="empty-state page-shell"><span className="eyebrow">Checkout</span><h1>One moment.</h1><p>Loading your saved cart.</p></section>
  if (!customer) return <section className="empty-state page-shell"><span className="eyebrow">Secure checkout</span><h1>Sign in to place your order.</h1><p>Your cart will be waiting when you return.</p><Link className="button button-dark" to="/login" state={{ from: '/checkout', message: 'Sign in to continue to checkout.' }}>Sign in <ArrowRight size={16} /></Link></section>
  if (!lines.length) return <section className="empty-state page-shell"><span className="eyebrow">Checkout</span><h1>Your bag is empty.</h1><p>Add something good before heading this way.</p><Link to="/shop" className="button button-dark">Shop the collection</Link></section>

  const needsNewAddress = selectedAddressId === 'new'
  return <section className="page-shell commerce-page checkout-page">
    <div className="page-title-row"><div><span className="eyebrow">Almost yours</span><h1>Checkout.</h1></div><Link to="/cart" className="text-link">Back to your bag</Link></div>
    <form className="checkout-layout" onSubmit={submitOrder}>
      <div className="checkout-form">
        <div className="form-section-heading"><span className="step-number">01</span><div><h2>Delivery address</h2><p>Choose where your order should arrive.</p></div></div>
        {addresses.length > 0 && <label className="field checkout-address-select">Saved address<select value={selectedAddressId} onChange={(event) => setSelectedAddressId(event.target.value)}><option value="new">Add a new address</option>{addresses.map((address) => <option value={address._id} key={address._id}>{address.label || address.fullName} · {address.city}, {address.pincode}{address.isDefault ? ' · Default' : ''}</option>)}</select></label>}
        {needsNewAddress ? <div className="form-grid checkout-address-form">{addressFields.map(([field, label, autocomplete]) => {
          const fieldClass = `field${field === 'houseBuilding' || field === 'street' ? ' field-wide' : ''}`
          if (field === 'pincode') return <label className={fieldClass} key={field}>{label}<div className="pincode-entry"><input name="pincode" value={deliveryAddress.pincode} onChange={updateAddress} autoComplete={autocomplete} inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength="6" placeholder="6-digit pincode" required title="Enter a 6-digit Indian pincode." /><button className="button button-outline pincode-check-button" type="button" disabled={pincodeCheck.status === 'checking' || deliveryAddress.pincode.length !== 6} onClick={() => checkDeliveryPincode()}>{pincodeCheck.status === 'checking' ? 'Checking…' : 'Check availability'}</button></div>{pincodeCheck.pincode === deliveryAddress.pincode && pincodeCheck.message && <small className={`pincode-status ${pincodeCheck.status}`} role="status">{pincodeCheck.message}</small>}</label>
          if (field === 'state') return <label className={fieldClass} key={field}>{label}<select name="state" value={deliveryAddress.state} onChange={updateAddress} autoComplete={autocomplete} required><option value="">Select state or UT</option>{deliveryAddress.state && !indianStates.includes(deliveryAddress.state) && <option value={deliveryAddress.state}>{deliveryAddress.state}</option>}{indianStates.map((state) => <option key={state} value={state}>{state}</option>)}</select></label>
          if (field === 'country') return <label className={fieldClass} key={field}>{label}<input name="country" value="India" readOnly autoComplete={autocomplete} /></label>
          return <label className={fieldClass} key={field}>{label}<input name={field} value={deliveryAddress[field]} onChange={updateAddress} autoComplete={autocomplete} required pattern={field === 'phone' ? '\\+[1-9][0-9]{7,14}' : undefined} title={field === 'phone' ? 'Use international format, for example +919876543210' : undefined} /></label>
        })}</div> : <address className="checkout-selected-address"><strong>{selectedAddress.fullName}</strong><span>{selectedAddress.phone}</span><span>{selectedAddress.houseBuilding}, {selectedAddress.street}</span><span>{selectedAddress.city}, {selectedAddress.state} {selectedAddress.pincode}</span><span>{selectedAddress.country}</span></address>}
        <div className="form-section-heading checkout-items-heading"><span className="step-number">02</span><div><h2>Order items</h2><p>{lines.reduce((count, item) => count + item.quantity, 0)} pieces in your bag.</p></div></div>
        <div className="checkout-items checkout-items-full">{lines.map((item) => <div className="checkout-item" key={`${item.productId ?? item.id}-${item.size}-${item.color}`}><img src={item.image} alt="" /><span>{item.name}<small>{item.color} · Size {item.size} · Qty {item.quantity}</small></span><strong>{formatPrice(item.lineTotal)}</strong></div>)}</div>
        <fieldset className="payment-methods"><legend><span className="step-number">03</span><span>Payment method</span></legend>{paymentOptions.map(({ id, title, detail, icon: Icon }) => <label className={`payment-option${paymentMethod === id ? ' selected' : ''}`} key={id}><input type="radio" name="paymentMethod" value={id} checked={paymentMethod === id} onChange={() => setPaymentMethod(id)} /><span className="payment-option-icon"><Icon size={17} /></span><span className="payment-option-copy"><strong>{title}</strong><small>{detail}</small></span>{paymentMethod === id && <Check className="payment-selected-check" size={16} />}</label>)}</fieldset>
        {error && <p className="form-error checkout-error" role="alert">{error}</p>}{notice && <p className="auth-message" role="status">{notice}</p>}
        {hasPendingGuestItems && <div className="cart-stock-warning" role="alert"><p>Your saved items still need to sync to your account.</p><button type="button" className="text-link" onClick={() => void retryGuestCartSync()}>Retry bag sync</button></div>}
        <button className="button button-dark place-order" type="submit" disabled={busy || hasPendingGuestItems || lines.some((line) => line.exceedsStock)}>{busy ? 'Preparing secure checkout…' : paymentMethod === 'cod' ? 'Place cash-on-delivery order' : 'Continue to secure payment'} <ArrowRight size={17} /></button>
        <p className="checkout-security-note">Payments are processed securely by Razorpay. Google Pay is offered through Razorpay UPI where supported.</p>
      </div>
      <aside className="checkout-sidebar"><span className="eyebrow">Your order</span><h2>Order summary</h2><OrderSummary summary={summary} /><p className="secure-note">Final total in Indian rupees (INR).</p></aside>
    </form>
  </section>
}