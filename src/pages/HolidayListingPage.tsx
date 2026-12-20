import { Heart, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MediaCardArt } from '../components/MediaCardArt.tsx';
import { FilterPanel } from '../components/results/FilterPanel.tsx';
import { PaginationBar } from '../components/results/PaginationBar.tsx';
import { Rating } from '../components/results/Rating.tsx';
import { ResultCard } from '../components/results/ResultCard.tsx';
import { PackageCardSkeleton } from '../components/results/Skeleton.tsx';
import { SortBar } from '../components/results/SortBar.tsx';
import { useDebouncedValue } from '../hooks/useDebouncedValue.ts';
import { api } from '../services/api.ts';
import { useTravelStore } from '../store/useTravelStore.ts';
import type { HolidayPackage } from '../types/travel.ts';
import { formatMoney } from '../utils/pricing.ts';

const THEMES = ['all', 'Honeymoon', 'Family', 'Adventure', 'Heritage', 'Wellness'] as const;

export default function HolidayListingPage() {
  const [params, setParams] = useSearchParams();
  const { currency, wishlistIds, toggleWishlist } = useTravelStore();

  const initialDest = params.get('destination') || '';
  const initialDuration = params.get('duration') || 'any';

  const [destInput, setDestInput] = useState(initialDest);
  const debouncedDest = useDebouncedValue(destInput, 220);
  const [region, setRegion] = useState('all');
  const [theme, setTheme] = useState('all');
  const [duration, setDuration] = useState(initialDuration);
  const [maxPriceLimit, setMaxPriceLimit] = useState(65000);
  const [maxPrice, setMaxPrice] = useState(65000);
  const debouncedMaxPrice = useDebouncedValue(maxPrice, 220);
  const [sort, setSort] = useState('popular');
  const [page, setPage] = useState(1);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [packages, setPackages] = useState<HolidayPackage[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    document.title = 'Holiday Packages Across India & Abroad – Safarsetu';
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getPackages({
        destination: debouncedDest,
        region,
        duration,
        theme,
        maxPrice: debouncedMaxPrice < maxPriceLimit ? debouncedMaxPrice : undefined,
        sort,
        page,
        pageSize: 6,
      })
      .then((res) => {
        if (!active) return;
        setPackages(res.items);
        setTotal(res.total);
        setTotalPages(res.totalPages);
        if (res.facets.maxPrice > maxPriceLimit) {
          setMaxPriceLimit(res.facets.maxPrice);
          setMaxPrice(res.facets.maxPrice);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load packages.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedDest, region, duration, theme, debouncedMaxPrice, maxPriceLimit, sort, page]);

  const activeFilterCount =
    (destInput ? 1 : 0) +
    (region !== 'all' ? 1 : 0) +
    (theme !== 'all' ? 1 : 0) +
    (duration !== 'any' ? 1 : 0) +
    (maxPrice < maxPriceLimit ? 1 : 0);

  const resetFilters = () => {
    setDestInput('');
    setRegion('all');
    setTheme('all');
    setDuration('any');
    setMaxPrice(maxPriceLimit);
    setParams(new URLSearchParams());
    setPage(1);
  };

  return (
    <main className="mx-auto max-w-[1280px] px-4 sm:px-6 py-6 sm:py-8 min-h-[75vh]">
      <section className="rounded-2xl bg-[#0B3B70] text-white p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold">Curated Holiday Packages</h1>
          <p className="mt-1 text-xs sm:text-sm text-sky-100/90">
            Day-wise itineraries with verified stays, private transfers, and flexible booking enquiries.
          </p>
        </div>
        <label className="relative w-full md:w-72">
          <span className="sr-only">Filter destination</span>
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={destInput}
            onChange={(e) => {
              setDestInput(e.target.value);
              setPage(1);
            }}
            placeholder="Kerala, Ladakh, Bali…"
            className="w-full h-10 rounded-xl bg-white text-slate-900 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
          />
        </label>
      </section>

      <div className="mt-6 flex flex-col lg:flex-row gap-6 items-start">
        <FilterPanel
          title="Filter packages"
          activeCount={activeFilterCount}
          onReset={resetFilters}
          mobileOpen={mobileFilterOpen}
          onMobileClose={() => setMobileFilterOpen(false)}
          onMobileOpen={() => setMobileFilterOpen(true)}
        >
          {/* Budget */}
          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-100">
              <span>Max budget / person</span>
              <span className="font-mono tabular-nums">{formatMoney(maxPrice, currency)}</span>
            </div>
            <input
              type="range"
              min={12000}
              max={maxPriceLimit}
              step={2000}
              value={maxPrice}
              onChange={(e) => {
                setMaxPrice(Number(e.target.value));
                setPage(1);
              }}
              className="mt-2.5 w-full accent-[#0B3B70] cursor-pointer"
            />
          </div>

          {/* Region */}
          <div>
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 mb-2">Region</div>
            <div className="grid grid-cols-3 gap-1.5">
              {['all', 'Domestic', 'International'].map((reg) => (
                <button
                  key={reg}
                  type="button"
                  onClick={() => {
                    setRegion(reg);
                    setPage(1);
                  }}
                  className={`rounded-lg border py-1.5 text-[11px] font-semibold cursor-pointer ${
                    region === reg
                      ? 'border-brand-900 bg-brand-900 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {reg === 'all' ? 'All' : reg}
                </button>
              ))}
            </div>
          </div>

          {/* Duration */}
          <div>
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 mb-2">Duration</div>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: 'any', label: 'Any' },
                { id: 'short', label: '3–4 Nights' },
                { id: 'medium', label: '5–6 Nights' },
                { id: 'long', label: '7+ Nights' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setDuration(opt.id);
                    setPage(1);
                  }}
                  className={`rounded-lg border py-1.5 text-xs font-medium cursor-pointer ${
                    duration === opt.id
                      ? 'border-brand-900 bg-brand-50 text-brand-900 font-semibold dark:bg-brand-900/40 dark:text-white dark:border-sky-400'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Theme */}
          <div>
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 mb-2">Theme</div>
            <div className="space-y-1.5">
              {THEMES.map((th) => (
                <button
                  key={th}
                  type="button"
                  onClick={() => {
                    setTheme(th);
                    setPage(1);
                  }}
                  className={`w-full text-left rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    theme === th
                      ? 'bg-brand-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {th === 'all' ? 'All Themes' : th}
                </button>
              ))}
            </div>
          </div>
        </FilterPanel>

        <div className="flex-1 min-w-0 space-y-4">
          <SortBar
            totalCount={total}
            countLabel={total === 1 ? 'package available' : 'packages available'}
            value={sort}
            onChange={(val) => {
              setSort(val);
              setPage(1);
            }}
            options={[
              { value: 'popular', label: 'Popular' },
              { value: 'price_asc', label: 'Price Low–High' },
              { value: 'price_desc', label: 'Price High–Low' },
              { value: 'rating', label: 'Top Rated' },
            ]}
          />

          {error && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 p-5 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <PackageCardSkeleton key={i} />
              ))}
            </div>
          ) : packages.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-10 text-center">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                No holiday packages match these filters
              </h2>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 rounded-lg bg-brand-900 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {packages.map((pkg) => {
                const saved = wishlistIds.includes(pkg.id);
                return (
                  <ResultCard key={pkg.id} className="overflow-hidden flex flex-col group">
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
                        className="absolute right-3 top-3 h-8 w-8 rounded-full bg-white/90 text-slate-800 flex items-center justify-center cursor-pointer"
                      >
                        <Heart className={`h-4 w-4 ${saved ? 'fill-accent-500 text-accent-500' : ''}`} />
                      </button>
                    </div>
                    <div className="p-5 flex flex-1 flex-col">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>{pkg.nights}N/{pkg.days}D · {pkg.theme || pkg.region}</span>
                        <Rating value={pkg.rating} />
                      </div>
                      <Link
                        to={`/holidays/${pkg.id}`}
                        className="mt-2 font-display text-base font-bold leading-snug text-slate-900 dark:text-white hover:text-brand-800 dark:hover:text-sky-300"
                      >
                        {pkg.title}
                      </Link>
                      <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {pkg.highlights.join(' · ')}
                      </p>
                      <div className="mt-auto pt-4 flex items-end justify-between gap-2 border-t border-slate-100 dark:border-slate-800">
                        <div>
                          <span className="block text-[11px] text-slate-400 line-through tabular-nums">
                            {formatMoney(pkg.originalPriceInr, currency)}
                          </span>
                          <span className="font-display text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                            {formatMoney(pkg.startingPriceInr, currency)}
                          </span>
                          <span className="text-[11px] text-slate-500"> / person</span>
                        </div>
                        <Link
                          to={`/holidays/${pkg.id}`}
                          className="rounded-lg bg-accent-500 hover:bg-accent-600 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
                        >
                          View Itinerary
                        </Link>
                      </div>
                    </div>
                  </ResultCard>
                );
              })}
            </div>
          )}

          <PaginationBar page={page} totalPages={totalPages} onPageChange={setPage} />
        </div>
      </div>
    </main>
  );
}
