import assert from 'node:assert/strict';
import http from 'node:http';
import { describe, it } from 'node:test';
import express from 'express';
import { EXTRA_HOTELS, enrichHotel, enrichPackage } from '../server/data/hotelEnrichments.ts';
import { SEED_FLIGHTS } from '../server/data/seedFlights.ts';
import { SEED_HOTELS } from '../server/data/seedHotels.ts';
import { SEED_PACKAGES } from '../server/data/seedPackages.ts';
import { createBookingRouter } from '../server/routes/bookingRoutes.ts';
import { SEED_COUPONS } from '../server/services/bookingStore.ts';
import {
  calculateBookingPricingPaise,
  calculateRefundPaise,
  FLIGHT_CONVENIENCE_FEE_PAISE,
  generateIcsCalendarContent,
  HOTEL_CONVENIENCE_FEE_PAISE,
  luhnCheck,
  validateCardExpiry,
  validateCouponRule,
  validateUpiId,
} from '../src/utils/priceEngine.ts';

describe('Phase 3 price engine (integer paise)', () => {
  it('calculates flight pricing accurately in integer paise with wallet cap', () => {
    const pricing = calculateBookingPricingPaise({
      bookingType: 'flight',
      unitBasePriceInr: 5000,
      adults: 2,
      children: 1,
      cabinClass: 'economy',
      fareType: 'student',
      addOns: [{ id: 'bag-15', label: 'Extra bag', category: 'baggage', unitPricePaise: 145000, quantity: 1 }],
      redeemWallet: true,
      walletBalancePaise: 120000,
    });
    assert.equal(Number.isInteger(pricing.totalPayablePaise), true);
    assert.equal(pricing.convenienceFeePaise, FLIGHT_CONVENIENCE_FEE_PAISE);
    assert.ok(pricing.fareTypeDiscountPaise > 0);
    assert.equal(pricing.walletRedeemedPaise, 120000);
    assert.equal(
      pricing.totalPayablePaise,
      pricing.subtotalPaise +
        pricing.addOnsPaise +
        pricing.taxesPaise +
        pricing.convenienceFeePaise -
        pricing.couponDiscountPaise -
        pricing.walletRedeemedPaise,
    );
  });

  it('applies 12% GST on hotels and 5% GST on holiday packages', () => {
    const hotel = calculateBookingPricingPaise({
      bookingType: 'hotel',
      unitBasePriceInr: 4000,
      adults: 2,
      nights: 3,
    });
    assert.equal(hotel.baseFarePaise, 1200000);
    assert.equal(hotel.taxesPaise, 144000);
    assert.equal(hotel.convenienceFeePaise, HOTEL_CONVENIENCE_FEE_PAISE);

    const pkg = calculateBookingPricingPaise({
      bookingType: 'package',
      unitBasePriceInr: 20000,
      adults: 2,
      children: 1,
    });
    assert.equal(pkg.baseFarePaise, 5500000); // 20k*2 + 15k*1
    assert.equal(pkg.taxesPaise, 275000);
  });
});

describe('Phase 3 coupon rules', () => {
  it('validates expired, wrong-type, min-cart, and usage-limit edge cases', () => {
    const expired = validateCouponRule({
      code: 'MONSOON24',
      coupons: SEED_COUPONS,
      bookingType: 'flight',
      subtotalPaise: 1000000,
      nowIso: '2026-12-20',
    });
    assert.equal(expired.valid, false);
    assert.match(expired.message, /expired/i);

    const wrongType = validateCouponRule({
      code: 'STAY20',
      coupons: SEED_COUPONS,
      bookingType: 'flight',
      subtotalPaise: 1000000,
      nowIso: '2026-12-20',
    });
    assert.equal(wrongType.valid, false);

    const lowCart = validateCouponRule({
      code: 'HOLIDAY4K',
      coupons: SEED_COUPONS,
      bookingType: 'package',
      subtotalPaise: 500000,
      nowIso: '2026-12-20',
    });
    assert.equal(lowCart.valid, false);

    const limitHit = validateCouponRule({
      code: 'WELCOME500',
      coupons: SEED_COUPONS,
      bookingType: 'flight',
      subtotalPaise: 500000,
      userUsageCount: 1,
      nowIso: '2026-12-20',
    });
    assert.equal(limitHit.valid, false);
    assert.match(limitHit.message, /limit/i);
  });

  it('caps percentage discounts at maxDiscountPaise', () => {
    const res = validateCouponRule({
      code: 'SAFARFIRST',
      coupons: SEED_COUPONS,
      bookingType: 'flight',
      subtotalPaise: 5000000, // ₹50,000
      nowIso: '2026-12-20',
    });
    assert.equal(res.valid, true);
    assert.ok(res.discountPaise <= 200000);
    assert.ok(res.discountPaise > 0);
  });
});

