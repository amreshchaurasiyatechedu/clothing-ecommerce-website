import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import { SiteLayout } from './components/SiteLayout.jsx'
import { StoreProvider } from './context/StoreContext.jsx'
import { HomePage } from './pages/HomePage.jsx'
import { CatalogPage, ProductDetailsPage } from './pages/CatalogPages.jsx'
import { CartPage, TrackingPage, WishlistPage } from './pages/CommercePages.jsx'
import { CheckoutPage } from './pages/CheckoutPage.jsx'
import { ProfilePage } from './pages/DashboardPages.jsx'
import { OrderTrackingPage } from './pages/OrderTrackingPage.jsx'
import { ForgotPasswordPage, LoginPage, RegisterPage } from './pages/AuthPages.jsx'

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

function App() {
  return (
    <StoreProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <Routes>
          <Route element={<SiteLayout />}>
            <Route index element={<HomePage />} />
            <Route path="shop" element={<CatalogPage />} />
            <Route path="products/:productId" element={<ProductDetailsPage />} />
            <Route path="cart" element={<CartPage />} />
            <Route path="wishlist" element={<WishlistPage />} />
            <Route path="login" element={<LoginPage />} />
            <Route path="register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="checkout" element={<CheckoutPage />} />
            <Route path="orders/track" element={<TrackingPage />} />
            <Route path="account" element={<ProfilePage />} />
            <Route path="account/orders/:orderNumber" element={<OrderTrackingPage />} />
            <Route path="account/profile" element={<Navigate to="/account" replace />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </StoreProvider>
  )
}

export default App