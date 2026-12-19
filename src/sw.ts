import { clientsClaim } from 'workbox-core';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';

interface SwPushPayload {
  id?: string;
  title?: string;
  body?: string;
  url?: string;
  jobId?: string;
  jobTitle?: string;
  category?: string;
  type?: string;
  senderUid?: string;
  senderName?: string;
  targetView?: string;
  tag?: string;
  urgent?: boolean;
  vibrate?: number[];
  silent?: boolean;
  badgeCount?: number;
  actions?: Array<{ action: string; title: string }>;
  sentAt?: string;
}

interface SwWindowClient {
  url: string;
  focused?: boolean;
  focus: () => Promise<SwWindowClient>;
  postMessage: (msg: unknown) => void;
  navigate?: (url: string) => Promise<SwWindowClient | null>;
}

interface SwScope {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
  skipWaiting: () => Promise<void>;
  registration: ServiceWorkerRegistration & {
    showNotification: (title: string, options?: NotificationOptions & Record<string, unknown>) => Promise<void>;
  };
  clients: {
    matchAll: (options?: { type?: string; includeUncontrolled?: boolean }) => Promise<SwWindowClient[]>;
    openWindow: (url: string) => Promise<SwWindowClient | null>;
  };
  location: Location;
  addEventListener: (type: string, listener: (event: unknown) => void) => void;
}

declare global {
  interface Window {
    __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
  }
}

const swSelf = self as unknown as SwScope;
const BG_META_CACHE = 'rozgarmap-bg-meta-v1';
const BG_META_KEY = '/__rozgarmap_bg_meta__';

swSelf.skipWaiting();
clientsClaim();

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

