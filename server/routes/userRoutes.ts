import crypto from 'node:crypto';
import { Router } from 'express';
import {
  evaluatePasswordStrength,
  isValidEmail,
  isValidIndianMobile,
  normalizeIndianMobile,
} from '../../src/utils/authValidation.ts';
import { paginateItems } from '../../src/utils/search.ts';
import {
  addWalletTransaction,
  auditLogsList,
  createVerifyToken,
  findUserByEmail,
  findUserByPhone,
  issueOtp,
  logMockAuthEmail,
  logMockSms,
  notificationsList,
  paymentMethodsMap,
  pushNotification,
  recordAudit,
  reviewsList,
  revokeAllUserSessions,
  ticketsList,
  toSafeTraveller,
  toSafeUser,
  travellersMap,
  usersMap,
  walletTxnsList,
  wishlistsMap,
} from '../services/authStore.ts';
import { bookingsMap } from '../services/bookingStore.ts';
import {
  clearAuthCookies,
  csrfProtection,
  encryptSensitiveField,
  getAppUrl,
  hashPassword,
  sanitizeInput,
  sendApiError,
  verifyPassword,
} from '../services/security.ts';
import { type AuthedRequest, requireAuth } from './authRoutes.ts';

function parsePagination(query: Record<string, unknown>, defaultSize = 10) {
  const page = Math.max(1, Math.floor(Number(query.page) || 1));
  const pageSize = Math.min(50, Math.max(1, Math.floor(Number(query.pageSize) || defaultSize)));
  return { page, pageSize };
}

