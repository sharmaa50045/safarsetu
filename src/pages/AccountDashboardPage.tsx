import {
  ArrowRight,
  Bell,
  CalendarClock,
  CreditCard,
  Gift,
  Heart,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Plane,
  Ticket,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { BookingsSection } from '../components/account/BookingsSection.tsx';
import { PaymentsSection } from '../components/account/PaymentsSection.tsx';
import { PreferencesSection } from '../components/account/PreferencesSection.tsx';
import { ProfileSection } from '../components/account/ProfileSection.tsx';
import { SupportSection } from '../components/account/SupportSection.tsx';
import { TravellersSection } from '../components/account/TravellersSection.tsx';
import { WalletSection } from '../components/account/WalletSection.tsx';
import { WishlistSection } from '../components/account/WishlistSection.tsx';
import { authApi } from '../services/authApi.ts';
import { useAuthStore } from '../store/useAuthStore.ts';
import { useTravelStore } from '../store/useTravelStore.ts';
import type { BookingRecord } from '../types/booking.ts';
import { formatPaise } from '../utils/priceEngine.ts';

type SectionKey =
  | 'overview'
  | 'bookings'
  | 'profile'
  | 'travellers'
  | 'wallet'
  | 'wishlist'
  | 'payments'
  | 'preferences'
  | 'support';

const NAV_ITEMS: { key: SectionKey; label: string; shortLabel: string; icon: typeof LayoutDashboard }[] = [
  { key: 'overview', label: 'Overview', shortLabel: 'Home', icon: LayoutDashboard },
  { key: 'bookings', label: 'My Bookings', shortLabel: 'Trips', icon: Ticket },
  { key: 'profile', label: 'Profile & Security', shortLabel: 'Profile', icon: User },
  { key: 'travellers', label: 'Saved Travellers', shortLabel: 'People', icon: Users },
  { key: 'wallet', label: 'Wallet & Rewards', shortLabel: 'Wallet', icon: Wallet },
  { key: 'wishlist', label: 'Wishlist', shortLabel: 'Saved', icon: Heart },
  { key: 'payments', label: 'Saved Payments', shortLabel: 'Cards', icon: CreditCard },
  { key: 'preferences', label: 'Preferences', shortLabel: 'Alerts', icon: Bell },
  { key: 'support', label: 'Help & Support', shortLabel: 'Help', icon: LifeBuoy },
];

const MOBILE_PRIMARY_KEYS: SectionKey[] = ['overview', 'bookings', 'wallet', 'wishlist', 'profile'];

const RECOMMENDED_OFFERS = [
  { title: 'Goa Beach Escape', desc: 'Save up to ₹2,000 with code GOA2000', to: '/holidays?destination=Goa' },
  { title: 'Domestic Flight Sale', desc: 'Flat 12% off on return flights above ₹6,000', to: '/flights/search?from=DEL&to=BOM' },
  { title: 'Weekend Stays in Udaipur', desc: 'Complimentary breakfast on heritage suites', to: '/hotels/search?city=Udaipur' },
];

function OverviewSection({ onNavigate }: { onNavigate: (s: SectionKey) => void }) {
  const { user } = useAuthStore();
  const { currency } = useTravelStore();
  const [totalTrips, setTotalTrips] = useState(0);
  const [upcoming, setUpcoming] = useState<BookingRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      authApi.getProfile().catch(() => null),
      authApi.getMyBookings({ tab: 'upcoming', page: 1, pageSize: 1 }).catch(() => null),
    ])
      .then(([profileRes, bookingRes]) => {
        if (!active) return;
        if (profileRes?.stats) setTotalTrips(profileRes.stats.bookingsCount);
        if (bookingRes?.items?.[0]) setUpcoming(bookingRes.items[0]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!user) return null;
  const firstName = user.fullName.split(' ')[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Welcome back, {firstName}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Here&apos;s your travel snapshot, upcoming journeys, and rewards balance.
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-900 hover:bg-brand-800 dark:bg-accent-500 text-white px-4 py-2 text-xs font-semibold shrink-0 self-start sm:self-auto"
        >
          <Plane className="h-3.5 w-3.5" /> Book a New Trip
        </Link>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('bookings')}
          className="text-left rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Ticket className="h-4 w-4 text-brand-700 dark:text-brand-300" /> Total Trips
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : totalTrips}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('wallet')}
          className="text-left rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Wallet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> Wallet Balance
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatPaise(user.walletBalancePaise, currency)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('wallet')}
          className="text-left rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Gift className="h-4 w-4 text-accent-500" /> Reward Points
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {user.rewardPoints.toLocaleString('en-IN')} pts
          </div>
        </button>
      </div>

      {/* Upcoming trip highlight */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Next Upcoming Trip</h2>
          <button
            type="button"
            onClick={() => onNavigate('bookings')}
            className="text-xs font-semibold text-brand-800 dark:text-brand-300 hover:underline cursor-pointer"
          >
            View all bookings
          </button>
        </div>

        {loading ? (
          <div className="h-20 rounded-lg bg-slate-100 dark:bg-slate-800/60 animate-pulse" />
        ) : upcoming ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 p-4">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">{upcoming.snapshot.title}</span>
                <span className="rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 px-2 py-0.5 text-[11px] font-semibold">
                  {upcoming.status}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {upcoming.snapshot.subtitle} · Travel date <span className="font-mono tabular-nums">{upcoming.snapshot.travelDate}</span>
              </p>
            </div>
            <Link
              to={`/booking/${encodeURIComponent(upcoming.id)}/confirmation`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-900 text-white dark:bg-accent-500 px-4 py-2 text-xs font-semibold shrink-0 self-start sm:self-auto"
            >
              View Ticket <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 p-4">
            <div className="flex items-center gap-3">
              <CalendarClock className="h-5 w-5 text-slate-400 shrink-0" />
              <p className="text-xs text-slate-600 dark:text-slate-300">
                No upcoming journeys scheduled yet. Ready for your next getaway?
              </p>
            </div>
            <Link
              to="/holidays"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-800 dark:text-brand-300 hover:underline shrink-0"
            >
              Explore packages <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
      </div>

      {/* Verification reminder if unverified */}
      {(!user.emailVerified || (user.phone && !user.mobileVerified)) && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="text-amber-800 dark:text-amber-200">
            <strong>Complete verification:</strong> Verify your email and mobile number to automatically link past guest bookings.
          </div>
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="rounded-lg bg-amber-600 text-white px-3.5 py-1.5 font-semibold shrink-0 cursor-pointer self-start sm:self-auto"
          >
            Verify Now
          </button>
        </div>
      )}

      {/* Recommended offers */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Recommended for You</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {RECOMMENDED_OFFERS.map((offer) => (
            <Link
              key={offer.title}
              to={offer.to}
              className="group rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-4 flex flex-col justify-between gap-3 hover:border-brand-700/40 dark:hover:border-accent-500/40 transition-colors"
            >
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-brand-800 dark:group-hover:text-accent-400">
                  {offer.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{offer.desc}</p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-800 dark:text-brand-300">
                Explore <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function AccountDashboardPage() {
  const { section } = useParams<{ section?: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, initialized, clearAuth, setRedirectAfterAuth } = useAuthStore();
  const { setAuthModalOpen, showToast } = useTravelStore();

  const activeSection: SectionKey = NAV_ITEMS.some((i) => i.key === section)
    ? (section as SectionKey)
    : 'overview';

  const goSection = (key: SectionKey) => {
    navigate(key === 'overview' ? '/account' : `/account/${key}`);
  };

  useEffect(() => {
    if (initialized && !user) {
      setRedirectAfterAuth(location.pathname + location.search);
    }
  }, [initialized, user, location.pathname, location.search, setRedirectAfterAuth]);

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // ignore
    }
    clearAuth();
    showToast('Signed out of Safarsetu.');
    navigate('/');
  };

  if (!initialized) {
    return (
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 py-16">
        <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 dark:bg-brand-950/50 text-brand-900 dark:text-brand-200">
          <User className="h-6 w-6" />
        </div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Sign in to your account
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Access your bookings, saved travellers, wallet credits, wishlist, and support tickets.
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="rounded-lg bg-brand-900 hover:bg-brand-800 dark:bg-accent-500 text-white px-5 py-2.5 text-sm font-semibold cursor-pointer"
          >
            Sign In / Sign Up
          </button>
          <Link
            to={`/login?redirect=${encodeURIComponent(location.pathname)}`}
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200"
          >
            Full Login Page
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[1280px] px-4 sm:px-6 py-6 pb-24 lg:pb-12">
      <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
        {/* Desktop Sidebar (248px) */}
        <aside className="hidden lg:flex lg:flex-col w-[248px] shrink-0 gap-4">
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-4">
            <div className="flex items-center gap-3">
              {user.avatarUrl ? (
                <img src={user.avatarUrl} alt={user.fullName} className="h-10 w-10 rounded-full object-cover shrink-0" />
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-900 text-white text-sm font-bold">
                  {user.fullName.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{user.fullName}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{user.email}</div>
              </div>
            </div>
          </div>

          <nav aria-label="Account navigation" className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-2 space-y-0.5">
            {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
              const active = activeSection === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => goSection(key)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-brand-900 text-white dark:bg-accent-500'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleLogout}
              className="mt-2 flex w-full items-center gap-2.5 border-t border-slate-100 dark:border-slate-800 rounded-lg px-3 py-2.5 text-sm font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30 cursor-pointer"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>Logout</span>
            </button>
          </nav>
        </aside>

        {/* Mobile secondary section strip */}
        <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
          {NAV_ITEMS.map(({ key, label }) => {
            const active = activeSection === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => goSection(key)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  active
                    ? 'bg-brand-900 text-white dark:bg-accent-500'
                    : 'bg-white dark:bg-[#0F1B30] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Main Panel */}
        <section className="flex-1 min-w-0">
          {activeSection === 'overview' && <OverviewSection onNavigate={goSection} />}
          {activeSection === 'bookings' && <BookingsSection />}
          {activeSection === 'profile' && <ProfileSection />}
          {activeSection === 'travellers' && <TravellersSection />}
          {activeSection === 'wallet' && <WalletSection />}
          {activeSection === 'wishlist' && <WishlistSection />}
          {activeSection === 'payments' && <PaymentsSection />}
          {activeSection === 'preferences' && <PreferencesSection />}
          {activeSection === 'support' && <SupportSection />}
        </section>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Account quick navigation"
        className="lg:hidden fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0D1628]/95 backdrop-blur-md px-1 py-2"
      >
        {NAV_ITEMS.filter((i) => MOBILE_PRIMARY_KEYS.includes(i.key)).map(({ key, shortLabel, icon: Icon }) => {
          const active = activeSection === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => goSection(key)}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-medium cursor-pointer ${
                active ? 'text-brand-900 dark:text-accent-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </main>
  );
}
