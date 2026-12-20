# Safarsetu — Online Travel Booking Platform

Original Indian OTA web application built in phases with React, Vite, Tailwind CSS, React Router, Zustand, Leaflet + OpenStreetMap, Express REST API, and a PostgreSQL relational schema.

## Completed Phases

### Phase 1: Home + Search UI
- Sticky header with Safarsetu branding, 6 travel modes, EN/HI toggle, multi-currency selector (INR default), dark mode toggle, My Trips, and Login/Sign Up modal
- Hero section with overlapping tabbed search widget (Flights One-way / Round-trip / Multi-city, Hotels, Holidays, Trains, Cabs, Bus)
- Live location/airport/station autocomplete and fare calendar date picker backed by Express REST API
- Hot Deals / Offers carousel with category filters and click-to-copy promo codes
- Popular Destinations, Curated Holiday Packages, Why Choose Safarsetu, Testimonials, App Download, and working Newsletter signup

### Phase 2: Listings & Detail Pages
- **Flight Search Results** (`/flights/search`, `/flights`): URL-synced search params, Modify Search bar, 7-day fare calendar strip highlighting lowest fare, left FilterPanel (mobile bottom-sheet) with debounced price slider, stops (non-stop/1/2+), airline checkboxes, departure & arrival time slots, refundable-only toggle, sort bar (Cheapest / Fastest / Earliest), expandable Flight Details (baggage, fare rules, layover, live tax breakup), skeletons, empty state, and pagination.
- **Hotel Listing** (`/hotels/search`, `/hotels`): Filters for price range, star rating, guest rating, amenities (Wi-Fi, Pool, Breakfast, Parking, AC), locality, free cancellation, and pay at hotel. Sort by Popularity, Price low-high/high-low, Top Rated. Toggle between List view and interactive **Leaflet + OpenStreetMap** Map view with price pins. Hotel cards include image sliders, ratings, strike-through discount pricing, and taxes note.
- **Hotel Detail** (`/hotels/:id`): Photo gallery with keyboard-accessible lightbox, sticky section nav & Select Room bar, Overview / Rooms (with meal plan toggles) / Amenities / Location (Leaflet map) / Reviews (5→1 rating breakdown + working Helpful vote) / Policies, and Similar Hotels carousel.
- **Holiday Packages** (`/holidays` and `/holidays/:id`): Listing page with budget, duration, region, theme (Honeymoon / Family / Adventure / Heritage / Wellness), and destination filters. Detail page with day-wise itinerary accordion, inclusions/exclusions, hotels covered, and validated enquiry/book form submitting to Express API.

### Phase 3: Booking, Payment & Confirmation Flow
- **Multi-step Checkout (`/book`)**: Progress bar across 4 steps — Review Itinerary, Traveller Details (dynamic forms, passport fields for international flights, contact validation, duplicate name check, saved traveller demo autofill, optional GSTIN), Add-ons (extra baggage, meals, interactive aircraft seat map, travel insurance, free-cancellation add-on; hotel breakfast, airport pickup, early check-in), and Payment.
- **Integer-Paise Price Engine (`src/utils/priceEngine.ts`)**: Single tested utility computing base fare, fare discount, add-ons, GST slabs (5% flights/packages, 12% hotels), convenience fee, coupon rules, wallet redemption cap, and total payable in integer paise. Includes sticky `PriceSummaryCard` and server price-change alert.
- **Mock Payment Gateway (`server/services/paymentGateway.ts`)**: Pluggable `PaymentGatewayAdapter` interface with UPI (ID + QR code), Card (Luhn, expiry, CVV validation — raw card details are never stored or sent to the server), Netbanking, Wallets, and Pay Later/EMI preview. Includes a 15-minute seat/room hold countdown timer, idempotency keys, test outcome switch (success / pending / failure), and retry / change method recovery.
- **Confirmation & E-Ticket (`/booking/:id/confirmation`)**: PNR & booking reference, status, real QR code, downloadable PDF e-ticket/voucher (`pdfkit` + `qrcode`), Nodemailer confirmation email (`jsonTransport` fallback) & SMS log service, `.ics` calendar export, Web Share / copy link, cancellation modal with refund preview, and live booking list in `/my-trips`.

