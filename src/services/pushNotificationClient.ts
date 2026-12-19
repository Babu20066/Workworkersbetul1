import type {
  JobDirectMessage,
  NotificationPreferences,
  PushDiagnosticsState,
  VibrationPatternPreset,
} from '../types';

const PREFS_STORAGE_KEY = 'rm_notif_prefs_v1';
const STARTUP_PERMS_SEEN_KEY = 'rm_startup_perms_seen_v1';
const LAST_SYNC_ISO_KEY = 'rm_last_push_sync_iso_v1';

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  jobsAndHires: true,
  directMessages: true,
  walletAndPayments: true,
  nearbyNewJobs: true,
  nearbyRadiusKm: 15,
  quietHoursEnabled: false,
  quietStart: '22:00',
  quietEnd: '07:00',
  allowUrgentInQuietHours: true,
  vibrationPattern: 'standard',
  appBadgeEnabled: true,
};

export function loadNotificationPrefs(): NotificationPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_NOTIFICATION_PREFS };
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_NOTIFICATION_PREFS };
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
    return {
      jobsAndHires: parsed.jobsAndHires !== false,
      directMessages: parsed.directMessages !== false,
      walletAndPayments: parsed.walletAndPayments !== false,
      nearbyNewJobs: parsed.nearbyNewJobs !== false,
      nearbyRadiusKm: Math.min(100, Math.max(1, Number(parsed.nearbyRadiusKm ?? 15) || 15)),
      quietHoursEnabled: Boolean(parsed.quietHoursEnabled),
      quietStart:
        typeof parsed.quietStart === 'string' && /^\d{2}:\d{2}$/.test(parsed.quietStart)
          ? parsed.quietStart
          : '22:00',
      quietEnd:
        typeof parsed.quietEnd === 'string' && /^\d{2}:\d{2}$/.test(parsed.quietEnd)
          ? parsed.quietEnd
          : '07:00',
      allowUrgentInQuietHours: parsed.allowUrgentInQuietHours !== false,
      vibrationPattern:
        parsed.vibrationPattern === 'standard' ||
        parsed.vibrationPattern === 'double' ||
        parsed.vibrationPattern === 'urgent' ||
        parsed.vibrationPattern === 'silent'
          ? parsed.vibrationPattern
          : 'standard',
      appBadgeEnabled: parsed.appBadgeEnabled !== false,
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFS };
  }
}

export function saveNotificationPrefs(prefs: NotificationPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function hasCompletedStartupPermissions(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(STARTUP_PERMS_SEEN_KEY) === '1';
  } catch {
    return true;
  }
}

export function markStartupPermissionsSeen(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STARTUP_PERMS_SEEN_KEY, '1');
  } catch {
    // Ignore
  }
}

export function isCurrentlyInQuietHours(prefs: NotificationPreferences, now = new Date()): boolean {
  if (!prefs.quietHoursEnabled) return false;
  const [sh, sm] = prefs.quietStart.split(':').map(Number);
  const [eh, em] = prefs.quietEnd.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return false;
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;
  const curMin = now.getHours() * 60 + now.getMinutes();
  if (startMin === endMin) return false;
  if (startMin < endMin) return curMin >= startMin && curMin < endMin;
  return curMin >= startMin || curMin < endMin;
}

export function getVibrationSequence(preset: VibrationPatternPreset): number[] {
  switch (preset) {
    case 'silent':
      return [];
    case 'double':
      return [140, 80, 140];
    case 'urgent':
      return [220, 90, 220, 90, 280];
    case 'standard':
    default:
      return [180, 70, 120];
  }
}

export function previewVibrationPattern(preset: VibrationPatternPreset): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
  const seq = getVibrationSequence(preset);
  if (seq.length === 0) return false;
  try {
    return navigator.vibrate(seq);
  } catch {
    return false;
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function uint8ArraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent;
  if (/iphone|ipad|ipod/i.test(ua)) return 'iPhone / iPad PWA';
  if (/android/i.test(ua)) return 'Android Mobile PWA';
  if (/macintosh/i.test(ua)) return 'Mac Desktop Browser';
  if (/windows/i.test(ua)) return 'Windows Desktop Browser';
  return 'Web Browser PWA';
}

export function isRunningStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

