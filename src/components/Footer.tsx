import { Link } from 'react-router-dom';
import { useTravelStore } from '../store/useTravelStore.ts';
import { COPY } from '../utils/i18n.ts';
import { BrandMark } from './BrandMark.tsx';

export function Footer() {
  const { language, setActiveMode } = useTravelStore();
  const t = COPY[language];

  return (
    <footer className="mt-20 bg-[#071F3D] text-slate-300">
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 py-14">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <BrandMark inverted label={t.brand} />
            <p className="mt-4 text-sm leading-relaxed text-slate-300/85 max-w-xs">
              Original Indian travel platform built for honest fare breakups, dependable local stays, and 24×7 human support across English and Hindi.
            </p>
            <div className="mt-5 flex items-center gap-3 text-xs font-medium text-slate-300">
              <a href="#top" className="hover:text-white transition-colors">Instagram</a>
              <span aria-hidden="true">·</span>
              <a href="#top" className="hover:text-white transition-colors">X</a>
              <span aria-hidden="true">·</span>
              <a href="#top" className="hover:text-white transition-colors">LinkedIn</a>
            </div>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-white">Plan &amp; Book</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/flights" onClick={() => setActiveMode('flights')} className="hover:text-white transition-colors">
                  Domestic &amp; International Flights
                </Link>
              </li>
              <li>
                <Link to="/hotels" onClick={() => setActiveMode('hotels')} className="hover:text-white transition-colors">
                  Verified Hotels &amp; Havelis
                </Link>
              </li>
              <li>
                <Link to="/holidays" onClick={() => setActiveMode('holidays')} className="hover:text-white transition-colors">
                  Curated Holiday Packages
                </Link>
              </li>
              <li>
                <Link to="/trains" onClick={() => setActiveMode('trains')} className="hover:text-white transition-colors">
                  Trains, Outstation Cabs &amp; Buses
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-white">Support &amp; Policies</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><Link to="/my-trips" className="hover:text-white transition-colors">Manage My Trips</Link></li>
              <li><a href="#why-safarsetu" className="hover:text-white transition-colors">Cancellation &amp; Refund Rules</a></li>
              <li><a href="#why-safarsetu" className="hover:text-white transition-colors">Privacy &amp; Data Protection</a></li>
              <li><a href="/privacy" className="hover:text-white transition-colors">Privacy Policy</a></li>
              <li><a href="/terms" className="hover:text-white transition-colors">Terms of Service</a></li>
              <li><a href="/sitemap.xml" className="hover:text-white transition-colors">XML Sitemap</a></li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-white">Accepted Payments</h3>
            <p className="mt-4 text-xs leading-relaxed text-slate-300/80">
              Instant refunds supported to original source and Safarsetu wallet.
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-xs font-mono text-white/90">
              {['UPI', 'Visa', 'Mastercard', 'RuPay', 'Netbanking'].map((method) => (
                <span
                  key={method}
                  className="rounded border border-white/15 bg-white/5 px-2.5 py-1"
                >
                  {method}
                </span>
              ))}
            </div>
            <p className="mt-5 text-xs text-slate-400">
              24×7 Support: <span className="font-mono text-slate-200">1800-102-7237</span>
            </p>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-400">
          <p>© 2026 Safarsetu Travel Pvt. Ltd. All rights reserved.</p>
          <p>Production-ready release · Secure Checkout · GST Compliant</p>
        </div>
      </div>
    </footer>
  );
}
