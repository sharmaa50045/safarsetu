export interface SeoMetaConfig {
  title: string;
  description: string;
  canonicalPath: string;
  ogType?: 'website' | 'article' | 'product';
  ogImage?: string;
  noIndex?: boolean;
  lang?: 'en' | 'hi';
  jsonLd?: Record<string, unknown>[];
}

export interface ProgrammaticRouteMeta {
  slug: string;
  fromCity: string;
  fromCode: string;
  toCity: string;
  toCode: string;
  avgFareInr: number;
  durationLabel: string;
  summary: string;
  faqs: { q: string; a: string }[];
}

export const POPULAR_FLIGHT_ROUTES: ProgrammaticRouteMeta[] = [
  {
    slug: 'delhi-to-mumbai',
    fromCity: 'New Delhi',
    fromCode: 'DEL',
    toCity: 'Mumbai',
    toCode: 'BOM',
    avgFareInr: 4499,
    durationLabel: '2h 10m',
    summary: 'Daily non-stop flights linking Indira Gandhi International (DEL) and Chhatrapati Shivaji Maharaj International (BOM) across IndiGo, Air India, and Akasa Air.',
    faqs: [
      { q: 'What is the cheapest month to fly from Delhi to Mumbai?', a: 'August and September typically offer the lowest fares starting around ₹3,999 when booked 3–4 weeks ahead.' },
      { q: 'How long is a non-stop DEL to BOM flight?', a: 'Average non-stop flight duration is 2 hours 10 minutes.' },
    ],
  },
  {
    slug: 'delhi-to-goa',
    fromCity: 'New Delhi',
    fromCode: 'DEL',
    toCity: 'Goa',
    toCode: 'GOI',
    avgFareInr: 5299,
    durationLabel: '2h 35m',
    summary: 'Compare non-stop and one-stop fares from New Delhi to Goa (Dabolim & Mopa) with free-cancellation and student fare options.',
    faqs: [
      { q: 'Which airports serve Goa from New Delhi?', a: 'Direct flights land at both Dabolim (GOI) in South Goa and Manohar International (GOX) in North Goa.' },
      { q: 'When should I book Delhi to Goa flights for New Year?', a: 'Book at least 6–8 weeks early to avoid peak December fare spikes.' },
    ],
  },
  {
    slug: 'mumbai-to-bengaluru',
    fromCity: 'Mumbai',
    fromCode: 'BOM',
    toCity: 'Bengaluru',
    toCode: 'BLR',
    avgFareInr: 3899,
    durationLabel: '1h 45m',
    summary: 'Frequent business and weekend departures connecting Mumbai and Bengaluru Kempegowda International Airport.',
    faqs: [
      { q: 'How many daily flights operate on Mumbai to Bengaluru?', a: 'Over 40 non-stop flights operate daily starting at 05:30 IST.' },
    ],
  },
  {
    slug: 'bengaluru-to-delhi',
    fromCity: 'Bengaluru',
    fromCode: 'BLR',
    toCity: 'New Delhi',
    toCode: 'DEL',
    avgFareInr: 4999,
    durationLabel: '2h 45m',
    summary: 'Fast direct flights between Bengaluru and New Delhi with transparent baggage rules and instant GST invoices.',
    faqs: [
      { q: 'Can I claim GST on business bookings from BLR to DEL?', a: 'Yes, enter your GSTIN during checkout to receive a compliant tax invoice.' },
    ],
  },
  {
    slug: 'delhi-to-dubai',
    fromCity: 'New Delhi',
    fromCode: 'DEL',
    toCity: 'Dubai',
    toCode: 'DXB',
    avgFareInr: 13499,
    durationLabel: '3h 55m',
    summary: 'International non-stop connections from New Delhi to Dubai with passport verification and meal/baggage add-ons.',
    faqs: [
      { q: 'Is a passport required to book DEL to DXB?', a: 'Yes, valid passport details with at least 6 months remaining validity are required during traveller entry.' },
    ],
  },
  {
    slug: 'mumbai-to-goa',
    fromCity: 'Mumbai',
    fromCode: 'BOM',
    toCity: 'Goa',
    toCode: 'GOI',
    avgFareInr: 2899,
    durationLabel: '1h 10m',
    summary: 'Quick coastal hops from Mumbai to Goa ideal for weekend escapes and beach holidays.',
    faqs: [
      { q: 'How long is the flight from Mumbai to Goa?', a: 'Non-stop flights take just 65 to 75 minutes.' },
    ],
  },
];

