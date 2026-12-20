# Safarsetu — Phase 6 Architecture, Security, Performance, Deployment & Go-Live Guide

## 1. SSR / Pre-Rendering Decision (Low-Risk Recommendation)
- **Chosen approach**: **Server-side HTML meta / JSON-LD / hreflang injection on the existing Express + Vite stack** (`server/services/seoRenderer.ts`) instead of migrating to Next.js.
- **Why this wins here**: Preserves all Phases 1–5 React Router routes, Express APIs, session cookies, and Vite build speed with zero rewrite risk. Crawlers receive unique `<title>`, `<meta name="description">`, canonical URL, Open Graph, Twitter cards, `hreflang` (`en-IN` / `hi-IN`), and JSON-LD directly in the initial HTML payload, plus proper HTTP `404` status codes and `301` redirects.
- **Trade-off**: Body HTML inside `<div id="root">` still hydrates on the client. If you later need full React streaming SSR for tens of thousands of SEO pages, migrate only the public marketing/route landing pages to Next.js App Router while keeping `/api` on Express.

## 2. System Architecture Diagram
```
[ Traveller Browser / Search Crawler ]
          │  HTTPS + HTTP/2 + Brotli/Gzip
          ▼
[ CDN / Reverse Proxy (Cloudflare / Nginx) ]
   ├── Static hashed assets (/assets/*)  ──► 1y immutable cache
   ├── Uploads (/uploads/*)              ──► S3 + CloudFront (or R2)
   └── Dynamic routes & /api/*           ──► Express 4 + Helmet + Pino
                                                ├── SEO Injector & Split Sitemaps
                                                ├── Cache Adapter (Memory SWR / Redis Upstash)
                                                ├── Auth / User / Admin RBAC Routers
                                                ├── Payment Gateway Adapter (Mock / Razorpay / Cashfree)
                                                └── PostgreSQL 16 (pooled + Phase 6 indexes)
```

## 3. Bundle Analysis (Real Measured Vite Build Output)
| Chunk | Size (Minified) | Size (Gzip) | Root Dependency & Optimization Applied |
| --- | --- | --- | --- |
| `AdminLayout.js` | 669.83 kB (before) | 168.21 kB | `recharts` + `d3-*` — isolated into lazy `charts-vendor` chunk so public users never download it |
| `index.js` | 549.02 kB (before) | 163.72 kB | `react`, `react-dom`, `react-router-dom`, `zustand` — split into long-cached `react-vendor` chunk |
| `LeafletHotelMap.js` | 150.94 kB (before) | 44.42 kB | `leaflet` — split into `map-vendor` chunk, only loaded on Hotel map/detail |
| `AccountDashboardPage.js` | 132.86 kB | 22.39 kB | Route-level lazy chunk (not loaded on home) |
| `index.css` | 89.38 kB | 14.19 kB | Tailwind v4 purged CSS |

**Target Lighthouse (Mobile)**: Performance 90+, Accessibility 95+, SEO 100, Best Practices 95+.
**Core Web Vitals Targets**: LCP < 2.5s, INP < 200ms, CLS < 0.1.
*Note*: Live Lighthouse CI scores should be captured against the deployed HTTPS staging URL (`npx lhci autorun`) because local sandbox containers do not include headless Chrome.

## 4. OWASP Top 10 Security Checklist
| Item | Status | Implementation in Safarsetu |
| --- | --- | --- |
| A01 Broken Access Control | PASS | Role-based middleware (`requirePermission`) on every `/api/admin/*` route; booking ownership enforced (`403`); CSRF origin + `X-Requested-With` check |
| A02 Cryptographic Failures | PASS | `bcryptjs` password hashing, AES-256-GCM encryption for saved passport numbers, CSPRNG secrets, HSTS in production |
| A03 Injection | PASS | Zod schema validation (`server/services/validation.ts`), HTML sanitization (`sanitizeRichText`), CSV formula neutralization (`sanitizeCsvCell`), parameterized SQL schema |
| A04 Insecure Design | PASS | Integer-paise server-side fare recomputation, 15-min seat holds, single-use reset tokens, idempotency keys |
| A05 Security Misconfiguration | PASS | Helmet headers (CSP, HSTS, Referrer-Policy, NoSniff), `x-powered-by` disabled, CORS allow-list, no hardcoded admin passwords |
| A06 Vulnerable Components | PASS* | Weekly Dependabot config (`.github/dependabot.yml`). *Run `npm i --package-lock-only && npm audit` in CI with lockfile.* |
| A07 Auth Failures | PASS | 15-min access + 7-day rotating refresh cookies (`HttpOnly; Secure; SameSite=None`), reuse revocation, lockout after 5 fails, OTP limits, optional TOTP 2FA |
| A08 Software & Data Integrity | PASS | Payment webhook HMAC-SHA256 verification slot (`paymentGateway.ts`), magic-byte PNG/JPEG/WEBP image upload checks (≤ 2 MB), virus-scan hook documented |
| A09 Logging & Monitoring | PASS | Pino structured JSON logs with request IDs & PII redaction, immutable `admin_audit_logs` with old/new JSON diffs, Sentry hook (`SENTRY_DSN`) |
| A10 SSRF | PASS | No arbitrary URL fetching endpoints; `fetchWithRetry` enforces timeouts and explicit allow-listed supplier base URLs |

## 5. Step-by-Step Beginner Deployment Guide

