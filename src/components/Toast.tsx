import { useEffect } from 'react';
import { useTravelStore } from '../store/useTravelStore.ts';

export function Toast() {
  const { toastMessage, showToast } = useTravelStore();

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => showToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toastMessage, showToast]);

  if (!toastMessage) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 rounded-xl bg-[#0B3B70] text-white px-4 py-3 text-xs font-medium shadow-xl border border-white/10"
    >
      {toastMessage}
    </div>
  );
}