try {
  registerRoute(
    new NavigationRoute(createHandlerBoundToURL('/index.html'), {
      denylist: [/^\/api\//, /^\/@vite\//, /^\/@react-refresh/, /^\/src\//, /^\/node_modules\//],
    })
  );
} catch {
  // Dev mode injectManifest fallback when index.html is not precached
}

registerRoute(
  /^https:\/\/fonts\.googleapis\.com\/.*/i,
  new CacheFirst({
    cacheName: 'google-fonts-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 10,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

registerRoute(
  /^https:\/\/fonts\.gstatic\.com\/.*/i,
  new CacheFirst({
    cacheName: 'gstatic-fonts-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 10,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

async function saveBgMeta(meta: { uid: string; lastSyncAt?: string }) {
  try {
    const cache = await caches.open(BG_META_CACHE);
    await cache.put(
      BG_META_KEY,
      new Response(JSON.stringify(meta), {
        headers: { 'Content-Type': 'application/json' },
      })
    );
  } catch {
    // Non-fatal
  }
}

async function readBgMeta(): Promise<{ uid: string; lastSyncAt?: string } | null> {
  try {
    const cache = await caches.open(BG_META_CACHE);
    const res = await cache.match(BG_META_KEY);
    if (!res) return null;
    return (await res.json()) as { uid: string; lastSyncAt?: string };
  } catch {
    return null;
  }
}

async function updateHomeBadge(count: number) {
  const nav = navigator as Navigator & {
    setAppBadge?: (contents?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (count > 0 && typeof nav.setAppBadge === 'function') {
      await nav.setAppBadge(count);
    } else if (count <= 0 && typeof nav.clearAppBadge === 'function') {
      await nav.clearAppBadge();
    }
  } catch {
    // Ignore on browsers without App Badging API
  }
}

async function renderSystemNotification(payload: SwPushPayload) {
  const title = payload.title || 'Work Workers Alert';
  const body = payload.body || 'You have a new update in Work Workers.';
  const safeUrl =
    payload.url && payload.url.startsWith('/') && !payload.url.startsWith('//')
      ? payload.url
      : '/';

  const options: NotificationOptions & Record<string, unknown> = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: payload.tag || `rozgarmap-${payload.category || 'general'}-${payload.jobId || Date.now()}`,
    renotify: true,
    requireInteraction: Boolean(payload.urgent),
    silent: Boolean(payload.silent),
    data: {
      url: safeUrl,
      jobId: payload.jobId,
      jobTitle: payload.jobTitle,
      category: payload.category,
      type: payload.type,
      senderUid: payload.senderUid,
      senderName: payload.senderName,
      targetView: payload.targetView,
      id: payload.id,
      title,
      body,
    },
    actions:
      Array.isArray(payload.actions) && payload.actions.length > 0
        ? payload.actions.slice(0, 2)
        : [
            {
              action: 'open',
              title: payload.type === 'job_message' || payload.category === 'messages' ? 'Reply' : 'Open Details',
            },
            { action: 'dismiss', title: 'Dismiss' },
          ],
  };

  if (!payload.silent && Array.isArray(payload.vibrate) && payload.vibrate.length > 0) {
    options.vibrate = payload.vibrate;
  }

  await swSelf.registration.showNotification(title, options);

  if (typeof payload.badgeCount === 'number' && payload.badgeCount > 0) {
    await updateHomeBadge(payload.badgeCount);
  }
}

// ── 1. Incoming Web Push Event (Works Even When App / Browser Is Closed) ──
swSelf.addEventListener('push', (rawEvent) => {
  const event = rawEvent as {
    data?: { json: () => SwPushPayload; text: () => string };
    waitUntil: (p: Promise<unknown>) => void;
  };

  let payload: SwPushPayload = {
    title: 'Work Workers Update',
    body: 'New activity on your Work Workers account.',
    url: '/',
  };

  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      try {
        payload = { title: 'Work Workers Update', body: event.data.text(), url: '/' };
      } catch {
        // Keep fallback
      }
    }
  }

  event.waitUntil(
    (async () => {
      await renderSystemNotification(payload);
      const windowClients = await swSelf.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      for (const client of windowClients) {
        client.postMessage({ type: 'PUSH_RECEIVED', payload });
      }
    })()
  );
});

// ── 2. Notification Tap & Action Button Deep-Link Router ──────────────────
swSelf.addEventListener('notificationclick', (rawEvent) => {
  const event = rawEvent as {
    action?: string;
    notification: {
      close: () => void;
      data?: {
        url?: string;
        jobId?: string;
        jobTitle?: string;
        category?: string;
        type?: string;
        senderUid?: string;
        senderName?: string;
        targetView?: string;
        title?: string;
        body?: string;
      };
    };
    waitUntil: (p: Promise<unknown>) => void;
  };

  event.notification.close();
  if (event.action === 'dismiss') return;

  const d = event.notification.data || {};
  const rawUrl = d.url || '/';
  const safePath = rawUrl.startsWith('/') && !rawUrl.startsWith('//') ? rawUrl : '/';
  const targetUrlObj = new URL(safePath, swSelf.location.origin);
  if (d.type === 'job_message' || d.category === 'messages') {
    if (!targetUrlObj.searchParams.has('view')) targetUrlObj.searchParams.set('view', 'chat');
    if (d.jobId && !targetUrlObj.searchParams.has('job')) targetUrlObj.searchParams.set('job', d.jobId);
    if (d.senderUid && !targetUrlObj.searchParams.has('peer')) targetUrlObj.searchParams.set('peer', d.senderUid);
    if (d.senderName && !targetUrlObj.searchParams.has('peerName')) targetUrlObj.searchParams.set('peerName', d.senderName);
    if (d.jobTitle && !targetUrlObj.searchParams.has('jobTitle')) targetUrlObj.searchParams.set('jobTitle', d.jobTitle);
  } else if (d.jobId && !targetUrlObj.searchParams.has('job')) {
    targetUrlObj.searchParams.set('job', d.jobId);
  }
  const finalRelativeUrl = targetUrlObj.pathname + targetUrlObj.search + targetUrlObj.hash;
  const targetFullUrl = targetUrlObj.toString();

  event.waitUntil(
    (async () => {
      const windowClients = await swSelf.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      for (const client of windowClients) {
        if (client.url.startsWith(swSelf.location.origin)) {
          await client.focus();
          client.postMessage({
            type: 'NAVIGATE_FROM_NOTIFICATION',
            url: finalRelativeUrl,
            jobId: d.jobId,
            jobTitle: d.jobTitle,
            category: d.category,
            notifType: d.type,
            senderUid: d.senderUid,
            senderName: d.senderName,
            targetView: d.targetView,
            title: d.title,
            body: d.body,
          });
          return;
        }
      }

      if (swSelf.clients.openWindow) {
        await swSelf.clients.openWindow(targetFullUrl);
      }
    })()
  );
});

// ── 3. Periodic Background Sync & Online Catch-Up Sync ────────────────────
async function runBackgroundCatchupSync() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  const meta = await readBgMeta();
  if (!meta?.uid) return;
  try {
    const query = new URLSearchParams({
      uid: meta.uid,
      since: meta.lastSyncAt || new Date(Date.now() - 1000 * 60 * 30).toISOString(),
    });
    const res = await fetch(`/api/push/sync?${query.toString()}`, {
      headers: { 'x-rozgar-uid': meta.uid },
    });
    if (!res.ok) return;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) return;
    const data = (await res.json()) as {
      ok?: boolean;
      notifications?: Array<{
        id: string;
        title: string;
        body: string;
        url: string;
        jobId?: string;
        jobTitle?: string;
        category?: string;
        type?: string;
        senderUid?: string;
        senderName?: string;
        targetView?: string;
        urgent?: boolean;
      }>;
      serverTime?: string;
    };
    if (Array.isArray(data.notifications) && data.notifications.length > 0) {
      for (const item of data.notifications.slice(-3)) {
        await renderSystemNotification({
          id: item.id,
          title: item.title,
          body: item.body,
          url: item.url,
          jobId: item.jobId,
          jobTitle: item.jobTitle,
          category: item.category,
          type: item.type,
          senderUid: item.senderUid,
          senderName: item.senderName,
          targetView: item.targetView,
          urgent: item.urgent,
          badgeCount: data.notifications.length,
        });
      }
    }
    await saveBgMeta({
      uid: meta.uid,
      lastSyncAt: data.serverTime || new Date().toISOString(),
    });
  } catch {
    // Offline or unreachable — browser will retry next sync window
  }
}

swSelf.addEventListener('periodicsync', (rawEvent) => {
  const event = rawEvent as { tag?: string; waitUntil: (p: Promise<unknown>) => void };
  if (event.tag === 'rozgarmap-notif-sync') {
    event.waitUntil(runBackgroundCatchupSync());
  }
});

swSelf.addEventListener('sync', (rawEvent) => {
  const event = rawEvent as { tag?: string; waitUntil: (p: Promise<unknown>) => void };
  if (event.tag === 'rozgarmap-catchup-sync') {
    event.waitUntil(runBackgroundCatchupSync());
  }
});

// ── 4. Client <-> Service Worker Control Messages ─────────────────────────
swSelf.addEventListener('message', (rawEvent) => {
  const event = rawEvent as {
    data?: {
      type?: string;
      uid?: string;
      payload?: SwPushPayload;
      count?: number;
    };
    waitUntil?: (p: Promise<unknown>) => void;
  };
  const msg = event.data;
  if (!msg?.type) return;

  if (msg.type === 'SKIP_WAITING') {
    void swSelf.skipWaiting();
  } else if (msg.type === 'SYNC_USER_META' && msg.uid) {
    const task = saveBgMeta({ uid: msg.uid, lastSyncAt: new Date().toISOString() });
    event.waitUntil?.(task);
  } else if (msg.type === 'SHOW_LOCAL_NOTIFICATION' && msg.payload) {
    const task = renderSystemNotification(msg.payload);
    event.waitUntil?.(task);
  } else if (msg.type === 'UPDATE_APP_BADGE') {
    const task = updateHomeBadge(Number(msg.count || 0));
    event.waitUntil?.(task);
  }
});