async function getReadyServiceWorker(timeoutMs = 5000): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const readyPromise = navigator.serviceWorker.ready;
    const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs));
    return await Promise.race([readyPromise, timeoutPromise]);
  } catch {
    return null;
  }
}

export async function postMetaToServiceWorker(uid: string): Promise<void> {
  try {
    const reg = await getReadyServiceWorker(2500);
    const worker = reg?.active || navigator.serviceWorker?.controller;
    if (!worker) return;
    let lastSyncIso = '';
    try {
      lastSyncIso = window.localStorage.getItem(LAST_SYNC_ISO_KEY) || new Date().toISOString();
    } catch {
      lastSyncIso = new Date().toISOString();
    }
    worker.postMessage({
      type: 'SYNC_USER_META',
      uid,
      lastSyncIso,
    });
  } catch {
    // Non-fatal
  }
}

export async function registerBackgroundSyncFeatures(
  reg: ServiceWorkerRegistration | null
): Promise<{ periodicSyncRegistered: boolean; persistentStorageGranted: boolean }> {
  let periodicSyncRegistered = false;
  let persistentStorageGranted = false;

  // 1. Request persistent storage so OS doesn't evict SW caches or push keys
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      persistentStorageGranted = await navigator.storage.persist();
    }
  } catch {
    persistentStorageGranted = false;
  }

  // 2. Register Periodic Background Sync (Chromium Android/Desktop installed PWAs)
  if (reg) {
    try {
      const periodicSync = (
        reg as unknown as {
          periodicSync?: {
            register: (tag: string, opts: { minInterval: number }) => Promise<void>;
            getTags: () => Promise<string[]>;
          };
        }
      ).periodicSync;
      if (periodicSync) {
        const permStatus = await navigator.permissions
          ?.query({ name: 'periodic-background-sync' as PermissionName })
          .catch(() => null);
        if (!permStatus || permStatus.state === 'granted') {
          await periodicSync.register('rozgarmap-notif-sync', {
            minInterval: 15 * 60 * 1000, // 15 minutes minimum interval
          });
          periodicSyncRegistered = true;
        }
      }
    } catch {
      periodicSyncRegistered = false;
    }

    // 3. Also register one-shot Background Sync fallback
    try {
      const syncMgr = (reg as unknown as { sync?: { register: (tag: string) => Promise<void> } }).sync;
      if (syncMgr) {
        await syncMgr.register('rozgarmap-catchup-sync');
      }
    } catch {
      // Optional browser capability
    }
  }

  return { periodicSyncRegistered, persistentStorageGranted };
}

