import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, Mail, ShieldCheck, Smartphone } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { authApi } from '../../services/authApi.ts';
import { type AuthModalMode, useAuthStore } from '../../store/useAuthStore.ts';
import { useTravelStore } from '../../store/useTravelStore.ts';
import {
  evaluatePasswordStrength,
  isValidEmail,
  isValidIndianMobile,
  isValidOtpCode,
} from '../../utils/authValidation.ts';

interface AuthFormProps {
  initialMode?: AuthModalMode;
  resetTokenFromUrl?: string;
  onSuccess?: () => void;
  compact?: boolean;
}

const STRENGTH_BAR_COLORS = [
  'bg-rose-500',
  'bg-rose-500',
  'bg-amber-500',
  'bg-emerald-500',
  'bg-emerald-600',
];

export function AuthForm({ initialMode = 'login', resetTokenFromUrl, onSuccess, compact = false }: AuthFormProps) {
  const { setUser, sessionExpiredNotice, setSessionExpiredNotice } = useAuthStore();
  const { showToast } = useTravelStore();

  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // OTP state
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  // Reset password state
  const [resetToken, setResetToken] = useState(resetTokenFromUrl || '');
  const [resetStage, setResetStage] = useState<'request' | 'confirm'>(resetTokenFromUrl ? 'confirm' : 'request');

  // Preview helper notice (mock email/SMS in dev)
  const [previewNotice, setPreviewNotice] = useState<{ label: string; value: string; action?: () => void } | null>(null);
  const [googleConfigured, setGoogleConfigured] = useState<boolean>(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const popupRef = useRef<Window | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    authApi
      .googleStatus()
      .then((res) => setGoogleConfigured(res.configured))
      .catch(() => setGoogleConfigured(false));
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setInterval(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(t);
  }, [resendCooldown]);

  // Listen for Google OAuth popup completion
  useEffect(() => {
    const onMessage = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (popupRef.current && event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        setGoogleLoading(false);
        try {
          const me = await authApi.me();
          setUser(me.user);
          showToast('Signed in with Google.');
          onSuccess?.();
        } catch {
          setError('Google sign-in finished, but session could not be loaded.');
        }
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        setGoogleLoading(false);
        setError(event.data?.error || 'Google sign-in failed.');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onSuccess, setUser, showToast]);

  const strength = evaluatePasswordStrength(password);

  const clearFeedback = () => {
    setError(null);
    setInfo(null);
    setPreviewNotice(null);
  };

  const handleGoogleClick = async () => {
    clearFeedback();
    if (!googleConfigured) {
      setInfo('Google Sign-In is ready to activate: add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Settings > Secrets (see README for exact callback URLs).');
      return;
    }
    setGoogleLoading(true);
    try {
      const res = await authApi.googleUrl();
      const popup = window.open(res.url, 'safarsetu_google_oauth', 'width=560,height=680');
      if (!popup) {
        setGoogleLoading(false);
        setError('Popup blocked by browser. Please allow popups for Google sign-in.');
        return;
      }
      popupRef.current = popup;
      const poll = window.setInterval(() => {
        if (popup.closed) {
          window.clearInterval(poll);
          setGoogleLoading(false);
          authApi
            .me()
            .then((me) => {
              setUser(me.user);
              onSuccess?.();
            })
            .catch(() => {
              // User closed popup without finishing
            });
        }
      }, 600);
    } catch (err) {
      setGoogleLoading(false);
      setError(err instanceof Error ? err.message : 'Unable to start Google Sign-In.');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (!isValidEmail(email) || !password) {
      setError('Enter your email address and password.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await authApi.login({ email, password });
      setUser(res.user);
      setSessionExpiredNotice(false);
      showToast(res.message || 'Welcome back to Safarsetu!');
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (fullName.trim().length < 2) {
      setError('Enter your full name.');
      return;
    }
    if (!isValidEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!isValidIndianMobile(phone)) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!strength.valid) {
      setError(`Password needs: ${strength.errors.join(', ')}.`);
      return;
    }
    setSubmitting(true);
    try {
      const res = await authApi.signup({ fullName, email, phone, password });
      setUser(res.user);
      showToast(res.message || 'Account created!');
      if (res.previewHints?.emailVerifyToken) {
        const tok = res.previewHints.emailVerifyToken;
        setInfo('Account created! Click below to verify your email right away in preview mode.');
        setPreviewNotice({
          label: `Preview Verification OTP: ${res.previewHints.mobileOtp || 'logged'}`,
          value: `Verify email token: ${tok.slice(0, 12)}…`,
          action: async () => {
            try {
              const v = await authApi.verifyEmail(tok);
              setUser(v.user);
              showToast(v.message || 'Email verified!');
              onSuccess?.();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Verification failed.');
            }
          },
        });
      } else {
        onSuccess?.();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendOtp = async () => {
    clearFeedback();
    if (!isValidIndianMobile(phone)) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await authApi.sendOtp({ phone, purpose: 'login' });
      setOtpSent(true);
      setResendCooldown(30);
      setInfo(res.message);
      if (res.previewOtp) {
        setPreviewNotice({ label: 'Preview SMS OTP (expires in 5 min)', value: res.previewOtp });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send OTP.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (!isValidOtpCode(otpCode)) {
      setError('Enter the 6-digit OTP.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await authApi.verifyOtp({ phone, otp: otpCode, purpose: 'login', fullName: fullName || undefined });
      setUser(res.user);
      showToast(res.message || 'Signed in via OTP.');
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid OTP.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (resetStage === 'request') {
      if (!isValidEmail(email)) {
        setError('Enter a valid email address.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await authApi.forgotPassword(email);
        setInfo(res.message);
        if (res.previewHints?.resetToken) {
          setResetToken(res.previewHints.resetToken);
          setPreviewNotice({
            label: 'Preview Reset Token (single-use, 30 min)',
            value: `${res.previewHints.resetToken.slice(0, 14)}…`,
            action: () => setResetStage('confirm'),
          });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Request failed.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!strength.valid) {
      setError(`Password needs: ${strength.errors.join(', ')}.`);
      return;
    }
    setSubmitting(true);
    try {
      const res = await authApi.resetPassword(resetToken, password);
      setInfo(res.message);
      showToast(res.message);
      setMode('login');
      setPassword('');
      setResetStage('request');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      {sessionExpiredNotice && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800 px-3 py-2.5 text-xs text-amber-900 dark:text-amber-200">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>Your session expired. Sign back in to continue—your form inputs are preserved.</span>
        </div>
      )}

      {/* Mode Tabs */}
      {mode !== 'forgot' && (
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1" role="tablist">
          {(
            [
              { id: 'login', label: 'Sign In' },
              { id: 'signup', label: 'Sign Up' },
              { id: 'otp', label: 'Mobile OTP' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={mode === tab.id}
              onClick={() => {
                setMode(tab.id);
                clearFeedback();
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                mode === tab.id
                  ? 'bg-white dark:bg-[#101B31] text-brand-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* LOGIN */}
      {mode === 'login' && (
        <form onSubmit={handleLogin} className="space-y-3.5">
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Email address</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E182B] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-700"
            />
          </label>

          <label className="block">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Password</span>
              <button
                type="button"
                onClick={() => {
                  setMode('forgot');
                  setResetStage('request');
                  clearFeedback();
                }}
                className="text-[11px] font-semibold text-brand-900 dark:text-sky-300 hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative mt-1">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E182B] px-3.5 py-2.5 pr-10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-700"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-xl bg-accent-500 hover:bg-accent-600 disabled:opacity-60 text-sm font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Sign In</span>
          </button>
        </form>
      )}

      {/* SIGNUP */}
      {mode === 'signup' && (
        <form onSubmit={handleSignup} className="space-y-3">
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Full name</span>
            <input
              type="text"
              required
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Aarav Sharma"
              className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E182B] px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-700"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Email</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E182B] px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-700"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Mobile (+91)</span>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="9876543210"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E182B] px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-700"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Create password</span>
            <div className="relative mt-1">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 chars, A-Z, 0-9, symbol"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E182B] px-3.5 py-2 pr-10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-700"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {password.length > 0 && (
              <div className="mt-2 space-y-1">
                <div className="grid grid-cols-4 gap-1">
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className={`h-1 rounded-full transition-colors ${
                        idx < strength.score ? STRENGTH_BAR_COLORS[strength.score] : 'bg-slate-200 dark:bg-slate-700'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Strength: {strength.label}</span>
                  <span>{strength.valid ? 'Ready' : strength.errors[0]}</span>
                </div>
              </div>
            )}
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-xl bg-accent-500 hover:bg-accent-600 disabled:opacity-60 text-sm font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Create Account</span>
          </button>
        </form>
      )}

      {/* MOBILE OTP */}
      {mode === 'otp' && (
        <form onSubmit={handleVerifyOtp} className="space-y-3.5">
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Mobile number (+91)</span>
            <div className="mt-1 flex gap-2">
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="9876543210"
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E182B] px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-700"
              />
              <button
                type="button"
                disabled={submitting || resendCooldown > 0}
                onClick={handleSendOtp}
                className="rounded-lg border border-brand-900 dark:border-sky-400 px-3.5 text-xs font-bold text-brand-900 dark:text-sky-300 hover:bg-brand-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                {resendCooldown > 0 ? `Resend ${resendCooldown}s` : otpSent ? 'Resend OTP' : 'Send OTP'}
              </button>
            </div>
          </label>

          {otpSent && (
            <>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">6-digit OTP</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E182B] px-3.5 py-2.5 text-base font-mono tracking-[0.28em] text-center text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-700"
                />
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-accent-500 hover:bg-accent-600 disabled:opacity-60 text-sm font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Verify &amp; Sign In</span>
              </button>
            </>
          )}
        </form>
      )}

      {/* FORGOT / RESET */}
      {mode === 'forgot' && (
        <form onSubmit={handleForgotSubmit} className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              {resetStage === 'request' ? 'Reset your password' : 'Choose a new password'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                clearFeedback();
              }}
              className="text-xs font-semibold text-brand-900 dark:text-sky-300 hover:underline cursor-pointer"
            >
              Back to Sign In
            </button>
          </div>
          {resetStage === 'request' ? (
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Account email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E182B] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </label>
          ) : (
            <>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Reset token</span>
                <input
                  type="text"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E182B] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">New password</span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 8 chars, A-Z, 0-9, symbol"
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E182B] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </label>
            </>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-xl bg-brand-900 hover:bg-brand-800 disabled:opacity-60 text-sm font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{resetStage === 'request' ? 'Send Reset Link' : 'Update Password'}</span>
          </button>
        </form>
      )}

      {/* Feedback messages */}
      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 px-3 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {info && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2.5 text-xs text-emerald-800 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{info}</span>
        </div>
      )}
      {previewNotice && (
        <div className="rounded-xl border border-sky-200 dark:border-sky-900 bg-sky-50 dark:bg-sky-950/30 px-3 py-2.5 text-xs text-sky-900 dark:text-sky-200 space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold">
            {previewNotice.label.includes('OTP') ? <Smartphone className="h-3.5 w-3.5" /> : <Mail className="h-3.5 w-3.5" />}
            <span>{previewNotice.label}</span>
          </div>
          <div className="font-mono text-sm font-bold tracking-wider">{previewNotice.value}</div>
          {previewNotice.action && (
            <button
              type="button"
              onClick={previewNotice.action}
              className="rounded-lg bg-brand-900 text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer"
            >
              Complete now
            </button>
          )}
        </div>
      )}

      {/* Divider + Google OAuth */}
      {mode !== 'forgot' && (
        <div className="pt-1 space-y-2.5">
          <div className="relative text-center">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200 dark:border-slate-800" />
            </div>
            <span className="relative bg-white dark:bg-[#101B31] px-2.5 text-[11px] text-slate-500">
              or continue with
            </span>
          </div>
          <button
            type="button"
            disabled={googleLoading}
            onClick={handleGoogleClick}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4 text-brand-900 dark:text-sky-300" />
            <span>
              {googleLoading ? 'Opening Google Sign-In…' : 'Continue with Google'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
