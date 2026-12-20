import { ArrowUpRight, Heart, ShieldCheck, Headphones, BadgeIndianRupee, Clock3, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MediaCardArt } from '../components/MediaCardArt.tsx';
import { OffersCarousel } from '../components/OffersCarousel.tsx';
import { SearchWidget } from '../components/SearchWidget.tsx';
import { api } from '../services/api.ts';
import { useTravelStore } from '../store/useTravelStore.ts';
import type {
  DestinationHighlight,
  HolidayPackage,
  OfferCategory,
  OfferDeal,
  Testimonial,
} from '../types/travel.ts';
import { COPY } from '../utils/i18n.ts';
import { formatMoney } from '../utils/pricing.ts';

const WHY_ITEMS = [
  {
    icon: BadgeIndianRupee,
    metric: '0 hidden fees',
    title: 'Honest fare breakup',
    copy: 'Taxes, baggage limits, and convenience fees appear before you enter traveller details.',
  },
  {
    icon: Headphones,
    metric: 'Under 3 min wait',
    title: '24×7 bilingual support',
    copy: 'Speak directly with Indian travel desks in English or Hindi whenever schedules shift.',
  },
  {
    icon: ShieldCheck,
    metric: '4.8M+ journeys',
    title: 'Trusted across India',
    copy: 'Verified hotels, direct airline links, and clear cancellation rules on every itinerary.',
  },
  {
    icon: Clock3,
    metric: 'Instant UPI refund',
    title: 'Fast cancellations',
    copy: 'Eligible cancellations initiate wallet or UPI reversals automatically in real time.',
  },
];

