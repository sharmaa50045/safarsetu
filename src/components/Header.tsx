import { ChevronDown, Globe, LogOut, Menu, Moon, Sun, Ticket, User, Wallet, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { authApi } from '../services/authApi.ts';
import { useAuthStore } from '../store/useAuthStore.ts';
import { useTravelStore } from '../store/useTravelStore.ts';
import type { CurrencyCode, TravelMode } from '../types/travel.ts';
import { COPY } from '../utils/i18n.ts';
import { CURRENCY_META } from '../utils/pricing.ts';
import { BrandMark } from './BrandMark.tsx';

const NAV_MODES: TravelMode[] = ['flights', 'hotels', 'holidays', 'trains', 'cabs', 'bus'];
const CURRENCIES: CurrencyCode[] = ['INR', 'USD', 'EUR', 'GBP', 'AED'];

export function Header() {
  const {
    activeMode,
    setActiveMode,
    language,
    setLanguage,
    currency,
    setCurrency,
    darkMode,
    toggleDarkMode,
    setAuthModalOpen,
    showToast,
  } = useTravelStore();
  const { user: authUser, clearAuth } = useAuthStore();

  const t = COPY[language];
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const currencyRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (currencyRef.current && !currencyRef.current.contains(e.target as Node)) {
        setCurrencyOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const handleLogout = async () => {
    setAccountMenuOpen(false);
    setMenuOpen(false);
    try {
      await authApi.logout();
    } catch {
      // ignore network errors during logout
    }
    clearAuth();
    showToast('Signed out of Safarsetu.');
    if (location.pathname.startsWith('/account')) {
      navigate('/');
    }
  };

  const handleModeClick = (mode: TravelMode) => {
    setActiveMode(mode);
    setMenuOpen(false);
    if (location.pathname !== '/') {
      navigate('/');
      window.setTimeout(() => {
        document.getElementById('search-widget')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
    } else {
      document.getElementById('search-widget')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <header className="sticky top-0 z-40 h-16 w-full border-b border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-[#0D1628]/95 backdrop-blur-md transition-colors">
      <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8">
        <Link to="/" onClick={() => setMenuOpen(false)} className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700 rounded-md">
          <BrandMark label={t.brand} />
        </Link>

        <nav aria-label="Primary travel services" className="hidden lg:flex items-center gap-6">
          {NAV_MODES.map((mode) => {
            const isActive = location.pathname === '/' && activeMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => handleModeClick(mode)}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700 rounded-sm ${
                  isActive
                    ? 'text-brand-900 dark:text-white'
                    : 'text-slate-600 hover:text-brand-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {t.nav[mode]}
                {isActive && (
                  <span className="absolute inset-x-0 -bottom-[1px] h-[2px] bg-accent-500 rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
            aria-label="Toggle language between English and Hindi"
            className="inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Globe className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            <span>{language === 'en' ? 'EN / हि' : 'हि / EN'}</span>
          </button>

          <div className="relative" ref={currencyRef}>
            <button
              type="button"
              onClick={() => setCurrencyOpen((o) => !o)}
              aria-expanded={currencyOpen}
              aria-haspopup="listbox"
              className="inline-flex h-9 items-center gap-1 rounded-md px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer font-mono tabular-nums"
            >
              <span>{currency}</span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            </button>
            {currencyOpen && (
              <div
                role="listbox"
                aria-label="Select currency"
                className="absolute right-0 mt-1.5 w-36 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111D35] p-1 shadow-lg z-50"
              >
                {CURRENCIES.map((code) => (
                  <button
                    key={code}
                    type="button"
                    role="option"
                    aria-selected={currency === code}
                    onClick={() => {
                      setCurrency(code);
                      setCurrencyOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      currency === code
                        ? 'bg-brand-50 text-brand-900 dark:bg-brand-900/40 dark:text-white'
                        : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="font-mono">{code}</span>
                    <span className="text-slate-500 dark:text-slate-400">{CURRENCY_META[code].symbol.trim()}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <Link
            to="/my-trips"
            className="text-xs font-medium text-slate-700 hover:text-brand-900 dark:text-slate-200 dark:hover:text-white px-2 py-2 whitespace-nowrap shrink-0 transition-colors"
          >
            {t.myTrips}
          </Link>

          {authUser ? (
            <div className="relative" ref={accountRef}>
              <button
                type="button"
                onClick={() => setAccountMenuOpen((o) => !o)}
                aria-expanded={accountMenuOpen}
                aria-haspopup="menu"
                className="inline-flex h-9 items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101B31] pl-1 pr-3 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
              >
                {authUser.avatarUrl ? (
                  <img src={authUser.avatarUrl} alt={authUser.fullName} className="h-7 w-7 rounded-full object-cover" />
                ) : (
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-brand-900 text-white text-[11px] font-bold">
                    {authUser.fullName.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="max-w-[96px] truncate">{authUser.fullName.split(' ')[0]}</span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
              </button>
              {accountMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-52 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111D35] p-1.5 shadow-lg z-50"
                >
                  <div className="px-2.5 py-2 border-b border-slate-100 dark:border-slate-800 mb-1">
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{authUser.fullName}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{authUser.email}</div>
                  </div>
                  <Link
                    to="/account/bookings"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Ticket className="h-3.5 w-3.5" />
                    My Trips
                  </Link>
                  <Link
                    to="/account/wallet"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    Wallet &amp; Rewards
                  </Link>
                  <Link
                    to="/account/profile"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <User className="h-3.5 w-3.5" />
                    Profile &amp; Settings
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-1 flex w-full items-center gap-2 border-t border-slate-100 dark:border-slate-800 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Logout
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="inline-flex h-9 items-center justify-center rounded-lg bg-brand-900 hover:bg-brand-800 dark:bg-accent-500 dark:hover:bg-accent-600 px-4 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-brand-900"
            >
              {t.loginCta}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          className="inline-flex md:hidden h-10 w-10 items-center justify-center rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {menuOpen && (
        <div className="md:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1628] px-4 py-4 shadow-lg">
          <div className="grid grid-cols-3 gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
            {NAV_MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => handleModeClick(mode)}
                className={`rounded-lg py-2.5 px-2 text-xs font-medium text-center cursor-pointer transition-colors ${
                  activeMode === mode
                    ? 'bg-brand-900 text-white'
                    : 'bg-slate-50 text-slate-700 dark:bg-slate-800/70 dark:text-slate-200'
                }`}
              >
                {t.nav[mode]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
                className="rounded-md border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {language === 'en' ? 'हिंदी' : 'English'}
              </button>
              <select
                aria-label="Currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="rounded-md border border-slate-200 dark:border-slate-700 bg-transparent px-2.5 py-2 text-xs font-mono text-slate-700 dark:text-slate-200"
              >
                {CURRENCIES.map((code) => (
                  <option key={code} value={code} className="text-slate-900">
                    {code}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={toggleDarkMode}
                aria-label="Toggle theme"
                className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
            <div className="flex flex-col gap-2 w-full">
              {authUser ? (
                <>
                  <div className="flex items-center gap-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 px-3 py-2">
                    {authUser.avatarUrl ? (
                      <img src={authUser.avatarUrl} alt={authUser.fullName} className="h-8 w-8 rounded-full object-cover" />
                    ) : (
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-brand-900 text-white text-xs font-bold">
                        {authUser.fullName.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{authUser.fullName}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{authUser.email}</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      to="/account"
                      onClick={() => setMenuOpen(false)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 py-2.5 text-center text-xs font-semibold text-slate-800 dark:text-slate-100"
                    >
                      Dashboard
                    </Link>
                    <Link
                      to="/account/bookings"
                      onClick={() => setMenuOpen(false)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 py-2.5 text-center text-xs font-semibold text-slate-800 dark:text-slate-100"
                    >
                      {t.myTrips}
                    </Link>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full rounded-lg border border-rose-200 dark:border-rose-900/60 py-2.5 text-center text-xs font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
                  >
                    Logout
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-2 w-full">
                  <Link
                    to="/my-trips"
                    onClick={() => setMenuOpen(false)}
                    className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 py-2.5 text-center text-xs font-semibold text-slate-800 dark:text-slate-100"
                  >
                    {t.myTrips}
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setAuthModalOpen(true);
                    }}
                    className="flex-1 rounded-lg bg-brand-900 dark:bg-accent-500 py-2.5 text-center text-xs font-semibold text-white cursor-pointer"
                  >
                    {t.loginCta}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
