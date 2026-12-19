import React, { useEffect, useState } from 'react';
import {
  Bell,
  Camera,
  Crosshair,
  Database,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  Link2,
  RefreshCw,
  Settings2,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { fireBrowserNotification } from '../hooks/usePWA';
import { isSafeHttpUrl } from '../services/appsScriptBackend';
import type { PushDiagnosticsState } from '../types';
import type { Coordinates } from '../utils/geo';

interface PermissionsCenterPanelProps {
  uid: string | null;
  userEmail: string;
  appsScriptUrl: string;
  spreadsheetUrl: string | null;
  driveFolderUrl: string | null;
  driveFilesCount: number;
  userCoords: Coordinates | null;
  pushStatus: NotificationPermission | 'unsupported';
  pushDiagnostics?: PushDiagnosticsState;
  onRequireAuth: () => void;
  onCheckSession: () => Promise<void>;
  onOpenGoogleStorage: () => void;
  onRequestLocation: () => void;
  onEnablePush: () => Promise<void>;
  onOpenStartupPermissions?: () => void;
  onOpenPushSettings?: () => void;
}

type GeoPermissionState = 'granted' | 'prompt' | 'denied' | 'unknown';

export const PermissionsCenterPanel: React.FC<PermissionsCenterPanelProps> = ({
  uid,
  userEmail,
  appsScriptUrl,
  spreadsheetUrl,
  driveFolderUrl,
  driveFilesCount,
  userCoords,
  pushStatus,
  pushDiagnostics,
  onRequireAuth,
  onCheckSession,
  onOpenGoogleStorage,
  onRequestLocation,
  onEnablePush,
  onOpenStartupPermissions,
  onOpenPushSettings,
}) => {
  const [geoPermission, setGeoPermission] = useState<GeoPermissionState>('unknown');
  const [camPermission, setCamPermission] = useState<GeoPermissionState>('unknown');
  const [checkingSession, setCheckingSession] = useState(false);

  useEffect(() => {
    let active = true;
    let statusObj: PermissionStatus | null = null;
    const handleChange = () => {
      if (active && statusObj) {
        setGeoPermission(statusObj.state as GeoPermissionState);
      }
    };

    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' as PermissionName })
        .then((status) => {
          if (!active) return;
          statusObj = status;
          setGeoPermission(status.state as GeoPermissionState);
          status.addEventListener?.('change', handleChange);
        })
        .catch(() => {
          if (active) setGeoPermission('unknown');
        });

      navigator.permissions
        .query({ name: 'camera' as PermissionName })
        .then((status) => {
          if (active) setCamPermission(status.state as GeoPermissionState);
        })
        .catch(() => {
          if (active) setCamPermission('unknown');
        });
    }

    return () => {
      active = false;
      statusObj?.removeEventListener?.('change', handleChange);
    };
  }, []);

  const appsScriptConnected = Boolean(appsScriptUrl);
  const signedIn = Boolean(uid);
  const locationAllowed = Boolean(userCoords) || geoPermission === 'granted';
  const pushAllowed = pushStatus === 'granted';
  const camAllowed = camPermission === 'granted';
  const bgReady = Boolean(pushDiagnostics?.pushSubscribed || pushDiagnostics?.serviceWorkerReady);

  const activeCount = [
    appsScriptConnected,
    signedIn,
    locationAllowed,
    pushAllowed,
    camAllowed,
    bgReady,
  ].filter(Boolean).length;

  const handleRequestCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      stream.getTracks().forEach((t) => t.stop());
      setCamPermission('granted');
    } catch {
      setCamPermission('denied');
    }
  };

  const stateTextClass = (state: 'active' | 'blocked' | 'idle') =>
    state === 'active'
      ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
      : state === 'blocked'
      ? 'text-red-600 dark:text-red-400 font-semibold'
      : 'text-slate-500 dark:text-slate-400 font-medium';

  const handleVerifySession = async () => {
    setCheckingSession(true);
    try {
      await onCheckSession();
    } finally {
      setCheckingSession(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Access Overview */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-xl">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Connections &amp; Device Permissions
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Manage your Google Apps Script Web App connection (for Google Sheets &amp; Drive), verify your Simple Sign-In session, and control browser GPS &amp; alert permissions.
            </p>
          </div>
          <div className="text-right shrink-0">
            <div className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {activeCount} / 6
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Active</div>
          </div>
        </div>

        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-600 dark:text-slate-300">
            Signed-in account:{' '}
            <strong className="font-semibold text-slate-900 dark:text-white">
              {uid && userEmail ? userEmail : 'Not signed in'}
            </strong>
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenStartupPermissions && (
              <button
                type="button"
                onClick={onOpenStartupPermissions}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Startup Permissions Wizard
              </button>
            )}
            {onOpenPushSettings && (
              <button
                type="button"
                onClick={onOpenPushSettings}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                <Settings2 className="w-3.5 h-3.5" />
                Background Push &amp; 5s Test
              </button>
            )}
            {!uid && (
              <button
                type="button"
                onClick={onRequireAuth}
                className="brand-btn min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold"
              >
                Continue with Google
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 4 Guided Access Rows */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
        {/* 1. Google Apps Script Backend (Sheets & Drive) */}
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Link2 className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  Google Apps Script (Sheets &amp; Drive)
                </span>
                <span className="text-xs text-slate-400" aria-hidden="true">
                  ·
                </span>
                <span className={`text-xs ${stateTextClass(appsScriptConnected ? 'active' : 'idle')}`}>
                  {appsScriptConnected ? `Connected (${driveFilesCount} Drive files)` : 'Not Configured'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Runs your Google Sheet database and Google Drive photo/KYC folder directly via your deployed Apps Script Web App URL.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 sm:justify-end">
            {appsScriptConnected ? (
              <>
                {spreadsheetUrl && isSafeHttpUrl(spreadsheetUrl) && (
                  <a
                    href={spreadsheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                    Sheet
                    <ExternalLink className="w-3 h-3 opacity-60" />
                  </a>
                )}
                {driveFolderUrl && isSafeHttpUrl(driveFolderUrl) && (
                  <a
                    href={driveFolderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-indigo-600" />
                    Drive
                    <ExternalLink className="w-3 h-3 opacity-60" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={onOpenGoogleStorage}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Configure URL
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenGoogleStorage}
                className="brand-btn min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold"
              >
                Setup Apps Script URL
              </button>
            )}
          </div>
        </div>

        {/* 2. Simple Sign-In & Session Check */}
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  Sign-In Account &amp; Session Check
                </span>
                <span className="text-xs text-slate-400" aria-hidden="true">
                  ·
                </span>
                <span className={`text-xs ${stateTextClass(signedIn ? 'active' : 'idle')}`}>
                  {signedIn ? 'Signed In' : 'Signed Out'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Verifies your active session token directly against the Apps Script <code className="font-mono">Sessions</code> sheet (<code className="font-mono">auth_check</code>).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 sm:justify-end">
            {signedIn ? (
              <button
                type="button"
                disabled={checkingSession}
                onClick={() => void handleVerifySession()}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                {checkingSession ? 'Checking...' : 'Check Sign-In Session'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequireAuth}
                className="brand-btn min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold"
              >
                Continue with Google
              </button>
            )}
          </div>
        </div>

        {/* 3. GPS Location */}
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 brand-text flex items-center justify-center shrink-0">
              <Crosshair className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  GPS Location (Nearby Jobs &amp; Distance)
                </span>
                <span className="text-xs text-slate-400" aria-hidden="true">
                  ·
                </span>
                <span
                  className={`text-xs ${stateTextClass(
                    locationAllowed ? 'active' : geoPermission === 'denied' ? 'blocked' : 'idle'
                  )}`}
                >
                  {locationAllowed
                    ? 'Allowed'
                    : geoPermission === 'denied'
                    ? 'Blocked'
                    : 'Not Set'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Calculates walking or riding distance to nearby shop jobs and pins your exact
                worksite when posting work.
              </p>
              {userCoords && (
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-0.5 tabular-nums">
                  Current GPS: {userCoords.lat.toFixed(4)}, {userCoords.lng.toFixed(4)}
                </div>
              )}
              {geoPermission === 'denied' && !userCoords && (
                <div className="text-[11px] text-red-600 dark:text-red-400 pt-0.5">
                  Location is blocked in browser settings. Re-enable it from your browser address
                  bar and tap Refresh GPS.
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 sm:justify-end">
            <button
              type="button"
              onClick={onRequestLocation}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                locationAllowed
                  ? 'border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
                  : 'brand-btn'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {locationAllowed ? 'Refresh GPS' : 'Allow Location'}
            </button>
          </div>
        </div>

        {/* 4. Browser Push Alerts */}
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  Browser Push Alerts (Hire &amp; Escrow Updates)
                </span>
                <span className="text-xs text-slate-400" aria-hidden="true">
                  ·
                </span>
                <span
                  className={`text-xs ${stateTextClass(
                    pushAllowed ? 'active' : pushStatus === 'denied' ? 'blocked' : 'idle'
                  )}`}
                >
                  {pushAllowed
                    ? 'Allowed'
                    : pushStatus === 'denied'
                    ? 'Blocked'
                    : pushStatus === 'unsupported'
                    ? 'Unsupported'
                    : 'Not Set'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Sends instant device alerts when an employer confirms your hire, locks escrow, or
                releases payment.
              </p>
              {pushStatus === 'denied' && (
                <div className="text-[11px] text-red-600 dark:text-red-400 pt-0.5">
                  Alerts are blocked by your browser. Allow notifications in site settings to turn
                  them back on.
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 sm:justify-end">
            {pushAllowed ? (
              <button
                type="button"
                onClick={() =>
                  fireBrowserNotification(
                    'Work Workers Permissions Active',
                    'Your device alerts for jobs, hires, messages, and escrow releases are working.',
                    { url: '/?view=settings&section=notifications' }
                  )
                }
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Send Test Alert
              </button>
            ) : pushStatus !== 'unsupported' ? (
              <button
                type="button"
                onClick={() => void onEnablePush()}
                disabled={pushStatus === 'denied'}
                className="brand-btn min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50"
              >
                Enable Alerts
              </button>
            ) : (
              <span className="text-xs text-slate-400">Not supported</span>
            )}
          </div>
        </div>

        {/* 5. Camera Hardware Readiness */}
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
              <Camera className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  Camera Access (Passport DP &amp; KYC Docs)
                </span>
                <span className="text-xs text-slate-400" aria-hidden="true">
                  ·
                </span>
                <span
                  className={`text-xs ${stateTextClass(
                    camAllowed ? 'active' : camPermission === 'denied' ? 'blocked' : 'idle'
                  )}`}
                >
                  {camAllowed ? 'Allowed' : camPermission === 'denied' ? 'Blocked' : 'Not Set'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Used for registration passport photo face validation, KYC verification uploads, and shift QR scanning.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 sm:justify-end">
            <button
              type="button"
              onClick={() => void handleRequestCamera()}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold ${
                camAllowed
                  ? 'border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
                  : 'brand-btn'
              }`}
            >
              {camAllowed ? 'Recheck Camera' : 'Allow Camera'}
            </button>
          </div>
        </div>

        {/* 6. Background Push & Periodic Sync Connection */}
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  Background Push &amp; Periodic Sync
                </span>
                <span className="text-xs text-slate-400" aria-hidden="true">
                  ·
                </span>
                <span className={`text-xs ${stateTextClass(bgReady ? 'active' : 'idle')}`}>
                  {pushDiagnostics?.pushSubscribed
                    ? 'VAPID Push Connected'
                    : pushDiagnostics?.serviceWorkerReady
                    ? 'Service Worker Active'
                    : 'Pending Setup'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Keeps the installed PWA connected in the background so job applications, hires, messages, and payouts trigger native mobile alerts.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 sm:justify-end">
            {onOpenPushSettings && (
              <button
                type="button"
                onClick={onOpenPushSettings}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Push Controls &amp; Guide
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Security Guarantee */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          <strong className="font-semibold text-slate-900 dark:text-slate-100">
            In-memory session &amp; server-verified sign-in:
          </strong>{' '}
          Your sign-in session token stays strictly in browser memory (never saved to local storage) and is checked on every protected Apps Script request. KYC documents and account backups remain private in your Google Drive.
        </div>
      </div>
    </div>
  );
};