describe('Phase 3 payment validators, refund calculator & ICS', () => {
  it('validates card numbers with Luhn check', () => {
    assert.equal(luhnCheck('4111 1111 1111 1111'), true);
    assert.equal(luhnCheck('4111 1111 1111 1112'), false);
    assert.equal(luhnCheck('1234'), false);
  });

  it('validates card expiry dates and UPI IDs', () => {
    const refDate = new Date('2026-06-15T00:00:00Z');
    assert.equal(validateCardExpiry('07/26', refDate), true);
    assert.equal(validateCardExpiry('05/26', refDate), false);
    assert.equal(validateCardExpiry('13/29', refDate), false);

    assert.equal(validateUpiId('aarav.sharma@okaxis'), true);
    assert.equal(validateUpiId('not-a-upi'), false);
  });

  it('calculates cancellation refunds across tiers', () => {
    const free = calculateRefundPaise({
      totalPaidPaise: 529900,
      convenienceFeePaise: 29900,
      refundable: true,
      hasFreeCancellationAddon: true,
      hoursUntilTravel: 12,
    });
    assert.equal(free.cancellationFeePaise, 0);
    assert.equal(free.refundAmountPaise, 500000);

    const early = calculateRefundPaise({
      totalPaidPaise: 529900,
      convenienceFeePaise: 29900,
      refundable: true,
      hoursUntilTravel: 120,
    });
    assert.equal(early.cancellationFeePaise, 75000); // 15% of ₹5,000
    assert.equal(early.refundAmountPaise, 425000);

    const late = calculateRefundPaise({
      totalPaidPaise: 529900,
      convenienceFeePaise: 29900,
      refundable: true,
      hoursUntilTravel: 6,
    });
    assert.equal(late.cancellationFeePaise, 275000); // 55% of ₹5,000
    assert.equal(late.refundAmountPaise, 225000);

    const nonRef = calculateRefundPaise({
      totalPaidPaise: 529900,
      convenienceFeePaise: 29900,
      refundable: false,
      hoursUntilTravel: 120,
    });
    assert.equal(nonRef.refundAmountPaise, 60000); // 12% statutory tax share
  });

  it('generates valid ICS calendar content', () => {
    const ics = generateIcsCalendarContent({
      title: 'Flight DEL to BOM',
      description: 'PNR SF1234',
      location: 'BOM',
      startDateIso: '2026-12-28',
    });
    assert.match(ics, /BEGIN:VCALENDAR/);
    assert.match(ics, /DTSTART:20261228T090000Z/);
    assert.match(ics, /END:VCALENDAR/);
  });
});

