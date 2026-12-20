import compression from 'compression';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import helmet from 'helmet';
import path from 'path';
import pinoHttp from 'pino-http';
import { createServer as createViteServer } from 'vite';
import { EXTRA_HOTELS, enrichHotel, enrichPackage } from './server/data/hotelEnrichments.ts';
import { createAdminRouter } from './server/routes/adminRoutes.ts';
import { attachOptionalAuth, createAuthRouter, handleGoogleOAuthCallback } from './server/routes/authRoutes.ts';
import { createBookingRouter } from './server/routes/bookingRoutes.ts';
import { createUserRouter } from './server/routes/userRoutes.ts';
import { adminMeta, adminOffersList, getPublicSiteConfig } from './server/services/adminStore.ts';
import { cache } from './server/services/cache.ts';
import { centralErrorHandler, logger, requestIdMiddleware } from './server/services/logger.ts';
import { createRateLimiter } from './server/services/security.ts';
import {
  buildRobotsTxt,
  buildSitemapIndexXml,
  buildUrlSetXml,
  injectSeoIntoHtml,
  resolveSeoForPath,
} from './server/services/seoRenderer.ts';
import { UPLOAD_BASE_DIR } from './server/services/uploadAdapter.ts';
import { newsletterSchema, packageEnquirySchema, validateBody } from './server/services/validation.ts';
import { POPULAR_FLIGHT_ROUTES, POPULAR_HOTEL_CITIES, buildHotelCleanUrl } from './src/utils/seo.ts';
import { SEED_FLIGHTS } from './server/data/seedFlights.ts';
import { SEED_HOTELS } from './server/data/seedHotels.ts';
import { SEED_LOCATIONS } from './server/data/seedLocations.ts';
import { SEED_PACKAGES } from './server/data/seedPackages.ts';
import {
  SEED_BUSES,
  SEED_CABS,
  SEED_DESTINATIONS,
  SEED_OFFERS,
  SEED_TESTIMONIALS,
  SEED_TRAINS,
} from './server/data/seedTransitAndOffers.ts';
import type { FareCalendarDay, Hotel } from './src/types/travel.ts';
import {
  filterAndSortFlights,
  filterAndSortHotels,
  filterAndSortPackages,
  paginateItems,
  type TimeSlot,
} from './src/utils/search.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const newsletterEmails = new Set<string>();
const packageEnquiries: {
  ref: string;
  packageId: string;
  name: string;
  email: string;
  phone: string;
  travellers: number;
  preferredDate: string;
  notes?: string;
  createdAt: string;
}[] = [];

// Mutable in-memory enriched inventory (so review helpful counts persist during runtime)
const HOTELS_DB: Hotel[] = [...SEED_HOTELS, ...EXTRA_HOTELS].map((hotel, idx) =>
  enrichHotel(hotel, idx),
);
const PACKAGES_DB = SEED_PACKAGES.map((pkg) => enrichPackage(pkg));

function parsePositiveInt(val: unknown, fallback: number, min = 1, max = 100): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(num)));
}

function parseOptionalNumber(val: unknown): number | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  const num = Number(val);
  return Number.isFinite(num) ? num : undefined;
}

function parseTimeSlot(val: unknown): TimeSlot {
  const s = String(val || 'all').toLowerCase();
  if (s === 'morning' || s === 'afternoon' || s === 'evening' || s === 'night') return s;
  return 'all';
}

