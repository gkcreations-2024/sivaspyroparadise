# Siva's Pyro Paradise — Code Audit & Stabilization Report

**Audit Date:** 2026-12-23  
**Scope:** `frontend/sivapyroparadise/`, `backend/`, `api/`, `package.json`, MongoDB Atlas, Netlify & Hostinger deployment readiness.

---

## 1. Complete List of Detected Bugs & Security Issues
1. **Exposed Admin Password in Public HTML (`frontend/sivapyroparadise/admin.html`)**: Default admin username and password (`sivapyro2026`) were rendered directly in `.login-hint` on the public login page.
2. **Unclosed `@media` Block in Home Stylesheet (`frontend/sivapyroparadise/assets/css/styles.css`)**: An unclosed `@media screen and (max-width: 768px)` block caused `.home-carousel-section` and desktop footer/layout rules to be ignored on desktop viewports.
3. **Missing Home Carousel Script & Styling (`frontend/sivapyroparadise/assets/js/home-carousel.js`)**: `index.html` referenced `home-carousel.js`, which was missing, leaving `#homeProductTrack` empty.
4. **Hero Image Cropping & Carousel Button Alignment (`styles.css`)**: `.ban2 img { height: 100%; object-fit: cover; }` cropped the hero logo; `.collections` row-flex layout placed "View Full Catalog & Order Now" beside the carousel instead of below it.
5. **Broken `is-loading` & Search Filtering on Order Now (`storefront-sync.js`, `ordernow.html`)**: `renderAtlasProducts()` never removed `is-loading` from `#productTable`, causing `filterOrderCatalog()` to return early and leave `#orderSearchCount` stuck on `"Loading crackers..."`. Also `filterOrderCatalog()` queried non-existent `.category-carousel-row` elements.
6. **Missing Loading Skeleton CSS & Error/Empty State Handling (`ordernow.css`, `storefront-sync.js`)**: `.catalog-skeleton-grid` / `.skeleton-card` lacked CSS, and failed/empty `/api/storefront` responses left the skeleton stuck forever.
7. **Stale Browser/CDN Caching on Storefront API (`backend/routes/api.js`, `storefront-sync.js`)**: `GET /api/storefront` lacked `Cache-Control: no-store` headers.
8. **Duplicated `API_BASE` Configuration**: `API_BASE` was hardcoded independently across 6 frontend files (`admin.js`, `home-carousel.js`, `news-ticker.js`, `storefront-sync.js`, `cartsum.html`, `orderedsuccessfully.html`).
9. **Silent Error Swallowing in News Ticker & Home Carousel (`news-ticker.js`, `home-carousel.js`)**: Network/HTTP errors were silently swallowed without diagnostic warnings.
10. **No Brute-Force Rate Limiting on Admin Login (`backend/routes/api.js`)**: `POST /api/admin/login` allowed unlimited login attempts.
11. **Weak Input Validation & Missing Global JSON Error Handler (`backend/app.js`, `backend/routes/api.js`)**: `POST /api/newsletter` did not validate email format, `POST /api/enquiries` did not validate 10-digit phone format, `PUT /api/admin/credentials` allowed 4-character passwords, and `backend/app.js` lacked a global JSON error handler for malformed JSON or CORS rejections.
12. **Missing Order Terms & Conditions Acceptance Gate**: `index.html` and `ordernow.html` referenced missing `order-terms.css` / `order-terms.js`, and neither `cartsum.html` nor `POST /api/orders` enforced/stored `termsAccepted` + `termsAcceptedAt`.

---

## 2. Complete List of Fixed Bugs
- Removed exposed admin password from `admin.html`.
- Fixed unclosed `@media` brace balance in `styles.css`, fixed `.ban2 img.hero-brand-img` aspect ratio, and fixed `.collections.home-carousel-section` vertical stacking.
- Created `home-carousel.js` and `order-terms.css` / `order-terms.js` (10 policies, expandable accordion, mandatory acceptance gate).
- Fixed `storefront-sync.js` and `ordernow.html` so `is-loading` is cleared, search/category filters work on `tr.product-card`, duplicate requests are ignored via `activeRequestId`, and errors/empty catalogs render `.catalog-status-row` with Retry.
- Added `Cache-Control: no-store, no-cache, must-revalidate, proxy-revalidate` to `GET /api/storefront`.
- Centralized `API_BASE` in `assets/js/api-config.js` and wired it into `index.html`, `ordernow.html`, `cartsum.html`, `admin.html`, `orderedsuccessfully.html`, `home-carousel.js`, `news-ticker.js`, `storefront-sync.js`, and `admin.js`.
- Added diagnostic `console.warn` logging and `cache: "no-store"` in `news-ticker.js` and `home-carousel.js`.
- Added `checkLoginRateLimit` (10 attempts / 15 min / IP) on `POST /api/admin/login`.
- Strengthened validation on `POST /api/enquiries`, `POST /api/newsletter`, `PUT /api/admin/credentials`, and `POST /api/orders` (`termsAccepted === true`).
- Added configurable `CORS_ORIGIN` and global JSON error handler in `backend/app.js`.
- Added production warning in `backend/utils/auth.js` when `ADMIN_TOKEN_SECRET` is unset.

