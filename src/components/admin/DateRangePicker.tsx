import { Calendar } from 'lucide-react';

export type DateRangePreset = 'today' | '7d' | '30d' | 'custom';

interface DateRangePickerProps {
  preset: DateRangePreset;
  from: string;
  to: string;
  onChange: (next: { preset: DateRangePreset; from?: string; to?: string }) => void;
}

const PRESETS: { id: DateRangePreset; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: 'custom', label: 'Custom' },
];

export function DateRangePicker({ preset, from, to, onChange }: DateRangePickerProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1B30] p-0.5">
        {PRESETS.map((p) => {
          const active = preset === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onChange({ preset: p.id, from, to })}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-brand-900 text-white dark:bg-accent-500'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>
      {preset === 'custom' && (
        <div className="flex items-center gap-1.5 text-xs">
          <Calendar className="h-3.5 w-3.5 text-slate-400" />
          <input
            type="date"
            aria-label="From date"
            value={from}
            onChange={(e) => onChange({ preset: 'custom', from: e.target.value, to })}
            className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1B30] px-2 text-xs font-mono"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            aria-label="To date"
            value={to}
            onChange={(e) => onChange({ preset: 'custom', from, to: e.target.value })}
            className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1B30] px-2 text-xs font-mono"
          />
        </div>
      )}
    </div>
  );
}
