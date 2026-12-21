import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import * as webpush from 'web-push';
import { GoogleGenAI } from '@google/genai';
import {
  parseReverseGeocodeGoogle,
  parseReverseGeocodeNominatim,
  type GoogleGeocoderResultItem,
  type NominatimReversePayload,
} from './src/utils/jobFormAssist.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// ── Trusted Web Push Endpoint Allowlist (SSRF Safeguard) ──────────────
const ALLOWED_PUSH_HOST_PATTERNS: RegExp[] = [
  /^fcm\.googleapis\.com$/i,
  /^android\.googleapis\.com$/i,
  /^updates\.push\.services\.mozilla\.com$/i,
  /^[a-z0-9-]+\.push\.services\.mozilla\.com$/i,
  /^web\.push\.apple\.com$/i,
  /^[a-z0-9-]+\.push\.apple\.com$/i,
  /^[a-z0-9-]+\.notify\.windows\.com$/i,
  /^notify\.windows\.com$/i,
  /^push\.services\.mozilla\.com$/i,
];

function isTrustedPushEndpoint(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return false;
    if (u.username || u.password) return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return ALLOWED_PUSH_HOST_PATTERNS.some((re) => re.test(host));
  } catch {
    return false;
  }
}

function isTrustedAppsScriptUrl(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed.length > 500) return false;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:') return false;
    if (u.username || u.password) return false;
    const host = u.hostname.toLowerCase();
    if (host !== 'script.google.com' && host !== 'script.googleusercontent.com') {
      return false;
    }
    return u.pathname.length > 1;
  } catch {
    return false;
  }
}

function sanitizeSafeRelativeUrl(raw?: string): string {
  const val = String(raw || '/').trim();
  if (!val.startsWith('/') || val.startsWith('//')) return '/';
  return val.slice(0, 240);
}

function clipText(raw: unknown, maxLen: number): string {
  return String(raw ?? '').trim().slice(0, maxLen);
}

function isValidUid(raw: unknown): raw is string {
  return typeof raw === 'string' && /^[a-zA-Z0-9._:@-]{2,120}$/.test(raw.trim());
}

// ── Confined Runtime Data Directory & Auto-Persisted Server Keys ─────
const DATA_DIR = path.resolve(__dirname, '.data');
const KEYS_FILE = path.resolve(DATA_DIR, 'server_keys.json');
const STATE_FILE = path.resolve(DATA_DIR, 'push_state.json');

interface PersistedServerKeys {
  sessionSecret: string;
  vapidPublicKey: string;
  vapidPrivateKey: string;
  vapidSubject: string;
  createdAt: string;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function deriveAutoVapidSubject(): string {
  const envSubj = (process.env.VAPID_SUBJECT || '').trim();
  if (/^(mailto:|https:\/\/)/i.test(envSubj)) return envSubj;
  return '';
}

function loadOrCreateServerKeys(): PersistedServerKeys {
  const defaultSubject = deriveAutoVapidSubject();
  let existing: Partial<PersistedServerKeys> = {};

  try {
    if (KEYS_FILE.startsWith(DATA_DIR + path.sep) && fs.existsSync(KEYS_FILE)) {
      const raw = fs.readFileSync(KEYS_FILE, 'utf8');
      existing = JSON.parse(raw) as Partial<PersistedServerKeys>;
    }
  } catch {
    existing = {};
  }

  let changed = false;
  const sessionSecret =
    typeof existing.sessionSecret === 'string' && existing.sessionSecret.trim().length >= 32
      ? existing.sessionSecret.trim()
      : (() => {
          changed = true;
          return crypto.randomBytes(32).toString('hex');
        })();

  let vapidPublicKey =
    typeof existing.vapidPublicKey === 'string' ? existing.vapidPublicKey.trim() : '';
  let vapidPrivateKey =
    typeof existing.vapidPrivateKey === 'string' ? existing.vapidPrivateKey.trim() : '';
  const vapidSubject =
    typeof existing.vapidSubject === 'string' && /^(mailto:|https:\/\/)/i.test(existing.vapidSubject.trim())
      ? existing.vapidSubject.trim()
      : defaultSubject;

  if (!vapidPublicKey || !vapidPrivateKey) {
    const generated = webpush.generateVAPIDKeys();
    vapidPublicKey = generated.publicKey;
    vapidPrivateKey = generated.privateKey;
    changed = true;
  }

  const normalized: PersistedServerKeys = {
    sessionSecret,
    vapidPublicKey,
    vapidPrivateKey,
    vapidSubject,
    createdAt: typeof existing.createdAt === 'string' && existing.createdAt ? existing.createdAt : new Date().toISOString(),
  };

  if (changed) {
    try {
      if (KEYS_FILE.startsWith(DATA_DIR + path.sep)) {
        ensureDataDir();
        fs.writeFileSync(KEYS_FILE, JSON.stringify(normalized, null, 2), {
          encoding: 'utf8',
          mode: 0o600,
        });
      }
    } catch {
      // Non-fatal in read-only containers; runtime keys stay active in memory
    }
  }

  return normalized;
}

const SERVER_KEYS = loadOrCreateServerKeys();

// ── Persistent HttpOnly Session Cookie Helpers ────────────────────────
const SESSION_COOKIE_NAME = 'rm_session';
const SESSION_COOKIE_TTL_SECONDS = 7 * 24 * 60 * 60;
const RUNTIME_SESSION_SECRET =
  (process.env.SESSION_SECRET || '').trim() || SERVER_KEYS.sessionSecret;

interface SignedSessionPayload {
  token: string;
  uid: string;
  exp: number;
}

function parseCookies(req: Request): Record<string, string> {
  const raw = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'string') return out;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

function signSessionCookieValue(payload: SignedSessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', RUNTIME_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionCookieValue(rawValue: string | undefined): SignedSessionPayload | null {
  if (!rawValue || typeof rawValue !== 'string') return null;
  const dot = rawValue.indexOf('.');
  if (dot <= 0) return null;
  const encoded = rawValue.slice(0, dot);
  const sig = rawValue.slice(dot + 1);
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', RUNTIME_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<SignedSessionPayload>;
    if (
      !parsed ||
      typeof parsed.token !== 'string' ||
      !parsed.token ||
      !isValidUid(parsed.uid) ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return { token: parsed.token, uid: parsed.uid, exp: parsed.exp };
  } catch {
    return null;
  }
}

function normalizeHostHeader(raw: string): string {
  return raw
    .split(',')[0]
    ?.trim()
    .toLowerCase()
    .replace(/:(443|80)$/, '') || '';
}

function isSameOriginSessionRequest(req: Request): boolean {
  const secFetchSite = (req.header('sec-fetch-site') || '').trim().toLowerCase();
  if (secFetchSite === 'cross-site') return false;

  const xrw = (req.header('x-requested-with') || '').trim();
  const allowedHosts = new Set<string>();
  const fwdHost = normalizeHostHeader(req.header('x-forwarded-host') || '');
  const rawHost = normalizeHostHeader(req.header('host') || '');
  if (fwdHost) allowedHosts.add(fwdHost);
  if (rawHost) allowedHosts.add(rawHost);
  const appUrlEnv = (process.env.APP_URL || '').trim();
  if (appUrlEnv) {
    try {
      allowedHosts.add(normalizeHostHeader(new URL(appUrlEnv).host));
    } catch {
      // Ignore malformed APP_URL
    }
  }

  // Browsers enforce Sec-Fetch-Site: same-origin even when reverse proxies rewrite Host
  if (secFetchSite === 'same-origin') {
    return true;
  }

  const origin = req.header('origin');
  if (origin) {
    try {
      const originHost = normalizeHostHeader(new URL(origin).host);
      if (originHost && allowedHosts.has(originHost)) return true;
    } catch {
      return false;
    }
    return false;
  }

  const referer = req.header('referer');
  if (referer) {
    try {
      const refHost = normalizeHostHeader(new URL(referer).host);
      if (refHost && allowedHosts.has(refHost)) return true;
    } catch {
      return false;
    }
  }
  return xrw === 'XMLHttpRequest';
}

function buildSessionCookieHeader(req: Request, value: string, maxAgeSeconds: number): string {
  const proto = (req.header('x-forwarded-proto') || '').split(',')[0]?.trim().toLowerCase();
  const isHttps = req.secure || proto === 'https';
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];
  if (isHttps) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  return attrs.join('; ');
}

