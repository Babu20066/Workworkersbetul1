import React, { useEffect, useState } from 'react';
import {
  BellRing,
  Camera,
  CheckCircle2,
  Database,
  Download,
  Loader2,
  MapPin,
  ShieldCheck,
  Smartphone,
  X,
  AlertCircle,
} from 'lucide-react';
import { registerBackgroundSyncFeatures } from '../services/pushNotificationClient';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

type StepState = 'idle' | 'granted' | 'denied' | 'unsupported' | 'requesting';

interface StartupPermissionsSheetProps {
  open: boolean;
  onClose: () => void;
  isIOS: boolean;
  isStandalone: boolean;
  isInstallable: boolean;
  onInstallApp: () => Promise<void>;
  onEnablePushAndSync: () => Promise<{ ok: boolean; permission: NotificationPermission | 'unsupported'; message: string }>;
  onRequestLocation: () => Promise<boolean>;
  onComplete: () => void;
}

export const StartupPermissionsSheet: React.FC<StartupPermissionsSheetProps> = ({
  open,
  onClose,
  isIOS,
  isStandalone,
  isInstallable,
  onInstallApp,
  onEnablePushAndSync,
  onRequestLocation,
  onComplete,
}) => {
  const [notifState, setNotifState] = useState<StepState>('idle');
  const [geoState, setGeoState] = useState<StepState>('idle');
  const [camState, setCamState] = useState<StepState>('idle');
  const [bgState, setBgState] = useState<StepState>('idle');
  const [runningAll, setRunningAll] = useState(false);
  const [feedback, setFeedback] = useState<string>('');

  useEffect(() => {
    if (!open) return;

    // Detect current Notification state
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifState('unsupported');
    } else if (Notification.permission === 'granted') {
      setNotifState('granted');
    } else if (Notification.permission === 'denied') {
      setNotifState('denied');
    } else {
      setNotifState('idle');
    }

    // Detect Geolocation state
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGeoState('unsupported');
    } else if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((res) => {
          if (res.state === 'granted') setGeoState('granted');
          else if (res.state === 'denied') setGeoState('denied');
          else setGeoState('idle');
        })
        .catch(() => setGeoState('idle'));
    }

    // Detect Camera state
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCamState('unsupported');
    } else if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'camera' as PermissionName })
        .then((res) => {
          if (res.state === 'granted') setCamState('granted');
          else if (res.state === 'denied') setCamState('denied');
          else setCamState('idle');
        })
        .catch(() => setCamState('idle'));
    }

    // Detect Persistent Storage / Background Sync state
    if (typeof navigator !== 'undefined' && navigator.storage?.persisted) {
      navigator.storage
        .persisted()
        .then((persisted) => {
          setBgState(persisted ? 'granted' : 'idle');
        })
        .catch(() => setBgState('idle'));
    }
  }, [open]);

  if (!open) return null;

  const handleAllowNotifications = async () => {
    setNotifState('requesting');
    setFeedback('');
    const res = await onEnablePushAndSync();
    if (res.permission === 'granted') {
      setNotifState('granted');
      setFeedback(res.message);
      return true;
    }
    if (res.permission === 'denied') {
      setNotifState('denied');
    } else if (res.permission === 'unsupported') {
      setNotifState('unsupported');
    } else {
      setNotifState('idle');
    }
    setFeedback(res.message);
    return false;
  };

  const handleAllowLocation = async () => {
    setGeoState('requesting');
    setFeedback('');
    const ok = await onRequestLocation();
    if (ok) {
      setGeoState('granted');
      setFeedback('Live GPS location active — nearby job alerts and map radar are ready.');
      return true;
    }
    let genuinelyDenied = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
        const perm = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
        genuinelyDenied = perm.state === 'denied';
      }
    } catch {
      genuinelyDenied = false;
    }
    setGeoState(genuinelyDenied ? 'denied' : 'idle');
    setFeedback(
      genuinelyDenied
        ? 'Location access is blocked in browser settings. Enable Location for this site or continue with Betul default map.'
        : 'GPS did not lock yet — tap Allow again or use Near Me on the map anytime (Betul default remains active).'
    );
    return false;
  };

  const handleAllowCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamState('unsupported');
      return false;
    }
    setCamState('requesting');
    setFeedback('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      // Release camera immediately so device hardware LED turns off right away
      stream.getTracks().forEach((t) => t.stop());
      setCamState('granted');
      setFeedback('Camera verified — ready for passport DP face check, KYC uploads, and shift QR check-in.');
      return true;
    } catch {
      setCamState('denied');
      setFeedback('Camera access skipped. You can upload photos from gallery anytime.');
      return false;
    }
  };

  const handleAllowBackgroundSync = async () => {
    setBgState('requesting');
    setFeedback('');
    try {
      const reg =
        'serviceWorker' in navigator ? await navigator.serviceWorker.ready.catch(() => null) : null;
      const result = await registerBackgroundSyncFeatures(reg);
      if (result.persistentStorageGranted || result.periodicSyncRegistered) {
        setBgState('granted');
        setFeedback('Background Sync & Persistent Storage enabled so alerts stay connected offline.');
        return true;
      }
      setBgState('granted');
      setFeedback('Service Worker background listener active for this device.');
      return true;
    } catch {
      setBgState('idle');
      return false;
    }
  };

  const handleAllowAllStepByStep = async () => {
    setRunningAll(true);
    setFeedback('Requesting essential permissions one by one...');
    try {
      if (notifState !== 'granted' && notifState !== 'unsupported') {
        await handleAllowNotifications();
      }
      if (geoState !== 'granted' && geoState !== 'unsupported') {
        await handleAllowLocation();
      }
      if (camState !== 'granted' && camState !== 'unsupported') {
        await handleAllowCamera();
      }
      if (bgState !== 'granted') {
        await handleAllowBackgroundSync();
      }
    } finally {
      setRunningAll(false);
    }
  };

  const grantedCount = [notifState, geoState, camState, bgState].filter((s) => s === 'granted').length;

  const renderStatusText = (state: StepState) => {
    if (state === 'granted') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Allowed
        </span>
      );
    }
    if (state === 'denied') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
          <AlertCircle className="h-3.5 w-3.5" />
          Blocked
        </span>
      );
    }
    if (state === 'unsupported') {
      return <span className="text-xs font-medium text-slate-400">Unavailable</span>;
    }
    if (state === 'requesting') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Requesting
        </span>
      );
    }
    return <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Tap Allow</span>;
  };

  const rows = [
    {
      id: 'notif',
      icon: BellRing,
      title: 'Mobile Background Push Alerts',
      desc: 'Receive job invites, employer messages, and payout alerts even when the installed app is closed.',
      state: notifState,
      onAllow: handleAllowNotifications,
    },
    {
      id: 'geo',
      icon: MapPin,
      title: 'Live GPS Location',
      desc: 'Show nearby shifts on the live radar and send alerts when new jobs open near you.',
      state: geoState,
      onAllow: handleAllowLocation,
    },
    {
      id: 'cam',
      icon: Camera,
      title: 'Camera Access',
      desc: 'Used for passport DP face verification, KYC document scans, and shift check-in.',
      state: camState,
      onAllow: handleAllowCamera,
    },
    {
      id: 'bg',
      icon: Database,
      title: 'Background Sync & Storage',
      desc: 'Keeps the Service Worker connected so missed notifications sync automatically on reconnect.',
      state: bgState,
      onAllow: handleAllowBackgroundSync,
    },
  ];

  return (
    <OverlayPortal>
      <div
        className={`fixed inset-0 ${OVERLAY_Z.modal} flex items-end justify-center bg-slate-950/65 sm:items-center sm:p-4`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="startup-perms-title"
    >
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:rounded-3xl">
        {/* Sheet Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 pb-4 pt-5 dark:border-slate-800">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white dark:bg-white dark:text-slate-950">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="startup-perms-title"
                className="text-base font-bold tracking-tight text-slate-900 dark:text-white"
              >
                Setup Device Permissions
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Allow hardware & background access once so job alerts arrive on your phone automatically.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close permission setup"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {/* Progress readout */}
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Hardware & Background Readiness
            </span>
            <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
              {grantedCount} / 4 Ready
            </span>
          </div>

          {/* iPhone Safari Install Hint */}
          {isIOS && !isStandalone && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-3.5 text-xs text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-100">
              <div className="flex items-start gap-2.5">
                <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
                <div>
                  <p className="font-semibold">iPhone / iPad Background Push Tip</p>
                  <p className="mt-0.5 leading-relaxed opacity-90">
                    Tap Safari’s <strong>Share</strong> icon and choose <strong>Add to Home Screen</strong>, then open Work Workers from your Home Screen to enable iOS lock-screen push alerts.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Install CTA on Android/Desktop if installable */}
          {isInstallable && !isStandalone && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  Install Work Workers App
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Installing keeps background notifications reliable on mobile.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onInstallApp()}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-950"
              >
                <Download className="h-3.5 w-3.5" />
                Install
              </button>
            </div>
          )}

          {/* Permission Rows */}
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/70">
            {rows.map((row) => {
              const Icon = row.icon;
              return (
                <div key={row.id} className="flex items-center justify-between gap-3 p-3.5">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {row.title}
                        </p>
                        {renderStatusText(row.state)}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {row.desc}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={row.state === 'granted' || row.state === 'requesting' || row.state === 'unsupported' || runningAll}
                    onClick={() => void row.onAllow()}
                    className={`min-h-[44px] shrink-0 rounded-xl px-3.5 text-xs font-semibold transition ${
                      row.state === 'granted'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200'
                    }`}
                  >
                    {row.state === 'granted' ? 'Done' : row.state === 'requesting' ? '...' : 'Allow'}
                  </button>
                </div>
              );
            })}
          </div>

          {feedback && (
            <p className="rounded-xl bg-slate-100 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {feedback}
            </p>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col gap-2 border-t border-slate-100 bg-slate-50/80 px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] dark:border-slate-800 dark:bg-slate-950/60 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={onComplete}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {grantedCount >= 2 ? 'Continue to App' : 'Skip for Now'}
          </button>
          <button
            type="button"
            disabled={runningAll || grantedCount === 4}
            onClick={() => void handleAllowAllStepByStep()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-amber-400 disabled:opacity-50"
          >
            {runningAll && <Loader2 className="h-4 w-4 animate-spin" />}
            {grantedCount === 4 ? 'All Permissions Active' : 'Allow All Step-by-Step'}
          </button>
        </div>
      </div>
      </div>
    </OverlayPortal>
  );
};
