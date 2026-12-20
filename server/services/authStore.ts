import crypto from 'node:crypto';
import type {
  AuditLogEntry,
  SafeUserProfile,
  SavedPaymentMethodRecord,
  SavedTravellerRecord,
  SupportTicketRecord,
  UserNotificationRecord,
  UserPreferences,
  UserReviewRecord,
  UserRole,
  WalletTransactionRecord,
  WishlistItemRecord,
} from '../../src/types/auth.ts';
import { bookingsMap } from './bookingStore.ts';
import { sha256Hex } from './security.ts';

export interface StoredUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  passwordHash: string;
  role: UserRole;
  avatarUrl: string | null;
  emailVerified: boolean;
  mobileVerified: boolean;
  referralCode: string;
  authProvider: 'local' | 'google' | 'otp';
  preferences: UserPreferences;
  walletBalancePaise: number;
  rewardPoints: number;
  failedLoginAttempts: number;
  lockedUntil: number | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredSession {
  id: string;
  userId: string;
  refreshTokenHash: string;
  deviceLabel: string;
  ip: string;
  userAgent: string;
  expiresAt: number;
  revokedAt: number | null;
  createdAt: string;
}

export interface StoredOtp {
  id: string;
  target: string; // normalized mobile or email
  channel: 'sms' | 'email';
  purpose: 'login' | 'verify_mobile' | 'verify_email';
  codeHash: string;
  attempts: number;
  maxAttempts: number;
  resendAfter: number;
  expiresAt: number;
  consumedAt: number | null;
  createdAt: string;
}

export interface StoredResetToken {
  tokenHash: string;
  userId: string;
  expiresAt: number;
  usedAt: number | null;
  createdAt: string;
}

export interface StoredVerifyToken {
  tokenHash: string;
  userId: string;
  kind: 'email' | 'mobile';
  newValue?: string;
  expiresAt: number;
  usedAt: number | null;
}

export interface StoredTravellerInternal {
  id: string;
  userId: string;
  title: 'Mr' | 'Ms' | 'Mrs' | 'Dr';
  firstName: string;
  lastName: string;
  gender: 'male' | 'female' | 'other';
  dateOfBirth: string;
  nationality: string;
  passportEncrypted?: string;
  passportLast4?: string;
  passportExpiry?: string;
  mealPreference?: string;
  createdAt: string;
}

const g = globalThis as typeof globalThis & {
  __ssAuthStore?: {
    users: Map<string, StoredUser>;
    sessions: Map<string, StoredSession>;
    otps: Map<string, StoredOtp>;
    resetTokens: Map<string, StoredResetToken>;
    verifyTokens: Map<string, StoredVerifyToken>;
    travellers: Map<string, StoredTravellerInternal>;
    walletTxns: WalletTransactionRecord[];
    wishlists: Map<string, WishlistItemRecord>;
    paymentMethods: Map<string, SavedPaymentMethodRecord>;
    reviews: UserReviewRecord[];
    notifications: UserNotificationRecord[];
    tickets: SupportTicketRecord[];
    auditLogs: AuditLogEntry[];
    oauthStates: Map<string, { nonceHash: string; expiresAt: number }>;
  };
};

const store: NonNullable<typeof g.__ssAuthStore> = (g.__ssAuthStore ??= {
  users: new Map<string, StoredUser>(),
  sessions: new Map<string, StoredSession>(),
  otps: new Map<string, StoredOtp>(),
  resetTokens: new Map<string, StoredResetToken>(),
  verifyTokens: new Map<string, StoredVerifyToken>(),
  travellers: new Map<string, StoredTravellerInternal>(),
  walletTxns: [] as WalletTransactionRecord[],
  wishlists: new Map<string, WishlistItemRecord>(),
  paymentMethods: new Map<string, SavedPaymentMethodRecord>(),
  reviews: [] as UserReviewRecord[],
  notifications: [] as UserNotificationRecord[],
  tickets: [] as SupportTicketRecord[],
  auditLogs: [] as AuditLogEntry[],
  oauthStates: new Map<string, { nonceHash: string; expiresAt: number }>(),
});

export const usersMap = store.users;
export const sessionsMap = store.sessions;
export const otpsMap = store.otps;
export const resetTokensMap = store.resetTokens;
export const verifyTokensMap = store.verifyTokens;
export const travellersMap = store.travellers;
export const walletTxnsList = store.walletTxns;
export const wishlistsMap = store.wishlists;
export const paymentMethodsMap = store.paymentMethods;
export const reviewsList = store.reviews;
export const notificationsList = store.notifications;
export const ticketsList = store.tickets;
export const auditLogsList = store.auditLogs;
export const oauthStatesMap = store.oauthStates;

