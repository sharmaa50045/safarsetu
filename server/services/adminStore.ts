import crypto from 'node:crypto';
import type {
  AdminAuditEntry,
  AdminBanner,
  AdminRole,
  AdminSupportTicket,
  BlogPost,
  BroadcastRecord,
  CmsPage,
  FaqItem,
  ModeratedReview,
  NotificationTemplate,
  RateCalendarEntry,
  RefundQueueItem,
  SafeAdminUser,
  ScheduledReportConfig,
  SiteSettings,
} from '../../src/types/admin.ts';
import type { BookingRecord, CouponRule } from '../../src/types/booking.ts';
import type { DestinationHighlight, OfferDeal } from '../../src/types/travel.ts';
import { getPermissionsForRole } from '../../src/utils/adminPermissions.ts';
import { SEED_DESTINATIONS, SEED_OFFERS } from '../data/seedTransitAndOffers.ts';
import { bookingsMap, SEED_COUPONS } from './bookingStore.ts';

export interface StoredAdminUser {
  id: string;
  fullName: string;
  email: string;
  passwordHash: string;
  role: AdminRole;
  totpSecretEncrypted: string | null;
  totpPendingSecretEncrypted: string | null;
  totpEnabled: boolean;
  active: boolean;
  failedLogins: number;
  lockedUntil: number | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface StoredAdminSession {
  id: string;
  adminId: string;
  ip: string;
  lastActiveAt: number;
  expiresAt: number;
  revokedAt: number | null;
  createdAt: string;
}

export interface AdminManagedMeta {
  deletedHotels: Set<string>;
  unpublishedHotels: Set<string>;
  disabledFlights: Set<string>;
  featuredPackages: Set<string>;
  deletedBookings: Set<string>;
  blockedUsers: Set<string>;
  deletedUsers: Set<string>;
  hotelGalleries: Map<string, string[]>;
  packageDepartures: Map<string, { date: string; priceInr: number; seats: number }[]>;
}

export const ADMIN_INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
export const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

const g = globalThis as typeof globalThis & {
  __ssAdminStore?: {
    admins: Map<string, StoredAdminUser>;
    sessions: Map<string, StoredAdminSession>;
    auditLogs: AdminAuditEntry[];
    banners: AdminBanner[];
    cmsPages: CmsPage[];
    blogPosts: BlogPost[];
    faqs: FaqItem[];
    broadcasts: BroadcastRecord[];
    templates: NotificationTemplate[];
    rateCalendar: Map<string, RateCalendarEntry>;
    refundQueue: RefundQueueItem[];
    supportTickets: AdminSupportTicket[];
    reviews: ModeratedReview[];
    scheduledReports: ScheduledReportConfig[];
    cannedReplies: { id: string; title: string; body: string }[];
    settings: SiteSettings;
    offers: OfferDeal[];
    coupons: CouponRule[];
    destinations: DestinationHighlight[];
    meta: AdminManagedMeta;
    seededSampleData: boolean;
  };
};

function defaultSettings(): SiteSettings {
  return {
    siteName: 'Safarsetu',
    logoUrl: '',
    gstFlightPercent: 5,
    gstHotelPercent: 12,
    gstPackagePercent: 5,
    convenienceFeeFlightInr: 299,
    convenienceFeeHotelInr: 199,
    cancellationEarlyFeePercent: 15,
    cancellationLateFeePercent: 55,
    paymentGateway: 'mock',
    emailProvider: 'mock',
    smsProvider: 'mock',
    maintenanceMode: false,
    maintenanceMessage:
      'Safarsetu is undergoing scheduled maintenance to upgrade booking performance. Please check back shortly.',
    updatedAt: new Date().toISOString(),
  };
}

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

function daysFromNowDate(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

const store: NonNullable<typeof g.__ssAdminStore> = (g.__ssAdminStore ??= {
  admins: new Map<string, StoredAdminUser>(),
  sessions: new Map<string, StoredAdminSession>(),
  auditLogs: [] as AdminAuditEntry[],
  banners: [
    {
      id: 'bn-001',
      title: 'Monsoon Escapes Across India',
      subtitle: 'Flat 15% off boutique resorts in Goa, Coorg & Udaipur',
      ctaLabel: 'Explore Deals',
      ctaLink: '/holidays?destination=Goa',
      imageUrl: 'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=1200&q=80',
      placement: 'carousel',
      startDate: daysAgoIso(15).slice(0, 10),
      endDate: daysFromNowDate(60),
      active: true,
      sortOrder: 1,
    },
    {
      id: 'bn-002',
      title: 'Zero Convenience Fee on First Flight',
      subtitle: 'Use code SAFARFIRST on domestic routes above ₹4,000',
      ctaLabel: 'Search Flights',
      ctaLink: '/flights/search?from=DEL&to=BOM',
      imageUrl: 'https://images.unsplash.com/photo-1436491865332-7a61a109cc05?auto=format&fit=crop&w=1200&q=80',
      placement: 'promo',
      startDate: daysAgoIso(10).slice(0, 10),
      endDate: daysFromNowDate(45),
      active: true,
      sortOrder: 2,
    },
  ],
  cmsPages: [
    {
      id: 'pg-about',
      slug: 'about',
      title: 'About Safarsetu',
      body: 'Safarsetu connects Indian travellers to domestic and international flights, curated stays, and handcrafted holiday packages with transparent pricing and 24×7 support.',
      seoTitle: 'About Safarsetu — Trusted Indian Travel Platform',
      seoDescription: 'Learn how Safarsetu simplifies flights, hotels, and holiday bookings across India.',
      status: 'published',
      updatedAt: daysAgoIso(4),
    },
    {
      id: 'pg-terms',
      slug: 'terms',
      title: 'Terms & Conditions',
      body: 'All bookings are subject to airline, hotel, or operator fare rules displayed during checkout. Refunds follow the cancellation tier shown before confirmation.',
      seoTitle: 'Terms & Conditions | Safarsetu',
      seoDescription: 'Read Safarsetu booking terms, fare rules, and cancellation policies.',
      status: 'published',
      updatedAt: daysAgoIso(12),
    },
    {
      id: 'pg-privacy',
      slug: 'privacy',
      title: 'Privacy Policy',
      body: 'Safarsetu protects traveller data with strict access controls, encrypted storage for passport details, and zero storage of raw card numbers or CVVs.',
      seoTitle: 'Privacy Policy | Safarsetu',
      seoDescription: 'How Safarsetu collects, encrypts, and protects personal travel information.',
      status: 'published',
      updatedAt: daysAgoIso(9),
    },
  ],
  blogPosts: [
    {
      id: 'blg-001',
      slug: 'weekend-guide-udaipur-lakes',
      title: 'A 3-Day Weekend Guide to Udaipur’s Lakes & Palaces',
      excerpt: 'Plan sunrise boat rides, heritage haveli stays, and rooftop dining without rushing.',
      contentHtml: '<p>Start your morning at Fateh Sagar Lake before exploring the City Palace courtyard. Reserve sunset dinner overlooking Lake Pichola for sweeping views.</p>',
      author: 'Content Desk',
      category: 'Destinations',
      coverImage: 'https://images.unsplash.com/photo-1599661046289-e31897846e41?auto=format&fit=crop&w=1000&q=80',
      seoTitle: '3-Day Udaipur Travel Guide | Safarsetu',
      seoDescription: 'Top sights, heritage hotels, and dining tips for a relaxed Udaipur weekend.',
      status: 'published',
      publishedAt: daysAgoIso(6),
    },
    {
      id: 'blg-002',
      slug: 'smart-packing-kerala-backwaters',
      title: 'Packing Smart for Kerala Backwaters & Hill Stations',
      excerpt: 'Light breathable cottons, monsoon layers, and essentials for houseboat nights.',
      contentHtml: '<p>Alleppey stays humid year-round while Munnar dips cool at night. Carry quick-dry fabrics, a light shell jacket, and reef-safe sunscreen.</p>',
      author: 'Content Desk',
      category: 'Tips',
      coverImage: 'https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?auto=format&fit=crop&w=1000&q=80',
      seoTitle: 'Kerala Packing Guide | Safarsetu',
      seoDescription: 'What to pack for Kerala houseboats, beaches, and tea plantations.',
      status: 'draft',
      publishedAt: daysAgoIso(2),
    },
  ],
  faqs: [
    {
      id: 'faq-001',
      category: 'Refunds',
      question: 'How fast are wallet refunds credited after cancellation?',
      answer: 'Wallet refunds are credited instantly once approved, while card and UPI bank reversals take 5–7 working days.',
      active: true,
      sortOrder: 1,
    },
    {
      id: 'faq-002',
      category: 'Bookings',
      question: 'Can I modify traveller names after booking?',
      answer: 'Minor spelling corrections are allowed by most airlines. Raise a ticket with your PNR and ID copy for quick assistance.',
      active: true,
      sortOrder: 2,
    },
  ],
  broadcasts: [
    {
      id: 'brc-001',
      channel: 'email',
      segment: 'all_users',
      subject: 'Festive Domestic Fare Drop — Up to ₹2,000 Off',
      bodyTemplate: 'Hi {{name}}, festive flights and stays are now open with code SAFARFIRST.',
      recipientCount: 1420,
      status: 'SENT',
      sentBy: 'content@safarsetu.local',
      sentAt: daysAgoIso(5),
    },
  ],
  templates: [
    {
      id: 'tpl-001',
      key: 'booking_confirmed',
      name: 'Booking Confirmation',
      channel: 'email',
      subject: 'Booking {{booking_id}} Confirmed — Safarsetu',
      body: 'Hi {{name}}, your booking {{booking_id}} is confirmed. Download your e-ticket anytime from My Trips.',
      variables: ['{{name}}', '{{booking_id}}', '{{route}}'],
      updatedAt: daysAgoIso(14),
    },
    {
      id: 'tpl-002',
      key: 'refund_processed',
      name: 'Refund Processed',
      channel: 'sms',
      subject: 'Refund Update',
      body: 'Safarsetu: Hi {{name}}, refund for {{booking_id}} has been initiated to your original payment method.',
      variables: ['{{name}}', '{{booking_id}}', '{{amount}}'],
      updatedAt: daysAgoIso(8),
    },
  ],
  rateCalendar: new Map<string, RateCalendarEntry>(),
  refundQueue: [
    {
      id: 'rfd-001',
      bookingId: 'bk-sample-104',
      pnr: 'SF94K2',
      customerName: 'Vikram Deshmukh',
      customerEmail: 'vikram.d@example.com',
      amountPaise: 412000,
      reason: 'Airline schedule change > 2 hours',
      status: 'PENDING',
      requestedAt: daysAgoIso(1),
    },
    {
      id: 'rfd-002',
      bookingId: 'bk-sample-109',
      pnr: 'SF88M7',
      customerName: 'Neha Kulkarni',
      customerEmail: 'neha.k@example.com',
      amountPaise: 685000,
      reason: 'Free cancellation add-on claim',
      status: 'PENDING',
      requestedAt: daysAgoIso(0),
    },
  ],
  supportTickets: [
    {
      id: 'tkt-adm-1',
      reference: 'SST-2041',
      userId: 'usr-demo-1',
      userName: 'Priya Menon',
      userEmail: 'priya.m@example.com',
      bookingId: 'bk-sample-101',
      subject: 'Need GST invoice copy for Mumbai flight',
      category: 'booking',
      message: 'Please re-send the tax invoice with our company GSTIN.',
      status: 'OPEN',
      priority: 'HIGH',
      assignedTo: 'support@safarsetu.local',
      internalNotes: [
        { author: 'support@safarsetu.local', text: 'Verified GSTIN format; regenerating invoice.', createdAt: daysAgoIso(0) },
      ],
      slaDueAt: new Date(Date.now() + 3 * 3600_000).toISOString(),
      createdAt: daysAgoIso(0),
      updatedAt: daysAgoIso(0),
    },
    {
      id: 'tkt-adm-2',
      reference: 'SST-2038',
      userId: 'usr-demo-2',
      userName: 'Kabir Malhotra',
      userEmail: 'kabir.m@example.com',
      bookingId: 'bk-sample-104',
      subject: 'Refund status for rescheduled flight',
      category: 'refund',
      message: 'Cancelled yesterday after departure shift. Kindly confirm timeline.',
      status: 'IN_PROGRESS',
      priority: 'URGENT',
      assignedTo: 'support@safarsetu.local',
      internalNotes: [],
      slaDueAt: new Date(Date.now() + 90 * 60_000).toISOString(),
      createdAt: daysAgoIso(1),
      updatedAt: daysAgoIso(0),
    },
    {
      id: 'tkt-adm-3',
      reference: 'SST-2030',
      userId: 'usr-demo-3',
      userName: 'Riya Chatterjee',
      userEmail: 'riya.c@example.com',
      subject: 'Clarification on Kerala houseboat meal plan',
      category: 'other',
      message: 'Does half-board include vegetarian lunch on Day 2?',
      status: 'RESOLVED',
      priority: 'LOW',
      assignedTo: 'support@safarsetu.local',
      internalNotes: [],
      slaDueAt: daysAgoIso(1),
      createdAt: daysAgoIso(3),
      updatedAt: daysAgoIso(2),
    },
  ],
  reviews: [
    {
      id: 'rev-adm-1',
      itemType: 'hotel',
      itemId: 'ht-001',
      itemName: 'Coral Bay Resort & Spa',
      userName: 'Siddharth Joshi',
      rating: 5,
      title: 'Immaculate oceanfront suites',
      comment: 'Check-in was effortless and breakfast spread had authentic Goan dishes.',
      status: 'PENDING',
      createdAt: daysAgoIso(1),
    },
    {
      id: 'rev-adm-2',
      itemType: 'package',
      itemId: 'pkg-001',
      itemName: 'Royal Rajasthan Heritage Trail',
      userName: 'Meera Nair',
      rating: 4,
      title: 'Well-paced 6-day itinerary',
      comment: 'Loved Udaipur and Jaipur palaces. Driver was punctual every day.',
      status: 'APPROVED',
      brandReply: 'Thank you for travelling with Safarsetu, Meera! We are glad you enjoyed Rajasthan.',
      repliedAt: daysAgoIso(1),
      createdAt: daysAgoIso(3),
    },
    {
      id: 'rev-adm-3',
      itemType: 'flight',
      itemId: 'fl-002',
      itemName: 'IndiGo 6E-204 DEL → BOM',
      userName: 'Arjun Patel',
      rating: 2,
      title: 'Minor boarding delay',
      comment: 'Flight departed 40 minutes late though crew kept passengers updated.',
      status: 'FLAGGED',
      createdAt: daysAgoIso(2),
    },
  ],
  scheduledReports: [
    {
      id: 'sr-001',
      reportType: 'sales',
      frequency: 'daily',
      recipients: 'finance@safarsetu.local',
      format: 'csv',
      enabled: true,
      lastRunAt: daysAgoIso(1),
    },
    {
      id: 'sr-002',
      reportType: 'gst',
      frequency: 'weekly',
      recipients: 'accounts@safarsetu.local',
      format: 'pdf',
      enabled: true,
      lastRunAt: daysAgoIso(6),
    },
  ],
  cannedReplies: [
    {
      id: 'can-001',
      title: 'Refund timeline',
      body: 'Your eligible refund has been initiated. Wallet credits appear immediately; bank/UPI settlements complete in 5–7 business days.',
    },
    {
      id: 'can-002',
      title: 'GST invoice resent',
      body: 'We have regenerated your GST tax invoice and emailed a PDF copy to your registered booking email address.',
    },
  ],
  settings: defaultSettings(),
  offers: SEED_OFFERS.map((o) => ({ ...o })),
  coupons: SEED_COUPONS.map((c) => ({ ...c })),
  destinations: SEED_DESTINATIONS.map((d) => ({ ...d })),
  meta: {
    deletedHotels: new Set<string>(),
    unpublishedHotels: new Set<string>(),
    disabledFlights: new Set<string>(),
    featuredPackages: new Set<string>(['pkg-001', 'pkg-002', 'pkg-004']),
    deletedBookings: new Set<string>(),
    blockedUsers: new Set<string>(),
    deletedUsers: new Set<string>(),
    hotelGalleries: new Map<string, string[]>(),
    packageDepartures: new Map<string, { date: string; priceInr: number; seats: number }[]>(),
  },
  seededSampleData: false,
});

// Seed realistic sample bookings once so analytics charts & reports are rich out of the box
export function ensureSampleReportData() {
  if (store.seededSampleData) return;
  store.seededSampleData = true;

  const samples: {
    id: string;
    pnr: string;
    type: 'flight' | 'hotel' | 'package';
    title: string;
    subtitle: string;
    from?: string;
    to?: string;
    daysAgo: number;
    amountInr: number;
    status: BookingRecord['status'];
    method: 'upi' | 'card' | 'netbanking' | 'wallet';
    email: string;
    name: string;
    coupon?: string;
    discountInr?: number;
  }[] = [
    { id: 'bk-sample-101', pnr: 'SF72A1', type: 'flight', title: 'DEL → BOM', subtitle: 'Air India AI-805', from: 'DEL', to: 'BOM', daysAgo: 0, amountInr: 6450, status: 'CONFIRMED', method: 'upi', email: 'priya.m@example.com', name: 'Priya Menon', coupon: 'SAFARFIRST', discountInr: 500 },
    { id: 'bk-sample-102', pnr: 'SF72B4', type: 'hotel', title: 'Coral Bay Resort & Spa', subtitle: 'Goa · 2 nights', from: 'Goa', to: 'Goa', daysAgo: 1, amountInr: 14800, status: 'CONFIRMED', method: 'card', email: 'arjun.k@example.com', name: 'Arjun Kapoor', coupon: 'STAY20', discountInr: 1500 },
    { id: 'bk-sample-103', pnr: 'SF72C8', type: 'package', title: 'Royal Rajasthan Heritage Trail', subtitle: 'Jaipur & Udaipur · 5N/6D', from: 'DEL', to: 'Jaipur', daysAgo: 2, amountInr: 32500, status: 'CONFIRMED', method: 'netbanking', email: 'meera.n@example.com', name: 'Meera Nair' },
    { id: 'bk-sample-104', pnr: 'SF94K2', type: 'flight', title: 'BLR → DEL', subtitle: 'IndiGo 6E-213', from: 'BLR', to: 'DEL', daysAgo: 3, amountInr: 5200, status: 'CANCELLED', method: 'upi', email: 'vikram.d@example.com', name: 'Vikram Deshmukh' },
    { id: 'bk-sample-105', pnr: 'SF75D9', type: 'flight', title: 'BOM → GOI', subtitle: 'Vistara UK-847', from: 'BOM', to: 'GOI', daysAgo: 4, amountInr: 4890, status: 'CONFIRMED', method: 'wallet', email: 'kavita.s@example.com', name: 'Kavita Shah' },
    { id: 'bk-sample-106', pnr: 'SF76E2', type: 'hotel', title: 'Lakeview Heritage Haveli', subtitle: 'Udaipur · 3 nights', from: 'Udaipur', to: 'Udaipur', daysAgo: 5, amountInr: 19200, status: 'CONFIRMED', method: 'card', email: 'rohit.b@example.com', name: 'Rohit Bansal', coupon: 'STAY20', discountInr: 1200 },
    { id: 'bk-sample-107', pnr: 'SF77F6', type: 'flight', title: 'DEL → DXB', subtitle: 'Emirates EK-511', from: 'DEL', to: 'DXB', daysAgo: 6, amountInr: 22400, status: 'CONFIRMED', method: 'card', email: 'sonal.p@example.com', name: 'Sonal Patel' },
    { id: 'bk-sample-108', pnr: 'SF78G3', type: 'flight', title: 'MAA → BLR', subtitle: 'AirAsia I5-741', from: 'MAA', to: 'BLR', daysAgo: 7, amountInr: 3150, status: 'FAILED', method: 'upi', email: 'dev.r@example.com', name: 'Dev Reddy' },
    { id: 'bk-sample-109', pnr: 'SF88M7', type: 'hotel', title: 'Munnar Cloud Canopy Retreat', subtitle: 'Kerala · 2 nights', from: 'Kerala', to: 'Kerala', daysAgo: 9, amountInr: 11200, status: 'REFUNDED', method: 'netbanking', email: 'neha.k@example.com', name: 'Neha Kulkarni' },
    { id: 'bk-sample-110', pnr: 'SF81H5', type: 'package', title: 'Kerala Backwaters & Hills', subtitle: 'Kochi & Munnar · 4N/5D', from: 'BOM', to: 'Kerala', daysAgo: 12, amountInr: 27900, status: 'CONFIRMED', method: 'upi', email: 'rahul.v@example.com', name: 'Rahul Verma', coupon: 'HOLIDAY4K', discountInr: 2500 },
    { id: 'bk-sample-111', pnr: 'SF82J1', type: 'flight', title: 'DEL → BOM', subtitle: 'IndiGo 6E-204', from: 'DEL', to: 'BOM', daysAgo: 15, amountInr: 5800, status: 'CONFIRMED', method: 'upi', email: 'anita.g@example.com', name: 'Anita Gupta' },
    { id: 'bk-sample-112', pnr: 'SF83K9', type: 'hotel', title: 'Himalayan Pine Lodge', subtitle: 'Manali · 3 nights', from: 'Manali', to: 'Manali', daysAgo: 20, amountInr: 13400, status: 'CONFIRMED', method: 'card', email: 'suresh.t@example.com', name: 'Suresh Tiwari' },
  ];

  for (const s of samples) {
    if (bookingsMap.has(s.id)) continue;
    const createdAt = daysAgoIso(s.daysAgo);
    const totalPaise = s.amountInr * 100;
    const gstRate = s.type === 'hotel' ? 0.12 : 0.05;
    const taxesPaise = Math.round(totalPaise * gstRate);
    const discountPaise = (s.discountInr ?? 0) * 100;
    const subtotalPaise = totalPaise - taxesPaise + discountPaise;
    const [firstName, ...rest] = s.name.split(' ');
    const lastName = rest.join(' ') || 'Guest';

    const record: BookingRecord = {
      id: s.id,
      pnr: s.pnr,
      type: s.type,
      status: s.status,
      snapshot: {
        itemId: s.type === 'hotel' ? 'ht-001' : s.type === 'package' ? 'pkg-001' : 'fl-001',
        title: s.title,
        subtitle: s.subtitle,
        from: s.from,
        to: s.to,
        travelDate: daysFromNowDate(Math.max(2, 18 - s.daysAgo)),
        refundable: true,
        policiesSummary: 'Standard Safarsetu policy applies.',
        unitBasePriceInr: s.amountInr,
        travellerCount: 1,
      },
      travellers: [
        {
          id: `tr-${s.id}`,
          type: 'adult',
          title: 'Mr',
          firstName,
          lastName,
          gender: 'other',
          dateOfBirth: '1992-01-01',
          nationality: 'Indian',
        },
      ],
      contact: { email: s.email, countryCode: '+91', phone: '9876543210' },
      addOns: [],
      seats: s.type === 'flight' ? ['12A'] : [],
      pricing: {
        baseFarePaise: subtotalPaise,
        fareTypeDiscountPaise: 0,
        subtotalPaise,
        addOnsPaise: 0,
        taxesPaise,
        convenienceFeePaise: 29900,
        couponDiscountPaise: discountPaise,
        walletRedeemedPaise: 0,
        totalPayablePaise: totalPaise,
        couponCode: s.coupon,
      },
      walletRequested: false,
      holdExpiresAt: Date.now() + 86_400_000,
      payment: {
        id: `pay-${s.id}`,
        bookingId: s.id,
        gateway: 'mock',
        gatewayOrderId: `ord_${s.pnr}`,
        method: s.method,
        amountPaise: totalPaise,
        status: s.status === 'FAILED' ? 'FAILED' : 'SUCCEEDED',
        idempotencyKey: `idem_${s.id}`,
        reference: `TXN-${s.pnr}`,
        createdAt,
        updatedAt: createdAt,
      },
      cancellation:
        s.status === 'CANCELLED' || s.status === 'REFUNDED'
          ? {
              cancelledAt: daysAgoIso(Math.max(0, s.daysAgo - 1)),
              cancellationFeePaise: Math.round(totalPaise * 0.15),
              refundAmountPaise: Math.round(totalPaise * 0.85),
              reason: s.status === 'REFUNDED' ? 'Free cancellation add-on' : 'Schedule change',
            }
          : undefined,
      createdAt,
      updatedAt: createdAt,
    };
    bookingsMap.set(s.id, record);
  }
}

export const adminsMap = store.admins;
export const adminSessionsMap = store.sessions;
export const adminAuditLogs = store.auditLogs;
export const bannersList = store.banners;
export const cmsPagesList = store.cmsPages;
export const blogPostsList = store.blogPosts;
export const faqsList = store.faqs;
export const broadcastsList = store.broadcasts;
export const templatesList = store.templates;
export const rateCalendarMap = store.rateCalendar;
export const refundQueueList = store.refundQueue;
export const adminSupportTickets = store.supportTickets;
export const moderatedReviewsList = store.reviews;
export const scheduledReportsList = store.scheduledReports;
export const cannedRepliesList = store.cannedReplies;
export const adminOffersList = store.offers;
export const adminCouponsList = store.coupons;
export const adminDestinationsList = store.destinations;
export const adminMeta = store.meta;

export function getSiteSettings(): SiteSettings {
  return store.settings;
}

export function updateSiteSettings(patch: Partial<SiteSettings>): SiteSettings {
  store.settings = {
    ...store.settings,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  return store.settings;
}

export function toSafeAdmin(admin: StoredAdminUser): SafeAdminUser {
  return {
    id: admin.id,
    fullName: admin.fullName,
    email: admin.email,
    role: admin.role,
    permissions: getPermissionsForRole(admin.role),
    twoFactorEnabled: admin.totpEnabled,
    active: admin.active,
    lastLoginAt: admin.lastLoginAt,
    createdAt: admin.createdAt,
  };
}

export function findAdminByEmail(email: string): StoredAdminUser | undefined {
  const norm = email.trim().toLowerCase();
  for (const a of adminsMap.values()) {
    if (a.email.toLowerCase() === norm) return a;
  }
  return undefined;
}

export function hasAnySuperAdmin(): boolean {
  for (const a of adminsMap.values()) {
    if (a.role === 'SUPER_ADMIN' && a.active) return true;
  }
  return false;
}

export function recordAdminAudit(entry: {
  actorId: string;
  actorEmail: string;
  actorRole: AdminRole;
  action: string;
  entityType: string;
  entityId: string;
  oldValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  ip: string;
}): AdminAuditEntry {
  const full: AdminAuditEntry = {
    id: `aud_${crypto.randomBytes(6).toString('hex')}`,
    ...entry,
    createdAt: new Date().toISOString(),
  };
  adminAuditLogs.unshift(full);
  if (adminAuditLogs.length > 500) adminAuditLogs.length = 500;
  return full;
}

export function revokeAllAdminSessions(adminId: string) {
  const now = Date.now();
  for (const session of adminSessionsMap.values()) {
    if (session.adminId === adminId && !session.revokedAt) {
      session.revokedAt = now;
    }
  }
}

export function getPublicSiteConfig() {
  const nowIso = new Date().toISOString().slice(0, 10);
  const s = getSiteSettings();
  return {
    siteName: s.siteName,
    logoUrl: s.logoUrl,
    maintenanceMode: s.maintenanceMode,
    maintenanceMessage: s.maintenanceMessage,
    banners: bannersList
      .filter((b) => b.active && b.startDate <= nowIso && b.endDate >= nowIso)
      .sort((a, b) => a.sortOrder - b.sortOrder),
    offers: adminOffersList,
    destinations: adminDestinationsList,
    cmsPages: cmsPagesList.filter((p) => p.status === 'published'),
    blogPosts: blogPostsList.filter((p) => p.status === 'published'),
    faqs: faqsList.filter((f) => f.active).sort((a, b) => a.sortOrder - b.sortOrder),
  };
}
