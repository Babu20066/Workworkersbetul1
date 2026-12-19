import React from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

export interface WorkspaceConfirmRequest {
  title: string;
  description: string;
  details?: string[];
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void> | void;
}

interface WorkspaceConfirmModalProps {
  request: WorkspaceConfirmRequest | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const WorkspaceConfirmModal: React.FC<WorkspaceConfirmModalProps> = ({
  request,
  busy,
  onCancel,
  onConfirm,
}) => {
  if (!request) return null;

  return (
    <OverlayPortal>
      <div
        className={`fixed inset-0 ${OVERLAY_Z.workspaceConfirm} flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4`}
        role="dialog"
        aria-modal="true"
        onClick={() => !busy && onCancel()}
      >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xl space-y-4 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 mx-auto sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                request.destructive
                  ? 'bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400'
                  : 'brand-soft'
              }`}
            >
              {request.destructive ? (
                <AlertTriangle className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
            </div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {request.title}
            </h3>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Cancel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {request.description}
        </p>

        {request.details && request.details.length > 0 && (
          <ul className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
            {request.details.map((line, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="text-slate-400">•</span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`min-h-[42px] px-5 py-2 rounded-xl text-xs font-semibold text-white active:scale-[0.98] transition-all disabled:opacity-50 ${
              request.destructive
                ? 'bg-red-600 hover:bg-red-700'
                : 'brand-btn'
            }`}
          >
            {busy ? 'Working...' : request.confirmLabel}
          </button>
        </div>
      </div>
      </div>
    </OverlayPortal>
  );
};
