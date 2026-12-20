import type { ReactNode } from 'react';

export interface SortOption {
  value: string;
  label: string;
}

interface SortBarProps {
  totalCount: number;
  countLabel: string;
  options: SortOption[];
  value: string;
  onChange: (val: string) => void;
  rightSlot?: ReactNode;
}

export function SortBar({
  totalCount,
  countLabel,
  options,
  value,
  onChange,
  rightSlot,
}: SortBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#101B31] px-4 py-3">
      <div className="text-sm text-slate-700 dark:text-slate-200">
        <span className="font-display font-bold tabular-nums text-slate-900 dark:text-white">
          {totalCount}
        </span>{' '}
        {countLabel}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div
          role="tablist"
          aria-label="Sort results"
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 p-1 overflow-x-auto no-scrollbar max-w-full"
        >
          {options.map((opt) => {
            const active = value === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChange(opt.value)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#101B31] text-brand-900 dark:text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        {rightSlot}
      </div>
    </div>
  );
}
