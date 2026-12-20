import crypto from 'crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type {
  BookingAddOnSelection,
  BookingItinerarySnapshot,
  BookingRecord,
  BookingTraveller,
  BookingType,
  PaymentMethod,
} from '../../src/types/booking.ts';
import type { CabinClass, FareType, Flight, HolidayPackage, Hotel } from '../../src/types/travel.ts';
import {
  calculateBookingPricingPaise,
  calculateRefundPaise,
  DEFAULT_WALLET_BALANCE_PAISE,
  inrToPaise,
  validateUpiId,
} from '../../src/utils/priceEngine.ts';
import {
  bookingIdempotencyMap,
  bookingsMap,
  getCouponUsageCount,
  getHeldSeatsForItem,
  incrementCouponUsage,
  paymentIdempotencyMap,
  paymentsMap,
  SEAT_HOLD_DURATION_MS,
  seatHoldsMap,
  SEED_COUPONS,
  sweepExpiredHolds,
} from '../services/bookingStore.ts';
import { sendBookingConfirmationNotifications } from '../services/notifications.ts';
import { getPaymentGateway } from '../services/paymentGateway.ts';
import { generateBookingTicketPdf } from '../services/ticketPdf.ts';
import { addWalletTransaction, pushNotification, usersMap } from '../services/authStore.ts';
import type { AuthedRequest } from './authRoutes.ts';

