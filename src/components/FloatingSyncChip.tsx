import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  Loader2,
  UploadCloud,
} from 'lucide-react';
import type { QueuedSyncTask } from '../types';
import { subscribeActiveEagerUploads } from '../utils/eagerPhotoUpload';
import { OverlayPortal } from './OverlayPortal';

interface FloatingSyncChipProps {
  tasks: QueuedSyncTask[];
  processing: boolean;
  isOnline: boolean;
  suppress?: boolean;
  onOpenQueue: () => void;
}

export const FloatingSyncChip: React.FC<FloatingSyncChipProps> = ({
  tasks,
  processing,
  isOnline,
  suppress = false,
  onOpenQueue,
}) => {
  const [eagerPhotoCount, setEagerPhotoCount] = useState(0);
  const [justCompleted, setJustCompleted] = useState(false);
  const hadActiveRef = useRef(false);

  useEffect(() => {
    return subscribeActiveEagerUploads(setEagerPhotoCount);
  }, []);

  const activeTasks = tasks.filter((t) => t.status === 'uploading' || t.status === 'queued');
  const failedTasks = tasks.filter((t) => t.status === 'failed');
  const pausedTasks = tasks.filter((t) => t.status === 'paused_offline');
  const currentUploading = tasks.find((t) => t.status === 'uploading') || activeTasks[0];

  const isBusyNow = processing || activeTasks.length > 0 || eagerPhotoCount > 0;

  useEffect(() => {
    if (isBusyNow) {
      hadActiveRef.current = true;
      setJustCompleted(false);
      return;
    }
    if (hadActiveRef.current && tasks.length === 0 && eagerPhotoCount === 0) {
      hadActiveRef.current = false;
      setJustCompleted(true);
      const timer = window.setTimeout(() => setJustCompleted(false), 3200);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [isBusyNow, tasks.length, eagerPhotoCount]);

  if (suppress) return null;
  if (!isBusyNow && failedTasks.length === 0 && pausedTasks.length === 0 && !justCompleted) {
    return null;
  }

  let toneClasses =
    'border-indigo-200 dark:border-indigo-800 bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-slate-100';
  let icon: React.ReactNode = <Loader2 className="w-4 h-4 animate-spin text-indigo-600 dark:text-indigo-400 shrink-0" />;
  let primaryText = 'Syncing in background…';
  let subText = '';

  if (isBusyNow) {
    const totalPending = activeTasks.length + eagerPhotoCount;
    if (currentUploading) {
      primaryText = `Syncing ${Math.max(1, totalPending)} ${totalPending === 1 ? 'task' : 'tasks'}`;
      subText = currentUploading.label;
    } else if (eagerPhotoCount > 0) {
      primaryText = `Uploading ${eagerPhotoCount} ${eagerPhotoCount === 1 ? 'photo' : 'photos'} to Drive`;
      subText = 'Keep using the app';
    }
  } else if (failedTasks.length > 0) {
    toneClasses =
      'border-red-300 dark:border-red-800 bg-red-50/95 dark:bg-red-950/95 text-red-900 dark:text-red-100';
    icon = <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />;
    primaryText = `${failedTasks.length} sync ${failedTasks.length === 1 ? 'task' : 'tasks'} failed`;
    subText = 'Tap to review or retry';
  } else if (pausedTasks.length > 0) {
    toneClasses =
      'border-amber-300 dark:border-amber-800 bg-amber-50/95 dark:bg-amber-950/95 text-amber-950 dark:text-amber-100';
    icon = isOnline ? (
      <UploadCloud className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
    ) : (
      <CloudOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
    );
    primaryText = `${pausedTasks.length} saved offline`;
    subText = isOnline ? 'Tap to sync now' : 'Auto-syncs when online';
  } else if (justCompleted) {
    toneClasses =
      'border-emerald-300 dark:border-emerald-800 bg-emerald-50/95 dark:bg-emerald-950/95 text-emerald-900 dark:text-emerald-100';
    icon = <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />;
    primaryText = 'All changes synced';
    subText = 'Saved safely to server';
  }

  return (
    <OverlayPortal lockScroll={false} countsAsOverlay={false}>
      <div
        className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] md:bottom-5 right-3 md:right-5 z-[36] pointer-events-none max-w-[calc(100vw-1.5rem)]"
      >
        <button
          type="button"
          onClick={onOpenQueue}
          aria-label="Open background sync queue"
          className={`pointer-events-auto min-h-[44px] max-w-xs sm:max-w-sm px-3.5 py-2 rounded-full border shadow-lg backdrop-blur-md flex items-center gap-2.5 text-left transition-all hover:scale-[1.01] active:scale-[0.99] ${toneClasses}`}
        >
          {icon}
          <div className="min-w-0 leading-tight">
            <div className="text-xs font-bold truncate tabular-nums">{primaryText}</div>
            {subText && (
              <div className="text-[11px] opacity-75 truncate">{subText}</div>
            )}
          </div>
        </button>
      </div>
    </OverlayPortal>
  );
};
