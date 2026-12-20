import { ArrowLeft, Heart, Search, Ticket } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../services/api.ts';
import { useTravelStore } from '../store/useTravelStore.ts';
import type { BookingRecord } from '../types/booking.ts';
import { formatPaise } from '../utils/priceEngine.ts';

export default function MyTripsPage() {
  const { currency, wishlistIds, recentSearches, toggleWishlist, clearRecentSearches } = useTravelStore();
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(false);

  useEffect(() => {
    let ids: string[] = [];
    try {
      const raw = localStorage.getItem('safarsetu-booking-ids');
      ids = raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      ids = [];
    }
    if (!ids.length) return;
    let active = true;
    setLoadingBookings(true);
    Promise.allSettled(ids.map((id) => api.getBookingById(id)))
      .then((results) => {
        if (!active) return;
        const found: BookingRecord[] = [];
        for (const r of results) {
          if (r.status === 'fulfilled') found.push(r.value.booking);
        }
        setBookings(found);
      })
      .finally(() => {
        if (active) setLoadingBookings(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="mx-auto max-w-[1000px] px-4 sm:px-6 py-10 min-h-[70vh]">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-900 dark:text-sky-300 hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Home
      </Link>

      <h1 className="mt-4 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
        My Trips &amp; Saved List
      </h1>
      <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
        View your active bookings, download PDF e-tickets, or revisit recent searches and wishlisted stays.
      </p>

      <section className="mt-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-6">
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
          <Ticket className="h-4 w-4 text-brand-900 dark:text-sky-300" />
          My Bookings ({bookings.length})
        </h2>
        {loadingBookings ? (
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Loading your bookings…</p>
        ) : bookings.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
            No live bookings found in this session yet. Complete a flight, hotel, or holiday checkout to view your e-ticket here.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {bookings.map((bk) => (
              <li key={bk.id}>
                <Link
                  to={`/booking/${bk.id}/confirmation`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 px-4 py-3 transition-colors"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {bk.snapshot.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold">{bk.pnr}</span> · {bk.snapshot.travelDate} · {bk.travellers.length} traveller{bk.travellers.length > 1 ? 's' : ''}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatPaise(bk.pricing.totalPayablePaise, currency)}
                    </div>
                    <div className={`text-[11px] font-semibold ${bk.status === 'CONFIRMED' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                      {bk.status}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <Search className="h-4 w-4 text-brand-900 dark:text-sky-300" />
              Recent searches
            </h2>
            {recentSearches.length > 0 && (
              <button
                type="button"
                onClick={clearRecentSearches}
                className="text-xs font-medium text-slate-500 hover:text-rose-600 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          {recentSearches.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
              No searches yet. Run a flight, hotel, or holiday search from the home page.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {recentSearches.map((rs) => (
                <li key={rs.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/${rs.mode}?${rs.queryString}`)}
                    className="w-full text-left rounded-xl border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 px-3.5 py-2.5 transition-colors cursor-pointer"
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-white capitalize">
                      {rs.mode}: {rs.summary}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">{rs.subtitle}</div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-6">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
            <Heart className="h-4 w-4 text-accent-500" />
            Saved wishlist ({wishlistIds.length})
          </h2>
          {wishlistIds.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
              Tap the heart icon on any destination or holiday package to bookmark it here.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {wishlistIds.map((id) => (
                <li
                  key={id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 px-3.5 py-2.5 text-sm"
                >
                  <span className="font-mono text-xs text-slate-700 dark:text-slate-200">{id}</span>
                  <button
                    type="button"
                    onClick={() => toggleWishlist(id)}
                    className="text-xs font-medium text-rose-600 hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
