import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CloudUpload,
  Loader2,
  Paperclip,
  Play,
  RefreshCw,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import type { QueuedSyncTask } from '../types';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

interface SyncQueueDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  tasks: QueuedSyncTask[];
  isOnline: boolean;
  isProcessing: boolean;
  onResumeAll: () => void;
  onRetryTask: (taskId: string) => void;
  onDiscardTask: (taskId: string) => void;
}

function formatTaskTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  return new Date(ts).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const SyncQueueDrawer: React.FC<SyncQueueDrawerProps> = ({
  isOpen,
  onClose,
  tasks,
  isOnline,
  isProcessing,
  onResumeAll,
  onRetryTask,
  onDiscardTask,
}) => {
  const [confirmDiscardId, setConfirmDiscardId] = useState<string | null>(null);

  if (!isOpen) return null;

  return (
    <OverlayPortal>
      <div
        onClick={onClose}
        className={`fixed inset-0 ${OVERLAY_Z.drawer} bg-slate-950/60 backdrop-blur-xs flex justify-end`}
      >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full flex flex-col shadow-2xl"
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <CloudUpload className="w-4 h-4 brand-text shrink-0" />
              <span>Offline &amp; Sync Queue ({tasks.length})</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Saved locally across exits &amp; offline drops. Auto-resumes when back online.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0"
            aria-label="Close sync queue"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-2 flex-wrap">
          <div className="text-xs flex items-center gap-1.5 font-semibold">
            {isOnline ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="text-emerald-700 dark:text-emerald-300">Internet Online</span>
              </>
            ) : (
              <>
                <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span className="text-amber-700 dark:text-amber-300">Offline · Waiting to Sync</span>
              </>
            )}
          </div>

          {tasks.length > 0 && (
            <button
              type="button"
              disabled={!isOnline || isProcessing}
              onClick={onResumeAll}
              className="brand-btn min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {isProcessing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              {isProcessing ? 'Syncing...' : 'Resume All'}
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {tasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500" />
              <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                All forms &amp; uploads synced
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No pending offline uploads or interrupted edits are waiting in your queue.
              </p>
            </div>
          ) : (
            tasks.map((task) => {
              const isUploading = task.status === 'uploading';
              const isFailed = task.status === 'failed';
              const isOfflinePaused = task.status === 'paused_offline';
              return (
                <div
                  key={task.id}
                  className={`rounded-2xl border p-3.5 space-y-2.5 ${
                    isFailed
                      ? 'border-red-300 dark:border-red-800 bg-red-50/40 dark:bg-red-950/20'
                      : isOfflinePaused
                        ? 'border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {task.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2 flex-wrap mt-0.5 tabular-nums">
                        <span>Saved {formatTaskTime(task.createdAt)}</span>
                        {task.attachments.length > 0 && (
                          <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
                            <Paperclip className="w-3 h-3" />
                            {task.attachments.length} file{task.attachments.length === 1 ? '' : 's'}
                          </span>
                        )}
                        {task.attempts > 0 && <span>Tries: {task.attempts}</span>}
                      </div>
                    </div>

                    <span
                      className={`text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 ${
                        isUploading
                          ? 'text-blue-700 dark:text-blue-400'
                          : isFailed
                            ? 'text-red-700 dark:text-red-400'
                            : isOfflinePaused
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {isUploading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : isFailed ? (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      ) : isOfflinePaused ? (
                        <WifiOff className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      {isUploading
                        ? 'Uploading...'
                        : isFailed
                          ? 'Failed'
                          : isOfflinePaused
                            ? 'Paused Offline'
                            : 'Queued'}
                    </span>
                  </div>

                  {task.lastError && (
                    <div className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-800/70 rounded-lg px-2.5 py-1.5">
                      {task.lastError}
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-1">
                    {!isUploading && (
                      <button
                        type="button"
                        disabled={!isOnline || isProcessing}
                        onClick={() => onRetryTask(task.id)}
                        className="min-h-[34px] px-3 py-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        <RefreshCw className="w-3 h-3 brand-text" />
                        Retry Now
                      </button>
                    )}

                    {confirmDiscardId === task.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDiscardId(null);
                            onDiscardTask(task.id);
                          }}
                          className="min-h-[34px] px-2.5 py-1 rounded-xl bg-red-600 text-white text-xs font-semibold"
                        >
                          Confirm Discard
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDiscardId(null)}
                          className="min-h-[34px] px-2 py-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-500"
                        >
                          Keep
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isUploading}
                        onClick={() => setConfirmDiscardId(task.id)}
                        className="min-h-[34px] px-2.5 py-1 rounded-xl border border-red-200 dark:border-red-900/70 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        <Trash2 className="w-3 h-3" />
                        Discard
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
      </div>
    </OverlayPortal>
  );
};
