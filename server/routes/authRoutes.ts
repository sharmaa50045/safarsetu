import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  evaluatePasswordStrength,
  isValidEmail,
  isValidIndianMobile,
  isValidOtpCode,
  normalizeIndianMobile,
} from '../../src/utils/authValidation.ts';
import {
  addWalletTransaction,
  createResetToken,
  createVerifyToken,
  defaultPreferences,
  findUserByEmail,
  findUserByPhone,
  issueOtp,
  linkGuestBookingsToUser,
  LOCKOUT_DURATION_MS,
  logMockAuthEmail,
  logMockSms,
  makeReferralCode,
  MAX_FAILED_LOGINS,
  oauthStatesMap,
  pushNotification,
  recordAudit,
  resetTokensMap,
  revokeAllUserSessions,
  sessionsMap,
  type StoredUser,
  toSafeUser,
  usersMap,
  verifyOtpRecord,
  verifyTokensMap,
  WELCOME_POINTS,
  WELCOME_WALLET_PAISE,
} from '../services/authStore.ts';
import {
  type AccessTokenPayload,
  clearAuthCookies,
  cookieOptions,
  createRateLimiter,
  csrfProtection,
  extractAccessToken,
  getAppUrl,
  hashPassword,
  OAUTH_STATE_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  REFRESH_TOKEN_TTL_SECONDS,
  sanitizeInput,
  sendApiError,
  setAuthCookies,
  sha256Hex,
  signAccessToken,
  signRefreshToken,
  timingSafeHexEqual,
  verifyAccessToken,
  verifyPassword,
  verifyRefreshToken,
} from '../services/security.ts';

export type AuthedRequest = Request & {
  authUser?: AccessTokenPayload;
  cookies?: Record<string, string>;
};

const isPreviewHelperEnabled = () => process.env.NODE_ENV !== 'production';

function createSessionAndSetCookies(req: Request, res: Response, user: StoredUser) {
  const sid = `ses_${crypto.randomBytes(8).toString('hex')}`;
  const jti = crypto.randomBytes(12).toString('hex');
  const refreshToken = signRefreshToken({ sub: user.id, sid, jti });
  const accessToken = signAccessToken({
    sub: user.id,
    role: user.role,
    email: user.email,
    sid,
  });

  const ua = sanitizeInput(req.headers['user-agent'] || 'Web Browser', 180);
  sessionsMap.set(sid, {
    id: sid,
    userId: user.id,
    refreshTokenHash: sha256Hex(refreshToken),
    deviceLabel: ua.includes('Mobile') ? 'Mobile Browser' : 'Desktop Browser',
    ip: req.ip || 'unknown',
    userAgent: ua,
    expiresAt: Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000,
    revokedAt: null,
    createdAt: new Date().toISOString(),
  });

  setAuthCookies(res, accessToken, refreshToken);
  return { sid, accessToken };
}

export function attachOptionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  const token = extractAccessToken(req);
  if (token) {
    const payload = verifyAccessToken(token);
    if (payload) {
      const user = usersMap.get(payload.sub);
      const session = sessionsMap.get(payload.sid);
      if (user && !user.deletedAt && session && !session.revokedAt && session.expiresAt > Date.now()) {
        req.authUser = payload;
      }
    }
  }
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractAccessToken(req);
  if (!token) {
    sendApiError(res, 401, 'UNAUTHORIZED', 'Please sign in to continue.');
    return;
  }
  const payload = verifyAccessToken(token);
  if (!payload) {
    sendApiError(res, 401, 'TOKEN_EXPIRED', 'Your session has expired. Refreshing or sign in again.');
    return;
  }
  const user = usersMap.get(payload.sub);
  const session = sessionsMap.get(payload.sid);
  if (!user || user.deletedAt) {
    sendApiError(res, 401, 'ACCOUNT_UNAVAILABLE', 'This account is no longer active.');
    return;
  }
  if (!session || session.revokedAt || session.expiresAt <= Date.now()) {
    sendApiError(res, 401, 'SESSION_REVOKED', 'Your session was signed out. Please log in again.');
    return;
  }
  req.authUser = payload;
  next();
}