function sanitizeText(val: unknown, maxLen = 120): string {
  return String(val ?? '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

// Lightweight per-IP sliding window rate limiter for booking/payment mutations
const rateBuckets = new Map<string, number[]>();
function rateLimit(maxRequests = 40, windowMs = 60_000) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const history = (rateBuckets.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (history.length >= maxRequests) {
      res.status(429).json({
        ok: false,
        error: { code: 'RATE_LIMITED', message: 'Too many requests. Please slow down and try again.' },
      });
      return;
    }
    history.push(now);
    rateBuckets.set(ip, history);
    next();
  };
}

function makePnr(type: BookingType): string {
  const prefix = type === 'flight' ? 'SF' : type === 'hotel' ? 'SH' : 'SP';
  return `${prefix}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export interface AddOnCatalogItem {
  id: string;
  label: string;
  category: BookingAddOnSelection['category'];
  unitPricePaise: number;
}

const SERVER_ADDON_CATALOG: Record<string, AddOnCatalogItem> = {
  'bag-15': { id: 'bag-15', label: 'Extra Check-in Baggage (+15 kg)', category: 'baggage', unitPricePaise: 145000 },
  'bag-25': { id: 'bag-25', label: 'Extra Check-in Baggage (+25 kg)', category: 'baggage', unitPricePaise: 225000 },
  'meal-veg': { id: 'meal-veg', label: 'Hot Veg Meal & Beverage', category: 'meal', unitPricePaise: 45000 },
  'meal-nonveg': { id: 'meal-nonveg', label: 'Hot Non-Veg Meal & Beverage', category: 'meal', unitPricePaise: 52000 },
  'insurance-std': { id: 'insurance-std', label: 'Travel Protection Insurance', category: 'insurance', unitPricePaise: 29900 },
  'free-cancel': { id: 'free-cancel', label: 'Free Cancellation Add-on', category: 'flex', unitPricePaise: 59900 },
  'ht-breakfast': { id: 'ht-breakfast', label: 'Daily Buffet Breakfast', category: 'hotel', unitPricePaise: 65000 },
  'ht-airport': { id: 'ht-airport', label: 'Private Airport Pickup', category: 'transfer', unitPricePaise: 120000 },
  'ht-early': { id: 'ht-early', label: 'Guaranteed Early Check-in (10 AM)', category: 'hotel', unitPricePaise: 90000 },
};

function seatPricePaise(seatCode: string): number {
  const row = Number(seatCode.replace(/\D/g, '')) || 5;
  const col = seatCode.replace(/\d/g, '').toUpperCase();
  if (row <= 2) return 90000; // Extra legroom
  if (col === 'A' || col === 'F') return 35000; // Window
  if (col === 'C' || col === 'D') return 25000; // Aisle
  return 0; // Middle free
}

function sendError(res: Response, status: number, code: string, message: string) {
  res.status(status).json({ ok: false, error: { code, message }, message });
}

function assertBookingAccess(req: AuthedRequest, res: Response, booking: BookingRecord): boolean {
  if (!booking.userId) return true; // Guest bookings remain accessible by ID/PNR
  if (!req.authUser) {
    sendError(res, 401, 'UNAUTHORIZED', 'Please sign in to access this booking.');
    return false;
  }
  if (booking.userId !== req.authUser.sub && req.authUser.role !== 'ADMIN') {
    sendError(res, 403, 'FORBIDDEN', 'You do not have permission to access another user’s booking.');
    return false;
  }
  return true;
}

export function createBookingRouter(deps: {
  flights: Flight[];
  hotels: Hotel[];
  packages: HolidayPackage[];
}) {
  const router = Router();
  const gateway = getPaymentGateway();

  router.get('/coupons', (_req, res) => {
    const today = new Date().toISOString().slice(0, 10);
    const items = SEED_COUPONS.filter((c) => c.active && c.expiresAt >= today);
    res.json({ items });
  });

  router.get('/bookings', (req: AuthedRequest, res) => {
    sweepExpiredHolds();
    const email = sanitizeText(req.query.email, 160).toLowerCase();
    const list = Array.from(bookingsMap.values())
      .filter((b) => {
        if (b.userId) {
          return req.authUser && (b.userId === req.authUser.sub || req.authUser.role === 'ADMIN');
        }
        return !email ? true : b.contact.email.toLowerCase() === email;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ items: list });
  });

  router.post('/bookings', rateLimit(30), (req, res) => {
    sweepExpiredHolds();

    const body = req.body || {};
    const idempotencyKey = sanitizeText(body.idempotencyKey || req.headers['x-idempotency-key'], 100);
    if (idempotencyKey && bookingIdempotencyMap.has(idempotencyKey)) {
      const existingId = bookingIdempotencyMap.get(idempotencyKey)!;
      const existing = bookingsMap.get(existingId);
      if (existing) {
        res.status(200).json({ ok: true, booking: existing, idempotentReplay: true });
        return;
      }
    }

    const type = sanitizeText(body.type, 20) as BookingType;
    if (type !== 'flight' && type !== 'hotel' && type !== 'package') {
      sendError(res, 400, 'INVALID_TYPE', 'Booking type must be flight, hotel, or package.');
      return;
    }

    const itemId = sanitizeText(body.itemId, 80);
    const travelDate = sanitizeText(body.travelDate, 10) || new Date().toISOString().slice(0, 10);
    const returnDate = sanitizeText(body.returnDate, 10) || undefined;
    const cabinClass = (sanitizeText(body.cabinClass, 24) || 'economy') as CabinClass;
    const fareType = (sanitizeText(body.fareType, 20) || 'regular') as FareType;
    const nights = Math.max(1, Math.min(30, Number(body.nights) || 1));
    const roomId = sanitizeText(body.roomId, 80);
    const mealPlanId = sanitizeText(body.mealPlanId, 40);
    const walletRequested = Boolean(body.redeemWallet);
    const couponCode = sanitizeText(body.couponCode, 32) || undefined;
    const clientQuotedTotalPaise = Number.isFinite(Number(body.clientQuotedTotalPaise))
      ? Math.round(Number(body.clientQuotedTotalPaise))
      : undefined;

    // Validate contact
    const email = sanitizeText(body.contact?.email, 160).toLowerCase();
    const countryCode = sanitizeText(body.contact?.countryCode || '+91', 8);
    const phone = sanitizeText(body.contact?.phone, 20).replace(/\s+/g, '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      sendError(res, 400, 'INVALID_EMAIL', 'Please enter a valid contact email address.');
      return;
    }
    if (!/^\d{7,15}$/.test(phone)) {
      sendError(res, 400, 'INVALID_PHONE', 'Please enter a valid contact mobile number.');
      return;
    }

    // Validate travellers & prevent duplicate names
    const rawTravellers = Array.isArray(body.travellers) ? body.travellers : [];
    if (rawTravellers.length < 1 || rawTravellers.length > 9) {
      sendError(res, 400, 'INVALID_TRAVELLERS', 'Provide between 1 and 9 travellers.');
      return;
    }

    const seenNames = new Set<string>();
    const travellers: BookingTraveller[] = [];
    for (let i = 0; i < rawTravellers.length; i++) {
      const rt = rawTravellers[i] || {};
      const firstName = sanitizeText(rt.firstName, 60);
      const lastName = sanitizeText(rt.lastName, 60);
      if (firstName.length < 1 || lastName.length < 1) {
        sendError(res, 400, 'INVALID_NAME', `Traveller ${i + 1} must have first and last name.`);
        return;
      }
      const normName = `${firstName} ${lastName}`.toLowerCase();
      if (seenNames.has(normName)) {
        sendError(res, 400, 'DUPLICATE_NAME', `Duplicate traveller name "${firstName} ${lastName}" is not allowed.`);
        return;
      }
      seenNames.add(normName);

      travellers.push({
        id: sanitizeText(rt.id || `tr-${i + 1}`, 40),
        type: rt.type === 'child' || rt.type === 'infant' ? rt.type : 'adult',
        title: rt.title === 'Ms' || rt.title === 'Mrs' || rt.title === 'Dr' ? rt.title : 'Mr',
        firstName,
        lastName,
        gender: rt.gender === 'female' || rt.gender === 'other' ? rt.gender : 'male',
        dateOfBirth: sanitizeText(rt.dateOfBirth, 10) || '1994-01-01',
        nationality: sanitizeText(rt.nationality, 50) || 'Indian',
        passportNumber: sanitizeText(rt.passportNumber, 32) || undefined,
        passportExpiry: sanitizeText(rt.passportExpiry, 10) || undefined,
      });
    }

    // Resolve canonical server-side inventory & build snapshot
    let snapshot: BookingItinerarySnapshot;
    if (type === 'flight') {
      const flight = deps.flights.find((f) => f.id === itemId);
      if (!flight) {
        sendError(res, 404, 'NOT_FOUND', 'Selected flight was not found.');
        return;
      }
      const isInternational = ['DXB', 'SIN', 'BKK', 'DPS', 'MLE'].includes(flight.toCode);
      if (isInternational) {
        for (const tr of travellers) {
          if (!tr.passportNumber || tr.passportNumber.length < 6) {
            sendError(res, 400, 'PASSPORT_REQUIRED', `Passport number is required for ${tr.firstName} on international flights.`);
            return;
          }
        }
      }
      snapshot = {
        itemId: flight.id,
        title: `${flight.fromCity} (${flight.fromCode}) → ${flight.toCity} (${flight.toCode})`,
        subtitle: `${flight.airline} · ${flight.flightNumber} · ${flight.aircraft}`,
        from: flight.fromCode,
        to: flight.toCode,
        travelDate,
        returnDate,
        departureTime: flight.departureTime,
        arrivalTime: flight.arrivalTime,
        cabinClass,
        fareType,
        international: isInternational,
        refundable: flight.refundable,
        baggageSummary: `Cabin ${flight.cabinBaggageKg}kg · Check-in ${flight.checkInBaggageKg}kg`,
        policiesSummary: flight.refundable
          ? 'Refundable with applicable airline cancellation fee.'
          : 'Non-refundable promotional fare (taxes refundable).',
        unitBasePriceInr: flight.basePriceInr,
        travellerCount: travellers.length,
      };
    } else if (type === 'hotel') {
      const hotel = deps.hotels.find((h) => h.id === itemId);
      if (!hotel) {
        sendError(res, 404, 'NOT_FOUND', 'Selected hotel was not found.');
        return;
      }
      const room = hotel.rooms?.find((r) => r.id === roomId) || hotel.rooms?.[0];
      const meal = room?.mealPlans.find((m) => m.id === mealPlanId) || room?.mealPlans[0];
      const nightlyInr = (room?.basePricePerNightInr ?? hotel.pricePerNightInr) + (meal?.addonPerNightInr ?? 0);
      snapshot = {
        itemId: hotel.id,
        title: hotel.name,
        subtitle: `${hotel.locality}, ${hotel.city}`,
        travelDate,
        returnDate,
        nights,
        roomName: room?.name || 'Standard Room',
        mealPlan: meal?.label || 'Room Only',
        refundable: hotel.freeCancellation,
        policiesSummary: hotel.policies?.cancellation || 'Free cancellation up to 48h prior to check-in.',
        unitBasePriceInr: nightlyInr,
        travellerCount: travellers.length,
      };
    } else {
      const pkg = deps.packages.find((p) => p.id === itemId);
      if (!pkg) {
        sendError(res, 404, 'NOT_FOUND', 'Selected holiday package was not found.');
        return;
      }
      snapshot = {
        itemId: pkg.id,
        title: pkg.title,
        subtitle: `${pkg.nights}N / ${pkg.days}D · Departs ${pkg.departureCity}`,
        travelDate,
        nights: pkg.nights,
        refundable: true,
        policiesSummary: '75% refundable up to 15 days before departure; 50% up to 7 days.',
        unitBasePriceInr: pkg.startingPriceInr,
        travellerCount: travellers.length,
      };
    }

    // Validate seats availability & build server-verified add-ons
    const seats: string[] = Array.isArray(body.seats)
      ? body.seats
          .map((s: unknown) => sanitizeText(s, 6).toUpperCase())
          .filter((s: string) => /^[1-9]\d?[A-F]$/.test(s))
      : [];

    if (type === 'flight' && seats.length > 0) {
      const alreadyHeld = getHeldSeatsForItem(itemId);
      const conflict = seats.find((s) => alreadyHeld.has(s));
      if (conflict) {
        sendError(res, 409, 'SEAT_UNAVAILABLE', `Seat ${conflict} is currently held by another traveller.`);
        return;
      }
    }

    const addOns: BookingAddOnSelection[] = [];
    const reqAddOnIds = Array.isArray(body.addOnIds) ? body.addOnIds : [];
    for (const rawId of reqAddOnIds) {
      const cleanId = sanitizeText(rawId, 40);
      const cat = SERVER_ADDON_CATALOG[cleanId];
      if (cat) {
        addOns.push({
          ...cat,
          quantity: cat.category === 'hotel' ? nights : Math.max(1, travellers.length),
        });
      }
    }
    for (const seat of seats) {
      const p = seatPricePaise(seat);
      if (p > 0) {
        addOns.push({
          id: `seat-${seat}`,
          label: `Seat ${seat}`,
          category: 'seat',
          unitPricePaise: p,
          quantity: 1,
        });
      }
    }

    const adults = travellers.filter((t) => t.type === 'adult').length || 1;
    const children = travellers.filter((t) => t.type === 'child').length;
    const infants = travellers.filter((t) => t.type === 'infant').length;

    const usageCount = couponCode ? getCouponUsageCount(email, couponCode) : 0;
    const pricing = calculateBookingPricingPaise({
      bookingType: type,
      unitBasePriceInr: snapshot.unitBasePriceInr,
      adults,
      children,
      infants,
      nights,
      cabinClass,
      fareType,
      roundTrip: Boolean(body.roundTrip),
      addOns,
      couponCode,
      coupons: SEED_COUPONS,
      couponUserUsageCount: usageCount,
      redeemWallet: walletRequested,
      walletBalancePaise: DEFAULT_WALLET_BALANCE_PAISE,
    });

    const priceChangedAlert =
      clientQuotedTotalPaise !== undefined && Math.abs(clientQuotedTotalPaise - pricing.totalPayablePaise) >= 100
        ? {
            previousTotalPaise: clientQuotedTotalPaise,
            currentTotalPaise: pricing.totalPayablePaise,
            message: 'Fare or taxes were refreshed by the server before checkout. Please review the updated total.',
          }
        : undefined;

    const now = Date.now();
    const bookingId = `bk_${crypto.randomBytes(6).toString('hex')}`;
    const pnr = makePnr(type);
    const holdExpiresAt = now + SEAT_HOLD_DURATION_MS;

    const gstRaw = body.gstDetails;
    const gstDetails =
      gstRaw?.gstNumber && String(gstRaw.gstNumber).trim()
        ? {
            companyName: sanitizeText(gstRaw.companyName, 120),
            gstNumber: sanitizeText(gstRaw.gstNumber, 20).toUpperCase(),
            billingEmail: sanitizeText(gstRaw.billingEmail || email, 160),
          }
        : undefined;

    const authedReq = req as AuthedRequest;
    const booking: BookingRecord = {
      id: bookingId,
      pnr,
      userId: authedReq.authUser?.sub,
      type,
      status: 'PENDING',
      snapshot,
      travellers,
      contact: { email, countryCode, phone },
      gstDetails,
      addOns,
      seats,
      pricing,
      walletRequested,
      priceChangedAlert,
      holdExpiresAt,
      holdExpired: false,
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
    };

    bookingsMap.set(bookingId, booking);
    seatHoldsMap.set(`hold_${bookingId}`, {
      id: `hold_${bookingId}`,
      bookingId,
      itemType: type,
      itemId,
      heldSeats: seats,
      expiresAt: holdExpiresAt,
      released: false,
    });

    if (idempotencyKey) {
      bookingIdempotencyMap.set(idempotencyKey, bookingId);
    }

    res.status(201).json({ ok: true, booking });
  });

  router.get('/bookings/:id', (req: AuthedRequest, res) => {
    sweepExpiredHolds();
    const booking = bookingsMap.get(String(req.params.id));
    if (!booking) {
      sendError(res, 404, 'BOOKING_NOT_FOUND', 'Booking not found.');
      return;
    }
    if (!assertBookingAccess(req, res, booking)) return;
    const travelMs = new Date(`${booking.snapshot.travelDate}T09:00:00`).getTime();
    const hoursUntilTravel = Math.max(0, (travelMs - Date.now()) / 3_600_000);
    const hasFreeCancel = booking.addOns.some((a) => a.id === 'free-cancel');
    const refundPreview = calculateRefundPaise({
      totalPaidPaise: booking.pricing.totalPayablePaise,
      convenienceFeePaise: booking.pricing.convenienceFeePaise,
      refundable: booking.snapshot.refundable,
      hasFreeCancellationAddon: hasFreeCancel,
      hoursUntilTravel,
    });
    res.json({ ok: true, booking, refundPreview });
  });

  router.post('/bookings/:id/apply-coupon', rateLimit(30), (req, res) => {
    sweepExpiredHolds();
    const booking = bookingsMap.get(String(req.params.id));
    if (!booking) {
      sendError(res, 404, 'BOOKING_NOT_FOUND', 'Booking not found.');
      return;
    }
    if (booking.status !== 'PENDING' || booking.holdExpired) {
      sendError(res, 409, 'BOOKING_LOCKED', 'Coupons can only be changed on an active pending booking.');
      return;
    }

    const code = sanitizeText(req.body?.couponCode, 32).toUpperCase();
    const adults = booking.travellers.filter((t) => t.type === 'adult').length || 1;
    const children = booking.travellers.filter((t) => t.type === 'child').length;
    const infants = booking.travellers.filter((t) => t.type === 'infant').length;
    const usageCount = code ? getCouponUsageCount(booking.contact.email, code) : 0;

    const updatedPricing = calculateBookingPricingPaise({
      bookingType: booking.type,
      unitBasePriceInr: booking.snapshot.unitBasePriceInr,
      adults,
      children,
      infants,
      nights: booking.snapshot.nights || 1,
      cabinClass: (booking.snapshot.cabinClass as CabinClass) || 'economy',
      fareType: (booking.snapshot.fareType as FareType) || 'regular',
      addOns: booking.addOns,
      couponCode: code || undefined,
      coupons: SEED_COUPONS,
      couponUserUsageCount: usageCount,
      redeemWallet: Boolean(req.body?.redeemWallet ?? booking.walletRequested),
      walletBalancePaise: DEFAULT_WALLET_BALANCE_PAISE,
    });

    if (code && !updatedPricing.couponCode) {
      res.status(400).json({
        ok: false,
        error: { code: 'COUPON_INVALID', message: updatedPricing.couponMessage || 'Invalid coupon.' },
        message: updatedPricing.couponMessage || 'Invalid coupon.',
      });
      return;
    }

    booking.walletRequested = Boolean(req.body?.redeemWallet ?? booking.walletRequested);
    booking.pricing = updatedPricing;
    booking.updatedAt = new Date().toISOString();
    res.json({ ok: true, booking, message: updatedPricing.couponMessage || 'Totals updated.' });
  });

  router.post('/payments/initiate', rateLimit(30), async (req, res) => {
    sweepExpiredHolds();
    const bookingId = sanitizeText(req.body?.bookingId, 80);
    const method = sanitizeText(req.body?.method, 20) as PaymentMethod;
    const idempotencyKey = sanitizeText(req.body?.idempotencyKey, 100) || `pay_${bookingId}_${Date.now()}`;

    const booking = bookingsMap.get(bookingId);
    if (!booking) {
      sendError(res, 404, 'BOOKING_NOT_FOUND', 'Booking not found.');
      return;
    }
    if (booking.status === 'CONFIRMED') {
      res.json({ ok: true, alreadyConfirmed: true, booking, payment: booking.payment });
      return;
    }
    if (booking.holdExpired || booking.holdExpiresAt <= Date.now()) {
      booking.holdExpired = true;
      sendError(res, 410, 'HOLD_EXPIRED', 'Your 15-minute session expired and the seat/room hold was released.');
      return;
    }

    if (paymentIdempotencyMap.has(idempotencyKey)) {
      const existingPayment = paymentsMap.get(paymentIdempotencyMap.get(idempotencyKey)!);
      if (existingPayment) {
        res.json({ ok: true, payment: existingPayment, booking, idempotentReplay: true });
        return;
      }
    }

    if (!['upi', 'card', 'netbanking', 'wallet', 'emi'].includes(method)) {
      sendError(res, 400, 'INVALID_METHOD', 'Unsupported payment method.');
      return;
    }

    // Never accept or store raw card numbers or CVV on the server
    let maskedDetail: string | undefined;
    if (method === 'upi' && req.body?.upiId) {
      const upi = sanitizeText(req.body.upiId, 120);
      if (!validateUpiId(upi)) {
        sendError(res, 400, 'INVALID_UPI', 'Please enter a valid UPI ID (e.g. name@okaxis).');
        return;
      }
      maskedDetail = `UPI · ${upi}`;
    } else if (method === 'card' && req.body?.cardLast4) {
      const last4 = String(req.body.cardLast4).replace(/\D/g, '').slice(-4);
      maskedDetail = last4 ? `Card •••• ${last4}` : 'Card';
    } else if (method === 'netbanking' && req.body?.bankName) {
      maskedDetail = sanitizeText(req.body.bankName, 40);
    } else if (method === 'wallet') {
      maskedDetail = 'Safarsetu / Partner Wallet';
    } else if (method === 'emi') {
      maskedDetail = 'No-Cost EMI (Preview)';
    }

    const order = await gateway.initiateOrder({
      bookingId: booking.id,
      amountPaise: booking.pricing.totalPayablePaise,
      currency: 'INR',
      method,
      idempotencyKey,
    });

    const paymentId = `pay_${crypto.randomBytes(6).toString('hex')}`;
    const payment = {
      id: paymentId,
      bookingId: booking.id,
      gateway: order.gateway,
      gatewayOrderId: order.gatewayOrderId,
      method,
      amountPaise: order.amountPaise,
      status: 'INITIATED' as const,
      idempotencyKey,
      reference: order.gatewayOrderId,
      maskedDetail,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    paymentsMap.set(paymentId, payment);
    paymentIdempotencyMap.set(idempotencyKey, paymentId);
    booking.payment = payment;
    booking.updatedAt = new Date().toISOString();

    res.status(201).json({
      ok: true,
      payment,
      orderSignature: order.signature,
      booking,
    });
  });

  router.post('/payments/verify', rateLimit(30), async (req, res) => {
    sweepExpiredHolds();
    const bookingId = sanitizeText(req.body?.bookingId, 80);
    const paymentId = sanitizeText(req.body?.paymentId, 80);
    const simulateOutcome = req.body?.simulateOutcome as 'success' | 'failure' | 'pending' | undefined;

    const booking = bookingsMap.get(bookingId);
    if (!booking) {
      sendError(res, 404, 'BOOKING_NOT_FOUND', 'Booking not found.');
      return;
    }
    if (booking.status === 'CONFIRMED') {
      res.json({ ok: true, booking, payment: booking.payment, alreadyConfirmed: true });
      return;
    }

    const payment = paymentsMap.get(paymentId) || booking.payment;
    if (!payment) {
      sendError(res, 404, 'PAYMENT_NOT_FOUND', 'Payment order not found.');
      return;
    }

    if (booking.holdExpired || booking.holdExpiresAt <= Date.now()) {
      booking.holdExpired = true;
      payment.status = 'FAILED';
      sendError(res, 410, 'HOLD_EXPIRED', 'Session timer expired before payment verification.');
      return;
    }

    const verification = await gateway.verifyPayment({
      gatewayOrderId: payment.gatewayOrderId,
      bookingId: booking.id,
      signature: sanitizeText(req.body?.signature, 160),
      simulateOutcome,
    });

    payment.status = verification.status;
    payment.reference = verification.reference;
    payment.updatedAt = new Date().toISOString();
    booking.payment = payment;

    if (verification.status === 'SUCCEEDED') {
      booking.status = 'CONFIRMED';
      if (booking.pricing.couponCode) {
        incrementCouponUsage(booking.contact.email, booking.pricing.couponCode);
      }
      if (booking.userId) {
        const owner = usersMap.get(booking.userId);
        if (owner) {
          const pts = Math.max(10, Math.floor(booking.pricing.totalPayablePaise / 5000)); // 2 pts per ₹100
          addWalletTransaction({
            user: owner,
            txType: 'credit',
            amountPaise: 0,
            pointsDelta: pts,
            description: `Reward points earned on booking ${booking.pnr}`,
            bookingId: booking.id,
          });
          pushNotification(
            owner.id,
            'booking',
            `Booking ${booking.pnr} confirmed`,
            `${booking.snapshot.title} on ${booking.snapshot.travelDate} is confirmed. You earned ${pts} reward points.`,
          );
        }
      }
      booking.notificationsSent = await sendBookingConfirmationNotifications(booking);
    } else if (verification.status === 'FAILED') {
      booking.status = 'FAILED';
      const hold = seatHoldsMap.get(`hold_${booking.id}`);
      if (hold) hold.released = true;
    } else {
      booking.status = 'PENDING';
    }
    booking.updatedAt = new Date().toISOString();

    res.json({
      ok: verification.status !== 'FAILED',
      status: verification.status,
      message: verification.message,
      booking,
      payment,
    });
  });

  router.get('/bookings/:id/ticket', async (req: AuthedRequest, res) => {
    const booking = bookingsMap.get(String(req.params.id));
    if (!booking) {
      sendError(res, 404, 'BOOKING_NOT_FOUND', 'Booking not found.');
      return;
    }
    if (!assertBookingAccess(req, res, booking)) return;
    if (booking.status !== 'CONFIRMED' && booking.status !== 'REFUNDED' && booking.status !== 'CANCELLED') {
      sendError(res, 409, 'TICKET_NOT_READY', 'E-ticket is available only after payment confirmation.');
      return;
    }
    try {
      const pdfBuffer = await generateBookingTicketPdf(booking);
      const safeFile = `Safarsetu-${booking.pnr.replace(/[^A-Z0-9-]/gi, '')}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFile}"`);
      res.setHeader('Content-Length', String(pdfBuffer.length));
      res.send(pdfBuffer);
    } catch {
      sendError(res, 500, 'PDF_ERROR', 'Could not generate PDF e-ticket.');
    }
  });

  router.post('/bookings/:id/cancel', rateLimit(20), (req: AuthedRequest, res) => {
    const booking = bookingsMap.get(String(req.params.id));
    if (!booking) {
      sendError(res, 404, 'BOOKING_NOT_FOUND', 'Booking not found.');
      return;
    }
    if (!assertBookingAccess(req, res, booking)) return;
    if (booking.status === 'CANCELLED' || booking.status === 'REFUNDED') {
      sendError(res, 409, 'ALREADY_CANCELLED', 'This booking has already been cancelled.');
      return;
    }

    const travelMs = new Date(`${booking.snapshot.travelDate}T09:00:00`).getTime();
    const hoursUntilTravel = Math.max(0, (travelMs - Date.now()) / 3_600_000);
    const hasFreeCancel = booking.addOns.some((a) => a.id === 'free-cancel');
    const preview = calculateRefundPaise({
      totalPaidPaise: booking.pricing.totalPayablePaise,
      convenienceFeePaise: booking.pricing.convenienceFeePaise,
      refundable: booking.snapshot.refundable,
      hasFreeCancellationAddon: hasFreeCancel,
      hoursUntilTravel,
    });

    if (req.body?.preview) {
      res.json({ ok: true, preview });
      return;
    }

    const reason = sanitizeText(req.body?.reason || 'Cancelled by traveller', 180);
    const hold = seatHoldsMap.get(`hold_${booking.id}`);
    if (hold) hold.released = true;

    booking.cancellation = {
      cancelledAt: new Date().toISOString(),
      refundAmountPaise: booking.status === 'CONFIRMED' ? preview.refundAmountPaise : 0,
      cancellationFeePaise: booking.status === 'CONFIRMED' ? preview.cancellationFeePaise : 0,
      reason,
    };
    booking.status =
      booking.status === 'CONFIRMED' && preview.refundAmountPaise > 0 ? 'REFUNDED' : 'CANCELLED';
    booking.updatedAt = new Date().toISOString();

    res.json({ ok: true, booking, preview });
  });

  // Expose catalog pricing metadata for checkout add-ons UI
  router.get('/booking-addons', (_req, res) => {
    res.json({
      items: Object.values(SERVER_ADDON_CATALOG),
      walletBalancePaise: DEFAULT_WALLET_BALANCE_PAISE,
    });
  });

  return router;
}