export default function HomePage() {
  const {
    language,
    currency,
    wishlistIds,
    toggleWishlist,
    setActiveMode,
    setFlightTo,
    setHotelCity,
    showToast,
  } = useTravelStore();
  const t = COPY[language];
  const navigate = useNavigate();

  const [offerCategory, setOfferCategory] = useState<OfferCategory>('all');
  const [offers, setOffers] = useState<OfferDeal[]>([]);
  const [offersLoading, setOffersLoading] = useState(true);
  const [offersError, setOffersError] = useState<string | null>(null);

  const [destinations, setDestinations] = useState<DestinationHighlight[]>([]);
  const [packages, setPackages] = useState<HolidayPackage[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [loadingHome, setLoadingHome] = useState(true);

  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterState, setNewsletterState] = useState<{ status: 'idle' | 'submitting' | 'ok' | 'error'; message: string }>({
    status: 'idle',
    message: '',
  });

  useEffect(() => {
    let active = true;
    setOffersLoading(true);
    setOffersError(null);
    api
      .getOffers(offerCategory)
      .then((res) => {
        if (active) setOffers(res.items);
      })
      .catch(() => {
        if (active) setOffersError('Could not load offers right now. Please try again.');
      })
      .finally(() => {
        if (active) setOffersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [offerCategory]);

  useEffect(() => {
    let active = true;
    Promise.all([api.getDestinations(), api.getPackages(), api.getTestimonials()])
      .then(([destRes, pkgRes, testRes]) => {
        if (!active) return;
        setDestinations(destRes.items);
        setPackages(pkgRes.items.slice(0, 6));
        setTestimonials(testRes.items);
      })
      .catch(() => {
        // Non-blocking fallback
      })
      .finally(() => {
        if (active) setLoadingHome(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newsletterEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      setNewsletterState({ status: 'error', message: 'Please enter a valid email address.' });
      return;
    }
    setNewsletterState({ status: 'submitting', message: '' });
    try {
      const res = await api.subscribeNewsletter(trimmed);
      setNewsletterState({ status: 'ok', message: res.message });
      setNewsletterEmail('');
    } catch (err) {
      setNewsletterState({
        status: 'error',
        message: err instanceof Error ? err.message : 'Subscription failed.',
      });
    }
  };

  return (
    <main id="top">
      {/* Hero */}
      <section className="relative min-h-[390px] sm:min-h-[430px] w-full overflow-hidden bg-[#082447]">
        <img
          src="/src/assets/images/hero_india_travel_1797736303931.jpg"
          alt="Twilight view across Lake Pichola and Udaipur heritage palaces framed by the Aravalli hills"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#061D3A]/85 via-[#061D3A]/55 to-[#061D3A]/80"
        />
        <div className="relative z-10 mx-auto max-w-[1160px] px-4 sm:px-6 pt-14 sm:pt-20 pb-28 sm:pb-32">
          <p className="text-xs sm:text-sm font-medium text-sky-100/90 tracking-wide">
            Flights · Hotels · Holidays · Trains · Cabs · Bus
          </p>
          <h1 className="mt-3 max-w-2xl font-display text-[clamp(2rem,4vw,3.35rem)] font-bold leading-[1.1] tracking-tight text-white">
            {t.heroHeadline}
          </h1>
          <p className="mt-3.5 max-w-xl text-sm sm:text-base leading-relaxed text-slate-100/90">
            {t.heroSubtitle}
          </p>
        </div>
      </section>

      {/* Overlapping Search Widget */}
      <SearchWidget />

      {/* Hot Deals & Offers */}
      <OffersCarousel
        offers={offers}
        loading={offersLoading}
        error={offersError}
        activeCategory={offerCategory}
        onCategoryChange={setOfferCategory}
      />

      {/* Popular Destinations */}
      <section aria-labelledby="destinations-heading" className="mx-auto max-w-[1280px] px-4 sm:px-6 pt-16 sm:pt-20">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <h2 id="destinations-heading" className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t.destinationsTitle}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
              {t.destinationsSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/flights/search')}
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand-900 dark:text-sky-300 hover:underline cursor-pointer self-start sm:self-auto"
          >
            <span>Explore all routes</span>
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-7 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {loadingHome
            ? Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="h-[300px] rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
              ))
            : destinations.map((dest) => {
                const saved = wishlistIds.includes(dest.id);
                return (
                  <article
                    key={dest.id}
                    className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#101B31] transition-transform duration-200 hover:-translate-y-0.5"
                  >
                    <div className="relative aspect-[4/3] overflow-hidden">
                      <MediaCardArt
                        imageUrl={dest.imageUrl}
                        alt={`${dest.city}, ${dest.stateOrCountry}`}
                        theme={dest.accentTheme}
                        label={dest.city}
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent"
                      />
                      <button
                        type="button"
                        onClick={() => toggleWishlist(dest.id)}
                        aria-label={saved ? `Remove ${dest.city} from saved destinations` : `Save ${dest.city}`}
                        className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-800 hover:bg-white transition-colors cursor-pointer"
                      >
                        <Heart className={`h-4 w-4 ${saved ? 'fill-accent-500 text-accent-500' : ''}`} />
                      </button>
                      <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between gap-2 text-white">
                        <div>
                          <div className="font-display text-xl font-bold leading-tight">{dest.city}</div>
                          <div className="text-xs text-white/85">
                            {dest.stateOrCountry} · Best {dest.bestTime}
                          </div>
                        </div>
                        <span className="font-mono text-xs text-white/90">{dest.code}</span>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-4">
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {dest.tagline}
                      </p>
                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                        <div>
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                            {t.startingAt}
                          </span>
                          <span className="font-display text-base font-bold text-slate-900 dark:text-white tabular-nums">
                            {formatMoney(dest.startingFareInr, currency)}
                          </span>
                          <span className="ml-1.5 text-xs text-slate-500 dark:text-slate-400">
                            · {dest.staysCount} stays
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveMode('flights');
                            setFlightTo(dest.code);
                            setHotelCity(dest.city);
                            navigate(`/flights/search?to=${encodeURIComponent(dest.code)}`);
                          }}
                          className="rounded-lg bg-brand-50 hover:bg-brand-900 text-brand-900 hover:text-white dark:bg-slate-800 dark:text-sky-200 dark:hover:bg-accent-500 dark:hover:text-white px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          View fares
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
        </div>
      </section>

      {/* Curated Holiday Packages */}
      <section aria-labelledby="packages-heading" className="mx-auto max-w-[1280px] px-4 sm:px-6 pt-16 sm:pt-20">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <h2 id="packages-heading" className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t.packagesTitle}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
              {t.packagesSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/holidays')}
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand-900 dark:text-sky-300 hover:underline cursor-pointer self-start sm:self-auto"
          >
            <span>View all 12 packages</span>
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-7 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {packages.map((pkg) => {
            const saved = wishlistIds.includes(pkg.id);
            return (
              <article
                key={pkg.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#101B31] transition-transform duration-200 hover:-translate-y-0.5"
              >
                <div className="relative aspect-[4/3] overflow-hidden">
                  <MediaCardArt
                    imageUrl={pkg.imageUrl}
                    alt={pkg.title}
                    theme={pkg.accentTheme}
                    label={`${pkg.nights}N / ${pkg.days}D · ${pkg.destination}`}
                  />
                  <button
                    type="button"
                    onClick={() => toggleWishlist(pkg.id)}
                    aria-label={saved ? `Remove ${pkg.title} from wishlist` : `Save ${pkg.title}`}
                    className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-800 hover:bg-white cursor-pointer"
                  >
                    <Heart className={`h-4 w-4 ${saved ? 'fill-accent-500 text-accent-500' : ''}`} />
                  </button>
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>{pkg.nights}N / {pkg.days}D</span>
                    <span aria-hidden="true">·</span>
                    <span>{pkg.region}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                      {pkg.rating}
                    </span>
                  </div>
                  <h3 className="mt-2 font-display text-lg font-bold leading-snug text-slate-900 dark:text-white">
                    {pkg.title}
                  </h3>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {pkg.highlights.join(' · ')}
                  </p>

                  <div className="mt-auto pt-4 flex items-end justify-between gap-3 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400 line-through tabular-nums">
                        {formatMoney(pkg.originalPriceInr, currency)}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">
                        {t.startingAt}
                      </span>
                      <span className="font-display text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatMoney(pkg.startingPriceInr, currency)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/holidays/${pkg.id}`)}
                      className="rounded-lg bg-accent-500 hover:bg-accent-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Explore
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Why Choose Us */}
      <section id="why-safarsetu" aria-labelledby="why-heading" className="mx-auto max-w-[1280px] px-4 sm:px-6 pt-16 sm:pt-20">
        <div className="rounded-3xl bg-white dark:bg-[#101B31] border border-slate-200/80 dark:border-slate-800 p-6 sm:p-10">
          <div className="max-w-2xl">
            <h2 id="why-heading" className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t.whyTitle}
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {t.whySubtitle}
            </p>
          </div>
          <div className="mt-8 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {WHY_ITEMS.map(({ icon: Icon, metric, title, copy }) => (
              <div key={title} className="space-y-2.5">
                <Icon className="h-5 w-5 text-brand-900 dark:text-sky-300" />
                <div className="font-mono text-xs font-semibold text-accent-600 dark:text-orange-300 tabular-nums">
                  {metric}
                </div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {title}
                </h3>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {copy}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section aria-labelledby="testimonials-heading" className="mx-auto max-w-[1280px] px-4 sm:px-6 pt-16 sm:pt-20">
        <h2 id="testimonials-heading" className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t.testimonialsTitle}
        </h2>
        <div className="mt-7 grid grid-cols-1 gap-6 md:grid-cols-3">
          {testimonials.map((item) => (
            <figure
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#101B31] p-6"
            >
              <div>
                <div className="flex items-center gap-1 text-amber-400" aria-label={`${item.rating} out of 5 stars`}>
                  {Array.from({ length: item.rating }).map((_, idx) => (
                    <Star key={idx} className="h-3.5 w-3.5 fill-amber-400" />
                  ))}
                </div>
                <blockquote className="mt-4 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  “{item.quote}”
                </blockquote>
              </div>
              <figcaption className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {item.name}
                </div>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {item.role} · {item.city} · {item.route}
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* App Download + Newsletter */}
      <section className="mx-auto max-w-[1280px] px-4 sm:px-6 pt-16 sm:pt-20">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-3xl bg-[#0B3B70] text-white p-7 sm:p-9 flex flex-col justify-between gap-6">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight">{t.appTitle}</h2>
              <p className="mt-2 text-sm text-sky-100/90 max-w-md leading-relaxed">
                {t.appSubtitle}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-5">
              <div className="rounded-xl bg-white p-2.5 shrink-0" aria-label="QR code preview for Safarsetu mobile app">
                <svg width="74" height="74" viewBox="0 0 74 74" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                  <rect width="74" height="74" fill="#FFFFFF" />
                  <rect x="4" y="4" width="22" height="22" stroke="#0B3B70" strokeWidth="4" />
                  <rect x="11" y="11" width="8" height="8" fill="#0B3B70" />
                  <rect x="48" y="4" width="22" height="22" stroke="#0B3B70" strokeWidth="4" />
                  <rect x="55" y="11" width="8" height="8" fill="#0B3B70" />
                  <rect x="4" y="48" width="22" height="22" stroke="#0B3B70" strokeWidth="4" />
                  <rect x="11" y="55" width="8" height="8" fill="#0B3B70" />
                  <rect x="34" y="10" width="6" height="6" fill="#EA580C" />
                  <rect x="34" y="24" width="6" height="12" fill="#0B3B70" />
                  <rect x="48" y="34" width="12" height="6" fill="#0B3B70" />
                  <rect x="34" y="46" width="12" height="6" fill="#0B3B70" />
                  <rect x="54" y="48" width="14" height="6" fill="#EA580C" />
                  <rect x="44" y="58" width="10" height="10" fill="#0B3B70" />
                  <rect x="60" y="60" width="8" height="8" fill="#0B3B70" />
                </svg>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => showToast('iOS App Store link will launch with the public release.')}
                  className="rounded-lg bg-white text-[#0B3B70] hover:bg-sky-50 px-4 py-2.5 text-xs font-bold cursor-pointer transition-colors"
                >
                  Download on App Store
                </button>
                <button
                  type="button"
                  onClick={() => showToast('Google Play link will launch with the public release.')}
                  className="rounded-lg border border-white/30 hover:bg-white/10 px-4 py-2.5 text-xs font-semibold text-white cursor-pointer transition-colors"
                >
                  Get it on Google Play
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-3xl bg-white dark:bg-[#101B31] border border-slate-200/80 dark:border-slate-800 p-7 sm:p-9 flex flex-col justify-between gap-6">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {t.newsletterTitle}
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-md leading-relaxed">
                {t.newsletterSubtitle}
              </p>
            </div>
            <form onSubmit={handleNewsletter} className="space-y-2.5">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <label className="flex-1">
                  <span className="sr-only">Email address for fare alerts</span>
                  <input
                    type="email"
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-4 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-700"
                  />
                </label>
                <button
                  type="submit"
                  disabled={newsletterState.status === 'submitting'}
                  className="h-12 rounded-xl bg-accent-500 hover:bg-accent-600 disabled:opacity-60 px-6 text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  {newsletterState.status === 'submitting' ? 'Saving…' : t.subscribe}
                </button>
              </div>
              {newsletterState.message && (
                <p
                  className={`text-xs font-medium ${
                    newsletterState.status === 'ok'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {newsletterState.message}
                </p>
              )}
            </form>
          </div>
        </div>
      </section>
    </main>
  );
}