// ── Server-Side VAPID Key Management (Auto-Persisted, Private Key Never Exposed) ──
interface VapidKeyPair {
  publicKey: string;
  privateKey: string;
  subject: string;
  configured: boolean;
}

function initVapidKeys(): VapidKeyPair {
  const envPub = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPriv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (process.env.VAPID_SUBJECT || '').trim() || SERVER_KEYS.vapidSubject || '';
  const hasValidSubject = /^(mailto:|https:\/\/)/i.test(subject);

  if (envPub && envPriv) {
    if (hasValidSubject) {
      webpush.setVapidDetails(subject, envPub, envPriv);
      return { publicKey: envPub, privateKey: envPriv, subject, configured: true };
    }
    return { publicKey: envPub, privateKey: envPriv, subject: '', configured: false };
  }

  if (!hasValidSubject) {
    return {
      publicKey: SERVER_KEYS.vapidPublicKey,
      privateKey: SERVER_KEYS.vapidPrivateKey,
      subject: '',
      configured: false,
    };
  }

  try {
    webpush.setVapidDetails(subject, SERVER_KEYS.vapidPublicKey, SERVER_KEYS.vapidPrivateKey);
    return {
      publicKey: SERVER_KEYS.vapidPublicKey,
      privateKey: SERVER_KEYS.vapidPrivateKey,
      subject,
      configured: true,
    };
  } catch {
    // Self-heal if stored keypair was corrupted externally
    const fresh = webpush.generateVAPIDKeys();
    const healed: PersistedServerKeys = {
      ...SERVER_KEYS,
      vapidPublicKey: fresh.publicKey,
      vapidPrivateKey: fresh.privateKey,
      vapidSubject: subject,
    };
    try {
      if (KEYS_FILE.startsWith(DATA_DIR + path.sep)) {
        ensureDataDir();
        fs.writeFileSync(KEYS_FILE, JSON.stringify(healed, null, 2), {
          encoding: 'utf8',
          mode: 0o600,
        });
      }
    } catch {
      // Ignore write errors
    }
    webpush.setVapidDetails(subject, fresh.publicKey, fresh.privateKey);
    return {
      publicKey: fresh.publicKey,
      privateKey: fresh.privateKey,
      subject,
      configured: true,
    };
  }
}

const VAPID_KEYS = initVapidKeys();

// ── Domain Types & Server-Side Persistent State ──────────────────────
type VibrationPreset = 'standard' | 'double' | 'urgent' | 'silent';

interface StoredNotificationPrefs {
  jobsAndHires: boolean;
  directMessages: boolean;
  walletAndPayments: boolean;
  nearbyNewJobs: boolean;
  nearbyRadiusKm: number;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
  allowUrgentInQuietHours: boolean;
  vibrationPattern: VibrationPreset;
  appBadgeEnabled: boolean;
}

interface StoredPushSubscription {
  id: string;
  uid: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  deviceLabel: string;
  coords?: { lat: number; lng: number } | null;
  preferences: StoredNotificationPrefs;
  createdAt: string;
  updatedAt: string;
}

interface StoredDirectMessage {
  id: string;
  jobId: string;
  jobTitle: string;
  senderUid: string;
  senderName: string;
  recipientUid: string;
  recipientName: string;
  text: string;
  read: boolean;
  createdAt: string;
}

interface StoredPushRecord {
  id: string;
  recipientUid: string;
  category: 'jobs' | 'messages' | 'payments' | 'nearby' | 'system';
  type?: string;
  senderUid?: string;
  senderName?: string;
  jobTitle?: string;
  targetView?: string;
  title: string;
  body: string;
  url: string;
  jobId?: string;
  urgent?: boolean;
  createdAt: string;
}

interface PersistedPushState {
  subscriptions: StoredPushSubscription[];
  messages: StoredDirectMessage[];
  recentPushes: StoredPushRecord[];
}