export async function updateAppUnreadBadge(count: number, enabled: boolean): Promise<void> {
  const safeCount = enabled ? Math.max(0, Math.floor(count)) : 0;
  try {
    const nav = navigator as unknown as {
      setAppBadge?: (val?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (safeCount > 0 && typeof nav.setAppBadge === 'function') {
      await nav.setAppBadge(safeCount);
    } else if (typeof nav.clearAppBadge === 'function') {
      await nav.clearAppBadge();
    }
  } catch {
    // Unsupported in some browsers
  }

  try {
    const reg = await getReadyServiceWorker(1500);
    const worker = reg?.active || navigator.serviceWorker?.controller;
    worker?.postMessage({ type: 'UPDATE_APP_BADGE', count: safeCount });
  } catch {
    // Non-fatal
  }
}

export async function subscribeDeviceToWebPush(params: {
  uid: string;
  coords?: { lat: number; lng: number } | null;
  prefs: NotificationPreferences;
  requestPermissionIfNeeded?: boolean;
}): Promise<{
  ok: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  devicesCount: number;
  message: string;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      ok: false,
      permission: 'unsupported',
      subscribed: false,
      devicesCount: 0,
      message: 'This browser does not support system notifications.',
    };
  }

  let permission: NotificationPermission = Notification.permission;
  if (permission === 'default' && params.requestPermissionIfNeeded !== false) {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    return {
      ok: false,
      permission,
      subscribed: false,
      devicesCount: 0,
      message:
        permission === 'denied'
          ? 'Notifications are blocked in browser settings. Enable them in Site Settings to get mobile alerts.'
          : 'Notification permission was dismissed.',
    };
  }

  const reg = await getReadyServiceWorker(6000);
  if (!reg) {
    return {
      ok: false,
      permission,
      subscribed: false,
      devicesCount: 0,
      message:
        'Background Service Worker is still initializing. Keep the app open a moment or install it from browser menu.',
    };
  }

  await postMetaToServiceWorker(params.uid);
  await registerBackgroundSyncFeatures(reg);

  if (!('pushManager' in reg)) {
    return {
      ok: false,
      permission,
      subscribed: false,
      devicesCount: 0,
      message:
        'Notifications allowed! On iPhone/iPad, tap Share -> Add to Home Screen and open the installed app to activate closed-app Web Push.',
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      permission,
      subscribed: false,
      devicesCount: 0,
      message: 'You are currently offline. Background push will connect automatically when back online.',
    };
  }

  try {
    const keyRes = await fetch('/api/push/public-key', { cache: 'no-store' });
    if (!keyRes.ok) {
      return {
        ok: false,
        permission,
        subscribed: false,
        devicesCount: 0,
        message: 'Push server key endpoint is unavailable right now.',
      };
    }
    const keyJson = (await keyRes.json()) as { ok?: boolean; publicKey?: string };
    const publicKey = String(keyJson.publicKey || '').trim();
    if (!publicKey) {
      return {
        ok: false,
        permission,
        subscribed: false,
        devicesCount: 0,
        message: 'Server VAPID public key missing.',
      };
    }

    const expectedAppKey = urlBase64ToUint8Array(publicKey);
    let subscription = await reg.pushManager.getSubscription();
    if (subscription) {
      const existingAppKeyBuffer = subscription.options?.applicationServerKey;
      if (existingAppKeyBuffer) {
        const existingAppKey = new Uint8Array(existingAppKeyBuffer);
        if (!uint8ArraysEqual(existingAppKey, expectedAppKey)) {
          await subscription.unsubscribe().catch(() => false);
          subscription = null;
        }
      }
    }
    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: expectedAppKey,
      });
    }

    const subJson = subscription.toJSON();
    const saveRes = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-rozgar-uid': params.uid,
      },
      body: JSON.stringify({
        uid: params.uid,
        subscription: {
          endpoint: subJson.endpoint,
          keys: subJson.keys,
        },
        deviceLabel: detectDeviceLabel(),
        coords: params.coords || null,
        preferences: params.prefs,
      }),
    });

    if (!saveRes.ok) {
      const errData = (await saveRes.json().catch(() => ({}))) as { error?: string };
      return {
        ok: false,
        permission,
        subscribed: false,
        devicesCount: 0,
        message: errData.error || 'Could not register device with push server.',
      };
    }

    const saved = (await saveRes.json()) as { devicesCount?: number };
    return {
      ok: true,
      permission,
      subscribed: true,
      devicesCount: Number(saved.devicesCount || 1),
      message: 'Background Web Push connected! You will receive mobile alerts even when closed.',
    };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : 'Push registration failed.';
    return {
      ok: false,
      permission,
      subscribed: false,
      devicesCount: 0,
      message: errMsg,
    };
  }
}

export async function syncPushPreferencesToServer(params: {
  uid: string;
  coords?: { lat: number; lng: number } | null;
  prefs: NotificationPreferences;
}): Promise<boolean> {
  if (!params.uid) return false;
  await postMetaToServiceWorker(params.uid);
  try {
    const res = await fetch('/api/push/preferences', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-rozgar-uid': params.uid,
      },
      body: JSON.stringify({
        uid: params.uid,
        coords: params.coords || null,
        preferences: params.prefs,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function unsubscribeDeviceFromWebPush(uid: string): Promise<boolean> {
  try {
    const reg = await getReadyServiceWorker(3000);
    const sub = await reg?.pushManager?.getSubscription();
    const endpoint = sub?.endpoint || '';
    if (sub) {
      await sub.unsubscribe().catch(() => false);
    }
    if (uid) {
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-rozgar-uid': uid,
        },
        body: JSON.stringify({ uid, endpoint }),
      }).catch(() => undefined);
    }
    return true;
  } catch {
    return false;
  }
}

export async function dispatchServerPush(params: {
  callerUid: string;
  recipientUid: string;
  category: 'jobs' | 'messages' | 'payments' | 'nearby' | 'system';
  title: string;
  message: string;
  url?: string;
  jobId?: string;
  urgent?: boolean;
  actions?: Array<{ action: string; title: string }>;
}): Promise<void> {
  if (!params.callerUid || !params.recipientUid) return;
  try {
    await fetch('/api/push/notify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-rozgar-uid': params.callerUid,
      },
      body: JSON.stringify({
        uid: params.callerUid,
        recipientUid: params.recipientUid,
        category: params.category,
        title: params.title,
        message: params.message,
        url: params.url || '/',
        jobId: params.jobId,
        urgent: Boolean(params.urgent),
        actions: params.actions,
      }),
    });
  } catch {
    // Non-blocking background push dispatch
  }
}

