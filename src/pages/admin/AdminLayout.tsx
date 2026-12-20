import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  ClipboardList,
  CreditCard,
  FileText,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Palmtree,
  PanelLeftClose,
  PanelLeftOpen,
  Plane,
  Search,
  Settings,
  ShieldAlert,
  Sun,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { GlobalSearchModal } from '../../components/admin/GlobalSearchModal.tsx';
import { BrandMark } from '../../components/BrandMark.tsx';
import { adminApi } from '../../services/adminApi.ts';
import { useAdminStore } from '../../store/useAdminStore.ts';
import { useTravelStore } from '../../store/useTravelStore.ts';
import type { AdminPermission } from '../../types/admin.ts';
import { ROLE_LABELS, hasAdminPermission } from '../../utils/adminPermissions.ts';
import { AdminDashboardHome } from './AdminDashboardHome.tsx';
import { CmsModule, NotificationsModule, OffersModule, ReviewsModule, SupportModule } from './modules/GrowthAndContentModules.tsx';
import { FlightsModule, HotelsModule, PackagesModule } from './modules/InventoryModules.tsx';
import { BookingsModule, PaymentsModule, UsersModule } from './modules/OperationsModules.tsx';
import { AuditLogModule, ReportsModule, SettingsModule } from './modules/SystemAndReportsModules.tsx';

