import type {
  AdminAuditEntry,
  AdminBanner,
  AdminRole,
  AdminSupportTicket,
  BlogPost,
  BroadcastRecord,
  CmsPage,
  DashboardStatsPayload,
  FaqItem,
  ModeratedReview,
  NotificationTemplate,
  RateCalendarEntry,
  RefundQueueItem,
  SafeAdminUser,
  ScheduledReportConfig,
  SiteSettings,
} from '../types/admin.ts';
import type { BookingRecord, CouponRule } from '../types/booking.ts';
import type { DestinationHighlight, Flight, HolidayPackage, Hotel, OfferDeal } from '../types/travel.ts';

async function adminReq<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers: {
      'X-Requested-With': 'Safarsetu',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...((options.headers as Record<string, string>) || {}),
    },
  });
  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    // non-json response
  }
  if (!res.ok) {
    const err = new Error(typeof data.message === 'string' ? data.message : `Admin request failed (${res.status})`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export const adminApi = {
  bootstrapStatus: () => adminReq<{ ok: boolean; needsSetup: boolean; envConfigured: boolean }>('/api/admin/auth/bootstrap-status'),
  bootstrap: (payload: { fullName: string; email: string; password: string }) =>
    adminReq<{ ok: boolean; admin: SafeAdminUser; message: string }>('/api/admin/auth/bootstrap', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string; totpCode?: string }) =>
    adminReq<{ ok: boolean; requires2FA?: boolean; admin?: SafeAdminUser; message?: string }>('/api/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  me: () => adminReq<{ ok: boolean; admin: SafeAdminUser; inactivityTimeoutMs: number }>('/api/admin/auth/me'),
  logout: () => adminReq<{ ok: boolean }>('/api/admin/auth/logout', { method: 'POST' }),
  logoutAll: () => adminReq<{ ok: boolean; message: string }>('/api/admin/auth/logout-all', { method: 'POST' }),
  setup2FA: () => adminReq<{ ok: boolean; secret: string; otpauthUrl: string; qrDataUrl: string }>('/api/admin/auth/2fa/setup', { method: 'POST' }),
  enable2FA: (code: string) => adminReq<{ ok: boolean; admin: SafeAdminUser; message: string }>('/api/admin/auth/2fa/enable', { method: 'POST', body: JSON.stringify({ code }) }),
  disable2FA: () => adminReq<{ ok: boolean; admin: SafeAdminUser; message: string }>('/api/admin/auth/2fa/disable', { method: 'POST' }),

  getDashboardStats: (params: { range: string; from?: string; to?: string }) => {
    const qs = new URLSearchParams({ range: params.range });
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    return adminReq<{ ok: boolean } & DashboardStatsPayload>(`/api/admin/dashboard/stats?${qs.toString()}`);
  },

  uploadImage: (dataUrl: string) =>
    adminReq<{ ok: boolean; url: string; fileName: string; sizeBytes: number }>('/api/admin/uploads', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    }),

  getTeam: () => adminReq<{ ok: boolean; roles: AdminRole[]; items: SafeAdminUser[] }>('/api/admin/team'),
  createTeamMember: (payload: { fullName: string; email: string; role: AdminRole; password: string }) =>
    adminReq<{ ok: boolean; admin: SafeAdminUser }>('/api/admin/team', { method: 'POST', body: JSON.stringify(payload) }),
  updateTeamMember: (id: string, payload: { role?: AdminRole; active?: boolean }) =>
    adminReq<{ ok: boolean; admin: SafeAdminUser }>(`/api/admin/team/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  getFlights: (q = '', page = 1, sortBy = '', sortDir = 'desc') =>
    adminReq<{ ok: boolean; items: (Flight & { active: boolean })[]; total: number; page: number; totalPages: number }>(
      `/api/admin/flights?q=${encodeURIComponent(q)}&page=${page}&sortBy=${sortBy}&sortDir=${sortDir}`,
    ),
  createFlight: (payload: Record<string, unknown>) =>
    adminReq<{ ok: boolean; item: Flight & { active: boolean } }>('/api/admin/flights', { method: 'POST', body: JSON.stringify(payload) }),
  updateFlight: (id: string, payload: Record<string, unknown>) =>
    adminReq<{ ok: boolean; item: Flight & { active: boolean } }>(`/api/admin/flights/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),
  disableFlight: (id: string) => adminReq<{ ok: boolean }>(`/api/admin/flights/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  bulkCsvFlights: (csvText: string) =>
    adminReq<{ ok: boolean; createdCount: number; errors: { row: number; reason: string }[] }>('/api/admin/flights/bulk-csv', {
      method: 'POST',
      body: JSON.stringify({ csvText }),
    }),

  getHotels: (q = '', page = 1) =>
    adminReq<{ ok: boolean; items: (Hotel & { published: boolean; gallery: string[] })[]; total: number; page: number; totalPages: number }>(
      `/api/admin/hotels?q=${encodeURIComponent(q)}&page=${page}`,
    ),
  createHotel: (payload: Record<string, unknown>) =>
    adminReq<{ ok: boolean; item: Hotel & { published: boolean; gallery: string[] } }>('/api/admin/hotels', { method: 'POST', body: JSON.stringify(payload) }),
  updateHotel: (id: string, payload: Record<string, unknown>) =>
    adminReq<{ ok: boolean; item: Hotel & { published: boolean } }>(`/api/admin/hotels/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteHotel: (id: string) => adminReq<{ ok: boolean }>(`/api/admin/hotels/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getHotelRates: (id: string) => adminReq<{ ok: boolean; items: RateCalendarEntry[] }>(`/api/admin/hotels/${encodeURIComponent(id)}/rates`),
  saveHotelRate: (id: string, payload: { date: string; priceInr: number; availableRooms: number; blackout: boolean }) =>
    adminReq<{ ok: boolean; entry: RateCalendarEntry }>(`/api/admin/hotels/${encodeURIComponent(id)}/rates`, { method: 'POST', body: JSON.stringify(payload) }),

  getPackages: (q = '', page = 1) =>
    adminReq<{ ok: boolean; items: (HolidayPackage & { featured: boolean })[]; total: number; page: number; totalPages: number }>(
      `/api/admin/packages?q=${encodeURIComponent(q)}&page=${page}`,
    ),
  createPackage: (payload: Record<string, unknown>) =>
    adminReq<{ ok: boolean; item: HolidayPackage & { featured: boolean } }>('/api/admin/packages', { method: 'POST', body: JSON.stringify(payload) }),
  updatePackage: (id: string, payload: Record<string, unknown>) =>
    adminReq<{ ok: boolean; item: HolidayPackage & { featured: boolean } }>(`/api/admin/packages/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),

  getBookings: (params: { q?: string; status?: string; type?: string; page?: number }) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.status) qs.set('status', params.status);
    if (params.type) qs.set('type', params.type);
    if (params.page) qs.set('page', String(params.page));
    return adminReq<{ ok: boolean; items: BookingRecord[]; total: number; page: number; totalPages: number }>(`/api/admin/bookings?${qs.toString()}`);
  },
  updateBookingStatus: (id: string, status: string, reason: string) =>
    adminReq<{ ok: boolean; booking: BookingRecord }>(`/api/admin/bookings/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, reason }),
    }),
  resendTicket: (id: string) =>
    adminReq<{ ok: boolean; message: string }>(`/api/admin/bookings/${encodeURIComponent(id)}/resend-ticket`, { method: 'POST' }),
  refundBooking: (id: string, amountPaise: number, reason: string) =>
    adminReq<{ ok: boolean; booking: BookingRecord; message: string }>(`/api/admin/bookings/${encodeURIComponent(id)}/refund`, {
      method: 'POST',
      body: JSON.stringify({ amountPaise, reason }),
    }),
  deleteBooking: (id: string) => adminReq<{ ok: boolean }>(`/api/admin/bookings/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getPayments: () =>
    adminReq<{
      ok: boolean;
      transactions: { id: string; bookingId: string; pnr: string; customerEmail: string; method: string; gateway: string; amountPaise: number; status: string; reference: string; createdAt: string }[];
      refundQueue: RefundQueueItem[];
      reconciliation: { grossPaise: number; refundedPaise: number; gatewayFeeEstimatePaise: number; netSettlementPaise: number; failedCount: number };
    }>('/api/admin/payments'),
  decideRefund: (id: string, decision: 'APPROVED' | 'REJECTED', notes: string) =>
    adminReq<{ ok: boolean; item: RefundQueueItem }>(`/api/admin/refunds/${encodeURIComponent(id)}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision, notes }),
    }),

  getUsers: (q = '', page = 1) =>
    adminReq<{
      ok: boolean;
      items: { id: string; fullName: string; email: string; phone: string | null; emailVerified: boolean; mobileVerified: boolean; walletBalancePaise: number; rewardPoints: number; blocked: boolean; bookingsCount: number; createdAt: string }[];
      total: number;
      page: number;
      totalPages: number;
    }>(`/api/admin/users?q=${encodeURIComponent(q)}&page=${page}`),
  toggleBlockUser: (id: string) =>
    adminReq<{ ok: boolean; blocked: boolean }>(`/api/admin/users/${encodeURIComponent(id)}/toggle-block`, { method: 'POST' }),
  adjustUserWallet: (id: string, amountInr: number, reason: string) =>
    adminReq<{ ok: boolean; walletBalancePaise: number }>(`/api/admin/users/${encodeURIComponent(id)}/wallet`, {
      method: 'POST',
      body: JSON.stringify({ amountInr, reason }),
    }),
  deleteUser: (id: string) => adminReq<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getOffers: () => adminReq<{ ok: boolean; coupons: CouponRule[]; offers: OfferDeal[] }>('/api/admin/offers'),
  saveCoupon: (payload: Record<string, unknown>) =>
    adminReq<{ ok: boolean; coupon: CouponRule }>('/api/admin/coupons', { method: 'POST', body: JSON.stringify(payload) }),
  deleteCoupon: (code: string) => adminReq<{ ok: boolean }>(`/api/admin/coupons/${encodeURIComponent(code)}`, { method: 'DELETE' }),

  getCms: () =>
    adminReq<{ ok: boolean; banners: AdminBanner[]; destinations: DestinationHighlight[]; pages: CmsPage[]; blogPosts: BlogPost[]; faqs: FaqItem[] }>('/api/admin/cms'),
  saveBanner: (payload: Record<string, unknown>) =>
    adminReq<{ ok: boolean; banner: AdminBanner }>('/api/admin/cms/banners', { method: 'POST', body: JSON.stringify(payload) }),
  saveCmsPage: (slug: string, payload: Record<string, unknown>) =>
    adminReq<{ ok: boolean; page: CmsPage }>(`/api/admin/cms/pages/${encodeURIComponent(slug)}`, { method: 'PUT', body: JSON.stringify(payload) }),
  saveBlogPost: (payload: Record<string, unknown>) =>
    adminReq<{ ok: boolean; post: BlogPost }>('/api/admin/cms/blog', { method: 'POST', body: JSON.stringify(payload) }),
  saveFaq: (payload: Record<string, unknown>) =>
    adminReq<{ ok: boolean; faq: FaqItem }>('/api/admin/cms/faqs', { method: 'POST', body: JSON.stringify(payload) }),

  getReviews: () => adminReq<{ ok: boolean; items: ModeratedReview[] }>('/api/admin/reviews'),
  moderateReview: (id: string, payload: { status?: string; brandReply?: string }) =>
    adminReq<{ ok: boolean; item: ModeratedReview }>(`/api/admin/reviews/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  getSupportTickets: () =>
    adminReq<{ ok: boolean; items: AdminSupportTicket[]; cannedReplies: { id: string; title: string; body: string }[] }>('/api/admin/support'),
  updateSupportTicket: (id: string, payload: Record<string, unknown>) =>
    adminReq<{ ok: boolean; item: AdminSupportTicket }>(`/api/admin/support/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  getNotifications: () =>
    adminReq<{ ok: boolean; broadcasts: BroadcastRecord[]; templates: NotificationTemplate[] }>('/api/admin/notifications'),
  sendBroadcast: (payload: { channel: string; segment: string; subject: string; bodyTemplate: string }) =>
    adminReq<{ ok: boolean; broadcast: BroadcastRecord }>('/api/admin/notifications/broadcast', { method: 'POST', body: JSON.stringify(payload) }),
  updateTemplate: (id: string, payload: { subject: string; body: string }) =>
    adminReq<{ ok: boolean; template: NotificationTemplate }>(`/api/admin/notifications/templates/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),

  getSettings: () => adminReq<{ ok: boolean; settings: SiteSettings }>('/api/admin/settings'),
  saveSettings: (payload: Partial<SiteSettings>) =>
    adminReq<{ ok: boolean; settings: SiteSettings }>('/api/admin/settings', { method: 'PUT', body: JSON.stringify(payload) }),

  getAuditLogs: (q = '', page = 1) =>
    adminReq<{ ok: boolean; items: AdminAuditEntry[]; total: number; page: number; totalPages: number }>(
      `/api/admin/audit-logs?q=${encodeURIComponent(q)}&page=${page}`,
    ),

  getReport: (type: string, from?: string, to?: string) => {
    const qs = new URLSearchParams();
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    return adminReq<{ ok: boolean; type: string; headers: string[]; rows: Record<string, unknown>[]; scheduled: ScheduledReportConfig[] }>(
      `/api/admin/reports/${encodeURIComponent(type)}?${qs.toString()}`,
    );
  },
  getReportDownloadUrl: (type: string, format: 'csv' | 'pdf', from?: string, to?: string) => {
    const qs = new URLSearchParams({ format });
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    return `/api/admin/reports/${encodeURIComponent(type)}?${qs.toString()}`;
  },
  createReportSchedule: (payload: { reportType: string; frequency: string; recipients: string; format: string }) =>
    adminReq<{ ok: boolean; schedule: ScheduledReportConfig }>('/api/admin/reports/schedules', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