export async function broadcastNearbyJobPush(params: {
  callerUid: string;
  jobId: string;
  title: string;
  shopName: string;
  wageLabel: string;
  city: string;
  lat: number;
  lng: number;
}): Promise<void> {
  if (!params.callerUid || !params.jobId) return;
  try {
    await fetch('/api/push/nearby-job', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-rozgar-uid': params.callerUid,
      },
      body: JSON.stringify({
        uid: params.callerUid,
        jobId: params.jobId,
        title: params.title,
        shopName: params.shopName,
        wageLabel: params.wageLabel,
        city: params.city,
        lat: params.lat,
        lng: params.lng,
      }),
    });
  } catch {
    // Non-blocking
  }
}

export async function scheduleDelayedTestPush(
  uid: string,
  delaySec: number
): Promise<{ ok: boolean; scheduled?: boolean; devicesCount?: number; message?: string }> {
  if (!uid) {
    return { ok: false, message: 'Sign in first to run the mobile lock-screen push test.' };
  }
  try {
    const res = await fetch('/api/push/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-rozgar-uid': uid,
      },
      body: JSON.stringify({ uid, delaySec }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      scheduled?: boolean;
      devicesCount?: number;
      error?: string;
    };
    if (!res.ok) {
      return { ok: false, message: data.error || 'Could not trigger test push.' };
    }
    return {
      ok: true,
      scheduled: data.scheduled,
      devicesCount: data.devicesCount ?? 0,
    };
  } catch {
    return { ok: false, message: 'Network error while reaching push server.' };
  }
}

const DIRECT_MESSAGES_CACHE_KEY = 'rm_direct_messages_cache_v1';

function readCachedMessagesForUid(uid: string): JobDirectMessage[] {
  if (!uid || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DIRECT_MESSAGES_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (m): m is JobDirectMessage =>
        Boolean(m && m.id && (m.senderUid === uid || m.recipientUid === uid))
    );
  } catch {
    return [];
  }
}

function mergeAndSaveCachedMessages(uid: string, incoming: JobDirectMessage[]): JobDirectMessage[] {
  if (!uid || typeof window === 'undefined') return incoming;
  try {
    const raw = window.localStorage.getItem(DIRECT_MESSAGES_CACHE_KEY);
    const allCached: JobDirectMessage[] = raw ? JSON.parse(raw) : [];
    const byId = new Map<string, JobDirectMessage>();
    if (Array.isArray(allCached)) {
      for (const m of allCached) {
        if (m && m.id) byId.set(m.id, m);
      }
    }
    for (const m of incoming) {
      if (m && m.id) byId.set(m.id, m);
    }
    const sortedAll = Array.from(byId.values())
      .sort((a, b) => Date.parse(a.createdAt || '') - Date.parse(b.createdAt || ''))
      .slice(-300);
    window.localStorage.setItem(DIRECT_MESSAGES_CACHE_KEY, JSON.stringify(sortedAll));
    return sortedAll.filter((m) => m.senderUid === uid || m.recipientUid === uid);
  } catch {
    return incoming;
  }
}

export async function fetchJobMessages(uid: string, jobId?: string): Promise<JobDirectMessage[]> {
  if (!uid) return [];
  const cachedForUid = readCachedMessagesForUid(uid);
  const filterByJob = (list: JobDirectMessage[]) =>
    !jobId || jobId === 'direct' ? list : list.filter((m) => m.jobId === jobId || m.jobId === 'direct');
  try {
    const qs = new URLSearchParams({ uid });
    if (jobId && jobId !== 'direct') qs.set('jobId', jobId);
    const res = await fetch(`/api/messages?${qs.toString()}`, {
      headers: { 'x-rozgar-uid': uid },
      cache: 'no-store',
    });
    if (!res.ok) return filterByJob(cachedForUid);
    const data = (await res.json()) as { ok?: boolean; messages?: JobDirectMessage[] };
    const serverMsgs = Array.isArray(data.messages) ? data.messages : [];
    const merged = mergeAndSaveCachedMessages(uid, serverMsgs);
    return filterByJob(merged);
  } catch {
    return filterByJob(cachedForUid);
  }
}

