import type { Hotel, HolidayPackage } from '../../src/types/travel.ts';
import {
  POPULAR_FLIGHT_ROUTES,
  POPULAR_HOTEL_CITIES,
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildHotelCleanUrl,
  buildHotelJsonLd,
  buildOrganizationJsonLd,
  buildProductOfferJsonLd,
  type SeoMetaConfig,
} from '../../src/utils/seo.ts';
import { cmsPagesList } from './adminStore.ts';

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function resolveSeoForPath(
  pathname: string,
  baseUrl: string,
  hotels: Hotel[],
  packages: HolidayPackage[],
): SeoMetaConfig & { statusCode?: number } {
  const cleanPath = pathname.split('?')[0].replace(/\/+$/, '') || '/';

  // Private / noindex routes
  if (
    /^\/(admin|account|book|booking|auth|login|signup|reset-password|verify-email|my-trips)/.test(cleanPath)
  ) {
    return {
      title: 'Safarsetu — Account & Checkout',
      description: 'Secure Safarsetu account, booking, and administration portal.',
      canonicalPath: cleanPath,
      noIndex: true,
    };
  }

  if (cleanPath === '/') {
    return {
      title: 'Safarsetu – Flights, Hotels, Holidays, Trains & Cabs Across India',
      description:
        'Compare fares and book flights, verified hotels, holiday packages, trains, outstation cabs, and intercity buses across India with Safarsetu.',
      canonicalPath: '/',
      jsonLd: [buildOrganizationJsonLd(baseUrl)],
    };
  }

  // Programmatic flight routes: /flights/delhi-to-mumbai
  const flightMatch = cleanPath.match(/^\/flights\/([a-z0-9-]+)$/);
  if (flightMatch && flightMatch[1] !== 'search') {
    const route = POPULAR_FLIGHT_ROUTES.find((r) => r.slug === flightMatch[1]);
    if (route) {
      return {
        title: `${route.fromCity} to ${route.toCity} Flights from ₹${route.avgFareInr.toLocaleString('en-IN')} | Safarsetu`,
        description: route.summary.slice(0, 158),
        canonicalPath: `/flights/${route.slug}`,
        jsonLd: [
          buildBreadcrumbJsonLd(baseUrl, [
            { name: 'Home', path: '/' },
            { name: 'Flights', path: '/flights/search' },
            { name: `${route.fromCity} to ${route.toCity}`, path: `/flights/${route.slug}` },
          ]),
          buildFaqJsonLd(route.faqs),
        ],
      };
    }
  }

  // Programmatic hotel cities: /hotels/goa
  const hotelCityMatch = cleanPath.match(/^\/hotels\/([a-z0-9-]+)$/);
  if (hotelCityMatch && hotelCityMatch[1] !== 'search') {
    const cityInfo = POPULAR_HOTEL_CITIES.find((c) => c.slug === hotelCityMatch[1]);
    if (cityInfo) {
      return {
        title: `${cityInfo.headline} | Safarsetu`,
        description: cityInfo.description.slice(0, 158),
        canonicalPath: `/hotels/${cityInfo.slug}`,
        jsonLd: [
          buildBreadcrumbJsonLd(baseUrl, [
            { name: 'Home', path: '/' },
            { name: 'Hotels', path: '/hotels/search' },
            { name: cityInfo.city, path: `/hotels/${cityInfo.slug}` },
          ]),
        ],
      };
    }
    const hotelById = hotels.find((h) => h.id === hotelCityMatch[1]);
    if (hotelById) {
      return {
        title: `${hotelById.name}, ${hotelById.city} – Book Verified Stay | Safarsetu`,
        description: `Book ${hotelById.name} in ${hotelById.locality}, ${hotelById.city} starting at ₹${hotelById.pricePerNightInr.toLocaleString('en-IN')}/night.`,
        canonicalPath: buildHotelCleanUrl(hotelById.city, hotelById.name, hotelById.id),
        ogType: 'product',
        jsonLd: [
          buildHotelJsonLd(baseUrl, hotelById),
          buildBreadcrumbJsonLd(baseUrl, [
            { name: 'Home', path: '/' },
            { name: 'Hotels', path: '/hotels/search' },
            { name: hotelById.city, path: `/hotels/${hotelById.city.toLowerCase().replace(/\s+/g, '-')}` },
            { name: hotelById.name, path: `/hotels/${hotelById.id}` },
          ]),
        ],
      };
    }
  }

  // Clean hotel detail URL: /hotels/goa/grand-resort-htl-1
  const cleanHotelMatch = cleanPath.match(/^\/hotels\/[a-z0-9-]+\/([a-z0-9-]+)$/);
  if (cleanHotelMatch) {
    const slug = cleanHotelMatch[1];
    const hotel = hotels.find((h) => slug.endsWith(h.id) || h.id === slug);
    if (hotel) {
      const canonical = buildHotelCleanUrl(hotel.city, hotel.name, hotel.id);
      return {
        title: `${hotel.name}, ${hotel.city} – Rates & Reviews | Safarsetu`,
        description: `Compare rooms, reviews, and live rates for ${hotel.name} in ${hotel.locality}, ${hotel.city}.`,
        canonicalPath: canonical,
        ogType: 'product',
        jsonLd: [buildHotelJsonLd(baseUrl, hotel)],
      };
    }
  }

  // Holiday package detail
  const pkgMatch = cleanPath.match(/^\/holidays\/([a-zA-Z0-9-]+)$/);
  if (pkgMatch) {
    const pkg = packages.find((p) => p.id === pkgMatch[1]);
    if (pkg) {
      return {
        title: `${pkg.title} (${pkg.nights}N/${pkg.days}D) | Safarsetu Holidays`,
        description: `Explore day-wise itinerary, inclusions, and pricing for ${pkg.title} to ${pkg.destination} starting at ₹${pkg.startingPriceInr.toLocaleString('en-IN')}.`.slice(0, 158),
        canonicalPath: `/holidays/${pkg.id}`,
        ogType: 'product',
        jsonLd: [
          buildProductOfferJsonLd(baseUrl, {
            id: pkg.id,
            title: pkg.title,
            destination: pkg.destination,
            priceInr: pkg.startingPriceInr,
            rating: pkg.rating,
            reviewCount: pkg.reviews,
            image: pkg.imageUrl,
          }),
        ],
      };
    }
  }

  // CMS Static Pages (/about, /privacy, /terms)
  const cmsPage = cmsPagesList.find((p) => `/${p.slug}` === cleanPath && p.status === 'published');
  if (cmsPage) {
    return {
      title: cmsPage.seoTitle || `${cmsPage.title} | Safarsetu`,
      description: cmsPage.seoDescription || cmsPage.body.slice(0, 155),
      canonicalPath: cleanPath,
    };
  }

  if (cleanPath === '/privacy') {
    return {
      title: 'Privacy Policy & Data Protection | Safarsetu',
      description: 'How Safarsetu protects personal data under India DPDP Act & GDPR, including cookie controls, export, and account deletion.',
      canonicalPath: '/privacy',
    };
  }
  if (cleanPath === '/terms') {
    return {
      title: 'Terms of Service & Cancellation Policy | Safarsetu',
      description: 'Read Safarsetu booking terms, airline/hotel cancellation rules, GST invoicing, and refund policies.',
      canonicalPath: '/terms',
    };
  }

  const staticMeta: Record<string, { title: string; description: string }> = {
    '/flights/search': {
      title: 'Flight Search & Fare Comparison | Safarsetu',
      description: 'Compare domestic and international flights across Indian airlines with 7-day fare calendars and instant GST invoices.',
    },
    '/hotels/search': {
      title: 'Verified Hotels & Map Search | Safarsetu',
      description: 'Filter verified stays across India by rating, amenities, free cancellation, and live OpenStreetMap locations.',
    },
    '/holidays': {
      title: 'Curated Holiday Packages in India & Abroad | Safarsetu',
      description: 'Discover honeymoon, family, heritage, and adventure holiday packages with transparent day-wise itineraries.',
    },
    '/trains': {
      title: 'Indian Railways Train Search Preview | Safarsetu',
      description: 'Browse express trains, classes, and seat availability previews across major Indian rail corridors.',
    },
    '/cabs': {
      title: 'Outstation & Airport Cabs | Safarsetu',
      description: 'Compare sedan, SUV, and airport transfer cab fares across Indian cities.',
    },
    '/bus': {
      title: 'Intercity AC Sleeper & Electric Buses | Safarsetu',
      description: 'Find overnight AC sleeper, Volvo, and electric bus routes across India.',
    },
  };
  if (staticMeta[cleanPath]) {
    return { ...staticMeta[cleanPath], canonicalPath: cleanPath };
  }

  return {
    title: 'Page Not Found | Safarsetu',
    description: 'The requested travel page could not be found. Search flights, hotels, and holidays on Safarsetu.',
    canonicalPath: cleanPath,
    noIndex: true,
    statusCode: 404,
  };
}

