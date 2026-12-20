import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';
import cookieParser from 'cookie-parser';
import express from 'express';
import { EXTRA_HOTELS, enrichHotel, enrichPackage } from '../server/data/hotelEnrichments.ts';
import { SEED_FLIGHTS } from '../server/data/seedFlights.ts';
import { SEED_HOTELS } from '../server/data/seedHotels.ts';
import { SEED_PACKAGES } from '../server/data/seedPackages.ts';
import { attachOptionalAuth, createAuthRouter } from '../server/routes/authRoutes.ts';
import { createBookingRouter } from '../server/routes/bookingRoutes.ts';
import { createUserRouter } from '../server/routes/userRoutes.ts';
import { issueOtp, OTP_EXPIRY_MS, OTP_MAX_ATTEMPTS, verifyOtpRecord } from '../server/services/authStore.ts';
import {
  decryptSensitiveField,
  encryptSensitiveField,
  maskPassport,
  requireRole,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from '../server/services/security.ts';
import { evaluatePasswordStrength, hasRequiredRole } from '../src/utils/authValidation.ts';

function parseCookies(setCookieHeaders: string[], jar: Map<string, string>) {
  for (const raw of setCookieHeaders) {
    const firstPart = raw.split(';')[0];
    const idx = firstPart.indexOf('=');
    if (idx === -1) continue;
    const name = firstPart.slice(0, idx).trim();
    const val = firstPart.slice(idx + 1).trim();
    if (!val || /max-age=0/i.test(raw)) {
      jar.delete(name);
    } else {
      jar.set(name, val);
    }
  }
}

function cookieHeader(jar: Map<string, string>): string {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

function getSetCookies(res: Response): string[] {
  const hdrs = res.headers as unknown as { getSetCookie?: () => string[] };
  if (typeof hdrs.getSetCookie === 'function') return hdrs.getSetCookie();
  const single = res.headers.get('set-cookie');
  return single ? [single] : [];
}

describe('Phase 4 auth validation, OTP, JWT, encryption & RBAC unit tests', () => {
  it('evaluates password strength accurately', () => {
    const weak = evaluatePasswordStrength('abc');
    assert.ok(weak.score <= 1);

    const medium = evaluatePasswordStrength('Abcd1234');
    assert.ok(medium.score >= 3);

    const strong = evaluatePasswordStrength('Safar@2026Strong!');
    assert.equal(strong.score, 4);
    assert.equal(strong.label, 'Very strong');
  });

  it('enforces OTP resend cooldown, expiry, and 5-attempt lockout', () => {
    const target = '+919999000111';
    const t0 = 1_700_000_000_000;
    const first = issueOtp({ target, channel: 'sms', purpose: 'login', now: t0 });
    assert.equal(first.ok, true);
    if (!first.ok) return;

    // Resend blocked within 30s
    const tooSoon = issueOtp({ target, channel: 'sms', purpose: 'login', now: t0 + 10_000 });
    assert.equal(tooSoon.ok, false);
    if (!tooSoon.ok) assert.ok(tooSoon.retryAfterSec >= 1);

    // Expired OTP rejected
    const expired = verifyOtpRecord({
      target,
      purpose: 'login',
      code: first.otpCode,
      now: t0 + OTP_EXPIRY_MS + 1000,
    });
    assert.equal(expired.valid, false);
    assert.equal(expired.code, 'EXPIRED');

    // Wrong attempts lock after OTP_MAX_ATTEMPTS
    const target2 = '+919999000222';
    const issued2 = issueOtp({ target: target2, channel: 'sms', purpose: 'login', now: t0 });
    assert.equal(issued2.ok, true);
    if (!issued2.ok) return;

    for (let i = 0; i < OTP_MAX_ATTEMPTS; i++) {
      const wrong = verifyOtpRecord({
        target: target2,
        purpose: 'login',
        code: '000000' === issued2.otpCode ? '111111' : '000000',
        now: t0 + 1000,
      });
      assert.equal(wrong.valid, false);
      if (i === OTP_MAX_ATTEMPTS - 1) assert.equal(wrong.code, 'MAX_ATTEMPTS');
    }

    // Even correct code is blocked after max attempts
    const blocked = verifyOtpRecord({
      target: target2,
      purpose: 'login',
      code: issued2.otpCode,
      now: t0 + 2000,
    });
    assert.equal(blocked.valid, false);
    assert.equal(blocked.code, 'MAX_ATTEMPTS');
  });

  it('signs and verifies access and refresh tokens separately', () => {
    const access = signAccessToken({ sub: 'u1', role: 'USER', email: 'u1@example.com', sid: 's1' });
    const refresh = signRefreshToken({ sub: 'u1', sid: 's1', jti: 'j1' });

    const decodedAccess = verifyAccessToken(access);
    assert.equal(decodedAccess?.sub, 'u1');
    assert.equal(decodedAccess?.role, 'USER');
    assert.equal(verifyRefreshToken(access), null);

    const decodedRefresh = verifyRefreshToken(refresh);
    assert.equal(decodedRefresh?.sid, 's1');
    assert.equal(decodedRefresh?.jti, 'j1');
    assert.equal(verifyAccessToken(refresh), null);
  });

  it('encrypts and decrypts passport numbers with AES-256-GCM and masks display values', () => {
    const raw = 'M4829104';
    const blob = encryptSensitiveField(raw);
    assert.notEqual(blob, raw);
    assert.equal(blob.split('.').length, 3);
    assert.equal(decryptSensitiveField(blob), raw);
    assert.equal(maskPassport(raw), '••••••9104');
  });

  it('enforces role hierarchy via hasRequiredRole and requireRole middleware', () => {
    assert.equal(hasRequiredRole('USER', ['USER']), true);
    assert.equal(hasRequiredRole('USER', ['ADMIN']), false);
    assert.equal(hasRequiredRole('ADMIN', ['USER', 'ADMIN']), true);

    const guard = requireRole(['ADMIN']);
    let statusSent = 0;
    let nextCalled = false;
    const mockRes = {
      status(code: number) {
        statusSent = code;
        return this;
      },
      json() {
        return this;
      },
    } as unknown as express.Response;

    guard({ authUser: { sub: 'u1', role: 'USER' } } as unknown as express.Request, mockRes, () => {
      nextCalled = true;
    });
    assert.equal(statusSent, 403);
    assert.equal(nextCalled, false);

    statusSent = 0;
    guard({ authUser: { sub: 'a1', role: 'ADMIN' } } as unknown as express.Request, mockRes, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    assert.equal(statusSent, 0);
  });
});

describe('Phase 4 end-to-end auth, guest linking, refresh rotation & access control', () => {
  it('links guest booking after email verification, rotates refresh tokens, blocks cross-user access (403), cancels & logs out', async () => {
    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    const hotels = [...SEED_HOTELS, ...EXTRA_HOTELS].map((h, i) => enrichHotel(h, i));
    const packages = SEED_PACKAGES.map(enrichPackage);
    app.use('/api', createAuthRouter());
    app.use('/api', createUserRouter());
    app.use('/api', attachOptionalAuth, createBookingRouter({ flights: SEED_FLIGHTS, hotels, packages }));

    const server = app.listen(0);
    const port = (server.address() as AddressInfo).port;
    const base = `http://127.0.0.1:${port}/api`;
    const csrf = { 'Content-Type': 'application/json', 'X-Requested-With': 'Safarsetu' };

    try {
      const flight = SEED_FLIGHTS[0];
      const travelDate = new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10);
      const guestEmail = `guest.${Date.now()}@safarsetu.test`;

      // 1. Create guest booking (no auth cookies)
      const guestRes = await fetch(`${base}/bookings`, {
        method: 'POST',
        headers: csrf,
        body: JSON.stringify({
          idempotencyKey: `p4_guest_${Date.now()}`,
          type: 'flight',
          itemId: flight.id,
          travelDate,
          cabinClass: 'economy',
          fareType: 'regular',
          contact: { email: guestEmail, countryCode: '+91', phone: '9876501234' },
          travellers: [
            { type: 'adult', title: 'Ms', firstName: 'Ananya', lastName: 'Rao', gender: 'female', dateOfBirth: '1994-03-10', nationality: 'Indian' },
          ],
        }),
      });
      assert.equal(guestRes.status, 201);
      const guestData = (await guestRes.json()) as { booking: { id: string } };
      const bookingId = guestData.booking.id;

      // 2. Sign up with same email
      const jarA = new Map<string, string>();
      const signupRes = await fetch(`${base}/auth/signup`, {
        method: 'POST',
        headers: csrf,
        body: JSON.stringify({
          fullName: 'Ananya Rao',
          email: guestEmail,
          phone: '9876501234',
          password: 'SafarUser@2026!',
        }),
      });
      assert.equal(signupRes.status, 201);
      parseCookies(getSetCookies(signupRes), jarA);
      const signupBody = (await signupRes.json()) as {
        user: { id: string; emailVerified: boolean };
        previewHints?: { emailVerifyToken?: string };
      };
      assert.equal(signupBody.user.emailVerified, false);
      const verifyToken = signupBody.previewHints?.emailVerifyToken;
      assert.ok(verifyToken, 'Expected preview email verification token');

      // 3. Verify email → guest booking links to User A
      const verifyRes = await fetch(`${base}/auth/verify-email`, {
        method: 'POST',
        headers: csrf,
        body: JSON.stringify({ token: verifyToken }),
      });
      assert.equal(verifyRes.status, 200);
      const verifyBody = (await verifyRes.json()) as { linkedGuestBookings?: number; user: { emailVerified: boolean } };
      assert.equal(verifyBody.user.emailVerified, true);
      assert.ok((verifyBody.linkedGuestBookings ?? 0) >= 1, 'Guest booking should attach on email verify');

      // 4. Refresh token rotates and rejects reused old token
      const oldRefresh = jarA.get('ss_refresh_token');
      assert.ok(oldRefresh);
      const refreshRes = await fetch(`${base}/auth/refresh`, {
        method: 'POST',
        headers: { ...csrf, Cookie: cookieHeader(jarA) },
      });
      assert.equal(refreshRes.status, 200);
      parseCookies(getSetCookies(refreshRes), jarA);
      const newRefresh = jarA.get('ss_refresh_token');
      assert.ok(newRefresh && newRefresh !== oldRefresh, 'Refresh token should rotate');

      const reuseRes = await fetch(`${base}/auth/refresh`, {
        method: 'POST',
        headers: { ...csrf, Cookie: `ss_refresh_token=${oldRefresh}` },
      });
      assert.equal(reuseRes.status, 401, 'Reused refresh token must be rejected');

      // 5. Log in again as User A and view linked booking
      const loginRes = await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: csrf,
        body: JSON.stringify({ email: guestEmail, password: 'SafarUser@2026!' }),
      });
      assert.equal(loginRes.status, 200);
      parseCookies(getSetCookies(loginRes), jarA);

      const listRes = await fetch(`${base}/users/me/bookings?tab=upcoming`, {
        headers: { Cookie: cookieHeader(jarA) },
      });
      assert.equal(listRes.status, 200);
      const listData = (await listRes.json()) as { items: { id: string }[] };
      assert.ok(listData.items.some((b) => b.id === bookingId), 'Linked guest booking must appear in dashboard');

      const readOwn = await fetch(`${base}/bookings/${bookingId}`, {
        headers: { Cookie: cookieHeader(jarA) },
      });
      assert.equal(readOwn.status, 200);

      // 6. Second user tries to read User A's booking → MUST get 403 Forbidden
      const jarB = new Map<string, string>();
      const signupB = await fetch(`${base}/auth/signup`, {
        method: 'POST',
        headers: csrf,
        body: JSON.stringify({
          fullName: 'Other User',
          email: `other.${Date.now()}@safarsetu.test`,
          phone: '9876509999',
          password: 'OtherUser@2026!',
        }),
      });
      assert.equal(signupB.status, 201);
      parseCookies(getSetCookies(signupB), jarB);

      const crossRead = await fetch(`${base}/bookings/${bookingId}`, {
        headers: { Cookie: cookieHeader(jarB) },
      });
      assert.equal(crossRead.status, 403, 'Cross-user booking access must return 403');

      // 7. Cancel booking as owner
      const cancelRes = await fetch(`${base}/bookings/${bookingId}/cancel`, {
        method: 'POST',
        headers: { ...csrf, Cookie: cookieHeader(jarA) },
        body: JSON.stringify({ reason: 'Integration test cancellation' }),
      });
      assert.equal(cancelRes.status, 200);
      const cancelData = (await cancelRes.json()) as { booking: { status: string } };
      assert.ok(cancelData.booking.status === 'CANCELLED' || cancelData.booking.status === 'REFUNDED');

      // 8. Logout → /auth/me returns 401
      const logoutRes = await fetch(`${base}/auth/logout`, {
        method: 'POST',
        headers: { ...csrf, Cookie: cookieHeader(jarA) },
      });
      assert.equal(logoutRes.status, 200);
      parseCookies(getSetCookies(logoutRes), jarA);

      const meAfter = await fetch(`${base}/auth/me`, {
        headers: { Cookie: cookieHeader(jarA) },
      });
      assert.equal(meAfter.status, 401);
    } finally {
      server.close();
    }
  });
});
