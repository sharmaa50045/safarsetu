import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { UserRole } from '../../src/types/auth.ts';

// Ephemeral CSPRNG fallbacks when env vars are unset in preview
const globalSecrets = globalThis as typeof globalThis & {
  __safarsetuAccessSecret?: string;
  __safarsetuRefreshSecret?: string;
  __safarsetuEncKey?: Buffer;
};

function getAccessSecret(): string {
  if (process.env.JWT_ACCESS_SECRET && process.env.JWT_ACCESS_SECRET.length >= 16) {
    return process.env.JWT_ACCESS_SECRET;
  }
  return (globalSecrets.__safarsetuAccessSecret ??= crypto.randomBytes(32).toString('hex'));
}

function getRefreshSecret(): string {
  if (process.env.JWT_REFRESH_SECRET && process.env.JWT_REFRESH_SECRET.length >= 16) {
    return process.env.JWT_REFRESH_SECRET;
  }
  return (globalSecrets.__safarsetuRefreshSecret ??= crypto.randomBytes(32).toString('hex'));
}

function getEncryptionKey(): Buffer {
  const raw = process.env.DATA_ENCRYPTION_KEY;
  if (raw && raw.length >= 16) {
    return crypto.createHash('sha256').update(raw, 'utf8').digest();
  }
  return (globalSecrets.__safarsetuEncKey ??= crypto.randomBytes(32));
}

export const ACCESS_COOKIE_NAME = 'ss_access_token';
export const REFRESH_COOKIE_NAME = 'ss_refresh_token';
export const OAUTH_STATE_COOKIE_NAME = 'oauth_state_nonce';
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
export const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  email: string;
  sid: string;
  typ: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  sid: string;
  jti: string;
  typ: 'refresh';
}

export function sanitizeInput(value: unknown, maxLen = 160): string {
  return String(value ?? '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

// AES-256-GCM encryption at rest for sensitive traveller passport numbers
export function encryptSensitiveField(plain: string): string {
  const clean = plain.trim().toUpperCase();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${tag.toString('base64')}.${encrypted.toString('base64')}`;
}

export function decryptSensitiveField(blob: string): string {
  const parts = blob.split('.');
  if (parts.length !== 3) throw new Error('Invalid encrypted payload.');
  const [ivB64, tagB64, dataB64] = parts;
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    Buffer.from(ivB64, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function maskPassport(rawOrLast4: string): string {
  const clean = rawOrLast4.replace(/\s+/g, '');
  const tail = clean.slice(-4);
  return tail ? `••••••${tail}` : '';
}

export function signAccessToken(payload: Omit<AccessTokenPayload, 'typ'>): string {
  return jwt.sign({ ...payload, typ: 'access' }, getAccessSecret(), {
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  });
}

export function signRefreshToken(payload: Omit<RefreshTokenPayload, 'typ'>): string {
  return jwt.sign({ ...payload, typ: 'refresh' }, getRefreshSecret(), {
    expiresIn: REFRESH_TOKEN_TTL_SECONDS,
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload | null {
  try {
    const decoded = jwt.verify(token, getAccessSecret()) as AccessTokenPayload;
    if (decoded.typ !== 'access' || !decoded.sub || !decoded.sid) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function verifyRefreshToken(token: string): RefreshTokenPayload | null {
  try {
    const decoded = jwt.verify(token, getRefreshSecret()) as RefreshTokenPayload;
    if (decoded.typ !== 'refresh' || !decoded.sub || !decoded.sid || !decoded.jti) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function cookieOptions(maxAgeMs: number, path = '/') {
  return {
    httpOnly: true,
    secure: true, // Required for SameSite=None in cross-origin preview iframe
    sameSite: 'none' as const,
    path,
    maxAge: maxAgeMs,
  };
}

export function setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
  res.cookie(ACCESS_COOKIE_NAME, accessToken, cookieOptions(ACCESS_TOKEN_TTL_SECONDS * 1000, '/'));
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, cookieOptions(REFRESH_TOKEN_TTL_SECONDS * 1000, '/'));
}

export function clearAuthCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE_NAME, { httpOnly: true, secure: true, sameSite: 'none', path: '/' });
  res.clearCookie(REFRESH_COOKIE_NAME, { httpOnly: true, secure: true, sameSite: 'none', path: '/' });
}

export function getAppUrl(): string {
  const raw = process.env.APP_URL || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigins(req: Request): Set<string> {
  const origins = new Set<string>();
  try {
    origins.add(new URL(getAppUrl()).origin);
  } catch {
    // ignore malformed APP_URL
  }
  const fwdHost = req.headers['x-forwarded-host'];
  const host = (typeof fwdHost === 'string' ? fwdHost.split(',')[0].trim() : '') || req.headers.host;
  const proto =
    (typeof req.headers['x-forwarded-proto'] === 'string'
      ? req.headers['x-forwarded-proto'].split(',')[0].trim()
      : '') || req.protocol || 'http';
  if (host) {
    origins.add(`${proto}://${host}`);
    origins.add(`https://${host}`);
    origins.add(`http://${host}`);
  }
  return origins;
}

// CSRF defense for cookie-authenticated mutations (POST/PUT/PATCH/DELETE)
export function csrfProtection(req: Request, res: Response, next: NextFunction) {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }
  const originHeader = req.headers.origin;
  if (typeof originHeader === 'string' && originHeader.length > 0) {
    const allowed = getExpectedOrigins(req);
    if (!allowed.has(originHeader)) {
      res.status(403).json({
        ok: false,
        error: { code: 'CSRF_ORIGIN_MISMATCH', message: 'Request origin is not allowed.' },
        message: 'Request origin is not allowed.',
      });
      return;
    }
    next();
    return;
  }
  // When Origin is omitted (non-browser clients), require custom header
  if (req.headers['x-requested-with']) {
    next();
    return;
  }
  res.status(403).json({
    ok: false,
    error: { code: 'CSRF_HEADER_REQUIRED', message: 'Missing CSRF protection header.' },
    message: 'Missing CSRF protection header.',
  });
}

// Sliding-window IP rate limiter
const ipBuckets = new Map<string, number[]>();
export function createRateLimiter(scope: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${scope}:${req.ip || 'unknown'}`;
    const now = Date.now();
    const list = (ipBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (list.length >= maxRequests) {
      res.status(429).json({
        ok: false,
        error: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again in a moment.' },
        message: 'Too many requests. Please try again in a moment.',
      });
      return;
    }
    list.push(now);
    ipBuckets.set(key, list);
    next();
  };
}

export function extractAccessToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim() || null;
  }
  const cookieToken = (req as Request & { cookies?: Record<string, string> }).cookies?.[ACCESS_COOKIE_NAME];
  return cookieToken || null;
}

export function requireRole(allowedRoles: UserRole[]) {
  return (req: Request & { authUser?: AccessTokenPayload }, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      res.status(401).json({
        ok: false,
        error: { code: 'UNAUTHORIZED', message: 'Please sign in to continue.' },
        message: 'Please sign in to continue.',
      });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({
        ok: false,
        error: { code: 'FORBIDDEN', message: 'You do not have permission to access this resource.' },
        message: 'You do not have permission to access this resource.',
      });
      return;
    }
    next();
  };
}

export function sendApiError(
  res: Response,
  status: number,
  code: string,
  message: string,
  fieldErrors?: Record<string, string>,
) {
  res.status(status).json({
    ok: false,
    error: { code, message, ...(fieldErrors ? { fieldErrors } : {}) },
    message,
  });
}