### Phase 4: Authentication, Security & User Dashboard
- **Authentication Flows**: Login/Signup modal (`AuthPreviewModal`) and standalone routes (`/auth`, `/login`, `/signup`, `/reset-password`, `/verify-email`). Supports Email + Password (strength meter, show/hide toggle), Mobile + 6-digit OTP (5-min expiry, 30s resend cooldown, max 5 attempts), Forgot/Reset Password (time-limited single-use token), Email & Mobile verification, and Google OAuth 2.0 popup flow.
- **Guest-to-Account Linking**: Guest bookings placed with the same email or mobile attach automatically after verification.
- **Security Hardening**: `bcryptjs` password hashing, 15-min JWT access + 7-day rotating refresh cookies (`HttpOnly; Secure; SameSite=None`), refresh-token reuse revocation, IP rate limiting & temporary account lockout (5 failed logins → 10 min lockout), CSRF Origin / `X-Requested-With` protection, AES-256-GCM encryption at rest for saved traveller passport numbers (masked display), role-based access control (`USER` / `ADMIN`), ownership enforcement (`401`/`403` on cross-user booking access), and security audit logging.
- **9-Section User Dashboard (`/account`, `/account/:section`)**: Desktop sidebar (248px) + mobile bottom tab bar covering Overview, My Bookings (Upcoming/Completed/Cancelled tabs, type filter, booking ID search, pagination, View Details, Download Ticket, Cancel w/ refund preview, Modify date request, Rebook, Rate & Review), Profile & Security (verification, avatar upload ≤ 500 KB, password change, logout all devices, recent activity, JSON data export, Delete Account confirmation), Saved Travellers (CRUD + masked passport), Wallet & Rewards (balance, points, referral code copy, preview top-up, paginated ledger), Wishlist (price-drop indicator), Saved Payments (UPI & tokenized card references only), Preferences & Notifications (alert toggles, synced EN/HI & currency, inbox), and Help & Support (tickets + FAQs).

## Setup & Commands

```bash
npm install
npm run dev      # Starts Express + Vite dev server on http://localhost:3000
npm test         # Runs Phase 1, Phase 2, Phase 3, and Phase 4 unit + integration tests
npm run lint     # TypeScript type-check
npm run build    # Production Vite build
```

## Frontend Routes
- `/` — Home & Search Widget
- `/flights/search` (alias `/flights`) — Flight results with URL search params
- `/hotels/search` (alias `/hotels`) — Hotel listing & OpenStreetMap view
- `/hotels/:id` — Hotel detail, rooms, reviews & policies
- `/holidays` — Holiday packages listing
- `/holidays/:id` — Holiday package itinerary, enquiry form & direct booking
- `/book` — 4-step booking & payment checkout (`?type=flight|hotel|package&itemId=...`)
- `/booking/:id/confirmation` — Confirmation, QR e-ticket PDF, calendar `.ics`, cancellation preview
- `/trains`, `/cabs`, `/bus` — Inventory previews
- `/my-trips` — Live bookings, saved wishlist & recent searches
- `/auth`, `/login`, `/signup`, `/reset-password`, `/verify-email` — Standalone authentication pages
- `/account`, `/account/:section` — Protected 9-section user dashboard