function renderOAuthCallbackHtml(success: boolean, message?: string) {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: message || 'Google sign-in failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const text = success
    ? 'Signed in with Google. Closing window...'
    : 'Google sign-in could not be completed. You can close this window.';
  return `<!doctype html><html><head><meta charset="utf-8"><title>Safarsetu Sign-In</title></head><body><script>(function(){var m=${safeJson};if(window.opener){window.opener.postMessage(m,window.location.origin);window.close();}else{window.location.href='/account';}})();</script><p>${text}</p></body></html>`;
}

export async function handleGoogleOAuthCallback(req: AuthedRequest, res: Response) {
  const code = String(req.query.code || '');
  const state = String(req.query.state || '');
  const nonceCookie = req.cookies?.[OAUTH_STATE_COOKIE_NAME];
  res.clearCookie(OAUTH_STATE_COOKIE_NAME, { httpOnly: true, secure: true, sameSite: 'none', path: '/auth/callback' });

  const stateEntry = oauthStatesMap.get(state);
  oauthStatesMap.delete(state);
  if (!code || !state || !nonceCookie || !stateEntry || stateEntry.expiresAt <= Date.now()) {
    res.status(400).send(renderOAuthCallbackHtml(false, 'Invalid or expired OAuth state.'));
    return;
  }
  if (!timingSafeHexEqual(stateEntry.nonceHash, sha256Hex(nonceCookie))) {
    res.status(400).send(renderOAuthCallbackHtml(false, 'CSRF verification failed.'));
    return;
  }

  const clientId = process.env.GOOGLE_CLIENT_ID || '';
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || '';
  const redirectUri = `${getAppUrl()}/auth/callback`;
  if (!clientId || !clientSecret) {
    res.status(400).send(renderOAuthCallbackHtml(false, 'Google OAuth credentials are not configured.'));
    return;
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    if (!tokenRes.ok) {
      res.status(400).send(renderOAuthCallbackHtml(false, 'Google token exchange failed.'));
      return;
    }
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      res.status(400).send(renderOAuthCallbackHtml(false, 'Missing access token from Google.'));
      return;
    }
    const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    if (!profileRes.ok) {
      res.status(400).send(renderOAuthCallbackHtml(false, 'Unable to read Google profile.'));
      return;
    }
    const profile = (await profileRes.json()) as {
      email?: string;
      name?: string;
      picture?: string;
      email_verified?: boolean;
    };
    const email = sanitizeInput(profile.email, 160).toLowerCase();
    if (!isValidEmail(email)) {
      res.status(400).send(renderOAuthCallbackHtml(false, 'Google account did not return a valid email.'));
      return;
    }

    let user = findUserByEmail(email);
    if (!user) {
      const nowIso = new Date().toISOString();
      const userId = `usr_${crypto.randomBytes(6).toString('hex')}`;
      user = {
        id: userId,
        fullName: sanitizeInput(profile.name || email.split('@')[0], 100),
        email,
        phone: null,
        passwordHash: await hashPassword(crypto.randomBytes(24).toString('hex')),
        role: 'USER',
        avatarUrl: profile.picture || null,
        emailVerified: Boolean(profile.email_verified),
        mobileVerified: false,
        referralCode: makeReferralCode(profile.name || 'SAFR'),
        authProvider: 'google',
        preferences: defaultPreferences(),
        walletBalancePaise: 0,
        rewardPoints: 0,
        failedLoginAttempts: 0,
        lockedUntil: null,
        deletedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      usersMap.set(userId, user);
      addWalletTransaction({
        user,
        txType: 'credit',
        amountPaise: WELCOME_WALLET_PAISE,
        pointsDelta: WELCOME_POINTS,
        description: 'Welcome bonus — Google sign-up',
      });
    } else if (profile.email_verified && !user.emailVerified) {
      user.emailVerified = true;
    }

    linkGuestBookingsToUser(user);
    createSessionAndSetCookies(req, res, user);
    recordAudit({ userId: user.id, action: 'LOGIN_GOOGLE', status: 'SUCCESS', ip: req.ip || 'unknown' });
    res.send(renderOAuthCallbackHtml(true));
  } catch {
    res.status(500).send(renderOAuthCallbackHtml(false, 'Unexpected Google sign-in error.'));
  }
}