export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_DURATION_MS = 10 * 60 * 1000; // 10 minutes
export const OTP_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes
export const OTP_RESEND_COOLDOWN_MS = 30 * 1000; // 30 seconds
export const OTP_MAX_ATTEMPTS = 5;
export const RESET_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes
export const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const WELCOME_WALLET_PAISE = 50000; // ₹500 welcome bonus
export const WELCOME_POINTS = 250;

export function makeReferralCode(name: string): string {
  const prefix = name.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4) || 'SAFR';
  return `${prefix}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

export function defaultPreferences(): UserPreferences {
  return {
    bookingAlerts: true,
    offerAlerts: true,
    emailNotifications: true,
    smsNotifications: true,
    language: 'en',
    currency: 'INR',
  };
}

export function toSafeUser(user: StoredUser): SafeUserProfile {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    avatarUrl: user.avatarUrl,
    emailVerified: user.emailVerified,
    mobileVerified: user.mobileVerified,
    referralCode: user.referralCode,
    authProvider: user.authProvider,
    preferences: { ...user.preferences },
    walletBalancePaise: user.walletBalancePaise,
    rewardPoints: user.rewardPoints,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function toSafeTraveller(t: StoredTravellerInternal): SavedTravellerRecord {
  return {
    id: t.id,
    userId: t.userId,
    title: t.title,
    firstName: t.firstName,
    lastName: t.lastName,
    gender: t.gender,
    dateOfBirth: t.dateOfBirth,
    nationality: t.nationality,
    passportMasked: t.passportLast4 ? `••••••${t.passportLast4}` : undefined,
    hasPassport: Boolean(t.passportEncrypted),
    passportExpiry: t.passportExpiry,
    mealPreference: t.mealPreference,
    createdAt: t.createdAt,
  };
}

export function findUserByEmail(email: string): StoredUser | undefined {
  const clean = email.trim().toLowerCase();
  for (const user of usersMap.values()) {
    if (!user.deletedAt && user.email.toLowerCase() === clean) return user;
  }
  return undefined;
}

export function findUserByPhone(phone: string): StoredUser | undefined {
  const clean = phone.replace(/\D/g, '').slice(-10);
  if (clean.length < 10) return undefined;
  for (const user of usersMap.values()) {
    if (!user.deletedAt && user.phone && user.phone.replace(/\D/g, '').slice(-10) === clean) {
      return user;
    }
  }
  return undefined;
}

export function recordAudit(entry: Omit<AuditLogEntry, 'id' | 'createdAt'>) {
  auditLogsList.unshift({
    id: `aud_${crypto.randomBytes(5).toString('hex')}`,
    createdAt: new Date().toISOString(),
    ...entry,
  });
  if (auditLogsList.length > 500) auditLogsList.length = 500;
}

export function pushNotification(
  userId: string,
  category: UserNotificationRecord['category'],
  title: string,
  message: string,
) {
  notificationsList.unshift({
    id: `ntf_${crypto.randomBytes(5).toString('hex')}`,
    userId,
    category,
    title,
    message,
    read: false,
    createdAt: new Date().toISOString(),
  });
}

export function addWalletTransaction(params: {
  user: StoredUser;
  txType: 'credit' | 'debit';
  amountPaise: number;
  pointsDelta?: number;
  description: string;
  bookingId?: string;
}) {
  const amount = Math.max(0, Math.round(params.amountPaise));
  if (params.txType === 'credit') {
    params.user.walletBalancePaise += amount;
  } else {
    params.user.walletBalancePaise = Math.max(0, params.user.walletBalancePaise - amount);
  }
  const points = Math.round(params.pointsDelta ?? 0);
  params.user.rewardPoints = Math.max(0, params.user.rewardPoints + points);
  params.user.updatedAt = new Date().toISOString();

  const tx: WalletTransactionRecord = {
    id: `wtx_${crypto.randomBytes(5).toString('hex')}`,
    userId: params.user.id,
    txType: params.txType,
    amountPaise: amount,
    pointsDelta: points,
    description: params.description,
    bookingId: params.bookingId,
    createdAt: new Date().toISOString(),
  };
  walletTxnsList.unshift(tx);
  return tx;
}

// Automatically link prior guest bookings matching verified email or mobile to the user's account
export function linkGuestBookingsToUser(user: StoredUser): number {
  let linked = 0;
  const userEmail = user.email.toLowerCase();
  const userPhoneTail = user.phone ? user.phone.replace(/\D/g, '').slice(-10) : '';

  for (const bk of bookingsMap.values()) {
    if (bk.userId) continue;
    const emailMatch = user.emailVerified && bk.contact.email.toLowerCase() === userEmail;
    const phoneMatch =
      user.mobileVerified &&
      userPhoneTail.length === 10 &&
      bk.contact.phone.replace(/\D/g, '').slice(-10) === userPhoneTail;

    if (emailMatch || phoneMatch) {
      bk.userId = user.id;
      bk.updatedAt = new Date().toISOString();
      linked += 1;
    }
  }
  if (linked > 0) {
    pushNotification(
      user.id,
      'booking',
      `${linked} guest booking${linked > 1 ? 's' : ''} linked`,
      `We attached ${linked} previous booking${linked > 1 ? 's' : ''} matching your verified contact details to your account.`,
    );
  }
  return linked;
}

export function issueOtp(params: {
  target: string;
  channel: 'sms' | 'email';
  purpose: StoredOtp['purpose'];
  now?: number;
}): { ok: true; otpCode: string; expiresAt: number; resendAfter: number } | { ok: false; retryAfterSec: number } {
  const now = params.now ?? Date.now();
  const key = `${params.purpose}:${params.target}`;
  const existing = otpsMap.get(key);
  if (existing && !existing.consumedAt && existing.resendAfter > now) {
    return { ok: false, retryAfterSec: Math.ceil((existing.resendAfter - now) / 1000) };
  }
  const otpCode = String(crypto.randomInt(100000, 1000000));
  const record: StoredOtp = {
    id: `otp_${crypto.randomBytes(5).toString('hex')}`,
    target: params.target,
    channel: params.channel,
    purpose: params.purpose,
    codeHash: sha256Hex(otpCode),
    attempts: 0,
    maxAttempts: OTP_MAX_ATTEMPTS,
    resendAfter: now + OTP_RESEND_COOLDOWN_MS,
    expiresAt: now + OTP_EXPIRY_MS,
    consumedAt: null,
    createdAt: new Date(now).toISOString(),
  };
  otpsMap.set(key, record);
  return { ok: true, otpCode, expiresAt: record.expiresAt, resendAfter: record.resendAfter };
}

export function verifyOtpRecord(params: {
  target: string;
  purpose: StoredOtp['purpose'];
  code: string;
  now?: number;
}): { valid: boolean; code: 'OK' | 'NOT_FOUND' | 'EXPIRED' | 'MAX_ATTEMPTS' | 'INVALID'; message: string } {
  const now = params.now ?? Date.now();
  const key = `${params.purpose}:${params.target}`;
  const record = otpsMap.get(key);
  if (!record || record.consumedAt) {
    return { valid: false, code: 'NOT_FOUND', message: 'No active OTP found. Request a new code.' };
  }
  if (record.expiresAt <= now) {
    return { valid: false, code: 'EXPIRED', message: 'This OTP has expired. Please request a new one.' };
  }
  if (record.attempts >= record.maxAttempts) {
    return { valid: false, code: 'MAX_ATTEMPTS', message: 'Too many wrong attempts. Please request a new OTP.' };
  }
  const incomingHash = sha256Hex(params.code.trim());
  const bufA = Buffer.from(record.codeHash, 'utf8');
  const bufB = Buffer.from(incomingHash, 'utf8');
  const matched = bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);

  if (!matched) {
    record.attempts += 1;
    const remaining = Math.max(0, record.maxAttempts - record.attempts);
    return {
      valid: false,
      code: remaining === 0 ? 'MAX_ATTEMPTS' : 'INVALID',
      message:
        remaining === 0
          ? 'Maximum OTP attempts reached. Request a fresh code.'
          : `Incorrect OTP. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
    };
  }
  record.consumedAt = now;
  return { valid: true, code: 'OK', message: 'OTP verified.' };
}