## API Endpoints

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Health check and inventory counts (30 flights, 20 hotels, 12 packages) |
| GET | `/api/locations?q=&mode=` | Airport, city, and railway station autocomplete |
| GET | `/api/fare-calendar?from=&to=&month=` | Daily lowest fare estimates (validates `YYYY-MM`) |
| GET | `/api/offers?category=` | Active promo codes filtered by category |
| GET | `/api/flights?from=&to=&stops=&airline=&minPrice=&maxPrice=&depSlot=&arrSlot=&refundable=&sort=&page=&pageSize=` | Filter, sort, and paginate 30 seeded flights |
| GET | `/api/hotels?city=&locality=&stars=&minRating=&minPrice=&maxPrice=&amenities=&freeCancel=&payAtHotel=&sort=&page=&pageSize=` | Filter, sort, and paginate 20 enriched hotels |
| GET | `/api/hotels/:id` | Full hotel detail (rooms, meal plans, reviews, policies, similar hotels) |
| POST | `/api/hotels/:id/reviews/:reviewId/helpful` | Increment helpful vote on a hotel review |
| GET | `/api/packages?destination=&region=&duration=&theme=&maxPrice=&sort=&page=&pageSize=` | Filter, sort, and paginate 12 holiday packages |
| GET | `/api/packages/:id` | Full package detail (itinerary, inclusions, hotels covered, related) |
| POST | `/api/packages/:id/enquire` | Submit validated holiday enquiry |
| GET | `/api/coupons` | Active coupon rules (5 active seeded coupons + 1 expired filtered out) |
| GET | `/api/booking-addons` | Server-verified add-on catalog and demo wallet balance |
| GET | `/api/bookings?email=` | List bookings (optionally filtered by email) |
| POST | `/api/bookings` | Create pending booking with server-side price recomputation, seat hold & idempotency |
| GET | `/api/bookings/:id` | Fetch booking record and live refund preview (enforces ownership for user-owned bookings) |
| POST | `/api/bookings/:id/apply-coupon` | Re-validate coupon & wallet toggle server-side |
| POST | `/api/payments/initiate` | Create idempotent payment order via active gateway adapter |
| POST | `/api/payments/verify` | Verify payment signature, transition status, credit reward points, log confirmation email/SMS |
| GET | `/api/bookings/:id/ticket` | Stream downloadable PDF e-ticket / voucher with QR code |
| POST | `/api/bookings/:id/cancel` | Preview (`{ preview: true }`) or execute cancellation with refund calculation |
| GET | `/api/trains`, `/api/cabs`, `/api/buses` | Transit seed inventory |
| POST | `/api/newsletter` | Validate and store newsletter email signup |
| GET | `/sitemap.xml` | Dynamic XML sitemap |
| POST | `/api/auth/signup`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/logout-all` | Account registration, sign-in, single/all-device logout |
| POST | `/api/auth/refresh` | Rotate refresh token cookie (with reuse revocation) |
| GET | `/api/auth/me` | Return current authenticated user profile (`401` if signed out) |
| POST | `/api/auth/otp/send`, `/api/auth/otp/verify` | Mock SMS OTP login & mobile verification |
| POST | `/api/auth/verify-email`, `/api/auth/verify-email/resend` | Email verification link confirmation & resend |
| POST | `/api/auth/forgot-password`, `/api/auth/reset-password` | Single-use time-limited password reset flow |
| GET | `/api/auth/google/status`, `/api/auth/google/url`, `/auth/callback` | Google OAuth 2.0 popup initiation & CSRF-checked callback |
| GET / PUT / DELETE | `/api/users/me`, `/api/users/me/export`, `/api/users/me/avatar`, `/api/users/me/change-password` | Profile updates, avatar upload, JSON export, password change, soft-delete anonymization |
| GET / POST / PUT / DELETE | `/api/users/me/travellers` | Saved travellers CRUD with AES-256-GCM passport encryption |
| GET / POST | `/api/users/me/bookings`, `/api/users/me/bookings/:id/modify` | Paginated user bookings & date-change requests |
| GET / POST | `/api/users/me/wallet`, `/api/users/me/wallet/topup` | Wallet balance, reward points, referral code & transaction ledger |
| GET / POST / DELETE | `/api/users/me/wishlist`, `/api/users/me/payment-methods` | Saved wishlist & tokenized payment references (blocks raw card numbers/CVV) |
| GET / PUT / POST | `/api/users/me/preferences`, `/api/users/me/notifications`, `/api/users/me/audit-logs` | Alert preferences, inbox notifications & security audit preview |
| GET / POST | `/api/reviews`, `/api/support/tickets` | Trip reviews (+50 reward points) & support tickets |

## Database Schema Additions (Phases 3 & 4)
`db/schema.sql` includes:
- Phase 3: `coupons`, `booking_travellers`, `seat_holds` (`idx_seat_holds_active`), `idempotency_keys`, `bookings`, and `payments`.
- Phase 4: `users` role/verification/lockout extensions, `saved_travellers` (`passport_encrypted`, `passport_last4`), `sessions`, `otps`, `password_reset_tokens`, `wallets`, `saved_payment_methods`, `notifications`, `support_tickets`, and `audit_logs`.

## Google OAuth 2.0 Setup (Optional)
"Continue with Google" gracefully stays disabled with instructions until you configure OAuth credentials:
1. In **Google Cloud Console → APIs & Services → Credentials**, create an **OAuth 2.0 Client ID** (Web application).
2. Add these exact **Authorized Redirect URIs**:
   - Development: `https://ais-dev-5gbvx5rr677u5iq4mdydco-495488522721.asia-east1.run.app/auth/callback`
   - Shared / Preview: `https://ais-pre-5gbvx5rr677u5iq4mdydco-495488522721.asia-east1.run.app/auth/callback`