export function createAuthRouter() {
  const router = Router();
  const authRateLimit = createRateLimiter('auth', 40, 60_000);
  const otpRateLimit = createRateLimiter('otp', 12, 60_000);

  router.get('/auth/google/status', (_req, res) => {
    const configured = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
    res.json({
      ok: true,
      configured,
      callbackUrl: `${getAppUrl()}/auth/callback`,
    });
  });

  router.get('/auth/google/url', (_req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID || '';
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET || '';
    if (!clientId || !clientSecret) {
      sendApiError(
        res,
        503,
        'GOOGLE_OAUTH_NOT_CONFIGURED',
        'Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Settings > Secrets.',
      );
      return;
    }
    const now = Date.now();
    for (const [k, v] of oauthStatesMap.entries()) {
      if (v.expiresAt <= now) oauthStatesMap.delete(k);
    }
    const state = crypto.randomBytes(24).toString('hex');
    const nonce = crypto.randomBytes(24).toString('hex');
    oauthStatesMap.set(state, { nonceHash: sha256Hex(nonce), expiresAt: now + 10 * 60 * 1000 });

    res.cookie(OAUTH_STATE_COOKIE_NAME, nonce, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/auth/callback',
      maxAge: 600_000,
    });

    const redirectUri = `${getAppUrl()}/auth/callback`;
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id', clientId);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('state', state);
    url.searchParams.set('prompt', 'select_account');
    res.json({ ok: true, url: url.toString() });
  });

  router.post('/auth/signup', authRateLimit, csrfProtection, async (req: AuthedRequest, res) => {
    const fullName = sanitizeInput(req.body?.fullName || req.body?.name, 100);
    const email = sanitizeInput(req.body?.email, 160).toLowerCase();
    const phone = normalizeIndianMobile(String(req.body?.phone || req.body?.mobile || ''));
    const password = String(req.body?.password || '');

    const fieldErrors: Record<string, string> = {};
    if (fullName.length < 2) fieldErrors.fullName = 'Enter your full name.';
    if (!isValidEmail(email)) fieldErrors.email = 'Enter a valid email address.';
    if (!isValidIndianMobile(phone)) fieldErrors.phone = 'Enter a valid 10-digit Indian mobile number.';
    const strength = evaluatePasswordStrength(password);
    if (!strength.valid) fieldErrors.password = `Password needs: ${strength.errors.join(', ')}.`;

    if (Object.keys(fieldErrors).length > 0) {
      sendApiError(res, 400, 'VALIDATION_ERROR', Object.values(fieldErrors)[0], fieldErrors);
      return;
    }

    if (findUserByEmail(email)) {
      sendApiError(res, 409, 'EMAIL_EXISTS', 'An account with this email already exists.');
      return;
    }
    if (findUserByPhone(phone)) {
      sendApiError(res, 409, 'PHONE_EXISTS', 'An account with this mobile number already exists.');
      return;
    }

    const nowIso = new Date().toISOString();
    const userId = `usr_${crypto.randomBytes(6).toString('hex')}`;
    const user: StoredUser = {
      id: userId,
      fullName,
      email,
      phone,
      passwordHash: await hashPassword(password),
      role: 'USER',
      avatarUrl: null,
      emailVerified: false,
      mobileVerified: false,
      referralCode: makeReferralCode(fullName),
      authProvider: 'local',
      preferences: defaultPreferences(),
      walletBalancePaise: 0,
      rewardPoints: 0,
      failedLoginAttempts: 0,
      lockedUntil: null,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    usersMap.set(userId, user);
    addWalletTransaction({
      user,
      txType: 'credit',
      amountPaise: WELCOME_WALLET_PAISE,
      pointsDelta: WELCOME_POINTS,
      description: 'Welcome bonus on account creation',
    });
    pushNotification(
      userId,
      'security',
      'Welcome to Safarsetu',
      'Verify your email and mobile number to attach any past guest bookings automatically.',
    );

    const emailVerifyToken = createVerifyToken(userId, 'email');
    const verifyUrl = `${getAppUrl()}/verify-email?token=${emailVerifyToken}`;
    logMockAuthEmail(email, 'Verify your Safarsetu email', `Open: ${verifyUrl}`);

    const otpIssued = issueOtp({ target: phone, channel: 'sms', purpose: 'verify_mobile' });
    if (otpIssued.ok) {
      logMockSms(`+91${phone}`, `Your Safarsetu verification OTP is ${otpIssued.otpCode}. Valid for 5 minutes.`);
    }

    createSessionAndSetCookies(req, res, user);
    recordAudit({ userId, action: 'SIGNUP', status: 'SUCCESS', ip: req.ip || 'unknown', detail: email });

    res.status(201).json({
      ok: true,
      user: toSafeUser(user),
      message: 'Account created! Please verify your email and mobile number.',
      ...(isPreviewHelperEnabled()
        ? {
            previewHints: {
              emailVerifyToken,
              verifyUrl,
              mobileOtp: otpIssued.ok ? otpIssued.otpCode : undefined,
            },
          }
        : {}),
    });
  });

  router.post('/auth/login', authRateLimit, csrfProtection, async (req: AuthedRequest, res) => {
    const email = sanitizeInput(req.body?.email, 160).toLowerCase();
    const password = String(req.body?.password || '');
    if (!isValidEmail(email) || !password) {
      sendApiError(res, 400, 'INVALID_INPUT', 'Enter your email address and password.');
      return;
    }

    const user = findUserByEmail(email);
    if (!user) {
      recordAudit({ action: 'LOGIN_PASSWORD', status: 'FAILURE', ip: req.ip || 'unknown', detail: `unknown:${email}` });
      sendApiError(res, 401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
      return;
    }

    if (user.lockedUntil && user.lockedUntil > Date.now()) {
      const waitMin = Math.max(1, Math.ceil((user.lockedUntil - Date.now()) / 60_000));
      sendApiError(
        res,
        423,
        'ACCOUNT_LOCKED',
        `Account temporarily locked due to repeated failed attempts. Try again in ${waitMin} minute${waitMin > 1 ? 's' : ''}.`,
      );
      return;
    }

    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) {
      user.failedLoginAttempts += 1;
      if (user.failedLoginAttempts >= MAX_FAILED_LOGINS) {
        user.lockedUntil = Date.now() + LOCKOUT_DURATION_MS;
        user.failedLoginAttempts = 0;
        recordAudit({ userId: user.id, action: 'ACCOUNT_LOCKED', status: 'FAILURE', ip: req.ip || 'unknown' });
        sendApiError(
          res,
          423,
          'ACCOUNT_LOCKED',
          'Too many failed sign-in attempts. Your account is temporarily locked for 10 minutes.',
        );
        return;
      }
      recordAudit({ userId: user.id, action: 'LOGIN_PASSWORD', status: 'FAILURE', ip: req.ip || 'unknown' });
      const left = MAX_FAILED_LOGINS - user.failedLoginAttempts;
      sendApiError(res, 401, 'INVALID_CREDENTIALS', `Invalid email or password. ${left} attempt${left === 1 ? '' : 's'} left before temporary lockout.`);
      return;
    }

    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    const linked = linkGuestBookingsToUser(user);
    createSessionAndSetCookies(req, res, user);
    recordAudit({ userId: user.id, action: 'LOGIN_PASSWORD', status: 'SUCCESS', ip: req.ip || 'unknown' });

    res.json({
      ok: true,
      user: toSafeUser(user),
      linkedGuestBookings: linked,
      message: linked > 0 ? `Welcome back! Linked ${linked} guest booking${linked > 1 ? 's' : ''}.` : 'Signed in successfully.',
    });
  });

  router.post('/auth/otp/send', otpRateLimit, csrfProtection, (req: AuthedRequest, res) => {
    const rawPhone = String(req.body?.phone || req.body?.mobile || '');
    const phone = normalizeIndianMobile(rawPhone);
    const purpose = req.body?.purpose === 'verify_mobile' ? 'verify_mobile' : 'login';

    if (!isValidIndianMobile(phone)) {
      sendApiError(res, 400, 'INVALID_PHONE', 'Enter a valid 10-digit Indian mobile number.');
      return;
    }

    const result = issueOtp({ target: phone, channel: 'sms', purpose });
    if (!result.ok) {
      sendApiError(
        res,
        429,
        'OTP_COOLDOWN',
        `Please wait ${result.retryAfterSec} seconds before requesting a new OTP.`,
      );
      return;
    }

    logMockSms(`+91${phone}`, `Your Safarsetu OTP is ${result.otpCode}. Valid for 5 minutes.`);
    res.json({
      ok: true,
      expiresAt: result.expiresAt,
      resendAfter: result.resendAfter,
      message: `OTP sent to +91 ${phone}. Valid for 5 minutes.`,
      ...(isPreviewHelperEnabled() ? { previewOtp: result.otpCode } : {}),
    });
  });

  router.post('/auth/otp/verify', otpRateLimit, csrfProtection, async (req: AuthedRequest, res) => {
    const phone = normalizeIndianMobile(String(req.body?.phone || req.body?.mobile || ''));
    const otp = sanitizeInput(req.body?.otp || req.body?.code, 6);
    const purpose = req.body?.purpose === 'verify_mobile' ? 'verify_mobile' : 'login';

    if (!isValidIndianMobile(phone)) {
      sendApiError(res, 400, 'INVALID_PHONE', 'Enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!isValidOtpCode(otp)) {
      sendApiError(res, 400, 'INVALID_OTP_FORMAT', 'Enter the 6-digit OTP code.');
      return;
    }

    const check = verifyOtpRecord({ target: phone, purpose, code: otp });
    if (!check.valid) {
      recordAudit({ action: 'OTP_VERIFY', status: 'FAILURE', ip: req.ip || 'unknown', detail: `${purpose}:${check.code}` });
      sendApiError(res, check.code === 'MAX_ATTEMPTS' ? 429 : 400, check.code, check.message);
      return;
    }

    if (purpose === 'verify_mobile') {
      const token = extractAccessToken(req);
      const payload = token ? verifyAccessToken(token) : null;
      const user = (payload && usersMap.get(payload.sub)) || findUserByPhone(phone);
      if (!user) {
        sendApiError(res, 404, 'USER_NOT_FOUND', 'Account not found for mobile verification.');
        return;
      }
      user.phone = phone;
      user.mobileVerified = true;
      user.updatedAt = new Date().toISOString();
      const linked = linkGuestBookingsToUser(user);
      recordAudit({ userId: user.id, action: 'MOBILE_VERIFIED', status: 'SUCCESS', ip: req.ip || 'unknown' });
      res.json({ ok: true, user: toSafeUser(user), linkedGuestBookings: linked, message: 'Mobile number verified.' });
      return;
    }

    // OTP Login — sign in existing user or create verified mobile account
    let user = findUserByPhone(phone);
    if (!user) {
      const nowIso = new Date().toISOString();
      const userId = `usr_${crypto.randomBytes(6).toString('hex')}`;
      user = {
        id: userId,
        fullName: sanitizeInput(req.body?.fullName || `Traveller ${phone.slice(-4)}`, 100),
        email: `${phone}@mobile.safarsetu.local`,
        phone,
        passwordHash: await hashPassword(crypto.randomBytes(24).toString('hex')),
        role: 'USER',
        avatarUrl: null,
        emailVerified: false,
        mobileVerified: true,
        referralCode: makeReferralCode('TRIP'),
        authProvider: 'otp',
        preferences: defaultPreferences(),
        walletBalancePaise: 0,
        rewardPoints: 0,
        failedLoginAttempts: 0,
        lockedUntil: null,
        deletedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      usersMap.set(userId, user);
      addWalletTransaction({
        user,
        txType: 'credit',
        amountPaise: WELCOME_WALLET_PAISE,
        pointsDelta: WELCOME_POINTS,
        description: 'Welcome bonus — Mobile OTP sign-up',
      });
    } else {
      user.mobileVerified = true;
      user.failedLoginAttempts = 0;
      user.lockedUntil = null;
    }

    const linked = linkGuestBookingsToUser(user);
    createSessionAndSetCookies(req, res, user);
    recordAudit({ userId: user.id, action: 'LOGIN_OTP', status: 'SUCCESS', ip: req.ip || 'unknown' });

    res.json({
      ok: true,
      user: toSafeUser(user),
      linkedGuestBookings: linked,
      message: linked > 0 ? `Verified! Linked ${linked} guest booking${linked > 1 ? 's' : ''}.` : 'Signed in with mobile OTP.',
    });
  });

  router.post('/auth/verify-email', csrfProtection, (req: AuthedRequest, res) => {
    const rawToken = sanitizeInput(req.body?.token, 128);
    if (!rawToken) {
      sendApiError(res, 400, 'TOKEN_MISSING', 'Verification token is required.');
      return;
    }
    const entry = verifyTokensMap.get(sha256Hex(rawToken));
    if (!entry || entry.usedAt || entry.expiresAt <= Date.now() || entry.kind !== 'email') {
      sendApiError(res, 400, 'TOKEN_INVALID', 'Verification link is invalid or has expired.');
      return;
    }
    const user = usersMap.get(entry.userId);
    if (!user || user.deletedAt) {
      sendApiError(res, 404, 'USER_NOT_FOUND', 'Account not found.');
      return;
    }
    entry.usedAt = Date.now();
    if (entry.newValue && isValidEmail(entry.newValue)) {
      user.email = entry.newValue.toLowerCase();
    }
    user.emailVerified = true;
    user.updatedAt = new Date().toISOString();
    const linked = linkGuestBookingsToUser(user);
    recordAudit({ userId: user.id, action: 'EMAIL_VERIFIED', status: 'SUCCESS', ip: req.ip || 'unknown' });

    res.json({
      ok: true,
      user: toSafeUser(user),
      linkedGuestBookings: linked,
      message: linked > 0 ? `Email verified and ${linked} guest booking${linked > 1 ? 's' : ''} linked.` : 'Email verified successfully.',
    });
  });

  router.post('/auth/verify-email/resend', requireAuth, csrfProtection, (req: AuthedRequest, res) => {
    const user = usersMap.get(req.authUser!.sub);
    if (!user) {
      sendApiError(res, 404, 'USER_NOT_FOUND', 'Account not found.');
      return;
    }
    const token = createVerifyToken(user.id, 'email');
    const verifyUrl = `${getAppUrl()}/verify-email?token=${token}`;
    logMockAuthEmail(user.email, 'Verify your Safarsetu email', `Open: ${verifyUrl}`);
    res.json({
      ok: true,
      message: `Verification link sent to ${user.email}.`,
      ...(isPreviewHelperEnabled() ? { previewHints: { emailVerifyToken: token, verifyUrl } } : {}),
    });
  });

  router.post('/auth/refresh', csrfProtection, (req: AuthedRequest, res) => {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
    if (!rawRefresh) {
      sendApiError(res, 401, 'NO_REFRESH_TOKEN', 'No active session found.');
      return;
    }
    const payload = verifyRefreshToken(rawRefresh);
    if (!payload) {
      clearAuthCookies(res);
      sendApiError(res, 401, 'INVALID_REFRESH_TOKEN', 'Session expired. Please sign in again.');
      return;
    }
    const session = sessionsMap.get(payload.sid);
    const user = usersMap.get(payload.sub);
    if (!session || !user || user.deletedAt || session.expiresAt <= Date.now()) {
      clearAuthCookies(res);
      sendApiError(res, 401, 'SESSION_EXPIRED', 'Session expired. Please sign in again.');
      return;
    }

    // Reuse detection: if session already revoked or hash doesn't match, revoke all sessions for safety
    const incomingHash = sha256Hex(rawRefresh);
    if (session.revokedAt || !timingSafeHexEqual(session.refreshTokenHash, incomingHash)) {
      revokeAllUserSessions(user.id);
      clearAuthCookies(res);
      recordAudit({ userId: user.id, action: 'REFRESH_TOKEN_REUSE', status: 'FAILURE', ip: req.ip || 'unknown' });
      sendApiError(res, 401, 'TOKEN_REUSE_DETECTED', 'Session invalidated for security. Please sign in again.');
      return;
    }

    // Rotate refresh token
    const nextJti = crypto.randomBytes(12).toString('hex');
    const nextRefresh = signRefreshToken({ sub: user.id, sid: session.id, jti: nextJti });
    const nextAccess = signAccessToken({ sub: user.id, role: user.role, email: user.email, sid: session.id });
    session.refreshTokenHash = sha256Hex(nextRefresh);
    session.expiresAt = Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000;
    setAuthCookies(res, nextAccess, nextRefresh);

    res.json({ ok: true, user: toSafeUser(user) });
  });

  router.post('/auth/logout', csrfProtection, (req: AuthedRequest, res) => {
    const token = extractAccessToken(req);
    const payload = token ? verifyAccessToken(token) : null;
    if (payload?.sid) {
      const session = sessionsMap.get(payload.sid);
      if (session) session.revokedAt = Date.now();
      recordAudit({ userId: payload.sub, action: 'LOGOUT', status: 'SUCCESS', ip: req.ip || 'unknown' });
    }
    clearAuthCookies(res);
    res.json({ ok: true, message: 'Signed out.' });
  });

  router.post('/auth/logout-all', requireAuth, csrfProtection, (req: AuthedRequest, res) => {
    revokeAllUserSessions(req.authUser!.sub);
    clearAuthCookies(res);
    recordAudit({ userId: req.authUser!.sub, action: 'LOGOUT_ALL_DEVICES', status: 'SUCCESS', ip: req.ip || 'unknown' });
    res.json({ ok: true, message: 'Signed out from all devices.' });
  });

  router.post('/auth/forgot-password', authRateLimit, csrfProtection, (req: AuthedRequest, res) => {
    const email = sanitizeInput(req.body?.email, 160).toLowerCase();
    if (!isValidEmail(email)) {
      sendApiError(res, 400, 'INVALID_EMAIL', 'Enter a valid email address.');
      return;
    }
    const user = findUserByEmail(email);
    let previewToken: string | undefined;
    let previewResetUrl: string | undefined;
    if (user) {
      previewToken = createResetToken(user.id);
      previewResetUrl = `${getAppUrl()}/reset-password?token=${previewToken}`;
      logMockAuthEmail(email, 'Reset your Safarsetu password', `Open within 30 min: ${previewResetUrl}`);
      recordAudit({ userId: user.id, action: 'PASSWORD_RESET_REQUEST', status: 'SUCCESS', ip: req.ip || 'unknown' });
    }
    res.json({
      ok: true,
      message: 'If an account matches that email, a password reset link has been sent (valid for 30 minutes).',
      ...(isPreviewHelperEnabled() && previewToken ? { previewHints: { resetToken: previewToken, resetUrl: previewResetUrl } } : {}),
    });
  });

  router.post('/auth/reset-password', authRateLimit, csrfProtection, async (req: AuthedRequest, res) => {
    const rawToken = sanitizeInput(req.body?.token, 128);
    const newPassword = String(req.body?.password || '');
    if (!rawToken) {
      sendApiError(res, 400, 'TOKEN_MISSING', 'Reset token is required.');
      return;
    }
    const strength = evaluatePasswordStrength(newPassword);
    if (!strength.valid) {
      sendApiError(res, 400, 'WEAK_PASSWORD', `Password needs: ${strength.errors.join(', ')}.`);
      return;
    }
    const entry = resetTokensMap.get(sha256Hex(rawToken));
    if (!entry || entry.usedAt || entry.expiresAt <= Date.now()) {
      sendApiError(res, 400, 'TOKEN_INVALID', 'This password reset link is invalid or has expired.');
      return;
    }
    const user = usersMap.get(entry.userId);
    if (!user || user.deletedAt) {
      sendApiError(res, 404, 'USER_NOT_FOUND', 'Account not found.');
      return;
    }

    entry.usedAt = Date.now();
    user.passwordHash = await hashPassword(newPassword);
    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    user.updatedAt = new Date().toISOString();
    revokeAllUserSessions(user.id);
    clearAuthCookies(res);
    pushNotification(user.id, 'security', 'Password updated', 'Your password was reset and all active sessions were signed out.');
    recordAudit({ userId: user.id, action: 'PASSWORD_RESET_COMPLETE', status: 'SUCCESS', ip: req.ip || 'unknown' });

    res.json({ ok: true, message: 'Password updated. Please sign in with your new password.' });
  });

  router.get('/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const user = usersMap.get(req.authUser!.sub);
    if (!user || user.deletedAt) {
      sendApiError(res, 404, 'USER_NOT_FOUND', 'Account not found.');
      return;
    }
    res.json({ ok: true, user: toSafeUser(user) });
  });

  return router;
}
