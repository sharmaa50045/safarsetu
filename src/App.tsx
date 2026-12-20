import { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { AuthPreviewModal } from './components/AuthPreviewModal.tsx';
import { CookieConsentBanner } from './components/CookieConsentBanner.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Footer } from './components/Footer.tsx';
import { Header } from './components/Header.tsx';
import { Toast } from './components/Toast.tsx';
import { authApi, registerSessionExpiredHandler } from './services/authApi.ts';
import { useAuthStore } from './store/useAuthStore.ts';
import { useTravelStore } from './store/useTravelStore.ts';

const HomePage = lazy(() => import('./pages/HomePage.tsx'));
const FlightResultsPage = lazy(() => import('./pages/FlightResultsPage.tsx'));
const HotelListingPage = lazy(() => import('./pages/HotelListingPage.tsx'));
const HotelDetailPage = lazy(() => import('./pages/HotelDetailPage.tsx'));
const HolidayListingPage = lazy(() => import('./pages/HolidayListingPage.tsx'));
const HolidayDetailPage = lazy(() => import('./pages/HolidayDetailPage.tsx'));
const SearchResultsPreviewPage = lazy(() => import('./pages/SearchResultsPreviewPage.tsx'));
const MyTripsPage = lazy(() => import('./pages/MyTripsPage.tsx'));
const BookingCheckoutPage = lazy(() => import('./pages/BookingCheckoutPage.tsx'));
const BookingConfirmationPage = lazy(() => import('./pages/BookingConfirmationPage.tsx'));
const AuthPage = lazy(() => import('./pages/AuthPage.tsx'));
const AccountDashboardPage = lazy(() => import('./pages/AccountDashboardPage.tsx'));
const AdminLoginPage = lazy(() => import('./pages/admin/AdminLoginPage.tsx'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout.tsx'));
const LegalPage = lazy(() => import('./pages/LegalPage.tsx'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.tsx'));
const FlightRouteLandingPage = lazy(() =>
  import('./pages/ProgrammaticRoutePage.tsx').then((m) => ({ default: m.FlightRouteLandingPage })),
);
const HotelCityLandingPage = lazy(() =>
  import('./pages/ProgrammaticRoutePage.tsx').then((m) => ({ default: m.HotelCityLandingPage })),
);

function PageSkeleton() {
  return (
    <div className="mx-auto max-w-[1160px] px-4 sm:px-6 py-16 space-y-6">
      <div className="h-10 w-64 rounded-xl bg-slate-200/80 dark:bg-slate-800 animate-pulse" />
      <div className="h-64 rounded-2xl bg-slate-200/80 dark:bg-slate-800 animate-pulse" />
    </div>
  );
}

function AppShell() {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');
  const [maintenance, setMaintenance] = useState<{ enabled: boolean; message: string } | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/public/site-config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.maintenanceMode) {
          setMaintenance({
            enabled: true,
            message: String(data.maintenanceMessage || 'Scheduled maintenance is in progress. Bookings will resume shortly.'),
          });
        } else {
          setMaintenance(null);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [location.pathname]);

  if (isAdminRoute) {
    return (
      <Suspense fallback={<PageSkeleton />}>
        <Routes>
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin/*" element={<AdminLayout />} />
        </Routes>
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8FC] text-[#0F1E36] dark:bg-[#0B1220] dark:text-[#EDF2FA] transition-colors">
      {maintenance?.enabled && (
        <div className="bg-amber-500 text-slate-950 px-4 py-2 text-xs font-semibold flex flex-wrap items-center justify-center gap-3 text-center">
          <span>{maintenance.message}</span>
          <Link to="/admin" className="underline font-bold">
            Admin Console
          </Link>
        </div>
      )}
      <Header />
      <div className="flex-1">
        <Suspense fallback={<PageSkeleton />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/flights" element={<FlightResultsPage />} />
            <Route path="/flights/search" element={<FlightResultsPage />} />
            <Route path="/flights/:routeSlug" element={<FlightRouteLandingPage />} />
            <Route path="/hotels" element={<HotelListingPage />} />
            <Route path="/hotels/search" element={<HotelListingPage />} />
            <Route path="/hotels/:citySlug" element={<HotelCityLandingPage />} />
            <Route path="/hotels/:citySlug/:id" element={<HotelDetailPage />} />
            <Route path="/holidays" element={<HolidayListingPage />} />
            <Route path="/holidays/:id" element={<HolidayDetailPage />} />
            <Route path="/trains" element={<SearchResultsPreviewPage mode="trains" />} />
            <Route path="/cabs" element={<SearchResultsPreviewPage mode="cabs" />} />
            <Route path="/bus" element={<SearchResultsPreviewPage mode="bus" />} />
            <Route path="/book" element={<BookingCheckoutPage />} />
            <Route path="/booking/:id/confirmation" element={<BookingConfirmationPage />} />
            <Route path="/my-trips" element={<MyTripsPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/login" element={<AuthPage defaultMode="login" />} />
            <Route path="/signup" element={<AuthPage defaultMode="signup" />} />
            <Route path="/reset-password" element={<AuthPage defaultMode="forgot" />} />
            <Route path="/verify-email" element={<AuthPage defaultMode="verify" />} />
            <Route path="/account" element={<AccountDashboardPage />} />
            <Route path="/account/:section" element={<AccountDashboardPage />} />
            <Route path="/privacy" element={<LegalPage type="privacy" />} />
            <Route path="/terms" element={<LegalPage type="terms" />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </div>
      <Footer />
      <AuthPreviewModal />
      <CookieConsentBanner />
      <Toast />
    </div>
  );
}

export default function App() {
  const { setUser, setInitialized, setSessionExpiredNotice } = useAuthStore();
  const { setAuthModalOpen } = useTravelStore();

  useEffect(() => {
    registerSessionExpiredHandler(() => {
      setSessionExpiredNotice(true);
      setAuthModalOpen(true);
    });

    let active = true;
    authApi
      .me()
      .then((res) => {
        if (active && res.user) setUser(res.user);
        else if (active) setInitialized(true);
      })
      .catch(() => {
        if (active) setInitialized(true);
      });

    return () => {
      active = false;
    };
  }, [setUser, setInitialized, setSessionExpiredNotice, setAuthModalOpen]);

  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </ErrorBoundary>
  );
}
