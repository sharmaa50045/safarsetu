import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import cookieParser from 'cookie-parser';
import express from 'express';
import { EXTRA_HOTELS, enrichHotel, enrichPackage } from '../server/data/hotelEnrichments.ts';
import { SEED_FLIGHTS } from '../server/data/seedFlights.ts';
import { SEED_HOTELS } from '../server/data/seedHotels.ts';
import { SEED_PACKAGES } from '../server/data/seedPackages.ts';
import { createAdminRouter } from '../server/routes/adminRoutes.ts';
import {
  adminOffersList,
  adminsMap,
  getPublicSiteConfig,
} from '../server/services/adminStore.ts';
import { generateTotpCode, generateTotpSecret, verifyTotpCode } from '../server/services/totp.ts';
import type { BookingRecord } from '../src/types/booking.ts';
import { hasAdminPermission } from '../src/utils/adminPermissions.ts';
import {
  aggregateAgentPerformance,
  aggregateCancellationReport,
  aggregateCouponUsage,
  aggregateGstReport,
  aggregateSalesReport,
  calcDeltaPct,
  sanitizeCsvCell,
  toCsvString,
} from '../src/utils/adminReports.ts';

function extractCookies(res: Response): string {
  const getSetCookie = (res.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
  const raw = typeof getSetCookie === 'function' ? getSetCookie.call(res.headers) : [res.headers.get('set-cookie') || ''];
  return raw
    .filter(Boolean)
    .map((c) => c.split(';')[0])
    .join('; ');
}

function makeSampleBooking(overrides: Partial<BookingRecord> = {}): BookingRecord {
  const now = new Date().toISOString();
  return {
    id: 'bk-test-1',
    pnr: 'SF1234',
    type: 'flight',
    status: 'CONFIRMED',
    createdAt: now,
    updatedAt: now,
    holdExpiresAt: Date.now() + 900_000,
    walletRequested: false,
    snapshot: {
      itemId: 'fl-1',
      title: 'DEL → BOM',
      subtitle: 'IndiGo 6E-201',
      travelDate: '2026-12-25',
      refundable: true,
      policiesSummary: 'Standard airline rules',
      unitBasePriceInr: 5000,
      travellerCount: 1,
    },
    travellers: [],
    contact: { email: 'guest@example.com', countryCode: '+91', phone: '9876543210' },
    addOns: [],
    seats: [],
    pricing: {
      baseFarePaise: 500000,
      fareTypeDiscountPaise: 0,
      subtotalPaise: 500000,
      addOnsPaise: 50000,
      taxesPaise: 27500,
      convenienceFeePaise: 19900,
      couponCode: 'SAFARFIRST',
      couponDiscountPaise: 50000,
      walletRedeemedPaise: 0,
      totalPayablePaise: 547400,
    },
    ...overrides,
  };
}

describe('Phase 5 Unit Tests — RBAC, TOTP, Reports & CSV Safety', () => {
  it('enforces granular role permissions accurately across all 5 roles', () => {
    assert.equal(hasAdminPermission('SUPER_ADMIN', 'admin_users:write'), true);
    assert.equal(hasAdminPermission('SUPER_ADMIN', 'finance:write'), true);

    assert.equal(hasAdminPermission('OPERATIONS', 'flights:write'), true);
    assert.equal(hasAdminPermission('OPERATIONS', 'finance:write'), false);

    assert.equal(hasAdminPermission('CONTENT_MANAGER', 'cms:write'), true);
    assert.equal(hasAdminPermission('CONTENT_MANAGER', 'bookings:write'), false);

    assert.equal(hasAdminPermission('FINANCE', 'finance:read'), true);
    assert.equal(hasAdminPermission('FINANCE', 'finance:write'), true);
    assert.equal(hasAdminPermission('FINANCE', 'cms:write'), false);

    assert.equal(hasAdminPermission('SUPPORT_AGENT', 'support:write'), true);
    assert.equal(hasAdminPermission('SUPPORT_AGENT', 'finance:read'), false);
    assert.equal(hasAdminPermission('SUPPORT_AGENT', 'settings:read'), false);
    assert.equal(hasAdminPermission('SUPPORT_AGENT', 'reports:read'), false);
  });

  it('generates and verifies RFC 6238 TOTP codes with window tolerance', () => {
    const secret = generateTotpSecret();
    const now = 1_760_000_000_000;
    const code = generateTotpCode(secret, now);
    assert.match(code, /^\d{6}$/);
    assert.equal(verifyTotpCode(secret, code, now), true);
    assert.equal(verifyTotpCode(secret, code, now + 29_000), true);
    assert.equal(verifyTotpCode(secret, code, now + 120_000), false);
    assert.equal(verifyTotpCode(secret, '000000' === code ? '111111' : '000000', now), false);
  });

  it('aggregates sales, GST, cancellation, coupon, and agent reports accurately', () => {
    const confirmed = makeSampleBooking();
    const cancelled = makeSampleBooking({
      id: 'bk-test-2',
      pnr: 'SF5678',
      status: 'CANCELLED',
      pricing: { ...confirmed.pricing, couponCode: undefined, couponDiscountPaise: 0 },
      cancellation: {
        cancelledAt: new Date().toISOString(),
        reason: 'Plan changed',
        cancellationFeePaise: 50000,
        refundAmountPaise: 497400,
      },
    });

    assert.equal(calcDeltaPct(120, 100), 20);
    assert.equal(calcDeltaPct(50, 0), 100);

    const sales = aggregateSalesReport([confirmed, cancelled]);
    assert.equal(sales.length, 1);
    assert.equal(sales[0].bookings, 2);

    const gst = aggregateGstReport([confirmed, cancelled]);
    const flightGst = gst.find((g) => g.category === 'flight')!;
    assert.equal(flightGst.totalGstPaise, 27500);
    assert.equal(flightGst.cgstPaise + flightGst.sgstPaise, 27500);

    const canc = aggregateCancellationReport([confirmed, cancelled]);
    assert.equal(canc.length, 1);
    assert.equal(canc[0].refundPaise, 497400);

    const coupons = aggregateCouponUsage([confirmed, cancelled]);
    assert.equal(coupons[0].code, 'SAFARFIRST');
    assert.equal(coupons[0].uses, 1);

    const agents = aggregateAgentPerformance([
      { assignedTo: 'agent@example.com', status: 'RESOLVED' },
      { assignedTo: 'agent@example.com', status: 'OPEN' },
    ]);
    assert.equal(agents[0].resolutionRatePct, 50);
  });

  it('neutralizes CSV formula injection payloads', () => {
    assert.equal(sanitizeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
    assert.equal(sanitizeCsvCell('+cmd'), "'+cmd");
    assert.equal(sanitizeCsvCell('-1+2'), "'-1+2");
    assert.equal(sanitizeCsvCell('@evil'), "'@evil");
    const csv = toCsvString(['Name', 'Formula'], [['Alice', '=1+1']]);
    assert.ok(csv.includes("'=1+1"));
  });
});

describe('Phase 5 Integration Tests — RBAC Enforcement, CMS Sync, Audit Logs & Uploads', () => {
  let server: http.Server;
  let baseUrl = '';
  let superCookie = '';
  let supportCookie = '';

  const flights = [...SEED_FLIGHTS];
  const hotels = [...SEED_HOTELS, ...EXTRA_HOTELS].map((h, i) => enrichHotel(h, i));
  const packages = SEED_PACKAGES.map((p) => enrichPackage(p));

  before(async () => {
    adminsMap.clear();
    const app = express();
    app.use(express.json({ limit: '4mb' }));
    app.use(cookieParser());

    app.get('/api/public/site-config', (_req, res) => {
      res.json({ ok: true, ...getPublicSiteConfig() });
    });
    app.get('/api/offers', (_req, res) => {
      res.json({ ok: true, offers: adminOffersList });
    });
    app.use('/api', createAdminRouter({ flights, hotels, packages }));

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('bootstraps first SUPER_ADMIN and locks subsequent bootstrap calls (409)', async () => {
    const first = await fetch(`${baseUrl}/api/admin/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Safarsetu' },
      body: JSON.stringify({
        fullName: 'Root Admin',
        email: 'root@safarsetu.test',
        password: 'StrongPassword!2026',
      }),
    });
    assert.equal(first.status, 201);
    superCookie = extractCookies(first);
    assert.ok(superCookie.includes('ss_admin_token='));

    const second = await fetch(`${baseUrl}/api/admin/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Safarsetu' },
      body: JSON.stringify({
        fullName: 'Attacker',
        email: 'attacker@safarsetu.test',
        password: 'StrongPassword!2026',
      }),
    });
    assert.equal(second.status, 409);
  });

  it('blocks SUPPORT_AGENT from Finance, Settings, and Reports APIs (403)', async () => {
    const createRes = await fetch(`${baseUrl}/api/admin/team`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Safarsetu', Cookie: superCookie },
      body: JSON.stringify({
        fullName: 'Desk Agent',
        email: 'support@safarsetu.test',
        role: 'SUPPORT_AGENT',
        password: 'AgentPassword!2026',
      }),
    });
    assert.equal(createRes.status, 201);

    const loginRes = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Safarsetu' },
      body: JSON.stringify({
        email: 'support@safarsetu.test',
        password: 'AgentPassword!2026',
      }),
    });
    assert.equal(loginRes.status, 200);
    supportCookie = extractCookies(loginRes);

    const paymentsRes = await fetch(`${baseUrl}/api/admin/payments`, { headers: { Cookie: supportCookie } });
    assert.equal(paymentsRes.status, 403);

    const settingsRes = await fetch(`${baseUrl}/api/admin/settings`, { headers: { Cookie: supportCookie } });
    assert.equal(settingsRes.status, 403);

    const reportsRes = await fetch(`${baseUrl}/api/admin/reports/sales`, { headers: { Cookie: supportCookie } });
    assert.equal(reportsRes.status, 403);

    // Allowed module succeeds
    const supportRes = await fetch(`${baseUrl}/api/admin/support`, { headers: { Cookie: supportCookie } });
    assert.equal(supportRes.status, 200);
  });

  it('reflects CMS edits & carousel coupons immediately on public endpoints and logs audit diffs', async () => {
    const updatedTitle = 'About Safarsetu Updated QA';
    const cmsRes = await fetch(`${baseUrl}/api/admin/cms/pages/about`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Safarsetu', Cookie: superCookie },
      body: JSON.stringify({
        title: updatedTitle,
        body: 'Transparent Indian travel bookings built with trust.',
        seoTitle: 'About Safarsetu',
        seoDescription: 'Updated SEO copy',
        status: 'published',
      }),
    });
    assert.equal(cmsRes.status, 200);

    const couponRes = await fetch(`${baseUrl}/api/admin/coupons`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Safarsetu', Cookie: superCookie },
      body: JSON.stringify({
        code: 'QAADMIN25',
        title: 'QA Carousel Deal',
        description: 'Testing live offer sync',
        type: 'flat',
        value: 500,
        minCartPaise: 100000,
        applicableTo: 'all',
        expiresAt: '2026-12-31',
        perUserLimit: 2,
        showInCarousel: true,
      }),
    });
    assert.equal(couponRes.status, 201);

    const publicCfg = await (await fetch(`${baseUrl}/api/public/site-config`)).json();
    const aboutPage = publicCfg.cmsPages.find((p: { slug: string; title: string }) => p.slug === 'about');
    assert.ok(aboutPage);
    assert.equal(aboutPage.title, updatedTitle);

    const publicOffers = await (await fetch(`${baseUrl}/api/offers`)).json();
    assert.ok(publicOffers.offers.some((o: { code: string }) => o.code === 'QAADMIN25'));

    const auditJson = await (await fetch(`${baseUrl}/api/admin/audit-logs`, { headers: { Cookie: superCookie } })).json();
    const cmsAudit = auditJson.items.find((a: { action: string; entityId: string }) => a.action === 'CMS_PAGE_SAVED' && a.entityId === 'about');
    assert.ok(cmsAudit);
    assert.ok(cmsAudit.newValue);
    assert.equal(cmsAudit.newValue.title, updatedTitle);
  });

  it('rejects non-image uploads and oversized payloads with 400', async () => {
    const fakeRes = await fetch(`${baseUrl}/api/admin/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Safarsetu', Cookie: superCookie },
      body: JSON.stringify({
        dataUrl: `data:image/png;base64,${Buffer.from('not-a-real-png').toString('base64')}`,
      }),
    });
    assert.equal(fakeRes.status, 400);

    const bigBuffer = Buffer.alloc(2 * 1024 * 1024 + 50, 0x89);
    const bigRes = await fetch(`${baseUrl}/api/admin/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Safarsetu', Cookie: superCookie },
      body: JSON.stringify({
        dataUrl: `data:image/png;base64,${bigBuffer.toString('base64')}`,
      }),
    });
    assert.equal(bigRes.status, 400);
  });

  it('reports row-level errors in flight bulk CSV uploads while creating valid rows', async () => {
    const csvText = [
      'airline,flightNumber,fromCode,toCode,priceInr,seatsLeft',
      'IndiGo,6E-999,DEL,BLR,4899,45',
      'BadRow,MissingColumns',
      'AirIndia,AI-101,DX,BOM,-500,10',
    ].join('\n');

    const res = await fetch(`${baseUrl}/api/admin/flights/bulk-csv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Safarsetu', Cookie: superCookie },
      body: JSON.stringify({ csvText }),
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.createdCount, 1);
    assert.equal(json.errors.length, 2);
    assert.equal(json.errors[0].row, 3);
    assert.equal(json.errors[1].row, 4);
  });
});