3. Set these environment variables (listed in `.env.example`):
   - `GOOGLE_CLIENT_ID=<your client id>`
   - `GOOGLE_CLIENT_SECRET=<your client secret>`
   - `JWT_ACCESS_SECRET=<32+ byte random string>`
   - `JWT_REFRESH_SECRET=<32+ byte random string>`
   - `DATA_ENCRYPTION_KEY=<32+ byte random string>`
   - `SMS_PROVIDER=mock` (replace with MSG91 / Twilio adapter when going live)

## Switching from Mock Gateway to Razorpay / Cashfree
1. Set environment variables in `.env` (placeholders listed in `.env.example`):
   - `PAYMENT_GATEWAY=razorpay` (or `cashfree`)
   - `PAYMENT_WEBHOOK_SECRET=<your webhook secret>`
   - `RAZORPAY_KEY_ID=<key id>` and `RAZORPAY_KEY_SECRET=<key secret>` (or Cashfree equivalents)
2. Implement `RazorpayGateway` / `CashfreeGateway` matching `PaymentGatewayAdapter` in `server/services/paymentGateway.ts`:
   - `initiateOrder`: Call the provider's server-side Orders API using integer paise (`amountPaise`).
   - `verifyPayment`: Verify the provider's HMAC-SHA256 webhook/callback signature server-side with `crypto.timingSafeEqual`.