const DEFAULT_PREFS: StoredNotificationPrefs = {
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

function loadPushState(): PersistedPushState {
  try {
    if (!STATE_FILE.startsWith(DATA_DIR + path.sep)) {
      return { subscriptions: [], messages: [], recentPushes: [] };
    }
    if (!fs.existsSync(STATE_FILE)) {
      return { subscriptions: [], messages: [], recentPushes: [] };
    }
    const raw = fs.readFileSync(STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedPushState>;
    return {
      subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages.slice(-500) : [],
      recentPushes: Array.isArray(parsed.recentPushes) ? parsed.recentPushes.slice(-300) : [],
    };
  } catch {
    return { subscriptions: [], messages: [], recentPushes: [] };
  }
}

function savePushState(state: PersistedPushState): void {
  try {
    if (!STATE_FILE.startsWith(DATA_DIR + path.sep)) return;
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const trimmed: PersistedPushState = {
      subscriptions: state.subscriptions.slice(-250),
      messages: state.messages.slice(-500),
      recentPushes: state.recentPushes.slice(-300),
    };
    fs.writeFileSync(STATE_FILE, JSON.stringify(trimmed, null, 2), 'utf8');
  } catch {
    // Non-fatal in read-only runtimes; in-memory state still works
  }
}

const state: PersistedPushState = loadPushState();

function normalizePrefs(raw?: Partial<StoredNotificationPrefs> | null): StoredNotificationPrefs {
  const validTime = (t: unknown, fallback: string) =>
    typeof t === 'string' && /^\d{2}:\d{2}$/.test(t) ? t : fallback;
  const validVib = (v: unknown): VibrationPreset =>
    v === 'standard' || v === 'double' || v === 'urgent' || v === 'silent' ? v : 'standard';

  return {
    jobsAndHires: raw?.jobsAndHires !== false,
    directMessages: raw?.directMessages !== false,
    walletAndPayments: raw?.walletAndPayments !== false,
    nearbyNewJobs: raw?.nearbyNewJobs !== false,
    nearbyRadiusKm: Math.min(100, Math.max(1, Number(raw?.nearbyRadiusKm ?? 15) || 15)),
    quietHoursEnabled: Boolean(raw?.quietHoursEnabled),
    quietStart: validTime(raw?.quietStart, '22:00'),
    quietEnd: validTime(raw?.quietEnd, '07:00'),
    allowUrgentInQuietHours: raw?.allowUrgentInQuietHours !== false,
    vibrationPattern: validVib(raw?.vibrationPattern),
    appBadgeEnabled: raw?.appBadgeEnabled !== false,
  };
}

function getVibrationArray(preset: VibrationPreset): number[] {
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

function isWithinQuietHours(prefs: StoredNotificationPrefs, now = new Date()): boolean {
  if (!prefs.quietHoursEnabled) return false;
  const [sh, sm] = prefs.quietStart.split(':').map(Number);
  const [eh, em] = prefs.quietEnd.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return false;
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;
  const curMin = now.getHours() * 60 + now.getMinutes();
  if (startMin === endMin) return false;
  if (startMin < endMin) {
    return curMin >= startMin && curMin < endMin;
  }
  // Crosses midnight (e.g., 22:00 -> 07:00)
  return curMin >= startMin || curMin < endMin;
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

// ── Real-Time Server-Sent Events (SSE) Connections ───────────────────
const sseClients = new Map<string, Set<Response>>();
const sseHeartbeats = new Set<ReturnType<typeof setInterval>>();

function emitSseToUser(uid: string, eventName: string, payload: unknown): void {
  const clients = sseClients.get(uid);
  if (!clients || clients.size === 0) return;
  const serialized = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    if (res.destroyed || res.writableEnded) {
      clients.delete(res);
      continue;
    }
    try {
      res.write(serialized);
    } catch {
      clients.delete(res);
    }
  }
  if (clients.size === 0) {
    sseClients.delete(uid);
  }
}

// ── Core Web Push Dispatcher ─────────────────────────────────────────
async function dispatchPushToUid(params: {
  recipientUid: string;
  category: 'jobs' | 'messages' | 'payments' | 'nearby' | 'system';
  type?: string;
  senderUid?: string;
  senderName?: string;
  jobTitle?: string;
  targetView?: string;
  title: string;
  body: string;
  url?: string;
  jobId?: string;
  tag?: string;
  urgent?: boolean;
  actions?: Array<{ action: string; title: string }>;
  unreadBadgeCount?: number;
  bypassCategoryChecks?: boolean;
}): Promise<{ delivered: number; skippedQuiet: number; failed: number; record: StoredPushRecord }> {
  const safeUrl = sanitizeSafeRelativeUrl(params.url);
  const record: StoredPushRecord = {
    id: `push_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    recipientUid: params.recipientUid,
    category: params.category,
    type: params.type ? clipText(params.type, 40) : undefined,
    senderUid: params.senderUid ? clipText(params.senderUid, 128) : undefined,
    senderName: params.senderName ? clipText(params.senderName, 80) : undefined,
    jobTitle: params.jobTitle ? clipText(params.jobTitle, 160) : undefined,
    targetView: params.targetView ? clipText(params.targetView, 64) : undefined,
    title: clipText(params.title, 120),
    body: clipText(params.body, 320),
    url: safeUrl,
    jobId: params.jobId ? clipText(params.jobId, 80) : undefined,
    urgent: Boolean(params.urgent),
    createdAt: new Date().toISOString(),
  };

  state.recentPushes.push(record);
  savePushState(state);

  // Instant foreground SSE fan-out
  emitSseToUser(params.recipientUid, 'notification', record);

  const userSubs = state.subscriptions.filter((s) => s.uid === params.recipientUid);
  let delivered = 0;
  let skippedQuiet = 0;
  let failed = 0;
  const staleEndpoints = new Set<string>();

  for (const sub of userSubs) {
    const prefs = sub.preferences || DEFAULT_PREFS;
    if (!params.bypassCategoryChecks) {
      if (params.category === 'jobs' && !prefs.jobsAndHires) continue;
      if (params.category === 'messages' && !prefs.directMessages) continue;
      if (params.category === 'payments' && !prefs.walletAndPayments) continue;
      if (params.category === 'nearby' && !prefs.nearbyNewJobs) continue;
      if (isWithinQuietHours(prefs)) {
        if (!(params.urgent && prefs.allowUrgentInQuietHours)) {
          skippedQuiet += 1;
          continue;
        }
      }
    }

    const pushPayload = JSON.stringify({
      id: record.id,
      title: record.title,
      body: record.body,
      url: record.url,
      jobId: record.jobId,
      jobTitle: record.jobTitle,
      category: record.category,
      type: record.type,
      senderUid: record.senderUid,
      senderName: record.senderName,
      targetView: record.targetView,
      tag: params.tag || `rozgarmap-${record.category}-${record.jobId || 'general'}`,
      urgent: Boolean(params.urgent),
      vibrate: getVibrationArray(prefs.vibrationPattern),
      silent: prefs.vibrationPattern === 'silent',
      badgeCount: prefs.appBadgeEnabled ? Math.max(1, Number(params.unreadBadgeCount || 1)) : 0,
      actions:
        params.actions && params.actions.length > 0
          ? params.actions.slice(0, 2)
          : [
              { action: 'open', title: 'Open Details' },
              { action: 'dismiss', title: 'Dismiss' },
            ],
      sentAt: record.createdAt,
    });

    if (!VAPID_KEYS.configured) {
      failed += 1;
      continue;
    }

    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: sub.keys,
        },
        pushPayload,
        {
          TTL: 60 * 60 * 12, // Keep trying for 12 hours if phone is offline
          urgency: params.urgent ? 'high' : 'normal',
        }
      );
      delivered += 1;
    } catch (err: unknown) {
      failed += 1;
      const statusCode =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? Number((err as { statusCode?: number }).statusCode)
          : 0;
      if (statusCode === 401 || statusCode === 403 || statusCode === 404 || statusCode === 410) {
        staleEndpoints.add(sub.endpoint);
      }
    }
  }

  if (staleEndpoints.size > 0) {
    state.subscriptions = state.subscriptions.filter((s) => !staleEndpoints.has(s.endpoint));
    savePushState(state);
  }

  return { delivered, skippedQuiet, failed, record };
}

function getCallerUid(req: Request): string {
  const fromHeader = req.header('x-rozgar-uid');
  if (isValidUid(fromHeader)) return fromHeader.trim();
  const fromQuery = typeof req.query.uid === 'string' ? req.query.uid : '';
  if (isValidUid(fromQuery)) return fromQuery.trim();
  const fromBody =
    req.body && typeof req.body === 'object' && 'uid' in req.body
      ? (req.body as { uid?: unknown }).uid
      : '';
  if (isValidUid(fromBody)) return fromBody.trim();
  return '';
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  // ── 0. Health Check ────────────────────────────────────────────────
  app.get('/api/health', (_req, res) => {
    let activeStreams = 0;
    for (const set of sseClients.values()) activeStreams += set.size;
    res.json({
      ok: true,
      status: 'healthy',
      activeStreams,
      serverTime: new Date().toISOString(),
    });
  });

  // ── 1. Public VAPID Key & Diagnostics ──────────────────────────────
  app.get('/api/push/public-key', (_req, res) => {
    res.json({
      ok: true,
      publicKey: VAPID_KEYS.publicKey,
    });
  });

  app.get('/api/push/status', (req, res) => {
    const uid = getCallerUid(req);
    if (!uid) {
      res.json({ ok: true, subscribed: false, devicesCount: 0, preferences: DEFAULT_PREFS });
      return;
    }
    const mine = state.subscriptions.filter((s) => s.uid === uid);
    const latestPush = state.recentPushes
      .filter((p) => p.recipientUid === uid)
      .slice(-1)[0];
    res.json({
      ok: true,
      subscribed: mine.length > 0,
      devicesCount: mine.length,
      preferences: mine[0]?.preferences || DEFAULT_PREFS,
      lastPushDeliveredAt: latestPush?.createdAt || null,
    });
  });

  // ── 2. Subscribe / Update Device Push Registration ─────────────────
  app.post('/api/push/subscribe', (req, res) => {
    const body = req.body as {
      uid?: string;
      subscription?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
      deviceLabel?: string;
      coords?: { lat?: number; lng?: number } | null;
      preferences?: Partial<StoredNotificationPrefs>;
    };

    const uid = getCallerUid(req);
    if (!uid) {
      res.status(401).json({ ok: false, error: 'Valid user ID required to register push notifications.' });
      return;
    }

    const endpoint = String(body.subscription?.endpoint || '').trim();
    const p256dh = String(body.subscription?.keys?.p256dh || '').trim();
    const auth = String(body.subscription?.keys?.auth || '').trim();

    if (!isTrustedPushEndpoint(endpoint) || p256dh.length < 16 || auth.length < 8) {
      res.status(400).json({ ok: false, error: 'Invalid or unsupported browser push subscription endpoint.' });
      return;
    }

    const coords =
      body.coords &&
      typeof body.coords.lat === 'number' &&
      typeof body.coords.lng === 'number' &&
      Number.isFinite(body.coords.lat) &&
      Number.isFinite(body.coords.lng)
        ? { lat: body.coords.lat, lng: body.coords.lng }
        : null;

    const now = new Date().toISOString();
    const existingIdx = state.subscriptions.findIndex((s) => s.endpoint === endpoint);
    const mergedPrefs = normalizePrefs(
      body.preferences || (existingIdx >= 0 ? state.subscriptions[existingIdx].preferences : undefined)
    );

    const record: StoredPushSubscription = {
      id: existingIdx >= 0 ? state.subscriptions[existingIdx].id : `sub_${crypto.randomBytes(6).toString('hex')}`,
      uid,
      endpoint,
      keys: { p256dh, auth },
      deviceLabel: clipText(body.deviceLabel || 'Mobile Browser PWA', 80),
      coords: coords ?? (existingIdx >= 0 ? state.subscriptions[existingIdx].coords : null),
      preferences: mergedPrefs,
      createdAt: existingIdx >= 0 ? state.subscriptions[existingIdx].createdAt : now,
      updatedAt: now,
    };

    if (existingIdx >= 0) {
      state.subscriptions[existingIdx] = record;
    } else {
      state.subscriptions.push(record);
    }
    savePushState(state);

    const devicesCount = state.subscriptions.filter((s) => s.uid === uid).length;
    res.json({ ok: true, subscriptionId: record.id, devicesCount, preferences: mergedPrefs });
  });

  app.post('/api/push/preferences', (req, res) => {
    const uid = getCallerUid(req);
    if (!uid) {
      res.status(401).json({ ok: false, error: 'Sign in required.' });
      return;
    }
    const body = req.body as {
      preferences?: Partial<StoredNotificationPrefs>;
      coords?: { lat?: number; lng?: number } | null;
    };
    const nextPrefs = normalizePrefs(body.preferences);
    const coords =
      body.coords &&
      typeof body.coords.lat === 'number' &&
      typeof body.coords.lng === 'number' &&
      Number.isFinite(body.coords.lat) &&
      Number.isFinite(body.coords.lng)
        ? { lat: body.coords.lat, lng: body.coords.lng }
        : undefined;

    let updatedCount = 0;
    const now = new Date().toISOString();
    for (const sub of state.subscriptions) {
      if (sub.uid === uid) {
        sub.preferences = nextPrefs;
        if (coords) sub.coords = coords;
        sub.updatedAt = now;
        updatedCount += 1;
      }
    }
    if (updatedCount > 0) savePushState(state);
    res.json({ ok: true, updatedCount, preferences: nextPrefs });
  });

  app.post('/api/push/unsubscribe', (req, res) => {
    const uid = getCallerUid(req);
    const endpoint = String((req.body as { endpoint?: string })?.endpoint || '').trim();
    if (!uid) {
      res.status(401).json({ ok: false, error: 'Sign in required.' });
      return;
    }
    const before = state.subscriptions.length;
    state.subscriptions = state.subscriptions.filter(
      (s) => !(s.uid === uid && (!endpoint || s.endpoint === endpoint))
    );
    if (state.subscriptions.length !== before) {
      savePushState(state);
    }
    res.json({ ok: true, removed: before - state.subscriptions.length });
  });

  // ── 3. Marketplace Event Push Dispatch ─────────────────────────────
  app.post('/api/push/notify', async (req, res) => {
    const callerUid = getCallerUid(req);
    if (!callerUid) {
      res.status(401).json({ ok: false, error: 'Authenticated caller required.' });
      return;
    }

    const body = req.body as {
      recipientUid?: string;
      category?: 'jobs' | 'messages' | 'payments' | 'nearby' | 'system';
      type?: string;
      senderUid?: string;
      senderName?: string;
      jobTitle?: string;
      targetView?: string;
      title?: string;
      message?: string;
      url?: string;
      jobId?: string;
      urgent?: boolean;
      actions?: Array<{ action: string; title: string }>;
    };

    if (!isValidUid(body.recipientUid) || !clipText(body.title, 120) || !clipText(body.message, 320)) {
      res.status(400).json({ ok: false, error: 'recipientUid, title, and message are required.' });
      return;
    }

    const category =
      body.category === 'jobs' ||
      body.category === 'messages' ||
      body.category === 'payments' ||
      body.category === 'nearby'
        ? body.category
        : 'system';

    const result = await dispatchPushToUid({
      recipientUid: body.recipientUid.trim(),
      category,
      type: body.type,
      senderUid: isValidUid(body.senderUid) ? body.senderUid.trim() : callerUid,
      senderName: body.senderName,
      jobTitle: body.jobTitle,
      targetView: body.targetView,
      title: body.title || 'Work Workers Update',
      body: body.message || '',
      url: body.url,
      jobId: body.jobId,
      urgent: Boolean(body.urgent),
      actions: body.actions,
    });

    res.json({ ok: true, ...result });
  });

  // ── 4. Nearby New Job Geo-Radius Broadcast ─────────────────────────
  app.post('/api/push/nearby-job', async (req, res) => {
    const callerUid = getCallerUid(req);
    if (!callerUid) {
      res.status(401).json({ ok: false, error: 'Authenticated employer required.' });
      return;
    }
    const body = req.body as {
      jobId?: string;
      title?: string;
      shopName?: string;
      wageLabel?: string;
      city?: string;
      lat?: number;
      lng?: number;
    };

    if (
      !body.jobId ||
      !body.title ||
      typeof body.lat !== 'number' ||
      typeof body.lng !== 'number' ||
      !Number.isFinite(body.lat) ||
      !Number.isFinite(body.lng)
    ) {
      res.status(400).json({ ok: false, error: 'Valid jobId, title, lat, and lng are required.' });
      return;
    }

    const jobCoords = { lat: body.lat, lng: body.lng };
    const matchedUids = new Map<string, number>();

    for (const sub of state.subscriptions) {
      if (sub.uid === callerUid) continue;
      if (!sub.preferences.nearbyNewJobs) continue;
      if (!sub.coords) continue;
      const dist = haversineKm(sub.coords, jobCoords);
      if (dist <= sub.preferences.nearbyRadiusKm) {
        const existing = matchedUids.get(sub.uid);
        if (existing === undefined || dist < existing) {
          matchedUids.set(sub.uid, dist);
        }
      }
    }

    let totalDelivered = 0;
    for (const [targetUid, distKm] of matchedUids.entries()) {
      const distLabel = distKm < 1 ? `${Math.round(distKm * 1000)} m away` : `${distKm.toFixed(1)} km away`;
      const resDispatch = await dispatchPushToUid({
        recipientUid: targetUid,
        category: 'nearby',
        title: `New Nearby Job: ${clipText(body.title, 70)}`,
        body: `${clipText(body.shopName || 'Local Shop', 50)} · ${clipText(body.wageLabel || '', 30)} (${distLabel}${body.city ? ` in ${clipText(body.city, 30)}` : ''})`,
        url: `/?job=${encodeURIComponent(body.jobId)}`,
        jobId: body.jobId,
        actions: [
          { action: 'open', title: 'View & Apply' },
          { action: 'dismiss', title: 'Later' },
        ],
      });
      totalDelivered += resDispatch.delivered;
    }

    res.json({ ok: true, matchedUsers: matchedUids.size, totalDelivered });
  });

  // ── 5. Delayed Lock-Screen Test Push (0-15s) ───────────────────────
  app.post('/api/push/test', async (req, res) => {
    const uid = getCallerUid(req);
    if (!uid) {
      res.status(401).json({ ok: false, error: 'Sign in first to test background push alerts.' });
      return;
    }

    const body = req.body as { delaySec?: number };
    const delaySec = Math.min(15, Math.max(0, Math.round(Number(body.delaySec ?? 5))));
    const mySubs = state.subscriptions.filter((s) => s.uid === uid);

    const runPush = async () => {
      return dispatchPushToUid({
        recipientUid: uid,
        category: 'system',
        title: 'Work Workers Background Push Active',
        body:
          delaySec > 0
            ? `Delivered after ${delaySec}s lock-screen test! Job applications, direct messages, and payout alerts will arrive like this even when closed.`
            : 'Instant mobile notification verified! Your device is connected for live alerts.',
        url: '/?view=settings&section=notifications',
        urgent: true,
        bypassCategoryChecks: true,
        actions: [
          { action: 'open', title: 'Open Work Workers' },
          { action: 'dismiss', title: 'Dismiss' },
        ],
      });
    };

    if (delaySec > 0) {
      setTimeout(() => {
        void runPush();
      }, delaySec * 1000);
      res.json({
        ok: true,
        scheduled: true,
        delaySec,
        devicesCount: mySubs.length,
      });
      return;
    }

    const result = await runPush();
    res.json({ ok: true, scheduled: false, devicesCount: mySubs.length, ...result });
  });

  // ── 6. Background Sync Catch-Up Endpoint (for Service Worker) ──────
  app.get('/api/push/sync', (req, res) => {
    const uid = getCallerUid(req);
    const sinceIso = typeof req.query.since === 'string' ? req.query.since : '';
    const sinceMs = sinceIso ? Date.parse(sinceIso) : Date.now() - 1000 * 60 * 60 * 6;

    if (!uid) {
      res.json({ ok: true, notifications: [], serverTime: new Date().toISOString() });
      return;
    }

    const missed = state.recentPushes
      .filter(
        (p) =>
          p.recipientUid === uid &&
          (Number.isNaN(sinceMs) || Date.parse(p.createdAt) > sinceMs)
      )
      .slice(-15);

    res.json({
      ok: true,
      notifications: missed,
      serverTime: new Date().toISOString(),
    });
  });

  // ── 7. Direct Employer-Worker Quick Messages ───────────────────────
  app.get('/api/messages', (req, res) => {
    const uid = getCallerUid(req);
    const jobId = typeof req.query.jobId === 'string' ? req.query.jobId.trim() : '';
    if (!uid) {
      res.status(401).json({ ok: false, error: 'Sign in required to load messages.' });
      return;
    }

    const filtered = state.messages.filter((m) => {
      const involved = m.senderUid === uid || m.recipientUid === uid;
      if (!involved) return false;
      if (jobId && m.jobId !== jobId) return false;
      return true;
    });

    res.json({ ok: true, messages: filtered });
  });

  app.post('/api/messages', async (req, res) => {
    const callerUid = getCallerUid(req);
    if (!callerUid) {
      res.status(401).json({ ok: false, error: 'Sign in required to send messages.' });
      return;
    }

    const body = req.body as {
      jobId?: string;
      jobTitle?: string;
      senderName?: string;
      recipientUid?: string;
      recipientName?: string;
      text?: string;
    };

    const text = clipText(body.text, 500);
    if (!body.jobId || !isValidUid(body.recipientUid) || !text) {
      res.status(400).json({ ok: false, error: 'jobId, recipientUid, and text are required.' });
      return;
    }

    const msg: StoredDirectMessage = {
      id: `msg_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      jobId: clipText(body.jobId, 80),
      jobTitle: clipText(body.jobTitle || 'Job Shift', 120),
      senderUid: callerUid,
      senderName: clipText(body.senderName || 'Work Workers Member', 80),
      recipientUid: body.recipientUid.trim(),
      recipientName: clipText(body.recipientName || 'Member', 80),
      text,
      read: false,
      createdAt: new Date().toISOString(),
    };

    state.messages.push(msg);
    savePushState(state);

    // Emit live message event to both sender (other tabs) and recipient
    emitSseToUser(msg.recipientUid, 'job_message', msg);
    emitSseToUser(msg.senderUid, 'job_message', msg);

    // Trigger real closed-app mobile Web Push to recipient with full chat deep-link metadata
    const pushResult = await dispatchPushToUid({
      recipientUid: msg.recipientUid,
      category: 'messages',
      type: 'job_message',
      senderUid: msg.senderUid,
      senderName: msg.senderName,
      jobTitle: msg.jobTitle,
      targetView: 'chat',
      title: `${msg.senderName} · ${msg.jobTitle}`,
      body: msg.text,
      url: `/?view=chat&job=${encodeURIComponent(msg.jobId)}&peer=${encodeURIComponent(msg.senderUid)}&peerName=${encodeURIComponent(msg.senderName)}&jobTitle=${encodeURIComponent(msg.jobTitle)}`,
      jobId: msg.jobId,
      urgent: true,
      actions: [
        { action: 'open', title: 'Reply Now' },
        { action: 'dismiss', title: 'Dismiss' },
      ],
    });

    res.json({ ok: true, message: msg, pushDelivered: pushResult.delivered });
  });

  app.post('/api/messages/read', (req, res) => {
    const uid = getCallerUid(req);
    const jobId = clipText((req.body as { jobId?: string })?.jobId, 80);
    if (!uid) {
      res.status(401).json({ ok: false, error: 'Sign in required.' });
      return;
    }
    let changed = 0;
    for (const m of state.messages) {
      if (m.recipientUid === uid && (!jobId || m.jobId === jobId) && !m.read) {
        m.read = true;
        changed += 1;
      }
    }
    if (changed > 0) savePushState(state);
    res.json({ ok: true, markedRead: changed });
  });

  // ── 8. Real-Time SSE Event Stream ──────────────────────────────────
  app.get('/api/events', (req, res) => {
    const uid = getCallerUid(req);
    if (!uid) {
      res.status(401).json({ ok: false, error: 'Valid uid required for live event stream.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let set = sseClients.get(uid);
    if (!set) {
      set = new Set();
      sseClients.set(uid, set);
    }
    set.add(res);

    res.write(
      `retry: 5000\nevent: connected\ndata: ${JSON.stringify({ uid, serverTime: new Date().toISOString() })}\n\n`
    );

    const heartbeat = setInterval(() => {
      if (res.destroyed || res.writableEnded) {
        cleanup();
        return;
      }
      try {
        res.write(`: keep-alive ${Date.now()}\n\n`);
      } catch {
        cleanup();
      }
    }, 25000);
    sseHeartbeats.add(heartbeat);

    let cleanedUp = false;
    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      clearInterval(heartbeat);
      sseHeartbeats.delete(heartbeat);
      const activeSet = sseClients.get(uid);
      if (activeSet) {
        activeSet.delete(res);
        if (activeSet.size === 0) sseClients.delete(uid);
      }
    };

    req.on('close', cleanup);
    res.on('error', cleanup);
  });

  // ── 8b. Persistent HttpOnly Session Cookie Bridge ──────────────────
  app.get('/api/auth/session', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cookies = parseCookies(req);
    const verified = verifySessionCookieValue(cookies[SESSION_COOKIE_NAME]);
    if (!verified) {
      res.json({ ok: true, authenticated: false });
      return;
    }
    res.json({
      ok: true,
      authenticated: true,
      uid: verified.uid,
      token: verified.token,
      expiresAt: new Date(verified.exp).toISOString(),
    });
  });

  app.post('/api/auth/session', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isSameOriginSessionRequest(req)) {
      res.status(403).json({ ok: false, error: 'Cross-origin session write blocked.' });
      return;
    }
    const body = (req.body || {}) as { token?: unknown; uid?: unknown };
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    const uid = body.uid;
    if (!token || token.length > 300 || !isValidUid(uid)) {
      res.status(400).json({ ok: false, error: 'Valid session token and uid are required.' });
      return;
    }
    const exp = Date.now() + SESSION_COOKIE_TTL_SECONDS * 1000;
    const cookieVal = signSessionCookieValue({ token, uid: uid.trim(), exp });
    res.setHeader('Set-Cookie', buildSessionCookieHeader(req, cookieVal, SESSION_COOKIE_TTL_SECONDS));
    res.json({ ok: true, uid: uid.trim(), expiresAt: new Date(exp).toISOString() });
  });

  app.delete('/api/auth/session', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isSameOriginSessionRequest(req)) {
      res.status(403).json({ ok: false, error: 'Cross-origin session clear blocked.' });
      return;
    }
    res.setHeader('Set-Cookie', buildSessionCookieHeader(req, '', 0));
    res.json({ ok: true });
  });

  // ── 8c. Server-Side Prime Admin Default Login Verification ─────────
  const primeAdminAttempts = new Map<string, { count: number; resetAt: number }>();

  app.post('/api/auth/prime-admin-verify', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isSameOriginSessionRequest(req)) {
      res.status(403).json({ ok: false, error: 'Cross-origin verification blocked.' });
      return;
    }

    const ipKey = String(req.ip || req.socket.remoteAddress || 'unknown');
    const now = Date.now();
    const bucket = primeAdminAttempts.get(ipKey);
    if (bucket && bucket.resetAt > now && bucket.count >= 12) {
      res.status(429).json({ ok: false, error: 'Too many login attempts. Try again shortly.' });
      return;
    }
    if (!bucket || bucket.resetAt <= now) {
      primeAdminAttempts.set(ipKey, { count: 1, resetAt: now + 15 * 60 * 1000 });
    } else {
      bucket.count += 1;
    }

    const primeAdminEmail = (
      process.env.PRIME_ADMIN_EMAIL ||
      process.env.VITE_PRIME_ADMIN_EMAIL ||
      'partebhupendra8989@gmail.com'
    )
      .trim()
      .toLowerCase();
    const primeAdminPassword = (process.env.PRIME_ADMIN_PASSWORD || '').trim();
    const body = (req.body || {}) as { email?: unknown; password?: unknown };
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!primeAdminEmail || !primeAdminPassword || !email || !password || email !== primeAdminEmail) {
      res.json({ ok: true, verified: false });
      return;
    }

    const a = crypto.createHash('sha256').update(password).digest();
    const b = crypto.createHash('sha256').update(primeAdminPassword).digest();
    const verified = crypto.timingSafeEqual(a, b);

    if (verified) {
      primeAdminAttempts.delete(ipKey);
    }
    res.json({ ok: true, verified });
  });

  // ── 8d. Hosted Runtime Public Env Hydration (Never Exposes Secrets) ──
  app.get('/api/runtime-config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rawScriptUrl = (
      process.env.VITE_APPS_SCRIPT_URL ||
      process.env.APPS_SCRIPT_URL ||
      ''
    ).trim();
    const hasServerAppsScript = isTrustedAppsScriptUrl(rawScriptUrl);
    const hasSharedSecret = Boolean((process.env.APPS_SCRIPT_SHARED_SECRET || '').trim());
    const hasControllerPin = Boolean(
      (
        process.env.CONTROLLER_PIN ||
        process.env.DEFAULT_CONTROLLER_PIN ||
        process.env.VITE_CONTROLLER_PIN ||
        ''
      ).trim()
    );

    res.json({
      ok: true,
      appsScriptUrl: hasServerAppsScript && !hasSharedSecret ? rawScriptUrl : '',
      hasServerAppsScript,
      requiresScriptProxy: hasServerAppsScript && hasSharedSecret,
      googleMapsApiKey: (
        process.env.VITE_GOOGLE_MAPS_API_KEY ||
        process.env.GOOGLE_MAPS_API_KEY ||
        ''
      ).trim(),
      googleMapsMapId: (
        process.env.VITE_GOOGLE_MAPS_MAP_ID ||
        process.env.GOOGLE_MAPS_MAP_ID ||
        ''
      ).trim(),
      primeAdminEmail: (
        process.env.VITE_PRIME_ADMIN_EMAIL ||
        process.env.PRIME_ADMIN_EMAIL ||
        'partebhupendra8989@gmail.com'
      )
        .trim()
        .toLowerCase(),
      sciFiVideoUrl: (
        process.env.VITE_SCIFI_VIDEO_URL ||
        process.env.SCIFI_VIDEO_URL ||
        ''
      ).trim(),
      appUrl: (process.env.APP_URL || '').trim(),
      hasControllerPin,
      firebaseConfig: (() => {
        const rawAppId = (process.env.VITE_FIREBASE_APP_ID || process.env.FIREBASE_APP_ID || '').trim();
        const normalizedAppId = /^\d+:(web|ios|android):[a-f0-9]+$/i.test(rawAppId)
          ? `1:${rawAppId}`
          : rawAppId;
        return {
          apiKey: (process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || '').trim(),
          authDomain: (process.env.VITE_FIREBASE_AUTH_DOMAIN || process.env.FIREBASE_AUTH_DOMAIN || '').trim(),
          projectId: (process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || '').trim(),
          storageBucket: (process.env.VITE_FIREBASE_STORAGE_BUCKET || process.env.FIREBASE_STORAGE_BUCKET || '').trim(),
          messagingSenderId: (process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || process.env.FIREBASE_MESSAGING_SENDER_ID || '').trim(),
          appId: normalizedAppId,
          databaseURL: (process.env.VITE_FIREBASE_DATABASE_URL || process.env.FIREBASE_DATABASE_URL || '').trim(),
          firestoreDatabaseId: (
            process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
            process.env.FIREBASE_FIRESTORE_DATABASE_ID ||
            ''
          ).trim(),
          measurementId: (
            process.env.VITE_FIREBASE_MEASUREMENT_ID ||
            process.env.FIREBASE_MEASUREMENT_ID ||
            ''
          ).trim(),
        };
      })(),
    });
  });

  // ── 8e. Server-Side App Controller PIN Verification ──────────────────
  const controllerPinAttempts = new Map<string, { count: number; resetAt: number }>();

  app.post('/api/auth/controller-pin-verify', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isSameOriginSessionRequest(req)) {
      res.status(403).json({ ok: false, error: 'Cross-origin verification blocked.' });
      return;
    }

    const ipKey = String(req.ip || req.socket.remoteAddress || 'unknown');
    const now = Date.now();
    const bucket = controllerPinAttempts.get(ipKey);
    if (bucket && bucket.resetAt > now && bucket.count >= 12) {
      res.status(429).json({ ok: false, error: 'Too many PIN attempts. Try again shortly.' });
      return;
    }
    if (!bucket || bucket.resetAt <= now) {
      controllerPinAttempts.set(ipKey, { count: 1, resetAt: now + 15 * 60 * 1000 });
    } else {
      bucket.count += 1;
    }

    const expectedPin = (
      process.env.CONTROLLER_PIN ||
      process.env.DEFAULT_CONTROLLER_PIN ||
      process.env.VITE_CONTROLLER_PIN ||
      ''
    ).trim();
    const body = (req.body || {}) as { pin?: unknown };
    const pin = typeof body.pin === 'string' ? body.pin.trim() : '';

    if (!/^\d{6}$/.test(expectedPin) || !/^\d{6}$/.test(pin)) {
      res.json({ ok: true, verified: false });
      return;
    }

    const a = crypto.createHash('sha256').update(pin).digest();
    const b = crypto.createHash('sha256').update(expectedPin).digest();
    const verified = crypto.timingSafeEqual(a, b);
    if (verified) {
      controllerPinAttempts.delete(ipKey);
    }
    res.json({ ok: true, verified });
  });

  // ── 8f. Apps Script Server Proxy (Injects APPS_SCRIPT_SHARED_SECRET) ──
  app.post('/api/apps-script/proxy', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isSameOriginSessionRequest(req)) {
      res.status(403).json({ ok: false, error: 'Cross-origin proxy request blocked.' });
      return;
    }

    const body = (req.body || {}) as {
      action?: unknown;
      token?: unknown;
      firebaseIdToken?: unknown;
      controllerToken?: unknown;
      payload?: unknown;
      targetUrl?: unknown;
    };

    const action = typeof body.action === 'string' ? body.action.trim() : '';
    if (!action || !/^[a-zA-Z0-9_.:-]{2,80}$/.test(action)) {
      res.status(400).json({ ok: false, error: 'Valid Apps Script action is required.' });
      return;
    }

    const envUrl = (
      process.env.APPS_SCRIPT_URL ||
      process.env.VITE_APPS_SCRIPT_URL ||
      ''
    ).trim();
    const requestedUrl = typeof body.targetUrl === 'string' ? body.targetUrl.trim() : '';
    const resolvedUrl = isTrustedAppsScriptUrl(envUrl)
      ? envUrl
      : isTrustedAppsScriptUrl(requestedUrl)
      ? requestedUrl
      : '';

    if (!resolvedUrl) {
      res.status(400).json({
        ok: false,
        error: 'Apps Script Web App URL is not configured or not allowlisted.',
      });
      return;
    }

    const sharedSecret = (process.env.APPS_SCRIPT_SHARED_SECRET || '').trim();
    const safePayload =
      body.payload && typeof body.payload === 'object' && !Array.isArray(body.payload)
        ? body.payload
        : {};

    const forwardBody: Record<string, unknown> = {
      action,
      token: typeof body.token === 'string' ? body.token : '',
      ...(typeof body.firebaseIdToken === 'string' && body.firebaseIdToken.trim()
        ? { firebaseIdToken: body.firebaseIdToken.trim() }
        : {}),
      controllerToken: typeof body.controllerToken === 'string' ? body.controllerToken : '',
      payload: safePayload,
    };
    if (sharedSecret) {
      forwardBody.sharedSecret = sharedSecret;
    }

    try {
      const upstream = await fetch(resolvedUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(forwardBody),
        signal: AbortSignal.timeout(25000),
      });

      const rawText = await upstream.text();
      if (!upstream.ok) {
        res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
          ok: false,
          retryable: upstream.status === 429 || upstream.status >= 500,
          error: `Apps Script HTTP error (${upstream.status}).`,
        });
        return;
      }

      try {
        const parsed = JSON.parse(rawText) as Record<string, unknown>;
        res.json(parsed);
      } catch {
        res.status(502).json({
          ok: false,
          error:
            'Apps Script returned non-JSON output. Verify deployment access ("Execute as: Me", "Who has access: Anyone").',
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Apps Script endpoint.';
      res.status(504).json({
        ok: false,
        retryable: true,
        error: msg,
      });
    }
  });

  // ── 8g. Server-Side Reverse Geocoding Proxy (Map Pin -> Address/City/Landmark) ──
  const reverseGeoCache = new Map<
    string,
    { address: string; city: string; landmark: string; source: 'google' | 'osm'; expiresAt: number }
  >();
  const reverseGeoRateMap = new Map<string, { count: number; resetAt: number }>();

  app.get('/api/geo/reverse', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isSameOriginSessionRequest(req)) {
      res.status(403).json({ ok: false, error: 'Cross-origin geocode request blocked.' });
      return;
    }

    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ ok: false, error: 'Valid lat and lng coordinates are required.' });
      return;
    }

    const langRaw = typeof req.query.lang === 'string' ? req.query.lang.trim().toLowerCase() : 'en';
    const lang = langRaw === 'hi' ? 'hi' : 'en';

    const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}:${lang}`;
    const now = Date.now();
    const cached = reverseGeoCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      res.json({
        ok: true,
        address: cached.address,
        city: cached.city,
        landmark: cached.landmark,
        source: cached.source,
        cached: true,
      });
      return;
    }

    const ipKey = String(req.ip || req.socket.remoteAddress || 'unknown');
    const rateBucket = reverseGeoRateMap.get(ipKey);
    if (rateBucket && rateBucket.resetAt > now && rateBucket.count >= 60) {
      res.status(429).json({ ok: false, error: 'Too many location pin lookups. Please wait a moment.' });
      return;
    }
    if (!rateBucket || rateBucket.resetAt <= now) {
      reverseGeoRateMap.set(ipKey, { count: 1, resetAt: now + 60 * 1000 });
    } else {
      rateBucket.count += 1;
    }

    const mapsKey = (
      process.env.GOOGLE_MAPS_API_KEY ||
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      ''
    ).trim();

    let resolvedAddress = '';
    let resolvedCity = '';
    let resolvedLandmark = '';
    let resolvedSource: 'google' | 'osm' = 'osm';

    if (mapsKey) {
      try {
        const gUrl =
          `https://maps.googleapis.com/maps/api/geocode/json?latlng=${encodeURIComponent(
            `${lat.toFixed(6)},${lng.toFixed(6)}`
          )}&language=${encodeURIComponent(lang)}&key=${encodeURIComponent(mapsKey)}`;
        const gRes = await fetch(gUrl, { signal: AbortSignal.timeout(5500) });
        if (gRes.ok) {
          const gJson = (await gRes.json()) as {
            status?: string;
            results?: GoogleGeocoderResultItem[];
          };
          if (gJson.status === 'OK' && Array.isArray(gJson.results) && gJson.results.length > 0) {
            const parsedGoogle = parseReverseGeocodeGoogle(gJson.results);
            resolvedAddress = parsedGoogle.address;
            resolvedCity = parsedGoogle.city;
            resolvedLandmark = parsedGoogle.landmark;
            resolvedSource = 'google';
          }
        }
      } catch {
        // Fall through to OpenStreetMap Nominatim enrichment
      }
    }

    if (!resolvedAddress || !resolvedCity || !resolvedLandmark) {
      try {
        const osmUrl =
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
            lat.toFixed(6)
          )}&lon=${encodeURIComponent(
            lng.toFixed(6)
          )}&zoom=18&addressdetails=1&namedetails=1&accept-language=${encodeURIComponent(lang)}`;
        const osmRes = await fetch(osmUrl, {
          headers: {
            'User-Agent': 'RozgarMap/1.0 (+https://rozgarmap.app)',
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(5500),
        });
        if (osmRes.ok) {
          const osmJson = (await osmRes.json()) as NominatimReversePayload;
          const parsedOsm = parseReverseGeocodeNominatim(osmJson);
          if (!resolvedAddress && parsedOsm.address) resolvedAddress = parsedOsm.address;
          if (!resolvedCity && parsedOsm.city) resolvedCity = parsedOsm.city;
          if (!resolvedLandmark && parsedOsm.landmark) resolvedLandmark = parsedOsm.landmark;
          if (!resolvedSource || (!resolvedAddress && parsedOsm.address)) {
            resolvedSource = 'osm';
          }
        }
      } catch {
        // Keep whatever we resolved from Google if OSM failed
      }
    }

    if (!resolvedAddress && !resolvedCity && !resolvedLandmark) {
      res.status(502).json({
        ok: false,
        error: 'Unable to look up street address for that pin right now.',
      });
      return;
    }

    if (reverseGeoCache.size > 400) {
      const oldestKey = reverseGeoCache.keys().next().value;
      if (oldestKey) reverseGeoCache.delete(oldestKey);
    }
    reverseGeoCache.set(cacheKey, {
      address: resolvedAddress,
      city: resolvedCity,
      landmark: resolvedLandmark,
      source: resolvedSource,
      expiresAt: now + 10 * 60 * 1000,
    });

    res.json({
      ok: true,
      address: resolvedAddress,
      city: resolvedCity,
      landmark: resolvedLandmark,
      source: resolvedSource,
    });
  });

  // ── 8h. Server-Side Gemini AI Job Assist (Role Titles & Auto Description) ──
  const geminiApiKey = (process.env.GEMINI_API_KEY || '').trim();
  const geminiAiClient = geminiApiKey
    ? new GoogleGenAI({
        apiKey: geminiApiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      })
    : null;
  const aiAssistCache = new Map<string, { payload: Record<string, unknown>; expiresAt: number }>();
  const aiAssistRateMap = new Map<string, { count: number; resetAt: number }>();

  app.post('/api/ai/job-assist', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isSameOriginSessionRequest(req)) {
      res.status(403).json({ ok: false, error: 'Cross-origin AI assist request blocked.' });
      return;
    }

    if (!geminiAiClient) {
      res.status(503).json({
        ok: false,
        error: 'AI job assistant is not configured on the server.',
      });
      return;
    }

    const body = (req.body || {}) as {
      mode?: unknown;
      category?: unknown;
      customCategory?: unknown;
      title?: unknown;
      shopName?: unknown;
      city?: unknown;
      skills?: unknown;
      languageCode?: unknown;
    };

    const mode = body.mode === 'suggest_titles' || body.mode === 'suggest_description' ? body.mode : null;
    if (!mode) {
      res.status(400).json({ ok: false, error: 'Invalid AI job assist mode.' });
      return;
    }

    const category = clipText(body.category || 'shops', 40) || 'shops';
    const customCategory = clipText(body.customCategory, 60);
    const title = clipText(body.title, 120);
    const shopName = clipText(body.shopName, 100);
    const city = clipText(body.city, 80);
    const skills = clipText(body.skills, 180);
    const langCode = clipText(body.languageCode || 'en', 16).toLowerCase();
    const langLabel = langCode === 'hi' ? 'Hindi (Devanagari)' : langCode === 'hinglish' ? 'Natural Hinglish' : 'Clear Simple English';

    if (mode === 'suggest_description' && !title && !customCategory && !category) {
      res.status(400).json({ ok: false, error: 'Work category or job title is required.' });
      return;
    }

    const cacheKey = JSON.stringify({
      mode,
      category: category.toLowerCase(),
      customCategory: customCategory.toLowerCase(),
      title: title.toLowerCase(),
      shopName: shopName.toLowerCase(),
      city: city.toLowerCase(),
      langCode,
    });
    const now = Date.now();
    const cached = aiAssistCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      res.json({ ok: true, ...cached.payload, cached: true });
      return;
    }

    const ipKey = String(req.ip || req.socket.remoteAddress || 'unknown');
    const rateBucket = aiAssistRateMap.get(ipKey);
    if (rateBucket && rateBucket.resetAt > now && rateBucket.count >= 40) {
      res.status(429).json({ ok: false, error: 'Too many AI suggestions requested. Please wait a moment.' });
      return;
    }
    if (!rateBucket || rateBucket.resetAt <= now) {
      aiAssistRateMap.set(ipKey, { count: 1, resetAt: now + 60 * 1000 });
    } else {
      rateBucket.count += 1;
    }

    const categoryContext = customCategory
      ? `${category} (${customCategory})`
      : category;

    try {
      if (mode === 'suggest_titles') {
        const interaction = await geminiAiClient.interactions.create({
          model: 'gemini-3.5-flash-lite',
          system_instruction:
            'You assist Indian local shopkeepers, contractors, and employers posting blue-collar, retail, delivery, cleaning, trade, or office jobs. Output strictly valid JSON matching the requested schema.',
          input: `Suggest 6 concise, realistic, commonly hired Role Titles and 5 relevant practical skills for the work category "${categoryContext}".${
            city ? ` City: ${city}.` : ''
          } Write titles in ${langLabel}. Keep each title 2-5 words and ready to tap as a job title chip.`,
          generation_config: {
            thinking_level: 'minimal',
          },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                roleTitles: {
                  type: 'array',
                  items: { type: 'string' },
                },
                skillsHint: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              required: ['roleTitles', 'skillsHint'],
            },
          },
          store: false,
        });

        const rawText = String(interaction.output_text || '').trim();
        const parsed = JSON.parse(rawText) as {
          roleTitles?: unknown;
          skillsHint?: unknown;
        };
        const roleTitles = Array.isArray(parsed.roleTitles)
          ? parsed.roleTitles
              .map((t) => clipText(t, 80))
              .filter(Boolean)
              .slice(0, 6)
          : [];
        const skillsHint = Array.isArray(parsed.skillsHint)
          ? parsed.skillsHint
              .map((s) => clipText(s, 40))
              .filter(Boolean)
              .slice(0, 6)
          : [];

        if (roleTitles.length === 0) {
          res.status(502).json({ ok: false, error: 'AI returned no role suggestions.' });
          return;
        }

        const payload = { roleTitles, skillsHint };
        if (aiAssistCache.size > 200) {
          const oldest = aiAssistCache.keys().next().value;
          if (oldest) aiAssistCache.delete(oldest);
        }
        aiAssistCache.set(cacheKey, { payload, expiresAt: now + 5 * 60 * 1000 });
        res.json({ ok: true, ...payload });
        return;
      }

      const interaction = await geminiAiClient.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction:
          'You draft crisp, trustworthy, practical local job descriptions for Indian workers and shop owners. No hype, no placeholders like [Name], no markdown bullets. Output strictly valid JSON matching the requested schema.',
        input: `Write a clear 2-3 sentence work description (140-340 characters) in ${langLabel} for this local job posting:\n- Work Category: ${categoryContext}\n- Role Title: ${
          title || categoryContext
        }${shopName ? `\n- Shop/Business: ${shopName}` : ''}${
          city ? `\n- City: ${city}` : ''
        }${
          skills ? `\n- Skills noted: ${skills}` : ''
        }\nExplain day-to-day responsibilities, punctuality/handling expectations, and any practical requirements. Also suggest 3-5 comma-friendly skills.`,
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              description: { type: 'string' },
              skills: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['description', 'skills'],
          },
        },
        store: false,
      });

      const rawText = String(interaction.output_text || '').trim();
      const parsed = JSON.parse(rawText) as {
        description?: unknown;
        skills?: unknown;
      };
      const description = clipText(parsed.description, 1500);
      const suggestedSkills = Array.isArray(parsed.skills)
        ? parsed.skills
            .map((s) => clipText(s, 40))
            .filter(Boolean)
            .slice(0, 6)
        : [];

      if (!description) {
        res.status(502).json({ ok: false, error: 'AI returned an empty work description.' });
        return;
      }

      const payload = { description, skills: suggestedSkills };
      if (aiAssistCache.size > 200) {
        const oldest = aiAssistCache.keys().next().value;
        if (oldest) aiAssistCache.delete(oldest);
      }
      aiAssistCache.set(cacheKey, { payload, expiresAt: now + 5 * 60 * 1000 });
      res.json({ ok: true, ...payload });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate AI job assistance right now.';
      console.error('[AI Job Assist] Failed:', msg);
      res.status(502).json({
        ok: false,
        error: 'AI job assistant could not complete this request. You can type freely or retry.',
      });
    }
  });

  // ── 9. Structured JSON 404 Guard for Unmatched /api/* Routes ───────
  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, error: 'API endpoint not found.' });
  });

  const httpServer = http.createServer(app);

  let viteDevServer: { close: () => Promise<void> } | null = null;

  // ── Vite Middleware (Dev) or Static Production Dist ────────────────
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    // Disable Vite HMR WebSocket in proxy/middleware dev mode unless explicitly opted in
    const allowHmr = process.env.ENABLE_HMR === 'true' && process.env.DISABLE_HMR !== 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: allowHmr ? { server: httpServer } : false,
        ws: allowHmr ? undefined : false,
      },
      appType: 'spa',
    });
    viteDevServer = vite;
    if (!allowHmr) {
      // Serve a WebSocket-free Vite client shim so /@vite/client never opens failing ws:// / wss:// connections
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(`const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== "undefined") {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (typeof document === "undefined" || linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (typeof document === "undefined") return;
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== "." && url[0] !== "/")) return url;
  const pathname = url.replace(/[?#].*$/, "");
  const parsed = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (parsed.search ? "&" + parsed.search.slice(1) : "") + (parsed.hash || "");
}
export class ErrorOverlay {}
`);
      });
    }
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const staticOrigin = 'https://ais-pre-wmjqfsj6jk76pbta5rjuyc-560962398795.asia-southeast1.run.app';
    let cachedProdHtml: string | null = null;
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req, res) => {
      try {
        if (!cachedProdHtml) {
          cachedProdHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
        }
        const host = (req.header('x-forwarded-host') || req.header('host') || '').split(',')[0]?.trim();
        const proto = (req.header('x-forwarded-proto') || (req.secure ? 'https' : 'http')).split(',')[0]?.trim();
        const liveOrigin = host ? `${proto || 'https'}://${host}` : staticOrigin;
        const html = liveOrigin !== staticOrigin
          ? cachedProdHtml.split(staticOrigin).join(liveOrigin)
          : cachedProdHtml;
        res.type('text/html; charset=utf-8').send(html);
      } catch {
        res.sendFile(path.join(distDir, 'index.html'));
      }
    });
  }

  httpServer.on('error', (err) => {
    console.error('[Work Workers Server] Failed to listen:', err);
    process.exit(1);
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[Work Workers Server] Listening on http://0.0.0.0:${PORT} (${IS_PROD ? 'prod' : 'dev'})`);
  });

  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    const forceExit = setTimeout(() => process.exit(0), 1500);
    forceExit.unref();

    for (const timer of sseHeartbeats) clearInterval(timer);
    sseHeartbeats.clear();
    for (const clients of sseClients.values()) {
      for (const res of clients) {
        try {
          res.end();
        } catch {
          // Ignore closed streams
        }
      }
    }
    sseClients.clear();
    if (typeof httpServer.closeAllConnections === 'function') {
      httpServer.closeAllConnections();
    }
    void Promise.resolve(viteDevServer?.close()).catch(() => {}).finally(() => {
      httpServer.close(() => {
        clearTimeout(forceExit);
        process.exit(0);
      });
    });
  };

  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

void startServer();
