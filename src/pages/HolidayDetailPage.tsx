import { ArrowLeft, Check, ChevronDown, ChevronUp, Star, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MediaCardArt } from '../components/MediaCardArt.tsx';
import { Rating } from '../components/results/Rating.tsx';
import { api } from '../services/api.ts';
import { useTravelStore } from '../store/useTravelStore.ts';
import type { HolidayPackage } from '../types/travel.ts';
import { formatMoney } from '../utils/pricing.ts';

export default function HolidayDetailPage() {
  const { id } = useParams();
  const { currency } = useTravelStore();

  const [pkg, setPkg] = useState<HolidayPackage | null>(null);
  const [related, setRelated] = useState<HolidayPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openDays, setOpenDays] = useState<number[]>([1]);

  // Enquiry form
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [travellers, setTravellers] = useState(2);
  const [preferredDate, setPreferredDate] = useState('');
  const [notes, setNotes] = useState('');
  const [formState, setFormState] = useState<{ status: 'idle' | 'submitting' | 'ok' | 'error'; message: string }>({
    status: 'idle',
    message: '',
  });

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getPackageById(id)
      .then((res) => {
        if (!active) return;
        setPkg(res.package);
        setRelated(res.relatedPackages);
        setOpenDays([1]);
        document.title = `${res.package.title} – Safarsetu Holidays`;
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Package not found.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const toggleDay = (day: number) => {
    setOpenDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const handleEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pkg) return;
    setFormState({ status: 'submitting', message: '' });
    try {
      const res = await api.submitPackageEnquiry(pkg.id, {
        name,
        email,
        phone,
        travellers,
        preferredDate,
        notes,
      });
      setFormState({ status: 'ok', message: res.message });
      setName('');
      setEmail('');
      setPhone('');
      setNotes('');
    } catch (err) {
      setFormState({
        status: 'error',
        message: err instanceof Error ? err.message : 'Could not submit enquiry.',
      });
    }
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-[1200px] px-4 sm:px-6 py-10 space-y-6 animate-pulse">
        <div className="h-8 w-56 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-[340px] rounded-2xl bg-slate-200 dark:bg-slate-800" />
      </main>
    );
  }

  if (error || !pkg) {
    return (
      <main className="mx-auto max-w-[900px] px-4 sm:px-6 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          {error || 'Holiday package not found'}
        </h1>
        <Link
          to="/holidays"
          className="mt-4 inline-flex rounded-xl bg-brand-900 text-white px-5 py-2.5 text-sm font-semibold"
        >
          Back to holiday packages
        </Link>
      </main>
    );
  }

  const allExpanded = openDays.length === pkg.itinerary.length;

  return (
    <main className="mx-auto max-w-[1200px] px-4 sm:px-6 py-6 sm:py-8 min-h-[75vh]">
      <Link
        to="/holidays"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-900 dark:text-sky-300 hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to all holiday packages
      </Link>

      {/* Hero banner */}
      <div className="mt-4 relative h-[280px] sm:h-[340px] rounded-3xl overflow-hidden">
        <MediaCardArt
          imageUrl={pkg.imageUrl}
          alt={pkg.title}
          theme={pkg.accentTheme}
          label={pkg.destination}
        />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
        <div className="absolute bottom-6 left-6 right-6 text-white flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-xs text-sky-100/90">
              {pkg.nights} Nights / {pkg.days} Days · {pkg.theme || pkg.region} · Best season {pkg.bestSeason}
            </div>
            <h1 className="mt-1 font-display text-2xl sm:text-4xl font-bold leading-tight">
              {pkg.title}
            </h1>
            <div className="mt-2 flex items-center gap-3">
              <Rating value={pkg.rating} reviewCount={pkg.reviews} />
              <span className="text-xs text-white/85">Departs from {pkg.departureCity}</span>
            </div>
          </div>
          <div className="text-left sm:text-right shrink-0">
            <div className="text-xs line-through text-white/70 tabular-nums">
              {formatMoney(pkg.originalPriceInr, currency)}
            </div>
            <div className="font-display text-3xl font-bold tabular-nums">
              {formatMoney(pkg.startingPriceInr, currency)}
            </div>
            <div className="text-xs text-white/80">per person on twin sharing</div>
          </div>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-8 items-start">
        <div className="space-y-8">
          {/* Day-wise Itinerary Accordion */}
          <section>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Day-wise itinerary
              </h2>
              <button
                type="button"
                onClick={() =>
                  setOpenDays(allExpanded ? [1] : pkg.itinerary.map((d) => d.day))
                }
                className="text-xs font-semibold text-brand-900 dark:text-sky-300 hover:underline cursor-pointer"
              >
                {allExpanded ? 'Collapse all' : 'Expand all days'}
              </button>
            </div>
            <div className="space-y-2.5">
              {pkg.itinerary.map((item) => {
                const isOpen = openDays.includes(item.day);
                return (
                  <div
                    key={item.day}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] overflow-hidden"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggleDay(item.day)}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs font-bold text-brand-900 dark:text-sky-300 shrink-0">
                          Day {item.day}
                        </span>
                        <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                          {item.title}
                        </span>
                      </div>
                      {isOpen ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-3">
                        {item.summary}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Inclusions & Exclusions */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-5">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">Inclusions</h2>
              <ul className="mt-3 space-y-2 text-xs text-slate-700 dark:text-slate-200">
                {pkg.inclusions.map((inc) => (
                  <li key={inc} className="flex items-start gap-2">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{inc}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-5">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">Exclusions</h2>
              <ul className="mt-3 space-y-2 text-xs text-slate-700 dark:text-slate-200">
                {pkg.exclusions.map((exc) => (
                  <li key={exc} className="flex items-start gap-2">
                    <X className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                    <span>{exc}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Hotels Covered */}
          {pkg.hotelsCovered && pkg.hotelsCovered.length > 0 && (
            <section>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Hotels covered</h2>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {pkg.hotelsCovered.map((hc) => (
                  <div
                    key={hc.name}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-4"
                  >
                    <div className="flex items-center gap-1 text-amber-400">
                      {Array.from({ length: hc.starRating }).map((_, i) => (
                        <Star key={i} className="h-3 w-3 fill-amber-400" />
                      ))}
                    </div>
                    <h3 className="mt-1 font-display text-sm font-bold text-slate-900 dark:text-white">
                      {hc.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {hc.city} · {hc.nights} night{hc.nights > 1 ? 's' : ''}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Sticky Enquiry / Book Now Form */}
        <aside className="lg:sticky lg:top-20 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-6">
          <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">Estimated total ({travellers} travellers)</div>
            <div className="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {formatMoney(pkg.startingPriceInr * travellers, currency)}
            </div>
            <div className="text-[11px] text-slate-500">+ 5% GST · Customisable dates &amp; flights</div>
          </div>

          <form onSubmit={handleEnquiry} className="mt-4 space-y-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Full name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Sharma"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-700"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-700"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Mobile (+91)</span>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-700"
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Travellers</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={travellers}
                  onChange={(e) => setTravellers(Math.max(1, Number(e.target.value) || 1))}
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-700"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Preferred date</span>
                <input
                  type="date"
                  value={preferredDate}
                  onChange={(e) => setPreferredDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-2.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-700"
                />
              </label>
            </div>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Notes (optional)</span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Flight preferences, hotel upgrades, occasion…"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E182B] px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-700"
              />
            </label>

            {formState.message && (
              <p
                className={`text-xs font-medium ${
                  formState.status === 'ok'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formState.message}
              </p>
            )}

            <button
              type="submit"
              disabled={formState.status === 'submitting'}
              className="w-full h-11 rounded-xl border border-brand-900 dark:border-sky-400 text-brand-900 dark:text-sky-300 hover:bg-brand-50 dark:hover:bg-slate-800 disabled:opacity-60 text-sm font-bold cursor-pointer"
            >
              {formState.status === 'submitting' ? 'Submitting…' : 'Send Enquiry'}
            </button>
            <Link
              to={`/book?type=package&itemId=${encodeURIComponent(pkg.id)}&adults=${travellers}&date=${encodeURIComponent(preferredDate || new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10))}`}
              className="w-full h-11 rounded-xl bg-accent-500 hover:bg-accent-600 text-sm font-bold text-white flex items-center justify-center"
            >
              Book Package Online
            </Link>
          </form>
        </aside>
      </div>

      {/* Related Packages */}
      {related.length > 0 && (
        <section className="mt-14">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            More itineraries you may like
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-3">
            {related.map((rp) => (
              <Link
                key={rp.id}
                to={`/holidays/${rp.id}`}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] overflow-hidden hover:-translate-y-0.5 transition-transform"
              >
                <div className="aspect-[4/3] overflow-hidden">
                  <MediaCardArt imageUrl={rp.imageUrl} alt={rp.title} theme={rp.accentTheme} label={rp.destination} />
                </div>
                <div className="p-4">
                  <div className="text-xs text-slate-500">{rp.nights}N/{rp.days}D · {rp.theme || rp.region}</div>
                  <div className="mt-1 font-display text-sm font-bold text-slate-900 dark:text-white">{rp.title}</div>
                  <div className="mt-2 font-display text-base font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatMoney(rp.startingPriceInr, currency)}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