describe('Phase 3 booking happy-path integration', () => {
  it('completes search -> book -> coupon -> pay -> PDF ticket -> cancel preview/confirm', async () => {
    const app = express();
    app.use(express.json());
    const hotels = [...SEED_HOTELS, ...EXTRA_HOTELS].map((h, i) => enrichHotel(h, i));
    const packages = SEED_PACKAGES.map(enrichPackage);
    app.use('/api', createBookingRouter({ flights: SEED_FLIGHTS, hotels, packages }));

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const base = `http://127.0.0.1:${addr.port}/api`;

    try {
      const flight = SEED_FLIGHTS[0];
      const travelDate = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);

      // Reject duplicate traveller names
      const dupRes = await fetch(`${base}/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'flight',
          itemId: flight.id,
          travelDate,
          contact: { email: 'dup@example.com', countryCode: '+91', phone: '9876543210' },
          travellers: [
            { type: 'adult', title: 'Mr', firstName: 'Rohan', lastName: 'Verma', gender: 'male', dateOfBirth: '1993-01-01', nationality: 'Indian' },
            { type: 'adult', title: 'Mr', firstName: 'rohan', lastName: 'verma', gender: 'male', dateOfBirth: '1994-01-01', nationality: 'Indian' },
          ],
        }),
      });
      assert.equal(dupRes.status, 400);

      // Create booking + verify idempotent replay
      const bookingPayload = {
        idempotencyKey: 'int_test_bk_001',
        type: 'flight',
        itemId: flight.id,
        travelDate,
        cabinClass: 'economy',
        fareType: 'regular',
        contact: { email: 'tester@example.com', countryCode: '+91', phone: '9876543210' },
        travellers: [
          { type: 'adult', title: 'Mr', firstName: 'Aarav', lastName: 'Nair', gender: 'male', dateOfBirth: '1992-04-12', nationality: 'Indian' },
        ],
        addOnIds: ['bag-15'],
        seats: ['1A'],
      };

      const createRes = await fetch(`${base}/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bookingPayload),
      });
      assert.equal(createRes.status, 201);
      const created = (await createRes.json()) as { ok: boolean; booking: { id: string; pnr: string; pricing: { totalPayablePaise: number } } };
      assert.equal(created.ok, true);

      const replayRes = await fetch(`${base}/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bookingPayload),
      });
      assert.equal(replayRes.status, 200);
      const replay = (await replayRes.json()) as { idempotentReplay?: boolean; booking: { id: string } };
      assert.equal(replay.idempotentReplay, true);
      assert.equal(replay.booking.id, created.booking.id);

      // Reject expired coupon, apply valid SAFARFIRST
      const badCoupon = await fetch(`${base}/bookings/${created.booking.id}/apply-coupon`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ couponCode: 'MONSOON24' }),
      });
      assert.equal(badCoupon.status, 400);

      const goodCoupon = await fetch(`${base}/bookings/${created.booking.id}/apply-coupon`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ couponCode: 'SAFARFIRST' }),
      });
      assert.equal(goodCoupon.status, 200);
      const couponBody = (await goodCoupon.json()) as { booking: { pricing: { couponDiscountPaise: number; totalPayablePaise: number } } };
      assert.ok(couponBody.booking.pricing.couponDiscountPaise > 0);
      assert.ok(couponBody.booking.pricing.totalPayablePaise < created.booking.pricing.totalPayablePaise);

      // Initiate payment + verify idempotent replay
      const initPayload = {
        bookingId: created.booking.id,
        method: 'upi',
        idempotencyKey: 'int_test_pay_001',
        upiId: 'aarav@okaxis',
      };
      const initRes = await fetch(`${base}/payments/initiate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(initPayload),
      });
      assert.equal(initRes.status, 201);
      const initData = (await initRes.json()) as { payment: { id: string }; orderSignature: string };

      const initReplay = await fetch(`${base}/payments/initiate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(initPayload),
      });
      const initReplayData = (await initReplay.json()) as { idempotentReplay?: boolean; payment: { id: string } };
      assert.equal(initReplayData.idempotentReplay, true);
      assert.equal(initReplayData.payment.id, initData.payment.id);

      // Verify payment success
      const verifyRes = await fetch(`${base}/payments/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: created.booking.id,
          paymentId: initData.payment.id,
          signature: initData.orderSignature,
          simulateOutcome: 'success',
        }),
      });
      assert.equal(verifyRes.status, 200);
      const verified = (await verifyRes.json()) as { status: string; booking: { status: string; notificationsSent?: { emailTo: string } } };
      assert.equal(verified.status, 'SUCCEEDED');
      assert.equal(verified.booking.status, 'CONFIRMED');
      assert.equal(verified.booking.notificationsSent?.emailTo, 'tester@example.com');

      // Download PDF e-ticket
      const pdfRes = await fetch(`${base}/bookings/${created.booking.id}/ticket`);
      assert.equal(pdfRes.status, 200);
      assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');
      const pdfBytes = Buffer.from(await pdfRes.arrayBuffer());
      assert.equal(pdfBytes.subarray(0, 5).toString('utf8'), '%PDF-');

      // Cancel preview then confirm cancellation
      const previewRes = await fetch(`${base}/bookings/${created.booking.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preview: true }),
      });
      assert.equal(previewRes.status, 200);
      const previewData = (await previewRes.json()) as { preview: { refundAmountPaise: number } };
      assert.ok(previewData.preview.refundAmountPaise > 0);

      const cancelRes = await fetch(`${base}/bookings/${created.booking.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preview: false, reason: 'Integration test cleanup' }),
      });
      assert.equal(cancelRes.status, 200);
      const cancelData = (await cancelRes.json()) as { booking: { status: string } };
      assert.equal(cancelData.booking.status, 'REFUNDED');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