export function injectSeoIntoHtml(
  htmlTemplate: string,
  meta: SeoMetaConfig,
  baseUrl: string,
): string {
  const canonicalUrl = `${baseUrl}${meta.canonicalPath}`;
  const titleEsc = escapeHtmlAttr(meta.title);
  const descEsc = escapeHtmlAttr(meta.description);
  const canonEsc = escapeHtmlAttr(canonicalUrl);
  const robots = meta.noIndex ? 'noindex,nofollow' : 'index,follow';

  let out = htmlTemplate.replace(/<title>[\s\S]*?<\/title>/i, `<title>${titleEsc}</title>`);
  out = out.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${descEsc}" />`,
  );
  out = out.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${titleEsc}" />`,
  );
  out = out.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${descEsc}" />`,
  );
  out = out.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${titleEsc}" />`,
  );
  out = out.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${descEsc}" />`,
  );

  const injectedTags = [
    `<link rel="canonical" href="${canonEsc}" />`,
    `<meta name="robots" content="${robots}" />`,
    `<meta property="og:url" content="${canonEsc}" />`,
    `<link rel="alternate" hreflang="en-IN" href="${canonEsc}" />`,
    `<link rel="alternate" hreflang="hi-IN" href="${canonEsc}?lang=hi" />`,
    `<link rel="alternate" hreflang="x-default" href="${canonEsc}" />`,
    ...(meta.jsonLd || []).map(
      (schema) => `<script type="application/ld+json">${JSON.stringify(schema)}</script>`,
    ),
  ].join('\n    ');

  return out.replace('</head>', `    ${injectedTags}\n  </head>`);
}

