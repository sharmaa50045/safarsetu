import { ArrowRight, ChevronDown, Clock, MapPin, Plane } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { POPULAR_FLIGHT_ROUTES, POPULAR_HOTEL_CITIES, applyClientSeo } from '../utils/seo.ts';
import HotelDetailPage from './HotelDetailPage.tsx';
import NotFoundPage from './NotFoundPage.tsx';

export function FlightRouteLandingPage() {
  const { routeSlug } = useParams();
  const route = POPULAR_FLIGHT_ROUTES.find((r) => r.slug === routeSlug);
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  useEffect(() => {
    if (!route) return;
    applyClientSeo({
      title: `${route.fromCity} to ${route.toCity} Flights from ₹${route.avgFareInr.toLocaleString('en-IN')} | Safarsetu`,
      description: route.summary.slice(0, 158),
      canonicalPath: `/flights/${route.slug}`,
    });
  }, [route]);

  if (!route) return <NotFoundPage />;

  return (
    <main className="mx-auto max-w-[1040px] px-4 sm:px-6 py-10 space-y-8">
      <nav aria-label="Breadcrumb" className="text-xs text-slate-500">
        <Link to="/" className="hover:underline">Home</Link> / <Link to="/flights/search" className="hover:underline">Flights</Link> /{' '}
        <span className="font-semibold text-slate-800 dark:text-slate-200">{route.fromCity} to {route.toCity}</span>
      </nav>

      <header className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-accent-600 dark:text-accent-400">
            <Plane className="h-4 w-4" /> {route.fromCode} → {route.toCode}
          </div>
          <h1 className="font-display text-2xl sm:text-4xl font-bold text-slate-900 dark:text-white">
            {route.fromCity} to {route.toCity} Flights
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{route.summary}</p>
          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-medium text-slate-500">
            <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> Avg duration {route.durationLabel}</span>
            <span className="tabular-nums font-bold text-slate-900 dark:text-white">Starting @ ₹{route.avgFareInr.toLocaleString('en-IN')}</span>
          </div>
        </div>
        <Link
          to={`/flights/search?from=${route.fromCode}&to=${route.toCode}`}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-900 hover:bg-brand-800 dark:bg-accent-500 text-white px-6 py-3 text-sm font-semibold"
        >
          Search Live Fares <ArrowRight className="h-4 w-4" />
        </Link>
      </header>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Frequently Asked Questions</h2>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30]">
          {route.faqs.map((faq, idx) => (
            <div key={faq.q} className="p-4">
              <button
                type="button"
                onClick={() => setOpenIdx(openIdx === idx ? null : idx)}
                className="flex w-full items-center justify-between text-left text-sm font-semibold text-slate-900 dark:text-white cursor-pointer"
              >
                {faq.q}
                <ChevronDown className={`h-4 w-4 transition-transform ${openIdx === idx ? 'rotate-180' : ''}`} />
              </button>
              {openIdx === idx && <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{faq.a}</p>}
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Other Popular Routes</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {POPULAR_FLIGHT_ROUTES.filter((r) => r.slug !== route.slug).map((r) => (
            <Link
              key={r.slug}
              to={`/flights/${r.slug}`}
              className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-3.5 hover:border-brand-700 transition-colors"
            >
              <div className="text-xs font-bold text-slate-900 dark:text-white">{r.fromCity} → {r.toCity}</div>
              <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">From ₹{r.avgFareInr.toLocaleString('en-IN')}</div>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}

export function HotelCityLandingPage() {
  const { citySlug } = useParams();
  const city = POPULAR_HOTEL_CITIES.find((c) => c.slug === citySlug);

  useEffect(() => {
    if (!city) return;
    applyClientSeo({
      title: `${city.headline} | Safarsetu`,
      description: city.description.slice(0, 158),
      canonicalPath: `/hotels/${city.slug}`,
    });
  }, [city]);

  if (!city) return <HotelDetailPage />;

  return (
    <main className="mx-auto max-w-[1040px] px-4 sm:px-6 py-10 space-y-8">
      <nav aria-label="Breadcrumb" className="text-xs text-slate-500">
        <Link to="/" className="hover:underline">Home</Link> / <Link to="/hotels/search" className="hover:underline">Hotels</Link> /{' '}
        <span className="font-semibold text-slate-800 dark:text-slate-200">{city.city}</span>
      </nav>

      <header className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-600 dark:text-accent-400">
            <MapPin className="h-4 w-4" /> {city.city}, India
          </div>
          <h1 className="font-display text-2xl sm:text-4xl font-bold text-slate-900 dark:text-white">{city.headline}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{city.description}</p>
        </div>
        <Link
          to={`/hotels/search?city=${encodeURIComponent(city.city)}`}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-900 hover:bg-brand-800 dark:bg-accent-500 text-white px-6 py-3 text-sm font-semibold"
        >
          Browse {city.city} Stays <ArrowRight className="h-4 w-4" />
        </Link>
      </header>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Explore More Destinations</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {POPULAR_HOTEL_CITIES.filter((c) => c.slug !== city.slug).map((c) => (
            <Link
              key={c.slug}
              to={`/hotels/${c.slug}`}
              className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-3.5 hover:border-brand-700 transition-colors"
            >
              <div className="text-xs font-bold text-slate-900 dark:text-white">Hotels in {c.city}</div>
              <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{c.headline}</div>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