export async function sendJobDirectMessage(params: {
  senderUid: string;
  senderName: string;
  recipientUid: string;
  recipientName: string;
  jobId: string;
  jobTitle: string;
  text: string;
}): Promise<{ ok: boolean; message?: JobDirectMessage; pushDelivered?: number; error?: string }> {
  try {
    const res = await fetch('/api/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-rozgar-uid': params.senderUid,
      },
      body: JSON.stringify({
        uid: params.senderUid,
        jobId: params.jobId || 'direct',
        jobTitle: params.jobTitle || 'Direct Chat',
        senderName: params.senderName,
        recipientUid: params.recipientUid,
        recipientName: params.recipientName,
        text: params.text,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      message?: JobDirectMessage;
      pushDelivered?: number;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Failed to send message.' };
    }
    if (data.message) {
      mergeAndSaveCachedMessages(params.senderUid, [data.message]);
    }
    return { ok: true, message: data.message, pushDelivered: data.pushDelivered ?? 0 };
  } catch {
    return { ok: false, error: 'Network error sending message.' };
  }
}

export async function markJobMessagesRead(uid: string, jobId?: string): Promise<void> {
  if (!uid) return;
  try {
    await fetch('/api/messages/read', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-rozgar-uid': uid,
      },
      body: JSON.stringify({ uid, jobId: jobId === 'direct' ? '' : jobId || '' }),
    });
  } catch {
    // Non-fatal
  }
}

export interface LiveEventHandlers {
  onConnected?: () => void;
  onDisconnected?: () => void;
  onNotification?: (payload: {
    id: string;
    category: string;
    title: string;
    body: string;
    url: string;
    jobId?: string;
    urgent?: boolean;
    createdAt: string;
  }) => void;
  onJobMessage?: (msg: JobDirectMessage) => void;
}

