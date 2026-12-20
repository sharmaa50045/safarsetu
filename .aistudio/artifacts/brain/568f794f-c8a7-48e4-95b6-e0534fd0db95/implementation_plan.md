# Safarsetu — Phase 4: Authentication, User Account & Dashboard

Add full account security, guest-to-account booking linking, and a responsive 9-section member dashboard while keeping all Phase 1–3 search, detail, and checkout flows intact.

## User Review & Critical Decisions

> [!IMPORTANT]
> Because the clarifying questions were skipped, this plan uses the recommended defaults below so you can test every flow immediately in preview without external credentials. Let me know if you want to change any choice before I build.

- **Data storage (default)**: Extend the existing Express server-side runtime store and update the PostgreSQL relational schema SQL file to keep setup zero-friction and consistent with Phases 1–3.
- **Google Sign-In (default)**: Build the full popup-based OAuth 2.0 backend and frontend flow (`APP_URL` redirect URI, browser-bound CSRF state, same-origin `postMessage`), remaining gracefully disabled with exact setup steps in the UI and README until Google client credentials are provided.
- **Verification & OTP delivery (default)**: Mock email and SMS services that log messages on the server and show a clearly labeled preview helper notice in development mode so OTPs, verification links, and password reset tokens can be tested end-to-end immediately.
- **Account deletion (default)**: Offer a one-click JSON data export followed by soft-deletion and personal-data anonymization so historical booking ledgers stay consistent.

---

## 1. Overview & Core Concept

- **What It Does**: Adds complete user authentication (email + password, mobile + 6-digit OTP, and Google OAuth 2.0 structure) alongside a personal **Account Dashboard** (`/account`) where travellers manage bookings, travellers, wallet balance, rewards, wishlists, saved payment methods, preferences, and support tickets.
- **Target Audience**: Returning Safarsetu travellers checking tickets, redeeming rewards, reusing saved passport profiles at checkout, and guest buyers upgrading to a verified account.
- **Key Value**: Seamless continuity—signing in via modal never loses a user's place, expired sessions trigger silent refresh without wiping form drafts, and guest bookings made with the same email or mobile automatically attach to the account once verified.

---

## 2. User Experience & Visual Design

### Key User Flows
1. **Signup & Verification**: User opens the Sign In / Sign Up modal (or standalone `/auth` page), fills name, email, mobile, and password (live strength meter + show/hide toggle), submits, and verifies email/mobile via token link or 6-digit OTP. Verified email/mobile triggers automatic linking of matching guest bookings.
2. **Sign In & Recovery**: Supports Email + Password (with lockout feedback after repeated failures), Mobile + OTP (5-minute expiry, 30-second resend cooldown, max 5 attempts), Google OAuth popup (when configured), and Forgot/Reset Password with a single-use time-limited token. Successful login returns the user to the exact page or action they came from.
3. **Header Avatar & Session Continuity**: Logged-in users see an avatar menu with **My Trips**, **Wallet**, **Profile**, and **Logout**. A silent refresh keeps sessions alive; if a refresh token genuinely expires, a non-destructive re-auth modal preserves any in-progress checkout or profile form state.
4. **Account Dashboard (`/account`)**: Clean workspace with a 248px desktop sidebar (converting into a compact bottom tab bar on mobile) and nine sections:
   - **Overview**: Greeting, upcoming trip highlight card, quick stats (total trips, wallet balance, reward points), and recommended offers.
   - **My Bookings**: Tabs (`Upcoming` / `Completed` / `Cancelled`), type filter (`Flight` / `Hotel` / `Package`), booking ID search, paginated cards with status labels and actions (**View Details**, **Download Ticket**, **Cancel** with refund preview + reason selector, **Modify** date-change request, **Rebook**, and **Rate & Review** for completed trips).
   - **Profile**: Personal details, change password, email/mobile update with re-verification, avatar photo upload (validated image type/size, cropped client-side preview), and **Delete Account** with JSON data export + confirmation step.
   - **Saved Travellers**: Add, edit, and delete travellers (including passport details stored encrypted at rest and masked on display); directly powers autofill during `/book` checkout.
   - **Wallet & Rewards**: Balance, paginated transaction history, mock **Add Money** action, reward-points earning/redemption rules, and copyable referral code.
   - **Wishlist**: Saved hotels, packages, and routes with price-drop indicators and quick booking links.
   - **Payment Methods**: Saved UPI IDs and tokenized cards displaying last 4 digits only (raw card numbers are never collected or stored).
   - **Notifications & Preferences**: Booking alert toggles, promotional offer opt-in, email/SMS switches, language (`EN`/`HI`), and preferred currency synced with the global store.
   - **Help & Support**: Raise a support ticket linked to an optional booking, track ticket statuses, and browse expandable FAQs.

