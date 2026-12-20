import type {
  BookingAddOnSelection,
  BookingPricingPaise,
  BookingType,
  CancellationPreview,
  CouponRule,
} from '../types/booking.ts';
import type { CabinClass, CurrencyCode, FareType } from '../types/travel.ts';
import { CABIN_MULTIPLIERS, CURRENCY_META, FARE_TYPE_DISCOUNT_RATES } from './pricing.ts';

export const FLIGHT_CONVENIENCE_FEE_PAISE = 29900; // ₹299.00
export const HOTEL_CONVENIENCE_FEE_PAISE = 19900; // ₹199.00
export const PACKAGE_CONVENIENCE_FEE_PAISE = 49900; // ₹499.00
export const MAX_WALLET_REDEEM_PAISE = 150000; // ₹1,500.00 default cap per booking
export const DEFAULT_WALLET_BALANCE_PAISE = 120000; // ₹1,200.00 demo wallet balance

export function inrToPaise(amountInr: number): number {
  return Math.round(amountInr * 100);
}

export function paiseToInr(amountPaise: number): number {
  return Math.round(amountPaise) / 100;
}

export function formatPaise(amountPaise: number, currency: CurrencyCode = 'INR'): string {
  const meta = CURRENCY_META[currency];
  const amountInr = amountPaise / 100;
  const converted = amountInr * meta.rateFromInr;
  if (currency === 'INR') {
    const hasFraction = Math.abs(amountPaise % 100) > 0;
    return `${meta.symbol}${converted.toLocaleString(meta.locale, {
      minimumFractionDigits: hasFraction ? 2 : 0,
      maximumFractionDigits: 2,
    })}`;
  }
  return `${meta.symbol}${converted.toLocaleString(meta.locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export interface CouponValidationResult {
  valid: boolean;
  discountPaise: number;
  message: string;
  coupon?: CouponRule;
}

export function validateCouponRule(params: {
  code: string;
  coupons: CouponRule[];
  bookingType: BookingType;
  subtotalPaise: number;
  userUsageCount?: number;
  nowIso?: string;
}): CouponValidationResult {
  const cleanCode = params.code.trim().toUpperCase();
  if (!cleanCode) {
    return { valid: false, discountPaise: 0, message: 'Enter a coupon code to apply.' };
  }

  const coupon = params.coupons.find((c) => c.code.toUpperCase() === cleanCode);
  if (!coupon || !coupon.active) {
    return { valid: false, discountPaise: 0, message: `Coupon "${cleanCode}" is invalid or inactive.` };
  }

  const today = (params.nowIso || new Date().toISOString().slice(0, 10)).slice(0, 10);
  if (coupon.expiresAt < today) {
    return { valid: false, discountPaise: 0, message: `Coupon "${cleanCode}" expired on ${coupon.expiresAt}.` };
  }

  if (!coupon.applicableTypes.includes(params.bookingType)) {
    return {
      valid: false,
      discountPaise: 0,
      message: `${cleanCode} is only valid on ${coupon.applicableTypes.join(' / ')} bookings.`,
    };
  }

  const used = params.userUsageCount ?? 0;
  if (used >= coupon.perUserLimit) {
    return {
      valid: false,
      discountPaise: 0,
      message: `Usage limit reached (${coupon.perUserLimit} per account) for ${cleanCode}.`,
    };
  }

  if (params.subtotalPaise < coupon.minCartPaise) {
    return {
      valid: false,
      discountPaise: 0,
      message: `Minimum booking value of ${formatPaise(coupon.minCartPaise)} required for ${cleanCode}.`,
    };
  }

  const rawDiscount =
    coupon.discountType === 'flat'
      ? Math.round(coupon.discountValue * 100)
      : Math.round((params.subtotalPaise * coupon.discountValue) / 100);

  const discountPaise = Math.min(rawDiscount, coupon.maxDiscountPaise, params.subtotalPaise);
  return {
    valid: true,
    discountPaise,
    coupon,
    message: `Applied ${coupon.code}: saved ${formatPaise(discountPaise)}.`,
  };
}

export function calculateBookingPricingPaise(params: {
  bookingType: BookingType;
  unitBasePriceInr: number;
  adults: number;
  children?: number;
  infants?: number;
  nights?: number;
  cabinClass?: CabinClass;
  fareType?: FareType;
  roundTrip?: boolean;
  addOns?: BookingAddOnSelection[];
  couponCode?: string;
  coupons?: CouponRule[];
  couponUserUsageCount?: number;
  redeemWallet?: boolean;
  walletBalancePaise?: number;
  nowIso?: string;
}): BookingPricingPaise {
  const adults = Math.max(1, Math.floor(params.adults));
  const children = Math.max(0, Math.floor(params.children || 0));
  const infants = Math.max(0, Math.floor(params.infants || 0));
  const nights = Math.max(1, Math.floor(params.nights || 1));

  const unitPaise = inrToPaise(params.unitBasePriceInr);
  let baseFarePaise = 0;

  if (params.bookingType === 'flight') {
    const legMult = params.roundTrip ? 1.92 : 1;
    const cabinMult = CABIN_MULTIPLIERS[params.cabinClass || 'economy'];
    const adultFare = Math.round(unitPaise * legMult * cabinMult);
    const childFare = Math.round(adultFare * 0.78);
    const infantFare = Math.round(unitPaise * legMult * 0.18);
    baseFarePaise = adultFare * adults + childFare * children + infantFare * infants;
  } else if (params.bookingType === 'hotel') {
    baseFarePaise = unitPaise * nights;
  } else {
    // holiday package priced per traveller (children at 75%)
    baseFarePaise = unitPaise * adults + Math.round(unitPaise * 0.75) * children;
  }

  const fareRate = params.bookingType === 'flight' ? FARE_TYPE_DISCOUNT_RATES[params.fareType || 'regular'] : 0;
  const fareTypeDiscountPaise = Math.round(baseFarePaise * fareRate);
  const subtotalPaise = Math.max(0, baseFarePaise - fareTypeDiscountPaise);

  const addOnsPaise = (params.addOns || []).reduce(
    (sum, item) => sum + Math.max(0, Math.round(item.unitPricePaise)) * Math.max(1, Math.floor(item.quantity)),
    0,
  );

  // Tax slabs (integer paise): Flights 5%, Packages 5%, Hotels 12%
  const taxRate = params.bookingType === 'hotel' ? 0.12 : 0.05;
  const taxesPaise = Math.round((subtotalPaise + addOnsPaise) * taxRate);

  const convenienceFeePaise =
    params.bookingType === 'flight'
      ? FLIGHT_CONVENIENCE_FEE_PAISE
      : params.bookingType === 'hotel'
        ? HOTEL_CONVENIENCE_FEE_PAISE
        : PACKAGE_CONVENIENCE_FEE_PAISE;

  let couponDiscountPaise = 0;
  let couponCode: string | undefined;
  let couponMessage: string | undefined;

  if (params.couponCode && params.couponCode.trim()) {
    const check = validateCouponRule({
      code: params.couponCode,
      coupons: params.coupons || [],
      bookingType: params.bookingType,
      subtotalPaise,
      userUsageCount: params.couponUserUsageCount || 0,
      nowIso: params.nowIso,
    });
    couponMessage = check.message;
    if (check.valid) {
      couponCode = check.coupon?.code;
      couponDiscountPaise = check.discountPaise;
    }
  }

  const grossBeforeWallet = Math.max(
    0,
    subtotalPaise + addOnsPaise + taxesPaise + convenienceFeePaise - couponDiscountPaise,
  );

  const availableWallet = Math.max(0, Math.min(params.walletBalancePaise ?? DEFAULT_WALLET_BALANCE_PAISE, MAX_WALLET_REDEEM_PAISE));
  const walletRedeemedPaise = params.redeemWallet
    ? Math.min(availableWallet, Math.round(grossBeforeWallet * 0.25))
    : 0;

  const totalPayablePaise = Math.max(0, grossBeforeWallet - walletRedeemedPaise);

  return {
    baseFarePaise,
    fareTypeDiscountPaise,
    subtotalPaise,
    addOnsPaise,
    taxesPaise,
    convenienceFeePaise,
    couponDiscountPaise,
    walletRedeemedPaise,
    totalPayablePaise,
    couponCode,
    couponMessage,
  };
}

export function luhnCheck(rawCardNumber: string): boolean {
  const digits = rawCardNumber.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let doubleDigit = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (doubleDigit) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    doubleDigit = !doubleDigit;
  }
  return sum % 10 === 0;
}

export function validateCardExpiry(mmYy: string, nowDate: Date = new Date()): boolean {
  const match = /^(\d{2})\s*\/\s*(\d{2})$/.exec(mmYy.trim());
  if (!match) return false;
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  if (month < 1 || month > 12) return false;
  const currentYear = nowDate.getFullYear();
  const currentMonth = nowDate.getMonth() + 1;
  if (year < currentYear) return false;
  if (year === currentYear && month < currentMonth) return false;
  return true;
}

export function validateUpiId(upiId: string): boolean {
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(upiId.trim());
}

export function calculateRefundPaise(params: {
  totalPaidPaise: number;
  convenienceFeePaise: number;
  refundable: boolean;
  hasFreeCancellationAddon?: boolean;
  hoursUntilTravel: number;
}): CancellationPreview {
  const totalPaid = Math.max(0, Math.round(params.totalPaidPaise));
  const convFee = Math.max(0, Math.min(totalPaid, Math.round(params.convenienceFeePaise)));
  const refundablePool = Math.max(0, totalPaid - convFee);

  if (params.hasFreeCancellationAddon && params.hoursUntilTravel >= 4) {
    return {
      eligible: true,
      reason: 'Free Cancellation add-on applied — full fare refund (excluding convenience fee).',
      totalPaidPaise: totalPaid,
      cancellationFeePaise: 0,
      convenienceFeeNonRefundablePaise: convFee,
      refundAmountPaise: refundablePool,
      refundEta: 'Instant to wallet or 2–3 business days to source',
    };
  }

  if (!params.refundable) {
    // Only estimated statutory tax share (~5%) refunded on non-refundable promotional fares
    const taxOnlyRefund = Math.round(refundablePool * 0.12);
    const fee = Math.max(0, refundablePool - taxOnlyRefund);
    return {
      eligible: true,
      reason: 'Non-refundable promotional fare — only statutory taxes are refundable.',
      totalPaidPaise: totalPaid,
      cancellationFeePaise: fee,
      convenienceFeeNonRefundablePaise: convFee,
      refundAmountPaise: taxOnlyRefund,
      refundEta: '5–7 business days to original payment method',
    };
  }

  let feeRatio = 0.15;
  let reason = 'Cancelled more than 72 hours before departure (15% cancellation fee).';
  if (params.hoursUntilTravel < 24) {
    feeRatio = 0.55;
    reason = 'Cancelled within 24 hours of departure (55% cancellation fee).';
  } else if (params.hoursUntilTravel < 72) {
    feeRatio = 0.3;
    reason = 'Cancelled 24–72 hours before departure (30% cancellation fee).';
  }

  const cancellationFeePaise = Math.round(refundablePool * feeRatio);
  const refundAmountPaise = Math.max(0, refundablePool - cancellationFeePaise);

  return {
    eligible: true,
    reason,
    totalPaidPaise: totalPaid,
    cancellationFeePaise,
    convenienceFeeNonRefundablePaise: convFee,
    refundAmountPaise,
    refundEta: '2–4 business days to original source (instant to wallet)',
  };
}

export function generateIcsCalendarContent(params: {
  title: string;
  description: string;
  location: string;
  startDateIso: string; // YYYY-MM-DD
  endDateIso?: string;
}): string {
  const esc = (s: string) => s.replace(/[\r\n]+/g, ' ').replace(/,/g, '\\,').replace(/;/g, '\\;');
  const start = params.startDateIso.replace(/-/g, '') + 'T090000Z';
  const endBase = (params.endDateIso || params.startDateIso).replace(/-/g, '');
  const end = endBase + 'T180000Z';
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Safarsetu//Travel Booking//EN',
    'BEGIN:VEVENT',
    `UID:${Date.now()}@safarsetu.example`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${esc(params.title)}`,
    `DESCRIPTION:${esc(params.description)}`,
    `LOCATION:${esc(params.location)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}
