import type {
  BookingRecord,
  CouponRule,
  PaymentRecord,
  SeatHoldRecord,
} from '../../src/types/booking.ts';

export const SEAT_HOLD_DURATION_MS = 15 * 60 * 1000; // 15 minutes

export const SEED_COUPONS: CouponRule[] = [
  {
    code: 'SAFARFIRST',
    title: 'Flat ₹1,200 off flights',
    description: 'Valid on domestic & international flights above ₹4,500',
    discountType: 'flat',
    discountValue: 1200,
    minCartPaise: 450000,
    maxDiscountPaise: 120000,
    expiresAt: '2027-06-30',
    perUserLimit: 2,
    applicableTypes: ['flight'],
    active: true,
  },
  {
    code: 'STAY20',
    title: '20% off hotels',
    description: 'Save up to ₹3,500 on stays above ₹5,000',
    discountType: 'percent',
    discountValue: 20,
    minCartPaise: 500000,
    maxDiscountPaise: 350000,
    expiresAt: '2027-05-31',
    perUserLimit: 2,
    applicableTypes: ['hotel'],
    active: true,
  },
  {
    code: 'HOLIDAY4K',
    title: 'Flat ₹4,000 off holidays',
    description: 'Valid on curated packages above ₹20,000',
    discountType: 'flat',
    discountValue: 4000,
    minCartPaise: 2000000,
    maxDiscountPaise: 400000,
    expiresAt: '2027-06-30',
    perUserLimit: 1,
    applicableTypes: ['package'],
    active: true,
  },
  {
    code: 'UPIFLY',
    title: '8% off all bookings',
    description: 'Up to ₹900 off flights, hotels & holidays above ₹3,500',
    discountType: 'percent',
    discountValue: 8,
    minCartPaise: 350000,
    maxDiscountPaise: 90000,
    expiresAt: '2027-04-30',
    perUserLimit: 3,
    applicableTypes: ['flight', 'hotel', 'package'],
    active: true,
  },
  {
    code: 'WELCOME500',
    title: 'Flat ₹500 welcome saver',
    description: 'Valid on any booking above ₹2,500 (1 use per user)',
    discountType: 'flat',
    discountValue: 500,
    minCartPaise: 250000,
    maxDiscountPaise: 50000,
    expiresAt: '2027-12-31',
    perUserLimit: 1,
    applicableTypes: ['flight', 'hotel', 'package'],
    active: true,
  },
  {
    code: 'MONSOON24',
    title: 'Expired sample coupon',
    description: 'Used to verify coupon expiry rejection',
    discountType: 'percent',
    discountValue: 25,
    minCartPaise: 300000,
    maxDiscountPaise: 200000,
    expiresAt: '2024-09-30',
    perUserLimit: 1,
    applicableTypes: ['flight', 'hotel', 'package'],
    active: true,
  },
];

export const bookingsMap = new Map<string, BookingRecord>();
export const seatHoldsMap = new Map<string, SeatHoldRecord>();
export const paymentsMap = new Map<string, PaymentRecord>();
export const bookingIdempotencyMap = new Map<string, string>(); // key -> bookingId
export const paymentIdempotencyMap = new Map<string, string>(); // key -> paymentId
export const couponUsageMap = new Map<string, number>(); // `${email}::${code}` -> count

export function sweepExpiredHolds(nowMs: number = Date.now()): void {
  for (const hold of seatHoldsMap.values()) {
    if (!hold.released && hold.expiresAt <= nowMs) {
      hold.released = true;
      const booking = bookingsMap.get(hold.bookingId);
      if (booking && booking.status === 'PENDING') {
        booking.holdExpired = true;
        booking.updatedAt = new Date(nowMs).toISOString();
      }
    }
  }
}

export function getCouponUsageCount(email: string, code: string): number {
  const key = `${email.trim().toLowerCase()}::${code.trim().toUpperCase()}`;
  return couponUsageMap.get(key) || 0;
}

export function incrementCouponUsage(email: string, code: string): void {
  const key = `${email.trim().toLowerCase()}::${code.trim().toUpperCase()}`;
  couponUsageMap.set(key, (couponUsageMap.get(key) || 0) + 1);
}

export function getHeldSeatsForItem(itemId: string, excludeBookingId?: string): Set<string> {
  sweepExpiredHolds();
  const held = new Set<string>();
  for (const hold of seatHoldsMap.values()) {
    if (hold.released || hold.itemId !== itemId) continue;
    if (excludeBookingId && hold.bookingId === excludeBookingId) continue;
    hold.heldSeats.forEach((seat) => held.add(seat));
  }
  return held;
}
