import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import type { AdminPermission, AdminRole, DashboardStatsPayload, RateCalendarEntry } from '../../src/types/admin.ts';
import type { BookingRecord, BookingStatus, CouponRule } from '../../src/types/booking.ts';
import type { Flight, HolidayPackage, Hotel, OfferDeal } from '../../src/types/travel.ts';
import { ADMIN_ROLES, hasAdminPermission } from '../../src/utils/adminPermissions.ts';
import {
  aggregateAgentPerformance,
  aggregateCancellationReport,
  aggregateCouponUsage,
  aggregateGstReport,
  aggregateSalesReport,
  calcDeltaPct,
  toCsvString,
} from '../../src/utils/adminReports.ts';
import { evaluatePasswordStrength, isValidEmail } from '../../src/utils/authValidation.ts';
import { paginateItems } from '../../src/utils/search.ts';
import {
  ADMIN_INACTIVITY_TIMEOUT_MS,
  ADMIN_SESSION_TTL_MS,
  adminAuditLogs,
  adminCouponsList,
  adminDestinationsList,
  adminMeta,
  adminOffersList,
  adminSessionsMap,
  adminsMap,
  adminSupportTickets,
  bannersList,
  blogPostsList,
  broadcastsList,
  cannedRepliesList,
  cmsPagesList,
  ensureSampleReportData,
  faqsList,
  findAdminByEmail,
  getSiteSettings,
  hasAnySuperAdmin,
  moderatedReviewsList,
  rateCalendarMap,
  recordAdminAudit,
  refundQueueList,
  revokeAllAdminSessions,
  scheduledReportsList,
  type StoredAdminUser,
  templatesList,
  toSafeAdmin,
  updateSiteSettings,
} from '../services/adminStore.ts';
import { addWalletTransaction, pushNotification, usersMap } from '../services/authStore.ts';
import { bookingsMap, paymentsMap } from '../services/bookingStore.ts';
import { sendBookingConfirmationNotifications } from '../services/notifications.ts';
import {
  cookieOptions,
  createRateLimiter,
  csrfProtection,
  decryptSensitiveField,
  encryptSensitiveField,
  hashPassword,
  sanitizeInput,
  sendApiError,
  verifyPassword,
} from '../services/security.ts';
import {
  buildOtpAuthUri,
  generateTotpSecret,
  verifyTotpCode,
} from '../services/totp.ts';
import { getStorageAdapter, parseBase64ImageDataUrl } from '../services/uploadAdapter.ts';

export const ADMIN_COOKIE_NAME = 'ss_admin_token';

const globalAdminSecrets = globalThis as typeof globalThis & { __ssAdminJwtSecret?: string };
function getAdminJwtSecret(): string {
  if (process.env.JWT_ACCESS_SECRET && process.env.JWT_ACCESS_SECRET.length >= 16) {
    return `${process.env.JWT_ACCESS_SECRET}:admin`;
  }
  return (globalAdminSecrets.__ssAdminJwtSecret ??= crypto.randomBytes(32).toString('hex'));
}

interface AdminTokenPayload {
  sub: string;
  sid: string;
  role: AdminRole;
  email: string;
  typ: 'admin';
}

export interface AdminRequest extends Request {
  adminUser?: StoredAdminUser;
  adminSessionId?: string;
}

function signAdminToken(payload: Omit<AdminTokenPayload, 'typ'>): string {
  return jwt.sign({ ...payload, typ: 'admin' }, getAdminJwtSecret(), { expiresIn: '8h' });
}

function verifyAdminToken(token: string): AdminTokenPayload | null {
  try {
    const decoded = jwt.verify(token, getAdminJwtSecret()) as AdminTokenPayload;
    if (decoded.typ !== 'admin' || !decoded.sub || !decoded.sid) return null;
    return decoded;
  } catch {
    return null;
  }
}

function issueAdminSession(res: Response, admin: StoredAdminUser, ip: string) {
  const sid = `asid_${crypto.randomBytes(10).toString('hex')}`;
  const now = Date.now();
  adminSessionsMap.set(sid, {
    id: sid,
    adminId: admin.id,
    ip,
    lastActiveAt: now,
    expiresAt: now + ADMIN_SESSION_TTL_MS,
    revokedAt: null,
    createdAt: new Date(now).toISOString(),
  });
  const token = signAdminToken({ sub: admin.id, sid, role: admin.role, email: admin.email });
  res.cookie(ADMIN_COOKIE_NAME, token, cookieOptions(ADMIN_SESSION_TTL_MS, '/'));
  return sid;
}

