import {
  CalendarClock,
  CheckCircle2,
  Download,
  ExternalLink,
  Plane,
  Building2,
  Palmtree,
  RefreshCcw,
  Search,
  Star,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../services/api.ts';
import { authApi } from '../../services/authApi.ts';
import { useTravelStore } from '../../store/useTravelStore.ts';
import type { BookingRecord, BookingType } from '../../types/booking.ts';
import { formatPaise } from '../../utils/priceEngine.ts';

type TabFilter = 'upcoming' | 'completed' | 'cancelled';

const CANCEL_REASONS = [
  'Change in travel plans',
  'Found a better fare',
  'Schedule conflict',
  'Health or personal emergency',
  'Other',
];

const STATUS_STYLE: Record<string, string> = {
  CONFIRMED: 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-950/40',
  PENDING: 'text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/40',
  CANCELLED: 'text-rose-700 bg-rose-50 dark:text-rose-300 dark:bg-rose-950/40',
  FAILED: 'text-rose-700 bg-rose-50 dark:text-rose-300 dark:bg-rose-950/40',
};

function TypeIcon({ type }: { type: BookingType }) {
  if (type === 'hotel') return <Building2 className="h-4 w-4 text-brand-700 dark:text-brand-300" />;
  if (type === 'package') return <Palmtree className="h-4 w-4 text-teal-600 dark:text-teal-400" />;
  return <Plane className="h-4 w-4 text-brand-700 dark:text-brand-300" />;
}

export function BookingsSection() {
  const { currency, showToast } = useTravelStore();
  const navigate = useNavigate();

  const [tab, setTab] = useState<TabFilter>('upcoming');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<BookingRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Cancel modal state
  const [cancelTarget, setCancelTarget] = useState<BookingRecord | null>(null);
  const [cancelReason, setCancelReason] = useState(CANCEL_REASONS[0]);
  const [cancelLoading, setCancelLoading] = useState(false);

  // Modify modal state
  const [modifyTarget, setModifyTarget] = useState<BookingRecord | null>(null);
  const [modifyDate, setModifyDate] = useState('');
  const [modifyNotes, setModifyNotes] = useState('');
  const [modifyLoading, setModifyLoading] = useState(false);

  // Review modal state
  const [reviewTarget, setReviewTarget] = useState<BookingRecord | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewLoading, setReviewLoading] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authApi.getMyBookings({
        tab,
        type: typeFilter === 'all' ? undefined : typeFilter,
        q: query.trim() || undefined,
        page,
        pageSize: 6,
      });
      setItems(res.items);
      setTotal(res.total);
      setTotalPages(Math.max(1, res.totalPages));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load bookings.');
    } finally {
      setLoading(false);
    }
  }, [tab, typeFilter, query, page]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setQuery(searchInput);
  };

  const handleRebook = (b: BookingRecord) => {
    const qs = new URLSearchParams({
      type: b.type,
      itemId: b.snapshot.itemId,
      date: new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10),
    });
    navigate(`/book?${qs.toString()}`);
  };

  const handleCancelConfirm = async () => {
    if (!cancelTarget) return;
    setCancelLoading(true);
    try {
      await api.cancelBooking(cancelTarget.id, { reason: cancelReason });
      showToast(`Booking ${cancelTarget.pnr} cancelled.`);
      setCancelTarget(null);
      loadBookings();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cancellation failed.');
    } finally {
      setCancelLoading(false);
    }
  };

  const handleModifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modifyTarget || !modifyDate) return;
    setModifyLoading(true);
    try {
      const res = await authApi.requestBookingModify(modifyTarget.id, modifyDate, modifyNotes);
      showToast(res.message || 'Date change request submitted.');
      setModifyTarget(null);
      setModifyNotes('');
      loadBookings();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Modification request failed.');
    } finally {
      setModifyLoading(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget || reviewTitle.trim().length < 2 || reviewComment.trim().length < 5) {
      showToast('Please add a title and brief review comment.');
      return;
    }
    setReviewLoading(true);
    try {
      const res = await authApi.submitReview({
        itemType: reviewTarget.type,
        itemId: reviewTarget.snapshot.itemId,
        bookingId: reviewTarget.id,
        rating: reviewRating,
        title: reviewTitle.trim(),
        comment: reviewComment.trim(),
      });
      showToast(res.message || 'Review submitted! +50 reward points added.');
      setReviewTarget(null);
      setReviewTitle('');
      setReviewComment('');
      setReviewRating(5);
      loadBookings();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to submit review.');
    } finally {
      setReviewLoading(false);
    }
  };

  const refundPreviewPaise = cancelTarget
    ? Math.round(cancelTarget.pricing.totalPayablePaise * (cancelTarget.snapshot.refundable ? 0.85 : 0.25))
    : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">My Bookings</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage upcoming journeys, download tickets, modify dates, or share trip reviews.
          </p>
        </div>
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
          {total} {total === 1 ? 'booking' : 'bookings'}
        </span>
      </div>

      {/* Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div role="tablist" aria-label="Booking status tabs" className="flex items-center gap-1">
          {(['upcoming', 'completed', 'cancelled'] as TabFilter[]).map((key) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setTab(key);
                  setPage(1);
                }}
                className={`relative px-3.5 py-2 text-sm font-medium capitalize rounded-lg transition-colors cursor-pointer ${
                  active
                    ? 'bg-brand-900 text-white dark:bg-accent-500'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {key}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <select
            aria-label="Filter by booking type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1B30] px-3 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <option value="all">All types</option>
            <option value="flight">Flights</option>
            <option value="hotel">Hotels</option>
            <option value="package">Holiday Packages</option>
          </select>

          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search booking ID or PNR"
              className="h-9 w-full sm:w-52 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1B30] pl-8 pr-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-700/30"
            />
          </form>
        </div>
      </div>

      {/* States */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-4 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/20 p-6 text-center space-y-3">
          <p className="text-sm font-medium text-rose-700 dark:text-rose-300">{error}</p>
          <button
            type="button"
            onClick={loadBookings}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-900 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <RefreshCcw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-10 text-center space-y-3">
          <CalendarClock className="h-8 w-8 mx-auto text-slate-400" />
          <div className="text-sm font-semibold text-slate-900 dark:text-white">
            No {tab} bookings found
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            {query || typeFilter !== 'all'
              ? 'Try clearing your search or selecting a different travel type.'
              : 'Bookings made while signed in—or linked guest trips using your verified email/mobile—appear here.'}
          </p>
          <div className="pt-1">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-900 hover:bg-brand-800 dark:bg-accent-500 text-white px-4 py-2 text-xs font-semibold"
            >
              Plan a Trip
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((b) => {
            const statusClass = STATUS_STYLE[b.status] || 'text-slate-700 bg-slate-100';
            const canCancel = b.status === 'CONFIRMED' && tab === 'upcoming';
            const canModify = b.status === 'CONFIRMED' && tab === 'upcoming';
            const canReview = b.status === 'CONFIRMED' && !b.reviewSubmitted && tab === 'completed';

            return (
              <div
                key={b.id}
                className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-4 sm:p-5 transition-colors hover:border-slate-300 dark:hover:border-slate-700"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800">
                      <TypeIcon type={b.type} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {b.snapshot.title}
                        </h3>
                        <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${statusClass}`}>
                          {b.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{b.snapshot.subtitle}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                        <span className="font-mono tabular-nums">ID: {b.id}</span>
                        {b.pnr && <span className="font-mono tabular-nums">PNR: {b.pnr}</span>}
                        <span className="tabular-nums">Travel: {b.snapshot.travelDate}</span>
                        <span>{b.travellers.length} traveller{b.travellers.length === 1 ? '' : 's'}</span>
                      </div>
                      {b.modifyRequest && (
                        <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300">
                          <CalendarClock className="h-3.5 w-3.5" />
                          Date change requested for <span className="font-mono">{b.modifyRequest.requestedDate}</span> ({b.modifyRequest.status})
                        </div>
                      )}
                      {b.reviewSubmitted && (
                        <div className="mt-2 inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Review submitted
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="sm:text-right shrink-0">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Total paid</div>
                    <div className="font-display text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatPaise(b.pricing.totalPayablePaise, currency)}
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-2">
                  <Link
                    to={`/booking/${encodeURIComponent(b.id)}/confirmation`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> View Details
                  </Link>
                  <a
                    href={api.getTicketPdfUrl(b.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5" /> Download Ticket
                  </a>
                  {canModify && (
                    <button
                      type="button"
                      onClick={() => {
                        setModifyTarget(b);
                        setModifyDate(b.snapshot.travelDate);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <CalendarClock className="h-3.5 w-3.5" /> Modify
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRebook(b)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <RefreshCcw className="h-3.5 w-3.5" /> Rebook
                  </button>
                  {canReview && (
                    <button
                      type="button"
                      onClick={() => setReviewTarget(b)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-brand-900 text-white dark:bg-accent-500 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <Star className="h-3.5 w-3.5" /> Rate &amp; Review
                    </button>
                  )}
                  {canCancel && (
                    <button
                      type="button"
                      onClick={() => setCancelTarget(b)}
                      className="sm:ml-auto inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Cancel
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Cancel Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">Cancel Booking</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{cancelTarget.snapshot.title} ({cancelTarget.pnr})</p>
              </div>
              <button type="button" onClick={() => setCancelTarget(null)} aria-label="Close" className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Amount paid</span>
                <span className="font-semibold tabular-nums">{formatPaise(cancelTarget.pricing.totalPayablePaise, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Estimated refund</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{formatPaise(refundPreviewPaise, currency)}</span>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Reason for cancellation</label>
              <select
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm"
              >
                {CANCEL_REASONS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCancelTarget(null)} className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold cursor-pointer">
                Keep Booking
              </button>
              <button
                type="button"
                disabled={cancelLoading}
                onClick={handleCancelConfirm}
                className="rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {cancelLoading ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modify Date Modal */}
      {modifyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4">
          <form onSubmit={handleModifySubmit} className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">Request Date Change</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{modifyTarget.pnr} · Current date {modifyTarget.snapshot.travelDate}</p>
              </div>
              <button type="button" onClick={() => setModifyTarget(null)} aria-label="Close" className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Preferred new travel date</label>
              <input
                type="date"
                required
                value={modifyDate}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setModifyDate(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Notes (optional)</label>
              <textarea
                rows={3}
                value={modifyNotes}
                onChange={(e) => setModifyNotes(e.target.value)}
                placeholder="Any flexibility in time or room preferences..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] p-3 text-sm"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button type="button" onClick={() => setModifyTarget(null)} className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button
                type="submit"
                disabled={modifyLoading}
                className="rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-4 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {modifyLoading ? 'Submitting...' : 'Submit Request'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Review Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4">
          <form onSubmit={handleReviewSubmit} className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">Rate &amp; Review</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{reviewTarget.snapshot.title} · Earn 50 reward points</p>
              </div>
              <button type="button" onClick={() => setReviewTarget(null)} aria-label="Close" className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  aria-label={`Rate ${star} stars`}
                  onClick={() => setReviewRating(star)}
                  className="p-1 cursor-pointer"
                >
                  <Star
                    className={`h-6 w-6 ${
                      star <= reviewRating
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-300 dark:text-slate-600'
                    }`}
                  />
                </button>
              ))}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Headline</label>
              <input
                type="text"
                required
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                placeholder="Smooth journey and great hospitality"
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Your experience</label>
              <textarea
                rows={3}
                required
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share what stood out for fellow travellers..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] p-3 text-sm"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={() => setReviewTarget(null)} className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button
                type="submit"
                disabled={reviewLoading}
                className="rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-4 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {reviewLoading ? 'Posting...' : 'Submit Review'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