export function revokeAllUserSessions(userId: string) {
  const now = Date.now();
  for (const session of sessionsMap.values()) {
    if (session.userId === userId && !session.revokedAt) {
      session.revokedAt = now;
    }
  }
}

export function createVerifyToken(userId: string, kind: 'email' | 'mobile', newValue?: string): string {
  const raw = crypto.randomBytes(24).toString('hex');
  verifyTokensMap.set(sha256Hex(raw), {
    tokenHash: sha256Hex(raw),
    userId,
    kind,
    newValue,
    expiresAt: Date.now() + VERIFY_TOKEN_TTL_MS,
    usedAt: null,
  });
  return raw;
}

export function createResetToken(userId: string): string {
  const raw = crypto.randomBytes(24).toString('hex');
  resetTokensMap.set(sha256Hex(raw), {
    tokenHash: sha256Hex(raw),
    userId,
    expiresAt: Date.now() + RESET_TOKEN_TTL_MS,
    usedAt: null,
    createdAt: new Date().toISOString(),
  });
  return raw;
}

export function logMockSms(phone: string, message: string) {
  console.log(`[Mock SMS] -> ${phone} | ${message}`);
}

export function logMockAuthEmail(email: string, subject: string, body: string) {
  console.log(`[Mock Auth Email] -> ${email} | ${subject} | ${body}`);
}
