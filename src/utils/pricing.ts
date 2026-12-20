import type {
  CabinClass,
  CurrencyCode,
  FareType,
  OfferDeal,
  PriceBreakdown,
  TravellerCount,
} from '../types/travel.ts';

export const CURRENCY_META: Record<
  CurrencyCode,
  { symbol: string; rateFromInr: number; label: string; locale: string }
> = {
  INR: { symbol: '₹', rateFromInr: 1, label: 'INR (₹)', locale: 'en-IN' },
  USD: { symbol: '$', rateFromInr: 0.0119, label: 'USD ($)', locale: 'en-US' },
  EUR: { symbol: '€', rateFromInr: 0.0109, label: 'EUR (€)', locale: 'en-IE' },
  GBP: { symbol: '£', rateFromInr: 0.0094, label: 'GBP (£)', locale: 'en-GB' },
  AED: { symbol: 'AED ', rateFromInr: 0.0437, label: 'AED', locale: 'en-AE' },
};

export const CABIN_MULTIPLIERS: Record<CabinClass, number> = {
  economy: 1,
  'premium-economy': 1.45,
  business: 2.35,
  first: 3.4,
};

export const FARE_TYPE_DISCOUNT_RATES: Record<FareType, number> = {
  regular: 0,
  student: 0.1,
  senior: 0.12,
};

export const CONVENIENCE_FEE_INR = 299;
export const FLIGHT_GST_RATE = 0.05;

export function convertCurrency(amountInr: number, currency: CurrencyCode): number {
  const { rateFromInr } = CURRENCY_META[currency];
  return amountInr * rateFromInr;
}

export function formatMoney(amountInr: number, currency: CurrencyCode = 'INR'): string {
  const meta = CURRENCY_META[currency];
  const converted = Math.round(convertCurrency(amountInr, currency));
  return `${meta.symbol}${converted.toLocaleString(meta.locale)}`;
}

export function calculateFlightPrice(params: {
  baseFarePerAdultInr: number;
  travellers: TravellerCount;
  cabinClass: CabinClass;
  fareType: FareType;
  roundTrip?: boolean;
  addOnsInr?: number;
  couponCode?: string;
  availableOffers?: OfferDeal[];
}): PriceBreakdown {
  const adults = Math.max(1, params.travellers.adults);
  const children = Math.max(0, params.travellers.children);
  const infants = Math.max(0, params.travellers.infants);

  const legMultiplier = params.roundTrip ? 1.92 : 1;
  const cabinMultiplier = CABIN_MULTIPLIERS[params.cabinClass];
  const adultLegBase = params.baseFarePerAdultInr * legMultiplier * cabinMultiplier;

  const baseFareInr = Math.round(
    adultLegBase * adults + adultLegBase * 0.78 * children + params.baseFarePerAdultInr * 0.18 * legMultiplier * infants,
  );

  const discountRate = FARE_TYPE_DISCOUNT_RATES[params.fareType];
  const fareTypeDiscountInr = Math.round(baseFareInr * discountRate);
  const subtotalInr = Math.max(0, baseFareInr - fareTypeDiscountInr);

  const gstInr = Math.round(subtotalInr * FLIGHT_GST_RATE);
  const taxesAndFeesInr = gstInr + CONVENIENCE_FEE_INR;
  const addOnsInr = Math.max(0, Math.round(params.addOnsInr || 0));

  let couponDiscountInr = 0;
  let couponApplied: string | undefined;
  let couponMessage: string | undefined;

  const cleanCode = (params.couponCode || '').trim().toUpperCase();
  if (cleanCode && params.availableOffers && params.availableOffers.length > 0) {
    const matched = params.availableOffers.find((offer) => offer.code.toUpperCase() === cleanCode);
    if (!matched) {
      couponMessage = `Coupon "${cleanCode}" is not recognized.`;
    } else if (subtotalInr < matched.minBookingInr) {
      couponMessage = `Minimum booking value of ₹${matched.minBookingInr.toLocaleString('en-IN')} required for ${cleanCode}.`;
    } else {
      const rawDiscount =
        matched.discountType === 'flat'
          ? matched.discountValue
          : (subtotalInr * matched.discountValue) / 100;
      couponDiscountInr = Math.round(Math.min(rawDiscount, matched.maxDiscountInr));
      couponApplied = matched.code;
      couponMessage = `Saved ₹${couponDiscountInr.toLocaleString('en-IN')} with ${matched.code}.`;
    }
  }

  const totalInr = Math.max(0, subtotalInr + taxesAndFeesInr + addOnsInr - couponDiscountInr);

  return {
    baseFareInr,
    cabinMultiplier,
    subtotalInr,
    fareTypeDiscountInr,
    taxesAndFeesInr,
    addOnsInr,
    couponDiscountInr,
    totalInr,
    couponApplied,
    couponMessage,
  };
}