### Visual Identity & Theme
- **Aesthetic Direction**: Calm, single-elevation utility workspace matching Safarsetu's existing light/dark theme—crisp hairline borders, generous breathing room, and zero nested card clutter.
- **Color Palette**: Existing brand tokens (`#0B3B70` deep indigo, `#EA580C` / accent saffron CTAs, `#F6F8FC` / `#0B1220` canvas, `#FFFFFF` / `#101B31` surfaces). Semantic status tones only for data state: emerald (confirmed/verified), amber (pending/modify requested), rose (cancelled/error).
- **Typography & Numerals**: `Plus Jakarta Sans` headings, `DM Sans` body copy (13px–14px scannable density), and `JetBrains Mono` with `tabular-nums` for booking IDs, PNRs, wallet amounts, reward points, timestamps, and OTP timers.
- **Interactive Feedback**: Skeleton placeholders matching row geometry, helpful empty states with clear next actions, inline field validation, keyboard-accessible dialogs and tab navigation, and toast feedback for every mutation.

---

## 3. Key Product Decisions & Trade-Offs

- **Modal + Standalone Auth Route**
  - *Chosen Approach*: Shared auth form engine rendered inside both the global modal and a dedicated `/auth` page (`/login`, `/signup`, `/reset-password` aliases).
  - *Why*: Users browsing results or midway through checkout keep their scroll position, while deep links (password reset, email verification, guarded route redirects) have clean bookmarkable URLs.
  - *Alternatives Considered*: Page-only redirects (disrupts booking flow) or modal-only (breaks email verification and reset links).
- **Cookie-Based JWT Access + Rotating Refresh Tokens**
  - *Chosen Approach*: 15-minute signed JWT access token plus 7-day rotating refresh token stored in `HttpOnly; Secure; SameSite=None` cookies (with reverse-proxy trust for the preview iframe), paired with exact-origin CSRF verification on state-changing requests.
  - *Why*: Keeps tokens unreachable from client-side scripts while supporting "Logout from all devices" via server-side session revocation and immediate reuse detection.
  - *Alternatives Considered*: `localStorage` JWTs (exposed to script injection and harder to revoke globally).
- **Native Password Hashing & Passport Encryption**
  - *Chosen Approach*: Server-side `bcrypt` (or Node `scrypt` fallback if needed—using `bcryptjs`/`argon2` or built-in `crypto.scryptSync` with per-user random salt) for passwords, and **AES-256-GCM** encryption at rest for saved traveller passport numbers with masked display values returned to the browser.
  - *Why*: Zero hardcoded keys (`crypto.randomBytes(32)` ephemeral fallback when env secrets are unset) and strong protection for sensitive identity documents.
- **Pluggable Notification & OAuth Adapters**
  - *Chosen Approach*: Reuse the existing Nodemailer email/SMS service layer for OTPs, verification tokens, and reset links; implement standard server-side Google OAuth 2.0 popup routes gated on `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
  - *Why*: Full real-world architecture ready to flip live by adding environment secrets, while remaining smoothly testable out of the box.

---

## 4. Technical Architecture & Data Strategy

### Architecture & Component Diagram

```text
┌──────────────────────────────────────────────────────────────────────────┐
│                        Browser Client (React SPA)                        │
│  ┌────────────────┐  ┌───────────────────┐  ┌─────────────────────────┐  │
│  │ Auth Store     │  │ Header Avatar     │  │ Protected /account      │  │
│  │ (Silent Refresh│  │ Menu & Redirect   │  │ Dashboard (9 Sections)  │  │
│  │  & Draft Guard)│  │ Handler           │  │ Sidebar / Bottom Tabs   │  │
│  └───────┬────────┘  └─────────┬─────────┘  └────────────┬────────────┘  │
│          │   Credentials + X-Requested-With / Origin     │               │
│          ▼                                               ▼               │
│  ┌────────────────────────────────────────────────────────────────────┐  │
│  │ Shared API Client (auto 401 -> /auth/refresh -> retry once)        │  │
│  └─────────────────────────────────┬──────────────────────────────────┘  │
└────────────────────────────────────┼─────────────────────────────────────┘
                                     ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                    Express REST API (trust proxy = 1)                    │
