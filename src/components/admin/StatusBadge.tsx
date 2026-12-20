const TONE_MAP: Record<string, string> = {
  CONFIRMED: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  SUCCEEDED: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  APPROVED: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  RESOLVED: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  PUBLISHED: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  ACTIVE: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  SENT: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  PENDING: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
  OPEN: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
  IN_PROGRESS: 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300',
  DRAFT: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  DISABLED: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  FLAGGED: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
  HIGH: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
  URGENT: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
  FAILED: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
  CANCELLED: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
  REJECTED: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
  BLOCKED: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
  REFUNDED: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300',
  LOW: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  MEDIUM: 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300',
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const key = status.toUpperCase().replace(/\s+/g, '_');
  const cls = TONE_MAP[key] || 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold tracking-tight ${cls}`}>
      {label || status.replace(/_/g, ' ')}
    </span>
  );
}
