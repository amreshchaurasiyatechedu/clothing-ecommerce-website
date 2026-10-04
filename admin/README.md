# Admin Studio

Independent React/Vite control panel for Common Form. Staff sign in through the API; access tokens remain in memory and the refresh token is held in an HttpOnly cookie. The API enforces the admin role on every management route.

Copy `.env.example` to `.env` if the API is not at its default URL. Configure `CLIENT_ORIGINS` on the server to include `http://localhost:5174`.

```powershell
npm install
npm run dev
npm run lint
npm run build
```

The panel includes the store dashboard, product CRUD, categories, inventory, orders and shipment updates, customers, review moderation, coupons, analytics, and operational settings. Categories are derived from products. Coupon codes are persisted for campaign management; storefront coupon redemption is not part of this admin panel.