---

## 3. Files Modified
- `backend/app.js`
- `backend/models/Order.js`
- `backend/routes/api.js`
- `backend/utils/auth.js`
- `backend/.env.example`
- `package.json`
- `frontend/sivapyroparadise/index.html`
- `frontend/sivapyroparadise/ordernow.html`
- `frontend/sivapyroparadise/cartsum.html`
- `frontend/sivapyroparadise/orderedsuccessfully.html`
- `frontend/sivapyroparadise/payment.html`
- `frontend/sivapyroparadise/admin.html`
- `frontend/sivapyroparadise/script.js`
- `frontend/sivapyroparadise/assets/css/styles.css`
- `frontend/sivapyroparadise/assets/css/ordernow.css`
- `frontend/sivapyroparadise/assets/js/storefront-sync.js`
- `frontend/sivapyroparadise/assets/js/news-ticker.js`
- `frontend/sivapyroparadise/assets/js/admin.js`

## 4. Files Added
- `frontend/sivapyroparadise/assets/js/api-config.js`
- `frontend/sivapyroparadise/assets/js/home-carousel.js`
- `frontend/sivapyroparadise/assets/js/order-terms.js`
- `frontend/sivapyroparadise/assets/css/order-terms.css`
- `frontend/sivapyroparadise/assets/img/hero-logo.jpg`
- `frontend/sivapyroparadise/_redirects`
- `netlify.toml`
- `backend/tests/smoke.test.js`
- `CODE_AUDIT_REPORT.md`

## 5. Files Removed
- None removed from tracked source. (Removed the `<div class="ban2">` Diwali promo block from `index.html` and the QR/UPI ID card from `payment.html` per user request.)

---

## 6. API Endpoint Inventory (`backend/routes/api.js`, mounted at `/api`)

| Method | Endpoint | Purpose | Auth |
|---|---|---|---|
| `GET` | `/api/health` | Server & MongoDB connection health | Public |
| `GET` | `/api/storefront` | Active categories, types, visible products, offer, news (`no-store`) | Public |
| `GET` | `/api/news/public` | Active news ticker items | Public |
| `POST` | `/api/orders` | Create customer order (server-side price calc + `termsAccepted` required) | Public |
| `GET` | `/api/orders/track/:orderNumber` | Track order by `orderNumber` + `mobile` query param | Public (mobile-verified) |
| `POST` | `/api/enquiries` | Submit contact/cart enquiry (10-digit phone required) | Public |
| `POST` | `/api/newsletter` | Subscribe email (validated format, duplicate check) | Public |
| `POST` | `/api/admin/login` | Admin login (rate-limited: 10 req / 15 min / IP) | Public |
| `PUT` | `/api/admin/credentials` | Update admin username/password | Admin Bearer |
| `GET` | `/api/orders` | List all orders | Admin Bearer |
| `POST` | `/api/orders/manual` | Create manual order | Admin Bearer |
| `PATCH` | `/api/orders/:orderNumber` | Update order status / payment status / note | Admin Bearer |
| `DELETE` | `/api/orders/:orderNumber` | Delete single order | Admin Bearer |
| `DELETE` | `/api/orders` | Clear all orders | Admin Bearer |
| `GET/POST/PUT/DELETE` | `/api/categories` (`/:id`) | Manage categories | Admin Bearer |
| `GET/POST/PUT/DELETE` | `/api/types` (`/:id`) | Manage cracker types | Admin Bearer |
| `GET/POST/PUT/DELETE` | `/api/products` (`/:id`) | Manage products (duplicate code check) | Admin Bearer |
| `GET/DELETE` | `/api/enquiries` (`/:id`) | View / delete enquiries | Admin Bearer |
| `GET/DELETE` | `/api/newsletter` (`/:id`) | View / delete subscribers | Admin Bearer |
| `GET/PUT` | `/api/offers` | Get / update storewide discount & banner | Admin Bearer |
| `GET/POST/PUT/DELETE` | `/api/news` (`/:id`) | Manage news ticker items | Admin Bearer |
| `POST` | `/api/admin/reset-seed` | Reset catalog to seed | Admin Bearer |
| `GET` | `/api/admin/backup` | Export full JSON backup | Admin Bearer |