async function catchUpMissedNotifications(uid: string, handlers: LiveEventHandlers): Promise<void> {
  if (!uid || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
  try {
    let sinceIso = '';
    try {
      sinceIso = window.localStorage.getItem(LAST_SYNC_ISO_KEY) || '';
    } catch {
      sinceIso = '';
    }
    const qs = new URLSearchParams({ uid });
    if (sinceIso) qs.set('since', sinceIso);
    const res = await fetch(`/api/push/sync?${qs.toString()}`, {
      headers: { 'x-rozgar-uid': uid },
      cache: 'no-store',
    });
    if (!res.ok) return;
    const data = (await res.json()) as {
      ok?: boolean;
      notifications?: Array<{
        id: string;
        category: string;
        title: string;
        body: string;
        url: string;
        jobId?: string;
        urgent?: boolean;
        createdAt: string;
      }>;
      serverTime?: string;
    };
    if (Array.isArray(data.notifications) && data.notifications.length > 0) {
      for (const item of data.notifications.slice(-3)) {
        handlers.onNotification?.(item);
      }
    }
    try {
      window.localStorage.setItem(LAST_SYNC_ISO_KEY, data.serverTime || new Date().toISOString());
    } catch {
      // Ignore storage quota errors
    }
  } catch {
    // Non-fatal catch-up sync error
  }
}

export function connectLiveEventStream(uid: string, handlers: LiveEventHandlers): () => void {
  if (typeof window === 'undefined' || !uid || typeof EventSource === 'undefined') {
    return () => {};
  }

  let disposed = false;
  let es: EventSource | null = null;
  let retryTimer: number | null = null;
  let retryAttempt = 0;
  let hasDisconnectedOnce = false;

  const clearRetry = () => {
    if (retryTimer !== null) {
      window.clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const closeStream = () => {
    if (es) {
      es.onopen = null;
      es.onerror = null;
      es.close();
      es = null;
    }
  };

  const scheduleReconnect = () => {
    if (disposed) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    clearRetry();
    const baseDelay = Math.min(30000, 3000 * Math.pow(2, Math.min(retryAttempt, 4)));
    const jitter = Math.floor(Math.random() * 750);
    retryAttempt += 1;
    retryTimer = window.setTimeout(() => {
      retryTimer = null;
      openStream();
    }, baseDelay + jitter);
  };

  const openStream = () => {
    if (disposed) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      handlers.onDisconnected?.();
      return;
    }

    closeStream();
    const nextEs = new EventSource(`/api/events?uid=${encodeURIComponent(uid)}`);
    es = nextEs;

    nextEs.addEventListener('connected', () => {
      if (disposed) return;
      const shouldCatchUp = hasDisconnectedOnce;
      hasDisconnectedOnce = false;
      retryAttempt = 0;
      handlers.onConnected?.();
      if (shouldCatchUp) {
        void catchUpMissedNotifications(uid, handlers);
      }
    });

    nextEs.addEventListener('notification', (ev: MessageEvent) => {
      if (disposed) return;
      try {
        const parsed = JSON.parse(String(ev.data || '{}'));
        if (parsed?.id) {
          try {
            window.localStorage.setItem(LAST_SYNC_ISO_KEY, parsed.createdAt || new Date().toISOString());
          } catch {
            // ignore
          }
          handlers.onNotification?.(parsed);
        }
      } catch {
        // Malformed event ignored
      }
    });

    nextEs.addEventListener('job_message', (ev: MessageEvent) => {
      if (disposed) return;
      try {
        const parsed = JSON.parse(String(ev.data || '{}')) as JobDirectMessage;
        if (parsed?.id) {
          handlers.onJobMessage?.(parsed);
        }
      } catch {
        // Malformed event ignored
      }
    });

    nextEs.onerror = () => {
      if (disposed) return;
      hasDisconnectedOnce = true;
      handlers.onDisconnected?.();
      closeStream();
      scheduleReconnect();
    };
  };

  const handleOnline = () => {
    if (disposed) return;
    clearRetry();
    retryAttempt = 0;
    openStream();
  };

  const handleOffline = () => {
    if (disposed) return;
    hasDisconnectedOnce = true;
    clearRetry();
    closeStream();
    handlers.onDisconnected?.();
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  openStream();

  return () => {
    disposed = true;
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    clearRetry();
    closeStream();
  };
}

export async function collectPushDiagnostics(
  uid: string | undefined,
  sseConnected: boolean
): Promise<PushDiagnosticsState> {
  const notificationPermission: NotificationPermission | 'unsupported' =
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported';

  const reg = await getReadyServiceWorker(2500);
  const serviceWorkerReady = Boolean(reg?.active);
  const pushSupported = Boolean(
    typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window
  );

  let pushSubscribed = false;
  let periodicSyncSupported = false;
  let periodicSyncRegistered = false;
  let persistentStorageGranted = false;
  let activeDevicesCount = 0;
  let lastPushDeliveredAt: string | null = null;

  if (reg) {
    try {
      const sub = await reg.pushManager?.getSubscription();
      pushSubscribed = Boolean(sub);
    } catch {
      pushSubscribed = false;
    }

    try {
      const pSync = (
        reg as unknown as { periodicSync?: { getTags: () => Promise<string[]> } }
      ).periodicSync;
      if (pSync) {
        periodicSyncSupported = true;
        const tags = await pSync.getTags();
        periodicSyncRegistered = tags.includes('rozgarmap-notif-sync');
      }
    } catch {
      periodicSyncRegistered = false;
    }
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persisted) {
      persistentStorageGranted = await navigator.storage.persisted();
    }
  } catch {
    persistentStorageGranted = false;
  }

  if (uid && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
    try {
      const res = await fetch(`/api/push/status?uid=${encodeURIComponent(uid)}`, {
        headers: { 'x-rozgar-uid': uid },
        cache: 'no-store',
      });
      if (res.ok) {
        const data = (await res.json()) as {
          subscribed?: boolean;
          devicesCount?: number;
          lastPushDeliveredAt?: string | null;
        };
        activeDevicesCount = Number(data.devicesCount || 0);
        if (data.subscribed) pushSubscribed = true;
        lastPushDeliveredAt = data.lastPushDeliveredAt || null;
      }
    } catch {
      // Offline or server unavailable
    }
  }

  return {
    serviceWorkerReady,
    pushSupported,
    notificationPermission,
    pushSubscribed,
    periodicSyncSupported,
    periodicSyncRegistered,
    persistentStorageGranted,
    sseConnected,
    isStandalonePwa: isRunningStandalonePwa(),
    activeDevicesCount,
    lastPushDeliveredAt,
  };
}
