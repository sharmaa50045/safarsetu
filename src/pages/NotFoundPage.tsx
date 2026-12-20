import { Compass, Home, Plane } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { applyClientSeo } from '../utils/seo.ts';

export default function NotFoundPage() {
  useEffect(() => {
    applyClientSeo({
      title: 'Page Not Found (404) | Safarsetu',
      description: 'The requested page could not be found. Continue searching flights, hotels, and holidays on Safarsetu.',
      canonicalPath: window.location.pathname,
      noIndex: true,
    });
  }, []);

  return (
    <main className="mx-auto max-w-[680px] px-4 py-24 text-center space-y-5">
      <div className="font-mono text-6xl font-bold text-brand-900/20 dark:text-accent-500/30">404</div>
      <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">This route isn’t on our map</h1>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        The page may have moved or the URL may contain a typo. Jump back to live flight, hotel, or holiday searches below.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
        <Link to="/" className="inline-flex items-center gap-1.5 rounded-xl bg-brand-900 dark:bg-accent-500 text-white px-5 py-2.5 text-xs font-semibold">
          <Home className="h-4 w-4" /> Home
        </Link>
        <Link to="/flights/search" className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
          <Plane className="h-4 w-4" /> Search Flights
        </Link>
        <Link to="/hotels/search" className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
          <Compass className="h-4 w-4" /> Explore Hotels
        </Link>
      </div>
    </main>
  );
}
