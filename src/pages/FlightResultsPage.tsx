import {
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  Luggage,
  Plane,
  Search,
  ShieldCheck,
  Utensils,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FareDatePicker } from '../components/FareDatePicker.tsx';
import { LocationAutocomplete } from '../components/LocationAutocomplete.tsx';
import { FilterPanel } from '../components/results/FilterPanel.tsx';
import { PaginationBar } from '../components/results/PaginationBar.tsx';
import { ResultCard } from '../components/results/ResultCard.tsx';
import { FlightCardSkeleton } from '../components/results/Skeleton.tsx';
import { SortBar } from '../components/results/SortBar.tsx';
import { useDebouncedValue } from '../hooks/useDebouncedValue.ts';
import { api } from '../services/api.ts';
import { useTravelStore } from '../store/useTravelStore.ts';
import type { CabinClass, FareCalendarDay, FareType, Flight } from '../types/travel.ts';
import { calculateFlightPrice, formatMoney } from '../utils/pricing.ts';
import { formatDuration, type TimeSlot } from '../utils/search.ts';

const AIRLINE_COLORS: Record<string, string> = {
  '6E': 'bg-[#0B3B70] text-white',
  AI: 'bg-[#991B1B] text-white',
  QP: 'bg-[#C2410C] text-white',
  SG: 'bg-[#B91C1C] text-white',
  IX: 'bg-[#9A3412] text-white',
  EK: 'bg-[#7F1D1D] text-white',
  SQ: 'bg-[#1E3A8A] text-white',
};

const TIME_SLOTS: { id: TimeSlot; label: string; sub: string }[] = [
  { id: 'morning', label: 'Morning', sub: '05–12' },
  { id: 'afternoon', label: 'Afternoon', sub: '12–17' },
  { id: 'evening', label: 'Evening', sub: '17–21' },
  { id: 'night', label: 'Night', sub: '21–05' },
];