---

## 7. Database Issues & Fixes
- Added `termsAccepted` (`Boolean`, required) and `termsAcceptedAt` (`Date`) to `backend/models/Order.js` to persist customer terms acceptance with each order.
- Verified `Product` queries on `/api/storefront` filter `visible: { $ne: false }` and `Order` creation recalculates line totals server-side from database product prices.

## 8. Security Issues & Fixes
- Removed plaintext default password display from `admin.html`.
- Added IP-based rate limiting on `POST /api/admin/login`.
- Strengthened password minimum length (6 chars) on `PUT /api/admin/credentials`.
- Added configurable `CORS_ORIGIN` allowlist and global JSON error handler in `backend/app.js`.
- Added production warning when `ADMIN_TOKEN_SECRET` is unset in `backend/utils/auth.js`.
- **Action Required Before Production:** Change the default `ADMIN_PASS` (`sivapyro2026`) via the Admin Panel or environment variables, and set a strong random `ADMIN_TOKEN_SECRET` in Hostinger.

---

## 9. Testing Results
- **HTML Local Asset & Link Check:** Passed — 0 missing local assets or broken relative links across all HTML pages.
- **JavaScript Syntax Check (`node -c`):** Passed — 25/25 JS files passed with 0 errors.
- **CSS Brace Balance Check:** Passed — all CSS files in `frontend/sivapyroparadise/assets/css/` have balanced `{}` braces.
- **Backend Smoke Tests (`npm test` -> `node backend/tests/smoke.test.js`):** Passed — 7/7 tests passed against live MongoDB Atlas (`/api/health`, `/api/storefront` + `no-store` header, `/api/news/public`, `/api/products` 401 guard, `/api/orders` terms validation, `/api/newsletter` email validation, malformed JSON 400 handler).

## 10. Remaining Issues / External Dependencies
- **Hostinger Backend URL Needed:** `frontend/sivapyroparadise/_redirects` has the `/api/*` proxy rule commented out because the live Hostinger backend domain is not yet provisioned. Once Hostinger is deployed, uncomment that line with the real domain.
- **Live Browser Responsive / Admin E2E Click-Through:** Static checks and backend API integration tests were executed; visual inspection across physical mobile/tablet viewports should be performed after deploying to Netlify + Hostinger.

---

## 11. Required Environment Variables
For **Hostinger (Backend)**:
- `MONGODB_URI` *(required)* — MongoDB Atlas connection string
- `PORT` *(optional, defaults to `5501`)*
- `CORS_ORIGIN` *(recommended, e.g. `https://sivaspyro.netlify.app`)*
- `ADMIN_USER` *(recommended)*
- `ADMIN_PASS` *(recommended — rotate away from default)*
- `ADMIN_TOKEN_SECRET` *(required in production — strong random secret)*
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` *(optional, for order emails)*

For **Netlify (Frontend)**:
- No environment variables required.

---

## 12. Local Development Instructions
1. Ensure `backend/.env` has `MONGODB_URI` set (see `backend/.env.example`).
2. Install dependencies: `npm install` (and `npm --prefix backend install` if running `backend/` standalone).
3. Start server: `npm start` (serves frontend + `/api/*` at `http://localhost:5501`).
4. Run smoke tests: `npm test`.

## 13. Netlify Deployment Preparation
- `netlify.toml` sets `publish = "frontend/sivapyroparadise"`.
- `frontend/sivapyroparadise/_redirects` is ready; uncomment and replace `YOUR-HOSTINGER-BACKEND-DOMAIN` with your live Hostinger backend domain.

## 14. Hostinger Deployment Preparation
- Root `package.json` specifies `"start": "node backend/server.js"` and `"engines": { "node": ">=18.0.0" }`.
- `backend/server.js` binds to `process.env.PORT || 5501`.
- Ensure MongoDB Atlas Network Access allows your Hostinger server IP.