export function createUserRouter() {
  const router = Router();
  router.use('/users/me', requireAuth);
  router.use(csrfProtection);

  // --- Profile ---
  router.get('/users/me', (req: AuthedRequest, res) => {
    const user = usersMap.get(req.authUser!.sub)!;
    const bookingsCount = Array.from(bookingsMap.values()).filter((b) => b.userId === user.id).length;
    res.json({ ok: true, user: toSafeUser(user), stats: { bookingsCount } });
  });

  router.put('/users/me', (req: AuthedRequest, res) => {
    const user = usersMap.get(req.authUser!.sub)!;
    const fullName = sanitizeInput(req.body?.fullName, 100);
    const nextEmail = req.body?.email ? sanitizeInput(req.body.email, 160).toLowerCase() : user.email;
    const nextPhone = req.body?.phone ? normalizeIndianMobile(String(req.body.phone)) : user.phone;

    if (fullName && fullName.length < 2) {
      sendApiError(res, 400, 'INVALID_NAME', 'Name must be at least 2 characters.');
      return;
    }
    if (!isValidEmail(nextEmail)) {
      sendApiError(res, 400, 'INVALID_EMAIL', 'Enter a valid email address.');
      return;
    }
    if (nextPhone && !isValidIndianMobile(nextPhone)) {
      sendApiError(res, 400, 'INVALID_PHONE', 'Enter a valid 10-digit Indian mobile number.');
      return;
    }

    const previewHints: { emailVerifyToken?: string; mobileOtp?: string } = {};
    let verificationNotice = '';

    if (nextEmail !== user.email) {
      const taken = findUserByEmail(nextEmail);
      if (taken && taken.id !== user.id) {
        sendApiError(res, 409, 'EMAIL_EXISTS', 'That email is already linked to another account.');
        return;
      }
      user.email = nextEmail;
      user.emailVerified = false;
      const token = createVerifyToken(user.id, 'email', nextEmail);
      logMockAuthEmail(nextEmail, 'Confirm your new Safarsetu email', `Open: ${getAppUrl()}/verify-email?token=${token}`);
      if (process.env.NODE_ENV !== 'production') previewHints.emailVerifyToken = token;
      verificationNotice += ' Please verify your updated email.';
    }

    if (nextPhone && nextPhone !== user.phone) {
      const taken = findUserByPhone(nextPhone);
      if (taken && taken.id !== user.id) {
        sendApiError(res, 409, 'PHONE_EXISTS', 'That mobile number is already linked to another account.');
        return;
      }
      user.phone = nextPhone;
      user.mobileVerified = false;
      const otp = issueOtp({ target: nextPhone, channel: 'sms', purpose: 'verify_mobile' });
      if (otp.ok) {
        logMockSms(`+91${nextPhone}`, `Verify your new Safarsetu mobile with OTP ${otp.otpCode}.`);
        if (process.env.NODE_ENV !== 'production') previewHints.mobileOtp = otp.otpCode;
      }
      verificationNotice += ' Please verify your updated mobile number.';
    }

    if (fullName) user.fullName = fullName;
    user.updatedAt = new Date().toISOString();
    recordAudit({ userId: user.id, action: 'PROFILE_UPDATE', status: 'SUCCESS', ip: req.ip || 'unknown' });

    res.json({
      ok: true,
      user: toSafeUser(user),
      message: `Profile updated.${verificationNotice}`,
      ...(Object.keys(previewHints).length > 0 ? { previewHints } : {}),
    });
  });

  router.post('/users/me/change-password', async (req: AuthedRequest, res) => {
    const user = usersMap.get(req.authUser!.sub)!;
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');

    const matches = await verifyPassword(currentPassword, user.passwordHash);
    if (!matches) {
      recordAudit({ userId: user.id, action: 'PASSWORD_CHANGE', status: 'FAILURE', ip: req.ip || 'unknown' });
      sendApiError(res, 400, 'WRONG_PASSWORD', 'Current password is incorrect.');
      return;
    }
    const strength = evaluatePasswordStrength(newPassword);
    if (!strength.valid) {
      sendApiError(res, 400, 'WEAK_PASSWORD', `Password needs: ${strength.errors.join(', ')}.`);
      return;
    }
    user.passwordHash = await hashPassword(newPassword);
    user.updatedAt = new Date().toISOString();
    pushNotification(user.id, 'security', 'Password changed', 'Your account password was updated.');
    recordAudit({ userId: user.id, action: 'PASSWORD_CHANGE', status: 'SUCCESS', ip: req.ip || 'unknown' });
    res.json({ ok: true, message: 'Password changed successfully.' });
  });

  router.post('/users/me/avatar', (req: AuthedRequest, res) => {
    const user = usersMap.get(req.authUser!.sub)!;
    const avatarUrl = String(req.body?.avatarUrl || '').trim();
    const isSafeDataImage = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(avatarUrl);
    const isSafeHttps = /^https:\/\/[^\s]+$/.test(avatarUrl);
    if (avatarUrl && !isSafeDataImage && !isSafeHttps) {
      sendApiError(res, 400, 'INVALID_AVATAR', 'Avatar must be a PNG/JPEG/WEBP image or HTTPS URL.');
      return;
    }
    if (avatarUrl.length > 750_000) {
      sendApiError(res, 400, 'AVATAR_TOO_LARGE', 'Profile photo must be smaller than 500 KB.');
      return;
    }
    user.avatarUrl = avatarUrl || null;
    user.updatedAt = new Date().toISOString();
    res.json({ ok: true, user: toSafeUser(user), message: avatarUrl ? 'Profile photo saved.' : 'Profile photo removed.' });
  });

  router.get('/users/me/export', (req: AuthedRequest, res) => {
    const user = usersMap.get(req.authUser!.sub)!;
    const exportPayload = {
      exportedAt: new Date().toISOString(),
      profile: toSafeUser(user),
      bookings: Array.from(bookingsMap.values()).filter((b) => b.userId === user.id),
      savedTravellers: Array.from(travellersMap.values())
        .filter((t) => t.userId === user.id)
        .map(toSafeTraveller),
      wishlist: Array.from(wishlistsMap.values()).filter((w) => w.userId === user.id),
      reviews: reviewsList.filter((r) => r.userId === user.id),
      supportTickets: ticketsList.filter((t) => t.userId === user.id),
    };
    recordAudit({ userId: user.id, action: 'DATA_EXPORT', status: 'SUCCESS', ip: req.ip || 'unknown' });
    res.setHeader('Content-Disposition', `attachment; filename="safarsetu-data-${user.id}.json"`);
    res.json(exportPayload);
  });

  router.delete('/users/me', (req: AuthedRequest, res) => {
    const user = usersMap.get(req.authUser!.sub)!;
    if (req.body?.confirmText !== 'DELETE') {
      sendApiError(res, 400, 'CONFIRM_REQUIRED', 'Type DELETE to confirm account removal.');
      return;
    }
    // Soft-delete & anonymize personal data while preserving financial booking ledgers
    user.fullName = 'Deleted User';
    user.email = `deleted+${user.id}@anonymized.safarsetu.local`;
    user.phone = null;
    user.avatarUrl = null;
    user.emailVerified = false;
    user.mobileVerified = false;
    user.deletedAt = new Date().toISOString();
    user.updatedAt = user.deletedAt;

    for (const [tid, tr] of travellersMap.entries()) {
      if (tr.userId === user.id) travellersMap.delete(tid);
    }
    for (const [pid, pm] of paymentMethodsMap.entries()) {
      if (pm.userId === user.id) paymentMethodsMap.delete(pid);
    }
    revokeAllUserSessions(user.id);
    clearAuthCookies(res);
    recordAudit({ userId: user.id, action: 'ACCOUNT_DELETED', status: 'SUCCESS', ip: req.ip || 'unknown' });
    res.json({ ok: true, message: 'Your account has been deleted and personal data anonymized.' });
  });

  // --- Saved Travellers (AES-256-GCM passport encryption at rest) ---
  router.get('/users/me/travellers', (req: AuthedRequest, res) => {
    const items = Array.from(travellersMap.values())
      .filter((t) => t.userId === req.authUser!.sub)
      .map(toSafeTraveller);
    res.json({ ok: true, items });
  });

  router.post('/users/me/travellers', (req: AuthedRequest, res) => {
    const body = req.body || {};
    const firstName = sanitizeInput(body.firstName, 60);
    const lastName = sanitizeInput(body.lastName, 60);
    if (!firstName || !lastName) {
      sendApiError(res, 400, 'INVALID_NAME', 'First and last name are required.');
      return;
    }
    const rawPassport = sanitizeInput(body.passportNumber || '', 32).replace(/\s+/g, '').toUpperCase();
    const id = `trv_${crypto.randomBytes(6).toString('hex')}`;
    const record = {
      id,
      userId: req.authUser!.sub,
      title: (['Mr', 'Ms', 'Mrs', 'Dr'].includes(body.title) ? body.title : 'Mr') as 'Mr' | 'Ms' | 'Mrs' | 'Dr',
      firstName,
      lastName,
      gender: (['male', 'female', 'other'].includes(body.gender) ? body.gender : 'male') as 'male' | 'female' | 'other',
      dateOfBirth: sanitizeInput(body.dateOfBirth, 10) || '1994-01-01',
      nationality: sanitizeInput(body.nationality, 60) || 'Indian',
      passportEncrypted: rawPassport ? encryptSensitiveField(rawPassport) : undefined,
      passportLast4: rawPassport ? rawPassport.slice(-4) : undefined,
      passportExpiry: sanitizeInput(body.passportExpiry, 10) || undefined,
      mealPreference: sanitizeInput(body.mealPreference, 40) || undefined,
      createdAt: new Date().toISOString(),
    };
    travellersMap.set(id, record);
    res.status(201).json({ ok: true, traveller: toSafeTraveller(record), message: 'Traveller saved.' });
  });

  router.put('/users/me/travellers/:id', (req: AuthedRequest, res) => {
    const record = travellersMap.get(String(req.params.id));
    if (!record) {
      sendApiError(res, 404, 'NOT_FOUND', 'Saved traveller not found.');
      return;
    }
    if (record.userId !== req.authUser!.sub && req.authUser!.role !== 'ADMIN') {
      sendApiError(res, 403, 'FORBIDDEN', 'You cannot modify another user’s traveller.');
      return;
    }
    const body = req.body || {};
    if (body.firstName) record.firstName = sanitizeInput(body.firstName, 60);
    if (body.lastName) record.lastName = sanitizeInput(body.lastName, 60);
    if (['Mr', 'Ms', 'Mrs', 'Dr'].includes(body.title)) record.title = body.title;
    if (['male', 'female', 'other'].includes(body.gender)) record.gender = body.gender;
    if (body.dateOfBirth) record.dateOfBirth = sanitizeInput(body.dateOfBirth, 10);
    if (body.nationality) record.nationality = sanitizeInput(body.nationality, 60);
    if (body.passportExpiry !== undefined) record.passportExpiry = sanitizeInput(body.passportExpiry, 10) || undefined;
    if (body.mealPreference !== undefined) record.mealPreference = sanitizeInput(body.mealPreference, 40) || undefined;
    if (body.passportNumber) {
      const clean = sanitizeInput(body.passportNumber, 32).replace(/\s+/g, '').toUpperCase();
      record.passportEncrypted = encryptSensitiveField(clean);
      record.passportLast4 = clean.slice(-4);
    }
    res.json({ ok: true, traveller: toSafeTraveller(record), message: 'Traveller updated.' });
  });

  router.delete('/users/me/travellers/:id', (req: AuthedRequest, res) => {
    const record = travellersMap.get(String(req.params.id));
    if (!record) {
      sendApiError(res, 404, 'NOT_FOUND', 'Saved traveller not found.');
      return;
    }
    if (record.userId !== req.authUser!.sub && req.authUser!.role !== 'ADMIN') {
      sendApiError(res, 403, 'FORBIDDEN', 'You cannot delete another user’s traveller.');
      return;
    }
    travellersMap.delete(record.id);
    res.json({ ok: true, message: 'Traveller removed.' });
  });

  // --- Bookings (paginated, filterable, owner-scoped) ---
  router.get('/users/me/bookings', (req: AuthedRequest, res) => {
    const tab = String(req.query.tab || 'all').toLowerCase();
    const typeFilter = String(req.query.type || 'all').toLowerCase();
    const q = sanitizeInput(req.query.q, 80).toLowerCase();
    const today = new Date().toISOString().slice(0, 10);

    const mine = Array.from(bookingsMap.values())
      .filter((b) => b.userId === req.authUser!.sub)
      .filter((b) => (typeFilter === 'all' ? true : b.type === typeFilter))
      .filter((b) => {
        if (!q) return true;
        return (
          b.id.toLowerCase().includes(q) ||
          b.pnr.toLowerCase().includes(q) ||
          b.snapshot.title.toLowerCase().includes(q)
        );
      })
      .filter((b) => {
        if (tab === 'cancelled') return b.status === 'CANCELLED' || b.status === 'REFUNDED' || b.status === 'FAILED';
        if (tab === 'completed') return b.status === 'CONFIRMED' && b.snapshot.travelDate < today;
        if (tab === 'upcoming') return (b.status === 'CONFIRMED' || b.status === 'PENDING') && b.snapshot.travelDate >= today;
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const { page, pageSize } = parsePagination(req.query as Record<string, unknown>, 8);
    res.json({ ok: true, ...paginateItems(mine, page, pageSize) });
  });

  router.post('/users/me/bookings/:id/modify', (req: AuthedRequest, res) => {
    const booking = bookingsMap.get(String(req.params.id));
    if (!booking) {
      sendApiError(res, 404, 'BOOKING_NOT_FOUND', 'Booking not found.');
      return;
    }
    if (booking.userId !== req.authUser!.sub && req.authUser!.role !== 'ADMIN') {
      sendApiError(res, 403, 'FORBIDDEN', 'You do not have permission to modify this booking.');
      return;
    }
    const requestedDate = sanitizeInput(req.body?.requestedDate, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) {
      sendApiError(res, 400, 'INVALID_DATE', 'Pick a valid new travel date (YYYY-MM-DD).');
      return;
    }
    const notes = sanitizeInput(req.body?.notes || 'Date change requested from dashboard', 240);
    booking.modifyRequest = {
      requestedDate,
      notes,
      requestedAt: new Date().toISOString(),
      status: 'PENDING',
    };
    booking.updatedAt = new Date().toISOString();
    pushNotification(
      req.authUser!.sub,
      'booking',
      `Date change requested (${booking.pnr})`,
      `Your request to move travel to ${requestedDate} is under review.`,
    );
    res.json({ ok: true, booking, message: `Date change request submitted for ${requestedDate}.` });
  });

  // --- Wallet & Rewards ---
  router.get('/users/me/wallet', (req: AuthedRequest, res) => {
    const user = usersMap.get(req.authUser!.sub)!;
    const { page, pageSize } = parsePagination(req.query as Record<string, unknown>, 10);
    const userTxns = walletLedgerForUser(user.id);
    res.json({
      ok: true,
      balancePaise: user.walletBalancePaise,
      rewardPoints: user.rewardPoints,
      referralCode: user.referralCode,
      ...paginateItems(userTxns, page, pageSize),
    });
  });

  router.post('/users/me/wallet/topup', (req: AuthedRequest, res) => {
    const user = usersMap.get(req.authUser!.sub)!;
    const amountInr = Number(req.body?.amountInr);
    if (!Number.isFinite(amountInr) || amountInr < 100 || amountInr > 25000) {
      sendApiError(res, 400, 'INVALID_AMOUNT', 'Top-up amount must be between ₹100 and ₹25,000.');
      return;
    }
    const tx = addWalletTransaction({
      user,
      txType: 'credit',
      amountPaise: Math.round(amountInr * 100),
      pointsDelta: Math.floor(amountInr / 100),
      description: 'Wallet top-up (Mock Gateway)',
    });
    pushNotification(user.id, 'wallet', 'Wallet credited', `Added ₹${Math.round(amountInr).toLocaleString('en-IN')} to your Safarsetu wallet.`);
    res.status(201).json({
      ok: true,
      transaction: tx,
      balancePaise: user.walletBalancePaise,
      rewardPoints: user.rewardPoints,
      message: `Added ₹${Math.round(amountInr).toLocaleString('en-IN')} to your wallet.`,
    });
  });

  // --- Wishlist ---
  router.get('/users/me/wishlist', (req: AuthedRequest, res) => {
    const items = Array.from(wishlistsMap.values())
      .filter((w) => w.userId === req.authUser!.sub)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ ok: true, items });
  });

  router.post('/users/me/wishlist', (req: AuthedRequest, res) => {
    const body = req.body || {};
    const itemType = body.itemType === 'hotel' || body.itemType === 'package' || body.itemType === 'flight'
      ? body.itemType
      : 'hotel';
    const itemId = sanitizeInput(body.itemId, 80);
    const title = sanitizeInput(body.title, 140);
    if (!itemId || !title) {
      sendApiError(res, 400, 'INVALID_ITEM', 'itemId and title are required.');
      return;
    }
    const key = `${req.authUser!.sub}:${itemType}:${itemId}`;
    const savedPrice = Math.max(0, Math.round(Number(body.priceInr) || 4999));
    const currentPrice = Math.max(0, Math.round(Number(body.currentPriceInr) || savedPrice));
    const record = {
      id: key,
      userId: req.authUser!.sub,
      itemType,
      itemId,
      title,
      subtitle: sanitizeInput(body.subtitle, 140),
      imageUrl: sanitizeInput(body.imageUrl, 300) || undefined,
      savedPriceInr: savedPrice,
      currentPriceInr: currentPrice,
      priceDropped: currentPrice < savedPrice,
      createdAt: new Date().toISOString(),
    };
    wishlistsMap.set(key, record);
    res.status(201).json({ ok: true, item: record, message: 'Added to wishlist.' });
  });

  router.delete('/users/me/wishlist/:itemId', (req: AuthedRequest, res) => {
    const target = decodeURIComponent(String(req.params.itemId));
    let deleted = false;
    for (const [k, v] of wishlistsMap.entries()) {
      if (v.userId === req.authUser!.sub && (k === target || v.itemId === target)) {
        wishlistsMap.delete(k);
        deleted = true;
      }
    }
    if (!deleted) {
      sendApiError(res, 404, 'NOT_FOUND', 'Wishlist item not found.');
      return;
    }
    res.json({ ok: true, message: 'Removed from wishlist.' });
  });

  // --- Saved Payment Methods (tokenized last-4 & UPI only; NEVER raw PAN/CVV) ---
  router.get('/users/me/payment-methods', (req: AuthedRequest, res) => {
    const items = Array.from(paymentMethodsMap.values()).filter((p) => p.userId === req.authUser!.sub);
    res.json({ ok: true, items });
  });

  router.post('/users/me/payment-methods', (req: AuthedRequest, res) => {
    const body = req.body || {};
    if (body.cardNumber || body.cvv) {
      sendApiError(res, 400, 'RAW_CARD_FORBIDDEN', 'Raw card numbers and CVVs are never accepted or stored.');
      return;
    }
    const methodType = body.methodType === 'card' ? 'card' : 'upi';
    const id = `pm_${crypto.randomBytes(6).toString('hex')}`;
    if (methodType === 'upi') {
      const upiId = sanitizeInput(body.upiId, 120);
      if (!/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(upiId)) {
        sendApiError(res, 400, 'INVALID_UPI', 'Enter a valid UPI ID (example: name@okaxis).');
        return;
      }
      const pm = {
        id,
        userId: req.authUser!.sub,
        methodType: 'upi' as const,
        label: sanitizeInput(body.label, 60) || upiId,
        upiId,
        isDefault: Boolean(body.isDefault),
        createdAt: new Date().toISOString(),
      };
      paymentMethodsMap.set(id, pm);
      res.status(201).json({ ok: true, method: pm, message: 'UPI ID saved.' });
      return;
    }

    const last4 = String(body.cardLast4 || '').replace(/\D/g, '').slice(-4);
    const expiry = sanitizeInput(body.cardExpiry, 5);
    if (last4.length !== 4 || !/^\d{2}\/\d{2}$/.test(expiry)) {
      sendApiError(res, 400, 'INVALID_TOKEN', 'Provide tokenized card last 4 digits and MM/YY expiry.');
      return;
    }
    const pm = {
      id,
      userId: req.authUser!.sub,
      methodType: 'card' as const,
      label: sanitizeInput(body.label, 60) || `Card •••• ${last4}`,
      cardBrand: sanitizeInput(body.cardBrand, 24) || 'Visa',
      cardLast4: last4,
      cardExpiry: expiry,
      isDefault: Boolean(body.isDefault),
      createdAt: new Date().toISOString(),
    };
    paymentMethodsMap.set(id, pm);
    res.status(201).json({ ok: true, method: pm, message: 'Tokenized card saved.' });
  });

  router.delete('/users/me/payment-methods/:id', (req: AuthedRequest, res) => {
    const pm = paymentMethodsMap.get(String(req.params.id));
    if (!pm) {
      sendApiError(res, 404, 'NOT_FOUND', 'Payment method not found.');
      return;
    }
    if (pm.userId !== req.authUser!.sub && req.authUser!.role !== 'ADMIN') {
      sendApiError(res, 403, 'FORBIDDEN', 'You cannot remove another user’s payment method.');
      return;
    }
    paymentMethodsMap.delete(pm.id);
    res.json({ ok: true, message: 'Payment method removed.' });
  });

  // --- Preferences & Notifications ---
  router.get('/users/me/preferences', (req: AuthedRequest, res) => {
    const user = usersMap.get(req.authUser!.sub)!;
    res.json({ ok: true, preferences: user.preferences });
  });

  router.put('/users/me/preferences', (req: AuthedRequest, res) => {
    const user = usersMap.get(req.authUser!.sub)!;
    const b = req.body || {};
    user.preferences = {
      bookingAlerts: typeof b.bookingAlerts === 'boolean' ? b.bookingAlerts : user.preferences.bookingAlerts,
      offerAlerts: typeof b.offerAlerts === 'boolean' ? b.offerAlerts : user.preferences.offerAlerts,
      emailNotifications:
        typeof b.emailNotifications === 'boolean' ? b.emailNotifications : user.preferences.emailNotifications,
      smsNotifications:
        typeof b.smsNotifications === 'boolean' ? b.smsNotifications : user.preferences.smsNotifications,
      language: b.language === 'hi' ? 'hi' : 'en',
      currency: ['INR', 'USD', 'EUR', 'GBP', 'AED'].includes(b.currency) ? b.currency : user.preferences.currency,
    };
    user.updatedAt = new Date().toISOString();
    res.json({ ok: true, preferences: user.preferences, user: toSafeUser(user), message: 'Preferences saved.' });
  });

  router.get('/users/me/notifications', (req: AuthedRequest, res) => {
    const mine = notificationsList.filter((n) => n.userId === req.authUser!.sub);
    const { page, pageSize } = parsePagination(req.query as Record<string, unknown>, 12);
    res.json({ ok: true, unreadCount: mine.filter((n) => !n.read).length, ...paginateItems(mine, page, pageSize) });
  });

  router.post('/users/me/notifications/read-all', (req: AuthedRequest, res) => {
    for (const n of notificationsList) {
      if (n.userId === req.authUser!.sub) n.read = true;
    }
    res.json({ ok: true, message: 'All notifications marked as read.' });
  });

  router.get('/users/me/audit-logs', (req: AuthedRequest, res) => {
    const mine = auditLogsList.filter((a) => a.userId === req.authUser!.sub).slice(0, 30);
    res.json({ ok: true, items: mine });
  });

  // --- Reviews & Support Tickets ---
  router.post('/reviews', requireAuth, (req: AuthedRequest, res) => {
    const user = usersMap.get(req.authUser!.sub)!;
    const rating = Math.round(Number(req.body?.rating));
    const comment = sanitizeInput(req.body?.comment, 800);
    const title = sanitizeInput(req.body?.title || 'Trip review', 120);
    const itemId = sanitizeInput(req.body?.itemId, 80);
    const itemType = req.body?.itemType === 'flight' || req.body?.itemType === 'package' ? req.body.itemType : 'hotel';
    const bookingId = sanitizeInput(req.body?.bookingId, 80) || undefined;

    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      sendApiError(res, 400, 'INVALID_RATING', 'Select a rating from 1 to 5 stars.');
      return;
    }
    if (comment.length < 10) {
      sendApiError(res, 400, 'SHORT_REVIEW', 'Please share at least 10 characters in your review.');
      return;
    }
    if (bookingId) {
      const bk = bookingsMap.get(bookingId);
      if (bk && bk.userId && bk.userId !== user.id && user.role !== 'ADMIN') {
        sendApiError(res, 403, 'FORBIDDEN', 'You can only review your own bookings.');
        return;
      }
      if (bk) bk.reviewSubmitted = true;
    }

    const review = {
      id: `rev_${crypto.randomBytes(5).toString('hex')}`,
      userId: user.id,
      userName: user.fullName,
      itemType: itemType as 'hotel' | 'flight' | 'package',
      itemId: itemId || bookingId || 'general',
      bookingId,
      rating,
      title,
      comment,
      createdAt: new Date().toISOString(),
    };
    reviewsList.unshift(review);
    addWalletTransaction({
      user,
      txType: 'credit',
      amountPaise: 0,
      pointsDelta: 50,
      description: `Reward points for reviewing ${title}`,
      bookingId,
    });
    res.status(201).json({ ok: true, review, message: 'Thank you! Your review earned 50 reward points.' });
  });

  router.get('/reviews', (req: AuthedRequest, res) => {
    const itemId = sanitizeInput(req.query.itemId, 80);
    const filtered = itemId ? reviewsList.filter((r) => r.itemId === itemId) : reviewsList;
    const { page, pageSize } = parsePagination(req.query as Record<string, unknown>, 10);
    res.json({ ok: true, ...paginateItems(filtered, page, pageSize) });
  });

  router.get('/support/tickets', requireAuth, (req: AuthedRequest, res) => {
    const mine = ticketsList.filter((t) => t.userId === req.authUser!.sub || req.authUser!.role === 'ADMIN');
    const { page, pageSize } = parsePagination(req.query as Record<string, unknown>, 10);
    res.json({ ok: true, ...paginateItems(mine, page, pageSize) });
  });

  router.post('/support/tickets', requireAuth, (req: AuthedRequest, res) => {
    const subject = sanitizeInput(req.body?.subject, 140);
    const message = sanitizeInput(req.body?.message, 1200);
    const category = ['booking', 'refund', 'payment', 'account', 'other'].includes(req.body?.category)
      ? req.body.category
      : 'booking';
    const bookingId = sanitizeInput(req.body?.bookingId, 80) || undefined;

    if (subject.length < 4 || message.length < 10) {
      sendApiError(res, 400, 'INVALID_TICKET', 'Enter a clear subject and description (min 10 characters).');
      return;
    }

    const nowIso = new Date().toISOString();
    const ticket = {
      id: `tkt_${crypto.randomBytes(6).toString('hex')}`,
      reference: `SUP-${String(1000 + ticketsList.length + 1)}`,
      userId: req.authUser!.sub,
      bookingId,
      subject,
      category: category as 'booking' | 'refund' | 'payment' | 'account' | 'other',
      message,
      status: 'OPEN' as const,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    ticketsList.unshift(ticket);
    pushNotification(
      req.authUser!.sub,
      'booking',
      `Support ticket ${ticket.reference} opened`,
      `Our care team received: "${subject}". Typical response time is under 4 hours.`,
    );
    res.status(201).json({ ok: true, ticket, message: `Ticket ${ticket.reference} created.` });
  });

  return router;
}

function walletLedgerForUser(userId: string) {
  return walletTxnsList.filter((t) => t.userId === userId);
}