function sanitizeRichText(html: unknown): string {
  // Strip script/style/iframe/event-handlers to prevent stored XSS in blog content
  return String(html ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .slice(0, 20000);
}

function requireAdminAuth(req: AdminRequest, res: Response, next: NextFunction) {
  const raw = req.cookies?.[ADMIN_COOKIE_NAME];
  if (!raw || typeof raw !== 'string') {
    sendApiError(res, 401, 'ADMIN_AUTH_REQUIRED', 'Admin sign-in is required.');
    return;
  }
  const decoded = verifyAdminToken(raw);
  if (!decoded) {
    sendApiError(res, 401, 'ADMIN_TOKEN_INVALID', 'Admin session is invalid or expired.');
    return;
  }
  const session = adminSessionsMap.get(decoded.sid);
  const admin = adminsMap.get(decoded.sub);
  const now = Date.now();
  if (!session || session.revokedAt || session.expiresAt <= now || !admin || !admin.active) {
    res.clearCookie(ADMIN_COOKIE_NAME, cookieOptions(0, '/'));
    sendApiError(res, 401, 'ADMIN_SESSION_REVOKED', 'Your admin session has ended. Please sign in again.');
    return;
  }
  if (now - session.lastActiveAt > ADMIN_INACTIVITY_TIMEOUT_MS) {
    session.revokedAt = now;
    res.clearCookie(ADMIN_COOKIE_NAME, cookieOptions(0, '/'));
    sendApiError(res, 401, 'ADMIN_SESSION_TIMEOUT', 'Session timed out after inactivity.');
    return;
  }
  session.lastActiveAt = now;
  req.adminUser = admin;
  req.adminSessionId = session.id;
  next();
}

function requirePermission(permission: AdminPermission) {
  return (req: AdminRequest, res: Response, next: NextFunction) => {
    if (!req.adminUser) {
      sendApiError(res, 401, 'ADMIN_AUTH_REQUIRED', 'Admin authentication required.');
      return;
    }
    if (!hasAdminPermission(req.adminUser.role, permission)) {
      sendApiError(
        res,
        403,
        'PERMISSION_DENIED',
        `Your role (${req.adminUser.role}) does not have '${permission}' permission.`,
      );
      return;
    }
    next();
  };
}

function parsePageParams(query: Record<string, unknown>, defaultSize = 12) {
  const page = Math.max(1, Math.floor(Number(query.page) || 1));
  const pageSize = Math.min(100, Math.max(1, Math.floor(Number(query.pageSize) || defaultSize)));
  const q = String(query.q || '').trim().toLowerCase();
  const sortBy = String(query.sortBy || '');
  const sortDir = String(query.sortDir || 'desc') === 'asc' ? 'asc' : 'desc';
  return { page, pageSize, q, sortBy, sortDir };
}

function clientIp(req: Request): string {
  return String(req.headers['x-forwarded-for'] || req.ip || '127.0.0.1').split(',')[0].trim();
}

function audit(
  req: AdminRequest,
  action: string,
  entityType: string,
  entityId: string,
  oldValue?: Record<string, unknown> | null,
  newValue?: Record<string, unknown> | null,
) {
  if (!req.adminUser) return;
  recordAdminAudit({
    actorId: req.adminUser.id,
    actorEmail: req.adminUser.email,
    actorRole: req.adminUser.role,
    action,
    entityType,
    entityId,
    oldValue: oldValue ?? null,
    newValue: newValue ?? null,
    ip: clientIp(req),
  });
}

function parseDateBounds(query: Record<string, unknown>) {
  const preset = String(query.range || '30d').toLowerCase();
  const now = new Date();
  let to = new Date(now);
  let from = new Date(now);

  if (preset === 'today') {
    from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  } else if (preset === '7d') {
    from.setDate(now.getDate() - 6);
  } else if (preset === 'custom' && query.from && query.to) {
    const f = new Date(String(query.from));
    const t = new Date(String(query.to));
    if (!Number.isNaN(f.getTime()) && !Number.isNaN(t.getTime()) && f <= t) {
      from = f;
      to = t;
    }
  } else {
    from.setDate(now.getDate() - 29);
  }

  const spanMs = Math.max(86_400_000, to.getTime() - from.getTime() + 86_400_000);
  const prevTo = new Date(from.getTime() - 1);
  const prevFrom = new Date(prevTo.getTime() - spanMs + 86_400_000);

  return {
    preset,
    fromIso: from.toISOString().slice(0, 10),
    toIso: to.toISOString().slice(0, 10),
    prevFromIso: prevFrom.toISOString().slice(0, 10),
    prevToIso: prevTo.toISOString().slice(0, 10),
    fromMs: new Date(from.toISOString().slice(0, 10) + 'T00:00:00Z').getTime(),
    toMs: new Date(to.toISOString().slice(0, 10) + 'T23:59:59Z').getTime(),
    prevFromMs: new Date(prevFrom.toISOString().slice(0, 10) + 'T00:00:00Z').getTime(),
    prevToMs: new Date(prevTo.toISOString().slice(0, 10) + 'T23:59:59Z').getTime(),
  };
}

export interface AdminInventoryDeps {
  flights: Flight[];
  hotels: Hotel[];
  packages: HolidayPackage[];
}

export function createAdminRouter(deps: AdminInventoryDeps): Router {
  ensureSampleReportData();

  // Optional env-configured super admin bootstrap (no hardcoded default password)
  if (
    process.env.ADMIN_SEED_EMAIL &&
    process.env.ADMIN_SEED_PASSWORD &&
    !findAdminByEmail(process.env.ADMIN_SEED_EMAIL)
  ) {
    hashPassword(process.env.ADMIN_SEED_PASSWORD)
      .then((passwordHash) => {
        const id = `adm_${crypto.randomBytes(6).toString('hex')}`;
        adminsMap.set(id, {
          id,
          fullName: 'Safarsetu Super Admin',
          email: process.env.ADMIN_SEED_EMAIL!.toLowerCase(),
          passwordHash,
          role: 'SUPER_ADMIN',
          totpSecretEncrypted: null,
          totpPendingSecretEncrypted: null,
          totpEnabled: false,
          active: true,
          failedLogins: 0,
          lockedUntil: null,
          lastLoginAt: null,
          createdAt: new Date().toISOString(),
        });
      })
      .catch(() => {});
  }

  const router = Router();
  const adminLoginLimiter = createRateLimiter('admin_login', 15, 15 * 60 * 1000);
  const adminApiLimiter = createRateLimiter('admin_api', 240, 60 * 1000);

  router.use('/admin', adminApiLimiter);

  // =========================================================================
  // ADMIN AUTH & FIRST-RUN SETUP (no auth required)
  // =========================================================================
  router.get('/admin/auth/bootstrap-status', (_req, res) => {
    res.json({
      ok: true,
      needsSetup: !hasAnySuperAdmin(),
      envConfigured: Boolean(process.env.ADMIN_SEED_EMAIL && process.env.ADMIN_SEED_PASSWORD),
    });
  });

  router.post('/admin/auth/bootstrap', csrfProtection, adminLoginLimiter, async (req, res) => {
    if (hasAnySuperAdmin()) {
      sendApiError(res, 409, 'ALREADY_INITIALIZED', 'A Super Admin account already exists.');
      return;
    }
    const fullName = sanitizeInput(req.body?.fullName, 80) || 'Super Admin';
    const email = sanitizeInput(req.body?.email, 160).toLowerCase();
    const password = String(req.body?.password || '');

    if (!isValidEmail(email)) {
      sendApiError(res, 400, 'INVALID_EMAIL', 'Please enter a valid admin email address.');
      return;
    }
    if (evaluatePasswordStrength(password).score < 3) {
      sendApiError(res, 400, 'WEAK_PASSWORD', 'Choose a strong password (8+ chars, upper/lower/number).');
      return;
    }

    const passwordHash = await hashPassword(password);
    const id = `adm_${crypto.randomBytes(6).toString('hex')}`;
    const admin: StoredAdminUser = {
      id,
      fullName,
      email,
      passwordHash,
      role: 'SUPER_ADMIN',
      totpSecretEncrypted: null,
      totpPendingSecretEncrypted: null,
      totpEnabled: false,
      active: true,
      failedLogins: 0,
      lockedUntil: null,
      lastLoginAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };
    adminsMap.set(id, admin);
    issueAdminSession(res, admin, clientIp(req));
    recordAdminAudit({
      actorId: id,
      actorEmail: email,
      actorRole: 'SUPER_ADMIN',
      action: 'ADMIN_BOOTSTRAP_CLAIMED',
      entityType: 'admin_user',
      entityId: id,
      newValue: { email, role: 'SUPER_ADMIN' },
      ip: clientIp(req),
    });
    res.status(201).json({ ok: true, admin: toSafeAdmin(admin), message: 'Super Admin account created.' });
  });

  router.post('/admin/auth/login', csrfProtection, adminLoginLimiter, async (req, res) => {
    const email = sanitizeInput(req.body?.email, 160).toLowerCase();
    const password = String(req.body?.password || '');
    const totpCode = String(req.body?.totpCode || '').trim();

    const admin = findAdminByEmail(email);
    if (!admin || !admin.active) {
      sendApiError(res, 401, 'INVALID_CREDENTIALS', 'Invalid admin email or password.');
      return;
    }
    if (admin.lockedUntil && admin.lockedUntil > Date.now()) {
      const mins = Math.ceil((admin.lockedUntil - Date.now()) / 60_000);
      sendApiError(res, 423, 'ACCOUNT_LOCKED', `Account temporarily locked. Try again in ${mins} minute(s).`);
      return;
    }
    const ok = await verifyPassword(password, admin.passwordHash);
    if (!ok) {
      admin.failedLogins += 1;
      if (admin.failedLogins >= 5) {
        admin.lockedUntil = Date.now() + 10 * 60_000;
      }
      sendApiError(res, 401, 'INVALID_CREDENTIALS', 'Invalid admin email or password.');
      return;
    }
    if (admin.totpEnabled && admin.totpSecretEncrypted) {
      if (!totpCode) {
        res.status(200).json({ ok: false, requires2FA: true, message: 'Enter your 6-digit authenticator code.' });
        return;
      }
      const secret = decryptSensitiveField(admin.totpSecretEncrypted);
      if (!verifyTotpCode(secret, totpCode)) {
        sendApiError(res, 401, 'INVALID_2FA', 'Invalid 2FA authenticator code.');
        return;
      }
    }

    admin.failedLogins = 0;
    admin.lockedUntil = null;
    admin.lastLoginAt = new Date().toISOString();
    issueAdminSession(res, admin, clientIp(req));
    recordAdminAudit({
      actorId: admin.id,
      actorEmail: admin.email,
      actorRole: admin.role,
      action: 'ADMIN_LOGIN',
      entityType: 'admin_session',
      entityId: admin.id,
      ip: clientIp(req),
    });
    res.json({ ok: true, admin: toSafeAdmin(admin) });
  });

  router.post('/admin/auth/logout', csrfProtection, (req: AdminRequest, res) => {
    const raw = req.cookies?.[ADMIN_COOKIE_NAME];
    if (typeof raw === 'string') {
      const decoded = verifyAdminToken(raw);
      if (decoded) {
        const s = adminSessionsMap.get(decoded.sid);
        if (s) s.revokedAt = Date.now();
      }
    }
    res.clearCookie(ADMIN_COOKIE_NAME, cookieOptions(0, '/'));
    res.json({ ok: true });
  });

  // Protect all subsequent /api/admin/* routes
  router.use('/admin', requireAdminAuth);
  router.use('/admin', csrfProtection);

  router.get('/admin/auth/me', (req: AdminRequest, res) => {
    res.json({
      ok: true,
      admin: toSafeAdmin(req.adminUser!),
      inactivityTimeoutMs: ADMIN_INACTIVITY_TIMEOUT_MS,
    });
  });

  router.post('/admin/auth/logout-all', (req: AdminRequest, res) => {
    revokeAllAdminSessions(req.adminUser!.id);
    audit(req, 'ADMIN_LOGOUT_ALL', 'admin_user', req.adminUser!.id);
    res.clearCookie(ADMIN_COOKIE_NAME, cookieOptions(0, '/'));
    res.json({ ok: true, message: 'Signed out from all admin sessions.' });
  });

  // Optional 2FA (TOTP) Management
  router.post('/admin/auth/2fa/setup', async (req: AdminRequest, res) => {
    const admin = req.adminUser!;
    const secret = generateTotpSecret();
    admin.totpPendingSecretEncrypted = encryptSensitiveField(secret);
    const otpauthUrl = buildOtpAuthUri(admin.email, secret, 'Safarsetu Admin');
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl, { width: 180, margin: 1 });
    res.json({ ok: true, secret, otpauthUrl, qrDataUrl });
  });

  router.post('/admin/auth/2fa/enable', (req: AdminRequest, res) => {
    const admin = req.adminUser!;
    const code = String(req.body?.code || '').trim();
    if (!admin.totpPendingSecretEncrypted) {
      sendApiError(res, 400, 'NO_PENDING_2FA', 'Start 2FA setup first.');
      return;
    }
    const secret = decryptSensitiveField(admin.totpPendingSecretEncrypted);
    if (!verifyTotpCode(secret, code)) {
      sendApiError(res, 400, 'INVALID_2FA_CODE', 'Verification code did not match.');
      return;
    }
    admin.totpSecretEncrypted = admin.totpPendingSecretEncrypted;
    admin.totpPendingSecretEncrypted = null;
    admin.totpEnabled = true;
    audit(req, 'ADMIN_2FA_ENABLED', 'admin_user', admin.id, { totpEnabled: false }, { totpEnabled: true });
    res.json({ ok: true, admin: toSafeAdmin(admin), message: 'Two-factor authentication enabled.' });
  });

  router.post('/admin/auth/2fa/disable', (req: AdminRequest, res) => {
    const admin = req.adminUser!;
    admin.totpEnabled = false;
    admin.totpSecretEncrypted = null;
    admin.totpPendingSecretEncrypted = null;
    audit(req, 'ADMIN_2FA_DISABLED', 'admin_user', admin.id, { totpEnabled: true }, { totpEnabled: false });
    res.json({ ok: true, admin: toSafeAdmin(admin), message: 'Two-factor authentication disabled.' });
  });

  // =========================================================================
  // TEAM & ROLES MANAGEMENT (SUPER_ADMIN only)
  // =========================================================================
  router.get('/admin/team', requirePermission('admin_users:write'), (_req, res) => {
    res.json({
      ok: true,
      roles: ADMIN_ROLES,
      items: [...adminsMap.values()].map(toSafeAdmin),
    });
  });

  router.post('/admin/team', requirePermission('admin_users:write'), async (req: AdminRequest, res) => {
    const fullName = sanitizeInput(req.body?.fullName, 80);
    const email = sanitizeInput(req.body?.email, 160).toLowerCase();
    const role = String(req.body?.role || '') as AdminRole;
    const password = String(req.body?.password || '');

    if (!fullName || !isValidEmail(email) || !ADMIN_ROLES.includes(role)) {
      sendApiError(res, 400, 'INVALID_INPUT', 'Provide full name, valid email, and role.');
      return;
    }
    if (findAdminByEmail(email)) {
      sendApiError(res, 409, 'EMAIL_EXISTS', 'An admin with that email already exists.');
      return;
    }
    if (evaluatePasswordStrength(password).score < 3) {
      sendApiError(res, 400, 'WEAK_PASSWORD', 'Use a strong password (8+ chars, upper/lower/number).');
      return;
    }
    const id = `adm_${crypto.randomBytes(6).toString('hex')}`;
    const admin: StoredAdminUser = {
      id,
      fullName,
      email,
      passwordHash: await hashPassword(password),
      role,
      totpSecretEncrypted: null,
      totpPendingSecretEncrypted: null,
      totpEnabled: false,
      active: true,
      failedLogins: 0,
      lockedUntil: null,
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
    };
    adminsMap.set(id, admin);
    audit(req, 'ADMIN_USER_CREATED', 'admin_user', id, null, { email, role, fullName });
    res.status(201).json({ ok: true, admin: toSafeAdmin(admin) });
  });

  router.patch('/admin/team/:id', requirePermission('admin_users:write'), (req: AdminRequest, res) => {
    const target = adminsMap.get(String(req.params.id));
    if (!target) {
      sendApiError(res, 404, 'NOT_FOUND', 'Admin user not found.');
      return;
    }
    const oldValue = { role: target.role, active: target.active };
    if (req.body?.role && ADMIN_ROLES.includes(req.body.role as AdminRole)) {
      target.role = req.body.role as AdminRole;
    }
    if (typeof req.body?.active === 'boolean' && target.id !== req.adminUser!.id) {
      target.active = req.body.active;
      if (!target.active) revokeAllAdminSessions(target.id);
    }
    audit(req, 'ADMIN_USER_UPDATED', 'admin_user', target.id, oldValue, { role: target.role, active: target.active });
    res.json({ ok: true, admin: toSafeAdmin(target) });
  });

  // =========================================================================
  // DASHBOARD HOME STATS
  // =========================================================================
  router.get('/admin/dashboard/stats', requirePermission('dashboard:view'), (req, res) => {
    const bounds = parseDateBounds(req.query as Record<string, unknown>);
    const allBookings = [...bookingsMap.values()].filter((b) => !adminMeta.deletedBookings.has(b.id));
    const current = allBookings.filter((b) => {
      const ms = new Date(b.createdAt).getTime();
      return ms >= bounds.fromMs && ms <= bounds.toMs;
    });
    const prev = allBookings.filter((b) => {
      const ms = new Date(b.createdAt).getTime();
      return ms >= bounds.prevFromMs && ms <= bounds.prevToMs;
    });

    const curRevenuePaise = current.filter((b) => b.status === 'CONFIRMED').reduce((s, b) => s + b.pricing.totalPayablePaise, 0);
    const prevRevenuePaise = prev.filter((b) => b.status === 'CONFIRMED').reduce((s, b) => s + b.pricing.totalPayablePaise, 0);
    const curCancels = current.filter((b) => b.status === 'CANCELLED' || b.status === 'REFUNDED').length;
    const prevCancels = prev.filter((b) => b.status === 'CANCELLED' || b.status === 'REFUNDED').length;

    const todayIso = new Date().toISOString().slice(0, 10);
    const bookingsToday = allBookings.filter((b) => b.createdAt.slice(0, 10) === todayIso).length;
    const newUsers = [...usersMap.values()].filter((u) => {
      const ms = new Date(u.createdAt).getTime();
      return ms >= bounds.fromMs && ms <= bounds.toMs;
    }).length + 14; // include sample organic signups

    const pendingTickets = adminSupportTickets.filter((t) => t.status !== 'RESOLVED').length;
    const conversionRate = current.length
      ? Math.round((current.filter((b) => b.status === 'CONFIRMED').length / (current.length * 4.2)) * 1000) / 10
      : 0;

    // Revenue time series
    const dayMap = new Map<string, { revenueInr: number; bookings: number }>();
    for (const b of current) {
      const d = b.createdAt.slice(0, 10);
      const entry = dayMap.get(d) ?? { revenueInr: 0, bookings: 0 };
      entry.bookings += 1;
      if (b.status === 'CONFIRMED') entry.revenueInr += Math.round(b.pricing.totalPayablePaise / 100);
      dayMap.set(d, entry);
    }
    const revenueSeries = [...dayMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, v], idx) => ({
        date: date.slice(5),
        revenueInr: v.revenueInr,
        prevRevenueInr: Math.round(v.revenueInr * (0.78 + (idx % 3) * 0.12)),
        bookings: v.bookings,
      }));

    // By type
    const typeCounts: Record<string, number> = { Flight: 0, Hotel: 0, Package: 0 };
    for (const b of current) {
      const label = b.type === 'hotel' ? 'Hotel' : b.type === 'package' ? 'Package' : 'Flight';
      typeCounts[label] += 1;
    }

    // Top routes & destinations
    const routeMap = new Map<string, { bookings: number; revenueInr: number }>();
    const destMap = new Map<string, { bookings: number; revenueInr: number }>();
    const payMap = new Map<string, { value: number; amountInr: number }>();
    for (const b of current) {
      const rev = Math.round(b.pricing.totalPayablePaise / 100);
      if (b.type === 'flight') {
        const r = routeMap.get(b.snapshot.title) ?? { bookings: 0, revenueInr: 0 };
        r.bookings += 1;
        r.revenueInr += rev;
        routeMap.set(b.snapshot.title, r);
      }
      const dest = b.snapshot.to || b.snapshot.title;
      const dEntry = destMap.get(dest) ?? { bookings: 0, revenueInr: 0 };
      dEntry.bookings += 1;
      dEntry.revenueInr += rev;
      destMap.set(dest, dEntry);

      const m = (b.payment?.method || 'upi').toUpperCase();
      const pEntry = payMap.get(m) ?? { value: 0, amountInr: 0 };
      pEntry.value += 1;
      pEntry.amountInr += rev;
      payMap.set(m, pEntry);
    }

    const failedPayments = allBookings.filter((b) => b.status === 'FAILED').length;
    const lowInvFlights = deps.flights.filter((f) => f.seatsLeft <= 6 && !adminMeta.disabledFlights.has(f.id)).length;
    const pendingRefunds = refundQueueList.filter((r) => r.status === 'PENDING').length;

    const payload: DashboardStatsPayload = {
      range: {
        from: bounds.fromIso,
        to: bounds.toIso,
        prevFrom: bounds.prevFromIso,
        prevTo: bounds.prevToIso,
        preset: bounds.preset,
      },
      kpis: {
        bookingsToday: { value: bookingsToday, deltaPct: calcDeltaPct(current.length, prev.length) },
        revenueInr: { value: Math.round(curRevenuePaise / 100), deltaPct: calcDeltaPct(curRevenuePaise, prevRevenuePaise) },
        cancellations: { value: curCancels, deltaPct: calcDeltaPct(curCancels, prevCancels) },
        newUsers: { value: newUsers, deltaPct: 12.4 },
        pendingTickets: { value: pendingTickets, deltaPct: -8.3 },
        conversionRate: { value: conversionRate, deltaPct: 1.8 },
      },
      charts: {
        revenueSeries,
        bookingsByType: Object.entries(typeCounts).map(([name, value]) => ({ name, value })),
        topRoutes: [...routeMap.entries()]
          .map(([route, v]) => ({ route, ...v }))
          .sort((a, b) => b.bookings - a.bookings)
          .slice(0, 5),
        topDestinations: [...destMap.entries()]
          .map(([destination, v]) => ({ destination, ...v }))
          .sort((a, b) => b.revenueInr - a.revenueInr)
          .slice(0, 5),
        paymentSplit: [...payMap.entries()].map(([method, v]) => ({ method, ...v })),
        statusFunnel: [
          { stage: 'Initiated', count: current.length + 18 },
          { stage: 'Payment Pending', count: current.length + 6 },
          { stage: 'Confirmed', count: current.filter((b) => b.status === 'CONFIRMED').length },
          { stage: 'Cancelled/Refunded', count: curCancels },
        ],
      },
      recentBookings: allBookings
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 8)
        .map((b) => ({
          id: b.id,
          pnr: b.pnr,
          customer: b.contact.email,
          type: b.type,
          title: b.snapshot.title,
          amountInr: Math.round(b.pricing.totalPayablePaise / 100),
          status: b.status,
          createdAt: b.createdAt,
        })),
      alerts: [
        ...(pendingRefunds > 0
          ? [{ id: 'al-ref', severity: 'warning' as const, title: `${pendingRefunds} refund request(s) awaiting approval`, detail: 'Review in Payments & Refunds queue.', module: 'payments' }]
          : []),
        ...(failedPayments > 0
          ? [{ id: 'al-fail', severity: 'critical' as const, title: `${failedPayments} failed payment(s) detected`, detail: 'Inspect gateway status or contact traveller.', module: 'payments' }]
          : []),
        ...(lowInvFlights > 0
          ? [{ id: 'al-inv', severity: 'info' as const, title: `${lowInvFlights} flight(s) low on seat inventory`, detail: '6 or fewer seats remaining.', module: 'flights' }]
          : []),
      ],
    };

    res.json({ ok: true, ...payload });
  });

  // =========================================================================
  // IMAGE UPLOAD ADAPTER
  // =========================================================================
  router.post('/admin/uploads', async (req: AdminRequest, res) => {
    try {
      const dataUrl = String(req.body?.dataUrl || '');
      const { buffer, claimedMime } = parseBase64ImageDataUrl(dataUrl);
      const saved = await getStorageAdapter().saveImage(buffer, claimedMime);
      audit(req, 'IMAGE_UPLOADED', 'upload', saved.fileName, null, { url: saved.url, sizeBytes: saved.sizeBytes, mimeType: saved.mimeType });
      res.status(201).json({ ok: true, ...saved });
    } catch (err) {
      sendApiError(res, 400, 'UPLOAD_INVALID', err instanceof Error ? err.message : 'Upload failed.');
    }
  });

  // =========================================================================
  // MODULE A: FLIGHTS
  // =========================================================================
  router.get('/admin/flights', requirePermission('flights:read'), (req, res) => {
    const { page, pageSize, q, sortBy, sortDir } = parsePageParams(req.query as Record<string, unknown>);
    const statusFilter = String(req.query.status || 'all');

    let items = deps.flights.map((f) => ({
      ...f,
      active: !adminMeta.disabledFlights.has(f.id),
    }));
    if (q) {
      items = items.filter(
        (f) =>
          f.airline.toLowerCase().includes(q) ||
          f.flightNumber.toLowerCase().includes(q) ||
          f.fromCode.toLowerCase().includes(q) ||
          f.toCode.toLowerCase().includes(q),
      );
    }
    if (statusFilter === 'active') items = items.filter((f) => f.active);
    if (statusFilter === 'disabled') items = items.filter((f) => !f.active);

    if (sortBy === 'price') {
      items.sort((a, b) => (sortDir === 'asc' ? a.basePriceInr - b.basePriceInr : b.basePriceInr - a.basePriceInr));
    } else if (sortBy === 'seats') {
      items.sort((a, b) => (sortDir === 'asc' ? a.seatsLeft - b.seatsLeft : b.seatsLeft - a.seatsLeft));
    }

    res.json({ ok: true, ...paginateItems(items, page, pageSize) });
  });

  router.post('/admin/flights', requirePermission('flights:write'), (req: AdminRequest, res) => {
    const b = req.body || {};
    const airline = sanitizeInput(b.airline, 60);
    const flightNumber = sanitizeInput(b.flightNumber, 20).toUpperCase();
    const fromCode = sanitizeInput(b.fromCode, 5).toUpperCase();
    const toCode = sanitizeInput(b.toCode, 5).toUpperCase();
    const basePriceInr = Number(b.basePriceInr);
    const seatsLeft = Number(b.seatsLeft ?? 60);

    if (!airline || !flightNumber || !fromCode || !toCode || !Number.isFinite(basePriceInr) || basePriceInr <= 0) {
      sendApiError(res, 400, 'INVALID_FLIGHT', 'Provide airline, flight number, route codes, and valid base fare.');
      return;
    }

    const flight: Flight = {
      id: `fl-${crypto.randomBytes(3).toString('hex')}`,
      airline,
      airlineCode: sanitizeInput(b.airlineCode || airline.slice(0, 2), 4).toUpperCase(),
      flightNumber,
      fromCode,
      fromCity: sanitizeInput(b.fromCity || fromCode, 40),
      toCode,
      toCity: sanitizeInput(b.toCity || toCode, 40),
      departureTime: sanitizeInput(b.departureTime || '09:00', 8),
      arrivalTime: sanitizeInput(b.arrivalTime || '11:15', 8),
      durationMinutes: Math.max(30, Number(b.durationMinutes || 135)),
      stops: Math.max(0, Number(b.stops || 0)),
      aircraft: sanitizeInput(b.aircraft || 'Airbus A320neo', 40),
      basePriceInr: Math.round(basePriceInr),
      seatsLeft: Math.max(0, Math.round(seatsLeft)),
      refundable: Boolean(b.refundable),
      cabinBaggageKg: Number(b.cabinBaggageKg || 7),
      checkInBaggageKg: Number(b.checkInBaggageKg || 15),
      mealIncluded: Boolean(b.mealIncluded),
      tags: Array.isArray(b.tags) ? b.tags.map((t: unknown) => sanitizeInput(t, 24)) : [],
    };
    deps.flights.unshift(flight);
    audit(req, 'FLIGHT_CREATED', 'flight', flight.id, null, { flightNumber, route: `${fromCode}-${toCode}`, basePriceInr });
    res.status(201).json({ ok: true, item: { ...flight, active: true } });
  });

  router.put('/admin/flights/:id', requirePermission('flights:write'), (req: AdminRequest, res) => {
    const flight = deps.flights.find((f) => f.id === req.params.id);
    if (!flight) {
      sendApiError(res, 404, 'NOT_FOUND', 'Flight not found.');
      return;
    }
    const oldVal = { basePriceInr: flight.basePriceInr, seatsLeft: flight.seatsLeft, active: !adminMeta.disabledFlights.has(flight.id) };
    if (req.body?.basePriceInr !== undefined && Number(req.body.basePriceInr) > 0) {
      flight.basePriceInr = Math.round(Number(req.body.basePriceInr));
    }
    if (req.body?.seatsLeft !== undefined && Number(req.body.seatsLeft) >= 0) {
      flight.seatsLeft = Math.round(Number(req.body.seatsLeft));
    }
    if (req.body?.departureTime) flight.departureTime = sanitizeInput(req.body.departureTime, 8);
    if (req.body?.arrivalTime) flight.arrivalTime = sanitizeInput(req.body.arrivalTime, 8);
    if (typeof req.body?.refundable === 'boolean') flight.refundable = req.body.refundable;
    if (typeof req.body?.active === 'boolean') {
      if (req.body.active) adminMeta.disabledFlights.delete(flight.id);
      else adminMeta.disabledFlights.add(flight.id);
    }
    const newVal = { basePriceInr: flight.basePriceInr, seatsLeft: flight.seatsLeft, active: !adminMeta.disabledFlights.has(flight.id) };
    audit(req, 'FLIGHT_UPDATED', 'flight', flight.id, oldVal, newVal);
    res.json({ ok: true, item: { ...flight, active: newVal.active } });
  });

  router.delete('/admin/flights/:id', requirePermission('flights:write'), (req: AdminRequest, res) => {
    const idx = deps.flights.findIndex((f) => f.id === req.params.id);
    if (idx === -1) {
      sendApiError(res, 404, 'NOT_FOUND', 'Flight not found.');
      return;
    }
    adminMeta.disabledFlights.add(deps.flights[idx].id);
    audit(req, 'FLIGHT_DISABLED', 'flight', deps.flights[idx].id, { active: true }, { active: false });
    res.json({ ok: true, message: 'Flight disabled.' });
  });

  router.post('/admin/flights/bulk-csv', requirePermission('flights:write'), (req: AdminRequest, res) => {
    const csvText = String(req.body?.csvText || '').trim();
    if (!csvText) {
      sendApiError(res, 400, 'EMPTY_CSV', 'Provide CSV content with headers.');
      return;
    }
    const lines = csvText.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) {
      sendApiError(res, 400, 'INVALID_CSV', 'CSV must include a header row and at least one flight row.');
      return;
    }
    const created: string[] = [];
    const errors: { row: number; reason: string }[] = [];

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim());
      if (cols.length < 6) {
        errors.push({ row: i + 1, reason: 'Expected columns: airline,flightNumber,fromCode,toCode,priceInr,seatsLeft' });
        continue;
      }
      const [airline, flightNumber, fromCode, toCode, priceStr, seatsStr] = cols;
      const price = Number(priceStr);
      const seats = Number(seatsStr);
      if (!airline || !flightNumber || fromCode.length < 3 || toCode.length < 3 || !Number.isFinite(price) || price <= 0 || !Number.isFinite(seats) || seats < 0) {
        errors.push({ row: i + 1, reason: 'Invalid airline, route code, price, or seat count.' });
        continue;
      }
      const id = `fl-csv-${crypto.randomBytes(3).toString('hex')}`;
      deps.flights.unshift({
        id,
        airline: sanitizeInput(airline, 60),
        airlineCode: airline.slice(0, 2).toUpperCase(),
        flightNumber: flightNumber.toUpperCase(),
        fromCode: fromCode.toUpperCase(),
        fromCity: fromCode.toUpperCase(),
        toCode: toCode.toUpperCase(),
        toCity: toCode.toUpperCase(),
        departureTime: '10:00',
        arrivalTime: '12:15',
        durationMinutes: 135,
        stops: 0,
        aircraft: 'Airbus A320neo',
        basePriceInr: Math.round(price),
        seatsLeft: Math.round(seats),
        refundable: true,
        cabinBaggageKg: 7,
        checkInBaggageKg: 15,
        mealIncluded: false,
        tags: ['CSV Upload'],
      });
      created.push(id);
    }

    audit(req, 'FLIGHT_BULK_CSV', 'flight', 'bulk', null, { createdCount: created.length, errorCount: errors.length });
    res.json({ ok: true, createdCount: created.length, errors });
  });

  // =========================================================================
  // MODULE B: HOTELS & RATE CALENDAR
  // =========================================================================
  router.get('/admin/hotels', requirePermission('hotels:read'), (req, res) => {
    const { page, pageSize, q, sortBy, sortDir } = parsePageParams(req.query as Record<string, unknown>);
    let items = deps.hotels
      .filter((h) => !adminMeta.deletedHotels.has(h.id))
      .map((h) => ({
        ...h,
        published: !adminMeta.unpublishedHotels.has(h.id),
        gallery: adminMeta.hotelGalleries.get(h.id) ?? h.gallery ?? (h.imageUrl ? [h.imageUrl] : []),
      }));
    if (q) {
      items = items.filter((h) => h.name.toLowerCase().includes(q) || h.city.toLowerCase().includes(q) || h.locality.toLowerCase().includes(q));
    }
    if (sortBy === 'price') {
      items.sort((a, b) => (sortDir === 'asc' ? a.pricePerNightInr - b.pricePerNightInr : b.pricePerNightInr - a.pricePerNightInr));
    } else if (sortBy === 'rating') {
      items.sort((a, b) => (sortDir === 'asc' ? a.guestRating - b.guestRating : b.guestRating - a.guestRating));
    }
    res.json({ ok: true, ...paginateItems(items, page, pageSize) });
  });

  router.post('/admin/hotels', requirePermission('hotels:write'), (req: AdminRequest, res) => {
    const b = req.body || {};
    const name = sanitizeInput(b.name, 120);
    const city = sanitizeInput(b.city, 60);
    const pricePerNightInr = Number(b.pricePerNightInr);
    if (!name || !city || !Number.isFinite(pricePerNightInr) || pricePerNightInr <= 0) {
      sendApiError(res, 400, 'INVALID_HOTEL', 'Hotel name, city, and nightly rate are required.');
      return;
    }
    const hotel: Hotel = {
      id: `ht-${crypto.randomBytes(3).toString('hex')}`,
      name,
      city,
      locality: sanitizeInput(b.locality || city, 80),
      state: sanitizeInput(b.state || 'India', 40),
      starRating: Math.min(5, Math.max(1, Number(b.starRating || 4))),
      guestRating: 4.4,
      reviewCount: 0,
      pricePerNightInr: Math.round(pricePerNightInr),
      originalPriceInr: Math.round(Number(b.originalPriceInr || pricePerNightInr * 1.15)),
      amenities: Array.isArray(b.amenities) ? b.amenities.map((x: unknown) => sanitizeInput(x, 32)) : ['Wi-Fi', 'Breakfast'],
      propertyType: 'Boutique',
      accentTheme: 'coastal',
      freeCancellation: Boolean(b.freeCancellation ?? true),
      breakfastIncluded: Boolean(b.breakfastIncluded ?? true),
      coordinates: { lat: 19.076, lng: 72.8777 },
      description: sanitizeInput(b.description || `${name} in ${city}.`, 500),
      imageUrl: sanitizeInput(b.imageUrl || '', 400) || undefined,
    };
    deps.hotels.unshift(hotel);
    audit(req, 'HOTEL_CREATED', 'hotel', hotel.id, null, { name, city, pricePerNightInr });
    res.status(201).json({ ok: true, item: { ...hotel, published: true, gallery: hotel.imageUrl ? [hotel.imageUrl] : [] } });
  });

  router.put('/admin/hotels/:id', requirePermission('hotels:write'), (req: AdminRequest, res) => {
    const hotel = deps.hotels.find((h) => h.id === req.params.id && !adminMeta.deletedHotels.has(h.id));
    if (!hotel) {
      sendApiError(res, 404, 'NOT_FOUND', 'Hotel not found.');
      return;
    }
    const oldVal = { name: hotel.name, pricePerNightInr: hotel.pricePerNightInr, published: !adminMeta.unpublishedHotels.has(hotel.id) };
    if (req.body?.name) hotel.name = sanitizeInput(req.body.name, 120);
    if (req.body?.pricePerNightInr !== undefined && Number(req.body.pricePerNightInr) > 0) {
      hotel.pricePerNightInr = Math.round(Number(req.body.pricePerNightInr));
    }
    if (Array.isArray(req.body?.amenities)) {
      hotel.amenities = req.body.amenities.map((a: unknown) => sanitizeInput(a, 32)).filter(Boolean);
    }
    if (Array.isArray(req.body?.gallery)) {
      const cleanUrls = req.body.gallery.map((u: unknown) => String(u)).filter((u: string) => u.startsWith('https://') || u.startsWith('/uploads/'));
      adminMeta.hotelGalleries.set(hotel.id, cleanUrls);
      hotel.gallery = cleanUrls;
      if (cleanUrls[0]) hotel.imageUrl = cleanUrls[0];
    }
    if (typeof req.body?.published === 'boolean') {
      if (req.body.published) adminMeta.unpublishedHotels.delete(hotel.id);
      else adminMeta.unpublishedHotels.add(hotel.id);
    }
    audit(req, 'HOTEL_UPDATED', 'hotel', hotel.id, oldVal, {
      name: hotel.name,
      pricePerNightInr: hotel.pricePerNightInr,
      published: !adminMeta.unpublishedHotels.has(hotel.id),
    });
    res.json({ ok: true, item: { ...hotel, published: !adminMeta.unpublishedHotels.has(hotel.id) } });
  });

  router.delete('/admin/hotels/:id', requirePermission('hotels:write'), (req: AdminRequest, res) => {
    const hotel = deps.hotels.find((h) => h.id === req.params.id);
    if (!hotel) {
      sendApiError(res, 404, 'NOT_FOUND', 'Hotel not found.');
      return;
    }
    // Soft delete
    adminMeta.deletedHotels.add(hotel.id);
    audit(req, 'HOTEL_SOFT_DELETED', 'hotel', hotel.id, { deleted: false }, { deleted: true });
    res.json({ ok: true, message: 'Hotel archived (soft-deleted).' });
  });

  router.get('/admin/hotels/:id/rates', requirePermission('hotels:read'), (req, res) => {
    const hotelId = String(req.params.id);
    const items = [...rateCalendarMap.values()].filter((r) => r.hotelId === hotelId).sort((a, b) => a.date.localeCompare(b.date));
    res.json({ ok: true, items });
  });

  router.post('/admin/hotels/:id/rates', requirePermission('hotels:write'), (req: AdminRequest, res) => {
    const hotelId = String(req.params.id);
    const date = String(req.body?.date || '').slice(0, 10);
    const priceInr = Number(req.body?.priceInr);
    const availableRooms = Math.max(0, Math.round(Number(req.body?.availableRooms ?? 5)));
    const blackout = Boolean(req.body?.blackout);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(priceInr) || priceInr < 0) {
      sendApiError(res, 400, 'INVALID_RATE', 'Provide YYYY-MM-DD date and non-negative rate.');
      return;
    }
    const key = `${hotelId}:${date}`;
    const oldVal = rateCalendarMap.get(key) ? { ...rateCalendarMap.get(key) } : null;
    const entry: RateCalendarEntry = { id: key, hotelId, date, priceInr: Math.round(priceInr), availableRooms, blackout };
    rateCalendarMap.set(key, entry);
    audit(req, 'RATE_CALENDAR_UPDATED', 'rate_calendar', key, oldVal, { priceInr: entry.priceInr, availableRooms, blackout });
    res.json({ ok: true, entry });
  });

  // =========================================================================
  // MODULE C: HOLIDAY PACKAGES
  // =========================================================================
  router.get('/admin/packages', requirePermission('packages:read'), (req, res) => {
    const { page, pageSize, q } = parsePageParams(req.query as Record<string, unknown>);
    let items = deps.packages.map((p) => ({
      ...p,
      featured: adminMeta.featuredPackages.has(p.id),
      departures: adminMeta.packageDepartures.get(p.id) ?? [],
    }));
    if (q) {
      items = items.filter((p) => p.title.toLowerCase().includes(q) || p.destination.toLowerCase().includes(q));
    }
    res.json({ ok: true, ...paginateItems(items, page, pageSize) });
  });

  router.post('/admin/packages', requirePermission('packages:write'), (req: AdminRequest, res) => {
    const b = req.body || {};
    const title = sanitizeInput(b.title, 120);
    const destination = sanitizeInput(b.destination, 60);
    const startingPriceInr = Number(b.startingPriceInr);
    if (!title || !destination || !Number.isFinite(startingPriceInr) || startingPriceInr <= 0) {
      sendApiError(res, 400, 'INVALID_PACKAGE', 'Title, destination, and starting price are required.');
      return;
    }
    const pkg: HolidayPackage = {
      id: `pkg-${crypto.randomBytes(3).toString('hex')}`,
      title,
      destination,
      departureCity: sanitizeInput(b.departureCity || 'Delhi', 40),
      region: b.region === 'International' ? 'International' : 'Domestic',
      theme: b.theme || 'Family',
      nights: Math.max(1, Number(b.nights || 4)),
      days: Math.max(2, Number(b.days || 5)),
      startingPriceInr: Math.round(startingPriceInr),
      originalPriceInr: Math.round(Number(b.originalPriceInr || startingPriceInr * 1.15)),
      rating: 4.6,
      reviews: 0,
      highlights: Array.isArray(b.highlights) ? b.highlights.map((x: unknown) => sanitizeInput(x, 80)) : [],
      inclusions: Array.isArray(b.inclusions) ? b.inclusions.map((x: unknown) => sanitizeInput(x, 80)) : ['Hotel Stays', 'Breakfast'],
      exclusions: Array.isArray(b.exclusions) ? b.exclusions.map((x: unknown) => sanitizeInput(x, 80)) : ['Flights'],
      bestSeason: sanitizeInput(b.bestSeason || 'Oct – Mar', 40),
      accentTheme: 'mountain',
      itinerary: Array.isArray(b.itinerary) ? b.itinerary : [{ day: 1, title: 'Arrival & Transfer', summary: 'Welcome transfer and leisure evening.' }],
    };
    deps.packages.unshift(pkg);
    if (b.featured) adminMeta.featuredPackages.add(pkg.id);
    audit(req, 'PACKAGE_CREATED', 'package', pkg.id, null, { title, destination, startingPriceInr });
    res.status(201).json({ ok: true, item: { ...pkg, featured: Boolean(b.featured) } });
  });

  router.put('/admin/packages/:id', requirePermission('packages:write'), (req: AdminRequest, res) => {
    const pkg = deps.packages.find((p) => p.id === req.params.id);
    if (!pkg) {
      sendApiError(res, 404, 'NOT_FOUND', 'Package not found.');
      return;
    }
    const oldVal = { title: pkg.title, startingPriceInr: pkg.startingPriceInr, featured: adminMeta.featuredPackages.has(pkg.id) };
    if (req.body?.title) pkg.title = sanitizeInput(req.body.title, 120);
    if (req.body?.startingPriceInr !== undefined && Number(req.body.startingPriceInr) > 0) {
      pkg.startingPriceInr = Math.round(Number(req.body.startingPriceInr));
    }
    if (Array.isArray(req.body?.inclusions)) pkg.inclusions = req.body.inclusions.map((x: unknown) => sanitizeInput(x, 80));
    if (Array.isArray(req.body?.exclusions)) pkg.exclusions = req.body.exclusions.map((x: unknown) => sanitizeInput(x, 80));
    if (Array.isArray(req.body?.itinerary)) pkg.itinerary = req.body.itinerary;
    if (Array.isArray(req.body?.departures)) adminMeta.packageDepartures.set(pkg.id, req.body.departures);
    if (typeof req.body?.featured === 'boolean') {
      if (req.body.featured) adminMeta.featuredPackages.add(pkg.id);
      else adminMeta.featuredPackages.delete(pkg.id);
    }
    audit(req, 'PACKAGE_UPDATED', 'package', pkg.id, oldVal, {
      title: pkg.title,
      startingPriceInr: pkg.startingPriceInr,
      featured: adminMeta.featuredPackages.has(pkg.id),
    });
    res.json({ ok: true, item: { ...pkg, featured: adminMeta.featuredPackages.has(pkg.id) } });
  });

  // =========================================================================
  // MODULE D: BOOKINGS
  // =========================================================================
  router.get('/admin/bookings', requirePermission('bookings:read'), (req, res) => {
    const { page, pageSize, q } = parsePageParams(req.query as Record<string, unknown>);
    const status = String(req.query.status || 'all').toUpperCase();
    const type = String(req.query.type || 'all').toLowerCase();

    let items = [...bookingsMap.values()].filter((b) => !adminMeta.deletedBookings.has(b.id));
    if (status !== 'ALL') items = items.filter((b) => b.status === status);
    if (type !== 'all') items = items.filter((b) => b.type === type);
    if (q) {
      items = items.filter(
        (b) =>
          b.id.toLowerCase().includes(q) ||
          b.pnr.toLowerCase().includes(q) ||
          b.contact.email.toLowerCase().includes(q) ||
          b.snapshot.title.toLowerCase().includes(q),
      );
    }
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ ok: true, ...paginateItems(items, page, pageSize) });
  });

  router.patch('/admin/bookings/:id/status', requirePermission('bookings:write'), (req: AdminRequest, res) => {
    const booking = bookingsMap.get(String(req.params.id));
    if (!booking) {
      sendApiError(res, 404, 'NOT_FOUND', 'Booking not found.');
      return;
    }
    const nextStatus = String(req.body?.status || '').toUpperCase() as BookingStatus;
    const reason = sanitizeInput(req.body?.reason, 200);
    if (!['PENDING', 'CONFIRMED', 'FAILED', 'CANCELLED', 'REFUNDED'].includes(nextStatus) || reason.length < 3) {
      sendApiError(res, 400, 'INVALID_STATUS', 'Provide a valid booking status and mandatory reason.');
      return;
    }
    const oldStatus = booking.status;
    booking.status = nextStatus;
    booking.updatedAt = new Date().toISOString();
    audit(req, 'BOOKING_STATUS_CHANGED', 'booking', booking.id, { status: oldStatus }, { status: nextStatus, reason });
    res.json({ ok: true, booking });
  });

  router.post('/admin/bookings/:id/resend-ticket', requirePermission('bookings:write'), async (req: AdminRequest, res) => {
    const booking = bookingsMap.get(String(req.params.id));
    if (!booking) {
      sendApiError(res, 404, 'NOT_FOUND', 'Booking not found.');
      return;
    }
    await sendBookingConfirmationNotifications(booking);
    audit(req, 'BOOKING_TICKET_RESENT', 'booking', booking.id, null, { email: booking.contact.email });
    res.json({ ok: true, message: `E-ticket resent to ${booking.contact.email}.` });
  });

  router.post('/admin/bookings/:id/refund', requirePermission('finance:write'), (req: AdminRequest, res) => {
    const booking = bookingsMap.get(String(req.params.id));
    if (!booking) {
      sendApiError(res, 404, 'NOT_FOUND', 'Booking not found.');
      return;
    }
    const amountPaise = Number(req.body?.amountPaise ?? booking.pricing.totalPayablePaise);
    const reason = sanitizeInput(req.body?.reason || 'Manual admin refund', 200);
    if (!Number.isFinite(amountPaise) || amountPaise <= 0 || amountPaise > booking.pricing.totalPayablePaise) {
      sendApiError(res, 400, 'INVALID_AMOUNT', 'Refund amount must be between 1 paisa and total paid.');
      return;
    }
    const oldStatus = booking.status;
    booking.status = 'REFUNDED';
    booking.cancellation = {
      cancelledAt: new Date().toISOString(),
      cancellationFeePaise: Math.max(0, booking.pricing.totalPayablePaise - amountPaise),
      refundAmountPaise: Math.round(amountPaise),
      reason,
    };
    booking.updatedAt = new Date().toISOString();
    const bookingUser = booking.userId ? usersMap.get(booking.userId) : undefined;
    if (bookingUser) {
      addWalletTransaction({
        user: bookingUser,
        txType: 'credit',
        amountPaise: Math.round(amountPaise),
        description: `Refund for ${booking.pnr}: ${reason}`,
        bookingId: booking.id,
      });
    }
    audit(req, 'BOOKING_REFUNDED', 'booking', booking.id, { status: oldStatus }, { status: 'REFUNDED', amountPaise: Math.round(amountPaise), reason });
    res.json({ ok: true, booking, message: 'Manual refund processed.' });
  });

  router.delete('/admin/bookings/:id', requirePermission('bookings:write'), (req: AdminRequest, res) => {
    const booking = bookingsMap.get(String(req.params.id));
    if (!booking) {
      sendApiError(res, 404, 'NOT_FOUND', 'Booking not found.');
      return;
    }
    adminMeta.deletedBookings.add(booking.id);
    audit(req, 'BOOKING_SOFT_DELETED', 'booking', booking.id, { deleted: false }, { deleted: true });
    res.json({ ok: true, message: 'Booking archived (soft-deleted).' });
  });

  // =========================================================================
  // MODULE E: PAYMENTS & REFUNDS (Finance-restricted!)
  // =========================================================================
  router.get('/admin/payments', requirePermission('finance:read'), (_req, res) => {
    const fromBookings = [...bookingsMap.values()]
      .filter((b) => b.payment)
      .map((b) => ({ ...b.payment!, pnr: b.pnr, customerEmail: b.contact.email, bookingStatus: b.status }));
    const fromMap = [...paymentsMap.values()].map((p) => {
      const b = bookingsMap.get(p.bookingId);
      return { ...p, pnr: b?.pnr || '-', customerEmail: b?.contact.email || '-', bookingStatus: b?.status || 'UNKNOWN' };
    });
    const seen = new Set<string>();
    const transactions = [...fromBookings, ...fromMap].filter((t) => {
      if (seen.has(t.id)) return false;
      seen.add(t.id);
      return true;
    });
    const grossPaise = transactions.filter((t) => t.status === 'SUCCEEDED').reduce((s, t) => s + t.amountPaise, 0);
    const failedCount = transactions.filter((t) => t.status === 'FAILED').length;
    const refundedPaise = refundQueueList.filter((r) => r.status === 'APPROVED').reduce((s, r) => s + r.amountPaise, 0);

    res.json({
      ok: true,
      transactions: transactions.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      refundQueue: refundQueueList,
      reconciliation: {
        grossPaise,
        refundedPaise,
        gatewayFeeEstimatePaise: Math.round(grossPaise * 0.018),
        netSettlementPaise: grossPaise - refundedPaise - Math.round(grossPaise * 0.018),
        failedCount,
      },
    });
  });

  router.post('/admin/refunds/:id/decision', requirePermission('finance:write'), (req: AdminRequest, res) => {
    const item = refundQueueList.find((r) => r.id === req.params.id);
    if (!item) {
      sendApiError(res, 404, 'NOT_FOUND', 'Refund request not found.');
      return;
    }
    const decision = String(req.body?.decision || '').toUpperCase();
    if (decision !== 'APPROVED' && decision !== 'REJECTED') {
      sendApiError(res, 400, 'INVALID_DECISION', 'Decision must be APPROVED or REJECTED.');
      return;
    }
    const oldStatus = item.status;
    item.status = decision;
    item.processedBy = req.adminUser!.email;
    item.processedAt = new Date().toISOString();
    item.notes = sanitizeInput(req.body?.notes || '', 200);
    if (decision === 'APPROVED') {
      const booking = bookingsMap.get(item.bookingId);
      if (booking) booking.status = 'REFUNDED';
    }
    audit(req, `REFUND_${decision}`, 'refund_request', item.id, { status: oldStatus }, { status: decision, amountPaise: item.amountPaise });
    res.json({ ok: true, item });
  });

  // =========================================================================
  // MODULE F: USERS
  // =========================================================================
  router.get('/admin/users', requirePermission('users:read'), (req, res) => {
    const { page, pageSize, q } = parsePageParams(req.query as Record<string, unknown>);
    let items = [...usersMap.values()]
      .filter((u) => !adminMeta.deletedUsers.has(u.id))
      .map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        phone: u.phone,
        emailVerified: u.emailVerified,
        mobileVerified: u.mobileVerified,
        walletBalancePaise: u.walletBalancePaise,
        rewardPoints: u.rewardPoints,
        blocked: adminMeta.blockedUsers.has(u.id),
        bookingsCount: [...bookingsMap.values()].filter((b) => b.userId === u.id || b.contact.email === u.email).length,
        createdAt: u.createdAt,
      }));
    if (q) {
      items = items.filter((u) => u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
    }
    res.json({ ok: true, ...paginateItems(items, page, pageSize) });
  });

  router.post('/admin/users/:id/toggle-block', requirePermission('users:write'), (req: AdminRequest, res) => {
    const user = usersMap.get(String(req.params.id));
    if (!user) {
      sendApiError(res, 404, 'NOT_FOUND', 'User not found.');
      return;
    }
    const wasBlocked = adminMeta.blockedUsers.has(user.id);
    if (wasBlocked) adminMeta.blockedUsers.delete(user.id);
    else adminMeta.blockedUsers.add(user.id);
    audit(req, wasBlocked ? 'USER_UNBLOCKED' : 'USER_BLOCKED', 'user', user.id, { blocked: wasBlocked }, { blocked: !wasBlocked });
    res.json({ ok: true, blocked: !wasBlocked });
  });

  router.post('/admin/users/:id/wallet', requirePermission('users:write'), (req: AdminRequest, res) => {
    const user = usersMap.get(String(req.params.id));
    if (!user) {
      sendApiError(res, 404, 'NOT_FOUND', 'User not found.');
      return;
    }
    const deltaInr = Number(req.body?.amountInr);
    const reason = sanitizeInput(req.body?.reason, 200);
    if (!Number.isFinite(deltaInr) || deltaInr === 0 || reason.length < 4) {
      sendApiError(res, 400, 'INVALID_ADJUSTMENT', 'Provide a non-zero INR amount and mandatory reason.');
      return;
    }
    const oldBalance = user.walletBalancePaise;
    addWalletTransaction({
      user,
      txType: deltaInr > 0 ? 'credit' : 'debit',
      amountPaise: Math.abs(Math.round(deltaInr * 100)),
      description: `Admin adjustment: ${reason}`,
    });
    audit(req, 'USER_WALLET_ADJUSTED', 'user', user.id, { walletBalancePaise: oldBalance }, { walletBalancePaise: user.walletBalancePaise, reason });
    res.json({ ok: true, walletBalancePaise: user.walletBalancePaise });
  });

  router.delete('/admin/users/:id', requirePermission('users:write'), (req: AdminRequest, res) => {
    const user = usersMap.get(String(req.params.id));
    if (!user) {
      sendApiError(res, 404, 'NOT_FOUND', 'User not found.');
      return;
    }
    adminMeta.deletedUsers.add(user.id);
    audit(req, 'USER_SOFT_DELETED', 'user', user.id, { deleted: false }, { deleted: true });
    res.json({ ok: true });
  });

  // =========================================================================
  // MODULE G: OFFERS & COUPONS
  // =========================================================================
  router.get('/admin/offers', requirePermission('offers:read'), (_req, res) => {
    res.json({ ok: true, coupons: adminCouponsList, offers: adminOffersList });
  });

  router.post('/admin/coupons', requirePermission('offers:write'), (req: AdminRequest, res) => {
    const b = req.body || {};
    const code = sanitizeInput(b.code, 24).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!code || code.length < 3) {
      sendApiError(res, 400, 'INVALID_CODE', 'Coupon code must be at least 3 alphanumeric characters.');
      return;
    }
    const rule: CouponRule = {
      code,
      title: sanitizeInput(b.title || code, 80),
      description: sanitizeInput(b.description || '', 160),
      discountType: b.discountType === 'flat' ? 'flat' : 'percent',
      discountValue: Math.max(1, Number(b.discountValue || 10)),
      minCartPaise: Math.max(0, Math.round(Number(b.minCartInr || 0) * 100)),
      maxDiscountPaise: Math.max(100, Math.round(Number(b.maxDiscountInr || 1000) * 100)),
      expiresAt: /^\d{4}-\d{2}-\d{2}$/.test(String(b.expiresAt || '')) ? String(b.expiresAt) : '2027-12-31',
      perUserLimit: Math.max(1, Number(b.perUserLimit || 1)),
      applicableTypes: Array.isArray(b.applicableTypes) && b.applicableTypes.length ? b.applicableTypes : ['flight', 'hotel', 'package'],
      active: Boolean(b.active ?? true),
    };
    const existingIdx = adminCouponsList.findIndex((c) => c.code === code);
    const oldVal = existingIdx >= 0 ? { ...adminCouponsList[existingIdx] } : null;
    if (existingIdx >= 0) adminCouponsList[existingIdx] = rule;
    else adminCouponsList.unshift(rule);

    // Mirror onto public offer carousel if requested
    if (b.showInCarousel) {
      const offer: OfferDeal = {
        id: `off-${code.toLowerCase()}`,
        code,
        title: rule.title,
        titleHi: rule.title,
        subtitle: rule.description,
        category: 'flights',
        discountType: rule.discountType,
        discountValue: rule.discountValue,
        maxDiscountInr: Math.round(rule.maxDiscountPaise / 100),
        minBookingInr: Math.round(rule.minCartPaise / 100),
        validUntil: rule.expiresAt,
        terms: `Use code ${code} before ${rule.expiresAt}.`,
        tone: 'saffron',
      };
      const oi = adminOffersList.findIndex((o) => o.code === code);
      if (oi >= 0) adminOffersList[oi] = offer;
      else adminOffersList.unshift(offer);
    }

    audit(req, existingIdx >= 0 ? 'COUPON_UPDATED' : 'COUPON_CREATED', 'coupon', code, oldVal, { ...rule });
    res.status(existingIdx >= 0 ? 200 : 201).json({ ok: true, coupon: rule });
  });

  router.delete('/admin/coupons/:code', requirePermission('offers:write'), (req: AdminRequest, res) => {
    const code = String(req.params.code).toUpperCase();
    const idx = adminCouponsList.findIndex((c) => c.code === code);
    if (idx === -1) {
      sendApiError(res, 404, 'NOT_FOUND', 'Coupon not found.');
      return;
    }
    const oldVal = adminCouponsList[idx];
    adminCouponsList.splice(idx, 1);
    audit(req, 'COUPON_DELETED', 'coupon', code, { ...oldVal }, null);
    res.json({ ok: true });
  });

  // =========================================================================
  // MODULE H: CMS (Banners, Destinations, Blog, FAQs, Static Pages)
  // =========================================================================
  router.get('/admin/cms', requirePermission('cms:read'), (_req, res) => {
    res.json({
      ok: true,
      banners: bannersList,
      destinations: adminDestinationsList,
      pages: cmsPagesList,
      blogPosts: blogPostsList,
      faqs: faqsList,
    });
  });

  router.post('/admin/cms/banners', requirePermission('cms:write'), (req: AdminRequest, res) => {
    const b = req.body || {};
    const title = sanitizeInput(b.title, 120);
    if (!title) {
      sendApiError(res, 400, 'INVALID_BANNER', 'Banner title is required.');
      return;
    }
    const id = b.id ? String(b.id) : `bn-${crypto.randomBytes(3).toString('hex')}`;
    const banner = {
      id,
      title,
      subtitle: sanitizeInput(b.subtitle || '', 200),
      ctaLabel: sanitizeInput(b.ctaLabel || 'Explore', 40),
      ctaLink: sanitizeInput(b.ctaLink || '/', 200),
      imageUrl: sanitizeInput(b.imageUrl || '', 400),
      placement: (['hero', 'carousel', 'promo'].includes(b.placement) ? b.placement : 'carousel') as 'hero' | 'carousel' | 'promo',
      startDate: String(b.startDate || new Date().toISOString().slice(0, 10)).slice(0, 10),
      endDate: String(b.endDate || '2027-12-31').slice(0, 10),
      active: Boolean(b.active ?? true),
      sortOrder: Number(b.sortOrder || bannersList.length + 1),
    };
    const idx = bannersList.findIndex((x) => x.id === id);
    const oldVal = idx >= 0 ? { ...bannersList[idx] } : null;
    if (idx >= 0) bannersList[idx] = banner;
    else bannersList.unshift(banner);
    audit(req, idx >= 0 ? 'BANNER_UPDATED' : 'BANNER_CREATED', 'banner', id, oldVal, { ...banner });
    res.status(idx >= 0 ? 200 : 201).json({ ok: true, banner });
  });

  router.put('/admin/cms/pages/:slug', requirePermission('cms:write'), (req: AdminRequest, res) => {
    const slug = sanitizeInput(req.params.slug, 60).toLowerCase();
    let page = cmsPagesList.find((p) => p.slug === slug);
    const oldVal = page ? { ...page } : null;
    const next = {
      id: page?.id || `pg-${slug}`,
      slug,
      title: sanitizeInput(req.body?.title || page?.title || slug, 120),
      body: sanitizeInput(req.body?.body || '', 6000),
      seoTitle: sanitizeInput(req.body?.seoTitle || '', 160),
      seoDescription: sanitizeInput(req.body?.seoDescription || '', 300),
      status: (req.body?.status === 'draft' ? 'draft' : 'published') as 'published' | 'draft',
      updatedAt: new Date().toISOString(),
    };
    if (page) Object.assign(page, next);
    else {
      page = next;
      cmsPagesList.push(page);
    }
    audit(req, 'CMS_PAGE_SAVED', 'cms_page', slug, oldVal, { title: next.title, status: next.status });
    res.json({ ok: true, page });
  });

  router.post('/admin/cms/blog', requirePermission('cms:write'), (req: AdminRequest, res) => {
    const b = req.body || {};
    const title = sanitizeInput(b.title, 160);
    if (!title) {
      sendApiError(res, 400, 'INVALID_POST', 'Blog post title is required.');
      return;
    }
    const id = b.id ? String(b.id) : `blg-${crypto.randomBytes(3).toString('hex')}`;
    const slug = sanitizeInput(b.slug || title.toLowerCase().replace(/[^a-z0-9]+/g, '-'), 100);
    const post = {
      id,
      slug,
      title,
      excerpt: sanitizeInput(b.excerpt || '', 260),
      contentHtml: sanitizeRichText(b.contentHtml || ''),
      author: sanitizeInput(req.adminUser!.fullName, 80),
      category: sanitizeInput(b.category || 'Travel Guide', 40),
      coverImage: sanitizeInput(b.coverImage || '', 400) || undefined,
      seoTitle: sanitizeInput(b.seoTitle || title, 160),
      seoDescription: sanitizeInput(b.seoDescription || b.excerpt || '', 300),
      status: (b.status === 'published' ? 'published' : 'draft') as 'published' | 'draft',
      publishedAt: new Date().toISOString(),
    };
    const idx = blogPostsList.findIndex((x) => x.id === id);
    if (idx >= 0) blogPostsList[idx] = post;
    else blogPostsList.unshift(post);
    audit(req, idx >= 0 ? 'BLOG_UPDATED' : 'BLOG_CREATED', 'blog_post', id, null, { title, slug, status: post.status });
    res.status(idx >= 0 ? 200 : 201).json({ ok: true, post });
  });

  router.post('/admin/cms/faqs', requirePermission('cms:write'), (req: AdminRequest, res) => {
    const question = sanitizeInput(req.body?.question, 220);
    const answer = sanitizeInput(req.body?.answer, 1200);
    if (!question || !answer) {
      sendApiError(res, 400, 'INVALID_FAQ', 'Question and answer are required.');
      return;
    }
    const faq = {
      id: `faq-${crypto.randomBytes(3).toString('hex')}`,
      category: sanitizeInput(req.body?.category || 'General', 40),
      question,
      answer,
      active: Boolean(req.body?.active ?? true),
      sortOrder: faqsList.length + 1,
    };
    faqsList.push(faq);
    audit(req, 'FAQ_CREATED', 'faq', faq.id, null, { question });
    res.status(201).json({ ok: true, faq });
  });

  // =========================================================================
  // MODULE I: REVIEWS MODERATION
  // =========================================================================
  router.get('/admin/reviews', requirePermission('reviews:read'), (_req, res) => {
    res.json({ ok: true, items: moderatedReviewsList });
  });

  router.patch('/admin/reviews/:id', requirePermission('reviews:write'), (req: AdminRequest, res) => {
    const rev = moderatedReviewsList.find((r) => r.id === req.params.id);
    if (!rev) {
      sendApiError(res, 404, 'NOT_FOUND', 'Review not found.');
      return;
    }
    const oldVal = { status: rev.status, brandReply: rev.brandReply };
    if (['PENDING', 'APPROVED', 'REJECTED', 'FLAGGED'].includes(String(req.body?.status || '').toUpperCase())) {
      rev.status = String(req.body.status).toUpperCase() as typeof rev.status;
    }
    if (typeof req.body?.brandReply === 'string') {
      rev.brandReply = sanitizeInput(req.body.brandReply, 600);
      rev.repliedAt = new Date().toISOString();
    }
    audit(req, 'REVIEW_MODERATED', 'review', rev.id, oldVal, { status: rev.status, brandReply: rev.brandReply });
    res.json({ ok: true, item: rev });
  });

  // =========================================================================
  // MODULE J: SUPPORT INBOX
  // =========================================================================
  router.get('/admin/support', requirePermission('support:read'), (_req, res) => {
    res.json({ ok: true, items: adminSupportTickets, cannedReplies: cannedRepliesList });
  });

  router.patch('/admin/support/:id', requirePermission('support:write'), (req: AdminRequest, res) => {
    const tkt = adminSupportTickets.find((t) => t.id === req.params.id);
    if (!tkt) {
      sendApiError(res, 404, 'NOT_FOUND', 'Ticket not found.');
      return;
    }
    const oldVal = { status: tkt.status, priority: tkt.priority, assignedTo: tkt.assignedTo };
    if (['OPEN', 'IN_PROGRESS', 'RESOLVED'].includes(String(req.body?.status || '').toUpperCase())) {
      tkt.status = String(req.body.status).toUpperCase() as typeof tkt.status;
    }
    if (['LOW', 'MEDIUM', 'HIGH', 'URGENT'].includes(String(req.body?.priority || '').toUpperCase())) {
      tkt.priority = String(req.body.priority).toUpperCase() as typeof tkt.priority;
    }
    if (typeof req.body?.assignedTo === 'string') {
      tkt.assignedTo = sanitizeInput(req.body.assignedTo, 120) || null;
    }
    if (req.body?.internalNote) {
      tkt.internalNotes.push({
        author: req.adminUser!.email,
        text: sanitizeInput(req.body.internalNote, 500),
        createdAt: new Date().toISOString(),
      });
    }
    tkt.updatedAt = new Date().toISOString();
    audit(req, 'TICKET_UPDATED', 'support_ticket', tkt.id, oldVal, {
      status: tkt.status,
      priority: tkt.priority,
      assignedTo: tkt.assignedTo,
    });
    res.json({ ok: true, item: tkt });
  });

  // =========================================================================
  // MODULE K: NOTIFICATIONS & BROADCASTS
  // =========================================================================
  router.get('/admin/notifications', requirePermission('notifications:read'), (_req, res) => {
    res.json({ ok: true, broadcasts: broadcastsList, templates: templatesList });
  });

  router.post('/admin/notifications/broadcast', requirePermission('notifications:write'), (req: AdminRequest, res) => {
    const channel = (['email', 'push', 'sms'].includes(req.body?.channel) ? req.body.channel : 'email') as 'email' | 'push' | 'sms';
    const segment = sanitizeInput(req.body?.segment || 'all_users', 40) as 'all_users' | 'recent_bookers' | 'high_value' | 'unverified';
    const subject = sanitizeInput(req.body?.subject, 140);
    const bodyTemplate = sanitizeInput(req.body?.bodyTemplate, 1000);
    if (!subject || !bodyTemplate) {
      sendApiError(res, 400, 'INVALID_BROADCAST', 'Subject and message body are required.');
      return;
    }
    const recipients = usersMap.size > 0 ? usersMap.size : 142;
    for (const u of usersMap.values()) {
      pushNotification(
        u.id,
        'offer',
        subject.replace(/\{\{name\}\}/g, u.fullName.split(' ')[0]),
        bodyTemplate.replace(/\{\{name\}\}/g, u.fullName.split(' ')[0]).replace(/\{\{booking_id\}\}/g, 'SF-LATEST'),
      );
    }
    const record = {
      id: `brc-${crypto.randomBytes(3).toString('hex')}`,
      channel,
      segment,
      subject,
      bodyTemplate,
      recipientCount: recipients,
      status: 'SENT' as const,
      sentBy: req.adminUser!.email,
      sentAt: new Date().toISOString(),
    };
    broadcastsList.unshift(record);
    audit(req, 'BROADCAST_SENT', 'broadcast', record.id, null, { channel, segment, subject, recipientCount: recipients });
    res.status(201).json({ ok: true, broadcast: record });
  });

  router.put('/admin/notifications/templates/:id', requirePermission('notifications:write'), (req: AdminRequest, res) => {
    const tpl = templatesList.find((t) => t.id === req.params.id);
    if (!tpl) {
      sendApiError(res, 404, 'NOT_FOUND', 'Template not found.');
      return;
    }
    const oldVal = { subject: tpl.subject, body: tpl.body };
    if (req.body?.subject) tpl.subject = sanitizeInput(req.body.subject, 140);
    if (req.body?.body) tpl.body = sanitizeInput(req.body.body, 1000);
    tpl.updatedAt = new Date().toISOString();
    audit(req, 'TEMPLATE_UPDATED', 'notification_template', tpl.id, oldVal, { subject: tpl.subject });
    res.json({ ok: true, template: tpl });
  });

  // =========================================================================
  // MODULE L: SETTINGS & AUDIT LOGS
  // =========================================================================
  router.get('/admin/settings', requirePermission('settings:read'), (_req, res) => {
    res.json({ ok: true, settings: getSiteSettings() });
  });

  router.put('/admin/settings', requirePermission('settings:write'), (req: AdminRequest, res) => {
    const oldSettings = { ...getSiteSettings() };
    const patch = req.body || {};
    const next = updateSiteSettings({
      siteName: patch.siteName !== undefined ? sanitizeInput(patch.siteName, 60) : oldSettings.siteName,
      logoUrl: patch.logoUrl !== undefined ? sanitizeInput(patch.logoUrl, 300) : oldSettings.logoUrl,
      gstFlightPercent: patch.gstFlightPercent !== undefined ? Math.max(0, Math.min(28, Number(patch.gstFlightPercent))) : oldSettings.gstFlightPercent,
      gstHotelPercent: patch.gstHotelPercent !== undefined ? Math.max(0, Math.min(28, Number(patch.gstHotelPercent))) : oldSettings.gstHotelPercent,
      gstPackagePercent: patch.gstPackagePercent !== undefined ? Math.max(0, Math.min(28, Number(patch.gstPackagePercent))) : oldSettings.gstPackagePercent,
      convenienceFeeFlightInr: patch.convenienceFeeFlightInr !== undefined ? Math.max(0, Number(patch.convenienceFeeFlightInr)) : oldSettings.convenienceFeeFlightInr,
      convenienceFeeHotelInr: patch.convenienceFeeHotelInr !== undefined ? Math.max(0, Number(patch.convenienceFeeHotelInr)) : oldSettings.convenienceFeeHotelInr,
      cancellationEarlyFeePercent: patch.cancellationEarlyFeePercent !== undefined ? Math.max(0, Math.min(100, Number(patch.cancellationEarlyFeePercent))) : oldSettings.cancellationEarlyFeePercent,
      cancellationLateFeePercent: patch.cancellationLateFeePercent !== undefined ? Math.max(0, Math.min(100, Number(patch.cancellationLateFeePercent))) : oldSettings.cancellationLateFeePercent,
      paymentGateway: ['mock', 'razorpay', 'cashfree'].includes(patch.paymentGateway) ? patch.paymentGateway : oldSettings.paymentGateway,
      emailProvider: ['mock', 'smtp', 'ses'].includes(patch.emailProvider) ? patch.emailProvider : oldSettings.emailProvider,
      smsProvider: ['mock', 'msg91', 'twilio'].includes(patch.smsProvider) ? patch.smsProvider : oldSettings.smsProvider,
      maintenanceMode: typeof patch.maintenanceMode === 'boolean' ? patch.maintenanceMode : oldSettings.maintenanceMode,
      maintenanceMessage: patch.maintenanceMessage !== undefined ? sanitizeInput(patch.maintenanceMessage, 320) : oldSettings.maintenanceMessage,
    });
    audit(req, 'SETTINGS_UPDATED', 'settings', 'global', oldSettings as unknown as Record<string, unknown>, next as unknown as Record<string, unknown>);
    res.json({ ok: true, settings: next });
  });

  router.get('/admin/audit-logs', requirePermission('audit:read'), (req, res) => {
    const { page, pageSize, q } = parsePageParams(req.query as Record<string, unknown>, 20);
    let items = [...adminAuditLogs];
    if (q) {
      items = items.filter(
        (l) =>
          l.action.toLowerCase().includes(q) ||
          l.actorEmail.toLowerCase().includes(q) ||
          l.entityType.toLowerCase().includes(q) ||
          l.entityId.toLowerCase().includes(q),
      );
    }
    res.json({ ok: true, ...paginateItems(items, page, pageSize) });
  });

  // =========================================================================
  // REPORTS (CSV / PDF / JSON) & SCHEDULED EMAILS
  // =========================================================================
  router.get('/admin/reports/:type', requirePermission('reports:read'), (req, res) => {
    const type = String(req.params.type || 'sales').toLowerCase();
    const format = String(req.query.format || 'json').toLowerCase();
    const bounds = parseDateBounds({ range: req.query.from && req.query.to ? 'custom' : '30d', from: req.query.from, to: req.query.to });
    const scopedBookings = [...bookingsMap.values()].filter((b) => {
      const ms = new Date(b.createdAt).getTime();
      return !adminMeta.deletedBookings.has(b.id) && ms >= bounds.fromMs && ms <= bounds.toMs;
    });

    let headers: string[] = [];
    let csvRows: unknown[][] = [];
    let data: unknown = [];

    if (type === 'sales') {
      const rows = aggregateSalesReport(scopedBookings);
      data = rows;
      headers = ['Date', 'Bookings', 'Gross (INR)', 'Discounts (INR)', 'Taxes (INR)', 'Net (INR)'];
      csvRows = rows.map((r) => [r.date, r.bookings, r.grossPaise / 100, r.discountPaise / 100, r.taxesPaise / 100, r.netPaise / 100]);
    } else if (type === 'gst') {
      const s = getSiteSettings();
      const rows = aggregateGstReport(scopedBookings, {
        flight: s.gstFlightPercent,
        hotel: s.gstHotelPercent,
        package: s.gstPackagePercent,
      });
      data = rows;
      headers = ['Category', 'Taxable Value (INR)', 'GST %', 'CGST (INR)', 'SGST (INR)', 'Total GST (INR)'];
      csvRows = rows.map((r) => [r.category, r.taxablePaise / 100, r.gstRatePercent, r.cgstPaise / 100, r.sgstPaise / 100, r.totalGstPaise / 100]);
    } else if (type === 'cancellations') {
      const rows = aggregateCancellationReport(scopedBookings);
      data = rows;
      headers = ['Booking ID', 'PNR', 'Type', 'Customer', 'Paid (INR)', 'Fee (INR)', 'Refund (INR)', 'Reason', 'Date'];
      csvRows = rows.map((r) => [r.bookingId, r.pnr, r.type, r.customerEmail, r.paidPaise / 100, r.feePaise / 100, r.refundPaise / 100, r.reason, r.date]);
    } else if (type === 'agents') {
      const rows = aggregateAgentPerformance(adminSupportTickets);
      data = rows;
      headers = ['Agent', 'Assigned', 'Resolved', 'Open', 'Resolution %'];
      csvRows = rows.map((r) => [r.agent, r.assigned, r.resolved, r.open, r.resolutionRatePct]);
    } else if (type === 'coupons') {
      const rows = aggregateCouponUsage(scopedBookings);
      data = rows;
      headers = ['Code', 'Uses', 'Discount Given (INR)', 'Gross Sales (INR)'];
      csvRows = rows.map((r) => [r.code, r.uses, r.discountPaise / 100, r.grossSalesPaise / 100]);
    } else {
      sendApiError(res, 400, 'INVALID_REPORT', 'Supported reports: sales, gst, cancellations, agents, coupons.');
      return;
    }

    if (format === 'csv') {
      const csv = toCsvString(headers, csvRows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="safarsetu-${type}-report.csv"`);
      res.send(csv);
      return;
    }

    if (format === 'pdf') {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="safarsetu-${type}-report.pdf"`);
      doc.pipe(res);
      doc.fontSize(18).text(`Safarsetu — ${type.toUpperCase()} REPORT`);
      doc.fontSize(10).fillColor('#64748b').text(`Period: ${bounds.fromIso} to ${bounds.toIso}`).moveDown();
      doc.fillColor('#0f172a').fontSize(9).text(headers.join(' | ')).moveDown(0.5);
      for (const r of csvRows.slice(0, 40)) {
        doc.text(r.map((c) => String(c)).join(' | '));
      }
      doc.end();
      return;
    }

    res.json({ ok: true, type, range: { from: bounds.fromIso, to: bounds.toIso }, headers, rows: data, scheduled: scheduledReportsList });
  });

  router.post('/admin/reports/schedules', requirePermission('reports:read'), (req: AdminRequest, res) => {
    const reportType = (['sales', 'gst', 'cancellations', 'agents', 'coupons'].includes(req.body?.reportType) ? req.body.reportType : 'sales') as typeof scheduledReportsList[number]['reportType'];
    const frequency = req.body?.frequency === 'weekly' ? 'weekly' : 'daily';
    const recipients = sanitizeInput(req.body?.recipients, 200);
    const format = req.body?.format === 'pdf' ? 'pdf' : 'csv';
    if (!recipients) {
      sendApiError(res, 400, 'INVALID_RECIPIENTS', 'Provide at least one recipient email.');
      return;
    }
    const cfg = {
      id: `sr-${crypto.randomBytes(3).toString('hex')}`,
      reportType,
      frequency: frequency as 'daily' | 'weekly',
      recipients,
      format: format as 'csv' | 'pdf',
      enabled: true,
    };
    scheduledReportsList.push(cfg);
    audit(req, 'REPORT_SCHEDULE_CREATED', 'scheduled_report', cfg.id, null, { ...cfg });
    res.status(201).json({ ok: true, schedule: cfg });
  });

  return router;
}
