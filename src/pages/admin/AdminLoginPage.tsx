import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandMark } from '../../components/BrandMark.tsx';
import { adminApi } from '../../services/adminApi.ts';
import { useAdminStore } from '../../store/useAdminStore.ts';
import { evaluatePasswordStrength } from '../../utils/authValidation.ts';

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const { setAdmin, admin } = useAdminStore();

  const [checking, setChecking] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [requires2FA, setRequires2FA] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (admin) {
      navigate('/admin', { replace: true });
      return;
    }
    adminApi
      .bootstrapStatus()
      .then((res) => setNeedsSetup(res.needsSetup))
      .catch(() => {})
      .finally(() => setChecking(false));
  }, [admin, navigate]);

  const strength = evaluatePasswordStrength(password);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (needsSetup) {
        const res = await adminApi.bootstrap({
          fullName: fullName.trim() || 'Super Admin',
          email: email.trim(),
          password,
        });
        setAdmin(res.admin);
        navigate('/admin', { replace: true });
        return;
      }

      const res = await adminApi.login({
        email: email.trim(),
        password,
        totpCode: requires2FA ? totpCode.trim() : undefined,
      });
      if (res.requires2FA) {
        setRequires2FA(true);
        setError(null);
        return;
      }
      if (res.admin) {
        setAdmin(res.admin);
        navigate('/admin', { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center bg-[#F4F6FA] dark:bg-[#08101E] px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center gap-3">
          <Link to="/">
            <BrandMark label="Safarsetu" />
          </Link>
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {needsSetup ? 'Initialize Back-Office' : 'Admin Console Sign In'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {needsSetup
                ? 'First-run setup: claim the initial Super Admin account to unlock /admin.'
                : 'Restricted back-office access with role permissions & optional 2FA.'}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-6 shadow-sm">
          {checking ? (
            <div className="h-44 rounded-xl bg-slate-100 dark:bg-slate-800/60 animate-pulse" />
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}

              {needsSetup && (
                <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
                  This setup form locks automatically once the first Super Admin is created (or when{' '}
                  <code className="font-mono">ADMIN_SEED_PASSWORD</code> is configured).
                </div>
              )}

              {!requires2FA ? (
                <>
                  {needsSetup && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Aarav Sharma"
                        className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Work Email
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@safarsetu.local"
                      className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPw ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] pl-3 pr-10 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw((v) => !v)}
                        aria-label={showPw ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {needsSetup && password && (
                      <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-500">
                        <div className="h-1.5 flex-1 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full ${
                              strength.score <= 1 ? 'bg-rose-500 w-1/4' : strength.score === 2 ? 'bg-amber-500 w-1/2' : strength.score === 3 ? 'bg-emerald-500 w-3/4' : 'bg-emerald-600 w-full'
                            }`}
                          />
                        </div>
                        <span>{strength.label}</span>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                    <ShieldCheck className="h-4 w-4" /> Two-factor verification required
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    autoFocus
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-center text-lg font-mono tracking-[0.35em]"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-brand-900 hover:bg-brand-800 dark:bg-accent-500 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
              >
                <Lock className="h-4 w-4" />
                {submitting
                  ? 'Please wait...'
                  : needsSetup
                    ? 'Create Super Admin & Enter'
                    : requires2FA
                      ? 'Verify Code & Sign In'
                      : 'Sign In to Admin'}
              </button>
            </form>
          )}
        </div>

        <p className="text-center text-xs text-slate-500">
          <Link to="/" className="hover:underline">← Back to Safarsetu storefront</Link>
        </p>
      </div>
    </div>
  );
}
