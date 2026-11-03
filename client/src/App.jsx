import { lazy, Suspense } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes, useSearchParams } from 'react-router-dom'
import { SiteLayout } from './components/SiteLayout.jsx'
import { StoreProvider } from './context/StoreContext.jsx'
import { HomePage } from './pages/HomePage.jsx'

const CatalogPage = lazy(() => import('./pages/CatalogPages.jsx').then((module) => ({ default: module.CatalogPage })))
const ProductDetailsPage = lazy(() => import('./pages/CatalogPages.jsx').then((module) => ({ default: module.ProductDetailsPage })))
const CartPage = lazy(() => import('./pages/CommercePages.jsx').then((module) => ({ default: module.CartPage })))
const WishlistPage = lazy(() => import('./pages/CommercePages.jsx').then((module) => ({ default: module.WishlistPage })))
const CheckoutPage = lazy(() => import('./pages/CheckoutPage.jsx').then((module) => ({ default: module.CheckoutPage })))
const ProfilePage = lazy(() => import('./pages/DashboardPages.jsx').then((module) => ({ default: module.ProfilePage })))
const OrderTrackingPage = lazy(() => import('./pages/OrderTrackingPage.jsx').then((module) => ({ default: module.OrderTrackingPage })))
const ForgotPasswordPage = lazy(() => import('./pages/AuthPages.jsx').then((module) => ({ default: module.ForgotPasswordPage })))
const LoginPage = lazy(() => import('./pages/AuthPages.jsx').then((module) => ({ default: module.LoginPage })))
const RegisterPage = lazy(() => import('./pages/AuthPages.jsx').then((module) => ({ default: module.RegisterPage })))

function NotFoundPage() {
  return (
    <section className="empty-state">
      <span className="eyebrow">404 / Not found</span>
      <h1>That page walked off.</h1>
      <p>Try the latest collection instead.</p>
      <Link className="button button-dark" to="/shop">Shop all</Link>
    </section>
  )
}

function OrderTrackingRedirect() {
  const [searchParams] = useSearchParams()
  const orderNumber = searchParams.get('order')
  const destination = orderNumber
    ? `/account/orders/${encodeURIComponent(orderNumber)}`
    : '/account'
  return <Navigate to={destination} replace />
}

function App() {
  return (
    <StoreProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <Suspense fallback={<div className="route-loading" role="status">Loading page…</div>}>
          <Routes>
            <Route element={<SiteLayout />}>
              <Route index element={<HomePage />} />
              <Route path="shop" element={<CatalogPage />} />
              <Route path="products/:productId" element={<ProductDetailsPage />} />
              <Route path="cart" element={<CartPage />} />
              <Route path="wishlist" element={<WishlistPage />} />
              <Route path="login" element={<LoginPage />} />
              <Route path="register" element={<RegisterPage />} />
              <Route path="signup" element={<Navigate to="/register" replace />} />
              <Route path="verify-otp" element={<Navigate to="/register" replace />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="checkout" element={<CheckoutPage />} />
              <Route path="orders/track" element={<OrderTrackingRedirect />} />
              <Route path="account" element={<ProfilePage />} />
              <Route path="account/orders/:orderNumber" element={<OrderTrackingPage />} />
              <Route path="account/profile" element={<Navigate to="/account" replace />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </StoreProvider>
  )
}

export default App