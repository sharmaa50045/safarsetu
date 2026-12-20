import { Star } from 'lucide-react';

interface RatingProps {
  value: number;
  reviewCount?: number;
  showLabel?: boolean;
}

function getRatingWord(val: number): string {
  if (val >= 4.7) return 'Exceptional';
  if (val >= 4.4) return 'Excellent';
  if (val >= 4.0) return 'Very good';
  return 'Good';
}

export function Rating({ value, reviewCount, showLabel = false }: RatingProps) {
  return (
    <div className="inline-flex items-center gap-1.5 text-xs">
      <span className="inline-flex items-center gap-1 rounded-md bg-brand-900 dark:bg-sky-900 px-1.5 py-0.5 font-mono font-semibold text-white tabular-nums">
        <Star className="h-3 w-3 fill-amber-300 text-amber-300" />
        {value.toFixed(1)}
      </span>
      {showLabel && (
        <span className="font-semibold text-slate-800 dark:text-slate-100">
          {getRatingWord(value)}
        </span>
      )}
      {reviewCount !== undefined && (
        <span className="text-slate-500 dark:text-slate-400 tabular-nums">
          ({reviewCount.toLocaleString('en-IN')})
        </span>
      )}
    </div>
  );
}
