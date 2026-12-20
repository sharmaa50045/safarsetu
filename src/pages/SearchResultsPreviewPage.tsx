import { ArrowLeft, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MediaCardArt } from '../components/MediaCardArt.tsx';
import { api } from '../services/api.ts';
import { useTravelStore } from '../store/useTravelStore.ts';
import type {
  BusRoute,
  CabOption,
  Flight,
  HolidayPackage,
  Hotel,
  TrainRoute,
  TravelMode,
} from '../types/travel.ts';
import { formatMoney } from '../utils/pricing.ts';
import { formatDuration } from '../utils/search.ts';

interface SearchResultsPreviewPageProps {
  mode: TravelMode;
}

export default function SearchResultsPreviewPage({ mode }: SearchResultsPreviewPageProps) {
  const [params] = useSearchParams();
  const { currency, showToast } = useTravelStore();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [packages, setPackages] = useState<HolidayPackage[]>([]);
  const [trains, setTrains] = useState<TrainRoute[]>([]);
  const [cabs, setCabs] = useState<CabOption[]>([]);
  const [buses, setBuses] = useState<BusRoute[]>([]);

  const from = params.get('from') || '';
  const to = params.get('to') || '';
  const city = params.get('city') || '';
  const destination = params.get('destination') || '';
  const duration = params.get('duration') || '';

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const load = async () => {
      try {
        if (mode === 'flights') {
          const res = await api.getFlights({ from, to });
          if (active) setFlights(res.items.length ? res.items : (await api.getFlights()).items);
        } else if (mode === 'hotels') {
          const res = await api.getHotels({ city });
          if (active) setHotels(res.items.length ? res.items : (await api.getHotels()).items);
        } else if (mode === 'holidays') {
          const res = await api.getPackages({ destination, duration });
          if (active) setPackages(res.items.length ? res.items : (await api.getPackages()).items);
        } else if (mode === 'trains') {
          const res = await api.getTrains({ from, to });
          if (active) setTrains(res.items.length ? res.items : (await api.getTrains()).items);
        } else if (mode === 'cabs') {
          const res = await api.getCabs();
          if (active) setCabs(res.items);
        } else if (mode === 'bus') {
          const res = await api.getBuses({ from, to });
          if (active) setBuses(res.items.length ? res.items : (await api.getBuses()).items);
        }
      } catch {
        if (active) setError('Unable to fetch seed inventory from the server.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [mode, from, to, city, destination, duration]);

  const titleMap: Record<TravelMode, string> = {
    flights: 'Flight Search Results',
    hotels: 'Hotel Listings',
    holidays: 'Holiday Packages',
    trains: 'Train Schedules',
    cabs: 'Outstation & Airport Cabs',
    bus: 'Intercity Buses',
  };

  return (
    <main className="mx-auto max-w-[1160px] px-4 sm:px-6 py-10 min-h-[70vh]">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-900 dark:text-sky-300 hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Home &amp; Search
      </Link>

      <div className="mt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {titleMap[mode]}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Live data served from Express seed inventory. Full filters, map view, detail pages &amp; sorting arrive in Phase 2.
          </p>
        </div>
        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
          {from || to ? `${from || 'Any'} → ${to || 'Any'}` : city || destination || 'Showing all'}
        </span>
      </div>

      {loading && (
        <div className="mt-6 space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
          ))}
        </div>
      )}

      {error && (
        <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 p-5 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {!loading && !error && mode === 'flights' && (
        <div className="mt-6 space-y-3">
          {flights.map((f) => (
            <article
              key={f.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {f.airline} · <span className="font-mono">{f.flightNumber}</span> · {f.aircraft}
                </div>
                <div className="mt-1.5 flex items-center gap-4 font-display text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  <span>{f.departureTime} <span className="font-mono text-xs font-normal text-slate-500">{f.fromCode}</span></span>
                  <span className="text-xs font-normal text-slate-500">
                    {formatDuration(f.durationMinutes)} · {f.stops === 0 ? 'Non-stop' : `${f.stops} stop`}
                  </span>
                  <span>{f.arrivalTime} <span className="font-mono text-xs font-normal text-slate-500">{f.toCode}</span></span>
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Cabin {f.cabinBaggageKg}kg · Check-in {f.checkInBaggageKg}kg · {f.refundable ? 'Refundable' : 'Non-refundable'}
                </div>
              </div>
              <div className="flex items-center justify-between md:flex-col md:items-end gap-2">
                <div className="font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatMoney(f.basePriceInr, currency)}
                </div>
                <button
                  type="button"
                  onClick={() => showToast('Full flight filters & booking flow start in Phase 2 & 3.')}
                  className="rounded-lg bg-accent-500 hover:bg-accent-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Book now
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {!loading && !error && mode === 'hotels' && (
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {hotels.map((h) => (
            <article key={h.id} className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] flex flex-col">
              <div className="aspect-[4/3] overflow-hidden">
                <MediaCardArt imageUrl={h.imageUrl} alt={h.name} theme={h.accentTheme} label={h.city} />
              </div>
              <div className="p-4 flex flex-1 flex-col justify-between">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {h.city} · {h.starRating}-star {h.propertyType}
                  </div>
                  <h2 className="mt-1 font-display text-base font-bold text-slate-900 dark:text-white">{h.name}</h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{h.locality}</p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="font-display text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatMoney(h.pricePerNightInr, currency)}
                    </span>
                    <span className="text-xs text-slate-500"> / night</span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {h.guestRating}
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {!loading && !error && mode === 'holidays' && (
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {packages.map((p) => (
            <article key={p.id} className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] flex flex-col">
              <div className="aspect-[4/3] overflow-hidden">
                <MediaCardArt imageUrl={p.imageUrl} alt={p.title} theme={p.accentTheme} label={`${p.nights}N/${p.days}D`} />
              </div>
              <div className="p-4 flex flex-1 flex-col justify-between">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {p.nights}N / {p.days}D · {p.region} · Best {p.bestSeason}
                  </div>
                  <h2 className="mt-1 font-display text-base font-bold text-slate-900 dark:text-white">{p.title}</h2>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">{p.highlights.join(' · ')}</p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <span className="font-display text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatMoney(p.startingPriceInr, currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => showToast('Detailed day-wise itinerary view arrives in Phase 2.')}
                    className="rounded-lg bg-brand-900 dark:bg-accent-500 px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    View itinerary
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {!loading && !error && mode === 'trains' && (
        <div className="mt-6 space-y-3">
          {trains.map((tr) => (
            <article key={tr.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-xs text-slate-500">{tr.trainNumber}</span>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">{tr.trainName}</h2>
                </div>
                <div className="text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                  {tr.departureTime} ({tr.fromCode}) → {tr.arrivalTime} ({tr.toCode}) · {formatDuration(tr.durationMinutes)}
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2.5">
                {tr.classes.map((c) => (
                  <div key={c.code} className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs">
                    <span className="font-mono font-bold text-brand-900 dark:text-sky-300">{c.code}</span>
                    <span className="mx-1.5 text-slate-400">·</span>
                    <span className="tabular-nums font-semibold">{formatMoney(c.fareInr, currency)}</span>
                    <span className="ml-2 text-emerald-700 dark:text-emerald-400">{c.availability}</span>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}

      {!loading && !error && mode === 'cabs' && (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cabs.map((c) => (
            <article key={c.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">{c.fuelType} · {c.seats} seats · {c.bags} bags</div>
              <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white">{c.vehicleType}</h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{c.modelExamples}</p>
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="font-display text-base font-bold tabular-nums text-slate-900 dark:text-white">
                  {formatMoney(c.baseRatePerKmInr, currency)}/km
                </span>
                <span className="text-slate-500 tabular-nums">Airport {formatMoney(c.airportBaseFareInr, currency)}</span>
              </div>
            </article>
          ))}
        </div>
      )}

      {!loading && !error && mode === 'bus' && (
        <div className="mt-6 space-y-3">
          {buses.map((b) => (
            <article key={b.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{b.busType}</div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">{b.operator}</h2>
                <div className="mt-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  {b.departureTime} {b.fromCity} → {b.arrivalTime} {b.toCity} · {formatDuration(b.durationMinutes)} · {b.seatsAvailable} seats left
                </div>
              </div>
              <div className="flex items-center gap-4">
                <span className="font-display text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                  {formatMoney(b.fareInr, currency)}
                </span>
                <button
                  type="button"
                  onClick={() => showToast('Seat selection arrives in Phase 2 & 3.')}
                  className="rounded-lg bg-accent-500 hover:bg-accent-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Select seats
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
