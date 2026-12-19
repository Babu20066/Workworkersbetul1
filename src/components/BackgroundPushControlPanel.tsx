import React, { useEffect, useState } from 'react';
import {
  BellOff,
  BellRing,
  CheckCircle2,
  Clock,
  Cpu,
  Layers,
  Loader2,
  MapPin,
  MessageSquare,
  Moon,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Vibrate,
  Wallet,
  Wifi,
  AlertCircle,
} from 'lucide-react';
import type {
  NotificationPreferences,
  PushDiagnosticsState,
  VibrationPatternPreset,
} from '../types';
import { previewVibrationPattern } from '../services/pushNotificationClient';

interface BackgroundPushControlPanelProps {
  uid: string | null;
  prefs: NotificationPreferences;
  diagnostics: PushDiagnosticsState;
  isIOS: boolean;
  isAndroid: boolean;
  onChangePrefs: (next: NotificationPreferences) => void;
  onEnableBackgroundPush: () => Promise<void>;
  onDisableBackgroundPush: () => Promise<void>;
  onScheduleTestPush: (delaySec: number) => Promise<{ ok: boolean; message?: string }>;
  onOpenStartupPermissions: () => void;
  onRefreshDiagnostics: () => Promise<void>;
}

const VIBRATION_OPTIONS: Array<{ id: VibrationPatternPreset; label: string; desc: string }> = [
  { id: 'standard', label: 'Standard', desc: 'Crisp pulse' },
  { id: 'double', label: 'Double', desc: 'Two taps' },
  { id: 'urgent', label: 'Urgent', desc: 'Triple buzz' },
  { id: 'silent', label: 'Silent', desc: 'No vibrate' },
];

const RADIUS_OPTIONS = [5, 10, 15, 25, 50];

