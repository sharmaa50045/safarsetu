import { useTravelStore } from '../../store/useTravelStore.ts';
import { formatPaise } from '../../utils/priceEngine.ts';

interface SeatMapProps {
  maxSeats: number;
  selectedSeats: string[];
  onChange: (seats: string[]) => void;
}

const ROWS = [1, 2, 3, 4, 5, 6, 7, 8];
const COLS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
const OCCUPIED = new Set(['1B', '2D', '3A', '3E', '4C', '5B', '6F', '7D', '8A']);

export function getSeatPricePaise(seatCode: string): number {
  const row = Number(seatCode.replace(/\D/g, '')) || 5;
  const col = seatCode.replace(/\d/g, '').toUpperCase();
  if (row <= 2) return 90000;
  if (col === 'A' || col === 'F') return 35000;
  if (col === 'C' || col === 'D') return 25000;
  return 0;
}

export function SeatMap({ maxSeats, selectedSeats, onChange }: SeatMapProps) {
  const { currency } = useTravelStore();

  const toggle = (code: string) => {
    if (OCCUPIED.has(code)) return;
    if (selectedSeats.includes(code)) {
      onChange(selectedSeats.filter((s) => s !== code));
      return;
    }
    if (selectedSeats.length >= maxSeats) {
      onChange([...selectedSeats.slice(1), code]);
      return;
    }
    onChange([...selectedSeats, code]);
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0D1628] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Select up to {maxSeats} seat{maxSeats > 1 ? 's' : ''}
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Selected: {selectedSeats.length ? selectedSeats.join(', ') : 'None (auto-assigned at check-in)'}
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-[11px] text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-brand-900" /> Selected
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-amber-100 border border-amber-400 dark:bg-amber-950/60" /> Extra legroom ({formatPaise(90000, currency)})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-slate-200 dark:bg-slate-700" /> Occupied
          </span>
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="inline-block min-w-[300px]">
          <div className="grid grid-cols-[24px_repeat(3,38px)_20px_repeat(3,38px)] gap-1.5 mb-2 text-center font-mono text-[10px] text-slate-500">
            <span />
            <span>A</span><span>B</span><span>C</span>
            <span />
            <span>D</span><span>E</span><span>F</span>
          </div>

          <div className="space-y-1.5">
            {ROWS.map((row) => (
              <div key={row} className="grid grid-cols-[24px_repeat(3,38px)_20px_repeat(3,38px)] gap-1.5 items-center">
                <span className="font-mono text-[11px] text-slate-500 text-center">{row}</span>
                {COLS.map((col, idx) => {
                  const code = `${row}${col}`;
                  const occupied = OCCUPIED.has(code);
                  const selected = selectedSeats.includes(code);
                  const price = getSeatPricePaise(code);
                  const isFront = row <= 2;

                  const btn = (
                    <button
                      key={code}
                      type="button"
                      disabled={occupied}
                      aria-pressed={selected}
                      aria-label={`Seat ${code}${occupied ? ' occupied' : price > 0 ? ` ${formatPaise(price, currency)}` : ' free'}`}
                      onClick={() => toggle(code)}
                      className={`h-9 w-[38px] rounded-md font-mono text-[10px] font-semibold border transition-colors ${
                        occupied
                          ? 'bg-slate-200 border-slate-300 text-slate-400 dark:bg-slate-800 dark:border-slate-700 cursor-not-allowed'
                          : selected
                            ? 'bg-brand-900 border-brand-900 text-white cursor-pointer'
                            : isFront
                              ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100 dark:bg-amber-950/40 dark:border-amber-700 dark:text-amber-200 cursor-pointer'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-brand-700 dark:bg-[#101B31] dark:border-slate-700 dark:text-slate-200 cursor-pointer'
                      }`}
                    >
                      {code}
                    </button>
                  );

                  return idx === 3 ? (
                    <div key={`aisle-${code}`} className="contents">
                      <span aria-hidden="true" />
                      {btn}
                    </div>
                  ) : (
                    btn
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
