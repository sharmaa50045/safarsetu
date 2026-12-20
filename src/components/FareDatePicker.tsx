import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api.ts';
import { useTravelStore } from '../store/useTravelStore.ts';
import type { FareCalendarDay } from '../types/travel.ts';
import { CURRENCY_META, convertCurrency } from '../utils/pricing.ts';

interface FareDatePickerProps {
  label: string;
  value: string;
  onChange: (isoDate: string) => void;
  minDate?: string;
  fromCode?: string;
  toCode?: string;
  showFareHints?: boolean;
  disabled?: boolean;
  placeholder?: string;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function formatReadableDate(iso: string): { main: string; sub: string } {
  if (!iso) return { main: 'Select date', sub: 'Flexible fares' };
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return { main: iso, sub: '' };
  const dt = new Date(y, m - 1, d);
  const weekday = dt.toLocaleDateString('en-IN', { weekday: 'long' });
  const monthShort = dt.toLocaleDateString('en-IN', { month: 'short' });
  return {
    main: `${d} ${monthShort} ${String(y).slice(2)}`,
    sub: weekday,
  };
}

function compactFare(amountInr: number, currency: keyof typeof CURRENCY_META): string {
  const val = convertCurrency(amountInr, currency);
  const sym = CURRENCY_META[currency].symbol.trim();
  if (currency === 'INR' && val >= 1000) {
    return `${sym}${(val / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return `${sym}${Math.round(val)}`;
}

export function FareDatePicker({
  label,
  value,
  onChange,
  minDate,
  fromCode = 'DEL',
  toCode = 'BOM',
  showFareHints = true,
  disabled = false,
  placeholder = 'Select date',
}: FareDatePickerProps) {
  const { currency } = useTravelStore();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const initialDate = value ? new Date(`${value}T00:00:00`) : new Date();
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [fares, setFares] = useState<Map<string, FareCalendarDay>>(new Map());

  const monthIso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;

  useEffect(() => {
    if (!open || !showFareHints) return;
    let active = true;
    api
      .getFareCalendar(fromCode, toCode, monthIso)
      .then((res) => {
        if (!active) return;
        const map = new Map<string, FareCalendarDay>();
        res.days.forEach((d) => map.set(d.date, d));
        setFares(map);
      })
      .catch(() => {
        if (active) setFares(new Map());
      });
    return () => {
      active = false;
    };
  }, [open, showFareHints, fromCode, toCode, monthIso]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const firstDayWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const formatted = value ? formatReadableDate(value) : { main: placeholder, sub: showFareHints ? 'Fare calendar' : 'Choose day' };

  const shiftMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((o) => !o)}
        aria-expanded={open}
        className={`w-full text-left rounded-xl border px-4 py-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700 ${
          disabled
            ? 'border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 opacity-65 cursor-not-allowed'
            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E182B] hover:border-brand-600/60 dark:hover:border-brand-500 cursor-pointer'
        }`}
      >
        <span className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
          <span>{label}</span>
          <Calendar className="h-3.5 w-3.5" />
        </span>
        <span className="mt-0.5 block font-display text-[17px] font-bold leading-snug text-slate-900 dark:text-white tabular-nums truncate">
          {formatted.main}
        </span>
        <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
          {disabled ? 'Tap Round-trip to add' : formatted.sub}
        </span>
      </button>

      {open && (
        <div className="absolute left-0 sm:left-auto sm:right-0 top-full z-50 mt-2 w-[310px] sm:w-[340px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101B31] p-4 shadow-xl">
          <div className="flex items-center justify-between mb-3">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
              {MONTHS[viewMonth]} {viewYear}
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 mb-1">
            {WEEKDAYS.map((wd) => (
              <div key={wd} className="py-1 text-center text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: firstDayWeekday }).map((_, idx) => (
              <div key={`empty-${idx}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
              const isDisabled = Boolean(minDate && iso < minDate);
              const isSelected = iso === value;
              const fareHint = fares.get(iso);

              return (
                <button
                  key={iso}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => {
                    onChange(iso);
                    setOpen(false);
                  }}
                  className={`flex flex-col items-center justify-center rounded-lg py-1.5 px-0.5 text-xs transition-colors tabular-nums ${
                    isSelected
                      ? 'bg-brand-900 text-white font-semibold cursor-pointer'
                      : isDisabled
                        ? 'text-slate-300 dark:text-slate-600 cursor-not-allowed'
                        : 'hover:bg-brand-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 cursor-pointer'
                  }`}
                >
                  <span className="leading-tight">{dayNum}</span>
                  {showFareHints && fareHint && !isDisabled && (
                    <span
                      className={`mt-0.5 text-[9px] leading-none font-mono ${
                        isSelected
                          ? 'text-white/90'
                          : fareHint.tier === 'low'
                            ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                            : fareHint.tier === 'high'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {compactFare(fareHint.fareInr, currency)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {showFareHints && (
            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Estimated lowest daily fares</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-medium">Green = lowest</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
