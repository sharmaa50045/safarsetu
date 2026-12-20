import {
  Camera,
  CheckCircle2,
  Download,
  KeyRound,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { authApi } from '../../services/authApi.ts';
import { useAuthStore } from '../../store/useAuthStore.ts';
import { useTravelStore } from '../../store/useTravelStore.ts';
import type { AuditLogEntry } from '../../types/auth.ts';
import { evaluatePasswordStrength } from '../../utils/authValidation.ts';

export function ProfileSection() {
  const { user, setUser, clearAuth } = useAuthStore();
  const { showToast } = useTravelStore();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [previewVerifyHint, setPreviewVerifyHint] = useState<{ token?: string; url?: string } | null>(null);
  const [mobileOtpPreview, setMobileOtpPreview] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [showOtpVerify, setShowOtpVerify] = useState(false);

  // Change password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  // Audit logs
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);

  // Delete account modal
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setEmail(user.email);
      setPhone(user.phone || '');
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    authApi
      .getAuditLogs()
      .then((res) => {
        if (active) setAuditLogs(res.items.slice(0, 8));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingLogs(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!user) return null;

  const strength = evaluatePasswordStrength(newPassword);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await authApi.updateProfile({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
      });
      setUser(res.user);
      if (res.previewHints?.emailVerifyToken) {
        setPreviewVerifyHint({
          token: res.previewHints.emailVerifyToken,
          url: res.previewHints.verifyUrl,
        });
      }
      showToast(res.message || 'Profile updated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      showToast('Please select a PNG, JPEG, or WEBP image.');
      return;
    }
    if (file.size > 500 * 1024) {
      showToast('Avatar image must be 500 KB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      try {
        const res = await authApi.updateAvatar(dataUrl);
        setUser(res.user);
        showToast('Avatar updated.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to upload avatar.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleResendEmailVerify = async () => {
    try {
      const res = await authApi.resendVerifyEmail();
      if (res.previewHints?.emailVerifyToken) {
        setPreviewVerifyHint({
          token: res.previewHints.emailVerifyToken,
          url: res.previewHints.verifyUrl,
        });
      }
      showToast(res.message || 'Verification email sent.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send verification email.');
    }
  };

  const handleVerifyEmailPreview = async () => {
    if (!previewVerifyHint?.token) return;
    try {
      const res = await authApi.verifyEmail(previewVerifyHint.token);
      setUser(res.user);
      setPreviewVerifyHint(null);
      showToast(res.message || 'Email verified.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Verification failed.');
    }
  };

  const handleSendMobileOtp = async () => {
    if (!user.phone) {
      showToast('Add a mobile number and save your profile first.');
      return;
    }
    try {
      const res = await authApi.sendOtp({ phone: user.phone, purpose: 'verify_mobile' });
      setShowOtpVerify(true);
      setMobileOtpPreview(res.previewOtp || null);
      showToast(res.message || 'OTP sent.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send OTP.');
    }
  };

  const handleVerifyMobileOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user.phone) return;
    try {
      const res = await authApi.verifyOtp({
        phone: user.phone,
        otp: otpInput.trim(),
        purpose: 'verify_mobile',
      });
      setUser(res.user);
      setShowOtpVerify(false);
      setOtpInput('');
      setMobileOtpPreview(null);
      showToast(res.message || 'Mobile verified.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid OTP.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (strength.score < 3) {
      showToast('Choose a stronger password (8+ chars with upper, lower, number).');
      return;
    }
    setChangingPassword(true);
    try {
      const res = await authApi.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      showToast(res.message || 'Password updated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Password change failed.');
    } finally {
      setChangingPassword(false);
    }
  };

  const handleLogoutAll = async () => {
    try {
      await authApi.logoutAll();
      clearAuth();
      showToast('Signed out from all devices.');
      navigate('/login');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not sign out all devices.');
    }
  };

  const handleExportData = async () => {
    try {
      const payload = await authApi.exportData();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `safarsetu-data-${user.id.slice(0, 8)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Account data export downloaded.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirm !== 'DELETE') return;
    setDeleting(true);
    try {
      await authApi.deleteAccount('DELETE');
      clearAuth();
      showToast('Your account has been deleted and anonymized.');
      navigate('/');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Account deletion failed.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Profile &amp; Security</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Keep your contact details verified, manage your password, and review account activity.
        </p>
      </div>

      {/* Personal Details */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-5 space-y-5">
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative">
            {user.avatarUrl ? (
              <img src={user.avatarUrl} alt={user.fullName} className="h-16 w-16 rounded-full object-cover border border-slate-200 dark:border-slate-700" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-900 text-white text-xl font-bold">
                {user.fullName.charAt(0).toUpperCase()}
              </div>
            )}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label="Upload profile photo"
              className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] text-slate-700 dark:text-slate-200 shadow-sm cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleAvatarChange} />
          </div>
          <div>
            <div className="text-base font-semibold text-slate-900 dark:text-white">{user.fullName}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              PNG, JPEG, or WEBP up to 500 KB · Joined {new Date(user.createdAt).toLocaleDateString('en-IN')}
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">Email Address</label>
              {user.emailVerified ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" /> Verified
                </span>
              ) : (
                <button type="button" onClick={handleResendEmailVerify} className="text-[11px] font-semibold text-accent-600 hover:underline cursor-pointer">
                  Verify email
                </button>
              )}
            </div>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">Mobile Number</label>
              {user.phone && user.mobileVerified ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" /> Verified
                </span>
              ) : (
                <button type="button" onClick={handleSendMobileOtp} className="text-[11px] font-semibold text-accent-600 hover:underline cursor-pointer">
                  Verify mobile
                </button>
              )}
            </div>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 9876543210"
              className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm font-mono tabular-nums"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="rounded-lg bg-brand-900 hover:bg-brand-800 dark:bg-accent-500 text-white px-5 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {savingProfile ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>

        {previewVerifyHint?.token && (
          <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-amber-800 dark:text-amber-300">
              Preview mode verification ready for {user.email}.
            </span>
            <button
              type="button"
              onClick={handleVerifyEmailPreview}
              className="rounded-md bg-amber-600 text-white px-3 py-1.5 font-semibold cursor-pointer"
            >
              Confirm Email Now
            </button>
          </div>
        )}

        {showOtpVerify && (
          <form onSubmit={handleVerifyMobileOtp} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-200">Enter 6-digit OTP sent to {user.phone}</span>
              {mobileOtpPreview && (
                <span className="font-mono text-amber-700 dark:text-amber-300">Preview OTP: {mobileOtpPreview}</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="h-9 w-36 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm font-mono tracking-widest"
              />
              <button type="submit" className="h-9 rounded-lg bg-brand-900 text-white px-4 text-xs font-semibold cursor-pointer">
                Verify OTP
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Password & Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form onSubmit={handleChangePassword} className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-brand-700 dark:text-brand-300" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Change Password</h3>
          </div>
          {user.authProvider === 'google' ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              You signed in with Google. Manage your sign-in password in your Google Account settings.
            </p>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Current password</label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">New password</label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm"
                />
                {newPassword && (
                  <div className="mt-2 space-y-1">
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          strength.score <= 1 ? 'bg-rose-500 w-1/4' : strength.score === 2 ? 'bg-amber-500 w-1/2' : strength.score === 3 ? 'bg-emerald-500 w-3/4' : 'bg-emerald-600 w-full'
                        }`}
                      />
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">Strength: {strength.label}</span>
                  </div>
                )}
              </div>
              <button
                type="submit"
                disabled={changingPassword}
                className="rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-4 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {changingPassword ? 'Updating...' : 'Update Password'}
              </button>
            </>
          )}
        </form>

        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Active Sessions &amp; Data</h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Download a full copy of your Safarsetu profile, bookings, and saved travellers anytime, or sign out of every active browser session.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportData}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" /> Export My Data
            </button>
            <button
              type="button"
              onClick={handleLogoutAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" /> Logout All Devices
            </button>
          </div>
        </div>
      </div>

      {/* Recent Security Activity */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-slate-500" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Account Activity</h3>
        </div>
        {loadingLogs ? (
          <div className="p-5 text-xs text-slate-500">Loading activity...</div>
        ) : auditLogs.length === 0 ? (
          <div className="p-5 text-xs text-slate-500">No activity recorded yet.</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {auditLogs.map((log) => (
              <div key={log.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {log.action.replace(/_/g, ' ')}
                  </span>
                  {log.detail && (
                    <span className="ml-2 text-slate-500 dark:text-slate-400">{log.detail}</span>
                  )}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className={log.status === 'SUCCESS' ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-rose-600 dark:text-rose-400 font-medium'}>
                    {log.status}
                  </span>
                  <span className="text-slate-400 font-mono tabular-nums">
                    {new Date(log.createdAt).toLocaleDateString('en-IN')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Danger Zone */}
      <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-[#0F1B30] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4" /> Delete Account
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Export your data first. Deleting anonymizes your personal profile while preserving booking invoices for statutory records.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDeleteOpen(true)}
          className="inline-flex items-center gap-1.5 shrink-0 rounded-lg border border-rose-300 dark:border-rose-800 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30 cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" /> Delete Account
        </button>
      </div>

      {deleteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-6 shadow-xl space-y-4">
            <h3 className="font-display text-lg font-bold text-rose-700 dark:text-rose-400">Confirm Account Deletion</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              This action signs you out everywhere and permanently removes your personal details, saved travellers, and payment tokens. Type <strong className="font-mono">DELETE</strong> below to confirm.
            </p>
            <input
              type="text"
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              placeholder="Type DELETE"
              className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm font-mono"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDeleteOpen(false);
                  setDeleteConfirm('');
                }}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteConfirm !== 'DELETE' || deleting}
                onClick={handleDeleteAccount}
                className="rounded-lg bg-rose-600 text-white px-4 py-2 text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Permanently Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
