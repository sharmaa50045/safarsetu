import type {
  AuditLogEntry,
  PaginatedResponse,
  SafeUserProfile,
  SavedPaymentMethodRecord,
  SavedTravellerRecord,
  SupportTicketRecord,
  UserNotificationRecord,
  UserPreferences,
  UserReviewRecord,
  WalletTransactionRecord,
  WishlistItemRecord,
} from '../types/auth.ts';
import type { BookingRecord } from '../types/booking.ts';

let refreshInFlight: Promise<boolean> | null = null;
let onSessionExpiredCallback: (() => void) | null = null;

export function registerSessionExpiredHandler(cb: () => void) {
  onSessionExpiredCallback = cb;
}

async function trySilentRefresh(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'Safarsetu' },
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

export async function authRequest<T>(
  url: string,
  options: RequestInit = {},
  retryOn401 = true,
): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'Safarsetu',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...((options.headers as Record<string, string>) || {}),
  };

  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers,
  });

  if (res.status === 401 && retryOn401 && !url.includes('/api/auth/')) {
    const refreshed = await trySilentRefresh();
    if (refreshed) {
      return authRequest<T>(url, options, false);
    }
    if (onSessionExpiredCallback) onSessionExpiredCallback();
  }

  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    // ignore non-json
  }
  if (!res.ok) {
    const msg =
      typeof data.message === 'string'
        ? data.message
        : `Request failed (${res.status})`;
    const err = new Error(msg) as Error & { code?: string; status?: number };
    err.status = res.status;
    const errObj = data.error as { code?: string } | undefined;
    if (errObj?.code) err.code = errObj.code;
    throw err;
  }
  return data as T;
}

export interface AuthSuccessPayload {
  ok: boolean;
  user: SafeUserProfile;
  message?: string;
  linkedGuestBookings?: number;
  previewHints?: {
    emailVerifyToken?: string;
    verifyUrl?: string;
    mobileOtp?: string;
    resetToken?: string;
    resetUrl?: string;
  };
}

