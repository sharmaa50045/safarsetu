import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  MapPin,
  Star,
  ThumbsUp,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MediaCardArt } from '../components/MediaCardArt.tsx';
import { LeafletHotelMap } from '../components/results/LeafletHotelMap.tsx';
import { Rating } from '../components/results/Rating.tsx';
import { api } from '../services/api.ts';
import { useTravelStore } from '../store/useTravelStore.ts';
import type { Hotel, HotelMealPlan } from '../types/travel.ts';
import { formatMoney } from '../utils/pricing.ts';

const DETAIL_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'rooms', label: 'Rooms' },
  { id: 'amenities', label: 'Amenities' },
  { id: 'location', label: 'Location' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'policies', label: 'Policies' },
] as const;

export default function HotelDetailPage() {
  const params = useParams();
  const rawSlug = params.id || params.citySlug || '';
  const idMatch = rawSlug.match(/(ht-\d+[a-z0-9-]*)$/i);
  const id = idMatch ? idMatch[1] : rawSlug;
  const navigate = useNavigate();
  const { currency, wishlistIds, toggleWishlist, showToast } = useTravelStore();

  const [hotel, setHotel] = useState<Hotel | null>(null);
  const [similarHotels, setSimilarHotels] = useState<Hotel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [selectedMealPlans, setSelectedMealPlans] = useState<Record<string, HotelMealPlan['id']>>({});
  const [helpfulVoted, setHelpfulVoted] = useState<string[]>([]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getHotelById(id)
      .then((res) => {
        if (!active) return;
        setHotel(res.hotel);
        setSimilarHotels(res.similarHotels);
        document.title = `${res.hotel.name}, ${res.hotel.city} – Safarsetu`;
        const firstRoom = res.hotel.rooms?.[0];
        if (firstRoom) setSelectedRoomId(firstRoom.id);
        const mealDefaults: Record<string, HotelMealPlan['id']> = {};
        res.hotel.rooms?.forEach((r) => {
          mealDefaults[r.id] = r.mealPlans[0]?.id || 'room-only';
        });
        setSelectedMealPlans(mealDefaults);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Hotel not found.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const gallery = hotel?.gallery?.length ? hotel.gallery : [hotel?.imageUrl || ''];

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight') setLightboxIdx((i) => ((i ?? 0) + 1) % gallery.length);
      if (e.key === 'ArrowLeft') setLightboxIdx((i) => ((i ?? 0) - 1 + gallery.length) % gallery.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, gallery.length]);

  const handleHelpful = async (reviewId: string) => {
    if (!hotel || helpfulVoted.includes(reviewId)) return;
    try {
      const res = await api.markReviewHelpful(hotel.id, reviewId);
      setHelpfulVoted((prev) => [...prev, reviewId]);
      setHotel((prev) =>
        prev
          ? {
              ...prev,
              reviews: prev.reviews?.map((r) =>
                r.id === reviewId ? { ...r, helpfulCount: res.helpfulCount } : r,
              ),
            }
          : prev,
      );
    } catch {
      showToast('Unable to record vote right now.');
    }
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-[1200px] px-4 sm:px-6 py-10 space-y-6 animate-pulse">
        <div className="h-8 w-48 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-[380px] rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-48 rounded-2xl bg-slate-200 dark:bg-slate-800" />
      </main>
    );
  }

  if (error || !hotel) {
    return (
      <main className="mx-auto max-w-[900px] px-4 sm:px-6 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          {error || 'Hotel not found'}
        </h1>
        <Link
          to="/hotels/search"
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand-900 text-white px-5 py-2.5 text-sm font-semibold"
        >
          Browse all hotels
        </Link>
      </main>
    );
  }

  const saved = wishlistIds.includes(hotel.id);
  const activeRoom = hotel.rooms?.find((r) => r.id === selectedRoomId) || hotel.rooms?.[0];
  const activeMeal = activeRoom?.mealPlans.find((m) => m.id === selectedMealPlans[activeRoom.id]);
  const selectedNightlyInr = activeRoom
    ? activeRoom.basePricePerNightInr + (activeMeal?.addonPerNightInr || 0)
    : hotel.pricePerNightInr;

  const reviews = hotel.reviews || [];
  const ratingCounts = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: reviews.filter((r) => Math.round(r.rating) === star).length,
  }));

  return (
    <main className="mx-auto max-w-[1200px] px-4 sm:px-6 py-6 sm:py-8 min-h-[75vh]">
      <Link
        to={`/hotels/search?city=${encodeURIComponent(hotel.city)}`}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-900 dark:text-sky-300 hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to hotels in {hotel.city}
      </Link>

      {/* Title row */}
      <div className="mt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{hotel.propertyType}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-0.5">
              {Array.from({ length: hotel.starRating }).map((_, i) => (
                <Star key={i} className="h-3 w-3 fill-amber-400 text-amber-400" />
              ))}
            </span>
          </div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {hotel.name}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-brand-900 dark:text-sky-300" />
              {hotel.locality}, {hotel.city}, {hotel.state}
            </span>
            <Rating value={hotel.guestRating} reviewCount={hotel.reviewCount} showLabel />
          </div>
        </div>

        <button
          type="button"
          onClick={() => toggleWishlist(hotel.id)}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101B31] px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer self-start sm:self-auto"
        >
          <Heart className={`h-4 w-4 ${saved ? 'fill-accent-500 text-accent-500' : ''}`} />
          <span>{saved ? 'Saved' : 'Save stay'}</span>
        </button>
      </div>

      {/* Photo Gallery */}
      <section aria-label="Hotel photo gallery" className="mt-5 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setLightboxIdx(0)}
          className="sm:col-span-2 sm:row-span-2 relative aspect-[4/3] sm:aspect-auto sm:h-[360px] rounded-2xl overflow-hidden cursor-pointer group"
        >
          <MediaCardArt imageUrl={gallery[0]} alt={hotel.name} theme={hotel.accentTheme} label={hotel.name} />
          <span className="absolute bottom-3 left-3 rounded-lg bg-black/55 px-2.5 py-1 text-xs font-medium text-white">
            View gallery ({gallery.length})
          </span>
        </button>
        {gallery.slice(1, 3).map((src, idx) => (
          <button
            key={src + idx}
            type="button"
            onClick={() => setLightboxIdx(idx + 1)}
            className="sm:col-span-2 relative aspect-[16/9] sm:h-[174px] rounded-2xl overflow-hidden cursor-pointer group"
          >
            <MediaCardArt imageUrl={src} alt={`${hotel.name} view ${idx + 2}`} theme={hotel.accentTheme} label={hotel.locality} />
          </button>
        ))}
      </section>

      {/* Sticky Navigation & Price Bar */}
      <div className="sticky top-16 z-30 mt-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0D1628]/95 backdrop-blur-md px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Hotel sections" className="flex items-center gap-4 overflow-x-auto no-scrollbar">
          {DETAIL_TABS.map((tab) => (
            <a
              key={tab.id}
              href={`#${tab.id}`}
              className="text-xs font-semibold text-slate-600 hover:text-brand-900 dark:text-slate-300 dark:hover:text-white whitespace-nowrap"
            >
              {tab.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-4 shrink-0">
          <div className="text-right leading-tight">
            <div className="font-display text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {formatMoney(selectedNightlyInr, currency)}
              <span className="text-[11px] font-normal text-slate-500"> / night</span>
            </div>
            <div className="text-[10px] text-slate-500">
              {activeRoom?.name}
            </div>
          </div>
          <a
            href="#rooms"
            className="rounded-xl bg-accent-500 hover:bg-accent-600 px-4 py-2 text-xs font-bold text-white whitespace-nowrap"
          >
            Select Room
          </a>
        </div>
      </div>

      <div className="mt-8 space-y-10">
        {/* Overview */}
        <section id="overview" className="scroll-mt-36">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Overview</h2>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300 max-w-3xl">
            {hotel.description} Located in {hotel.locality}, {hotel.city}, this verified {hotel.starRating}-star {hotel.propertyType.toLowerCase()} offers dependable service, clean rooms, and straightforward cancellation rules.
          </p>
        </section>

        {/* Rooms */}
        <section id="rooms" className="scroll-mt-36">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Choose your room</h2>
          <div className="mt-4 space-y-4">
            {hotel.rooms?.map((room) => {
              const selectedMealId = selectedMealPlans[room.id] || room.mealPlans[0]?.id;
              const nightlyPrice =
                room.basePricePerNightInr +
                (room.mealPlans.find((m) => m.id === selectedMealId)?.addonPerNightInr || 0);
              const isSelected = selectedRoomId === room.id;

              return (
                <div
                  key={room.id}
                  className={`rounded-2xl border p-5 transition-colors ${
                    isSelected
                      ? 'border-brand-900 dark:border-sky-400 bg-brand-50/40 dark:bg-[#13223E]'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31]'
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
                    <div className="space-y-2 flex-1">
                      <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                        {room.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {room.areaSqft} sq.ft · {room.bedType} · Up to {room.maxAdults} adults, {room.maxChildren} child · {room.roomsLeft} left
                      </p>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                        {room.features.map((feat) => (
                          <span key={feat} className="inline-flex items-center gap-1">
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            {feat}
                          </span>
                        ))}
                      </div>

                      <div className="pt-3 flex flex-wrap gap-2">
                        {room.mealPlans.map((plan) => (
                          <button
                            key={plan.id}
                            type="button"
                            onClick={() => {
                              setSelectedRoomId(room.id);
                              setSelectedMealPlans((prev) => ({ ...prev, [room.id]: plan.id }));
                            }}
                            className={`rounded-lg border px-3 py-1.5 text-xs cursor-pointer transition-colors ${
                              selectedMealId === plan.id
                                ? 'border-brand-900 bg-brand-900 text-white font-semibold'
                                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {plan.label}
                            {plan.addonPerNightInr > 0 && ` (+${formatMoney(plan.addonPerNightInr, currency)})`}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex md:flex-col items-center md:items-end justify-between gap-2 shrink-0 md:min-w-[160px]">
                      <div className="md:text-right">
                        <div className="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                          {formatMoney(nightlyPrice, currency)}
                        </div>
                        <div className="text-[11px] text-slate-500">per night + taxes</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRoomId(room.id);
                          const qs = new URLSearchParams({
                            type: 'hotel',
                            itemId: hotel.id,
                            roomId: room.id,
                            mealPlanId: selectedMealId || 'room-only',
                            nights: '2',
                          });
                          navigate(`/book?${qs.toString()}`);
                        }}
                        className="rounded-xl bg-accent-500 hover:bg-accent-600 px-5 py-2.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                      >
                        {isSelected ? 'Continue to Book' : 'Select Room'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Amenities */}
        <section id="amenities" className="scroll-mt-36">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Amenities</h2>
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {hotel.amenities.map((item) => (
              <div
                key={item}
                className="flex items-center gap-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#101B31] px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Location */}
        <section id="location" className="scroll-mt-36">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Location</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 mb-3">
            {hotel.locality}, {hotel.city}, {hotel.state}
          </p>
          <LeafletHotelMap hotels={[hotel]} heightClass="h-[340px]" selectedHotelId={hotel.id} />
        </section>

        {/* Reviews */}
        <section id="reviews" className="scroll-mt-36">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Guest reviews</h2>
          <div className="mt-4 grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-5 h-fit">
              <div className="font-display text-4xl font-bold text-slate-900 dark:text-white tabular-nums">
                {hotel.guestRating.toFixed(1)}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Based on {hotel.reviewCount.toLocaleString('en-IN')} verified stays
              </div>
              <div className="mt-4 space-y-2">
                {ratingCounts.map(({ star, count }) => {
                  const pct = reviews.length ? Math.round((count / reviews.length) * 100) : 0;
                  return (
                    <div key={star} className="flex items-center gap-2 text-xs">
                      <span className="w-6 font-mono text-slate-600 dark:text-slate-300">{star}★</span>
                      <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full rounded-full bg-brand-900 dark:bg-sky-400" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="w-7 text-right font-mono text-[11px] text-slate-500 tabular-nums">{count}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3">
              {reviews.map((rev) => {
                const voted = helpfulVoted.includes(rev.id);
                return (
                  <article
                    key={rev.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                          {rev.title}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {rev.author} · {rev.city} · {rev.travellerType} · {rev.date}
                        </p>
                      </div>
                      <Rating value={rev.rating} />
                    </div>
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {rev.comment}
                    </p>
                    <button
                      type="button"
                      disabled={voted}
                      onClick={() => handleHelpful(rev.id)}
                      className={`mt-3 inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer disabled:cursor-default ${
                        voted ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 hover:text-brand-900 dark:hover:text-white'
                      }`}
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                      <span>{voted ? 'Marked helpful' : 'Helpful'} ({rev.helpfulCount})</span>
                    </button>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Policies */}
        {hotel.policies && (
          <section id="policies" className="scroll-mt-36">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Property policies</h2>
            <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-5 text-xs">
              <div>
                <dt className="font-semibold text-slate-900 dark:text-white">Check-in / Check-out</dt>
                <dd className="mt-1 text-slate-600 dark:text-slate-300">{hotel.policies.checkIn} · {hotel.policies.checkOut}</dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-900 dark:text-white">Cancellation</dt>
                <dd className="mt-1 text-slate-600 dark:text-slate-300">{hotel.policies.cancellation}</dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-900 dark:text-white">ID Proof</dt>
                <dd className="mt-1 text-slate-600 dark:text-slate-300">{hotel.policies.idProof}</dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-900 dark:text-white">Children</dt>
                <dd className="mt-1 text-slate-600 dark:text-slate-300">{hotel.policies.children}</dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-900 dark:text-white">Pets</dt>
                <dd className="mt-1 text-slate-600 dark:text-slate-300">{hotel.policies.pets}</dd>
              </div>
            </dl>
          </section>
        )}

        {/* Similar Hotels Carousel */}
        {similarHotels.length > 0 && (
          <section aria-labelledby="similar-hotels-heading">
            <h2 id="similar-hotels-heading" className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Similar stays nearby &amp; across India
            </h2>
            <div className="mt-4 flex gap-4 overflow-x-auto no-scrollbar pb-2">
              {similarHotels.map((sh) => (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() => navigate(`/hotels/${sh.id}`)}
                  className="text-left min-w-[260px] max-w-[270px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] overflow-hidden hover:-translate-y-0.5 transition-transform cursor-pointer shrink-0"
                >
                  <div className="aspect-[4/3] overflow-hidden">
                    <MediaCardArt imageUrl={sh.imageUrl} alt={sh.name} theme={sh.accentTheme} label={sh.city} />
                  </div>
                  <div className="p-4">
                    <div className="text-xs text-slate-500">{sh.city} · {sh.starRating}★</div>
                    <div className="mt-0.5 font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                      {sh.name}
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="font-display text-base font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatMoney(sh.pricePerNightInr, currency)}
                      </span>
                      <Rating value={sh.guestRating} />
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Lightbox Modal */}
      {lightboxIdx !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Hotel photo lightbox"
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
        >
          <button
            type="button"
            aria-label="Close gallery"
            onClick={() => setLightboxIdx(null)}
            className="absolute right-5 top-5 h-10 w-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Previous image"
            onClick={() => setLightboxIdx((lightboxIdx - 1 + gallery.length) % gallery.length)}
            className="absolute left-4 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="max-w-4xl w-full aspect-[16/10] rounded-xl overflow-hidden">
            <MediaCardArt
              imageUrl={gallery[lightboxIdx]}
              alt={`${hotel.name} image ${lightboxIdx + 1}`}
              theme={hotel.accentTheme}
              label={`${hotel.name} (${lightboxIdx + 1}/${gallery.length})`}
            />
          </div>
          <button
            type="button"
            aria-label="Next image"
            onClick={() => setLightboxIdx((lightboxIdx + 1) % gallery.length)}
            className="absolute right-4 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      )}
    </main>
  );
}
