import type { ReactNode } from 'react';

interface ResultCardProps {
  children: ReactNode;
  className?: string;
}

export function ResultCard({ children, className = '' }: ResultCardProps) {
  return (
    <article
      className={`rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#101B31] transition-all duration-200 hover:border-brand-600/35 dark:hover:border-slate-600 ${className}`}
    >
      {children}
    </article>
  );
}
