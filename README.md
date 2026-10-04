# Common Form - Men's Clothing Store

**Common Form** is a men's clothing e-commerce application with a customer storefront, a staff dashboard, and a Node.js API. It supports product discovery, accounts, carts, checkout, fulfillment, verified product reviews, and operational product/order management.

> The storefront catalog currently includes bundled sample products. Before accepting live orders, seed API products with matching product IDs or connect the storefront catalog to the product API. Checkout reprices and validates every cart item against MongoDB.

## Table of Contents

- [Features](#features)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Installation](#installation)
- [Environment Variables](#environment-variables)
- [Database Setup](#database-setup)
- [API Documentation](#api-documentation)
- [Authentication Flow](#authentication-flow)
- [Payment Flow](#payment-flow)
- [Deployment](#deployment)
- [Testing](#testing)
- [Future Improvements](#future-improvements)

## Features

- Responsive storefront with search, price/size/color/brand/rating/category filters, and product sorting.
- Product detail pages with variants, stock, wishlist, ratings, and buyer-verified reviews.
- Registration and account recovery with email/phone OTP; password and OTP login.
- Persistent customer carts, saved addresses, checkout, order history, and tracking.
- COD and Razorpay checkout for cards, UPI, and Google Pay.
- Admin product/image/inventory management, order/customer views, coupons, analytics, and review moderation.
- SendGrid email and Twilio SMS/WhatsApp notifications for account and order events.
- Server-side validation, MongoDB input sanitization, rate limiting, CORS, JWT sessions, and role-based admin authorization.

## Technology Stack

| Area | Technologies |
| --- | --- |
| Storefront and admin | React 19, Vite 8, React Router 7, Lucide React |
| API | Node.js 20+, Express 5 |
| Persistence | MongoDB, Mongoose 8 |
| Authentication | bcrypt, JWT access tokens, hashed refresh sessions, email/phone OTP |
| Payments | Razorpay |
| Messaging | SendGrid, Twilio SMS and WhatsApp |
| Security | Helmet, CORS allowlist, Express rate limiting, Mongo input sanitization |
| Tests | Node.js built-in test runner (`node:test`) |

## Project Structure

```text
client/                 Customer storefront (Vite)
  src/components/       Shared layout, product cards, product reviews
  src/context/          Customer session and cart state
  src/data/             Bundled sample catalog
  src/lib/              API client
  src/pages/             Catalog, checkout, account, order tracking
  public/               Static assets
admin/                  Staff dashboard (Vite)
  src/lib/              Admin API client
  src/                  Dashboard, products, inventory, orders, reviews
server/                 Express API
  src/auth/             Auth validation/errors
  src/controllers/      Request handlers
  src/models/           Mongoose schemas
  src/routes/           Versioned API routes
  src/services/         Email, Twilio, OTP, tokens, retention
  src/middleware/       Auth, upload, security middleware
  test/                 API/domain tests
docs/screenshots/       README screenshots
```

## Screenshots

Storefront homepage:

![Common Form storefront homepage](docs/screenshots/storefront-home.png)

Admin dashboard layout (captured with illustrative mock data):

![Common Form admin dashboard with demo data](docs/screenshots/admin-dashboard-demo.png)

## Installation

### Prerequisites

- Node.js 20 or newer and npm.
- MongoDB Atlas or a local MongoDB replica set. Checkout uses transactions; a standalone MongoDB instance is insufficient.
- Optional provider accounts for OTP/email, payment, and SMS/WhatsApp delivery.

### Configure the API

From the repository root, copy the example files once; do not overwrite an existing `.env`:

```powershell
Copy-Item server/.env.example server/.env
Copy-Item client/.env.example client/.env.local
Copy-Item admin/.env.example admin/.env.local
```

Edit `server/.env` with a MongoDB URI, a unique `JWT_SECRET`, a different `OTP_PEPPER` (both at least 32 characters), and the exact local client origins. Set provider credentials only when testing those integrations. The API refuses to start without MongoDB, a valid JWT secret, and an OTP pepper.

### Install and Run

Install each project in its own terminal:

```powershell
cd server
npm ci
npm run dev
```

```powershell
cd client
npm ci
npm run dev
```

```powershell
cd admin
npm ci
npm run dev
```

The usual local URLs are `http://localhost:5000` (API), `http://localhost:5173` (storefront), and `http://127.0.0.1:5174` (admin). `GET /api/v1/health` confirms the API has connected to MongoDB.

Create the first admin explicitly with `INITIAL_ADMIN_NAME`, `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PHONE` (E.164), and `INITIAL_ADMIN_PASSWORD`, then run `npm run admin:create` from `server/`. Remove the bootstrap password from the environment after creating the account.

## Environment Variables

### API (`server/.env`)

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP port; Render supplies this in production. |
| `NODE_ENV` | Set to `production` on Render to enable secure refresh cookies. |
| `MONGODB_URI` | Atlas or replica-set connection string. |
| `CLIENT_ORIGINS` | Comma-separated exact storefront/admin origins; no wildcard. |
| `JWT_SECRET`, `OTP_PEPPER` | Independent random secrets, minimum 32 characters each. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Server-side Razorpay credentials. |
| `SENDGRID_API_KEY`, `SENDGRID_FROM_EMAIL` | SendGrid key and verified sender. |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | Twilio SMS/phone OTP credentials. |
| `TWILIO_WHATSAPP_FROM`, `TWILIO_WHATSAPP_CONTENT_SID` | Optional WhatsApp sender and approved template. |
| `FREE_SHIPPING_THRESHOLD`, `DELIVERY_CHARGE`, `PAYMENT_CURRENCY`, `EXPECTED_DELIVERY_DAYS` | Checkout defaults. Prices and currency are INR. |
| `ORDER_RETENTION_DAYS` | Delivered-order hard-delete age; defaults to 15, `0` disables. Review legal retention needs. |
| `PRODUCT_UPLOAD_DIR` | Optional durable product-image directory; default is `server/uploads/products`. |
| `INITIAL_ADMIN_NAME`, `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PHONE`, `INITIAL_ADMIN_PASSWORD` | One-time admin bootstrap inputs; remove after use. |

### Frontends (Vercel or `.env.local`)

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | Public API base URL ending in `/api/v1`; it is bundled into browser code and must contain no secrets. |

Never put MongoDB credentials, `JWT_SECRET`, `OTP_PEPPER`, Razorpay secret, Twilio token, or SendGrid key in client/admin variables.

## Database Setup

1. Create a MongoDB Atlas project and cluster.
2. Create a database user with least-privilege read/write access to the application database.
3. Restrict Atlas Network Access to the Render service's outbound IPs when possible. Avoid `0.0.0.0/0` in production.
4. Copy the Atlas SRV connection string, set the database name (for example, `mens_clothing_store`), and put it in `MONGODB_URI`.
5. Checkout requires transactions, so use Atlas or another replica set. The app does not include a product seeder; create products through the admin/API and keep `productId` values aligned with the bundled storefront catalog before enabling real checkout.

## API Documentation

All endpoints are prefixed with `/api/v1`. Protected endpoints require `Authorization: Bearer <accessToken>`; admin endpoints additionally require the admin role. Refresh/logout also require a trusted `Origin` because they use the HttpOnly refresh cookie.

| Area | Routes | Notes |
| --- | --- | --- |
| Health | `GET /health` | Returns API health after database connection. |
| Auth | `POST /auth/otp/request`, `/auth/otp/verify`, `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`; `GET /auth/me` | OTP request body uses channel, identifier, and purpose. Registration verifies email and phone OTPs. |
| Products | `GET /products`, `/products/search`, `/products/filter`, `/products/:productId` | Query supports `q`, category, brand, size, color, min/max price, rating, sort, page, and limit. |
| Product reviews | `GET /products/:productId/reviews`; `POST`, `PATCH`, `DELETE /products/:productId/reviews[/reviewId]`; `GET /users/me/reviews/:productId` | Customer writes require a qualifying purchase; new/edited reviews await moderation. |
| Product admin | `POST /products`, `PATCH /products/:productId`, `DELETE /products/:productId`; `POST /admin/products/images` | Admin only. Image upload accepts JPEG/PNG/WebP/GIF, up to eight files at 5 MB each. |
| Cart | `GET /cart`, `POST /cart/items`, `PATCH /cart/items/:itemId`, `DELETE /cart/items/:itemId`, `DELETE /cart` | Authenticated; prices and stock are calculated by the API. |
| Customer | `/users/me/dashboard`, `/users/me/addresses`, `/users/me/wishlist`, `/users/me/orders`, `/users/me/orders/:orderNumber` | Authenticated and scoped to the current user. Address and wishlist routes support their documented `GET`/`POST`/`PATCH`/`DELETE` methods. |
| Checkout | `POST /checkout/orders`, `/checkout/orders/:orderNumber/verify`, `/checkout/orders/:orderNumber/cancel` | COD or Razorpay-backed online payment. |
| Admin operations | `/admin/overview`, `/admin/analytics`, `/admin/orders`, `/admin/customers`, `/admin/categories`, `/admin/reviews`, `/admin/coupons`, `/admin/settings` | Admin only; order status update is `PATCH /admin/orders/:orderNumber/status`. |

Product API sort values are `newest`, `price`, `rating`, and `name`; use `order=asc|desc`, `page`, and `limit` (maximum 100). The storefront also presents its own `Popular` and `Highest rated` sorting controls.

## Authentication Flow

1. Email or phone OTPs are requested through `/auth/otp/request`. Email OTPs use SendGrid; phone OTPs use Twilio SMS.
2. Registration requires verified email and phone OTPs. OTPs are single-use, expire after ten minutes, and have five attempts. Only an HMAC digest is stored.
3. Password login uses bcrypt hashes; OTP login is also supported. Password reset verifies a reset-purpose OTP and sends a completion email.
4. The API issues a 15-minute JWT access token and a random refresh token. The refresh token is stored only as a hash in MongoDB and sent as an HttpOnly cookie (Secure in production).
5. Browser clients keep access tokens in memory and use the refresh cookie with an allowlisted Origin. Admin APIs also check the database-backed admin role.

## Payment Flow

1. Checkout sends address selection and payment method; it never sends a trusted price.
2. The API reloads product prices and stock from MongoDB, calculates totals, reserves inventory, and creates the order in a transaction.
3. COD orders are confirmed directly. For Razorpay/UPI/Google Pay, the API creates a Razorpay order and returns the public checkout key and order data.
4. After Razorpay Checkout, the API verifies the signature, fetches the payment, validates order ID/amount/currency, captures authorized payments, and marks the order paid/processing.
5. Cancellation/expiry of eligible unpaid orders restores stock and cart lines. The current API verifies the browser callback; it does not yet expose a Razorpay webhook or implement provider refunds.

## Deployment

Deploy the backend first, then the two frontends.

### MongoDB Atlas

Create the cluster, least-privilege database user, and network allowlist. Use the SRV URI as Render's `MONGODB_URI`. Do not use a standalone MongoDB deployment because checkout transactions require a replica set.

### Render Backend

Create a Web Service with root directory `server`, build command `npm ci`, start command `npm start`, and health check `/api/v1/health`. Use Node 20+. Configure the server environment variables from the table above, set `NODE_ENV=production`, and set `CLIENT_ORIGINS` to exact production Vercel origins. Keep provider credentials only in Render's secret environment settings.

For product uploads, attach a persistent disk mounted at `/var/data` and set `PRODUCT_UPLOAD_DIR=/var/data/uploads/products`; otherwise images can be lost on redeploy. Persistent disks require a paid Render service. The delivered-order cleanup runs hourly in-process, so use an always-on service or move cleanup to a Render Cron Job before using an instance that sleeps.

Create the initial admin once with `npm run admin:create` and temporary `INITIAL_ADMIN_*` variables, then remove the bootstrap password. The default 15-day `ORDER_RETENTION_DAYS` permanently deletes delivered order records; confirm legal retention obligations, increase it, or set `0` to disable deletion.

### Vercel Frontends

Create two Vercel projects from the same repository:

| Project | Root Directory | Environment variable |
| --- | --- | --- |
| Storefront | `client` | `VITE_API_URL=https://<render-service>.onrender.com/api/v1` |
| Admin | `admin` | `VITE_API_URL=https://<render-service>.onrender.com/api/v1` |

Vercel detects Vite and builds `dist`. The `vercel.json` files rewrite client-side routes to `index.html`. After deployment, add both exact Vercel production origins (and any custom domains) to Render's `CLIENT_ORIGINS`, then redeploy the API. Vercel only needs the public API URL—never provider secrets.

### GitHub Pages Storefront Preview

The `Deploy storefront to GitHub Pages` workflow builds the customer storefront from `client/` and publishes it whenever a commit is pushed to `main`. In the repository, open **Settings → Pages** and set the build source to **GitHub Actions**. After the workflow succeeds, the storefront is available at:

`https://amreshchaurasiyatechedu.github.io/clothing-ecommerce-website/`

GitHub Pages serves the static storefront only. Account login, OTP, saved carts, checkout, order tracking, and admin operations need the Express API and MongoDB to be deployed separately. Before deploying, add a repository Actions variable named `VITE_API_URL` under **Settings → Secrets and variables → Actions → Variables**. Set it to the public HTTPS API base URL ending in `/api/v1` (for example, `https://your-api-service.onrender.com/api/v1`). The Pages workflow stops with an explicit error if this variable is missing or malformed instead of publishing a site configured to call localhost. Also allow the Pages origin in the API's `CLIENT_ORIGINS`.

### Provider Setup and Smoke Test

- **Razorpay:** test keys first; move to live keys only after callback signature verification and checkout tests pass. No webhook endpoint is currently implemented.
- **SendGrid:** verify the sender/domain, then set `SENDGRID_API_KEY` and `SENDGRID_FROM_EMAIL` on Render.
- **Twilio:** configure SMS sender/OTP; configure an approved WhatsApp sender and Content template for out-of-session messages.
- Check `GET https://<render-service>.onrender.com/api/v1/health`, then test account/OTP, admin product changes, COD, Razorpay test payment, tracking, and notifications.

## Testing

From the repository root, run these in the individual directories:

```powershell
cd server
npm test

cd ../client
npm run lint
npm run build

cd ../admin
npm run lint
npm run build
```

The server suite uses Node's built-in test runner and covers validation/domain logic, security middleware, and unauthenticated route protection without requiring a live database or provider credentials. Full registration, product CRUD, persistent cart, COD/online payment, and notification delivery require an isolated MongoDB replica set and configured test providers.

## Future Improvements

- Connect the storefront catalog fully to the product API and add a seed/import workflow with stable product IDs.
- Add Razorpay webhooks, refund execution, and idempotent reconciliation.
- Move uploaded images to durable object storage/CDN.
- Add Playwright end-to-end tests against an isolated replica-set database and provider mocks.
- Use a shared rate-limit store and external worker/cron for multi-instance production deployments.
- Add audit logs and configurable record-retention policies aligned with regional requirements.