interface NavEntry {
  id: string;
  label: string;
  path: string;
  category: string;
  permission: AdminPermission;
  icon: ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavEntry[] = [
  { id: 'home', label: 'Overview', path: '/admin', category: 'Core', permission: 'dashboard:view', icon: LayoutDashboard },
  { id: 'flights', label: 'Flights', path: '/admin/flights', category: 'Inventory', permission: 'flights:read', icon: Plane },
  { id: 'hotels', label: 'Hotels', path: '/admin/hotels', category: 'Inventory', permission: 'hotels:read', icon: Building2 },
  { id: 'packages', label: 'Holidays', path: '/admin/packages', category: 'Inventory', permission: 'packages:read', icon: Palmtree },
  { id: 'bookings', label: 'Bookings', path: '/admin/bookings', category: 'Operations', permission: 'bookings:read', icon: Briefcase },
  { id: 'payments', label: 'Payments & Refunds', path: '/admin/payments', category: 'Finance', permission: 'finance:read', icon: CreditCard },
  { id: 'users', label: 'Users', path: '/admin/users', category: 'Operations', permission: 'users:read', icon: Users },
  { id: 'offers', label: 'Offers & Coupons', path: '/admin/offers', category: 'Growth', permission: 'offers:read', icon: Tag },
  { id: 'cms', label: 'Content CMS', path: '/admin/cms', category: 'Content', permission: 'cms:read', icon: FileText },
  { id: 'reviews', label: 'Reviews', path: '/admin/reviews', category: 'Content', permission: 'reviews:read', icon: MessageSquare },
  { id: 'support', label: 'Support Desk', path: '/admin/support', category: 'Operations', permission: 'support:read', icon: LifeBuoy },
  { id: 'notifications', label: 'Notifications', path: '/admin/notifications', category: 'Growth', permission: 'notifications:read', icon: Bell },
  { id: 'reports', label: 'Reports', path: '/admin/reports', category: 'Analytics', permission: 'reports:read', icon: BarChart3 },
  { id: 'audit', label: 'Audit Logs', path: '/admin/audit-logs', category: 'Security', permission: 'audit:read', icon: ClipboardList },
  { id: 'settings', label: 'Settings & Team', path: '/admin/settings', category: 'System', permission: 'settings:read', icon: Settings },
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { admin, initialized, sidebarCollapsed, toast, setAdmin, toggleSidebar, showAdminToast, clearAdminToast } = useAdminStore();
  const { darkMode, toggleDarkMode } = useTravelStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [timeoutMs, setTimeoutMs] = useState(30 * 60 * 1000);
  const lastActivityRef = useRef(Date.now());

  useEffect(() => {
    let active = true;
    adminApi
      .me()
      .then((res) => {
        if (!active) return;
        setAdmin(res.admin);
        if (res.inactivityTimeoutMs) setTimeoutMs(res.inactivityTimeoutMs);
      })
      .catch(() => {
        if (!active) return;
        setAdmin(null);
        navigate('/admin/login', { replace: true });
      });
    return () => {
      active = false;
    };
  }, [navigate, setAdmin]);

  // Global Cmd/Ctrl+K shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Inactivity timeout tracking
  const handleLogout = useCallback(
    async (allDevices = false) => {
      try {
        if (allDevices) await adminApi.logoutAll();
        else await adminApi.logout();
      } catch {
        // ignore network errors on sign out
      }
      setAdmin(null);
      navigate('/admin/login', { replace: true });
    },
    [navigate, setAdmin],
  );

  useEffect(() => {
    if (!admin) return;
    const touch = () => {
      lastActivityRef.current = Date.now();
    };
    const events = ['mousemove', 'keydown', 'click', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, touch, { passive: true }));
    const timer = window.setInterval(() => {
      if (Date.now() - lastActivityRef.current >= timeoutMs) {
        void handleLogout(false);
      }
    }, 60_000);
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, touch));
      window.clearInterval(timer);
    };
  }, [admin, timeoutMs, handleLogout]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(clearAdminToast, 5000);
    return () => window.clearTimeout(id);
  }, [toast, clearAdminToast]);

  const allowedNav = useMemo(() => {
    if (!admin) return [];
    return NAV_ITEMS.filter((item) => hasAdminPermission(admin.role, item.permission));
  }, [admin]);

  const currentNav = allowedNav.find((n) => (n.path === '/admin' ? location.pathname === '/admin' || location.pathname === '/admin/' : location.pathname.startsWith(n.path)));

  if (!initialized || !admin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8FC] dark:bg-[#0B1220]">
        <div className="text-xs font-medium text-slate-500">Verifying admin session...</div>
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-4 border-b border-slate-200/80 dark:border-slate-800">
        {!sidebarCollapsed && (
          <Link to="/admin" className="flex items-center gap-2">
            <BrandMark label="Safarsetu" />
          </Link>
        )}
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label="Toggle sidebar"
          className="hidden lg:flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden text-slate-500 cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-2.5 space-y-0.5">
        {allowedNav.map((item) => {
          const Icon = item.icon;
          const end = item.path === '/admin';
          return (
            <NavLink
              key={item.id}
              to={item.path}
              end={end}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-900 text-white dark:bg-accent-500'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70'
                } ${sidebarCollapsed ? 'justify-center' : ''}`
              }
              title={sidebarCollapsed ? item.label : undefined}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-slate-200/80 dark:border-slate-800 p-3 space-y-2">
        {!sidebarCollapsed && (
          <div className="px-1">
            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{admin.fullName}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{ROLE_LABELS[admin.role]}</div>
          </div>
        )}
        <div className={`flex items-center gap-1.5 ${sidebarCollapsed ? 'flex-col' : ''}`}>
          <button
            type="button"
            onClick={() => void handleLogout(false)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 py-1.5 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            {!sidebarCollapsed && 'Sign out'}
          </button>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => {
                showAdminToast('Revoking all active admin sessions...');
                void handleLogout(true);
              }}
              title="Logout from all devices"
              className="flex items-center justify-center rounded-lg border border-rose-200 dark:border-rose-900/50 py-1.5 px-2 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
            >
              All
            </button>
          )}
        </div>
      </div>
    </div>
  );

  const DeniedCard = ({ module }: { module: string }) => (
    <div className="rounded-xl border border-rose-200/70 dark:border-rose-900/40 bg-white dark:bg-[#0F1B30] p-8 text-center space-y-2">
      <ShieldAlert className="h-7 w-7 mx-auto text-rose-500" />
      <h2 className="text-base font-bold text-slate-900 dark:text-white">Access restricted</h2>
      <p className="text-xs text-slate-500">Your role ({ROLE_LABELS[admin.role]}) does not include permission for {module}.</p>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F6F8FC] text-[#0F1E36] dark:bg-[#0B1220] dark:text-[#EDF2FA]">
      {/* Desktop Sidebar */}
      <aside className={`hidden lg:block shrink-0 border-r border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] transition-all ${sidebarCollapsed ? 'w-[68px]' : 'w-60'}`}>
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-white dark:bg-[#0F1B30] shadow-xl">{sidebarContent}</div>
          <div className="flex-1 bg-slate-950/50" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0F1B30]/95 backdrop-blur px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Admin <span className="mx-1">/</span> <span className="font-semibold text-slate-900 dark:text-white">{currentNav?.label || 'Dashboard'}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#101D35] px-2.5 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Quick jump</span>
              <kbd className="rounded bg-white dark:bg-slate-800 px-1 text-[10px] font-mono border border-slate-200 dark:border-slate-700">⌘K</kbd>
            </button>
            <Link
              to="/"
              className="hidden md:inline-flex items-center h-8 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Public Site
            </Link>
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="Toggle dark mode"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          <Routes>
            <Route index element={hasAdminPermission(admin.role, 'dashboard:view') ? <AdminDashboardHome /> : <DeniedCard module="Overview" />} />
            <Route path="flights" element={hasAdminPermission(admin.role, 'flights:read') ? <FlightsModule /> : <DeniedCard module="Flights" />} />
            <Route path="hotels" element={hasAdminPermission(admin.role, 'hotels:read') ? <HotelsModule /> : <DeniedCard module="Hotels" />} />
            <Route path="packages" element={hasAdminPermission(admin.role, 'packages:read') ? <PackagesModule /> : <DeniedCard module="Holidays" />} />
            <Route path="bookings" element={hasAdminPermission(admin.role, 'bookings:read') ? <BookingsModule /> : <DeniedCard module="Bookings" />} />
            <Route path="payments" element={hasAdminPermission(admin.role, 'finance:read') ? <PaymentsModule /> : <DeniedCard module="Payments & Refunds" />} />
            <Route path="users" element={hasAdminPermission(admin.role, 'users:read') ? <UsersModule /> : <DeniedCard module="Users" />} />
            <Route path="offers" element={hasAdminPermission(admin.role, 'offers:read') ? <OffersModule /> : <DeniedCard module="Offers & Coupons" />} />
            <Route path="cms" element={hasAdminPermission(admin.role, 'cms:read') ? <CmsModule /> : <DeniedCard module="Content CMS" />} />
            <Route path="reviews" element={hasAdminPermission(admin.role, 'reviews:read') ? <ReviewsModule /> : <DeniedCard module="Reviews" />} />
            <Route path="support" element={hasAdminPermission(admin.role, 'support:read') ? <SupportModule /> : <DeniedCard module="Support Desk" />} />
            <Route path="notifications" element={hasAdminPermission(admin.role, 'notifications:read') ? <NotificationsModule /> : <DeniedCard module="Notifications" />} />
            <Route path="reports" element={hasAdminPermission(admin.role, 'reports:read') ? <ReportsModule /> : <DeniedCard module="Reports" />} />
            <Route path="audit-logs" element={hasAdminPermission(admin.role, 'audit:read') ? <AuditLogModule /> : <DeniedCard module="Audit Logs" />} />
            <Route path="settings" element={hasAdminPermission(admin.role, 'settings:read') ? <SettingsModule /> : <DeniedCard module="Settings & Team" />} />
            <Route path="*" element={<AdminDashboardHome />} />
          </Routes>
        </main>
      </div>

      <GlobalSearchModal
        open={searchOpen}
        items={allowedNav.map((n) => ({ id: n.id, label: n.label, category: n.category, path: n.path }))}
        onClose={() => setSearchOpen(false)}
        onSelect={(path) => navigate(path)}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 px-4 py-2.5 text-xs font-medium shadow-lg"
        >
          <span>{toast.message}</span>
          {toast.undoLabel && toast.onUndo && (
            <button
              type="button"
              onClick={() => {
                toast.onUndo?.();
                clearAdminToast();
              }}
              className="font-bold text-accent-400 dark:text-brand-800 cursor-pointer"
            >
              {toast.undoLabel}
            </button>
          )}
          <button type="button" onClick={clearAdminToast} aria-label="Dismiss" className="opacity-60 hover:opacity-100 cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
