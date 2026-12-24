import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Monitor,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWA';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

interface InstallGuideContentProps {
  onClose?: () => void;
}

export const PWAInstallPanel: React.FC<InstallGuideContentProps> = ({ onClose }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } = usePWAInstall();
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [installing, setInstalling] = useState(false);

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleNativeInstall = async () => {
    setInstalling(true);
    try {
      const outcome = await install();
      if (outcome === 'accepted' && onClose) onClose();
    } finally {
      setInstalling(false);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-4">
      {/* App Identity Header */}
      <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70">
        <img loading="lazy" decoding="async"
          src="/pwa-192x192.png"
          alt="Work Workers App Icon"
          referrerPolicy="no-referrer"
          className="w-12 h-12 rounded-xl shadow-sm shrink-0 object-cover"
         
        />
        <div className="min-w-0 flex-1">
          <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Work Workers — Betul
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Native app install · Full-screen · Offline ready
          </div>
        </div>
        {isInstalled && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
            <CheckCircle2 className="w-4 h-4" />
            Installed
          </span>
        )}
      </div>

      {isInstalled ? (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 text-xs text-emerald-800 dark:text-emerald-300 leading-relaxed">
          Work Workers is installed as a standalone app on this device. Offline caching and automatic updates are active.
        </div>
      ) : isInstallable ? (
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={installing}
            onClick={() => void handleNativeInstall()}
            className="brand-btn w-full min-h-[48px] rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-transform disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            {installing ? 'Opening Install Dialog...' : 'Install Work Workers App'}
          </button>
          <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
            Installs directly like a native app (not a browser bookmark).
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {isInIframe && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/80 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-2.5">
              <p className="font-medium leading-relaxed">
                Browser security blocks native app installation inside a preview frame. Open Work Workers directly in a full browser tab to trigger one-tap <strong>Install App</strong>:
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={appUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="brand-btn px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  Open Live App to Install
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5"
                >
                  {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedUrl ? 'Link Copied' : 'Copy App Link'}
                </button>
              </div>
            </div>
          )}

          {/* Device-specific native install steps */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className={`p-3.5 space-y-1 ${isAndroid ? 'bg-orange-50/40 dark:bg-orange-950/10' : ''}`}>
              <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Smartphone className="w-4 h-4 brand-text" />
                Android (Chrome / Edge / Brave)
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Open the live URL in Chrome, tap <strong>Install App</strong> in the top bar (or open the <strong>⋮ menu</strong> → <strong>Install app</strong>) to install the standalone Android app package.
              </p>
            </div>

            <div className={`p-3.5 space-y-1 ${!isAndroid && !isIOS ? 'bg-orange-50/40 dark:bg-orange-950/10' : ''}`}>
              <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Monitor className="w-4 h-4 brand-text" />
                Desktop (Chrome / Edge)
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Click the <strong>Install App</strong> button in the top bar or the <strong>Install icon</strong> in the browser address bar to install Work Workers as a desktop app window.
              </p>
            </div>

            {isIOS && (
              <div className="p-3.5 space-y-1 bg-orange-50/40 dark:bg-orange-950/10">
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Share className="w-4 h-4 brand-text" />
                  iPhone &amp; iPad (Safari)
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Safari on iOS requires installing via the <strong>Share</strong> button at the bottom of the screen to launch Work Workers in full-screen standalone mode.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const PWAInstallButton: React.FC<{ label: string; compact?: boolean }> = ({
  label,
  compact = false,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [showModal, setShowModal] = useState(false);
  const [installing, setInstalling] = useState(false);

  // Hide install button automatically once running as an installed standalone app
  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      setInstalling(true);
      try {
        await install();
      } finally {
        setInstalling(false);
      }
      return;
    }
    setShowModal(true);
  };

  return (
    <>
      <button
        type="button"
        disabled={installing}
        onClick={() => void handleClick()}
        aria-label={label}
        title={label}
        className={
          compact
            ? 'min-w-[36px] min-h-[36px] px-2 sm:px-3 py-1.5 rounded-2xl border border-amber-200/90 dark:border-amber-700/60 bg-amber-50/90 dark:bg-amber-950/40 text-xs font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/60 flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.97] transition-all disabled:opacity-60 shadow-[inset_2px_2px_4px_rgba(255,255,255,0.85),0_4px_10px_-4px_rgba(217,119,6,0.22)]'
            : 'w-full min-h-[42px] flex items-center justify-center gap-2 rounded-2xl border border-amber-200/90 dark:border-amber-700/60 bg-amber-50/90 dark:bg-amber-950/40 px-3.5 py-2 text-xs font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/60 active:scale-[0.97] transition-all whitespace-nowrap disabled:opacity-60 shadow-[inset_2px_2px_4px_rgba(255,255,255,0.85),0_6px_12px_-6px_rgba(217,119,6,0.22)]'
        }
      >
        <Download className="w-3.5 h-3.5 brand-text shrink-0" />
        <span className={compact ? 'hidden sm:inline' : ''}>
          {installing ? 'Installing...' : label}
        </span>
      </button>

      {showModal && (
        <OverlayPortal>
          <div
            className={`fixed inset-0 ${OVERLAY_Z.modal} flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4`}
            onClick={() => setShowModal(false)}
          >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xl space-y-4 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Install Work Workers App
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close install dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <PWAInstallPanel onClose={() => setShowModal(false)} />

            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="w-full min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              Close
            </button>
          </div>
          </div>
        </OverlayPortal>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC<{ message: string }> = ({ message }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] md:bottom-4 left-3 md:left-4 z-[35] max-w-[calc(100vw-1.5rem)] flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>{message}</span>
    </div>
  );
};
