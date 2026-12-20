export type BookingType = 'flight' | 'hotel' | 'package';

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'FAILED' | 'CANCELLED' | 'REFUNDED';

export type PaymentMethod = 'upi' | 'card' | 'netbanking' | 'wallet' | 'emi';

export type PaymentStatus = 'INITIATED' | 'SUCCEEDED' | 'FAILED' | 'PENDING';

export interface CouponRule {
  code: string;
  title: string;
  description: string;
  discountType: 'percent' | 'flat';
  discountValue: number; // percent (0-100) or flat INR
  minCartPaise: number;
  maxDiscountPaise: number;
  expiresAt: string; // ISO date YYYY-MM-DD
  perUserLimit: number;
  applicableTypes: BookingType[];
  active: boolean;
}

export interface BookingTraveller {
  id: string;
  type: 'adult' | 'child' | 'infant';
  title: 'Mr' | 'Ms' | 'Mrs' | 'Dr';
  firstName: string;
  lastName: string;
  gender: 'male' | 'female' | 'other';
  dateOfBirth: string;
  nationality: string;
  passportNumber?: string;
  passportExpiry?: string;
}

export interface BookingContact {
  email: string;
  countryCode: string;
  phone: string;
}

export interface BookingGstDetails {
  companyName: string;
  gstNumber: string;
  billingEmail: string;
}

export interface BookingAddOnSelection {
  id: string;
  label: string;
  category: 'baggage' | 'meal' | 'seat' | 'insurance' | 'flex' | 'transfer' | 'hotel';
  unitPricePaise: number;
  quantity: number;
}

export interface BookingPricingPaise {
  baseFarePaise: number;
  fareTypeDiscountPaise: number;
  subtotalPaise: number;
  addOnsPaise: number;
  taxesPaise: number;
  convenienceFeePaise: number;
  couponDiscountPaise: number;
  walletRedeemedPaise: number;
  totalPayablePaise: number;
  couponCode?: string;
  couponMessage?: string;
}

export interface SeatHoldRecord {
  id: string;
  bookingId: string;
  itemType: BookingType;
  itemId: string;
  heldSeats: string[];
  expiresAt: number; // epoch ms
  released: boolean;
}

export interface PaymentRecord {
  id: string;
  bookingId: string;
  gateway: string;
  gatewayOrderId: string;
  method: PaymentMethod;
  amountPaise: number;
  status: PaymentStatus;
  idempotencyKey: string;
  reference: string;
  maskedDetail?: string; // e.g. "UPI · name@okaxis" or "Card •••• 4242"
  createdAt: string;
  updatedAt: string;
}

export interface CancellationPreview {
  eligible: boolean;
  reason: string;
  totalPaidPaise: number;
  cancellationFeePaise: number;
  convenienceFeeNonRefundablePaise: number;
  refundAmountPaise: number;
  refundEta: string;
}

export interface BookingItinerarySnapshot {
  itemId: string;
  title: string;
  subtitle: string;
  from?: string;
  to?: string;
  travelDate: string;
  returnDate?: string;
  departureTime?: string;
  arrivalTime?: string;
  nights?: number;
  roomName?: string;
  mealPlan?: string;
  cabinClass?: string;
  fareType?: string;
  international?: boolean;
  refundable: boolean;
  baggageSummary?: string;
  policiesSummary: string;
  unitBasePriceInr: number;
  travellerCount: number;
}

export interface BookingRecord {
  id: string;
  pnr: string;
  userId?: string;
  type: BookingType;
  status: BookingStatus;
  snapshot: BookingItinerarySnapshot;
  travellers: BookingTraveller[];
  contact: BookingContact;
  gstDetails?: BookingGstDetails;
  addOns: BookingAddOnSelection[];
  seats: string[];
  pricing: BookingPricingPaise;
  walletRequested: boolean;
  priceChangedAlert?: {
    previousTotalPaise: number;
    currentTotalPaise: number;
    message: string;
  };
  holdExpiresAt: number;
  holdExpired?: boolean;
  payment?: PaymentRecord;
  modifyRequest?: {
    requestedDate: string;
    notes: string;
    requestedAt: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
  };
  reviewSubmitted?: boolean;
  cancellation?: {
    cancelledAt: string;
    refundAmountPaise: number;
    cancellationFeePaise: number;
    reason: string;
  };
  notificationsSent?: {
    emailTo: string;
    smsTo: string;
    sentAt: string;
  };
  createdAt: string;
  updatedAt: string;
}