3. Update `getPaymentGateway()` in `server/services/paymentGateway.ts` to return your live adapter when `process.env.PAYMENT_GATEWAY` is set.
4. For real confirmation emails, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` so `server/services/notifications.ts` switches from `jsonTransport` to live SMTP.

### Phase 5: Admin Panel (Back-Office Dashboard)
- **Access & RBAC (`/admin/login`, `/admin/*`)**: Lazy-loaded separate layout without public Header/Footer, optional RFC 6238 TOTP 2FA (QR code setup), 30-minute inactivity session timeout, Logout from all devices, and backend permission middleware across every `/api/admin/*` route for 5 roles: `SUPER_ADMIN`, `OPERATIONS`, `CONTENT_MANAGER`, `FINANCE`, and `SUPPORT_AGENT`.
- **Dashboard Home**: 6 KPI cards with period deltas, alerts strip, Today / 7D / 30D / Custom date range picker, 6 Recharts visualizations (revenue over time, bookings by type, top routes, top destinations, payment split, status funnel), and recent bookings table.
- **12 Back-Office Modules**: Flights (incl. CSV bulk upload with row-level error reporting), Hotels (drag-and-drop photo reorder, 2 MB image upload, rate calendar & blackout dates, publish/unpublish), Holidays (featured toggle & itinerary metadata), Bookings (timeline, status override w/ reason, resend ticket, manual refund, soft delete), Payments & Refunds (reconciliation, failed payments, refund approval queue), Users (block/unblock, audited wallet adjustments), Offers & Coupons (mirrors featured deals to `/api/offers`), Content CMS (banners, static pages w/ SEO fields, sanitized blog rich-text editor, FAQs, destinations), Reviews moderation + brand replies, Support Desk (assign, priority, SLA timer, internal notes, canned replies), Notifications (broadcast email/push/SMS, templates w/ `{{name}}` & `{{booking_id}}`), Reports (Sales, GST, Cancellations, Agents, Coupons in CSV/PDF + scheduled email configs), Settings & Team (taxes, fees, gateways, maintenance mode toggle, 2FA, team roles), and immutable Audit Logs (old vs new value diffs & IP).

## First Admin Setup (Zero Hardcoded Passwords)
Safarsetu does **not** ship with default hardcoded admin credentials:
1. **Interactive first-run setup (recommended)**: Start the app (`npm run dev`) and visit `/admin/login`. If no `SUPER_ADMIN` exists yet, the page displays a one-time setup form (`POST /api/admin/auth/bootstrap`) that locks permanently once claimed.
2. **Environment variables**: Set `ADMIN_SEED_EMAIL` and `ADMIN_SEED_PASSWORD` in `.env` (listed in `.env.example`) to provision the initial `SUPER_ADMIN` automatically on startup.
3. **CLI seed script (all 5 roles)**: Run `npm run seed:admin` to seed one account per role. Any missing password env var generates a cryptographically random one-time password printed once to stdout.

## Admin API Endpoints (`/api/admin/*`)
| Method | Path | Permission / Notes |
| --- | --- | --- |
| GET / POST | `/api/admin/auth/bootstrap-status`, `/api/admin/auth/bootstrap` | First-run `SUPER_ADMIN` claim (locked after first admin) |
| POST | `/api/admin/auth/login`, `/logout`, `/logout-all`, `/me` | Separate admin cookie (`ss_admin_token`), 30-min inactivity timeout |
| POST | `/api/admin/auth/2fa/setup`, `/enable`, `/disable` | Optional RFC 6238 TOTP QR setup & verification |
| GET | `/api/admin/dashboard/stats?range=&from=&to=` | KPIs, previous-period deltas, 6 chart datasets & alerts |
| POST | `/api/admin/uploads` | Image upload (`PNG`/`JPEG`/`WEBP`, magic-byte check, ≤ 2 MB) |
| GET / POST / PATCH | `/api/admin/team` | `admin_users:write` — manage admin roles & active status |
| CRUD + POST | `/api/admin/flights`, `/api/admin/flights/bulk-csv` | `flights:read/write` — flight inventory & CSV bulk upload |
| CRUD + POST | `/api/admin/hotels`, `/api/admin/hotels/:id/rates` | `hotels:read/write` — profile, photo reorder, rates & blackouts |
| CRUD | `/api/admin/packages` | `packages:read/write` — holiday packages & featured flag |
| GET / PATCH / POST / DELETE | `/api/admin/bookings`, `/:id/status`, `/:id/resend-ticket`, `/:id/refund` | `bookings:read/write` (`finance:write` for refunds) |
| GET / POST | `/api/admin/payments`, `/api/admin/refunds/:id/decision` | `finance:read/write` — reconciliation & refund queue |
| GET / POST / DELETE | `/api/admin/users`, `/:id/toggle-block`, `/:id/wallet` | `users:read/write` — block/unblock & audited wallet edits |
| GET / POST / DELETE | `/api/admin/offers`, `/api/admin/coupons` | `offers:read/write` — coupons & public carousel mirroring |
| GET / POST / PUT | `/api/admin/cms`, `/banners`, `/pages/:slug`, `/blog`, `/faqs` | `cms:read/write` — synced to `GET /api/public/site-config` |
| GET / PATCH | `/api/admin/reviews`, `/api/admin/reviews/:id` | `reviews:read/write` — moderation & official brand reply |
| GET / PATCH | `/api/admin/support`, `/api/admin/support/:id` | `support:read/write` — assign, SLA, notes, canned replies |
| GET / POST / PUT | `/api/admin/notifications`, `/broadcast`, `/templates/:id` | `notifications:read/write` — campaigns & templates |
| GET / PUT | `/api/admin/settings` | `settings:read/write` — GST, fees, gateways, maintenance mode |
| GET / POST | `/api/admin/reports/:type?format=json\|csv\|pdf`, `/schedules` | `reports:read` — CSV/PDF exports & scheduled emails |
| GET | `/api/admin/audit-logs` | `audit:read` — actor, IP, old vs new JSON diff |

## Database Schema & Storage Adapter Notes (Phase 5)
- `db/schema.sql` Section 11 adds: `roles`, `permissions`, `role_permissions`, `admin_users`, `admin_sessions`, `admin_audit_logs`, `banners`, `cms_pages`, `blog_posts`, `faqs`, `broadcasts`, `settings`, `inventory`, `rate_calendar`, `refund_requests`, `scheduled_reports`, and soft-delete/moderation columns.
- **Image Uploads**: `server/services/uploadAdapter.ts` defines a `StorageAdapter` interface defaulting to `LocalStorageAdapter` (`uploads/`, path-confined with `path.resolve`). To switch to S3/GCS, configure `STORAGE_ADAPTER=s3`, `S3_BUCKET`, and `S3_REGION` in `.env` and implement an S3 adapter matching `StorageAdapter`.

## Manual Test Checklist (Phases 3, 4 & 5)
### Phase 3
- [ ] **Happy path (success)**: Flight search → Book Now → fill travellers (try duplicate names to verify block) → pick seat + add-on → apply `SAFARFIRST` → pay via UPI with outcome `success` → verify PNR, QR code, PDF e-ticket download, `.ics` export, and entry in `/my-trips`.
- [ ] **Payment failure recovery**: Switch test gateway outcome to `failure` → submit payment → verify failure banner appears, click **Retry payment** or **Change method**.
- [ ] **Pending payment**: Switch outcome to `pending` → verify pending alert keeps booking in `PENDING` state without generating an e-ticket prematurely.
- [ ] **Session timeout**: Confirm the 15:00 countdown ticks down; once expired, `POST /api/payments/initiate` returns `410 HOLD_EXPIRED`.
- [ ] **Coupon edge cases**: Test `MONSOON24` (expired), `STAY20` on a flight (wrong type), `HOLIDAY4K` below minimum cart value, and `WELCOME500` on a second booking with the same email.

### Phase 4
- [ ] **Wrong password & account lockout**: Enter an incorrect password 5 times on `/login` → confirm the account locks for 10 minutes with a clear message.
- [ ] **OTP resend & expiry**: Request a mobile OTP → verify the 30-second resend timer blocks immediate resend, 5 wrong guesses lock the OTP, and expired OTPs fail.
- [ ] **Guest booking linking**: Book a trip as a guest → sign up with the same email → confirm email via the preview verification button → verify the guest trip appears in `/account/bookings`.
- [ ] **Cross-user access denied**: Open User A's `/booking/:id/confirmation` or call `GET /api/bookings/:id` while signed in as User B → confirm HTTP `403 Forbidden`.
- [ ] **Token refresh & logout**: Refresh `/account` to verify silent cookie refresh succeeds; click **Logout All Devices** → confirm `/api/auth/me` returns `401`.
- [ ] **Profile & data deletion**: Upload an avatar (≤ 500 KB), export JSON account data, save a traveller with passport (verify masked display), and confirm deleting an account requires typing `DELETE`.

### Phase 5
- [ ] **First-run claim & role restrictions**: Claim the first `SUPER_ADMIN` at `/admin/login`, create a `SUPPORT_AGENT`, sign in as that agent, and confirm Finance (`Payments & Refunds`), `Reports`, and `Settings & Team` are hidden and return `403` via API.
- [ ] **Bulk CSV flight upload errors**: Upload a CSV containing 1 valid flight and 2 malformed rows → verify valid row imports and both bad rows report exact row numbers and reasons.
- [ ] **Image upload limits**: Upload a valid PNG/JPEG ≤ 2 MB in Hotels → confirm it saves and reorders via drag-and-drop; try a renamed text file or file > 2 MB → confirm `400` rejection.
- [ ] **Refund queue & audit trail**: Process a refund request in Payments & Refunds → verify status transitions and inspect the matching `oldValue` vs `newValue` diff in Audit Logs.
- [ ] **Maintenance mode & public CMS sync**: Toggle maintenance mode in Settings → verify the amber banner appears on `/` while `/admin` stays accessible. Edit a static page or create a carousel coupon → verify updates appear immediately on public endpoints.
- [ ] **2FA TOTP**: Enable Authenticator App in Settings → scan QR code → sign out and sign back in → confirm the 6-digit TOTP prompt appears and rejects invalid codes.

## Phase 6: SEO, Performance, Security Hardening, Reliability & Deployment
- **SEO**: Server-side HTML meta / JSON-LD / `hreflang` (`en-IN` / `hi-IN`) injection (`server/services/seoRenderer.ts`), clean URLs (`/flights/delhi-to-mumbai`, `/hotels/goa`, `/hotels/goa/hotel-name-ht-001`), programmatic route/city landing pages, split XML sitemaps (`/sitemap.xml` index → `static`, `routes`, `hotels`, `packages`), `robots.txt` blocking private paths, `301` legacy redirects, and a semantic `404` page.
- **Performance**: Gzip/Brotli compression, Vite vendor chunk splitting (`react-vendor`, `charts-vendor`, `map-vendor`), SWR cache adapter (`server/services/cache.ts`), `Cache-Control` headers, and 11 composite PostgreSQL indexes in `db/schema.sql` Section 12.
- **Security & Privacy**: Helmet CSP/HSTS/Referrer-Policy headers, CORS allow-list, Zod request validation (`server/services/validation.ts`), search rate limiting, Dependabot (`.github/dependabot.yml`), DPDP/GDPR `CookieConsentBanner`, `/privacy`, and `/terms`.
- **Reliability & Ops**: React `ErrorBoundary`, Pino structured JSON logging with request IDs & PII redaction, Sentry capture hook, enriched `/api/health`, graceful `SIGTERM`/`SIGINT` shutdown, retry-with-timeout helper, `Dockerfile`, `docker-compose.yml`, GitHub Actions CI/CD (`.github/workflows/ci-cd.yml`), k6 load test (`loadtest/k6-search-booking.js`), and smoke test (`scripts/smoke-test.ts`).
- **Full Go-Live Package**: See [`docs/DEPLOYMENT_AND_GOLIVE.md`](./docs/DEPLOYMENT_AND_GOLIVE.md) for the architecture diagram, bundle analysis, OWASP Top 10 checklist, beginner deployment guide, incident runbook, admin guide, pre-launch checklist, and 30-day roadmap. API reference: [`docs/openapi.yaml`](./docs/openapi.yaml).

## Completed Project Phases (1–6)
1. **Home + search UI** (Completed)
2. **Listings & details** (Completed)
3. **Booking & payment flow** (Completed)
4. **Auth + dashboard** (Completed)
5. **Admin dashboard** (Completed)
6. **SEO, performance, security hardening & deployment** (Completed)
