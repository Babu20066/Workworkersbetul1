import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __rmDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

type InstallListener = () => void;

const installListeners = new Set<InstallListener>();
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let sharedIsInstalled = false;
let globalInstallListenersAttached = false;

function notifyInstallListeners() {
  installListeners.forEach((cb) => cb());
}

function checkStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function ensureGlobalInstallListeners() {
  if (typeof window === 'undefined' || globalInstallListenersAttached) return;
  globalInstallListenersAttached = true;

  sharedIsInstalled = checkStandaloneMode();
  if (window.__rmDeferredInstallPrompt) {
    sharedDeferredPrompt = window.__rmDeferredInstallPrompt;
  }

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    window.__rmDeferredInstallPrompt = sharedDeferredPrompt;
    notifyInstallListeners();
  });

  window.addEventListener('appinstalled', () => {
    sharedIsInstalled = true;
    sharedDeferredPrompt = null;
    window.__rmDeferredInstallPrompt = null;
    notifyInstallListeners();
  });

  const displayMedia = window.matchMedia('(display-mode: standalone)');
  displayMedia.addEventListener?.('change', (e) => {
    if (e.matches) {
      sharedIsInstalled = true;
      sharedDeferredPrompt = null;
      window.__rmDeferredInstallPrompt = null;
      notifyInstallListeners();
    }
  });
}

// Attach immediately on module load so early browser events are never dropped
ensureGlobalInstallListeners();

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => sharedDeferredPrompt
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => sharedIsInstalled);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);

  useEffect(() => {
    ensureGlobalInstallListeners();

    const sync = () => {
      setDeferredPrompt(sharedDeferredPrompt);
      setIsInstalled(sharedIsInstalled);
    };

    installListeners.add(sync);
    sync();

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));
    setIsAndroid(/android/.test(ua));

    try {
      setIsInIframe(window.self !== window.top);
    } catch {
      setIsInIframe(true);
    }

    return () => {
      installListeners.delete(sync);
    };
  }, []);

  const install = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const promptEvent = sharedDeferredPrompt || window.__rmDeferredInstallPrompt;
    if (!promptEvent) return 'unavailable';
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === 'accepted') {
      sharedIsInstalled = true;
      sharedDeferredPrompt = null;
      window.__rmDeferredInstallPrompt = null;
      notifyInstallListeners();
      return 'accepted';
    }
    return 'dismissed';
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isAndroid,
    isInIframe,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}

export async function requestBrowserPushPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  return Notification.requestPermission();
}

export interface BrowserNotificationOptions {
  url?: string;
  tag?: string;
  vibrate?: number[];
  silent?: boolean;
  actions?: Array<{ action: string; title: string }>;
}

export function fireBrowserNotification(
  title: string,
  body: string,
  opts?: BrowserNotificationOptions
) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const url = opts?.url && opts.url.startsWith('/') ? opts.url : '/';
  const tag = opts?.tag || `rozgarmap-local-${Date.now()}`;

  // Prefer Service Worker showNotification — required on Android Chrome installed PWAs
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.ready
      .then((reg) => {
        const swOptions: NotificationOptions & {
          vibrate?: number[];
          actions?: Array<{ action: string; title: string }>;
        } = {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag,
          silent: Boolean(opts?.silent),
          data: { url },
        };
        if (!opts?.silent && opts?.vibrate && opts.vibrate.length > 0) {
          swOptions.vibrate = opts.vibrate;
        }
        if (opts?.actions && opts.actions.length > 0) {
          swOptions.actions = opts.actions.slice(0, 2);
        }
        return reg.showNotification(title, swOptions);
      })
      .catch(() => {
        try {
          new Notification(title, {
            body,
            icon: '/pwa-192x192.png',
            tag,
          });
        } catch {
          // Ignore in restricted iframe contexts
        }
      });
    return;
  }

  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag,
    });
  } catch {
    // Ignore in restricted iframe contexts
  }
}
