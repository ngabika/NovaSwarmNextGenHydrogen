import React, { useEffect, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, Inbox, Loader2 } from 'lucide-react';
import { useLocale } from '../../locales/translations';

export const SurfaceCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  id?: string;
}> = ({ children, className = '', id }) => (
  <section
    id={id}
    className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 ${className}`}
  >
    {children}
  </section>
);

export const ActionBar: React.FC<{
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, actions, className = '' }) => (
  <div className={`flex flex-wrap items-center justify-between gap-3 ${className}`}>
    <div className="min-w-0">
      <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
        {title}
      </h1>
      {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </div>
);

export const CollapsibleSection: React.FC<{
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  defaultOpen?: boolean;
  forceOpen?: boolean;
  badgeText?: string;
  children: React.ReactNode;
  id?: string;
  className?: string;
}> = ({
  title,
  subtitle,
  defaultOpen = false,
  forceOpen = false,
  badgeText,
  children,
  id,
  className = '',
}) => {
  const [open, setOpen] = useState(defaultOpen || forceOpen);

  useEffect(() => {
    if (forceOpen) setOpen(true);
  }, [forceOpen]);

  return (
    <section
      id={id}
      className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden ${className}`}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full min-h-[44px] px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-start hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {title}
            </span>
            {badgeText && (
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                {badgeText}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
          )}
        </div>
        {open ? (
          <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />
        ) : (
          <ChevronRight className="h-4 w-4 text-slate-500 shrink-0" />
        )}
      </button>
      {open && (
        <div className="px-4 sm:px-5 pb-5 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-4">
          {children}
        </div>
      )}
    </section>
  );
};

export const EmptyState: React.FC<{
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="p-6 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl text-center space-y-2 bg-slate-50/50 dark:bg-slate-900/40">
    <Inbox className="h-5 w-5 text-slate-400 mx-auto" />
    <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">{title}</div>
    {description && (
      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">{description}</p>
    )}
    {action && <div className="pt-1">{action}</div>}
  </div>
);

export const LoadingState: React.FC<{ label?: string }> = ({ label }) => {
  const { tx } = useLocale();
  return (
    <div className="p-6 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
      <Loader2 className="h-4 w-4 animate-spin" />
      <span>{label || tx('Betöltés folyamatban...')}</span>
    </div>
  );
};

export const ErrorState: React.FC<{ message: string; onRetry?: () => void }> = ({
  message,
  onRetry,
}) => {
  const { t } = useLocale();
  return (
    <div
      role="alert"
      className="p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200 flex flex-wrap items-center justify-between gap-2 text-xs"
    >
      <span className="inline-flex items-center gap-2 font-medium">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        {message}
      </span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-3 py-1.5 rounded-lg bg-red-700 text-white font-medium hover:bg-red-800"
        >
          {t('retryBtn')}
        </button>
      )}
    </div>
  );
};

export const ListDetailLayout: React.FC<{
  list: React.ReactNode;
  detail: React.ReactNode;
}> = ({ list, detail }) => (
  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
    <div className="lg:col-span-5 space-y-3 min-w-0">{list}</div>
    <div className="lg:col-span-7 space-y-4 min-w-0">{detail}</div>
  </div>
);