export const authApi = {
  me: () => authRequest<{ ok: boolean; user: SafeUserProfile }>('/api/auth/me', {}, true),
  refresh: () => trySilentRefresh(),
  googleStatus: () =>
    authRequest<{ ok: boolean; configured: boolean; callbackUrl: string }>('/api/auth/google/status', {}, false),
  googleUrl: () => authRequest<{ ok: boolean; url: string }>('/api/auth/google/url', {}, false),

  signup: (payload: { fullName: string; email: string; phone: string; password: string }) =>
    authRequest<AuthSuccessPayload>(
      '/api/auth/signup',
      { method: 'POST', body: JSON.stringify(payload) },
      false,
    ),
  login: (payload: { email: string; password: string }) =>
    authRequest<AuthSuccessPayload>(
      '/api/auth/login',
      { method: 'POST', body: JSON.stringify(payload) },
      false,
    ),
  sendOtp: (payload: { phone: string; purpose?: 'login' | 'verify_mobile' }) =>
    authRequest<{ ok: boolean; expiresAt: number; resendAfter: number; message: string; previewOtp?: string }>(
      '/api/auth/otp/send',
      { method: 'POST', body: JSON.stringify(payload) },
      false,
    ),
  verifyOtp: (payload: { phone: string; otp: string; purpose?: 'login' | 'verify_mobile'; fullName?: string }) =>
    authRequest<AuthSuccessPayload>(
      '/api/auth/otp/verify',
      { method: 'POST', body: JSON.stringify(payload) },
      false,
    ),
  verifyEmail: (token: string) =>
    authRequest<AuthSuccessPayload>(
      '/api/auth/verify-email',
      { method: 'POST', body: JSON.stringify({ token }) },
      false,
    ),
  resendVerifyEmail: () =>
    authRequest<{ ok: boolean; message: string; previewHints?: { emailVerifyToken?: string; verifyUrl?: string } }>(
      '/api/auth/verify-email/resend',
      { method: 'POST' },
    ),
  logout: () => authRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }, false),
  logoutAll: () => authRequest<{ ok: boolean; message: string }>('/api/auth/logout-all', { method: 'POST' }),
  forgotPassword: (email: string) =>
    authRequest<{ ok: boolean; message: string; previewHints?: { resetToken?: string; resetUrl?: string } }>(
      '/api/auth/forgot-password',
      { method: 'POST', body: JSON.stringify({ email }) },
      false,
    ),
  resetPassword: (token: string, password: string) =>
    authRequest<{ ok: boolean; message: string }>(
      '/api/auth/reset-password',
      { method: 'POST', body: JSON.stringify({ token, password }) },
      false,
    ),

  // User Dashboard APIs
  getProfile: () =>
    authRequest<{ ok: boolean; user: SafeUserProfile; stats: { bookingsCount: number } }>('/api/users/me'),
  updateProfile: (payload: { fullName?: string; email?: string; phone?: string }) =>
    authRequest<AuthSuccessPayload>('/api/users/me', { method: 'PUT', body: JSON.stringify(payload) }),
  changePassword: (currentPassword: string, newPassword: string) =>
    authRequest<{ ok: boolean; message: string }>('/api/users/me/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  updateAvatar: (avatarUrl: string) =>
    authRequest<{ ok: boolean; user: SafeUserProfile; message: string }>('/api/users/me/avatar', {
      method: 'POST',
      body: JSON.stringify({ avatarUrl }),
    }),
  exportData: () => authRequest<Record<string, unknown>>('/api/users/me/export'),
  deleteAccount: (confirmText: string) =>
    authRequest<{ ok: boolean; message: string }>('/api/users/me', {
      method: 'DELETE',
      body: JSON.stringify({ confirmText }),
    }),

  getTravellers: () => authRequest<{ ok: boolean; items: SavedTravellerRecord[] }>('/api/users/me/travellers'),
  createTraveller: (payload: Record<string, unknown>) =>
    authRequest<{ ok: boolean; traveller: SavedTravellerRecord; message: string }>('/api/users/me/travellers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTraveller: (id: string, payload: Record<string, unknown>) =>
    authRequest<{ ok: boolean; traveller: SavedTravellerRecord; message: string }>(
      `/api/users/me/travellers/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
    ),
  deleteTraveller: (id: string) =>
    authRequest<{ ok: boolean; message: string }>(`/api/users/me/travellers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getMyBookings: (params: { tab?: string; type?: string; q?: string; page?: number; pageSize?: number }) => {
    const qs = new URLSearchParams();
    if (params.tab) qs.set('tab', params.tab);
    if (params.type) qs.set('type', params.type);
    if (params.q) qs.set('q', params.q);
    if (params.page) qs.set('page', String(params.page));
    if (params.pageSize) qs.set('pageSize', String(params.pageSize));
    return authRequest<PaginatedResponse<BookingRecord> & { ok: boolean }>(
      `/api/users/me/bookings?${qs.toString()}`,
    );
  },
  requestBookingModify: (bookingId: string, requestedDate: string, notes: string) =>
    authRequest<{ ok: boolean; booking: BookingRecord; message: string }>(
      `/api/users/me/bookings/${encodeURIComponent(bookingId)}/modify`,
      { method: 'POST', body: JSON.stringify({ requestedDate, notes }) },
    ),

  getWallet: (page = 1, pageSize = 10) =>
    authRequest<
      PaginatedResponse<WalletTransactionRecord> & {
        ok: boolean;
        balancePaise: number;
        rewardPoints: number;
        referralCode: string;
      }
    >(`/api/users/me/wallet?page=${page}&pageSize=${pageSize}`),
  topUpWallet: (amountInr: number) =>
    authRequest<{ ok: boolean; transaction: WalletTransactionRecord; balancePaise: number; rewardPoints: number; message: string }>(
      '/api/users/me/wallet/topup',
      { method: 'POST', body: JSON.stringify({ amountInr }) },
    ),

  getWishlist: () => authRequest<{ ok: boolean; items: WishlistItemRecord[] }>('/api/users/me/wishlist'),
  addWishlist: (payload: Record<string, unknown>) =>
    authRequest<{ ok: boolean; item: WishlistItemRecord; message: string }>('/api/users/me/wishlist', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  removeWishlist: (itemId: string) =>
    authRequest<{ ok: boolean; message: string }>(`/api/users/me/wishlist/${encodeURIComponent(itemId)}`, {
      method: 'DELETE',
    }),

  getPaymentMethods: () =>
    authRequest<{ ok: boolean; items: SavedPaymentMethodRecord[] }>('/api/users/me/payment-methods'),
  addPaymentMethod: (payload: Record<string, unknown>) =>
    authRequest<{ ok: boolean; method: SavedPaymentMethodRecord; message: string }>('/api/users/me/payment-methods', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deletePaymentMethod: (id: string) =>
    authRequest<{ ok: boolean; message: string }>(`/api/users/me/payment-methods/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  updatePreferences: (payload: Partial<UserPreferences>) =>
    authRequest<{ ok: boolean; preferences: UserPreferences; user: SafeUserProfile; message: string }>(
      '/api/users/me/preferences',
      { method: 'PUT', body: JSON.stringify(payload) },
    ),
  getNotifications: (page = 1) =>
    authRequest<PaginatedResponse<UserNotificationRecord> & { ok: boolean; unreadCount: number }>(
      `/api/users/me/notifications?page=${page}`,
    ),
  markNotificationsRead: () =>
    authRequest<{ ok: boolean; message: string }>('/api/users/me/notifications/read-all', { method: 'POST' }),
  getAuditLogs: () => authRequest<{ ok: boolean; items: AuditLogEntry[] }>('/api/users/me/audit-logs'),

  submitReview: (payload: {
    itemType: 'hotel' | 'flight' | 'package';
    itemId: string;
    bookingId?: string;
    rating: number;
    title: string;
    comment: string;
  }) =>
    authRequest<{ ok: boolean; review: UserReviewRecord; message: string }>('/api/reviews', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getTickets: (page = 1) =>
    authRequest<PaginatedResponse<SupportTicketRecord> & { ok: boolean }>(`/api/support/tickets?page=${page}`),
  createTicket: (payload: {
    subject: string;
    category: 'booking' | 'refund' | 'payment' | 'account' | 'other';
    message: string;
    bookingId?: string;
  }) =>
    authRequest<{ ok: boolean; ticket: SupportTicketRecord; message: string }>('/api/support/tickets', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