export const POPULAR_HOTEL_CITIES = [
  { slug: 'goa', city: 'Goa', headline: 'Beachfront Resorts & Boutique Villas in Goa', description: 'Book verified stays in Calangute, Baga, Anjuna, and South Goa with free cancellation and pay-at-hotel flexibility.' },
  { slug: 'jaipur', city: 'Jaipur', headline: 'Heritage Havelis & Palaces in Jaipur', description: 'Discover royal stays near Amer Fort, Pink City, and Bani Park with transparent breakfast & GST pricing.' },
  { slug: 'mumbai', city: 'Mumbai', headline: 'Business & Sea-View Hotels in Mumbai', description: 'Stay in Colaba, Bandra, or near Mumbai Airport with instant confirmation and corporate GST invoicing.' },
  { slug: 'new-delhi', city: 'New Delhi', headline: 'Luxury & Airport Hotels in New Delhi', description: 'Top-rated properties in Connaught Place, Aerocity, and South Delhi for business and leisure travellers.' },
  { slug: 'bengaluru', city: 'Bengaluru', headline: 'Tech-Hub & Boutique Stays in Bengaluru', description: 'Comfortable hotels across Indiranagar, Koramangala, Whitefield, and MG Road.' },
  { slug: 'udaipur', city: 'Udaipur', headline: 'Lake-View Resorts in Udaipur', description: 'Romantic palace hotels overlooking Lake Pichola and Fateh Sagar Lake.' },
];

export function slugifySegment(value: string): string {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'stay';
}

export function buildHotelCleanUrl(city: string, name: string, id: string): string {
  return `/hotels/${slugifySegment(city)}/${slugifySegment(name)}-${encodeURIComponent(id)}`;
}

export function buildFlightRouteUrl(fromCity: string, toCity: string): string {
  return `/flights/${slugifySegment(fromCity)}-to-${slugifySegment(toCity)}`;
}

export function buildOrganizationJsonLd(baseUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Safarsetu',
    url: baseUrl,
    logo: `${baseUrl}/favicon.ico`,
    sameAs: ['https://twitter.com/safarsetu', 'https://www.instagram.com/safarsetu'],
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer support',
      areaServed: 'IN',
      availableLanguage: ['English', 'Hindi'],
    },
  };
}

export function buildBreadcrumbJsonLd(baseUrl: string, items: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: `${baseUrl}${item.path}`,
    })),
  };
}

export function buildHotelJsonLd(
  baseUrl: string,
  hotel: { id: string; name: string; city: string; locality: string; starRating: number; guestRating: number; reviewCount: number; pricePerNightInr: number; image?: string },
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Hotel',
    name: hotel.name,
    url: `${baseUrl}${buildHotelCleanUrl(hotel.city, hotel.name, hotel.id)}`,
    image: hotel.image ? [hotel.image] : undefined,
    address: {
      '@type': 'PostalAddress',
      streetAddress: hotel.locality,
      addressLocality: hotel.city,
      addressCountry: 'IN',
    },
    starRating: { '@type': 'Rating', ratingValue: hotel.starRating },
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: hotel.guestRating,
      reviewCount: Math.max(1, hotel.reviewCount),
      bestRating: 5,
    },
    offers: {
      '@type': 'Offer',
      priceCurrency: 'INR',
      price: hotel.pricePerNightInr,
      availability: 'https://schema.org/InStock',
    },
  };
}

export function buildProductOfferJsonLd(
  baseUrl: string,
  pkg: { id: string; title: string; destination: string; priceInr: number; rating: number; reviewCount?: number; image?: string },
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: pkg.title,
    description: `Curated holiday package to ${pkg.destination} by Safarsetu.`,
    image: pkg.image ? [pkg.image] : undefined,
    url: `${baseUrl}/holidays/${pkg.id}`,
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: pkg.rating || 4.7,
      reviewCount: Math.max(1, pkg.reviewCount || 42),
    },
    offers: {
      '@type': 'Offer',
      priceCurrency: 'INR',
      price: pkg.priceInr,
      availability: 'https://schema.org/InStock',
    },
  };
}

export function buildFaqJsonLd(faqs: { q: string; a: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
}

export function applyClientSeo(config: SeoMetaConfig) {
  if (typeof document === 'undefined') return;
  const origin = window.location.origin;
  const canonicalUrl = `${origin}${config.canonicalPath}`;

  document.title = config.title;
  document.documentElement.lang = config.lang || 'en';

  const setMeta = (selector: string, attr: string, value: string) => {
    let el = document.head.querySelector(selector) as HTMLMetaElement | null;
    if (!el) {
      el = document.createElement('meta');
      const key = selector.includes('property=') ? 'property' : 'name';
      el.setAttribute(key, attr);
      document.head.appendChild(el);
    }
    el.setAttribute('content', value);
  };

  setMeta('meta[name="description"]', 'description', config.description);
  setMeta('meta[property="og:title"]', 'og:title', config.title);
  setMeta('meta[property="og:description"]', 'og:description', config.description);
  setMeta('meta[property="og:type"]', 'og:type', config.ogType || 'website');
  setMeta('meta[property="og:url"]', 'og:url', canonicalUrl);
  setMeta('meta[name="twitter:title"]', 'twitter:title', config.title);
  setMeta('meta[name="twitter:description"]', 'twitter:description', config.description);
  setMeta('meta[name="robots"]', 'robots', config.noIndex ? 'noindex,nofollow' : 'index,follow');

  let linkCanonical = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!linkCanonical) {
    linkCanonical = document.createElement('link');
    linkCanonical.rel = 'canonical';
    document.head.appendChild(linkCanonical);
  }
  linkCanonical.href = canonicalUrl;
}
