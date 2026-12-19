import React, { useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  RefreshCw,
  X,
  XCircle,
} from 'lucide-react';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

export type AppDialogTone = 'confirm' | 'success' | 'error' | 'info' | 'destructive';

export interface AppDialogConfig {
  tone: AppDialogTone;
  title: string;
  description: string;
  details?: string[];
  confirmLabel?: string;
  cancelLabel?: string;
  secondaryLabel?: string;
  hideCancel?: boolean;
  onConfirm?: () => Promise<void> | void;
  onSecondary?: () => void;
  onRetry?: () => Promise<void> | void;
}

interface AppDialogModalProps {
  dialog: AppDialogConfig | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
  onRetry?: () => void;
}

export const AppDialogModal: React.FC<AppDialogModalProps> = ({
  dialog,
  busy,
  onClose,
  onConfirm,
  onRetry,
}) => {
  useEffect(() => {
    if (!dialog) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [dialog, busy, onClose]);

  if (!dialog) return null;

  const isError = dialog.tone === 'error';
  const isDestructive = dialog.tone === 'destructive';
  const isSuccess = dialog.tone === 'success';

  const iconStyle = isError || isDestructive
    ? 'bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400'
    : isSuccess
    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400'
    : dialog.tone === 'info'
    ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400'
    : 'brand-soft';

  const Icon = isError
    ? XCircle
    : isDestructive
    ? AlertTriangle
    : isSuccess
    ? CheckCircle2
    : dialog.tone === 'info'
    ? Info
    : CheckCircle2;

  const showCancel =
    !dialog.hideCancel &&
    (dialog.tone === 'confirm' || dialog.tone === 'destructive' || Boolean(dialog.cancelLabel));

  return (
    <OverlayPortal>
      <div
        className={`fixed inset-0 ${OVERLAY_Z.appDialog} flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-dialog-title"
      onClick={() => !busy && onClose()}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xl space-y-4 pb-safe fade-in-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 mx-auto sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconStyle}`}>
              <Icon className="w-5 h-5" />
            </div>
            <h3
              id="app-dialog-title"
              className="font-display text-base font-bold text-slate-900 dark:text-white leading-snug"
            >
              {dialog.title}
            </h3>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {dialog.description}
        </p>

        {dialog.details && dialog.details.length > 0 && (
          <ul className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
            {dialog.details.map((line, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="text-slate-400 shrink-0">•</span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-1 flex-wrap">
          {showCancel && (
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {dialog.cancelLabel || 'Cancel'}
            </button>
          )}

          {dialog.secondaryLabel && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const fn = dialog.onSecondary;
                onClose();
                if (fn) fn();
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {dialog.secondaryLabel}
            </button>
          )}

          {dialog.onRetry && onRetry && (
            <button
              type="button"
              disabled={busy}
              onClick={onRetry}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              Retry
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={dialog.onConfirm ? onConfirm : onClose}
            className={`min-h-[44px] px-5 py-2 rounded-xl text-xs font-semibold text-white active:scale-[0.98] transition-all whitespace-nowrap disabled:opacity-50 ${
              isDestructive || isError
                ? 'bg-red-600 hover:bg-red-700'
                : isSuccess
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'brand-btn'
            }`}
          >
            {busy ? 'Please wait...' : dialog.confirmLabel || (isError ? 'Got It' : 'Continue')}
          </button>
        </div>
      </div>
      </div>
    </OverlayPortal>
  );
};
