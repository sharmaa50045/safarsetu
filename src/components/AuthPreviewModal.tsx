import { X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore.ts';
import { useTravelStore } from '../store/useTravelStore.ts';
import { AuthForm } from './auth/AuthForm.tsx';

export function AuthPreviewModal() {
  const navigate = useNavigate();
  const { authModalOpen, setAuthModalOpen } = useTravelStore();
  const { modalMode, redirectAfterAuth, setRedirectAfterAuth } = useAuthStore();

  if (!authModalOpen) return null;

  const handleSuccess = () => {
    setAuthModalOpen(false);
    if (redirectAfterAuth) {
      const target = redirectAfterAuth;
      setRedirectAfterAuth(null);
      navigate(target);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#101B31] border border-slate-200 dark:border-slate-700 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2 id="auth-modal-title" className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Welcome to Safarsetu
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Sign in to manage bookings, saved travellers, wallet &amp; rewards.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            aria-label="Close sign in dialog"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <AuthForm initialMode={modalMode} onSuccess={handleSuccess} compact />
      </div>
    </div>
  );
}
