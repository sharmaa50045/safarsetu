import { Cookie, Settings2, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getCookieConsent, saveCookieConsent } from '../utils/analytics.ts';

export function CookieConsentBanner() {
  const [dismissed, setDismissed] = useState(() => getCookieConsent() !== null);
  const [expanded, setExpanded] = useState(false);
  const [analytics, setAnalytics] = useState(true);
  const [marketing, setMarketing] = useState(false);

  if (dismissed) return null;

  const commit = (a: boolean, m: boolean) => {
    saveCookieConsent({ analytics: a, marketing: m });
    setDismissed(true);
  };

  return (
    <aside
      aria-label="Cookie and privacy preferences"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-md z-50 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1B30] shadow-2xl p-4 space-y-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <Cookie className="h-4 w-4 text-accent-500 shrink-0" />
          <h2 className="text-xs font-bold text-slate-900 dark:text-white">Your privacy preferences</h2>
        </div>
        <button
          type="button"
          onClick={() => commit(false, false)}
          aria-label="Use essential cookies only"
          className="text-slate-400 hover:text-slate-600 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
        Safarsetu uses essential cookies for sign-in and checkout security. Optional analytics help improve fare search performance under our{' '}
        <Link to="/privacy" className="underline font-medium text-brand-800 dark:text-accent-400">
          Privacy Policy
        </Link>
        .
      </p>

      {expanded && (
        <div className="space-y-2 rounded-lg bg-slate-50 dark:bg-[#101D35] p-3 text-[11px]">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-800 dark:text-slate-100">Essential (Required)</span>
            <span className="text-slate-500">Always on</span>
          </div>
          <label className="flex items-center justify-between cursor-pointer">
            <span className="text-slate-700 dark:text-slate-200">Analytics (GA4)</span>
            <input type="checkbox" checked={analytics} onChange={(e) => setAnalytics(e.target.checked)} className="rounded" />
          </label>
          <label className="flex items-center justify-between cursor-pointer">
            <span className="text-slate-700 dark:text-slate-200">Personalized offers</span>
            <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} className="rounded" />
          </label>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
        >
          <Settings2 className="h-3.5 w-3.5" /> {expanded ? 'Hide options' : 'Customize'}
        </button>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => commit(false, false)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            Essential only
          </button>
          <button
            type="button"
            onClick={() => (expanded ? commit(analytics, marketing) : commit(true, true))}
            className="rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-3.5 py-1.5 text-[11px] font-semibold cursor-pointer"
          >
            {expanded ? 'Save' : 'Accept all'}
          </button>
        </div>
      </div>
    </aside>
  );
}