export function buildSitemapIndexXml(baseUrl: string): string {
  const clean = baseUrl.replace(/\/$/, '');
  const now = new Date().toISOString().slice(0, 10);
  const children = ['static', 'routes', 'hotels', 'packages']
    .map(
      (name) =>
        `  <sitemap><loc>${escapeXml(`${clean}/sitemap-${name}.xml`)}</loc><lastmod>${now}</lastmod></sitemap>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${children}\n</sitemapindex>`;
}

export function buildUrlSetXml(baseUrl: string, entries: { path: string; priority: string; changefreq?: string }[]): string {
  const clean = baseUrl.replace(/\/$/, '');
  const urls = entries
    .map(
      (e) =>
        `  <url><loc>${escapeXml(`${clean}${e.path}`)}</loc><changefreq>${e.changefreq || 'daily'}</changefreq><priority>${e.priority}</priority></url>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`;
}

export function buildRobotsTxt(baseUrl: string): string {
  const clean = baseUrl.replace(/\/$/, '');
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /admin/',
    'Disallow: /account',
    'Disallow: /account/',
    'Disallow: /book',
    'Disallow: /booking/',
    'Disallow: /auth',
    'Disallow: /login',
    'Disallow: /signup',
    'Disallow: /reset-password',
    'Disallow: /verify-email',
    'Disallow: /api/',
    '',
    `Sitemap: ${clean}/sitemap.xml`,
  ].join('\n');
}
