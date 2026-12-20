import { Bell, CheckCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { authApi } from '../../services/authApi.ts';
import { useAuthStore } from '../../store/useAuthStore.ts';
import { useTravelStore } from '../../store/useTravelStore.ts';
import type { UserNotificationRecord, UserPreferences } from '../../types/auth.ts';
import type { CurrencyCode } from '../../types/travel.ts';

export function PreferencesSection() {
  const { user, setUser } = useAuthStore();
  const { setLanguage, setCurrency, showToast } = useTravelStore();

  const [prefs, setPrefs] = useState<UserPreferences>(
    user?.preferences || {
      bookingAlerts: true,
      offerAlerts: true,
      emailNotifications: true,
      smsNotifications: true,
      language: 'en',
      currency: 'INR',
    },
  );
  const [saving, setSaving] = useState(false);

  const [notifs, setNotifs] = useState<UserNotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingNotifs, setLoadingNotifs] = useState(true);

  const loadNotifications = useCallback(async () => {
    setLoadingNotifs(true);
    try {
      const res = await authApi.getNotifications(1);
      setNotifs(res.items);
      setUnreadCount(res.unreadCount);
    } catch {
      // ignore non-critical error
    } finally {
      setLoadingNotifs(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleSave = async (next: UserPreferences) => {
    setPrefs(next);
    setSaving(true);
    try {
      const res = await authApi.updatePreferences(next);
      setUser(res.user);
      setLanguage(res.preferences.language);
      setCurrency(res.preferences.currency as CurrencyCode);
      showToast('Preferences saved.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await authApi.markNotificationsRead();
      setNotifs((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
      showToast('All notifications marked read.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update notifications.');
    }
  };

  const toggles: { key: keyof Pick<UserPreferences, 'bookingAlerts' | 'offerAlerts' | 'emailNotifications' | 'smsNotifications'>; title: string; desc: string }[] = [
    { key: 'bookingAlerts', title: 'Trip & Booking Alerts', desc: 'PNR updates, gate changes, check-in reminders, and refunds.' },
    { key: 'offerAlerts', title: 'Deals & Fare Drops', desc: 'Curated seasonal offers and price drops on your saved wishlist.' },
    { key: 'emailNotifications', title: 'Email Updates', desc: 'Receive invoices, e-tickets, and travel advisories via email.' },
    { key: 'smsNotifications', title: 'SMS Updates', desc: 'Instant OTPs and urgent day-of-travel flight notifications.' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Preferences &amp; Notifications</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Control how Safarsetu reaches you and sync your language and currency across devices.
        </p>
      </div>

      {/* Language & Currency */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Display Language</label>
          <select
            disabled={saving}
            value={prefs.language}
            onChange={(e) => handleSave({ ...prefs, language: e.target.value as 'en' | 'hi' })}
            className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm"
          >
            <option value="en">English</option>
            <option value="hi">हिंदी (Hindi)</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Preferred Currency</label>
          <select
            disabled={saving}
            value={prefs.currency}
            onChange={(e) => handleSave({ ...prefs, currency: e.target.value as UserPreferences['currency'] })}
            className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm font-mono"
          >
            <option value="INR">INR (₹)</option>
            <option value="USD">USD ($)</option>
            <option value="EUR">EUR (€)</option>
            <option value="GBP">GBP (£)</option>
            <option value="AED">AED</option>
          </select>
        </div>
      </div>

      {/* Alert toggles */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] divide-y divide-slate-100 dark:divide-slate-800">
        {toggles.map((item) => {
          const checked = prefs[item.key];
          return (
            <div key={item.key} className="p-4 sm:px-5 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-white">{item.title}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-label={item.title}
                onClick={() => handleSave({ ...prefs, [item.key]: !checked })}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                  checked ? 'bg-brand-900 dark:bg-accent-500' : 'bg-slate-200 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    checked ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          );
        })}
      </div>

      {/* Notification Inbox */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-brand-700 dark:text-brand-300" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Inbox</h3>
            {unreadCount > 0 && (
              <span className="text-xs font-medium text-accent-600 dark:text-accent-400 tabular-nums">
                ({unreadCount} unread)
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-800 dark:text-brand-300 hover:underline cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" /> Mark all read
            </button>
          )}
        </div>
        {loadingNotifs ? (
          <div className="p-5 text-xs text-slate-500">Loading inbox...</div>
        ) : notifs.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">You&apos;re all caught up.</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {notifs.map((n) => (
              <div key={n.id} className={`px-5 py-3.5 flex items-start justify-between gap-3 ${n.read ? '' : 'bg-brand-50/40 dark:bg-brand-950/20'}`}>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">{n.title}</div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{n.message}</p>
                </div>
                <span className="text-[11px] text-slate-400 font-mono tabular-nums shrink-0">
                  {new Date(n.createdAt).toLocaleDateString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
