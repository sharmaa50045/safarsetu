import {
  AlertTriangle,
  ArrowLeft,
  CalendarPlus,
  CheckCircle2,
  Download,
  Loader2,
  Mail,
  MessageSquare,
  Share2,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../services/api.ts';
import { useTravelStore } from '../store/useTravelStore.ts';
import type { BookingRecord, CancellationPreview } from '../types/booking.ts';
import { formatPaise, generateIcsCalendarContent } from '../utils/priceEngine.ts';

function statusMeta(status: BookingRecord['status']): { label: string; className: string } {
  switch (status) {
    case 'CONFIRMED':
      return {
        label: 'Confirmed',
        className: 'text-emerald-700 dark:text-emerald-400',
      };
    case 'REFUNDED':
      return {
        label: 'Cancelled & Refunded',
        className: 'text-amber-700 dark:text-amber-400',
      };
    case 'CANCELLED':
      return {
        label: 'Cancelled',
        className: 'text-rose-700 dark:text-rose-400',
      };
    case 'FAILED':
      return {
        label: 'Payment Failed',
        className: 'text-rose-700 dark:text-rose-400',
      };
    default:
      return {
        label: 'Pending',
        className: 'text-amber-700 dark:text-amber-400',
      };
  }
}

export default function BookingConfirmationPage() {
  const { id } = useParams();
  const { currency, showToast, setAuthModalOpen } = useTravelStore();

  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [refundPreview, setRefundPreview] = useState<CancellationPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [qrUrl, setQrUrl] = useState('');

  // Cancellation modal state
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [cancelReason, setCancelReason] = useState('Change of travel plans');
  const [modalPreview, setModalPreview] = useState<CancellationPreview | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getBookingById(id)
      .then((res) => {
        if (!active) return;
        setBooking(res.booking);
        setRefundPreview(res.refundPreview);
        document.title = `Booking ${res.booking.pnr} – Safarsetu`;
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Booking could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!booking) return;
    const payload = JSON.stringify({
      pnr: booking.pnr,
      id: booking.id,
      status: booking.status,
      date: booking.snapshot.travelDate,
      title: booking.snapshot.title,
    });
    QRCode.toDataURL(payload, { width: 168, margin: 1 })
      .then((url) => setQrUrl(url))
      .catch(() => setQrUrl(''));
  }, [booking]);

  const handleAddToCalendar = () => {
    if (!booking) return;
    const ics = generateIcsCalendarContent({
      title: `Safarsetu ${booking.type.toUpperCase()}: ${booking.snapshot.title} (${booking.pnr})`,
      description: `Booking Reference: ${booking.id} | PNR: ${booking.pnr} | ${booking.snapshot.subtitle} | Contact: ${booking.contact.email}`,
      location: booking.snapshot.to || booking.snapshot.subtitle,
      startDateIso: booking.snapshot.travelDate,
      endDateIso: booking.snapshot.returnDate || booking.snapshot.travelDate,
    });
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Safarsetu-${booking.pnr}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Calendar invite (.ics) downloaded.');
  };

  const handleShare = async () => {
    if (!booking) return;
    const shareText = `My Safarsetu ${booking.type} booking (${booking.pnr}): ${booking.snapshot.title} on ${booking.snapshot.travelDate}`;
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: `Safarsetu Booking ${booking.pnr}`, text: shareText, url: shareUrl });
        return;
      } catch {
        // user cancelled share dialog or unavailable
      }
    }
    try {
      await navigator.clipboard.writeText(`${shareText} — ${shareUrl}`);
      showToast('Trip details copied to clipboard.');
    } catch {
      showToast('Could not copy trip link. Copy the URL from your address bar.');
    }
  };

  const openCancelModal = async () => {
    if (!booking) return;
    setCancelError(null);
    setCancelModalOpen(true);
    setCancelLoading(true);
    try {
      const res = await api.cancelBooking(booking.id, { preview: true });
      setModalPreview(res.preview || refundPreview);
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : 'Unable to fetch refund quote.');
    } finally {
      setCancelLoading(false);
    }
  };

  const confirmCancelBooking = async () => {
    if (!booking) return;
    setCancelError(null);
    setCancelLoading(true);
    try {
      const res = await api.cancelBooking(booking.id, { preview: false, reason: cancelReason });
      if (res.booking) setBooking(res.booking);
      if (res.preview) setRefundPreview(res.preview);
      setCancelModalOpen(false);
      showToast(
        res.booking?.status === 'REFUNDED'
          ? `Booking cancelled. Refund of ${formatPaise(res.booking.cancellation?.refundAmountPaise || 0, currency)} initiated.`
          : 'Booking cancelled.',
      );
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : 'Cancellation failed.');
    } finally {
      setCancelLoading(false);
    }
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-[1040px] px-4 sm:px-6 py-12 space-y-5 animate-pulse">
        <div className="h-10 w-60 rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-56 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-44 rounded-2xl bg-slate-200 dark:bg-slate-800" />
      </main>
    );
  }

  if (error || !booking) {
    return (
      <main className="mx-auto max-w-[780px] px-4 sm:px-6 py-16 text-center">
        <XCircle className="h-10 w-10 mx-auto text-rose-500" />
        <h1 className="mt-3 font-display text-2xl font-bold text-slate-900 dark:text-white">
          {error || 'Booking not found'}
        </h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          In-memory demo bookings reset whenever the server restarts. You can start a new booking anytime.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            to="/my-trips"
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-5 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100"
          >
            My Trips
          </Link>
          <Link
            to="/"
            className="rounded-xl bg-brand-900 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Search Trips
          </Link>
        </div>
      </main>
    );
  }

  const meta = statusMeta(booking.status);
  const canDownloadTicket =
    booking.status === 'CONFIRMED' || booking.status === 'REFUNDED' || booking.status === 'CANCELLED';
  const canCancel = booking.status === 'CONFIRMED' || booking.status === 'PENDING';

  return (
    <main className="mx-auto max-w-[1040px] px-4 sm:px-6 py-6 sm:py-10 min-h-[75vh]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/my-trips"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-900 dark:text-sky-300 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Go to My Trips
        </Link>
        <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
          Ref: {booking.id}
        </span>
      </div>

      {/* Hero status banner */}
      <section className="mt-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className={`inline-flex items-center gap-1.5 text-sm font-bold ${meta.className}`}>
              {booking.status === 'CONFIRMED' ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <AlertTriangle className="h-5 w-5" />
              )}
              <span>{meta.label}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              {booking.status === 'CONFIRMED'
                ? 'Your booking is confirmed'
                : booking.status === 'REFUNDED'
                  ? 'Booking cancelled — refund initiated'
                  : 'Booking summary'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {booking.snapshot.title} · {booking.snapshot.travelDate}
              {booking.snapshot.returnDate ? ` to ${booking.snapshot.returnDate}` : ''}
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>
                PNR:{' '}
                <strong className="font-mono text-sm text-slate-900 dark:text-white">
                  {booking.pnr}
                </strong>
              </span>
              {booking.payment?.reference && (
                <span>
                  Payment Ref:{' '}
                  <strong className="font-mono text-slate-700 dark:text-slate-200">
                    {booking.payment.reference}
                  </strong>
                </span>
              )}
              {booking.payment?.maskedDetail && <span>{booking.payment.maskedDetail}</span>}
            </div>
          </div>

          {qrUrl && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-2.5 self-start md:self-auto text-center shrink-0">
              <img src={qrUrl} alt={`Boarding QR for ${booking.pnr}`} className="h-28 w-28 mx-auto" />
              <div className="mt-1 font-mono text-[10px] font-semibold text-slate-600">
                {booking.pnr}
              </div>
            </div>
          )}
        </div>

        {/* Action buttons */}
        <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
          {canDownloadTicket && (
            <a
              href={api.getTicketPdfUrl(booking.id)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-brand-900 hover:bg-brand-800 text-white px-4 py-2.5 text-xs font-bold"
            >
              <Download className="h-4 w-4" />
              Download PDF E-Ticket
            </a>
          )}
          <button
            type="button"
            onClick={handleAddToCalendar}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            <CalendarPlus className="h-4 w-4" />
            Add to Calendar (.ics)
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            <Share2 className="h-4 w-4" />
            Share Trip
          </button>
          {canCancel && (
            <button
              type="button"
              onClick={openCancelModal}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/30 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-400 cursor-pointer ml-auto"
            >
              Cancel Booking
            </button>
          )}
        </div>

        {/* Notifications record */}
        {booking.notificationsSent && (
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-emerald-600" />
              E-ticket email logged for {booking.notificationsSent.emailTo}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MessageSquare className="h-3.5 w-3.5 text-emerald-600" />
              SMS alert logged for {booking.notificationsSent.smsTo}
            </span>
          </div>
        )}

        {/* Cancellation receipt */}
        {booking.cancellation && (
          <div className="mt-5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-4 text-xs text-amber-900 dark:text-amber-200 space-y-1">
            <div className="font-bold">Cancellation Summary</div>
            <div>
              Refund initiated:{' '}
              <strong className="font-mono">
                {formatPaise(booking.cancellation.refundAmountPaise, currency)}
              </strong>{' '}
              · Fee deducted:{' '}
              <span className="font-mono">
                {formatPaise(booking.cancellation.cancellationFeePaise, currency)}
              </span>
            </div>
            <div>Reason: {booking.cancellation.reason}</div>
          </div>
        )}
      </section>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-start">
        {/* Left details */}
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-6">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Itinerary summary
            </h2>
            <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Trip / Service</dt>
                <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                  {booking.snapshot.subtitle}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Travel date</dt>
                <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white tabular-nums">
                  {booking.snapshot.travelDate}
                  {booking.snapshot.departureTime ? ` · ${booking.snapshot.departureTime}` : ''}
                  {booking.snapshot.arrivalTime ? ` → ${booking.snapshot.arrivalTime}` : ''}
                </dd>
              </div>
              {booking.snapshot.roomName && (
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Room &amp; meal plan</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                    {booking.snapshot.roomName} · {booking.snapshot.mealPlan} ({booking.snapshot.nights} nights)
                  </dd>
                </div>
              )}
              {booking.snapshot.baggageSummary && (
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Baggage allowance</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                    {booking.snapshot.baggageSummary}
                  </dd>
                </div>
              )}
              {booking.seats.length > 0 && (
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Selected seats</dt>
                  <dd className="mt-0.5 font-mono font-bold text-slate-900 dark:text-white">
                    {booking.seats.join(', ')}
                  </dd>
                </div>
              )}
              <div className="sm:col-span-2">
                <dt className="text-slate-500 dark:text-slate-400">Policies</dt>
                <dd className="mt-0.5 text-slate-700 dark:text-slate-300">
                  {booking.snapshot.policiesSummary}
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-6">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Travellers ({booking.travellers.length})
            </h2>
            <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {booking.travellers.map((tr) => (
                <li key={tr.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {tr.title} {tr.firstName} {tr.lastName}
                    </span>
                    <span className="ml-2 text-slate-500 capitalize">
                      {tr.type} · {tr.gender} · {tr.nationality}
                    </span>
                  </div>
                  <div className="font-mono text-slate-500 dark:text-slate-400">
                    DOB: {tr.dateOfBirth}
                    {tr.passportNumber ? ` · Passport: ${tr.passportNumber}` : ''}
                  </div>
                </li>
              ))}
            </ul>
            {booking.gstDetails && (
              <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                GST Invoice: <strong>{booking.gstDetails.companyName || 'Business Traveller'}</strong> ·{' '}
                <span className="font-mono">{booking.gstDetails.gstNumber}</span>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-6">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              What&apos;s next
            </h2>
            <ol className="mt-3 space-y-2.5 text-xs text-slate-600 dark:text-slate-300 list-decimal list-inside">
              <li>Download your PDF e-ticket or save it on your phone before heading out.</li>
              <li>
                {booking.type === 'flight'
                  ? 'Web check-in opens 48 hours before departure; carry a valid photo ID (or passport for international sectors).'
                  : booking.type === 'hotel'
                    ? 'Present this voucher and a government-issued photo ID at the hotel reception desk.'
                    : 'Our holiday concierge shares driver and check-in contacts 24 hours before day 1.'}
              </li>
              <li>Need changes or cancellation? Manage your booking anytime from My Trips.</li>
            </ol>
          </section>
        </div>

        {/* Right fare receipt & guest signup prompt */}
        <aside className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-5">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Payment summary
            </h2>
            <dl className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              <div className="flex justify-between">
                <dt>Base fare</dt>
                <dd className="font-mono">{formatPaise(booking.pricing.baseFarePaise, currency)}</dd>
              </div>
              {booking.pricing.fareTypeDiscountPaise > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <dt>Fare discount</dt>
                  <dd className="font-mono">-{formatPaise(booking.pricing.fareTypeDiscountPaise, currency)}</dd>
                </div>
              )}
              {booking.pricing.addOnsPaise > 0 && (
                <div className="flex justify-between">
                  <dt>Add-ons &amp; seats</dt>
                  <dd className="font-mono">{formatPaise(booking.pricing.addOnsPaise, currency)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt>Taxes &amp; GST</dt>
                <dd className="font-mono">{formatPaise(booking.pricing.taxesPaise, currency)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Convenience fee</dt>
                <dd className="font-mono">{formatPaise(booking.pricing.convenienceFeePaise, currency)}</dd>
              </div>
              {booking.pricing.couponDiscountPaise > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <dt>Coupon ({booking.pricing.couponCode})</dt>
                  <dd className="font-mono">-{formatPaise(booking.pricing.couponDiscountPaise, currency)}</dd>
                </div>
              )}
              {booking.pricing.walletRedeemedPaise > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <dt>Wallet redeemed</dt>
                  <dd className="font-mono">-{formatPaise(booking.pricing.walletRedeemedPaise, currency)}</dd>
                </div>
              )}
              <div className="flex justify-between pt-2.5 border-t border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white">
                <dt>Total paid</dt>
                <dd className="font-mono">{formatPaise(booking.pricing.totalPayablePaise, currency)}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-5 space-y-3">
            <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
              <UserPlus className="h-4 w-4 text-brand-900 dark:text-sky-300" />
              Save traveller details for faster checkout
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Booked as a guest using {booking.contact.email}. Create an account to access bookings, GST invoices, and wallet rewards across devices.
            </p>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="w-full rounded-xl border border-brand-900 dark:border-sky-400 py-2 text-xs font-bold text-brand-900 dark:text-sky-300 hover:bg-brand-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Create Account / Sign In
            </button>
          </div>
        </aside>
      </div>

      {/* Cancellation & Refund Preview Modal */}
      {cancelModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cancel booking confirmation"
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101B31] p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Cancel booking {booking.pnr}?
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setCancelModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {cancelLoading && !modalPreview ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Calculating refund preview…
              </div>
            ) : modalPreview ? (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 p-4 space-y-2 text-xs tabular-nums">
                <p className="text-slate-600 dark:text-slate-300">{modalPreview.reason}</p>
                <div className="flex justify-between pt-1">
                  <span>Total paid</span>
                  <span className="font-mono font-semibold">{formatPaise(modalPreview.totalPaidPaise, currency)}</span>
                </div>
                <div className="flex justify-between text-rose-600 dark:text-rose-400">
                  <span>Cancellation fee</span>
                  <span className="font-mono">-{formatPaise(modalPreview.cancellationFeePaise, currency)}</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Non-refundable convenience fee</span>
                  <span className="font-mono">-{formatPaise(modalPreview.convenienceFeeNonRefundablePaise, currency)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                  <span>Estimated refund</span>
                  <span className="font-mono">{formatPaise(modalPreview.refundAmountPaise, currency)}</span>
                </div>
                <div className="text-[11px] text-slate-500">{modalPreview.refundEta}</div>
              </div>
            ) : null}

            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Reason for cancellation
              <select
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="Change of travel plans">Change of travel plans</option>
                <option value="Found a better alternative">Found a better alternative</option>
                <option value="Schedule conflict">Schedule conflict</option>
                <option value="Medical or personal emergency">Medical or personal emergency</option>
              </select>
            </label>

            {cancelError && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{cancelError}</p>
            )}

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setCancelModalOpen(false)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Keep Booking
              </button>
              <button
                type="button"
                disabled={cancelLoading}
                onClick={confirmCancelBooking}
                className="rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                {cancelLoading ? 'Cancelling…' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
