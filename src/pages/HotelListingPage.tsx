import {
  Car,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Heart,
  List,
  Map as MapIcon,
  Search,
  Star,
  Waves,
  Wifi,
  Wind,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { MediaCardArt } from '../components/MediaCardArt.tsx';
import { FilterPanel } from '../components/results/FilterPanel.tsx';
import { LeafletHotelMap } from '../components/results/LeafletHotelMap.tsx';
import { PaginationBar } from '../components/results/PaginationBar.tsx';
import { Rating } from '../components/results/Rating.tsx';
import { ResultCard } from '../components/results/ResultCard.tsx';
import { HotelCardSkeleton } from '../components/results/Skeleton.tsx';
import { SortBar } from '../components/results/SortBar.tsx';
import { useDebouncedValue } from '../hooks/useDebouncedValue.ts';
import { api } from '../services/api.ts';
import { useTravelStore } from '../store/useTravelStore.ts';
import type { Hotel } from '../types/travel.ts';
import { formatMoney } from '../utils/pricing.ts';

const AMENITY_OPTIONS = [
  { id: 'Wi-Fi', label: 'Free Wi-Fi', icon: Wifi },
  { id: 'Pool', label: 'Pool', icon: Waves },
  { id: 'Breakfast', label: 'Breakfast', icon: Coffee },
  { id: 'Parking', label: 'Parking', icon: Car },
  { id: 'AC', label: 'Air Conditioning', icon: Wind },
];

function HotelImageSlider({ hotel }: { hotel: Hotel }) {
  const slides = hotel.gallery && hotel.gallery.length > 0 ? hotel.gallery : [hotel.imageUrl || ''];
  const [idx, setIdx] = useState(0);
  const currentSrc = slides[idx] || undefined;

  return (
    <div className="relative aspect-[4/3] sm:aspect-auto sm:h-full sm:min-h-[212px] overflow-hidden bg-slate-100 dark:bg-slate-800">
      <MediaCardArt
        imageUrl={currentSrc}
        alt={`${hotel.name} photo ${idx + 1}`}
        theme={hotel.accentTheme}
        label={hotel.city}
      />
      {slides.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous hotel photo"
            onClick={(e) => {
              e.preventDefault();
              setIdx((i) => (i - 1 + slides.length) % slides.length);
            }}
            className="absolute left-2 top-1/2 -translate-y-1/2 h-7 w-7 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Next hotel photo"
            onClick={(e) => {
              e.preventDefault();
              setIdx((i) => (i + 1) % slides.length);
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1">
            {slides.map((_, sIdx) => (
              <span
                key={sIdx}
                className={`h-1.5 w-1.5 rounded-full ${sIdx === idx ? 'bg-white' : 'bg-white/45'}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default function HotelListingPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { currency, wishlistIds, toggleWishlist } = useTravelStore();

  const city = params.get('city') || '';
  const checkIn = params.get('checkIn') || '';
  const checkOut = params.get('checkOut') || '';
  const guests = params.get('guests') || '2';

  const [cityInput, setCityInput] = useState(city);
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const [maxPriceLimit, setMaxPriceLimit] = useState(20000);
  const [maxPrice, setMaxPrice] = useState(20000);
  const debouncedMaxPrice = useDebouncedValue(maxPrice, 220);
  const [minStars, setMinStars] = useState(0);
  const [minRating, setMinRating] = useState(0);
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [locality, setLocality] = useState('');
  const [freeCancelOnly, setFreeCancelOnly] = useState(false);
  const [payAtHotelOnly, setPayAtHotelOnly] = useState(false);
  const [sort, setSort] = useState('popularity');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [localities, setLocalities] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    document.title = `Hotels in ${city || 'India'} – Safarsetu`;
    setCityInput(city);
  }, [city]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getHotels({
        city,
        locality,
        stars: minStars || undefined,
        minRating: minRating || undefined,
        maxPrice: debouncedMaxPrice < maxPriceLimit ? debouncedMaxPrice : undefined,
        amenities: selectedAmenities,
        freeCancel: freeCancelOnly,
        payAtHotel: payAtHotelOnly,
        sort,
        page: viewMode === 'map' ? 1 : page,
        pageSize: viewMode === 'map' ? 30 : 8,
      })
      .then((res) => {
        if (!active) return;
        setHotels(res.items);
        setTotal(res.total);
        setTotalPages(res.totalPages);
        setLocalities(res.facets.localities);
        if (res.facets.maxPrice > maxPriceLimit) {
          setMaxPriceLimit(res.facets.maxPrice);
          setMaxPrice(res.facets.maxPrice);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load hotels.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    city,
    locality,
    minStars,
    minRating,
    debouncedMaxPrice,
    maxPriceLimit,
    selectedAmenities,
    freeCancelOnly,
    payAtHotelOnly,
    sort,
    page,
    viewMode,
  ]);

  const activeFilterCount =
    (minStars > 0 ? 1 : 0) +
    (minRating > 0 ? 1 : 0) +
    selectedAmenities.length +
    (locality ? 1 : 0) +
    (freeCancelOnly ? 1 : 0) +
    (payAtHotelOnly ? 1 : 0) +
    (maxPrice < maxPriceLimit ? 1 : 0);

  const resetFilters = () => {
    setMinStars(0);
    setMinRating(0);
    setSelectedAmenities([]);
    setLocality('');
    setFreeCancelOnly(false);
    setPayAtHotelOnly(false);
    setMaxPrice(maxPriceLimit);
    setPage(1);
  };

  const handleCitySearch = (e: React.FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams(params);
    if (cityInput.trim()) next.set('city', cityInput.trim());
    else next.delete('city');
    setParams(next);
    setLocality('');
    setPage(1);
  };

  const toggleAmenity = (id: string) => {
    setPage(1);
    setSelectedAmenities((prev) =>
      prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id],
    );
  };

  return (
    <main className="mx-auto max-w-[1280px] px-4 sm:px-6 py-6 sm:py-8 min-h-[75vh]">
      {/* Header Search Strip */}
      <section className="rounded-2xl bg-[#0B3B70] text-white p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold">
            {city ? `Stays in ${city}` : 'Verified Hotels & Heritage Stays'}
          </h1>
          <p className="text-xs sm:text-sm text-sky-100/90 mt-0.5">
            {checkIn && checkOut ? `${checkIn} to ${checkOut}` : 'Flexible dates'} · {guests} guests
          </p>
        </div>
        <form onSubmit={handleCitySearch} className="flex items-center gap-2 w-full md:w-auto">
          <label className="relative flex-1 md:w-64">
            <span className="sr-only">Search city or locality</span>
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={cityInput}
              onChange={(e) => setCityInput(e.target.value)}
              placeholder="Goa, Jaipur, Kochi…"
              className="w-full h-10 rounded-xl bg-white text-slate-900 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
            />
          </label>
          <button
            type="submit"
            className="h-10 rounded-xl bg-accent-500 hover:bg-accent-600 px-4 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
          >
            Search
          </button>
        </form>
      </section>

      <div className="mt-6 flex flex-col lg:flex-row gap-6 items-start">
        <FilterPanel
          title="Filter hotels"
          activeCount={activeFilterCount}
          onReset={resetFilters}
          mobileOpen={mobileFilterOpen}
          onMobileClose={() => setMobileFilterOpen(false)}
          onMobileOpen={() => setMobileFilterOpen(true)}
        >
          {/* Price slider */}
          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-100">
              <span>Max per night</span>
              <span className="font-mono tabular-nums">{formatMoney(maxPrice, currency)}</span>
            </div>
            <input
              type="range"
              min={2500}
              max={maxPriceLimit}
              step={500}
              value={maxPrice}
              onChange={(e) => {
                setMaxPrice(Number(e.target.value));
                setPage(1);
              }}
              className="mt-2.5 w-full accent-[#0B3B70] cursor-pointer"
            />
          </div>

          {/* Star rating */}
          <div>
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 mb-2">Star rating</div>
            <div className="flex gap-1.5">
              {[0, 3, 4, 5].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setMinStars(st);
                    setPage(1);
                  }}
                  className={`flex-1 rounded-lg border py-1.5 text-xs font-semibold cursor-pointer ${
                    minStars === st
                      ? 'border-brand-900 bg-brand-900 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {st === 0 ? 'Any' : `${st}★+`}
                </button>
              ))}
            </div>
          </div>

          {/* Guest rating */}
          <div>
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 mb-2">Guest rating</div>
            <div className="flex gap-1.5">
              {[
                { val: 0, label: 'Any' },
                { val: 4.0, label: '4.0+' },
                { val: 4.5, label: '4.5+' },
                { val: 4.8, label: '4.8+' },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => {
                    setMinRating(opt.val);
                    setPage(1);
                  }}
                  className={`flex-1 rounded-lg border py-1.5 text-xs font-semibold cursor-pointer ${
                    minRating === opt.val
                      ? 'border-brand-900 bg-brand-900 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Amenities */}
          <div>
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 mb-2">Amenities</div>
            <div className="space-y-2">
              {AMENITY_OPTIONS.map(({ id, label, icon: Icon }) => (
                <label key={id} className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedAmenities.includes(id)}
                    onChange={() => toggleAmenity(id)}
                    className="h-4 w-4 rounded accent-[#0B3B70]"
                  />
                  <Icon className="h-3.5 w-3.5 text-slate-400" />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Locality */}
          <div>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-100 mb-1.5">
              Locality
              <select
                value={locality}
                onChange={(e) => {
                  setLocality(e.target.value);
                  setPage(1);
                }}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E182B] px-2.5 py-2 text-xs font-normal text-slate-800 dark:text-slate-100"
              >
                <option value="">All localities</option>
                {localities.map((loc) => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </select>
            </label>
          </div>

          {/* Policies */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <label className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
              <span>Free cancellation</span>
              <input
                type="checkbox"
                checked={freeCancelOnly}
                onChange={(e) => {
                  setFreeCancelOnly(e.target.checked);
                  setPage(1);
                }}
                className="h-4 w-4 rounded accent-[#0B3B70]"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
              <span>Pay at hotel</span>
              <input
                type="checkbox"
                checked={payAtHotelOnly}
                onChange={(e) => {
                  setPayAtHotelOnly(e.target.checked);
                  setPage(1);
                }}
                className="h-4 w-4 rounded accent-[#0B3B70]"
              />
            </label>
          </div>
        </FilterPanel>

        <div className="flex-1 min-w-0 space-y-4">
          <SortBar
            totalCount={total}
            countLabel={total === 1 ? 'property found' : 'properties found'}
            value={sort}
            onChange={(val) => {
              setSort(val);
              setPage(1);
            }}
            options={[
              { value: 'popularity', label: 'Popularity' },
              { value: 'price_asc', label: 'Price Low–High' },
              { value: 'price_desc', label: 'Price High–Low' },
              { value: 'rating', label: 'Top Rated' },
            ]}
            rightSlot={
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    viewMode === 'list' ? 'bg-brand-900 text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  <span>List</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('map')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    viewMode === 'map' ? 'bg-brand-900 text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <MapIcon className="h-3.5 w-3.5" />
                  <span>Map</span>
                </button>
              </div>
            }
          />

          {error && (
            <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-5 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {loading ? (
            <div className="space-y-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <HotelCardSkeleton key={i} />
              ))}
            </div>
          ) : hotels.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-10 text-center">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                No hotels match these filters
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Try relaxing price, rating, or amenity filters.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 rounded-lg bg-brand-900 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          ) : viewMode === 'map' ? (
            <LeafletHotelMap
              hotels={hotels}
              heightClass="h-[580px]"
              onSelectHotel={(id) => navigate(`/hotels/${id}`)}
            />
          ) : (
            <div className="space-y-4">
              {hotels.map((hotel) => {
                const saved = wishlistIds.includes(hotel.id);
                const discountPct = Math.max(
                  0,
                  Math.round(((hotel.originalPriceInr - hotel.pricePerNightInr) / hotel.originalPriceInr) * 100),
                );
                return (
                  <ResultCard key={hotel.id} className="overflow-hidden group">
                    <div className="grid grid-cols-1 sm:grid-cols-[270px_1fr]">
                      <div className="relative">
                        <HotelImageSlider hotel={hotel} />
                        <button
                          type="button"
                          onClick={() => toggleWishlist(hotel.id)}
                          aria-label={saved ? `Remove ${hotel.name} from wishlist` : `Save ${hotel.name}`}
                          className="absolute right-3 top-3 h-8 w-8 rounded-full bg-white/90 text-slate-800 flex items-center justify-center cursor-pointer"
                        >
                          <Heart className={`h-4 w-4 ${saved ? 'fill-accent-500 text-accent-500' : ''}`} />
                        </button>
                      </div>

                      <div className="p-5 flex flex-col justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                                <span>{hotel.propertyType}</span>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-0.5 text-amber-500">
                                  {Array.from({ length: hotel.starRating }).map((_, idx) => (
                                    <Star key={idx} className="h-3 w-3 fill-amber-400" />
                                  ))}
                                </span>
                              </div>
                              <Link
                                to={`/hotels/${hotel.id}`}
                                className="mt-1 block font-display text-lg font-bold text-slate-900 dark:text-white hover:text-brand-800 dark:hover:text-sky-300"
                              >
                                {hotel.name}
                              </Link>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {hotel.locality}, {hotel.city}
                              </p>
                            </div>
                            <Rating value={hotel.guestRating} reviewCount={hotel.reviewCount} showLabel />
                          </div>

                          <p className="mt-3 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                            {hotel.description}
                          </p>

                          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                            {hotel.amenities.slice(0, 4).map((am, idx) => (
                              <span key={am}>
                                {idx > 0 && <span className="mr-3 text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>}
                                {am}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-end justify-between gap-3">
                          <div className="text-xs text-emerald-700 dark:text-emerald-400 font-medium space-x-2">
                            {hotel.freeCancellation && <span>Free cancellation</span>}
                            {hotel.payAtHotel && <span>· Pay at hotel</span>}
                          </div>

                          <div className="flex items-end gap-4">
                            <div className="text-right">
                              <div className="text-[11px] text-slate-400 tabular-nums">
                                <span className="line-through mr-1.5">
                                  {formatMoney(hotel.originalPriceInr, currency)}
                                </span>
                                {discountPct > 0 && (
                                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                    {discountPct}% off
                                  </span>
                                )}
                              </div>
                              <div className="font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                                {formatMoney(hotel.pricePerNightInr, currency)}
                                <span className="text-xs font-normal text-slate-500"> / night</span>
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                + taxes &amp; fees
                              </div>
                            </div>

                            <Link
                              to={`/hotels/${hotel.id}`}
                              className="rounded-xl bg-accent-500 hover:bg-accent-600 px-4 py-2.5 text-xs font-bold text-white whitespace-nowrap"
                            >
                              Select Room
                            </Link>
                          </div>
                        </div>
                      </div>
                    </div>
                  </ResultCard>
                );
              })}
            </div>
          )}

          {viewMode === 'list' && (
            <PaginationBar page={page} totalPages={totalPages} onPageChange={setPage} />
          )}
        </div>
      </div>
    </main>
  );
}
