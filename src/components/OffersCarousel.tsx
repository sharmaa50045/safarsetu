import { Check, ChevronLeft, ChevronRight, Copy } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTravelStore } from '../store/useTravelStore.ts';
import type { OfferCategory, OfferDeal } from '../types/travel.ts';
import { COPY } from '../utils/i18n.ts';

interface OffersCarouselProps {
  offers: OfferDeal[];
  loading: boolean;
  error: string | null;
  activeCategory: OfferCategory;
  onCategoryChange: (cat: OfferCategory) => void;
}

const CATEGORIES: { id: OfferCategory; label: string }[] = [
  { id: 'all', label: 'All Offers' },
  { id: 'flights', label: 'Flights' },
  { id: 'hotels', label: 'Hotels' },
  { id: 'holidays', label: 'Holidays' },
  { id: 'bank', label: 'Bank & UPI' },
];

const TONE_ACCENT: Record<OfferDeal['tone'], string> = {
  blue: 'bg-[#0B3B70] text-white',
  saffron: 'bg-[#D9460F] text-white',
  teal: 'bg-[#0F5D57] text-white',
  slate: 'bg-[#1E293B] text-white',
};

export function OffersCarousel({
  offers,
  loading,
  error,
  activeCategory,
  onCategoryChange,
}: OffersCarouselProps) {
  const { language, showToast } = useTravelStore();
  const t = COPY[language];
  const scrollRef = useRef<HTMLDivElement>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const scroll = (dir: -1 | 1) => {
    scrollRef.current?.scrollBy({ left: dir * 360, behavior: 'smooth' });
  };

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Clipboard fallback silently handled
    }
    setCopiedCode(code);
    showToast(`Promo code ${code} copied to clipboard.`);
    window.setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 2200);
  };

  return (
    <section aria-labelledby="offers-heading" className="mx-auto max-w-[1280px] px-4 sm:px-6 pt-16 sm:pt-20">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="offers-heading" className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.dealsTitle}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 max-w-xl">
            {t.dealsSubtitle}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => scroll(-1)}
            aria-label="Scroll offers left"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101B31] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => scroll(1)}
            aria-label="Scroll offers right"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101B31] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-6 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {CATEGORIES.map((cat) => {
          const active = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onCategoryChange(cat.id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-brand-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="mt-6 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-4 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      <div
        ref={scrollRef}
        className="mt-6 flex gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-2"
      >
        {loading
          ? Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="min-w-[290px] sm:min-w-[330px] h-[184px] rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse shrink-0"
              />
            ))
          : offers.map((offer) => {
              const isCopied = copiedCode === offer.code;
              return (
                <article
                  key={offer.id}
                  className="snap-start flex flex-col justify-between min-w-[290px] sm:min-w-[336px] max-w-[340px] rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#101B31] p-5 transition-transform duration-200 hover:-translate-y-0.5 shrink-0"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="capitalize font-medium">{offer.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Valid till {offer.validUntil}</span>
                    </div>
                    <h3 className="mt-2 font-display text-base font-bold leading-snug text-slate-900 dark:text-white">
                      {language === 'hi' ? offer.titleHi : offer.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {offer.subtitle}
                    </p>
                  </div>

                  <div className="mt-5 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                    <span className={`rounded-md px-2.5 py-1 font-mono text-xs font-semibold tracking-wide ${TONE_ACCENT[offer.tone]}`}>
                      {offer.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(offer.code)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-900 dark:text-sky-300 hover:text-accent-600 dark:hover:text-accent-100 cursor-pointer whitespace-nowrap"
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          <span>{t.copied}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>{t.copyCode}</span>
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
      </div>
    </section>
  );
}