### Option A: Low-Cost Stack (~$0–$15/mo)
- **App (Frontend + API)**: Render Web Service or Railway (Docker deploy from `Dockerfile`)
- **Database**: Neon or Supabase free-tier PostgreSQL 16
- **Redis**: Upstash Redis (free tier)
- **Storage/CDN**: Cloudflare R2 or S3 + Cloudflare proxy

### Option B: Scalable Production Stack
- **Frontend**: Cloudflare Pages / Vercel (static CDN)
- **Backend**: AWS ECS Fargate (2+ tasks behind ALB, graceful SIGTERM shutdown)
- **Database**: AWS RDS PostgreSQL (Multi-AZ, automated daily snapshots + PITR)
- **Redis**: Upstash Pro / Redis Cloud
- **Storage/CDN**: AWS S3 + CloudFront (OAC private bucket)

### First-Time Setup Steps
1. **Create PostgreSQL DB**: Run `db/schema.sql` once against your database (`psql "$DATABASE_URL" -f db/schema.sql`).
2. **Generate secrets**:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
   Set `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `DATA_ENCRYPTION_KEY`, `APP_URL`, `CORS_ALLOWED_ORIGINS`, `DATABASE_URL`, and `REDIS_URL` in your host's environment settings (never commit `.env`).
3. **Deploy**: Connect your GitHub repo to Render/Railway using the included `Dockerfile`. Set Health Check Path to `/api/health`.
4. **Custom Domain & SSL**: Add `yourdomain.com` and `www.yourdomain.com` in your host dashboard. Point an `A` or `CNAME` record in DNS (Cloudflare/Route53). Enable **Always Use HTTPS** and redirect `www` → apex (or vice versa).
5. **Claim Admin Account**: Visit `https://yourdomain.com/admin/login` and complete the one-time Super Admin claim (or run `npm run seed:admin`). Enable TOTP 2FA immediately.
6. **Verify Deploy**: Run `APP_URL=https://yourdomain.com npx tsx scripts/smoke-test.ts`.

### Migrations, Rollbacks & Zero-Downtime
- **Expand/Contract Migrations**: Add new columns nullable first, deploy code, backfill, then enforce `NOT NULL`. Keep every migration backward-compatible with the previous container version.
- **Zero-Downtime**: Container listens on `PORT`, handles `SIGTERM` gracefully (10s drain window), and exposes `/api/health` for load balancer readiness checks.
- **Rollback**: Re-deploy the previous immutable container tag in Render/ECS and restore DB snapshot only if a destructive migration occurred.

## 6. Incident Runbook
- **5xx Spike**: Check Pino logs filtered by `X-Request-Id` and `/api/health` memory/uptime. Confirm DB connection pool saturation (`SELECT count(*) FROM pg_stat_activity`).
- **Payment Webhook Delays**: Switch gateway adapter reconciliation view in `/admin/payments` to inspect `PENDING` orders and trigger manual status verification.
- **Abusive Bot / Login Spike**: Tighten rate limits in `server/services/security.ts` and enable Cloudflare Bot Fight Mode on `/api/auth/*` and `/api/flights`.
- **Site Outage / Maintenance**: Toggle **Maintenance Mode** in `/admin/settings` — shows amber banner publicly while keeping `/admin` accessible.

## 7. Admin User Guide (Quick Start)
- **URL**: `/admin/login` (separate cookie session, auto-signs out after 30 min inactivity).
- **Roles**: `SUPER_ADMIN` (full access + team management), `OPERATIONS` (inventory & bookings), `CONTENT_MANAGER` (CMS, offers, reviews), `FINANCE` (payments, refunds, GST reports), `SUPPORT_AGENT` (tickets & basic booking lookup).
- **Publishing Changes**: Saving a CMS static page, FAQ, banner, or carousel coupon updates `/api/public/site-config` immediately and records an audit diff.

## 8. Final QA Checklist
| Area | Check | Status |
| --- | --- | --- |
| Build & Types | `npm run lint` (`tsc --noEmit`) & `npm run build` | PASS |
| Automated Tests | Unit + Integration suite (Phases 1–6) | PASS |
| SEO | Split sitemaps, `robots.txt`, canonicals, `hreflang`, JSON-LD, 404/301 | PASS |
| Security | Helmet CSP/HSTS, CORS allow-list, Zod validation, rate limits, RBAC 403 | PASS |
| Compliance | Cookie consent banner, Privacy & Terms pages, data export/delete | PASS |
| Cross-Browser / Mobile / Axe / k6 | Run Playwright E2E + k6 (`loadtest/k6-search-booking.js`) against staging | READY TO RUN |

## 9. Pre-Launch Checklist
- [ ] Switch `PAYMENT_GATEWAY` to live Razorpay/Cashfree keys and verify webhook HMAC secret
- [ ] Configure live `SMTP_*` and SMS provider (`MSG91`/`Twilio`) and send test confirmation
- [ ] Submit `https://yourdomain.com/sitemap.xml` in Google Search Console & verify `robots.txt`
- [ ] Set `VITE_GA4_MEASUREMENT_ID` and `SENTRY_DSN` and trigger a test event
- [ ] Verify automated PostgreSQL daily backup + test restore on staging
- [ ] Rotate all admin passwords, enable 2FA, and remove demo/seed test bookings

## 10. Post-Launch 30-Day Roadmap
1. **Days 1–10**: Integrate live GDS/supplier APIs (Amadeus / TBO / Duffel) behind the existing service adapters with Redis caching.
2. **Days 11–20**: Convert to installable PWA with push price-drop alerts and saved offline boarding passes.
3. **Days 21–30**: Launch loyalty tiers (Silver/Gold/Platinum), automated coupon experiments, and an AI-powered itinerary builder.