export const BackgroundPushControlPanel: React.FC<BackgroundPushControlPanelProps> = ({
  uid,
  prefs,
  diagnostics,
  isIOS,
  isAndroid,
  onChangePrefs,
  onEnableBackgroundPush,
  onDisableBackgroundPush,
  onScheduleTestPush,
  onOpenStartupPermissions,
  onRefreshDiagnostics,
}) => {
  const [busyPush, setBusyPush] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [countdown, setCountdown] = useState<number>(0);
  const [testFeedback, setTestFeedback] = useState<string>('');
  const [guideTab, setGuideTab] = useState<'android' | 'iphone' | 'how'>(
    isIOS ? 'iphone' : 'android'
  );

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

  const handleEnable = async () => {
    setBusyPush(true);
    try {
      await onEnableBackgroundPush();
    } finally {
      setBusyPush(false);
    }
  };

  const handleDisable = async () => {
    setBusyPush(true);
    try {
      await onDisableBackgroundPush();
    } finally {
      setBusyPush(false);
    }
  };

  const handleRunTest = async (delaySec: number) => {
    setTestFeedback('');
    const res = await onScheduleTestPush(delaySec);
    if (!res.ok) {
      setTestFeedback(res.message || 'Could not trigger test notification.');
      return;
    }
    if (delaySec > 0) {
      setCountdown(delaySec);
      setTestFeedback(
        `Lock or minimize your phone now! Push alert will arrive in ${delaySec} seconds.`
      );
    } else {
      setTestFeedback('Instant test push dispatched to your device.');
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshDiagnostics();
    } finally {
      setRefreshing(false);
    }
  };

  const statusTone = (ok: boolean, warn = false) =>
    ok
      ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
      : warn
      ? 'text-amber-700 dark:text-amber-400 font-semibold'
      : 'text-slate-500 dark:text-slate-400 font-medium';

  const diagnosticItems = [
    {
      label: 'Service Worker (Background Engine)',
      value: diagnostics.serviceWorkerReady ? 'Running' : 'Initializing',
      ok: diagnostics.serviceWorkerReady,
    },
    {
      label: 'Firebase Push Sync (Cloud)',
      value: diagnostics.firebasePushReady
        ? diagnostics.pushMode === 'hybrid'
          ? 'Active (Hybrid)'
          : 'Active (Firebase)'
        : diagnostics.pushSubscribed
        ? 'Web Push Active'
        : uid
        ? 'Ready to Enable'
        : 'Sign in required',
      ok: Boolean(diagnostics.firebasePushReady || diagnostics.pushSubscribed),
    },
    {
      label: 'Background Push (Auto-Secured)',
      value:
        diagnostics.pushSubscribed
          ? `Connected (${Math.max(1, diagnostics.activeDevicesCount)} device${
              diagnostics.activeDevicesCount > 1 ? 's' : ''
            })`
          : diagnostics.notificationPermission === 'denied'
          ? 'Blocked in Browser'
          : 'Not Subscribed',
      ok: diagnostics.pushSubscribed,
      warn: diagnostics.notificationPermission === 'denied',
    },
    {
      label: 'Live Connection Stream (SSE)',
      value: diagnostics.sseConnected
        ? 'Connected'
        : typeof navigator !== 'undefined' && !navigator.onLine
        ? 'Paused (Offline)'
        : uid
        ? 'Reconnecting'
        : 'Sign in required',
      ok: diagnostics.sseConnected,
    },
    {
      label: 'Periodic Background Sync',
      value: diagnostics.periodicSyncRegistered
        ? 'Active (15m catch-up)'
        : diagnostics.periodicSyncSupported
        ? 'Ready after Install'
        : 'Fallback via Web Push',
      ok: diagnostics.periodicSyncRegistered || diagnostics.pushSubscribed,
    },
    {
      label: 'Persistent Storage & PWA Mode',
      value: `${diagnostics.persistentStorageGranted ? 'Protected' : 'Standard'} · ${
        diagnostics.isStandalonePwa ? 'Installed App' : 'Browser Tab'
      }`,
      ok: diagnostics.isStandalonePwa || diagnostics.persistentStorageGranted,
    },
  ];

  return (
    <div className="space-y-4">
      {/* 1. Always-Connected Background Push Status & Actions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white dark:bg-white dark:text-slate-950">
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Always-Connected Mobile Push Notifications
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Stays connected in the background when installed from your browser so job applications, hires, messages, and payouts reach your lock screen.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh Status
          </button>
        </div>

        {/* Clean Key-Value Diagnostics Table */}
        <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/50">
          {diagnosticItems.map((item) => (
            <div
              key={item.label}
              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
            >
              <span className="text-slate-600 dark:text-slate-400">{item.label}</span>
              <span className={`font-mono tabular-nums ${statusTone(item.ok, item.warn)}`}>
                {item.value}
              </span>
            </div>
          ))}
        </div>

        {/* Primary Action Row */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyPush}
            onClick={() => void handleEnable()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-4 text-xs font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
          >
            {busyPush ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <BellRing className="h-4 w-4" />
            )}
            {diagnostics.pushSubscribed
              ? 'Reconnect Background Push'
              : 'Enable Background Push'}
          </button>

          <button
            type="button"
            onClick={onOpenStartupPermissions}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Hardware Permissions Wizard
          </button>

          {diagnostics.pushSubscribed && (
            <button
              type="button"
              disabled={busyPush}
              onClick={() => void handleDisable()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <BellOff className="h-3.5 w-3.5" />
              Pause Device Push
            </button>
          )}
        </div>
      </div>

      {/* 2. Delayed 5-Second Lock-Screen Push Tester */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Lock-Screen Background Test (5-Second Timer)
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Tap the 5-second test, immediately minimize the app or lock your phone screen, and confirm the mobile notification pops up from the background.
            </p>
          </div>
          {countdown > 0 && (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500 font-mono text-lg font-bold tabular-nums text-slate-950">
              {countdown}s
            </div>
          )}
        </div>

        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!uid || countdown > 0}
            onClick={() => void handleRunTest(5)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
          >
            <Clock className="h-4 w-4" />
            {countdown > 0 ? `Delivering in ${countdown}s...` : 'Send 5s Lock-Screen Test Push'}
          </button>

          <button
            type="button"
            disabled={!uid}
            onClick={() => void handleRunTest(0)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <Send className="h-3.5 w-3.5" />
            Instant Test
          </button>
        </div>

        {!uid && (
          <p className="mt-2.5 flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            Sign in to link this device with your account and run background push tests.
          </p>
        )}

        {testFeedback && (
          <p className="mt-2.5 rounded-xl bg-slate-100 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {testFeedback}
          </p>
        )}
      </div>

      {/* 3. Event Categories, Nearby Radius, Quiet Hours, Vibration & Home Badge */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5 space-y-5">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Alert Categories &amp; Nearby Radius
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Choose which marketplace events wake your phone in the background.
          </p>
        </div>

        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          {[
            {
              key: 'jobsAndHires' as const,
              icon: CheckCircle2,
              title: 'Job Applications, Hires & Shift Invites',
              desc: 'When someone applies to your job, confirms a hire, or invites you to a shift.',
            },
            {
              key: 'directMessages' as const,
              icon: MessageSquare,
              title: 'Direct Employer–Worker Messages',
              desc: 'Instant push alerts whenever a worker or shop owner messages you on a job.',
            },
            {
              key: 'walletAndPayments' as const,
              icon: Wallet,
              title: 'Wallet, UPI Verification & Escrow Payouts',
              desc: 'UPI verification approvals, referral commission credits, and shift wage releases.',
            },
            {
              key: 'nearbyNewJobs' as const,
              icon: MapPin,
              title: 'New Nearby Jobs Posted Around You',
              desc: 'Alerts when employers post new openings inside your selected GPS radius.',
            },
          ].map((item) => {
            const Icon = item.icon;
            const enabled = prefs[item.key];
            return (
              <label
                key={item.key}
                className="flex cursor-pointer items-center justify-between gap-3 p-3.5"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {item.desc}
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => onChangePrefs({ ...prefs, [item.key]: e.target.checked })}
                  className="h-5 w-5 shrink-0 rounded accent-amber-500"
                />
              </label>
            );
          })}
        </div>

        {/* Nearby Radius Selector */}
        {prefs.nearbyNewJobs && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Nearby Job Alert Radius
              </span>
              <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                {prefs.nearbyRadiusKm} km
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {RADIUS_OPTIONS.map((km) => (
                <button
                  key={km}
                  type="button"
                  onClick={() => onChangePrefs({ ...prefs, nearbyRadiusKm: km })}
                  className={`min-h-[40px] rounded-xl border text-xs font-semibold tabular-nums transition ${
                    prefs.nearbyRadiusKm === km
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  {km} km
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Quiet Hours / DND */}
        <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Moon className="mt-0.5 h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Quiet Hours (Do Not Disturb)
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Silence non-urgent push notifications overnight while you rest.
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={prefs.quietHoursEnabled}
              onChange={(e) =>
                onChangePrefs({ ...prefs, quietHoursEnabled: e.target.checked })
              }
              className="h-5 w-5 shrink-0 rounded accent-amber-500"
            />
          </label>

          {prefs.quietHoursEnabled && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Start Time
                  </span>
                  <input
                    type="time"
                    value={prefs.quietStart}
                    onChange={(e) => onChangePrefs({ ...prefs, quietStart: e.target.value })}
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </label>
                <label className="block space-y-1 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    End Time
                  </span>
                  <input
                    type="time"
                    value={prefs.quietEnd}
                    onChange={(e) => onChangePrefs({ ...prefs, quietEnd: e.target.value })}
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </label>
              </div>
              <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={prefs.allowUrgentInQuietHours}
                  onChange={(e) =>
                    onChangePrefs({ ...prefs, allowUrgentInQuietHours: e.target.checked })
                  }
                  className="h-4 w-4 rounded accent-amber-500"
                />
                <span>Allow urgent Hire Confirmations, Direct Messages &amp; Escrow Payouts during Quiet Hours</span>
              </label>
            </div>
          )}
        </div>

        {/* Vibration Pattern & Home-Screen Unread Badge */}
        <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Vibrate className="h-4 w-4 text-slate-700 dark:text-slate-300" />
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                Mobile Vibration Pattern
              </span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Tap to feel on mobile
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {VIBRATION_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onChangePrefs({ ...prefs, vibrationPattern: opt.id });
                  previewVibrationPattern(opt.id);
                }}
                className={`min-h-[48px] rounded-xl border px-3 py-2 text-left transition ${
                  prefs.vibrationPattern === opt.id
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950'
                    : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
                }`}
              >
                <div className="text-xs font-bold">{opt.label}</div>
                <div className="text-[10px] opacity-75">{opt.desc}</div>
              </button>
            ))}
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 pt-1">
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Home-Screen Unread Badge Count
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Shows unread count directly on the installed Work Workers app icon (App Badging API).
              </div>
            </div>
            <input
              type="checkbox"
              checked={prefs.appBadgeEnabled}
              onChange={(e) => onChangePrefs({ ...prefs, appBadgeEnabled: e.target.checked })}
              className="h-5 w-5 shrink-0 rounded accent-amber-500"
            />
          </label>
        </div>
      </div>

      {/* 4. Step-by-Step Android / iPhone Setup Guide & How It Works */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Mobile Setup Guide &amp; How Background Push Works
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Complete guide explaining what keeps the app connected when closed, how it works, and phone setup steps.
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-950">
            {[
              { id: 'android' as const, label: isAndroid ? 'Android (You)' : 'Android' },
              { id: 'iphone' as const, label: isIOS ? 'iPhone (You)' : 'iPhone' },
              { id: 'how' as const, label: 'How It Works' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setGuideTab(tab.id)}
                className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition ${
                  guideTab === tab.id
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {guideTab === 'android' && (
          <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
            <li className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <strong className="font-bold text-slate-900 dark:text-white">
                1. Install from Chrome / Edge:
              </strong>{' '}
              Tap <strong>Install App</strong> in Work Workers or Chrome’s 3-dot menu → <strong>Add to Home screen / Install app</strong>. Chrome installs a native-like WebAPK.
            </li>
            <li className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <strong className="font-bold text-slate-900 dark:text-white">
                2. Allow Notifications &amp; Location:
              </strong>{' '}
              Open the installed Work Workers icon and tap <strong>Enable Background Push</strong> above. Android registers your phone directly with Google FCM push servers.
            </li>
            <li className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <strong className="font-bold text-slate-900 dark:text-white">
                3. Keep Delivery Instant on Battery Saver:
              </strong>{' '}
              Long-press the Work Workers (or Chrome) icon → <strong>App Info → Battery → Unrestricted</strong>, and confirm <strong>Notifications → All Work Workers notifications</strong> is turned ON.
            </li>
          </ol>
        )}

        {guideTab === 'iphone' && (
          <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
            <li className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <strong className="font-bold text-slate-900 dark:text-white">
                1. Open in Safari (iOS 16.4+ required):
              </strong>{' '}
              Apple only allows closed-app Web Push for apps installed via Safari’s Home Screen flow.
            </li>
            <li className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <strong className="font-bold text-slate-900 dark:text-white">
                2. Add to Home Screen:
              </strong>{' '}
              Tap the bottom <strong>Share</strong> icon → scroll down → tap <strong>Add to Home Screen</strong> → tap <strong>Add</strong>.
            </li>
            <li className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <strong className="font-bold text-slate-900 dark:text-white">
                3. Launch from Home Screen &amp; Enable Push:
              </strong>{' '}
              Open the new Work Workers Home Screen icon and tap <strong>Enable Background Push</strong>. iOS registers your iPhone with Apple APNs so alerts arrive on your lock screen with badges even when swiped closed.
            </li>
          </ol>
        )}

        {guideTab === 'how' && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {[
              {
                icon: Smartphone,
                title: '1. Web Push Protocol (VAPID)',
                text: 'Uses encrypted W3C Web Push signed with server-only VAPID keys. Messages travel through Google FCM (Android/Chrome) or Apple APNs (iPhone Safari) straight to your phone OS even when the browser is closed.',
              },
              {
                icon: Cpu,
                title: '2. Background Service Worker',
                text: 'A lightweight background script installed with the PWA stays registered with your OS. When a push wakes it up, it displays a rich notification with custom vibration, action buttons, and unread icon badge.',
              },
              {
                icon: Layers,
                title: '3. Periodic Background Sync',
                text: 'If your phone loses mobile signal or turns off, Periodic Sync wakes the Service Worker automatically once internet returns and fetches any missed job or payout alerts from the server.',
              },
              {
                icon: Wifi,
                title: '4. Live SSE Stream (In-App)',
                text: 'While Work Workers is open, a real-time Server-Sent Events stream pushes incoming job applications, direct messages, and payment approvals instantaneously without manual page reloads.',
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <Icon className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    {card.title}
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                    {card.text}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