│  ┌────────────────────┐  ┌────────────────────┐  ┌────────────────────┐  │
│  │ Security Layer     │  │ Auth & OAuth       │  │ User & Account     │  │
│  │ Rate Limit, Lockout│  │ Signup/Login/OTP   │  │ Profile, Travellers│  │
│  │ Origin CSRF, RBAC, │  │ Refresh Rotation,  │  │ Bookings, Wallet,  │  │
│  │ Input Sanitization │  │ Reset, Google Popup│  │ Wishlist, Reviews, │  │
│  │ & Audit Logger     │  │ & Guest Linking    │  │ Support Tickets    │  │
│  └─────────┬──────────┘  └─────────┬──────────┘  └─────────┬──────────┘  │
│            └───────────────────────┼───────────────────────┘             │
│                                    ▼                                     │
│  ┌────────────────────────────────────────────────────────────────────┐  │
│  │ Server Runtime Store (mirrors PostgreSQL schema SQL)               │  │
│  │ Users · Sessions · OTPs · Reset Tokens · Travellers (AES-256-GCM)  │  │
│  │ Wallets & Txns · Wishlists · Reviews · Saved Methods · Tickets     │  │
│  │ Notifications · Audit Logs  ◄── links guest bookings on verify     │  │
│  └────────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────┘
```

### Security Safeguards (Built-In)
- **Strict Ownership & Role Enforcement**: Every `/api/users/me/*` and booking mutation verifies the authenticated user's session and checks resource ownership (or `ADMIN` role), denying access to another user's bookings, travellers, or tickets with `403`.
- **Credential & Session Protection**: Passwords are salted and hashed server-side; JWTs sit in `HttpOnly; Secure; SameSite=None` cookies with refresh-token rotation and replay revocation; all state-changing cookie routes enforce same-origin checks alongside `X-Requested-With` CSRF protection; repeated failed logins trigger rate limiting and temporary account lockout.
- **PII & Audit Hygiene**: Saved passport numbers are encrypted at rest with AES-256-GCM and masked in API responses; raw card details are never accepted or stored; login attempts, password resets, verifications, deletions, and role-sensitive actions are recorded in the server audit log; secrets stay strictly in server `process.env` with placeholders in `.env.example`.

### Data Model & Key Entities
- **PostgreSQL schema additions** (mirrored in server runtime memory): `users` (role `USER`/`ADMIN`, verified flags for email/mobile, soft-delete marker, avatar URL, preferences, referral code, failed login counter & lockout timestamp), `sessions` (refresh token hash, device label, IP/user-agent summary, expiry, revoked flag), `otps` (mobile/email target, hashed 6-digit code, purpose, expiry, attempts, resend-after), `password_reset_tokens` (single-use hashed token, expiry), `saved_travellers` (encrypted passport blob + masked tail), `wallets`, `wallet_transactions`, `wishlists` (with snapshot price for price-drop detection), `saved_payment_methods` (UPI ID or tokenized card last-4 + brand + expiry only), `reviews`, `notifications`, `support_tickets`, and `audit_logs`.

### API Endpoints & Error Contract
- Consistent JSON error format: `{ ok: false, error: { code, message, fieldErrors? }, message }`.
- Pagination (`page`, `pageSize`, `total`, `totalPages`) on bookings, wallet transactions, wishlist items, reviews, notifications, and support tickets.
- **Auth**: `POST /api/auth/signup`, `/login`, `/otp/send`, `/otp/verify`, `/verify-email`, `/verify-mobile`, `/logout`, `/logout-all`, `/refresh`, `/forgot-password`, `/reset-password`, `GET /api/auth/google/url`, `GET /auth/callback` (and `/auth/callback/`), `GET /api/auth/me`.
- **Account**: `GET/PUT /api/users/me`, `POST /api/users/me/change-password`, `POST /api/users/me/avatar`, `GET /api/users/me/export`, `DELETE /api/users/me`, CRUD `/api/users/me/travellers`, `GET /api/users/me/bookings` (plus modify-date request), `GET /api/users/me/wallet` & `POST /api/users/me/wallet/topup`, CRUD `/api/users/me/wishlist`, CRUD `/api/users/me/payment-methods`, `GET/PUT /api/users/me/preferences` & `/notifications`, `POST /api/reviews`, `GET/POST /api/support/tickets`.

### Interactive Component & State Mapping
- **Auth Store**: Holds current user summary (never raw passwords/tokens), modal open state + return path, silent refresh promise deduplication (prevents parallel refresh races), and session-expiry recovery trigger that re-opens the login modal while keeping form state intact.
- **Checkout Integration**: On `/book`, authenticated users automatically pull their saved travellers into the autofill selector; completing verification links any matching guest bookings from earlier sessions into `GET /api/users/me/bookings`.
- **Dashboard Section Routing**: Synced via `/account/:section` (or query tab fallback) so reloading or bookmarking `/account/wallet`, `/account/bookings`, or `/account/travellers` opens the right view immediately.

### Verification Plan
- **Unit tests**: Password strength & hashing rules, OTP expiry / 30s resend / 5-attempt cap, JWT access verification & refresh rotation/reuse rejection, AES-256-GCM passport round-trip, and `USER`/`ADMIN` role guard middleware.
- **Integration test**: Full HTTP flow covering `signup → verify email → login → view linked guest booking → cancel with refund preview → cross-user access denied (403) → logout`.
- **Manual QA checklist** (delivered in `README.md`): Wrong password + lockout trigger, expired OTP & max attempts, expired access token silent refresh, denied access to another user's booking, Google OAuth setup steps with exact runtime callback URLs, and email/SMS provider configuration.
- **Phase Gate**: Stop after Phase 4 verification and deliverables, then ask for confirmation before starting **Phase 5 (Admin panel)**.
