import type {
  BusRoute,
  CabOption,
  DestinationHighlight,
  FareCalendarDay,
  Flight,
  HolidayPackage,
  Hotel,
  LocationOption,
  OfferDeal,
  PaginationMeta,
  Testimonial,
  TrainRoute,
  TravelMode,
} from '../types/travel.ts';

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const errBody = (await res.json()) as { message?: string };
      if (errBody?.message) msg = errBody.message;
    } catch {
      // ignore non-json error bodies
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export interface FlightQueryParams {
  from?: string;
  to?: string;
  stops?: string;
  airline?: string;
  minPrice?: number;
  maxPrice?: number;
  depSlot?: string;
  arrSlot?: string;
  refundable?: boolean;
  sort?: string;
  page?: number;
  pageSize?: number;
}

export interface HotelQueryParams {
  city?: string;
  locality?: string;
  stars?: number;
  minRating?: number;
  minPrice?: number;
  maxPrice?: number;
  amenities?: string[];
  freeCancel?: boolean;
  payAtHotel?: boolean;
  sort?: string;
  page?: number;
  pageSize?: number;
}

export interface PackageQueryParams {
  destination?: string;
  region?: string;
  duration?: string;
  theme?: string;
  maxPrice?: number;
  sort?: string;
  page?: number;
  pageSize?: number;
}

export const api = {
  searchLocations: (q: string, mode: TravelMode = 'flights') =>
    getJson<{ items: LocationOption[] }>(
      `/api/locations?q=${encodeURIComponent(q)}&mode=${encodeURIComponent(mode)}`,
    ),
  getFareCalendar: (from: string, to: string, month: string) =>
    getJson<{ from: string; to: string; month: string; days: FareCalendarDay[] }>(
      `/api/fare-calendar?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&month=${encodeURIComponent(month)}`,
    ),
  getOffers: (category = 'all') =>
    getJson<{ items: OfferDeal[] }>(`/api/offers?category=${encodeURIComponent(category)}`),
  getDestinations: () => getJson<{ items: DestinationHighlight[] }>('/api/destinations'),
  getTestimonials: () => getJson<{ items: Testimonial[] }>('/api/testimonials'),
  getFlights: (params?: FlightQueryParams) => {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.stops) qs.set('stops', params.stops);
    if (params?.airline) qs.set('airline', params.airline);
    if (params?.minPrice !== undefined) qs.set('minPrice', String(params.minPrice));
    if (params?.maxPrice !== undefined) qs.set('maxPrice', String(params.maxPrice));
    if (params?.depSlot && params.depSlot !== 'all') qs.set('depSlot', params.depSlot);
    if (params?.arrSlot && params.arrSlot !== 'all') qs.set('arrSlot', params.arrSlot);
    if (params?.refundable) qs.set('refundable', 'true');
    if (params?.sort) qs.set('sort', params.sort);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
    return getJson<
      PaginationMeta & {
        items: Flight[];
        facets: { airlines: string[]; maxPrice: number; routeMatches: number };
      }
    >(`/api/flights?${qs.toString()}`);
  },
  getHotels: (params?: HotelQueryParams) => {
    const qs = new URLSearchParams();
    if (params?.city) qs.set('city', params.city);
    if (params?.locality) qs.set('locality', params.locality);
    if (params?.stars) qs.set('stars', String(params.stars));
    if (params?.minRating) qs.set('minRating', String(params.minRating));
    if (params?.minPrice !== undefined) qs.set('minPrice', String(params.minPrice));
    if (params?.maxPrice !== undefined) qs.set('maxPrice', String(params.maxPrice));
    if (params?.amenities && params.amenities.length > 0) {
      qs.set('amenities', params.amenities.join(','));
    }
    if (params?.freeCancel) qs.set('freeCancel', 'true');
    if (params?.payAtHotel) qs.set('payAtHotel', 'true');
    if (params?.sort) qs.set('sort', params.sort);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
    return getJson<
      PaginationMeta & {
        items: Hotel[];
        facets: { localities: string[]; maxPrice: number };
      }
    >(`/api/hotels?${qs.toString()}`);
  },
  getHotelById: (id: string) =>
    getJson<{ hotel: Hotel; similarHotels: Hotel[] }>(`/api/hotels/${encodeURIComponent(id)}`),
  markReviewHelpful: async (hotelId: string, reviewId: string) => {
    const res = await fetch(
      `/api/hotels/${encodeURIComponent(hotelId)}/reviews/${encodeURIComponent(reviewId)}/helpful`,
      { method: 'POST' },
    );
    if (!res.ok) throw new Error('Unable to record vote.');
    return res.json() as Promise<{ ok: boolean; reviewId: string; helpfulCount: number }>;
  },
  getPackages: (params?: PackageQueryParams) => {
    const qs = new URLSearchParams();
    if (params?.destination) qs.set('destination', params.destination);
    if (params?.region) qs.set('region', params.region);
    if (params?.duration) qs.set('duration', params.duration);
    if (params?.theme && params.theme !== 'all') qs.set('theme', params.theme);
    if (params?.maxPrice !== undefined) qs.set('maxPrice', String(params.maxPrice));
    if (params?.sort) qs.set('sort', params.sort);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
    return getJson<
      PaginationMeta & {
        items: HolidayPackage[];
        facets: { themes: string[]; maxPrice: number };
      }
    >(`/api/packages?${qs.toString()}`);
  },
  getPackageById: (id: string) =>
    getJson<{ package: HolidayPackage; relatedPackages: HolidayPackage[] }>(
      `/api/packages/${encodeURIComponent(id)}`,
    ),
  submitPackageEnquiry: async (
    id: string,
    payload: {
      name: string;
      email: string;
      phone: string;
      travellers: number;
      preferredDate: string;
      notes?: string;
    },
  ) => {
    const res = await fetch(`/api/packages/${encodeURIComponent(id)}/enquire`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { ok: boolean; message: string; reference?: string };
    if (!res.ok) throw new Error(data.message || 'Enquiry failed.');
    return data;
  },
  getTrains: (params?: { from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    return getJson<{ total: number; items: TrainRoute[] }>(`/api/trains?${qs.toString()}`);
  },
  getCabs: () => getJson<{ total: number; items: CabOption[] }>('/api/cabs'),
  getBuses: (params?: { from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    return getJson<{ total: number; items: BusRoute[] }>(`/api/buses?${qs.toString()}`);
  },
  subscribeNewsletter: async (email: string) => {
    const res = await fetch('/api/newsletter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = (await res.json()) as { ok: boolean; message: string; alreadySubscribed?: boolean };
    if (!res.ok) throw new Error(data.message || 'Subscription failed');
    return data;
  },
  getCoupons: () => getJson<{ items: import('../types/booking.ts').CouponRule[] }>('/api/coupons'),
  getBookingAddOns: () =>
    getJson<{
      items: { id: string; label: string; category: string; unitPricePaise: number }[];
      walletBalancePaise: number;
    }>('/api/booking-addons'),
  listBookings: (email?: string) =>
    getJson<{ items: import('../types/booking.ts').BookingRecord[] }>(
      `/api/bookings${email ? `?email=${encodeURIComponent(email)}` : ''}`,
    ),
  createBooking: async (payload: Record<string, unknown>) => {
    const res = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      ok: boolean;
      booking?: import('../types/booking.ts').BookingRecord;
      message?: string;
    };
    if (!res.ok || !data.booking) throw new Error(data.message || 'Could not create booking.');
    return data.booking;
  },
  getBookingById: (id: string) =>
    getJson<{
      ok: boolean;
      booking: import('../types/booking.ts').BookingRecord;
      refundPreview: import('../types/booking.ts').CancellationPreview;
    }>(`/api/bookings/${encodeURIComponent(id)}`),
  applyCouponToBooking: async (id: string, couponCode: string, redeemWallet?: boolean) => {
    const res = await fetch(`/api/bookings/${encodeURIComponent(id)}/apply-coupon`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ couponCode, redeemWallet }),
    });
    const data = (await res.json()) as {
      ok: boolean;
      booking?: import('../types/booking.ts').BookingRecord;
      message?: string;
    };
    if (!res.ok || !data.booking) throw new Error(data.message || 'Coupon could not be applied.');
    return { booking: data.booking, message: data.message || 'Coupon updated.' };
  },
  initiatePayment: async (payload: {
    bookingId: string;
    method: import('../types/booking.ts').PaymentMethod;
    idempotencyKey: string;
    upiId?: string;
    cardLast4?: string;
    bankName?: string;
  }) => {
    const res = await fetch('/api/payments/initiate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      ok: boolean;
      payment: import('../types/booking.ts').PaymentRecord;
      orderSignature?: string;
      booking: import('../types/booking.ts').BookingRecord;
      message?: string;
    };
    if (!res.ok) throw new Error(data.message || 'Payment initiation failed.');
    return data;
  },
  verifyPayment: async (payload: {
    bookingId: string;
    paymentId: string;
    signature?: string;
    simulateOutcome: 'success' | 'failure' | 'pending';
  }) => {
    const res = await fetch('/api/payments/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      ok: boolean;
      status: import('../types/booking.ts').PaymentStatus;
      message: string;
      booking: import('../types/booking.ts').BookingRecord;
      payment: import('../types/booking.ts').PaymentRecord;
    };
    return data;
  },
  cancelBooking: async (id: string, opts: { preview?: boolean; reason?: string }) => {
    const res = await fetch(`/api/bookings/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(opts),
    });
    const data = (await res.json()) as {
      ok: boolean;
      booking?: import('../types/booking.ts').BookingRecord;
      preview?: import('../types/booking.ts').CancellationPreview;
      message?: string;
    };
    if (!res.ok) throw new Error(data.message || 'Cancellation request failed.');
    return data;
  },
  getTicketPdfUrl: (id: string) => `/api/bookings/${encodeURIComponent(id)}/ticket`,
};