function addDaysIso(baseIso: string, delta: number): string {
  const dt = new Date(`${baseIso}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return baseIso;
  dt.setDate(dt.getDate() + delta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export default function FlightResultsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { currency } = useTravelStore();

  const from = (params.get('from') || '').toUpperCase();
  const to = (params.get('to') || '').toUpperCase();
  const defaultDate = addDaysIso(new Date().toISOString().slice(0, 10), 7);
  const date = params.get('date') || defaultDate;
  const tripType = params.get('tripType') || 'one-way';
  const cabin = (params.get('cabin') || 'economy') as CabinClass;
  const fareType = (params.get('fareType') || 'regular') as FareType;
  const adults = Math.max(1, Number(params.get('adults') || 1));
  const children = Math.max(0, Number(params.get('children') || 0));
  const infants = Math.max(0, Number(params.get('infants') || 0));

  const [modifyOpen, setModifyOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState(from || 'DEL');
  const [draftTo, setDraftTo] = useState(to || 'BOM');
  const [draftDate, setDraftDate] = useState(date);
  const [draftCabin, setDraftCabin] = useState<CabinClass>(cabin);
  const [draftAdults, setDraftAdults] = useState(adults);

  // Filters
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [maxPriceLimit, setMaxPriceLimit] = useState(25000);
  const [maxPrice, setMaxPrice] = useState(25000);
  const debouncedMaxPrice = useDebouncedValue(maxPrice, 220);
  const [selectedStops, setSelectedStops] = useState<number[]>([]);
  const [selectedAirlines, setSelectedAirlines] = useState<string[]>([]);
  const [depSlot, setDepSlot] = useState<TimeSlot>('all');
  const [arrSlot, setArrSlot] = useState<TimeSlot>('all');
  const [refundableOnly, setRefundableOnly] = useState(false);
  const [sort, setSort] = useState('price_asc');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [airlinesList, setAirlinesList] = useState<string[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [fareDays, setFareDays] = useState<FareCalendarDay[]>([]);

  useEffect(() => {
    document.title = `Flights ${from || 'India'} to ${to || 'Anywhere'} – Safarsetu`;
  }, [from, to]);

  useEffect(() => {
    const month = date.slice(0, 7);
    api
      .getFareCalendar(from || 'DEL', to || 'BOM', month)
      .then((res) => {
        const idx = res.days.findIndex((d) => d.date === date);
        const start = Math.max(0, (idx >= 0 ? idx : 3) - 3);
        const slice = res.days.slice(start, start + 7);
        setFareDays(slice);
      })
      .catch(() => setFareDays([]));
  }, [from, to, date]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getFlights({
        from,
        to,
        stops: selectedStops.length ? selectedStops.join(',') : undefined,
        airline: selectedAirlines.length ? selectedAirlines.join(',') : undefined,
        maxPrice: debouncedMaxPrice < maxPriceLimit ? debouncedMaxPrice : undefined,
        depSlot,
        arrSlot,
        refundable: refundableOnly,
        sort,
        page,
        pageSize: 8,
      })
      .then((res) => {
        if (!active) return;
        setFlights(res.items);
        setTotal(res.total);
        setTotalPages(res.totalPages);
        setAirlinesList(res.facets.airlines);
        if (res.facets.maxPrice > maxPriceLimit) {
          setMaxPriceLimit(res.facets.maxPrice);
          setMaxPrice(res.facets.maxPrice);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to fetch flights.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    from,
    to,
    selectedStops,
    selectedAirlines,
    debouncedMaxPrice,
    maxPriceLimit,
    depSlot,
    arrSlot,
    refundableOnly,
    sort,
    page,
  ]);

  const cheapestFareInStrip = useMemo(
    () => (fareDays.length ? Math.min(...fareDays.map((d) => d.fareInr)) : 0),
    [fareDays],
  );

  const activeFilterCount =
    (selectedStops.length > 0 ? 1 : 0) +
    selectedAirlines.length +
    (depSlot !== 'all' ? 1 : 0) +
    (arrSlot !== 'all' ? 1 : 0) +
    (refundableOnly ? 1 : 0) +
    (maxPrice < maxPriceLimit ? 1 : 0);

  const resetFilters = () => {
    setSelectedStops([]);
    setSelectedAirlines([]);
    setDepSlot('all');
    setArrSlot('all');
    setRefundableOnly(false);
    setMaxPrice(maxPriceLimit);
    setPage(1);
  };

  const applyModifySearch = (e: React.FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams(params);
    next.set('from', draftFrom);
    next.set('to', draftTo);
    next.set('date', draftDate);
    next.set('cabin', draftCabin);
    next.set('adults', String(draftAdults));
    setParams(next);
    setModifyOpen(false);
    setPage(1);
  };

  const toggleStop = (stop: number) => {
    setPage(1);
    setSelectedStops((prev) =>
      prev.includes(stop) ? prev.filter((s) => s !== stop) : [...prev, stop],
    );
  };

  const toggleAirline = (name: string) => {
    setPage(1);
    setSelectedAirlines((prev) =>
      prev.includes(name) ? prev.filter((a) => a !== name) : [...prev, name],
    );
  };

  const travellerLabel = `${adults + children + infants} Traveller${adults + children + infants > 1 ? 's' : ''}`;

  return (
    <main className="mx-auto max-w-[1280px] px-4 sm:px-6 py-6 sm:py-8 min-h-[75vh]">
      {/* Summary Bar */}
      <section className="rounded-2xl bg-[#0B3B70] text-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <h1 className="font-display text-lg sm:text-xl font-bold flex items-center gap-2">
              <span className="font-mono">{from || 'ALL'}</span>
              <span className="text-sky-300">→</span>
              <span className="font-mono">{to || 'ALL'}</span>
            </h1>
            <span className="text-xs sm:text-sm text-sky-100/90">
              {date} · {travellerLabel} · <span className="capitalize">{cabin.replace('-', ' ')}</span> ·{' '}
              <span className="capitalize">{fareType}</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            {(from || to) && (
              <button
                type="button"
                onClick={() => {
                  const next = new URLSearchParams(params);
                  next.delete('from');
                  next.delete('to');
                  setParams(next);
                  setPage(1);
                }}
                className="rounded-lg border border-white/25 hover:bg-white/10 px-3 py-2 text-xs font-medium cursor-pointer"
              >
                All routes
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setDraftFrom(from || 'DEL');
                setDraftTo(to || 'BOM');
                setDraftDate(date);
                setDraftCabin(cabin);
                setDraftAdults(adults);
                setModifyOpen((o) => !o);
              }}
              className="rounded-lg bg-accent-500 hover:bg-accent-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              {modifyOpen ? 'Close' : 'Modify Search'}
            </button>
          </div>
        </div>

        {modifyOpen && (
          <form
            onSubmit={applyModifySearch}
            className="mt-4 pt-4 border-t border-white/15 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_auto_1fr_1fr_0.8fr_auto] items-center text-slate-900"
          >
            <LocationAutocomplete label="From" value={draftFrom} onChange={setDraftFrom} mode="flights" useCodeValue compact />
            <button
              type="button"
              aria-label="Swap route"
              onClick={() => {
                const tmp = draftFrom;
                setDraftFrom(draftTo);
                setDraftTo(tmp);
              }}
              className="hidden lg:inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>
            <LocationAutocomplete label="To" value={draftTo} onChange={setDraftTo} mode="flights" useCodeValue compact />
            <FareDatePicker label="Date" value={draftDate} onChange={setDraftDate} fromCode={draftFrom} toCode={draftTo} />
            <label className="block rounded-xl bg-white dark:bg-[#0E182B] px-3 py-2">
              <span className="block text-[11px] text-slate-500">Adults &amp; Class</span>
              <div className="flex items-center gap-2 mt-0.5">
                <select
                  aria-label="Adults"
                  value={draftAdults}
                  onChange={(e) => setDraftAdults(Number(e.target.value))}
                  className="bg-transparent text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n} className="text-slate-900">{n}A</option>
                  ))}
                </select>
                <select
                  aria-label="Cabin class"
                  value={draftCabin}
                  onChange={(e) => setDraftCabin(e.target.value as CabinClass)}
                  className="bg-transparent text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
                >
                  <option value="economy" className="text-slate-900">Economy</option>
                  <option value="premium-economy" className="text-slate-900">Premium</option>
                  <option value="business" className="text-slate-900">Business</option>
                  <option value="first" className="text-slate-900">First</option>
                </select>
              </div>
            </label>
            <button
              type="submit"
              className="h-12 rounded-xl bg-accent-500 hover:bg-accent-600 px-5 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
              Update
            </button>
          </form>
        )}
      </section>

      {/* 7-Day Fare Calendar Strip */}
      {fareDays.length > 0 && (
        <section aria-label="7-day fare calendar" className="mt-4 flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {fareDays.map((day) => {
            const isSelected = day.date === date;
            const isCheapest = day.fareInr === cheapestFareInStrip;
            const dObj = new Date(`${day.date}T00:00:00`);
            const label = dObj.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
            return (
              <button
                key={day.date}
                type="button"
                onClick={() => {
                  const next = new URLSearchParams(params);
                  next.set('date', day.date);
                  setParams(next);
                }}
                className={`min-w-[126px] flex-1 rounded-xl border px-3 py-2.5 text-center transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-brand-900 bg-brand-900 text-white'
                    : isCheapest
                      ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/30 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] text-slate-800 dark:text-slate-100 hover:border-brand-600/50'
                }`}
              >
                <div className={`text-[11px] font-medium ${isSelected ? 'text-sky-100' : 'text-slate-500 dark:text-slate-400'}`}>
                  {label}
                </div>
                <div className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${!isSelected && isCheapest ? 'text-emerald-700 dark:text-emerald-400' : ''}`}>
                  {formatMoney(day.fareInr, currency)}
                </div>
                {isCheapest && (
                  <div className={`text-[10px] font-medium ${isSelected ? 'text-emerald-200' : 'text-emerald-700 dark:text-emerald-400'}`}>
                    Lowest
                  </div>
                )}
              </button>
            );
          })}
        </section>
      )}

      {/* Main Content */}
      <div className="mt-6 flex flex-col lg:flex-row gap-6 items-start">
        <FilterPanel
          title="Filter flights"
          activeCount={activeFilterCount}
          onReset={resetFilters}
          mobileOpen={mobileFilterOpen}
          onMobileClose={() => setMobileFilterOpen(false)}
          onMobileOpen={() => setMobileFilterOpen(true)}
        >
          {/* Price range */}
          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-100">
              <span>Max base fare</span>
              <span className="font-mono tabular-nums">{formatMoney(maxPrice, currency)}</span>
            </div>
            <input
              type="range"
              min={2000}
              max={maxPriceLimit}
              step={250}
              value={maxPrice}
              onChange={(e) => {
                setMaxPrice(Number(e.target.value));
                setPage(1);
              }}
              className="mt-2.5 w-full accent-[#0B3B70] cursor-pointer"
            />
          </div>

          {/* Stops */}
          <div>
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 mb-2">Stops</div>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { val: 0, label: 'Non-stop' },
                { val: 1, label: '1 Stop' },
                { val: 2, label: '2+ Stops' },
              ].map((opt) => {
                const active = selectedStops.includes(opt.val);
                return (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => toggleStop(opt.val)}
                    className={`rounded-lg border py-2 text-[11px] font-semibold cursor-pointer transition-colors ${
                      active
                        ? 'border-brand-900 bg-brand-900 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Airlines */}
          <div>
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 mb-2">Airlines</div>
            <div className="space-y-2">
              {airlinesList.map((airline) => (
                <label key={airline} className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedAirlines.includes(airline)}
                    onChange={() => toggleAirline(airline)}
                    className="h-4 w-4 rounded accent-[#0B3B70]"
                  />
                  <span>{airline}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Departure Slot */}
          <div>
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 mb-2">Departure time</div>
            <div className="grid grid-cols-2 gap-1.5">
              {TIME_SLOTS.map((slot) => (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => {
                    setDepSlot((prev) => (prev === slot.id ? 'all' : slot.id));
                    setPage(1);
                  }}
                  className={`rounded-lg border px-2 py-2 text-left text-[11px] cursor-pointer ${
                    depSlot === slot.id
                      ? 'border-brand-900 bg-brand-50 text-brand-900 font-semibold dark:bg-brand-900/40 dark:text-white dark:border-sky-400'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <div>{slot.label}</div>
                  <div className="font-mono text-[10px] opacity-75">{slot.sub}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Arrival Slot */}
          <div>
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 mb-2">Arrival time</div>
            <div className="grid grid-cols-2 gap-1.5">
              {TIME_SLOTS.map((slot) => (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => {
                    setArrSlot((prev) => (prev === slot.id ? 'all' : slot.id));
                    setPage(1);
                  }}
                  className={`rounded-lg border px-2 py-2 text-left text-[11px] cursor-pointer ${
                    arrSlot === slot.id
                      ? 'border-brand-900 bg-brand-50 text-brand-900 font-semibold dark:bg-brand-900/40 dark:text-white dark:border-sky-400'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <div>{slot.label}</div>
                  <div className="font-mono text-[10px] opacity-75">{slot.sub}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Refundable */}
          <label className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
            <span>Refundable fares only</span>
            <input
              type="checkbox"
              checked={refundableOnly}
              onChange={(e) => {
                setRefundableOnly(e.target.checked);
                setPage(1);
              }}
              className="h-4 w-4 rounded accent-[#0B3B70]"
            />
          </label>
        </FilterPanel>

        <div className="flex-1 min-w-0 space-y-4">
          <SortBar
            totalCount={total}
            countLabel={total === 1 ? 'flight available' : 'flights available'}
            value={sort}
            onChange={(val) => {
              setSort(val);
              setPage(1);
            }}
            options={[
              { value: 'price_asc', label: 'Cheapest' },
              { value: 'duration', label: 'Fastest' },
              { value: 'departure', label: 'Earliest' },
            ]}
          />

          {error && (
            <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-5 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <FlightCardSkeleton key={i} />
              ))}
            </div>
          ) : flights.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-10 text-center">
              <Plane className="h-8 w-8 mx-auto text-slate-400" />
              <h2 className="mt-3 font-display text-lg font-bold text-slate-900 dark:text-white">
                No flights found
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                No flights matched your active filters or selected sector. Reset filters or view all seeded routes.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-lg bg-brand-900 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  Reset filters
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = new URLSearchParams();
                    setParams(next);
                  }}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Show all routes
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {flights.map((flight) => {
                const expanded = expandedId === flight.id;
                const price = calculateFlightPrice({
                  baseFarePerAdultInr: flight.basePriceInr,
                  travellers: { adults, children, infants },
                  cabinClass: cabin,
                  fareType,
                  roundTrip: tripType === 'round-trip',
                });
                const badgeClass = AIRLINE_COLORS[flight.airlineCode] || 'bg-slate-800 text-white';

                return (
                  <ResultCard key={flight.id} className="overflow-hidden">
                    <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      {/* Airline */}
                      <div className="flex items-center gap-3 md:w-[180px] shrink-0">
                        <div className={`h-10 w-10 rounded-xl font-mono text-xs font-bold flex items-center justify-center shrink-0 ${badgeClass}`}>
                          {flight.airlineCode}
                        </div>
                        <div className="min-w-0">
                          <div className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                            {flight.airline}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {flight.flightNumber} · {flight.aircraft}
                          </div>
                        </div>
                      </div>

                      {/* Schedule */}
                      <div className="flex-1 flex items-center gap-4 sm:gap-6">
                        <div>
                          <div className="font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                            {flight.departureTime}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                            {flight.fromCode}
                          </div>
                        </div>

                        <div className="flex-1 text-center min-w-[100px]">
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatDuration(flight.durationMinutes)}
                          </div>
                          <div className="relative my-1 h-[2px] w-full bg-slate-200 dark:bg-slate-700">
                            <span className="absolute right-0 -top-[3px] h-2 w-2 rounded-full bg-brand-900 dark:bg-sky-300" />
                          </div>
                          <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            {flight.stops === 0
                              ? 'Non-stop'
                              : `${flight.stops} stop${flight.stops > 1 ? 's' : ''}${flight.stopCity ? ` · ${flight.stopCity}` : ''}`}
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                            {flight.arrivalTime}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                            {flight.toCode}
                          </div>
                        </div>
                      </div>

                      {/* Price & CTA */}
                      <div className="flex items-center justify-between md:justify-end gap-4 md:w-[210px] shrink-0 pt-3 md:pt-0 border-t md:border-t-0 border-slate-100 dark:border-slate-800">
                        <div className="md:text-right">
                          <div className="font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                            {formatMoney(price.totalInr, currency)}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            incl. taxes · {flight.seatsLeft} seats left
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const qs = new URLSearchParams({
                              type: 'flight',
                              itemId: flight.id,
                              date,
                              cabin,
                              fareType,
                              adults: String(adults),
                              children: String(children),
                            });
                            if (tripType === 'round-trip') {
                              qs.set('returnDate', addDaysIso(date, 4));
                            }
                            navigate(`/book?${qs.toString()}`);
                          }}
                          className="rounded-xl bg-accent-500 hover:bg-accent-600 px-4 py-2.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                        >
                          Book Now
                        </button>
                      </div>
                    </div>

                    <div className="px-5 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300">
                        <span>{flight.refundable ? 'Refundable' : 'Non-refundable'}</span>
                        <span aria-hidden="true">·</span>
                        <span>Cabin {flight.cabinBaggageKg}kg</span>
                        <span aria-hidden="true">·</span>
                        <span>Check-in {flight.checkInBaggageKg}kg</span>
                        {flight.mealIncluded && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Meal included</span>
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => setExpandedId(expanded ? null : flight.id)}
                        className="inline-flex items-center gap-1 font-semibold text-brand-900 dark:text-sky-300 hover:underline cursor-pointer"
                      >
                        <span>Flight Details</span>
                        {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      </button>
                    </div>

                    {expanded && (
                      <div className="px-5 py-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 gap-5 sm:grid-cols-3 text-xs">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                            <Luggage className="h-3.5 w-3.5 text-brand-900 dark:text-sky-300" />
                            Baggage &amp; Cabin
                          </div>
                          <ul className="mt-2 space-y-1 text-slate-600 dark:text-slate-300">
                            <li>Cabin: {flight.cabinBaggageKg} kg (1 bag)</li>
                            <li>Check-in: {flight.checkInBaggageKg} kg per adult</li>
                            <li className="inline-flex items-center gap-1">
                              <Utensils className="h-3 w-3" />
                              {flight.mealIncluded ? 'Complimentary meal served' : 'Meals available for pre-book'}
                            </li>
                          </ul>
                        </div>

                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                            <ShieldCheck className="h-3.5 w-3.5 text-brand-900 dark:text-sky-300" />
                            Fare Rules &amp; Layovers
                          </div>
                          <ul className="mt-2 space-y-1 text-slate-600 dark:text-slate-300">
                            <li>
                              Cancellation: {flight.refundable ? 'Fee ₹1,500 up to 24h before departure' : 'Only airport taxes refundable'}
                            </li>
                            <li>Date change: ₹2,200 + fare difference</li>
                            <li>
                              Layover: {flight.stops === 0 ? 'Direct non-stop flight' : `Via ${flight.stopCity || 'hub airport'}`}
                            </li>
                          </ul>
                        </div>

                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">
                            Price breakup ({travellerLabel})
                          </div>
                          <dl className="mt-2 space-y-1 text-slate-600 dark:text-slate-300 tabular-nums">
                            <div className="flex justify-between">
                              <dt>Base fare</dt>
                              <dd>{formatMoney(price.baseFareInr, currency)}</dd>
                            </div>
                            {price.fareTypeDiscountInr > 0 && (
                              <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                                <dt className="capitalize">{fareType} discount</dt>
                                <dd>-{formatMoney(price.fareTypeDiscountInr, currency)}</dd>
                              </div>
                            )}
                            <div className="flex justify-between">
                              <dt>Taxes &amp; convenience fee</dt>
                              <dd>{formatMoney(price.taxesAndFeesInr, currency)}</dd>
                            </div>
                            <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white">
                              <dt>Total</dt>
                              <dd>{formatMoney(price.totalInr, currency)}</dd>
                            </div>
                          </dl>
                        </div>
                      </div>
                    )}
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