function buildFareCalendar(fromCode: string, toCode: string, yearMonth: string): FareCalendarDay[] {
  const [yStr, mStr] = yearMonth.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const month = (Number(mStr) || new Date().getMonth() + 1) - 1;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const matchingFlights = SEED_FLIGHTS.filter(
    (f) => f.fromCode.toUpperCase() === fromCode.toUpperCase() && f.toCode.toUpperCase() === toCode.toUpperCase(),
  );
  const baseFare =
    matchingFlights.length > 0
      ? Math.min(...matchingFlights.map((f) => f.basePriceInr))
      : fromCode === toCode
        ? 4500
        : 5200;

  const seedHash = (fromCode + toCode)
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  const days: FareCalendarDay[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(year, month, d);
    const weekday = dt.getDay();
    const isWeekend = weekday === 5 || weekday === 6 || weekday === 0;
    const wave = Math.sin((d + seedHash) * 0.65) * 0.14;
    const weekendBump = isWeekend ? 0.18 : -0.06;
    const raw = Math.round((baseFare * (1 + wave + weekendBump)) / 10) * 10;
    const fareInr = Math.max(2199, raw);
    const tier: FareCalendarDay['tier'] =
      fareInr <= baseFare * 0.96 ? 'low' : fareInr >= baseFare * 1.15 ? 'high' : 'mid';
    const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    days.push({ date: iso, day: d, fareInr, tier });
  }
  return days;
}

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const startedAt = Date.now();
  const app = express();
  // Required behind AI Studio's TLS-terminating Nginx reverse proxy for Secure cookies
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Observability: request ID + structured Pino HTTP logs
  app.use(requestIdMiddleware);
  app.use(
    pinoHttp({
      logger,
      autoLogging: {
        ignore: (req) => Boolean(req.url && (req.url.startsWith('/@') || req.url.startsWith('/src/') || req.url.startsWith('/node_modules/'))),
      },
    }),
  );

  // Performance: Gzip/Brotli compression
  app.use(compression());

  // Security headers (Helmet: CSP, HSTS in prod, Referrer-Policy, NoSniff; iframe-compatible)
  app.use(
    helmet({
      frameguard: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      hsts: isProd ? { maxAge: 31536000, includeSubDomains: true, preload: true } : false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", ...(isProd ? [] : ["'unsafe-eval'"]), 'https://www.googletagmanager.com'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https://images.unsplash.com', 'https://*.tile.openstreetmap.org', 'https://tile.openstreetmap.org'],
          connectSrc: ["'self'", 'https://*.tile.openstreetmap.org', 'https://www.google-analytics.com', ...(isProd ? [] : ['ws:', 'wss:'])],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          frameAncestors: ["'self'", 'https://*.google.com', 'https://*.run.app'],
        },
      },
    }),
  );

  // Strict CORS allow-list for API consumers
  const allowedCorsOrigins = new Set(
    (process.env.CORS_ALLOWED_ORIGINS || process.env.APP_URL || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (allowedCorsOrigins.has(origin) || (!isProd && origin.startsWith('http://localhost')))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Requested-With,X-Idempotency-Key');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '4mb' }));
  app.use(cookieParser());

  // Safe local uploads directory (no directory listing, immutable cache, nosniff)
  app.use(
    '/uploads',
    express.static(UPLOAD_BASE_DIR, {
      dotfiles: 'deny',
      index: false,
      maxAge: '7d',
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    }),
  );

  // Search rate limiting
  const searchLimiter = createRateLimiter('search', 120, 60 * 1000);
  app.use(['/api/flights', '/api/hotels', '/api/packages', '/api/locations', '/api/fare-calendar'], searchLimiter);

  // Google OAuth 2.0 callback (register both with and without trailing slash)
  app.get('/auth/callback', handleGoogleOAuthCallback);
  app.get('/auth/callback/', handleGoogleOAuthCallback);

  // Public CMS / site config / maintenance mode endpoint (short SWR cache)
  app.get('/api/public/site-config', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
    res.json({ ok: true, ...getPublicSiteConfig() });
  });

  app.use('/api', createAuthRouter());
  app.use('/api', createUserRouter());
  app.use(
    '/api',
    createAdminRouter({
      flights: SEED_FLIGHTS,
      hotels: HOTELS_DB,
      packages: PACKAGES_DB,
    }),
  );
  app.use(
    '/api',
    attachOptionalAuth,
    createBookingRouter({
      flights: SEED_FLIGHTS,
      hotels: HOTELS_DB,
      packages: PACKAGES_DB,
    }),
  );

  app.get('/api/health', (_req, res) => {
    const mem = process.memoryUsage();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      service: 'safarsetu-api',
      uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
      memoryMb: {
        rss: Math.round(mem.rss / 1048576),
        heapUsed: Math.round(mem.heapUsed / 1048576),
      },
      cache: cache.stats(),
      inventory: {
        flights: SEED_FLIGHTS.length,
        hotels: HOTELS_DB.length,
        packages: PACKAGES_DB.length,
        trains: SEED_TRAINS.length,
        cabs: SEED_CABS.length,
        buses: SEED_BUSES.length,
        offers: SEED_OFFERS.length,
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/locations', (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const mode = String(req.query.mode || 'flights').toLowerCase();

    let list = SEED_LOCATIONS;
    if (mode === 'trains') {
      list = list.filter((loc) => Boolean(loc.stationCode));
    }
    if (q) {
      list = list.filter(
        (loc) =>
          loc.city.toLowerCase().includes(q) ||
          loc.code.toLowerCase().includes(q) ||
          loc.country.toLowerCase().includes(q) ||
          loc.airportName.toLowerCase().includes(q) ||
          (loc.stationCode && loc.stationCode.toLowerCase().includes(q)) ||
          (loc.stationName && loc.stationName.toLowerCase().includes(q)),
      );
    } else {
      list = list.filter((loc) => loc.popular);
    }
    res.json({ items: list.slice(0, 12) });
  });

  app.get('/api/fare-calendar', (req, res) => {
    const from = String(req.query.from || 'DEL').trim().toUpperCase().slice(0, 5);
    const to = String(req.query.to || 'BOM').trim().toUpperCase().slice(0, 5);
    const now = new Date();
    const fallbackMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const month = String(req.query.month || fallbackMonth).slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) {
      res.status(400).json({ ok: false, message: 'Invalid month format. Expected YYYY-MM.' });
      return;
    }
    res.json({ from, to, month, days: buildFareCalendar(from, to, month) });
  });

  app.get('/api/offers', (req, res) => {
    const category = String(req.query.category || 'all').toLowerCase();
    const items =
      category === 'all' ? adminOffersList : adminOffersList.filter((o) => o.category === category);
    res.json({ items });
  });

  app.get('/api/destinations', (_req, res) => {
    res.json({ items: SEED_DESTINATIONS });
  });

  app.get('/api/testimonials', (_req, res) => {
    res.json({ items: SEED_TESTIMONIALS });
  });

  // --- FLIGHTS ---
  app.get('/api/flights', (req, res) => {
    const from = String(req.query.from || '').trim().toUpperCase();
    const to = String(req.query.to || '').trim().toUpperCase();
    const airlines = req.query.airline
      ? String(req.query.airline)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    const allowedStops = req.query.stops
      ? String(req.query.stops)
          .split(',')
          .map((s) => Number(s.trim()))
          .filter((n) => Number.isFinite(n))
      : undefined;
    const maxStops = parseOptionalNumber(req.query.maxStops);
    const minPrice = parseOptionalNumber(req.query.minPrice);
    const maxPrice = parseOptionalNumber(req.query.maxPrice);

    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
      res.status(400).json({ ok: false, message: 'minPrice cannot exceed maxPrice.' });
      return;
    }

    const departureSlot = parseTimeSlot(req.query.depSlot);
    const arrivalSlot = parseTimeSlot(req.query.arrSlot);
    const refundableOnly = String(req.query.refundable || '').toLowerCase() === 'true';
    const rawSort = String(req.query.sort || 'price_asc');
    const sort =
      rawSort === 'price_desc' || rawSort === 'duration' || rawSort === 'departure'
        ? rawSort
        : 'price_asc';

    const page = parsePositiveInt(req.query.page, 1, 1, 50);
    const pageSize = parsePositiveInt(req.query.pageSize, 10, 1, 50);

    const cacheKey = `flights:${JSON.stringify({ from, to, airlines, allowedStops, maxStops, minPrice, maxPrice, departureSlot, arrivalSlot, refundableOnly, sort, page, pageSize })}`;
    const cached = cache.get<Record<string, unknown>>(cacheKey);
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=90');
    if (cached && !cached.isStale) {
      res.setHeader('X-Cache', 'HIT');
      res.json(cached.value);
      return;
    }

    const activeFlights = SEED_FLIGHTS.filter((f) => !adminMeta.disabledFlights.has(f.id));
    const routeBase = filterAndSortFlights(activeFlights, { from, to });
    const filtered = filterAndSortFlights(activeFlights, {
      from,
      to,
      maxStops: maxStops ?? null,
      allowedStops,
      airlines,
      minPrice,
      maxPrice,
      departureSlot,
      arrivalSlot,
      refundableOnly,
      sort,
    });

    const paged = paginateItems(filtered, page, pageSize);
    const allAirlines = Array.from(new Set(SEED_FLIGHTS.map((f) => f.airline))).sort();
    const maxAvailablePrice =
      routeBase.length > 0
        ? Math.max(...routeBase.map((f) => f.basePriceInr))
        : Math.max(...SEED_FLIGHTS.map((f) => f.basePriceInr));

    const payload = {
      ...paged,
      facets: {
        airlines: allAirlines,
        maxPrice: maxAvailablePrice,
        routeMatches: routeBase.length,
      },
    };
    cache.set(cacheKey, payload, 30, 90);
    res.setHeader('X-Cache', 'MISS');
    res.json(payload);
  });

  // --- HOTELS ---
  app.get('/api/hotels', (req, res) => {
    const city = String(req.query.city || '').trim();
    const locality = String(req.query.locality || '').trim();
    const minStars = parseOptionalNumber(req.query.stars);
    const minRating = parseOptionalNumber(req.query.minRating);
    const minPrice = parseOptionalNumber(req.query.minPrice);
    const maxPrice = parseOptionalNumber(req.query.maxPrice);

    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
      res.status(400).json({ ok: false, message: 'minPrice cannot exceed maxPrice.' });
      return;
    }

    const amenities = req.query.amenities
      ? String(req.query.amenities)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    const freeCancelOnly = String(req.query.freeCancel || '').toLowerCase() === 'true';
    const payAtHotelOnly = String(req.query.payAtHotel || '').toLowerCase() === 'true';
    const rawSort = String(req.query.sort || 'popularity');
    const sort =
      rawSort === 'price_asc' || rawSort === 'price_desc' || rawSort === 'rating'
        ? rawSort
        : 'popularity';

    const page = parsePositiveInt(req.query.page, 1, 1, 50);
    const pageSize = parsePositiveInt(req.query.pageSize, 9, 1, 50);

    const visibleHotels = HOTELS_DB.filter((h) => !adminMeta.deletedHotels.has(h.id) && !adminMeta.unpublishedHotels.has(h.id));
    const cityScope = filterAndSortHotels(visibleHotels, { city });
    const filtered = filterAndSortHotels(visibleHotels, {
      city,
      locality,
      minStars,
      minRating,
      minPrice,
      maxPrice,
      amenities,
      freeCancelOnly,
      payAtHotelOnly,
      sort,
    });

    const paged = paginateItems(filtered, page, pageSize);
    const localities = Array.from(new Set((cityScope.length ? cityScope : HOTELS_DB).map((h) => h.locality))).sort();

    res.json({
      ...paged,
      facets: {
        localities,
        maxPrice: Math.max(...HOTELS_DB.map((h) => h.pricePerNightInr)),
      },
    });
  });

  app.get('/api/hotels/:id', (req, res) => {
    const id = String(req.params.id || '').trim();
    const hotel = HOTELS_DB.find((h) => h.id === id);
    if (!hotel) {
      res.status(404).json({ ok: false, message: 'Hotel not found.' });
      return;
    }
    const similarHotels = HOTELS_DB.filter((h) => h.id !== hotel.id)
      .sort((a, b) => {
        const aScore = (a.city === hotel.city ? 2 : 0) + (a.accentTheme === hotel.accentTheme ? 1 : 0);
        const bScore = (b.city === hotel.city ? 2 : 0) + (b.accentTheme === hotel.accentTheme ? 1 : 0);
        return bScore - aScore || b.guestRating - a.guestRating;
      })
      .slice(0, 4);

    res.json({ hotel, similarHotels });
  });

  app.post('/api/hotels/:id/reviews/:reviewId/helpful', (req, res) => {
    const hotel = HOTELS_DB.find((h) => h.id === req.params.id);
    if (!hotel || !hotel.reviews) {
      res.status(404).json({ ok: false, message: 'Hotel or review not found.' });
      return;
    }
    const review = hotel.reviews.find((r) => r.id === req.params.reviewId);
    if (!review) {
      res.status(404).json({ ok: false, message: 'Review not found.' });
      return;
    }
    review.helpfulCount += 1;
    res.json({ ok: true, reviewId: review.id, helpfulCount: review.helpfulCount });
  });

  // --- PACKAGES ---
  app.get('/api/packages', (req, res) => {
    const destination = String(req.query.destination || '').trim();
    const region = String(req.query.region || 'all').trim();
    const theme = String(req.query.theme || 'all').trim();
    const rawDuration = String(req.query.duration || 'any').toLowerCase();
    const duration =
      rawDuration === 'short' || rawDuration === 'medium' || rawDuration === 'long'
        ? rawDuration
        : 'any';
    const maxPrice = parseOptionalNumber(req.query.maxPrice);
    const rawSort = String(req.query.sort || 'popular');
    const sort =
      rawSort === 'price_asc' || rawSort === 'price_desc' || rawSort === 'rating'
        ? rawSort
        : 'popular';

    const page = parsePositiveInt(req.query.page, 1, 1, 50);
    const pageSize = parsePositiveInt(req.query.pageSize, 9, 1, 50);

    const filtered = filterAndSortPackages(PACKAGES_DB, {
      destination,
      region,
      theme,
      duration,
      maxPrice,
      sort,
    });
    const paged = paginateItems(filtered, page, pageSize);

    res.json({
      ...paged,
      facets: {
        themes: ['Honeymoon', 'Family', 'Adventure', 'Heritage', 'Wellness'],
        maxPrice: Math.max(...PACKAGES_DB.map((p) => p.startingPriceInr)),
      },
    });
  });

  app.get('/api/packages/:id', (req, res) => {
    const pkg = PACKAGES_DB.find((p) => p.id === req.params.id);
    if (!pkg) {
      res.status(404).json({ ok: false, message: 'Holiday package not found.' });
      return;
    }
    const relatedPackages = PACKAGES_DB.filter(
      (p) => p.id !== pkg.id && (p.theme === pkg.theme || p.region === pkg.region),
    ).slice(0, 3);
    res.json({ package: pkg, relatedPackages });
  });

  app.post('/api/packages/:id/enquire', validateBody(packageEnquirySchema), (req, res) => {
    const pkg = PACKAGES_DB.find((p) => p.id === req.params.id);
    if (!pkg) {
      res.status(404).json({ ok: false, message: 'Holiday package not found.' });
      return;
    }
    const { name, email, phone, travellers, preferredDate, notes } = req.body;

    const ref = `SSQ-${String(1000 + packageEnquiries.length + 1)}`;
    packageEnquiries.push({
      ref,
      packageId: pkg.id,
      name,
      email,
      phone,
      travellers,
      preferredDate,
      notes,
      createdAt: new Date().toISOString(),
    });

    res.status(201).json({
      ok: true,
      reference: ref,
      message: `Enquiry ${ref} received for ${pkg.title}. Our holiday specialist will reach out within 2 hours.`,
    });
  });

  // --- TRAINS, CABS, BUSES ---
  app.get('/api/trains', (req, res) => {
    const from = String(req.query.from || '').trim().toUpperCase();
    const to = String(req.query.to || '').trim().toUpperCase();
    let results = [...SEED_TRAINS];
    if (from) results = results.filter((t) => t.fromCode === from || t.fromCity.toLowerCase().includes(from.toLowerCase()));
    if (to) results = results.filter((t) => t.toCode === to || t.toCity.toLowerCase().includes(to.toLowerCase()));
    res.json({ total: results.length, items: results });
  });

  app.get('/api/cabs', (_req, res) => {
    res.json({ total: SEED_CABS.length, items: SEED_CABS });
  });

  app.get('/api/buses', (req, res) => {
    const from = String(req.query.from || '').trim().toLowerCase();
    const to = String(req.query.to || '').trim().toLowerCase();
    let results = [...SEED_BUSES];
    if (from) results = results.filter((b) => b.fromCity.toLowerCase().includes(from));
    if (to) results = results.filter((b) => b.toCity.toLowerCase().includes(to));
    res.json({ total: results.length, items: results });
  });

  app.post('/api/newsletter', validateBody(newsletterSchema), (req, res) => {
    const { email } = req.body;
    const alreadySubscribed = newsletterEmails.has(email);
    newsletterEmails.add(email);
    res.status(alreadySubscribed ? 200 : 201).json({
      ok: true,
      alreadySubscribed,
      message: alreadySubscribed
        ? 'This email is already subscribed to Safarsetu fare alerts.'
        : 'Subscribed. You will receive weekly fare drops and seasonal deals.',
    });
  });

  // --- SEO: robots.txt & Split XML Sitemaps ---
  const resolveBaseUrl = () => (process.env.APP_URL || `http://localhost:${PORT}`).replace(/\/$/, '');

  app.get('/robots.txt', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('text/plain').send(buildRobotsTxt(resolveBaseUrl()));
  });

  app.get('/sitemap.xml', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('application/xml').send(buildSitemapIndexXml(resolveBaseUrl()));
  });

  app.get('/sitemap-static.xml', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('application/xml').send(
      buildUrlSetXml(resolveBaseUrl(), [
        { path: '/', priority: '1.0' },
        { path: '/flights/search', priority: '0.9' },
        { path: '/hotels/search', priority: '0.9' },
        { path: '/holidays', priority: '0.9' },
        { path: '/trains', priority: '0.7' },
        { path: '/cabs', priority: '0.7' },
        { path: '/bus', priority: '0.7' },
        { path: '/privacy', priority: '0.4', changefreq: 'monthly' },
        { path: '/terms', priority: '0.4', changefreq: 'monthly' },
      ]),
    );
  });

  app.get('/sitemap-routes.xml', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('application/xml').send(
      buildUrlSetXml(resolveBaseUrl(), [
        ...POPULAR_FLIGHT_ROUTES.map((r) => ({ path: `/flights/${r.slug}`, priority: '0.85' })),
        ...POPULAR_HOTEL_CITIES.map((c) => ({ path: `/hotels/${c.slug}`, priority: '0.85' })),
      ]),
    );
  });

  app.get('/sitemap-hotels.xml', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('application/xml').send(
      buildUrlSetXml(
        resolveBaseUrl(),
        HOTELS_DB.filter((h) => !adminMeta.deletedHotels.has(h.id) && !adminMeta.unpublishedHotels.has(h.id)).map((h) => ({
          path: buildHotelCleanUrl(h.city, h.name, h.id),
          priority: '0.8',
        })),
      ),
    );
  });

  app.get('/sitemap-packages.xml', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('application/xml').send(
      buildUrlSetXml(
        resolveBaseUrl(),
        PACKAGES_DB.map((p) => ({ path: `/holidays/${p.id}`, priority: '0.8' })),
      ),
    );
  });

  // --- SEO: 301 Redirects for legacy / alias routes ---
  app.get('/flights-legacy', (_req, res) => res.redirect(301, '/flights/search'));
  app.get('/hotels-legacy', (_req, res) => res.redirect(301, '/hotels/search'));
  app.get('/packages', (_req, res) => res.redirect(301, '/holidays'));
  app.get('/privacy-policy', (_req, res) => res.redirect(301, '/privacy'));
  app.get('/terms-of-service', (_req, res) => res.redirect(301, '/terms'));

  // API 404 JSON catch-all before HTML fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'API endpoint not found.' }, message: 'API endpoint not found.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    const htmlTemplate = fs.readFileSync(path.join(distPath, 'index.html'), 'utf-8');
    app.use(
      express.static(distPath, {
        index: false,
        maxAge: '1y',
        immutable: true,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.get('*', (req, res) => {
      const meta = resolveSeoForPath(req.path, resolveBaseUrl(), HOTELS_DB, PACKAGES_DB);
      const html = injectSeoIntoHtml(htmlTemplate, meta, resolveBaseUrl());
      res.status(meta.statusCode || 200);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', meta.noIndex ? 'no-store' : 'public, max-age=60, stale-while-revalidate=300');
      res.send(html);
    });
  }

  // Centralized error handler (must be last middleware)
  app.use(centralErrorHandler);

  const server = app.listen(PORT, '0.0.0.0', () => {
    logger.info({ port: PORT, env: process.env.NODE_ENV || 'development' }, `Safarsetu server listening on http://localhost:${PORT}`);
  });

  // Graceful shutdown for zero-downtime rolling deploys
  const shutdown = (signal: string) => {
    logger.info({ signal }, 'Graceful shutdown initiated');
    server.close(() => {
      logger.info('HTTP server closed cleanly');
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  logger.error({ err }, 'Failed to start Safarsetu server');
  process.exit(1);
});
