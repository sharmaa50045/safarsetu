import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { applyClientSeo } from '../utils/seo.ts';

export function LegalPage({ type }: { type: 'privacy' | 'terms' }) {
  const isPrivacy = type === 'privacy';

  useEffect(() => {
    applyClientSeo({
      title: isPrivacy ? 'Privacy Policy & DPDP Rights | Safarsetu' : 'Terms of Service & Cancellation Rules | Safarsetu',
      description: isPrivacy
        ? 'How Safarsetu protects personal data under India DPDP Act and GDPR, including export and deletion rights.'
        : 'Safarsetu terms covering flight/hotel bookings, GST invoicing, payment security, and refund policies.',
      canonicalPath: isPrivacy ? '/privacy' : '/terms',
    });
  }, [isPrivacy]);

  return (
    <main className="mx-auto max-w-[820px] px-4 sm:px-6 py-12 space-y-6">
      <div className="space-y-2 border-b border-slate-200 dark:border-slate-800 pb-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-accent-600 dark:text-accent-400">Legal & Compliance</p>
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
          {isPrivacy ? 'Privacy Policy' : 'Terms of Service'}
        </h1>
        <p className="text-xs text-slate-500">Effective date: December 2026 · Aligned with India DPDP Act 2023 & GDPR principles</p>
      </div>

      {isPrivacy ? (
        <article className="space-y-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <section className="space-y-1.5">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">1. Data We Collect</h2>
            <p>We collect only information required to fulfill bookings: traveller names, contact email/mobile, optional GSTIN for business invoices, and encrypted passport details strictly for international itineraries. Raw payment card numbers and CVVs are never stored on our servers.</p>
          </section>
          <section className="space-y-1.5">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">2. Security & Encryption</h2>
            <p>Sensitive fields such as passport numbers are encrypted at rest with AES-256-GCM. Passwords use salted bcrypt hashing, and authenticated sessions rely on rotating HttpOnly cookies.</p>
          </section>
          <section className="space-y-1.5">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">3. Retention & Backups</h2>
            <p>Tax-compliant booking records are retained per statutory Indian GST guidelines (up to 8 years). Expired OTPs, reset tokens, and revoked sessions are purged automatically.</p>
          </section>
          <section className="space-y-1.5">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">4. Your Rights (Export & Deletion)</h2>
            <p>
              You may download a machine-readable JSON copy of your profile or request permanent account anonymization at any time from{' '}
              <Link to="/account/profile" className="font-semibold underline text-brand-800 dark:text-accent-400">
                Account → Profile & Security
              </Link>
              .
            </p>
          </section>
        </article>
      ) : (
        <article className="space-y-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <section className="space-y-1.5">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">1. Fare Accuracy & Seat Holds</h2>
            <p>Displayed fares are recomputed server-side in integer paise prior to payment. Selected seats and hotel rooms remain held for 15 minutes during checkout.</p>
          </section>
          <section className="space-y-1.5">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">2. Cancellations & Refunds</h2>
            <p>Eligible cancellations display an exact fee and net refund preview before confirmation. Convenience fees are non-refundable unless an airline/hotel waives the booking entirely.</p>
          </section>
          <section className="space-y-1.5">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">3. GST & Invoices</h2>
            <p>Provide a valid 15-character GSTIN during checkout to capture corporate tax details on your downloadable e-ticket/invoice.</p>
          </section>
          <section className="space-y-1.5">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">4. Acceptable Use</h2>
            <p>Automated scraping, abusive OTP/login attempts, and unauthorized access to other users’ itineraries are strictly prohibited and rate-limited.</p>
          </section>
        </article>
      )}
    </main>
  );
}

export default LegalPage;
