import { CheckCircle2, Loader2, ShieldCheck, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthForm } from '../components/auth/AuthForm.tsx';
import { authApi } from '../services/authApi.ts';
import { type AuthModalMode, useAuthStore } from '../store/useAuthStore.ts';
import { useTravelStore } from '../store/useTravelStore.ts';

export default function AuthPage({ defaultMode }: { defaultMode?: AuthModalMode }) {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { setUser } = useAuthStore();
  const { showToast } = useTravelStore();

  const isVerifyRoute = location.pathname === '/verify-email';
  const verifyToken = params.get('token') || '';
  const resetToken = location.pathname === '/reset-password' ? verifyToken : undefined;
  const redirectTo = params.get('redirect') || '/account';

  const [verifyState, setVerifyState] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const [verifyMsg, setVerifyMsg] = useState('');

  useEffect(() => {
    document.title = isVerifyRoute ? 'Verify Email – Safarsetu' : 'Sign In – Safarsetu';
  }, [isVerifyRoute]);

  useEffect(() => {
    if (!isVerifyRoute || !verifyToken) return;
    let active = true;
    setVerifyState('loading');
    authApi
      .verifyEmail(verifyToken)
      .then((res) => {
        if (!active) return;
        setUser(res.user);
        setVerifyState('ok');
        setVerifyMsg(res.message || 'Email verified successfully.');
        showToast(res.message || 'Email verified!');
      })
      .catch((err) => {
        if (!active) return;
        setVerifyState('error');
        setVerifyMsg(err instanceof Error ? err.message : 'Verification link is invalid or expired.');
      });
    return () => {
      active = false;
    };
  }, [isVerifyRoute, verifyToken, setUser, showToast]);

  if (isVerifyRoute) {
    return (
      <main className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-8 text-center space-y-4">
          {verifyState === 'loading' && <Loader2 className="h-9 w-9 mx-auto animate-spin text-brand-900 dark:text-sky-300" />}
          {verifyState === 'ok' && <CheckCircle2 className="h-10 w-10 mx-auto text-emerald-600" />}
          {verifyState === 'error' && <XCircle className="h-10 w-10 mx-auto text-rose-600" />}
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            {verifyState === 'loading'
              ? 'Verifying your email…'
              : verifyState === 'ok'
                ? 'Email verified'
                : 'Verification failed'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {verifyMsg || 'Provide the verification token sent to your email.'}
          </p>
          <Link
            to="/account"
            className="inline-flex rounded-xl bg-brand-900 px-5 py-2.5 text-sm font-bold text-white"
          >
            Go to Account Dashboard
          </Link>
        </div>
      </main>
    );
  }

  const resolvedMode: AuthModalMode =
    defaultMode ||
    (location.pathname === '/signup'
      ? 'signup'
      : location.pathname === '/reset-password'
        ? 'forgot'
        : 'login');

  return (
    <main className="mx-auto max-w-4xl px-4 sm:px-6 py-10 sm:py-16">
      <div className="grid grid-cols-1 md:grid-cols-[1fr_420px] gap-8 items-start">
        <div className="hidden md:block space-y-4 pt-6">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-brand-900 dark:text-sky-300">
            <ShieldCheck className="h-4 w-4" />
            Secure Member Access
          </div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white leading-tight">
            One account for every journey across India &amp; beyond.
          </h1>
          <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
            <li>• Automatic linking of past guest bookings after verification</li>
            <li>• Encrypted saved traveller &amp; passport autofill at checkout</li>
            <li>• Wallet balance, reward points, and instant PDF e-tickets</li>
            <li>• Rotating HTTP-only sessions with sign-out from all devices</li>
          </ul>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101B31] p-6 sm:p-8 shadow-sm">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white mb-1">
            {resolvedMode === 'signup'
              ? 'Create your account'
              : resolvedMode === 'forgot'
                ? 'Account recovery'
                : 'Sign in to Safarsetu'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
            Fast, secure sign-in with Email, Mobile OTP, or Google.
          </p>
          <AuthForm
            initialMode={resolvedMode}
            resetTokenFromUrl={resetToken}
            onSuccess={() => navigate(redirectTo, { replace: true })}
          />
        </div>
      </div>
    </main>
  );
}
