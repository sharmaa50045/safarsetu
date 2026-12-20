import { SlidersHorizontal, X } from 'lucide-react';
import type { ReactNode } from 'react';

interface FilterPanelProps {
  title?: string;
  activeCount?: number;
  onReset: () => void;
  mobileOpen: boolean;
  onMobileClose: () => void;
  onMobileOpen: () => void;
  children: ReactNode;
}

export function FilterPanel({
  title = 'Filters',
  activeCount = 0,
  onReset,
  mobileOpen,
  onMobileClose,
  onMobileOpen,
  children,
}: FilterPanelProps) {
  return (
    <>
      {/* Mobile trigger button */}
      <div className="lg:hidden mb-4">
        <button
          type="button"
          onClick={onMobileOpen}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101B31] px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-white shadow-xs cursor-pointer"
        >
          <SlidersHorizontal className="h-4 w-4 text-brand-900 dark:text-sky-300" />
          <span>{title}</span>
          {activeCount > 0 && (
            <span className="font-mono text-xs text-accent-600 dark:text-orange-300">
              ({activeCount})
            </span>
          )}
        </button>
      </div>

      {/* Desktop sticky sidebar */}
      <aside
        aria-label={title}
        className="hidden lg:block w-full lg:w-[272px] shrink-0"
      >
        <div className="sticky top-20 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#101B31] p-5 max-h-[calc(100vh-6rem)] overflow-y-auto">
          <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 dark:border-slate-800">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              {title}
              {activeCount > 0 && (
                <span className="ml-1.5 font-mono text-xs font-medium text-slate-500 dark:text-slate-400">
                  ({activeCount})
                </span>
              )}
            </h2>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={onReset}
                className="text-xs font-semibold text-accent-600 dark:text-orange-300 hover:underline cursor-pointer"
              >
                Reset all
              </button>
            )}
          </div>
          <div className="mt-4 space-y-5">{children}</div>
        </div>
      </aside>

      {/* Mobile bottom-sheet drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end bg-slate-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <button
            type="button"
            aria-label="Close filters overlay"
            onClick={onMobileClose}
            className="flex-1 w-full cursor-default"
          />
          <div className="max-h-[82vh] rounded-t-3xl bg-white dark:bg-[#101B31] border-t border-slate-200 dark:border-slate-700 flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <div className="font-display text-base font-bold text-slate-900 dark:text-white">
                {title} {activeCount > 0 ? `(${activeCount})` : ''}
              </div>
              <div className="flex items-center gap-3">
                {activeCount > 0 && (
                  <button
                    type="button"
                    onClick={onReset}
                    className="text-xs font-semibold text-accent-600 dark:text-orange-300 cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={onMobileClose}
                  aria-label="Close filters"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="overflow-y-auto px-5 py-4 space-y-5">{children}</div>
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-[#101B31]">
              <button
                type="button"
                onClick={onMobileClose}
                className="w-full h-11 rounded-xl bg-brand-900 dark:bg-accent-500 text-sm font-semibold text-white cursor-pointer"
              >
                Show results
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
