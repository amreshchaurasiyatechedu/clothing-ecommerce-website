# YAARI FITS

**Premium men's fashion commerce platform**

[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=111827)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![License](https://img.shields.io/badge/License-Not%20specified-lightgrey)](#license)

YAARI FITS is a full-stack men's clothing e-commerce application with a responsive customer storefront, a role-protected administration dashboard, and an Express API backed by MongoDB. The project supports catalogue discovery, account authentication, variant selection, wishlist and cart management, address profiles, checkout, order tracking, payment reconciliation, and operational administration.

Repository: [amreshchaurasiyatechedu/clothing-ecommerce-website](https://github.com/amreshchaurasiyatechedu/clothing-ecommerce-website)

---

## Project Preview

## 🛍️ Customer Storefront

Explore the customer-facing YAARI FITS shopping experience, designed to provide a smooth and modern online shopping journey.

### Homepage

The screenshot below showcases an earlier version of the YAARI FITS storefront homepage. It is included for documentation and reference purposes. The actual storefront design and layout may evolve as the project continues to receive updates and improvements.

**Preview:** [View Storefront Homepage](https://github.com/amreshchaurasiyatechedu/clothing-ecommerce-website/blob/main/docs/screenshots/storefront-home.png)

> **Note:** This screenshot represents a previous version of the interface and may not reflect the current live storefront design.

### Product Browsing

<!-- Add your product listing screenshot here -->

### Shopping Cart & Checkout

<!-- Add your cart and checkout screenshots here -->

---

## ⚙️ Administration Dashboard

The administration panel provides centralized management of products, orders, categories, customers and store operations.

### Admin Dashboard Preview

![YAARI FITS administration dashboard](docs/screenshots/admin-dashboard-demo.png)

### Product & Order Management

<!-- Add relevant admin screenshots here -->

---

**Note:** Storefront and administration screenshots represent separate areas of the YAARI FITS application.

---

## Feature Status

The status labels below describe what is implemented in source and what has independent verification.

| Status | Meaning |
| --- | --- |
| **Implemented & tested** | Present in the application and covered by automated or browser verification. |
| **Implemented** | Present in source but provider/account/live data verification may remain pending. |
| **Configured when available** | Integrated behind environment variables; requires provider credentials. |
| **Not verified** | Not safely reproducible without live credentials or a disposable production environment. |

## Customer Features

- **Accounts:** Registration, email/password login, email or phone login, refresh-session restoration, logout, forgot/reset password, and OTP flows — **implemented**.
- **Development OTP delivery:** OTP challenge codes can be printed by the API terminal in development console mode — **implemented**; production delivery must use configured providers.
- **Product discovery:** Home catalogue, category browsing, search, filtering, sorting, pagination, featured/new/trending products, and direct product pages — **implemented**.
- **Product details:** Images, names, prices, descriptions, configured sizes, configured colors, availability, reviews, recommendations, and size/color variant selection — **implemented**.
- **Shared variant selection:** Optional colors and sizes, automatic One Size handling, availability validation, and separate color/size cart variants — **implemented & browser tested against reported products**.
- **Shopping cart:** Guest and authenticated cart persistence, quantity updates, variant separation, cart count synchronization, server-side cart validation, and cart refresh after page reload — **implemented**.
- **Wishlist:** Add/remove wishlist items for authenticated customers — **implemented**.
- **Profile and addresses:** Profile updates, password changes, phone verification, multiple delivery addresses, and default address management — **implemented**.
- **Checkout and orders:** Saved-address checkout, Cash on Delivery, Razorpay online checkout, order creation, cancellation, order history, and order tracking — **implemented**.
- **Reviews:** Approved customer review submission and retrieval where authenticated — **implemented**.

## Administration Features

- **Admin authentication:** Role-aware login, refresh-session restoration, logout, and server-side `admin` role protection — **implemented**.
- **Dashboard:** Store overview and 14-day analytics data — **implemented**.
- **Product management:** Create, edit, delete, search, image upload, variant configuration, and product listing — **implemented**.
- **Category and brand management:** Category/subcategory and brand CRUD operations — **implemented**.
- **Availability controls:** Individual and catalogue-wide active-product availability actions — **implemented**.
- **Inventory management:** Stock and size/color inventory editing through the existing inventory interface — **implemented; availability semantics must remain separate from quantity records**.
- **Orders:** Status updates, tracking fields, payment status visibility, and cancellation paths — **implemented**.
- **Customers:** Customer account listing — **implemented**.
- **Reviews and coupons:** Review moderation and coupon CRUD operations — **implemented**.
- **Store settings:** Delivery threshold, delivery charge, expected delivery days, stock threshold, and order-notification settings — **implemented**.

## Payments and Notifications

- **Razorpay Checkout:** Cards, net banking, UPI, wallets, Google Pay/UPI, and server-side signature verification — **configured & implemented; live credentials/payment flows not verified**.
- **Cash on Delivery:** COD order creation — **implemented**.
- **Email:** SendGrid account and order email delivery service — **configured when credentials are supplied; live delivery not verified**.
- **SMS:** Twilio SMS delivery and phone OTP delivery — **configured when credentials are supplied; live delivery not verified**.
- **WhatsApp:** Twilio WhatsApp delivery through configured sender/template content — **configured when credentials are supplied; live delivery not verified**.
- **Order notification queue:** MongoDB-backed notification queue, worker processing, retry tracking, and provider-event state — **implemented; production notification delivery requires provider setup**.

---

## Technology Stack

### Customer Storefront

| Technology | Actual Usage |
| --- | --- |
| [React 19](https://react.dev/) | Customer UI and state management |
| [React Router 7](https://reactrouter.com/) | Storefront routes and navigation |
| [Vite 8](https://vitejs.dev/) | Development server and production builds |
| [Lucide React](https://lucide.dev/) | Interface iconography |
| Custom CSS | Existing responsive styling; no Tailwind implementation is present |
| [Node Test Runner](https://nodejs.org/api/test.html) | Storefront unit tests |
| [Playwright Test](https://playwright.dev/) | Catalogue browser regression test infrastructure |

### Admin Dashboard

| Technology | Actual Usage |
| --- | --- |
| [React 19](https://react.dev/) | Admin dashboard UI |
| [Vite 8](https://vitejs.dev/) | Development server and production builds |
| [Lucide React](https://lucide.dev/) | Dashboard iconography |
| Custom CSS | Existing admin styling |

### Backend and Data

| Technology | Actual Usage |
| --- | --- |
| [Node.js 20+](https://nodejs.org/) | Server runtime; package engines require Node.js 20 or newer |
| [Express 5](https://expressjs.com/) | Versioned REST API |
| [MongoDB](https://www.mongodb.com/) | Application database |
| [Mongoose 8](https://mongoosejs.com/) | Models, validation, indexes, and persistence |
| [bcryptjs](https://www.npmjs.com/package/bcryptjs) | Password hashing |
| [jsonwebtoken](https://www.npmjs.com/package/jsonwebtoken) | Access-token and session authentication |
| [Helmet](https://helmetjs.github.io/) | Security HTTP headers |
| [express-rate-limit](https://express-rate-limit.mintlify.app/) | Authentication and API rate limiting |
| [CORS](https://github.com/expressjs/cors) | Exact allowed-origin policy |
| [cookie-parser](https://github.com/expressjs/cookie-parser) | Refresh-token cookie parsing |
| [Multer](https://github.com/expressjs/multer) | Product image uploads |
| [SendGrid](https://sendgrid.com/) | Transactional email delivery |
| [Twilio](https://www.twilio.com/) | SMS and WhatsApp delivery |
| [Razorpay](https://razorpay.com/docs/) | Payment order, signature verification, and webhook reconciliation |

---

## Architecture

```mermaid
flowchart LR
    Customer["Customer Browser"] --> Store["React Storefront<br/>client / Vite"]
    Admin["Administrator Browser"] --> Dashboard["React Admin Dashboard<br/>admin / Vite"]
    Store --> API["Express API<br/>server / port 5000"]
    Dashboard --> API
    API --> MongoDB[(MongoDB<br/>Products, users, carts, orders)]
    API --> Razorpay["Razorpay"]
    API --> Notifications["SendGrid / Twilio"]
```

### Project Structure

```text
.
├── client/                 Customer storefront
│   ├── public/             Public images and static storefront assets
│   ├── src/
│   │   ├── components/     Layout, cards, product modal and shared UI
│   │   ├── context/        Store, session, cart and wishlist state
│   │   ├── data/           Bundled catalogue/image support data
│   │   ├── lib/            API, auth, inventory and variant utilities
│   │   └── pages/          Home, catalogue, product, cart, checkout and account pages
│   ├── test/               Node unit tests
│   ├── e2e/                Playwright catalogue browser tests
│   └── package.json
├── admin/
│   ├── public/             Admin/static product assets
│   ├── src/
│   │   ├── lib/            Admin API client
│   │   └── App.jsx         Admin views and operational workflows
│   └── package.json
├── server/
│   ├── src/
│   │   ├── auth/           Validation and authentication errors
│   │   ├── controllers/    HTTP request handlers
│   │   ├── middleware/     JWT, admin roles, upload, CORS/security helpers
│   │   ├── models/         Mongoose database models
│   │   ├── routes/         Versioned Express route definitions
│   │   ├── scripts/        Admin bootstrap and catalogue maintenance
│   │   └── services/       OTP, tokens, email, Twilio, queues and retention
│   ├── test/               Backend Node test suite
│   └── package.json
├── docs/screenshots/       Existing README screenshots
└── .github/workflows/      GitHub Pages storefront deployment
```

---

## Local Installation

### Prerequisites

- Windows 10/11, macOS, or Linux
- [Node.js 20 or newer](https://nodejs.org/)
- npm
- MongoDB, preferably with replica-set support for checkout transactions
- Git
- VS Code or another editor
- Chrome for the catalogue Playwright configuration

### Clone the Repository

```powershell
git clone https://github.com/amreshchaurasiyatechedu/clothing-ecommerce-website.git
cd clothing-ecommerce-website
```

### Configure Environment Files

Copy each example to its local environment file. Do not commit `.env` files or secret values.

```powershell
Copy-Item server/.env.example server/.env
Copy-Item client/.env.example client/.env.local
Copy-Item admin/.env.example admin/.env.local
```

Set independent random values containing at least 32 characters for `JWT_SECRET` and `OTP_PEPPER`. They must not be equal. Configure the MongoDB replica-set URI, exact frontend origins, and provider credentials only when testing those integrations.

### Install Dependencies

```powershell
cd server
npm ci

cd ../client
npm ci

cd ../admin
npm ci

cd ..
```

### Run the Applications

Use three PowerShell terminals.

**Backend API**

```powershell
cd server
npm run dev
```

The default API URL is `http://localhost:5000`; the health endpoint is `http://localhost:5000/api/v1/health`.

**Customer Storefront**

```powershell
cd client
npm run dev
```

Default URL: `http://localhost:5173`

**Admin Dashboard**

```powershell
cd admin
npm run dev
```

Default URL: `http://localhost:5174`

Keep the hostname consistent. Using `localhost` in one application and `127.0.0.1` in another can cause refresh cookies and origin checks to behave differently.

### Initial Catalogue Import

The API stores catalogue data in MongoDB and includes catalogue maintenance scripts.

```powershell
cd server
npm run products:import
```

Use the verify mode to inspect the imported catalogue without changing it:

```powershell
npm run products:verify
```

### Create the First Administrator

Configure one-time bootstrap variables in `server/.env`, then run:

```powershell
cd server
npm run admin
```

The script reads `INITIAL_ADMIN_NAME`, `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PHONE`, and `INITIAL_ADMIN_PASSWORD`. Remove the bootstrap password after the account exists. Customer accounts are never automatically promoted to administrator.

---

## Environment Variables

### Backend: `server/.env`

| Variable | Required/Optional | Purpose |
| --- | --- | --- |
| `PORT` | Optional | API port; defaults to `5000`. |
| `NODE_ENV` | Required for production | `development` enables development console OTP behavior; `production` enables production cookie defaults. |
| `OTP_DELIVERY_MODE` | Optional | Set to `console` for development-only OTP terminal output. |
| `MONGODB_URI` | Required | MongoDB replica-set-compatible connection string. |
| `CLIENT_ORIGINS` | Required | Comma-separated exact storefront/admin origins for CORS and trusted-origin checks. |
| `JWT_SECRET` | Required | Independent signing secret; minimum 32 characters. |
| `OTP_PEPPER` | Required | Independent OTP hashing secret; minimum 32 characters and different from JWT secret. |
| `TRUST_PROXY` | Optional | Trusted reverse-proxy setting; leave empty for direct local exposure. |
| `REFRESH_COOKIE_SAME_SITE` | Optional | `strict`, `lax`, or `none`; production defaults to `none` and requires Secure cookies. |
| `FREE_SHIPPING_THRESHOLD` | Optional | Free-shipping threshold. |
| `DELIVERY_CHARGE` | Optional | Checkout delivery charge. |
| `DELIVERY_PINCODE_PREFIXES` | Optional | Comma-separated Indian delivery PIN prefixes. |
| `PAYMENT_CURRENCY` | Optional | Checkout currency; backend payment logic currently targets INR. |
| `EXPECTED_DELIVERY_DAYS` | Optional | Delivery estimate used by admin/settings and checkout. |
| `ORDER_RETENTION_DAYS` | Optional | Delivered-order retention period; default 15; `0` disables cleanup. |
| `PRODUCT_UPLOAD_DIR` | Optional | Persistent product upload directory. |
| `RAZORPAY_KEY_ID` | Payment integration | Public Razorpay API key. |
| `RAZORPAY_KEY_SECRET` | Payment integration | Razorpay API secret. |
| `RAZORPAY_WEBHOOK_SECRET` | Payment integration | Separate signed webhook secret. |
| `SENDGRID_API_KEY` | Email integration | SendGrid API key. |
| `SENDGRID_FROM_EMAIL` | Email integration | Verified sender email. |
| `TWILIO_ACCOUNT_SID` | SMS/OTP integration | Twilio account SID. |
| `TWILIO_AUTH_TOKEN` | SMS/OTP integration | Twilio account authentication token. |
| `TWILIO_FROM_NUMBER` | SMS integration | Twilio SMS sender number. |
| `TWILIO_WHATSAPP_FROM` | WhatsApp integration | Twilio WhatsApp sender address. |
| `TWILIO_WHATSAPP_CONTENT_SID` | WhatsApp integration | Approved WhatsApp template/content SID. |
| `INITIAL_ADMIN_NAME` | Bootstrap only | Initial administrator name. |
| `INITIAL_ADMIN_EMAIL` | Bootstrap only | Initial administrator email. |
| `INITIAL_ADMIN_PHONE` | Bootstrap only | Initial administrator phone in E.164 format. |
| `INITIAL_ADMIN_PASSWORD` | Bootstrap only | Temporary initial administrator password; remove after bootstrap. |

### Storefront: `client/.env.local`

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | Public API base URL ending in `/api/v1`, for example `http://localhost:5000/api/v1`. |

### Admin: `admin/.env.local`

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | Public API base URL ending in `/api/v1`. |

Never place server secrets in `VITE_*` variables because Vite exposes frontend environment values to the browser.

---

## API Reference

All routes use the `/api/v1` base prefix. Authentication uses the access token supplied by the frontend API client plus an HttpOnly refresh cookie where applicable.

### Authentication

| Method | Route | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/auth/otp/request` | No | Request an account/recovery OTP. |
| `POST` | `/auth/otp/verify` | No | Verify an OTP challenge. |
| `POST` | `/auth/register` | No | Register a customer account. |
| `POST` | `/auth/login` | No | Customer login. |
| `POST` | `/auth/admin/login` | No | Administrator login. |
| `POST` | `/auth/logout` | Trusted origin | Revoke the session and clear refresh-cookie state. |
| `POST` | `/auth/refresh` | Trusted origin + cookie | Restore a session using the refresh token. |
| `POST` | `/auth/forgot-password` | No | Start password recovery. |
| `POST` | `/auth/reset-password` | No | Complete password recovery. |
| `GET` | `/auth/me` | Customer/Admin | Retrieve the current account. |

### Products and Categories

| Method | Route | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/products` | No | List/search/filter the public product catalogue. |
| `GET` | `/products/search` | No | Search products. |
| `GET` | `/products/filter` | No | Filter products. |
| `GET` | `/products/recommendations` | No | Retrieve public recommendation feed data. |
| `GET` | `/products/:productId` | No | Retrieve a product by MongoDB-supported product ID/slug. |
| `GET` | `/products/:productId/recommendations` | No | Retrieve related recommendations. |
| `GET` | `/products/:productId/reviews` | No | Retrieve approved reviews. |
| `POST/PATCH/DELETE` | `/products/...` | Customer/Admin where applicable | Product reviews and admin product management. |
| `GET` | `/categories` | No | List storefront categories. |
| `GET` | `/delivery/pincode/:pincode` | No | Check delivery PIN availability. |

### Cart, Wishlist, Profile and Orders

| Method | Route | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/cart` | Customer | Retrieve the customer cart. |
| `POST` | `/cart/merge-guest` | Customer | Merge guest cart lines after sign-in. |
| `POST/PATCH/DELETE` | `/cart/items...` | Customer | Add, update, or remove cart items. |
| `DELETE` | `/cart` | Customer | Clear the customer cart. |
| `GET/PATCH` | `/users/me` and `/users/me/dashboard` | Customer | Profile dashboard and account updates. |
| `POST` | `/users/me/phone/request` | Customer | Request profile-phone OTP. |
| `POST` | `/users/me/phone/verify` | Customer | Verify profile-phone OTP. |
| `GET/POST/PATCH/DELETE` | `/users/me/addresses...` | Customer | Manage saved addresses. |
| `GET/PUT/DELETE` | `/users/me/wishlist/...` | Customer | Read and manage wishlist entries. |
| `GET` | `/users/me/orders` | Customer | Retrieve customer order history. |
| `GET` | `/users/me/orders/:orderNumber` | Customer | Retrieve one customer order. |

### Checkout and Payments

| Method | Route | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/checkout/orders` | Customer | Create COD or Razorpay checkout order. |
| `POST` | `/checkout/orders/:orderNumber/verify` | Customer | Verify a Razorpay payment callback. |
| `POST` | `/checkout/orders/:orderNumber/cancel` | Customer | Cancel an eligible unpaid order. |
| `POST` | `/webhooks/razorpay` | Razorpay signature | Reconcile signed payment webhook events. |

### Admin

Admin routes require a valid access session with MongoDB role `admin`.

| Group | Examples |
| --- | --- |
| Identity | `GET /admin/me` |
| Products | `GET /admin/products`, `PATCH /admin/products/availability/all`, image uploads, and public product CRUD |
| Dashboard | `GET /admin/overview`, `GET /admin/analytics` |
| Orders | `GET /admin/orders`, `PATCH /admin/orders/:orderNumber/status` |
| Customers | `GET /admin/customers` |
| Categories/Brands | CRUD routes under `/admin/categories` and `/admin/brands` |
| Reviews/Coupons/Settings | CRUD and moderation routes under `/admin/reviews`, `/admin/coupons`, and `/admin/settings` |

For exact request bodies and controller validation, inspect the route and controller files under [server/src/routes/](server/src/routes/) and [server/src/controllers/](server/src/controllers/).

---

## Product and Inventory Behavior

- MongoDB is the live catalogue source of truth.
- Public active products are visible, not archived, and controlled by `isAvailable`.
- `isAvailable === true` is the purchase-eligibility rule used by the shared storefront logic and backend checks.
- A missing/null or `false` availability value should be treated as unavailable/admin review rather than inferred to be purchasable.
- Legacy stock fields are not allowed to override the explicit product-level availability rule in the shared boolean availability model.
- Product names, colors, sizes, images, and server-side prices come from the MongoDB product record.
- One Size selections can be selected automatically when configured by the product.
- Separate cart lines retain separate product ID, size, and color combinations.

---

## Screenshots

Existing screenshots are stored in [`docs/screenshots/`](docs/screenshots/):

- [`storefront-home.png`](docs/screenshots/storefront-home.png) — customer homepage preview
- [`admin-dashboard-demo.png`](docs/screenshots/admin-dashboard-demo.png) — admin dashboard preview

Recommended additional captures before final submission:

- Customer registration and login
- Email/phone OTP console demonstration
- Product catalogue and category browsing
- Quick View with selected color/size
- Product detail page
- Wishlist and cart
- Checkout with address and payment selection
- Customer order history/tracking
- Admin product/editor and inventory views
- Admin customer and order management

Keep screenshots free of real customer information, authorization tokens, payment credentials, and administrator secrets.

---

## Testing and Quality Assurance

### Backend

```powershell
cd server
npm test
```

The backend suite uses Node's built-in test runner and covers authentication validation, security middleware, product/cart/checkout logic, category, order retention, notifications, and review behavior.

### Customer Storefront

```powershell
cd client
npm run lint
npm test
npm run build
```

Available scripts:

- `npm run lint` — storefront lint
- `npm test` — storefront Node unit tests
- `npm run build` — Vite production build
- `npm run test:catalogue` — Playwright catalogue regression
- `npm run preview` — serve the production build locally

The Playwright configuration uses normal Chrome when installed at:

```text
C:\Program Files\Google\Chrome\Application\chrome.exe
```

Start the backend and storefront, then run the catalogue test:

```powershell
npm run test:catalogue
```

The browser suite reads active catalogue data from the real catalogue API and is designed to test Quick View/product identity, configured colors/sizes, availability, and Add to Cart behavior across the catalogue.

### Admin Dashboard

```powershell
cd admin
npm run lint
npm run build
```

### Verification Status

- Backend automated tests: verified in prior local runs.
- Storefront unit tests: verified in prior local runs.
- Storefront production build: verified in prior local runs.
- Admin production build: verified in prior local runs.
- Reported Quick View products: browser spot-tested.
- Full catalogue Playwright result: pending a completed retained end-to-end run on an authorized local environment.
- Razorpay live credentials and payment capture: not verified without provider credentials.
- SendGrid and Twilio live delivery: not verified without provider credentials.
- Production cookie behavior: verify against the exact deployed domains.

---

## Security

- Passwords are hashed using the project's existing bcrypt implementation.
- Access authentication uses signed JWTs with HTTP bearer handling.
- Refresh sessions use HttpOnly cookies.
- Customer registration/login, OTP, recovery, and session endpoints are rate-limited.
- Admin routes verify both authentication and MongoDB-backed `role === "admin"` authorization.
- JWT and OTP pepper values are independent secrets with startup minimum-length checks.
- CORS accepts configured exact origins rather than wildcards.
- Trusted-origin middleware protects sensitive refresh/logout operations.
- Helmet, request-body limits, MongoDB input sanitization, and cookie parsing are enabled.
- Product/cart/checkout validation belongs to the backend as well as the frontend.
- Razorpay callbacks verify signatures and webhook payloads are reconciled against signed raw webhook bodies.
- Frontend environment variables contain public API URLs only—never private provider secrets.

For production, rotate every previous/shared secret, use an HTTPS origin, configure exact CORS origins, and store environment values only in the hosting provider's secret manager.

---

## Deployment

### GitHub Pages Storefront

The repository includes `.github/workflows/deploy.yml`, which builds and publishes `client/dist` to GitHub Pages for pushes to `main`.

The live pages workflow requires a repository variable:

```text
Settings → Secrets and variables → Actions → Variables
Name: VITE_API_URL
Value: https://your-api.example.com/api/v1
```

The workflow rejects missing or non-HTTPS API values. It also uses `/clothing-ecommerce-website/` as the Vite base path. GitHub Pages hosts static files only; login, MongoDB carts, OTP, checkout, and administration require an independently deployed API.

### Customer/Admin Frontends on Vercel

Create separate Vercel projects with root directories `client` and `admin`. Both use Vite and include SPA rewrite configuration in their local `vercel.json` files.

Set each project's public API variable:

```text
VITE_API_URL=https://your-api.example.com/api/v1
```

### Express API on Render or a Node Host

Use Node.js 20+, run `npm ci`, and start with `npm start` from `server/`.

Production configuration should include:

- `NODE_ENV=production`
- `MONGODB_URI` pointing to a supported replica-set/Mongo-compatible deployment
- independent `JWT_SECRET` and `OTP_PEPPER`
- exact HTTPS customer/admin origins in `CLIENT_ORIGINS`
- `OTP_DELIVERY_MODE=console` removed or disabled
- configured Razorpay, SendGrid, and Twilio variables as required
- `TRUST_PROXY` matching the reverse proxy
- `REFRESH_COOKIE_SAME_SITE=none` only with secure cross-site cookies
- a persistent disk or external storage for uploaded product images

The health endpoint is `/api/v1/health`.

MongoDB Atlas/Render and other hosting names are supported by configuration, but no provider account is assumed to be currently deployed by this repository alone.

---

## Contribution

Contributions are welcome.

1. Fork the repository.
2. Create a focused feature or bug-fix branch.
3. Keep storefront, admin, and server changes separated when their behavior is independent.
4. Add or update tests alongside functional changes.
5. Run the relevant lint, test, and build commands before opening a pull request.
6. Do not commit `.env`, credentials, OTP codes, payment secrets, database dumps, customer records, or private uploads.

Please include reproduction steps, expected behavior, observed behavior, affected application(s), and relevant screenshots/logs in issues.

## License

No license file or SPDX license declaration is currently included in this repository. The project therefore has no specified open-source license. Add a license before permitting reuse or redistribution outside the owner's intended submission/portfolio context.

---

## Repository

- GitHub: [amreshchaurasiyatechedu/clothing-ecommerce-website](https://github.com/amreshchaurasiyatechedu/clothing-ecommerce-website)
- Storefront: `client/`
- Admin dashboard: `admin/`
- API: `server/`
