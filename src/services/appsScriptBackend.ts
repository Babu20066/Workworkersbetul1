import appsScriptCode from '../../apps-script/Code.gs?raw';
import {
  cleanupOneYearInactiveUsersInFirestore,
  deleteDriveMediaRecordFromFirestore,
  fetchFirestoreStorageStats,
  getCurrentFirebaseUser,
  getFirebaseBridgeConfig,
  hyperResetFirestoreAndRtdb,
  isFirebaseConfigured,
  listFirestoreCoAdmins,
  registerCoAdminInFirestore,
  saveAppAppearanceDefaultsToFirestore,
  saveCommerceConfigToFirestore,
  syncDriveMediaRecordToFirestore,
  updateCoAdminStatusInFirestore,
} from './firebaseService';
import {
  buildStorageBreakdownReport,
  findOneYearInactiveUsers,
  isAdminProtectedAccount,
} from '../utils/adminStorageAndReset';
import {
  SESSION_STORAGE_STARTED_KEY,
  isSessionExpired,
  isSessionExpiredError,
  isTransientTokenVerifyError,
} from '../utils/sessionPolicy';
import {
  ASSETS,
  BOOTSTRAP_ADMIN_EMAIL,
  DRIVE_CATEGORY_FOLDERS,
  type AccentTheme,
  type AdminStatus,
  type AppAppearanceDefaults,
  type AppConfigCategory,
  type AppConfigEntry,
  type AppConfigScope,
  type AppDpiScale,
  type AppNotification,
  type Application,
  type AuthUser,
  type BottomNavStyle,
  type CardStylePreset,
  type CollectionAccessPolicy,
  type Connection,
  type ContactVisibility,
  type CorePatchEntity,
  type CoverTheme,
  type DefaultMapView,
  type DefaultStartTab,
  type DeveloperApp,
  type DriveCleanupResult,
  type DriveFileCategory,
  type DriveFolderInfo,
  type DriveStorageStats,
  type DriveStoredFile,
  type DynamicCollectionMeta,
  type DynamicRecord,
  type HeaderStyle,
  type HyperResetResult,
  type IdDocType,
  type InactiveCleanupResult,
  type Job,
  type JobCategory,
  type JobWorkPhoto,
  type KycDocumentItem,
  type LanguageCode,
  type LayoutDensity,
  type NetworkIdentity,
  type PaymentMethod,
  type PaymentRequestPurpose,
  type PaymentVerificationRequest,
  type PayUnit,
  type PlatformCommerceConfig,
  type PrivateUser,
  type ProfileGalleryPhoto,
  type PublicProfile,
  type QualificationRecord,
  type ReferralCommissionRecord,
  type RegisteredAdmin,
  type Review,
  type SidebarStyle,
  type StorageBreakdownReport,
  type StorageCategoryBreakdown,
  type TextStylePreset,
  type ThemeMode,
  type Transaction,
  type UniversalAggregateQuery,
  type UniversalAggregateResult,
  type UniversalBatchOperation,
  type UniversalBatchResult,
  type UniversalEngineCapabilities,
  type UniversalWhereClause,
  type UserRole,
  type WageRange,
} from '../types';
import {
  BUILTIN_APP_DEFAULTS,
  loadLocalAppDefaults,
  normalizeAccentTheme,
  normalizeBottomNavStyle,
  normalizeCardStyle,
  normalizeDensity,
  normalizeDpi,
  normalizeHeaderStyle,
  normalizeMapView,
  normalizeSidebarStyle,
  normalizeStartTab,
  normalizeTextStyle,
  normalizeThemeMode,
  saveLocalAppDefaults,
} from '../utils/appearancePrefs';
import {
  calculateJobAcceptanceFee,
  checkEmployerJobPostAadhaar,
  checkJobApplicationEligibility,
  computeWalletMetrics,
  generatePermanentReferralCode,
  hasVerifiedAadhaarKyc,
  loadLocalCommerceConfig,
  mergeCommerceConfig,
  saveLocalCommerceConfig,
} from '../utils/commerceAndProfile';
import { buildWageRange, clipString, generateSafeId } from '../utils/geo';
import {
  computeCompletedJobPhotoExpiries,
  generateShiftCheckInPin,
  generateUniqueJobPasses,
  resolveEmployerPayoutPin,
  resolveShiftCheckInPin,
  resolveTwoWayJobPasses,
  validateScannedJobQr,
} from '../utils/marketplaceTrust';
import { compressImageToMaxKb, MAX_COMPRESSED_IMAGE_BYTES } from '../utils/mediaAndAudio';
import {
  validateEmailAddress,
  validateFullName,
  validateIndianPhone,
} from '../utils/validation';
import { dataUrlToJpegFile } from '../utils/faceValidation';
import type { ActiveIdManifest } from '../utils/localDataCache';
import {
  coerceRegistrationRole,
  coerceSelfProfileRole,
  computeSheetRoleMigrations,
  normalizeAccountRole,
  resolveAdminAssignedRole,
} from '../utils/accountRole';
import {
  MAX_NOTIFICATIONS_PER_USER,
  pruneAllUsersNotifications,
  pruneNotificationsForUser,
  sortNotificationsForDisplay,
} from '../utils/notifications';

export const APPS_SCRIPT_CODE = appsScriptCode;

const APPS_SCRIPT_URL_KEY = 'rozgarmap_apps_script_url_v1';
const DISCONNECTED_SENTINEL = '__DISCONNECTED__';
const LOCAL_DB_KEY = 'rozgarmap_local_backend_v1';
export const DEFAULT_APPS_SCRIPT_URL = '';
const ENV_DEFAULT_URL = (
  (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_APPS_SCRIPT_URL || ''
).trim();

const RESERVED_SYSTEM_SHEETS = new Set([
  'Users',
  'Sessions',
  'Transactions',
  'Notifications',
  'Connections',
  'App_Config',
  'Admins',
]);

// Durable client session store (localStorage + IndexedDB mirror + HttpOnly server cookie fallback)
// Stores only opaque session token & non-sensitive display snapshot — never raw passwords or full 12-digit Aadhaar.
const DURABLE_SESSION_KEY = 'rozgarmap_session_v1';
const DURABLE_IDB_DB = 'rozgarmap_auth_store';
const DURABLE_IDB_STORE = 'session';
const DURABLE_IDB_RECORD_KEY = 'active';

export interface CachedAuthSession {
  token: string;
  uid: string;
  rememberLoginInfo?: boolean;
  user: AuthUser | null;
  publicProfile: PublicProfile | null;
  privateUser: PrivateUser | null;
  sessionStartedAt?: string;
  updatedAt: string;
}

let sessionExpiredHandler: (() => void) | null = null;
let lastSessionExpiredNotifyMs = 0;

export function setSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpiredHandler = handler;
}

export function markSessionStartedNow(): string {
  const iso = new Date().toISOString();
  try {
    localStorage.setItem(SESSION_STORAGE_STARTED_KEY, iso);
  } catch {
    // Ignore storage errors
  }
  return iso;
}

export function getSessionStartedAt(): string | null {
  try {
    const stored = localStorage.getItem(SESSION_STORAGE_STARTED_KEY);
    if (stored) return stored;
    const snap = getCachedAuthSessionSnapshot();
    if (snap?.sessionStartedAt) return snap.sessionStartedAt;
    if (snap?.updatedAt) return snap.updatedAt;
  } catch {
    // Ignore
  }
  return null;
}

export function clearSessionStartedAt(): void {
  try {
    localStorage.removeItem(SESSION_STORAGE_STARTED_KEY);
  } catch {
    // Ignore
  }
}

export function notifySessionExpiredOnce(): void {
  const now = Date.now();
  if (now - lastSessionExpiredNotifyMs < 5000) return;
  lastSessionExpiredNotifyMs = now;
  try {
    sessionExpiredHandler?.();
  } catch {
    // Never crash callers on auto-logout callback
  }
}

let memorySessionToken: string | null = (() => {
  try {
    const raw = localStorage.getItem(DURABLE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedAuthSession>;
    return typeof parsed?.token === 'string' && parsed.token ? parsed.token : null;
  } catch {
    return null;
  }
})();
let memoryControllerToken: string | null = null;
let inFlightBootstrap: Promise<BootstrapPayload> | null = null;
let lastActivityPingAtMs = 0;

const REMEMBERED_EMAIL_KEY = 'rozgarmap_remembered_email_v1';

export function getRememberedLoginEmail(): string {
  try {
    return (localStorage.getItem(REMEMBERED_EMAIL_KEY) || '').trim().toLowerCase();
  } catch {
    return '';
  }
}

export function setRememberedLoginEmail(email: string, remember: boolean): void {
  try {
    if (remember && email.trim()) {
      localStorage.setItem(REMEMBERED_EMAIL_KEY, email.trim().toLowerCase());
    } else {
      localStorage.removeItem(REMEMBERED_EMAIL_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function sanitizePrivateUserForCache(priv: PrivateUser | null): PrivateUser | null {
  if (!priv) return null;
  return { ...priv };
}

export function getCachedAuthSessionSnapshot(): CachedAuthSession | null {
  try {
    const raw = localStorage.getItem(DURABLE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedAuthSession>;
    if (!parsed || typeof parsed.token !== 'string' || !parsed.token || typeof parsed.uid !== 'string' || !parsed.uid) {
      return null;
    }
    const startedRef = parsed.sessionStartedAt || parsed.updatedAt || '';
    if (startedRef && isSessionExpired(startedRef)) {
      return null;
    }
    return {
      token: parsed.token,
      uid: parsed.uid,
      rememberLoginInfo: parsed.rememberLoginInfo,
      user: parsed.user || null,
      publicProfile: parsed.publicProfile || null,
      privateUser: parsed.privateUser || null,
      sessionStartedAt: parsed.sessionStartedAt || parsed.updatedAt || new Date().toISOString(),
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function openAuthIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DURABLE_IDB_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DURABLE_IDB_STORE)) {
          db.createObjectStore(DURABLE_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeAuthIdb(session: CachedAuthSession | null): Promise<void> {
  const db = await openAuthIdb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(DURABLE_IDB_STORE, 'readwrite');
      const store = tx.objectStore(DURABLE_IDB_STORE);
      if (session) store.put(session, DURABLE_IDB_RECORD_KEY);
      else store.delete(DURABLE_IDB_RECORD_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

async function readAuthIdb(): Promise<CachedAuthSession | null> {
  const db = await openAuthIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(DURABLE_IDB_STORE, 'readonly');
      const store = tx.objectStore(DURABLE_IDB_STORE);
      const req = store.get(DURABLE_IDB_RECORD_KEY);
      req.onsuccess = () => {
        db.close();
        const val = req.result as CachedAuthSession | undefined;
        if (val && typeof val.token === 'string' && val.token && typeof val.uid === 'string' && val.uid) {
          resolve(val);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function persistDurableAuthSession(params: {
  token: string;
  uid: string;
  user: AuthUser | null;
  publicProfile: PublicProfile | null;
  privateUser: PrivateUser | null;
}): Promise<void> {
  const startedAt = markSessionStartedNow();
  const snapshot: CachedAuthSession = {
    token: params.token,
    uid: params.uid,
    user: params.user,
    publicProfile: params.publicProfile,
    privateUser: sanitizePrivateUserForCache(params.privateUser),
    sessionStartedAt: startedAt,
    updatedAt: startedAt,
  };
  memorySessionToken = params.token;
  try {
    localStorage.setItem(DURABLE_SESSION_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors — IndexedDB & server cookie still persist
  }
  await Promise.all([
    writeAuthIdb(snapshot),
    persistServerSessionCookie(params.token, params.uid),
  ]);
}

export function syncAuthSessionSnapshot(params: {
  user: AuthUser | null;
  publicProfile: PublicProfile | null;
  privateUser: PrivateUser | null;
}): void {
  const existing = getCachedAuthSessionSnapshot();
  const token = memorySessionToken || existing?.token;
  if (!token || !params.user?.uid) return;
  const snapshot: CachedAuthSession = {
    token,
    uid: params.user.uid,
    user: params.user,
    publicProfile: params.publicProfile,
    privateUser: sanitizePrivateUserForCache(params.privateUser),
    sessionStartedAt: existing?.sessionStartedAt || getSessionStartedAt() || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(DURABLE_SESSION_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore quota errors
  }
  void writeAuthIdb(snapshot);
}

async function clearDurableAuthSession(): Promise<void> {
  memorySessionToken = null;
  clearSessionStartedAt();
  try {
    localStorage.removeItem(DURABLE_SESSION_KEY);
  } catch {
    // Ignore
  }
  await Promise.all([writeAuthIdb(null), clearServerSessionCookie()]);
}

async function persistServerSessionCookie(token: string, uid: string): Promise<void> {
  if (!token || !uid || typeof fetch === 'undefined') return;
  try {
    await fetch('/api/auth/session', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ token, uid }),
    });
  } catch {
    // Silent fallback when running without Node backend (e.g., static preview)
  }
}

async function clearServerSessionCookie(): Promise<void> {
  if (typeof fetch === 'undefined') return;
  try {
    await fetch('/api/auth/session', {
      method: 'DELETE',
      credentials: 'include',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
      },
    });
  } catch {
    // Silent fallback
  }
}

async function restoreServerSessionCookie(): Promise<{ token: string; uid: string } | null> {
  if (typeof fetch === 'undefined') return null;
  try {
    const res = await fetch('/api/auth/session', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      authenticated?: boolean;
      token?: string;
      uid?: string;
    };
    if (data && data.authenticated && typeof data.token === 'string' && typeof data.uid === 'string') {
      return { token: data.token, uid: data.uid };
    }
  } catch {
    // Silent fallback
  }
  return null;
}

export function getSessionToken(): string | null {
  return memorySessionToken;
}

export function setSessionToken(token: string | null) {
  memorySessionToken = token;
}

export function isLiveAppsScriptSession(): boolean {
  if (!getAppsScriptUrl()) return false;
  if (memorySessionToken && !memorySessionToken.startsWith('local_')) return true;
  return Boolean(getCurrentFirebaseUser());
}

let hasWarnedGoogleAuthBridge = false;
export function isGoogleAuthBridgePendingError(err: unknown): boolean {
  if (memorySessionToken && !memorySessionToken.startsWith('local_')) return false;
  if (!getCurrentFirebaseUser()) return false;
  const msg = err instanceof Error ? err.message : String(err || '');
  return /Unauthorized: please sign in again|FIREBASE_API_KEY|Google sign-in token/i.test(msg);
}

function warnGoogleAuthBridgePending(err: unknown) {
  if (hasWarnedGoogleAuthBridge) return;
  hasWarnedGoogleAuthBridge = true;
  const msg = err instanceof Error ? err.message : String(err || '');
  console.warn(
    '[AppsScript] Google Sign-In bridge awaiting Code.gs redeploy or FIREBASE_API_KEY Script Property; using Firestore/local fallback:',
    msg
  );
}

export function isLocalFallbackWithRemoteSheet(): boolean {
  return Boolean(getAppsScriptUrl() && memorySessionToken && memorySessionToken.startsWith('local_'));
}

const LOCAL_FALLBACK_ADMIN_ACTION_ERROR =
  'Your live Google Sheet is connected, but Prime Super Admin signed in using local fallback mode because the deployed Apps Script is an older version. Deploy Universal Engine v2 Code.gs from Settings → Server & Storage once, then Sign Out & Sign In again to save live cloud Admin actions.';

export function getControllerToken(): string | null {
  return memoryControllerToken;
}

export function setControllerToken(token: string | null) {
  memoryControllerToken = token;
}

export function lockAppController() {
  memoryControllerToken = null;
}

export function isValidAppsScriptUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:') return false;
    return (
      u.hostname === 'script.google.com' ||
      u.hostname === 'script.googleusercontent.com'
    );
  } catch {
    return false;
  }
}

export function getAppsScriptUrl(): string {
  try {
    const saved = (localStorage.getItem(APPS_SCRIPT_URL_KEY) || '').trim();
    if (saved === DISCONNECTED_SENTINEL) return '';
    if (saved && isValidAppsScriptUrl(saved)) return saved;
  } catch {
    // Ignore storage read errors
  }
  if (isValidAppsScriptUrl(ENV_DEFAULT_URL)) return ENV_DEFAULT_URL;
  return isValidAppsScriptUrl(DEFAULT_APPS_SCRIPT_URL) ? DEFAULT_APPS_SCRIPT_URL : '';
}

export function saveAppsScriptUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) {
    try {
      localStorage.setItem(APPS_SCRIPT_URL_KEY, DISCONNECTED_SENTINEL);
    } catch {
      // Ignore
    }
    return '';
  }
  if (!isValidAppsScriptUrl(trimmed)) {
    throw new Error(
      'Please enter a valid Google Apps Script Web App URL starting with https://script.google.com/macros/s/...'
    );
  }
  try {
    localStorage.setItem(APPS_SCRIPT_URL_KEY, trimmed);
  } catch {
    // Ignore
  }
  return trimmed;
}

export function isSafeHttpUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getDriveImageSrc(fileId: string): string {
  const safeId = fileId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `https://lh3.googleusercontent.com/d/${safeId}=w800`;
}

export interface BootstrapPayload {
  unchanged?: boolean;
  deltaMode?: boolean;
  activeIds?: ActiveIdManifest;
  dataVersion?: string;
  spreadsheetId: string | null;
  spreadsheetUrl: string | null;
  folderId: string | null;
  folderUrl: string | null;
  publicJobs: Job[];
  publicProfiles: PublicProfile[];
  reviews: Review[];
  publicConfig: Record<string, string>;
  developerApps: DeveloperApp[];
  user: AuthUser | null;
  myPublicProfile: PublicProfile | null;
  myPrivateUser: PrivateUser | null;
  employerJobs: Job[];
  applications: Application[];
  transactions: Transaction[];
  notifications: AppNotification[];
  connections: Connection[];
  driveFiles: DriveStoredFile[];
  paymentRequests: PaymentVerificationRequest[];
  adminPaymentRequests: PaymentVerificationRequest[];
  referralCommissions: ReferralCommissionRecord[];
  adminReferralCommissions: ReferralCommissionRecord[];
  adminUsers: PrivateUser[];
  adminAllJobs: Job[];
  adminTransactions: Transaction[];
  syncedAt: string;
}

// ==================== APPS SCRIPT TRANSPORT WITH RETRY QUEUE ====================

const MAX_RETRIES = 4;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getBackoffDelayMs(attempt: number): number {
  const base = Math.min(4000, 350 * Math.pow(2, attempt));
  const jitter = Math.floor(Math.random() * 250);
  return base + jitter;
}

async function callAppsScript<
  T extends { ok: boolean; error?: string; retryable?: boolean; code?: string; sessionExpired?: boolean }
>(
  action: string,
  payload: Record<string, unknown> = {},
  urlOverride?: string
): Promise<T> {
  const url = (urlOverride || getAppsScriptUrl()).trim();
  if (!isValidAppsScriptUrl(url)) {
    throw new Error('Google Apps Script Web App URL is not configured.');
  }

  let lastError: Error | null = null;
  let firebaseIdToken = '';
  let didForceRefreshToken = false;
  const fbUser = getCurrentFirebaseUser();
  if (fbUser) {
    try {
      firebaseIdToken = await fbUser.getIdToken();
    } catch {
      firebaseIdToken = '';
    }
  }

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      // Use text/plain to avoid CORS preflight failures on Google Apps Script Web Apps
      const res = await fetch(url, {
        method: 'POST',
        redirect: 'follow',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: JSON.stringify({
          action,
          token: memorySessionToken || '',
          ...(firebaseIdToken ? { firebaseIdToken } : {}),
          controllerToken: memoryControllerToken || '',
          payload,
        }),
      });

      if (!res.ok) {
        if ((res.status === 429 || res.status >= 500) && attempt < MAX_RETRIES) {
          await sleep(getBackoffDelayMs(attempt));
          continue;
        }
        throw new Error(
          `Apps Script HTTP error (${res.status}). Check your deployment access ("Anyone").`
        );
      }

      const text = await res.text();
      let data: T;
      try {
        data = JSON.parse(text) as T;
      } catch {
        throw new Error(
          'Apps Script returned HTML instead of JSON. Make sure Web App is deployed as "Execute as: Me" and "Who has access: Anyone".'
        );
      }

      if (!data.ok) {
        const isExpired =
          Boolean(data.sessionExpired) ||
          isSessionExpiredError(data.error, data.code);
        const isTransientTokenErr = isTransientTokenVerifyError(data.error);

        // If a Google/Firebase ID token expired or verification failed transiently,
        // force-refresh the token once transparently and retry immediately.
        if (
          (isExpired || isTransientTokenErr) &&
          fbUser &&
          !didForceRefreshToken &&
          action !== 'health'
        ) {
          didForceRefreshToken = true;
          try {
            firebaseIdToken = await fbUser.getIdToken(true);
            if (isTransientTokenErr) {
              await sleep(350);
            }
            continue;
          } catch {
            // Fall through to auto-logout / error handling below
          }
        }

        // Strict 1-week session expiration or unrecoverable expired token -> auto logout
        if (isExpired && action !== 'auth_check' && action !== 'health') {
          const startedAt = getSessionStartedAt();
          if (startedAt && isSessionExpired(startedAt)) {
            notifySessionExpiredOnce();
          } else if (String(data.code || '').toUpperCase() === 'SESSION_EXPIRED' && !fbUser) {
            notifySessionExpiredOnce();
          }
        }

        if (data.retryable && attempt < MAX_RETRIES) {
          await sleep(getBackoffDelayMs(attempt));
          continue;
        }
        throw new Error(data.error || 'Apps Script request failed.');
      }

      return data;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      const isNetworkFailure =
        err instanceof TypeError || /network|failed to fetch|timeout|busy/i.test(lastError.message);
      if (isNetworkFailure && attempt < MAX_RETRIES) {
        await sleep(getBackoffDelayMs(attempt));
        continue;
      }
      throw lastError;
    }
  }

  throw lastError || new Error('Apps Script server is temporarily busy. Please try again.');
}

export async function sendAppsScriptEmailNotification(params: {
  recipientUid: string;
  to?: string;
  subject: string;
  text: string;
  html: string;
  eventKey?: string;
}): Promise<boolean> {
  if (!getAppsScriptUrl()) return false;
  try {
    const res = await callAppsScript<{ ok: boolean; sent?: boolean }>(
      'send_notification_email',
      {
        recipientUid: params.recipientUid,
        ...(params.to ? { to: params.to } : {}),
        subject: params.subject,
        text: params.text,
        html: params.html,
        ...(params.eventKey ? { eventKey: params.eventKey } : {}),
      }
    );
    return Boolean(res.ok && res.sent);
  } catch {
    return false;
  }
}

export async function testAppsScriptConnection(urlOverride?: string): Promise<{
  status: string;
  spreadsheetId: string;
  spreadsheetUrl: string;
  folderId: string;
  folderUrl: string;
  serverTime: string;
}> {
  const data = await callAppsScript<{
    ok: boolean;
    error?: string;
    status: string;
    spreadsheetId: string;
    spreadsheetUrl: string;
    folderId: string;
    folderUrl: string;
    serverTime: string;
  }>('health', {}, urlOverride);
  return {
    status: data.status,
    spreadsheetId: data.spreadsheetId,
    spreadsheetUrl: data.spreadsheetUrl,
    folderId: data.folderId,
    folderUrl: data.folderUrl,
    serverTime: data.serverTime,
  };
}

// ==================== LOCAL PREVIEW STORE (WHEN APPS SCRIPT URL NOT YET SET) ====================

interface LocalUserRecord {
  uid: string;
  email: string;
  passwordHash: string;
  salt: string;
  aadhaarHash?: string;
  publicProfile: PublicProfile;
  privateUser: PrivateUser;
}

interface LocalCustomSheet {
  headers: string[];
  rows: DynamicRecord[];
  policy?: CollectionAccessPolicy;
  description?: string;
  updatedAt?: string;
}

interface LocalDb {
  users: LocalUserRecord[];
  jobs: Job[];
  applications: Application[];
  transactions: Transaction[];
  reviews: Review[];
  notifications: AppNotification[];
  connections: Connection[];
  driveFiles: DriveStoredFile[];
  customFolders: DriveFolderInfo[];
  customCollections: Record<string, LocalCustomSheet>;
  appConfig: AppConfigEntry[];
  admins: RegisteredAdmin[];
  developerApps: DeveloperApp[];
  paymentRequests: PaymentVerificationRequest[];
  referralCommissions: ReferralCommissionRecord[];
  dataVersion: number;
}

// Keep server_private secrets & local controller PIN hash strictly in memory during Local Preview mode
const localPrivateConfigValues = new Map<string, string>();
let localControllerPinSalt = '';
let localControllerPinHash = '';
const ENV_LOCAL_CONTROLLER_PIN = (
  (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_CONTROLLER_PIN || ''
).trim();

function isBootstrapAdminEmail(email?: string | null): boolean {
  const boot = BOOTSTRAP_ADMIN_EMAIL.trim().toLowerCase();
  const target = String(email || '').trim().toLowerCase();
  return Boolean(boot && target && target === boot);
}

function maskSecretClient(raw: string): string {
  if (!raw) return '';
  if (raw.length <= 4) return '••••';
  return '••••••••' + raw.slice(-4);
}

function buildLocalPublicConfigMap(entries: AppConfigEntry[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const e of entries) {
    if (e.isActive && e.scope === 'public_client' && e.value) {
      map[e.key] = e.value;
    }
  }
  return map;
}

function defaultFolders(): DriveFolderInfo[] {
  return Object.values(DRIVE_CATEGORY_FOLDERS).map((name) => ({
    id: `local_fld_${name}`,
    name,
    url: '',
    fileCount: 0,
  }));
}

function loadLocalDb(): LocalDb {
  const empty: LocalDb = {
    users: [],
    jobs: [],
    applications: [],
    transactions: [],
    reviews: [],
    notifications: [],
    connections: [],
    driveFiles: [],
    customFolders: defaultFolders(),
    customCollections: {
      Daily_Attendance: {
        headers: ['id', 'ownerUid', 'createdAt', 'updatedAt', 'workerName', 'shiftDate', 'status', 'notes'],
        rows: [],
      },
    },
    appConfig: [],
    admins: [],
    developerApps: [],
    paymentRequests: [],
    referralCommissions: [],
    dataVersion: 1,
  };
  try {
    const raw = localStorage.getItem(LOCAL_DB_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<LocalDb>;
    const admins = Array.isArray(parsed.admins) ? parsed.admins : [];
    const activeAdminEmails = new Set<string>(
      admins
        .filter((a) => a && a.email && a.status === 'active')
        .map((a) => a.email.trim().toLowerCase())
    );
    const rawUsers = Array.isArray(parsed.users) ? parsed.users : [];
    let rolesMigrated = false;
    const users = rawUsers.map((rec) => {
      if (!rec || !rec.publicProfile || !rec.privateUser) return rec;
      const email = String(rec.email || rec.privateUser.email || '').trim().toLowerCase();
      const isPrime = isBootstrapAdminEmail(email);
      const isAdm = isPrime || activeAdminEmails.has(email) || Boolean(rec.privateUser.isAdmin || rec.publicProfile.isAdmin);
      const expectedRole = normalizeAccountRole(rec.publicProfile.role ?? rec.privateUser.role, {
        isAdmin: isAdm,
        isPrimeAdmin: isPrime,
        email,
        primeAdminEmail: BOOTSTRAP_ADMIN_EMAIL,
      });
      if (rec.publicProfile.role !== expectedRole || rec.privateUser.role !== expectedRole) {
        rolesMigrated = true;
        return {
          ...rec,
          publicProfile: { ...rec.publicProfile, role: expectedRole },
          privateUser: { ...rec.privateUser, role: expectedRole },
        };
      }
      return rec;
    });
    const normalized: LocalDb = {
      users,
      jobs: Array.isArray(parsed.jobs) ? parsed.jobs : [],
      applications: Array.isArray(parsed.applications) ? parsed.applications : [],
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      connections: Array.isArray(parsed.connections) ? parsed.connections : [],
      driveFiles: Array.isArray(parsed.driveFiles) ? parsed.driveFiles : [],
      customFolders:
        Array.isArray(parsed.customFolders) && parsed.customFolders.length > 0
          ? parsed.customFolders
          : defaultFolders(),
      customCollections:
        parsed.customCollections && typeof parsed.customCollections === 'object'
          ? parsed.customCollections
          : empty.customCollections,
      appConfig: Array.isArray(parsed.appConfig) ? parsed.appConfig : [],
      admins,
      developerApps: Array.isArray(parsed.developerApps) ? parsed.developerApps : [],
      paymentRequests: Array.isArray(parsed.paymentRequests) ? parsed.paymentRequests : [],
      referralCommissions: Array.isArray(parsed.referralCommissions) ? parsed.referralCommissions : [],
      dataVersion: typeof parsed.dataVersion === 'number' ? parsed.dataVersion : 1,
    };
    if (rolesMigrated) {
      try {
        localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(normalized));
      } catch {
        // Ignore quota errors
      }
    }
    return normalized;
  } catch {
    return empty;
  }
}

function saveLocalDb(db: LocalDb) {
  db.dataVersion = (db.dataVersion || 1) + 1;
  if (Array.isArray(db.notifications)) {
    db.notifications = pruneAllUsersNotifications(db.notifications, MAX_NOTIFICATIONS_PER_USER);
  }
  try {
    localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota errors
  }
}

async function sha256ClientHex(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

let localCurrentUid: string | null = (() => {
  if (memorySessionToken && memorySessionToken.startsWith('local_')) {
    return memorySessionToken.slice(6) || null;
  }
  const snap = getCachedAuthSessionSnapshot();
  if (snap?.token?.startsWith('local_') && snap.uid) {
    return snap.uid;
  }
  return null;
})();

function buildLocalAuthUser(rec: LocalUserRecord): AuthUser {
  const email = rec.email.toLowerCase();
  const db = loadLocalDb();
  const isPrime = isBootstrapAdminEmail(email);
  const isRegisteredAdmin = db.admins.some(
    (a) => a.email.toLowerCase() === email && a.status === 'active'
  );
  return {
    uid: rec.uid,
    email,
    displayName: rec.publicProfile.displayName,
    photoURL: rec.publicProfile.avatarUrl || null,
    isAdmin: isPrime || isRegisteredAdmin,
    isPrimeAdmin: isPrime,
  };
}

function sanitizeSheetNameClient(raw: string): string {
  const clean = raw
    .trim()
    .replace(/[^a-zA-Z0-9_ ]+/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 40);
  if (clean.length < 2) {
    throw new Error('Sheet name must be at least 2 letters or numbers.');
  }
  if (RESERVED_SYSTEM_SHEETS.has(clean)) {
    throw new Error(`"${clean}" is a protected system table. Choose a custom sheet name.`);
  }
  return clean;
}

function sanitizeColumnNameClient(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

function sanitizeFolderNameClient(raw: string): string {
  return (
    raw
      .trim()
      .replace(/[\\/:*?"<>|]+/g, '_')
      .replace(/\s+/g, '_')
      .slice(0, 60) || 'General'
  );
}

// ==================== UNIFIED AUTH API ====================

export async function signUpSimple(params: {
  displayName: string;
  email: string;
  password: string;
  role?: UserRole;
  networkIdentity?: NetworkIdentity;
  phone?: string;
  city?: string;
  fullAddress?: string;
  skills?: string[];
  businessName?: string;
  avatarUrl?: string;
  passportFile?: File;
  referredByCode?: string;
}): Promise<{
  user: AuthUser;
  publicProfile: PublicProfile;
  privateUser: PrivateUser;
  mode: 'apps_script' | 'local';
}> {
  const nameCheck = validateFullName(params.displayName);
  if (!nameCheck.valid) throw new Error(nameCheck.error || 'Enter a valid full name.');

  const emailCheck = validateEmailAddress(params.email);
  if (!emailCheck.valid) throw new Error(emailCheck.error || 'Enter a valid email address.');

  const phoneCheck = validateIndianPhone(params.phone || '');
  if (!phoneCheck.valid) {
    throw new Error(phoneCheck.error || 'Enter a valid 10-digit Indian mobile number.');
  }

  if (params.password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }

  const rawAvatar = typeof params.avatarUrl === 'string' ? params.avatarUrl.trim() : '';
  // Google Sheets single-cell cap is 50,000 chars: clamp inline portrait safely under 48,000 chars
  const sanitizedAvatar =
    rawAvatar && rawAvatar.length <= 48000 && (rawAvatar.startsWith('data:image/') || /^https?:\/\//i.test(rawAvatar))
      ? rawAvatar
      : '';
  const cleanReferredByCode = String(params.referredByCode || '')
    .trim()
    .toUpperCase()
    .slice(0, 32);

  const allowedIdentities: NetworkIdentity[] = [
    'worker',
    'employee',
    'shop_owner',
    'contractor',
    'freelancer',
  ];
  const cleanIdentity: NetworkIdentity =
    params.networkIdentity && allowedIdentities.includes(params.networkIdentity)
      ? params.networkIdentity
      : 'worker';
  const cleanAddress = clipString(params.fullAddress || '', 240);
  const cleanBusinessName = clipString(params.businessName || '', 120);
  const cleanSkills = Array.isArray(params.skills)
    ? params.skills
        .map((s) => clipString(String(s || ''), 40))
        .filter(Boolean)
        .slice(0, 12)
    : [];

  const sanitizedParams = {
    displayName: nameCheck.cleaned,
    email: emailCheck.normalized,
    password: params.password,
    role: coerceRegistrationRole(params.role),
    networkIdentity: cleanIdentity,
    city: params.city,
    fullAddress: cleanAddress || undefined,
    skills: cleanSkills.length > 0 ? cleanSkills : undefined,
    businessName: cleanBusinessName || undefined,
    phone: phoneCheck.formatted,
    avatarUrl: sanitizedAvatar || undefined,
    referredByCode: cleanReferredByCode || undefined,
  };

  if (getAppsScriptUrl()) {
    const res = await callAppsScript<{
      ok: boolean;
      error?: string;
      token: string;
      user: AuthUser;
      publicProfile: PublicProfile;
      privateUser: PrivateUser;
    }>('auth_signup', sanitizedParams);
    setSessionToken(res.token);
    const permanentCode =
      res.publicProfile.referralCode ||
      generatePermanentReferralCode(res.publicProfile.displayName, res.publicProfile.uid);
    const resolvedAvatar =
      (res.publicProfile.avatarUrl && res.publicProfile.avatarUrl.trim()) ||
      sanitizedAvatar ||
      ASSETS.workerAvatar;

    // Upload high-res 3:4 portrait backup into Drive Profile_Photos without overwriting safe inline avatarUrl
    const driveBackupFile =
      params.passportFile ||
      (sanitizedAvatar.startsWith('data:image/')
        ? dataUrlToJpegFile(sanitizedAvatar, `passport_${res.user.uid}.jpg`)
        : null);
    if (driveBackupFile) {
      try {
        await uploadDriveFileViaScript({
          file: driveBackupFile,
          category: 'profile_photo',
          setAsAvatar: false,
        });
      } catch {
        // Non-fatal Drive backup: inline Sheet avatarUrl already keeps DP intact
      }
    }

    // Repair Sheet avatarUrl if remote response omitted it despite sending sanitizedAvatar
    if (!res.publicProfile.avatarUrl && sanitizedAvatar) {
      void updateUserProfile(res.user.uid, { avatarUrl: sanitizedAvatar }).catch(() => {});
    }

    const mergedUser: AuthUser = {
      ...res.user,
      photoURL: res.user.photoURL || resolvedAvatar,
    };
    const mergedPublic: PublicProfile = {
      ...res.publicProfile,
      role: 'user',
      networkIdentity: res.publicProfile.networkIdentity || cleanIdentity,
      skills:
        Array.isArray(res.publicProfile.skills) && res.publicProfile.skills.length > 0
          ? res.publicProfile.skills
          : cleanSkills,
      businessName: res.publicProfile.businessName || cleanBusinessName,
      avatarUrl: resolvedAvatar,
      referralCode: permanentCode,
    };
    const mergedPrivate: PrivateUser = {
      ...res.privateUser,
      role: 'user',
      networkIdentity: res.privateUser.networkIdentity || cleanIdentity,
      fullAddress: res.privateUser.fullAddress || cleanAddress,
      referredByCode: res.privateUser.referredByCode || cleanReferredByCode || undefined,
    };

    await persistDurableAuthSession({
      token: res.token,
      uid: mergedUser.uid,
      user: mergedUser,
      publicProfile: mergedPublic,
      privateUser: mergedPrivate,
    });
    return {
      user: mergedUser,
      publicProfile: mergedPublic,
      privateUser: mergedPrivate,
      mode: 'apps_script',
    };
  }

  const email = sanitizedParams.email;
  const db = loadLocalDb();
  if (db.users.some((u) => u.email.toLowerCase() === email)) {
    throw new Error('An account with this email already exists. Please sign in.');
  }

  const uid = generateSafeId('usr');
  const salt = generateSafeId('slt');
  const passwordHash = await sha256ClientHex(`${salt}:${params.password}`);
  const now = new Date().toISOString();

  // Generate permanent unique referral code
  let referralCode = generatePermanentReferralCode(sanitizedParams.displayName, uid);
  let suffixAttempt = 1;
  while (db.users.some((u) => (u.publicProfile.referralCode || '').toUpperCase() === referralCode)) {
    referralCode = generatePermanentReferralCode(`${sanitizedParams.displayName}${suffixAttempt}`, `${uid}_${suffixAttempt}`);
    suffixAttempt += 1;
  }

  // Resolve referring member (if referredByCode matches another member's permanent code)
  const referrerRecord = cleanReferredByCode
    ? db.users.find(
        (u) => (u.publicProfile.referralCode || '').trim().toUpperCase() === cleanReferredByCode
      )
    : undefined;

  const publicProfile: PublicProfile = {
    uid,
    displayName: clipString(sanitizedParams.displayName, 80),
    publicDisplayName: clipString(sanitizedParams.displayName, 80),
    businessName: cleanBusinessName,
    role: 'user',
    networkIdentity: cleanIdentity,
    city: clipString(params.city || 'Betul, Madhya Pradesh', 80),
    skills: cleanSkills,
    bio: '',
    avatarUrl: sanitizedAvatar || ASSETS.workerAvatar,
    coverTheme: 'saffron',
    websiteUrl: '',
    instagramHandle: '',
    instagramUrl: '',
    socialWhatsApp: '',
    socialLinkedIn: '',
    socialInstagram: '',
    profilePhotos: [],
    qualifications: [],
    referralCode,
    referredByUid: referrerRecord?.uid || undefined,
    subscriptionStatus: 'none',
    availableForWork: true,
    verificationStatus: 'unverified',
    accountStatus: 'active',
    isPublic: true,
    ratingAvg: 0,
    ratingCount: 0,
    completedJobs: 0,
    lastLoginAt: now,
    createdAt: now,
    updatedAt: now,
  };

  const privateUser: PrivateUser = {
    uid,
    email,
    role: 'user',
    networkIdentity: cleanIdentity,
    phone: clipString(params.phone || '', 24),
    fullAddress: cleanAddress,
    upiId: '',
    referredByCode: cleanReferredByCode || undefined,
    referredByUid: referrerRecord?.uid || undefined,
    idType: 'none',
    idLastFour: '',
    businessRegNote: '',
    verificationNote: '',
    verificationStatus: 'unverified',
    accountStatus: 'active',
    language: 'en',
    pushEnabled: false,
    lastLoginAt: now,
    createdAt: now,
    updatedAt: now,
  };

  const record: LocalUserRecord = { uid, email, passwordHash, salt, publicProfile, privateUser };
  db.users.push(record);
  if (referrerRecord) {
    db.notifications.unshift({
      id: generateSafeId('ntf'),
      recipientUid: referrerRecord.uid,
      senderUid: uid,
      type: 'system',
      title: 'New member joined using your Referral Code!',
      message: `${publicProfile.displayName} registered with your referral code ${referralCode ? cleanReferredByCode : ''}. When they buy a Pro subscription, your commission will be credited to your wallet automatically.`,
      read: false,
      targetView: 'subscriptions',
      createdAt: now,
    });
  }
  saveLocalDb(db);
  localCurrentUid = uid;
  const localToken = `local_${uid}`;
  const authUser = buildLocalAuthUser(record);
  await persistDurableAuthSession({
    token: localToken,
    uid,
    user: authUser,
    publicProfile,
    privateUser,
  });

  return {
    user: authUser,
    publicProfile,
    privateUser,
    mode: 'local',
  };
}

function sanitizePrivateUserForViewer(
  user: PrivateUser | null | undefined,
  viewerIsAdmin: boolean
): PrivateUser | null {
  if (!user) return null;
  if (viewerIsAdmin) return user;
  const safeDocs = Array.isArray(user.kycDocuments)
    ? user.kycDocuments.map((doc) => {
        if (!doc) return doc;
        const { frontUrl: _fu, backUrl: _bu, frontFileId: _ff, backFileId: _bf, ...rest } = doc;
        return rest;
      })
    : undefined;
  return {
    ...user,
    aadhaarFrontFileId: undefined,
    aadhaarFrontUrl: undefined,
    aadhaarBackFileId: undefined,
    aadhaarBackUrl: undefined,
    kycDocuments: safeDocs,
  };
}

async function verifyPrimeAdminOnServer(email: string, password: string): Promise<boolean> {
  if (typeof fetch === 'undefined') return false;
  try {
    const resp = await fetch('/api/auth/prime-admin-verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ email, password }),
    });
    if (!resp.ok) return false;
    const data = (await resp.json()) as { ok?: boolean; verified?: boolean };
    return Boolean(data.ok && data.verified);
  } catch {
    return false;
  }
}

export async function signInSimple(params: {
  email: string;
  password: string;
}): Promise<{
  user: AuthUser;
  publicProfile: PublicProfile;
  privateUser: PrivateUser;
  mode: 'apps_script' | 'local';
}> {
  const email = params.email.trim().toLowerCase();
  const isPrimeAdminEmail = isBootstrapAdminEmail(email);
  let primeServerVerified: boolean | null = null;

  const ensurePrimeVerified = async (): Promise<boolean> => {
    if (!isPrimeAdminEmail) return false;
    if (primeServerVerified === null) {
      primeServerVerified = await verifyPrimeAdminOnServer(email, params.password);
    }
    return primeServerVerified;
  };

  if (getAppsScriptUrl()) {
    try {
      const res = await callAppsScript<{
        ok: boolean;
        error?: string;
        token: string;
        user: AuthUser;
        publicProfile: PublicProfile;
        privateUser: PrivateUser;
      }>('auth_signin', { email, password: params.password });
      const mergedAvatar = res.publicProfile?.avatarUrl || res.user?.photoURL || '';
      const isPrime = isBootstrapAdminEmail(res.user.email);
      const mergedIsAdmin = Boolean(res.user.isAdmin || isPrime);
      const mergedUser: AuthUser = {
        ...res.user,
        isAdmin: mergedIsAdmin,
        isPrimeAdmin: isPrime || Boolean(res.user.isPrimeAdmin),
        photoURL: res.user.photoURL || mergedAvatar || null,
      };
      const mergedRole = normalizeAccountRole(res.publicProfile?.role, {
        isAdmin: mergedIsAdmin,
        isPrimeAdmin: isPrime,
        email: mergedUser.email,
        primeAdminEmail: BOOTSTRAP_ADMIN_EMAIL,
      });
      const mergedPublic: PublicProfile = {
        ...res.publicProfile,
        role: mergedRole,
        isAdmin: mergedIsAdmin || undefined,
        isPrimeAdmin: isPrime || undefined,
        referralCode: mergedIsAdmin ? undefined : res.publicProfile?.referralCode,
        avatarUrl: mergedAvatar,
      };
      const safePrivate =
        sanitizePrivateUserForViewer(
          {
            ...res.privateUser,
            role: mergedRole,
            isAdmin: mergedIsAdmin || undefined,
            isPrimeAdmin: isPrime || undefined,
          },
          mergedIsAdmin
        ) || { ...res.privateUser, role: mergedRole };
      await persistDurableAuthSession({
        token: res.token,
        uid: mergedUser.uid,
        user: mergedUser,
        publicProfile: mergedPublic,
        privateUser: safePrivate,
      });
      return {
        user: mergedUser,
        publicProfile: mergedPublic,
        privateUser: safePrivate,
        mode: 'apps_script',
      };
    } catch (remoteErr) {
      // If Prime Admin logs in with the verified default password before Code.gs is redeployed
      // (or while an older password hash exists in Sheets), verify on our server first.
      if (!(await ensurePrimeVerified())) {
        throw remoteErr;
      }
      // Attempt live remote auto-registration if the Prime Admin row does not exist in Sheets yet
      try {
        const regRes = await callAppsScript<{
          ok: boolean;
          error?: string;
          token: string;
          user: AuthUser;
          publicProfile: PublicProfile;
          privateUser: PrivateUser;
        }>('auth_signup', {
          displayName: 'Bhupendra Parte',
          email,
          password: params.password,
          role: 'admin',
          city: 'Betul, Madhya Pradesh',
          phone: '',
        });
        const mergedAvatar = regRes.publicProfile?.avatarUrl || regRes.user?.photoURL || '';
        const mergedUser: AuthUser = {
          ...regRes.user,
          isAdmin: true,
          photoURL: regRes.user.photoURL || mergedAvatar || null,
        };
        const mergedPublic: PublicProfile = {
          ...regRes.publicProfile,
          role: 'admin',
          avatarUrl: mergedAvatar,
        };
        const safePrivate =
          sanitizePrivateUserForViewer(
            { ...regRes.privateUser, role: 'admin' },
            true
          ) || { ...regRes.privateUser, role: 'admin' };
        await persistDurableAuthSession({
          token: regRes.token,
          uid: mergedUser.uid,
          user: mergedUser,
          publicProfile: mergedPublic,
          privateUser: safePrivate,
        });
        return {
          user: mergedUser,
          publicProfile: mergedPublic,
          privateUser: safePrivate,
          mode: 'apps_script',
        };
      } catch {
        // Remote row already exists with an older password hash or Apps Script isn't redeployed yet —
        // continue into server-verified Prime Admin session below so Admin is never locked out.
      }
    }
  }

  const db = loadLocalDb();
  let found = db.users.find((u) => u.email.toLowerCase() === email);
  if (!found && isPrimeAdminEmail) {
    if (await ensurePrimeVerified()) {
      const uid = 'usr_prime_admin';
      const salt = generateSafeId('salt');
      const passwordHash = await sha256ClientHex(`${salt}:${params.password}`);
      const nowIso = new Date().toISOString();
      const primePublic: PublicProfile = {
        uid,
        displayName: 'Bhupendra Parte',
        publicDisplayName: 'Bhupendra Parte (Prime Super Admin)',
        businessName: 'Work Workers Platform Management',
        role: 'admin',
        city: 'Betul, Madhya Pradesh',
        skills: [],
        bio: 'Prime Super Administrator — Work Workers Platform Management',
        avatarUrl: '',
        coverTheme: 'indigo',
        referralCode: undefined,
        subscriptionStatus: 'none',
        availableForWork: false,
        isAdmin: true,
        isPrimeAdmin: true,
        verificationStatus: 'verified',
        accountStatus: 'active',
        isPublic: true,
        ratingAvg: 5,
        ratingCount: 0,
        completedJobs: 0,
        lastLoginAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const primePrivate: PrivateUser = {
        uid,
        email,
        role: 'admin',
        isAdmin: true,
        isPrimeAdmin: true,
        phone: '',
        fullAddress: 'Betul, Madhya Pradesh',
        idType: 'none',
        verificationStatus: 'verified',
        verificationNote: 'Prime Super Admin',
        accountStatus: 'active',
        defaultStartTab: 'admin',
        language: 'en',
        pushEnabled: true,
        lastLoginAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      found = {
        uid,
        email,
        salt,
        passwordHash,
        publicProfile: primePublic,
        privateUser: primePrivate,
      };
      db.users.push(found);
      saveLocalDb(db);
    }
  }
  if (!found) {
    throw new Error('No local account found for this email. Create an account or connect your Apps Script URL.');
  }
  const computed = await sha256ClientHex(`${found.salt}:${params.password}`);
  if (computed !== found.passwordHash) {
    if (isPrimeAdminEmail && (await ensurePrimeVerified())) {
      const refreshedSalt = generateSafeId('salt');
      found.salt = refreshedSalt;
      found.passwordHash = await sha256ClientHex(`${refreshedSalt}:${params.password}`);
      found.privateUser.accountStatus = 'active';
      found.publicProfile.accountStatus = 'active';
    } else {
      throw new Error('Invalid email or password.');
    }
  }
  if (found.privateUser.accountStatus === 'suspended') {
    throw new Error('This account is suspended.');
  }
  const now = new Date().toISOString();
  found.publicProfile.lastLoginAt = now;
  found.publicProfile.updatedAt = now;
  found.privateUser.lastLoginAt = now;
  found.privateUser.updatedAt = now;
  saveLocalDb(db);

  localCurrentUid = found.uid;
  const localToken = `local_${found.uid}`;
  const authUser = buildLocalAuthUser(found);
  const safePrivate =
    sanitizePrivateUserForViewer(found.privateUser, Boolean(authUser.isAdmin)) ||
    found.privateUser;
  await persistDurableAuthSession({
    token: localToken,
    uid: found.uid,
    user: authUser,
    publicProfile: found.publicProfile,
    privateUser: safePrivate,
  });

  return {
    user: authUser,
    publicProfile: found.publicProfile,
    privateUser: safePrivate,
    mode: 'local',
  };
}

export async function checkSignInSession(): Promise<{
  valid: boolean;
  offlineCached?: boolean;
  user: AuthUser | null;
  publicProfile: PublicProfile | null;
  privateUser: PrivateUser | null;
}> {
  let cachedSnapshot = getCachedAuthSessionSnapshot();
  if (!memorySessionToken && cachedSnapshot?.token) {
    setSessionToken(cachedSnapshot.token);
    if (cachedSnapshot.token.startsWith('local_')) {
      localCurrentUid = cachedSnapshot.uid;
    }
  }
  if (!memorySessionToken) {
    const idbSession = await readAuthIdb();
    if (idbSession?.token) {
      cachedSnapshot = idbSession;
      setSessionToken(idbSession.token);
      if (idbSession.token.startsWith('local_')) {
        localCurrentUid = idbSession.uid;
      }
      try {
        localStorage.setItem(DURABLE_SESSION_KEY, JSON.stringify(idbSession));
      } catch {
        // Ignore
      }
    }
  }
  if (!memorySessionToken) {
    const restored = await restoreServerSessionCookie();
    if (restored) {
      setSessionToken(restored.token);
      if (restored.token.startsWith('local_')) {
        localCurrentUid = restored.uid;
      }
    }
  }
  if (!memorySessionToken) {
    return { valid: false, user: null, publicProfile: null, privateUser: null };
  }
  if (getAppsScriptUrl() && !memorySessionToken.startsWith('local_')) {
    try {
      const res = await callAppsScript<{
        ok: boolean;
        valid: boolean;
        user: AuthUser;
        publicProfile: PublicProfile;
        privateUser: PrivateUser;
      }>('auth_check', {});
      if (res.valid && res.user) {
        const mergedAvatar = res.publicProfile?.avatarUrl || res.user?.photoURL || cachedSnapshot?.publicProfile?.avatarUrl || '';
        const mergedUser: AuthUser = {
          ...res.user,
          photoURL: res.user.photoURL || mergedAvatar || null,
        };
        const mergedPublic: PublicProfile | null = res.publicProfile
          ? { ...res.publicProfile, avatarUrl: mergedAvatar }
          : cachedSnapshot?.publicProfile || null;
        await persistDurableAuthSession({
          token: memorySessionToken,
          uid: mergedUser.uid,
          user: mergedUser,
          publicProfile: mergedPublic,
          privateUser: res.privateUser || cachedSnapshot?.privateUser || null,
        });
        return {
          valid: true,
          user: mergedUser,
          publicProfile: mergedPublic,
          privateUser: res.privateUser || null,
        };
      } else {
        await clearDurableAuthSession();
        return {
          valid: false,
          user: null,
          publicProfile: null,
          privateUser: null,
        };
      }
    } catch {
      // Transient offline / cold-start / HTML / 5xx failure: NEVER clear active session!
      const fallback = cachedSnapshot || (await readAuthIdb());
      if (fallback?.user) {
        await persistServerSessionCookie(memorySessionToken, fallback.user.uid);
        return {
          valid: true,
          offlineCached: true,
          user: fallback.user,
          publicProfile: fallback.publicProfile,
          privateUser: fallback.privateUser,
        };
      }
      return {
        valid: false,
        offlineCached: true,
        user: null,
        publicProfile: null,
        privateUser: null,
      };
    }
  }

  const db = loadLocalDb();
  const targetUid =
    localCurrentUid ||
    (memorySessionToken.startsWith('local_') ? memorySessionToken.slice(6) : cachedSnapshot?.uid || null);
  const found = db.users.find((u) => u.uid === targetUid);
  if (!found || found.privateUser.accountStatus === 'suspended') {
    await clearDurableAuthSession();
    return { valid: false, user: null, publicProfile: null, privateUser: null };
  }
  localCurrentUid = found.uid;
  const authUser = buildLocalAuthUser(found);
  await persistDurableAuthSession({
    token: memorySessionToken,
    uid: found.uid,
    user: authUser,
    publicProfile: found.publicProfile,
    privateUser: found.privateUser,
  });
  return {
    valid: true,
    user: authUser,
    publicProfile: found.publicProfile,
    privateUser: found.privateUser,
  };
}

export async function signOutSimple(): Promise<void> {
  const tokenCopy = memorySessionToken;
  await Promise.all([
    getAppsScriptUrl() && tokenCopy && !tokenCopy.startsWith('local_')
      ? callAppsScript('auth_signout', {}).catch(() => {})
      : Promise.resolve(),
    clearDurableAuthSession(),
  ]);
  localCurrentUid = null;
}

export async function computeAadhaarIdentityHash(uid: string, aadhaarNumber: string): Promise<string> {
  const digits = String(aadhaarNumber || '').replace(/\D/g, '');
  if (digits.length !== 12 || !uid) return '';
  return sha256ClientHex(`${uid}:${digits}:rm_aadhaar_v1`);
}

export async function pingMemberActivity(uid: string): Promise<void> {
  if (!uid || !memorySessionToken) return;
  const nowMs = Date.now();
  if (nowMs - lastActivityPingAtMs < 10 * 60 * 1000) return;
  lastActivityPingAtMs = nowMs;

  if (getAppsScriptUrl() && !memorySessionToken.startsWith('local_')) {
    try {
      await callAppsScript('auth_ping', {});
    } catch {
      // Ignore heartbeat network drops
    }
    return;
  }

  const db = loadLocalDb();
  const found = db.users.find((u) => u.uid === uid);
  if (!found) return;
  const now = new Date().toISOString();
  found.publicProfile.lastLoginAt = now;
  found.privateUser.lastLoginAt = now;
  saveLocalDb(db);
}

export interface PasswordResetVerifyError extends Error {
  noAadhaarKyc?: boolean;
}

const localResetTokens = new Map<string, { uid: string; expiresAt: number }>();

function normalizePhone10Client(raw?: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export async function verifyPasswordResetIdentity(params: {
  fullName: string;
  phone: string;
  email: string;
  aadhaarNumber: string;
}): Promise<{ resetToken: string; displayName: string }> {
  const fullName = params.fullName.trim().toLowerCase().replace(/\s+/g, ' ');
  const phone10 = normalizePhone10Client(params.phone);
  const email = params.email.trim().toLowerCase();
  const aadhaarDigits = params.aadhaarNumber.replace(/\D/g, '');

  if (fullName.length < 2 || phone10.length !== 10 || !email || aadhaarDigits.length !== 12) {
    throw new Error('Enter Full Name, 10-digit Mobile Number, Email ID, and 12-digit Aadhaar Number.');
  }

  if (getAppsScriptUrl()) {
    const url = getAppsScriptUrl().trim();
    const res = await fetch(url, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'auth_verify_reset_identity',
        token: '',
        controllerToken: '',
        payload: {
          fullName: params.fullName.trim(),
          phone: phone10,
          email,
          aadhaarNumber: aadhaarDigits,
        },
      }),
    });
    const text = await res.text();
    const data = JSON.parse(text) as {
      ok: boolean;
      error?: string;
      noAadhaarKyc?: boolean;
      resetToken?: string;
      displayName?: string;
    };
    if (!data.ok || !data.resetToken) {
      const err: PasswordResetVerifyError = new Error(
        data.error || 'Could not verify details for password reset.'
      );
      err.noAadhaarKyc = Boolean(data.noAadhaarKyc);
      throw err;
    }
    return { resetToken: data.resetToken, displayName: data.displayName || 'Member' };
  }

  const db = loadLocalDb();
  const found = db.users.find((u) => u.email.toLowerCase() === email);
  if (!found) {
    throw new Error(
      'No matching RozgarMap account was found. Verify your details or send them to Admin on WhatsApp (+91 7697665369).'
    );
  }
  const aadhaarDoc = (found.privateUser.kycDocuments || []).find((d) => d.docType === 'aadhaar');
  const hasAadhaarKyc = found.privateUser.idType === 'aadhaar' || Boolean(aadhaarDoc);
  if (!hasAadhaarKyc) {
    const err: PasswordResetVerifyError = new Error(
      'Aadhaar KYC is not linked on this account yet, so automatic password reset is unavailable. Use WhatsApp Help (+91 7697665369) below for Admin reset.'
    );
    err.noAadhaarKyc = true;
    throw err;
  }

  const name1 = (found.publicProfile.displayName || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const name2 = (found.publicProfile.publicDisplayName || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const nameMatches = (Boolean(name1) && name1 === fullName) || (Boolean(name2) && name2 === fullName);
  const p10 = normalizePhone10Client(found.privateUser.phone);
  const wa10 = normalizePhone10Client(found.publicProfile.socialWhatsApp);
  const phoneMatches = (Boolean(p10) && p10 === phone10) || (Boolean(wa10) && wa10 === phone10);

  const expectedHash = await computeAadhaarIdentityHash(found.uid, aadhaarDigits);
  const storedLast4 = String(aadhaarDoc?.idLastFour || found.privateUser.idLastFour || '')
    .replace(/\D/g, '')
    .slice(-4);
  const aadhaarMatches = found.aadhaarHash
    ? found.aadhaarHash === expectedHash
    : storedLast4.length === 4 && aadhaarDigits.slice(-4) === storedLast4;

  if (!nameMatches || !phoneMatches || !aadhaarMatches) {
    throw new Error(
      'Entered Name, Mobile Number, Email, or Aadhaar Number did not match your verified profile records.'
    );
  }

  const resetToken = generateSafeId('rst');
  localResetTokens.set(resetToken, { uid: found.uid, expiresAt: Date.now() + 15 * 60 * 1000 });
  return { resetToken, displayName: found.publicProfile.displayName };
}

export async function completePasswordReset(params: {
  resetToken: string;
  newPassword: string;
}): Promise<void> {
  if (!params.resetToken) {
    throw new Error('Verification token missing or expired.');
  }
  if (params.newPassword.length < 6 || params.newPassword.length > 128) {
    throw new Error('New password must be between 6 and 128 characters.');
  }
  if (getAppsScriptUrl()) {
    await callAppsScript('auth_reset_password', {
      resetToken: params.resetToken,
      newPassword: params.newPassword,
    });
    return;
  }
  const entry = localResetTokens.get(params.resetToken);
  localResetTokens.delete(params.resetToken);
  if (!entry || entry.expiresAt <= Date.now()) {
    throw new Error('Reset session expired. Please verify your details again.');
  }
  const db = loadLocalDb();
  const user = db.users.find((u) => u.uid === entry.uid);
  if (!user) throw new Error('Account not found.');
  const newSalt = generateSafeId('slt');
  user.salt = newSalt;
  user.passwordHash = await sha256ClientHex(`${newSalt}:${params.newPassword}`);
  const now = new Date().toISOString();
  user.publicProfile.updatedAt = now;
  user.privateUser.updatedAt = now;
  saveLocalDb(db);
}

// ==================== BOOTSTRAP & DELTA SYNC ====================

export async function fetchMarketplaceBootstrap(opts?: {
  knownVersion?: string;
  knownUid?: string;
  sinceTimestamp?: string;
}): Promise<BootstrapPayload> {
  if (getAppsScriptUrl()) {
    // Deduplicate concurrent full bootstrap calls so rapid UI mounts never flood Apps Script
    if (!opts?.knownVersion && !opts?.sinceTimestamp && inFlightBootstrap) {
      return inFlightBootstrap;
    }

    const reqPromise = (async () => {
      const bootstrapParams: Record<string, unknown> = {};
      if (opts?.knownVersion) {
        bootstrapParams.knownVersion = opts.knownVersion;
        bootstrapParams.knownUid = opts.knownUid || '';
      }
      if (opts?.sinceTimestamp) {
        bootstrapParams.sinceTimestamp = opts.sinceTimestamp;
      }

      const res = await callAppsScript<BootstrapPayload & { ok: boolean; error?: string }>(
        'bootstrap',
        bootstrapParams
      );
      if (res.unchanged) {
        return {
          unchanged: true,
          deltaMode: Boolean(res.deltaMode),
          activeIds: res.activeIds,
          dataVersion: res.dataVersion || opts?.knownVersion,
          spreadsheetId: null,
          spreadsheetUrl: null,
          folderId: null,
          folderUrl: null,
          publicJobs: [],
          publicProfiles: [],
          reviews: [],
          publicConfig: {},
          developerApps: [],
          user: null,
          myPublicProfile: null,
          myPrivateUser: null,
          employerJobs: [],
          applications: [],
          transactions: [],
          notifications: [],
          connections: [],
          driveFiles: [],
          paymentRequests: [],
          adminPaymentRequests: [],
          referralCommissions: [],
          adminReferralCommissions: [],
          adminUsers: [],
          adminAllJobs: [],
          adminTransactions: [],
          syncedAt: res.syncedAt || new Date().toISOString(),
        };
      }
      let devApps = Array.isArray(res.developerApps) ? res.developerApps : [];
      if (!res.developerApps && !res.deltaMode) {
        try {
          devApps = await listDeveloperApps({ publicOnly: true });
        } catch {
          devApps = [];
        }
      }
      const adminUidSet = new Set<string>();
      const primeUidSet = new Set<string>();
      if (res.user?.uid && res.user.isAdmin) adminUidSet.add(res.user.uid);
      if (res.user?.uid && isBootstrapAdminEmail(res.user.email)) {
        adminUidSet.add(res.user.uid);
        primeUidSet.add(res.user.uid);
      }
      for (const au of res.adminUsers || []) {
        if (!au?.uid) continue;
        const auPrime = au.isPrimeAdmin || isBootstrapAdminEmail(au.email);
        if (auPrime) {
          primeUidSet.add(au.uid);
          adminUidSet.add(au.uid);
        } else if (au.isAdmin) {
          adminUidSet.add(au.uid);
        }
      }
      const normalizeProfile = (p: PublicProfile): PublicProfile => {
        const isPrime = Boolean(p.isPrimeAdmin || primeUidSet.has(p.uid));
        const isAdm = Boolean(isPrime || p.isAdmin || adminUidSet.has(p.uid));
        const safeRole: UserRole = normalizeAccountRole(p.role, {
          isAdmin: isAdm,
          isPrimeAdmin: isPrime,
        });
        return {
          ...p,
          role: safeRole,
          isAdmin: isAdm || undefined,
          isPrimeAdmin: isPrime || undefined,
          isPublic: p.isPublic !== false,
          referralCode: isAdm
            ? undefined
            : p.referralCode || generatePermanentReferralCode(p.displayName || 'Member', p.uid),
        };
      };

      const normalizedMyProfile = res.myPublicProfile ? normalizeProfile(res.myPublicProfile) : null;
      const profileMap = new Map<string, PublicProfile>();
      for (const rawProf of res.publicProfiles || []) {
        if (!rawProf || !rawProf.uid) continue;
        profileMap.set(rawProf.uid, normalizeProfile(rawProf));
      }

      // Compatibility guard for older live Apps Script deployments where upgraded columns
      // shifted `isPublic` and dropped active workers from `publicProfiles`
      if (
        !res.deltaMode &&
        normalizedMyProfile &&
        normalizedMyProfile.accountStatus !== 'suspended' &&
        !profileMap.has(normalizedMyProfile.uid)
      ) {
        profileMap.set(normalizedMyProfile.uid, normalizedMyProfile);
      }

      if (!res.deltaMode && Array.isArray(res.adminUsers) && res.adminUsers.length > 0) {
        for (const au of res.adminUsers) {
          if (!au || !au.uid || au.accountStatus === 'suspended' || profileMap.has(au.uid)) continue;
          const fallbackName =
            (au.email ? au.email.split('@')[0].replace(/[._-]+/g, ' ') : 'Member').trim() ||
            'Member';
          profileMap.set(
            au.uid,
            normalizeProfile({
              uid: au.uid,
              displayName: fallbackName,
              businessName: '',
              role: normalizeAccountRole(au.role, {
                isAdmin: au.isAdmin,
                isPrimeAdmin: au.isPrimeAdmin,
                email: au.email,
                primeAdminEmail: BOOTSTRAP_ADMIN_EMAIL,
              }),
              city: '',
              skills: [],
              bio: '',
              avatarUrl: '',
              availableForWork: true,
              verificationStatus: au.verificationStatus || 'unverified',
              accountStatus: au.accountStatus || 'active',
              isPublic: true,
              ratingAvg: 0,
              ratingCount: 0,
              completedJobs: 0,
              createdAt: au.createdAt || '',
              updatedAt: au.updatedAt || '',
            })
          );
        }
      }

      const localFallback = loadLocalDb();
      const localSessionUid =
        memorySessionToken && memorySessionToken.startsWith('local_')
          ? memorySessionToken.slice(6)
          : '';
      const localSessionUserRec =
        !res.user && localSessionUid
          ? localFallback.users.find((u) => u.uid === localSessionUid) || null
          : null;
      const effectiveUser =
        res.user || (localSessionUserRec ? buildLocalAuthUser(localSessionUserRec) : null);
      const effectiveMyProfile =
        normalizedMyProfile ||
        (localSessionUserRec ? normalizeProfile(localSessionUserRec.publicProfile) : null);
      const effectiveMyPrivate =
        res.myPrivateUser || (localSessionUserRec ? localSessionUserRec.privateUser : null);

      const meUid = effectiveUser?.uid || '';
      const isViewerAdmin = Boolean(effectiveUser?.isAdmin);

      // Merge local overlay for payment requests/commissions if remote Code.gs hasn't been redeployed yet
      const remotePayReqs = Array.isArray(res.paymentRequests) ? res.paymentRequests : [];
      const localMyPayReqs =
        !res.deltaMode && meUid
          ? localFallback.paymentRequests.filter((r) => r.uid === meUid)
          : [];
      const mergedMyPayReqs = mergeById(remotePayReqs, localMyPayReqs);

      const remoteAdminPayReqs = Array.isArray(res.adminPaymentRequests) ? res.adminPaymentRequests : [];
      const mergedAdminPayReqs = isViewerAdmin
        ? mergeById(remoteAdminPayReqs, res.deltaMode ? [] : localFallback.paymentRequests)
        : [];

      const remoteComms = Array.isArray(res.referralCommissions) ? res.referralCommissions : [];
      const localMyComms =
        !res.deltaMode && meUid
          ? localFallback.referralCommissions.filter(
              (c) => c.referrerUid === meUid || c.referredUid === meUid
            )
          : [];
      const mergedMyComms = mergeById(remoteComms, localMyComms);

      const remoteAdminComms = Array.isArray(res.adminReferralCommissions)
        ? res.adminReferralCommissions
        : [];
      const mergedAdminComms = isViewerAdmin
        ? mergeById(remoteAdminComms, res.deltaMode ? [] : localFallback.referralCommissions)
        : [];

      return {
        unchanged: false,
        deltaMode: Boolean(res.deltaMode),
        activeIds: res.activeIds,
        dataVersion: res.dataVersion || String(Date.now()),
        spreadsheetId: res.spreadsheetId || null,
        spreadsheetUrl: res.spreadsheetUrl || null,
        folderId: res.folderId || null,
        folderUrl: res.folderUrl || null,
        publicJobs: res.publicJobs || [],
        publicProfiles: Array.from(profileMap.values()),
        reviews: res.reviews || [],
        publicConfig: res.publicConfig || {},
        developerApps: devApps,
        user: effectiveUser,
        myPublicProfile: effectiveMyProfile,
        myPrivateUser: sanitizePrivateUserForViewer(effectiveMyPrivate, isViewerAdmin),
        employerJobs: res.employerJobs || [],
        applications: res.applications || [],
        transactions: res.transactions || [],
        notifications: res.notifications || [],
        connections: res.connections || [],
        driveFiles: (res.driveFiles || []).filter(
          (f) => isViewerAdmin || f.category !== 'kyc_document'
        ),
        paymentRequests: mergedMyPayReqs,
        adminPaymentRequests: mergedAdminPayReqs,
        referralCommissions: mergedMyComms,
        adminReferralCommissions: mergedAdminComms,
        adminUsers: (() => {
          if (Array.isArray(res.adminUsers) && res.adminUsers.length > 0) {
            return res.adminUsers.map((au) => ({
              ...au,
              role: normalizeAccountRole(au.role, {
                isAdmin: au.isAdmin,
                isPrimeAdmin: au.isPrimeAdmin,
                email: au.email,
                primeAdminEmail: BOOTSTRAP_ADMIN_EMAIL,
              }),
            }));
          }
          if (!isViewerAdmin) return [];
          const mergedByUid = new Map<string, PrivateUser>();
          for (const localRec of localFallback.users) {
            mergedByUid.set(localRec.uid, localRec.privateUser);
          }
          for (const prof of profileMap.values()) {
            if (!prof?.uid || mergedByUid.has(prof.uid)) continue;
            mergedByUid.set(prof.uid, {
              uid: prof.uid,
              email: prof.isPrimeAdmin
                ? BOOTSTRAP_ADMIN_EMAIL
                : 'Deploy Code.gs v2 for private email',
              role: normalizeAccountRole(prof.role, {
                isAdmin: prof.isAdmin,
                isPrimeAdmin: prof.isPrimeAdmin,
              }),
              networkIdentity: prof.networkIdentity,
              isAdmin: prof.isAdmin,
              isPrimeAdmin: prof.isPrimeAdmin,
              phone: '',
              fullAddress: prof.city || '',
              idType: 'none',
              verificationStatus: prof.verificationStatus || 'unverified',
              accountStatus: prof.accountStatus || 'active',
              language: 'en',
              pushEnabled: false,
              lastLoginAt: prof.lastLoginAt,
              lastWorkAt: prof.lastWorkAt,
              createdAt: prof.createdAt || '',
              updatedAt: prof.updatedAt || '',
            });
          }
          return Array.from(mergedByUid.values());
        })(),
        adminAllJobs:
          Array.isArray(res.adminAllJobs) && res.adminAllJobs.length > 0
            ? res.adminAllJobs
            : isViewerAdmin
              ? res.publicJobs || []
              : [],
        adminTransactions: res.adminTransactions || [],
        syncedAt: res.syncedAt || new Date().toISOString(),
      };
    })();

    if (!opts?.knownVersion && !opts?.sinceTimestamp) {
      inFlightBootstrap = reqPromise;
      try {
        return await reqPromise;
      } finally {
        inFlightBootstrap = null;
      }
    }
    return reqPromise;
  }

  const db = loadLocalDb();
  // Ensure every existing local user has a permanent unique referralCode
  let backfilled = false;
  for (const u of db.users) {
    if (!u.publicProfile.referralCode) {
      u.publicProfile.referralCode = generatePermanentReferralCode(u.publicProfile.displayName, u.uid);
      backfilled = true;
    }
  }
  if (backfilled) {
    saveLocalDb(db);
  }
  const effectiveLocalUid =
    localCurrentUid ||
    (memorySessionToken && memorySessionToken.startsWith('local_')
      ? memorySessionToken.slice(6) || null
      : null);
  const me = db.users.find((u) => u.uid === effectiveLocalUid) || null;
  const authUser = me ? buildLocalAuthUser(me) : null;
  const isAdmin = Boolean(authUser?.isAdmin);
  const currentVersion = String(db.dataVersion || 1);

  if (opts?.knownVersion && opts.knownVersion === currentVersion && (opts.knownUid || '') === (authUser?.uid || '')) {
    return {
      unchanged: true,
      dataVersion: currentVersion,
      spreadsheetId: null,
      spreadsheetUrl: null,
      folderId: null,
      folderUrl: null,
      publicJobs: [],
      publicProfiles: [],
      reviews: [],
      publicConfig: {},
      developerApps: [],
      user: null,
      myPublicProfile: null,
      myPrivateUser: null,
      employerJobs: [],
      applications: [],
      transactions: [],
      notifications: [],
      connections: [],
      driveFiles: [],
      paymentRequests: [],
      adminPaymentRequests: [],
      referralCommissions: [],
      adminReferralCommissions: [],
      adminUsers: [],
      adminAllJobs: [],
      adminTransactions: [],
      syncedAt: new Date().toISOString(),
    };
  }

  const acceptedJobIdsForViewer = new Set(
    db.applications
      .filter(
        (a) =>
          me &&
          a.workerId === me.uid &&
          (a.status === 'accepted' || a.status === 'completed')
      )
      .map((a) => a.jobId)
  );

  const sanitizeJobForViewer = (job: Job): Job => {
    const visibility: ContactVisibility = job.contactVisibility === 'public' ? 'public' : 'after_approval';
    const canSeeContact =
      visibility === 'public' ||
      isAdmin ||
      Boolean(me && job.employerId === me.uid) ||
      Boolean(me && job.assignedWorkerId === me.uid) ||
      acceptedJobIdsForViewer.has(job.id);
    return {
      ...job,
      contactVisibility: visibility,
      employerContactPhone: canSeeContact ? job.employerContactPhone : undefined,
      workPhotos: Array.isArray(job.workPhotos) ? job.workPhotos.slice(0, 4) : [],
    };
  };

  const derivedWorkMap = new Map<string, string>();
  const bumpDerivedWork = (uidVal: string | undefined, tsVal: string | undefined) => {
    if (!uidVal || !tsVal) return;
    const ms = Date.parse(tsVal);
    if (!Number.isFinite(ms)) return;
    const prev = derivedWorkMap.get(uidVal);
    if (!prev || ms > Date.parse(prev)) derivedWorkMap.set(uidVal, tsVal);
  };
  for (const jb of db.jobs) {
    const jobActTs = jb.completedAt || jb.payoutVerifiedAt || jb.checkedInAt || jb.updatedAt || jb.createdAt;
    if (jb.assignedWorkerId && (jb.status === 'in_progress' || jb.status === 'completed' || jb.checkedInAt || jb.completedAt)) {
      bumpDerivedWork(jb.assignedWorkerId, jb.completedAt || jb.payoutVerifiedAt || jb.checkedInAt || jb.updatedAt);
    }
    if (jb.employerId && (jb.assignedWorkerId || jb.status === 'completed' || jb.status === 'in_progress')) {
      bumpDerivedWork(jb.employerId, jobActTs);
    }
  }
  const withDerivedWork = (p: PublicProfile): PublicProfile => {
    const derived = derivedWorkMap.get(p.uid);
    if (!derived) return p;
    const dMs = Date.parse(derived);
    const sMs = p.lastWorkAt ? Date.parse(p.lastWorkAt) : NaN;
    if (Number.isFinite(dMs) && (!Number.isFinite(sMs) || dMs > sMs)) {
      return { ...p, lastWorkAt: derived };
    }
    return p;
  };

  return {
    unchanged: false,
    dataVersion: currentVersion,
    spreadsheetId: null,
    spreadsheetUrl: null,
    folderId: null,
    folderUrl: null,
    publicJobs: db.jobs.filter((j) => j.isPublic).map(sanitizeJobForViewer),
    publicProfiles: db.users
      .filter((u) => u.publicProfile.isPublic && u.publicProfile.accountStatus !== 'suspended')
      .map((u) => withDerivedWork(u.publicProfile)),
    reviews: db.reviews.filter((r) => r.isPublic),
    publicConfig: buildLocalPublicConfigMap(db.appConfig),
    developerApps: sortDeveloperAppsClient(db.developerApps.filter((a) => a.isActive)),
    user: authUser,
    myPublicProfile: me ? withDerivedWork(me.publicProfile) : null,
    myPrivateUser: sanitizePrivateUserForViewer(me?.privateUser || null, isAdmin),
    employerJobs: me ? db.jobs.filter((j) => j.employerId === me.uid).map(sanitizeJobForViewer) : [],
    applications: me
      ? db.applications
          .filter((a) => a.workerId === me.uid || a.employerId === me.uid || isAdmin)
          .map((a) => ({
            ...a,
            workerPhone:
              a.employerId === me.uid || a.workerId === me.uid || isAdmin
                ? a.workerPhone
                : undefined,
          }))
      : [],
    transactions: me
      ? db.transactions
          .filter(
            (tx) =>
              tx &&
              ((Array.isArray(tx.participantIds) && tx.participantIds.includes(me.uid)) ||
                tx.toUid === me.uid ||
                tx.fromUid === me.uid)
          )
          .reverse()
      : [],
    notifications: me
      ? sortNotificationsForDisplay(
          pruneNotificationsForUser(db.notifications, me.uid, MAX_NOTIFICATIONS_PER_USER)
        )
      : [],
    connections: me ? db.connections.filter((c) => c.followerUid === me.uid) : [],
    driveFiles: me
      ? db.driveFiles
          .filter((f) => {
            if (isAdmin) return true;
            if (f.category === 'kyc_document') return false;
            return f.ownerUid === me.uid;
          })
          .reverse()
      : [],
    paymentRequests: me
      ? [...db.paymentRequests].filter((r) => r.uid === me.uid).reverse()
      : [],
    adminPaymentRequests: isAdmin ? [...db.paymentRequests].reverse() : [],
    referralCommissions: me
      ? [...db.referralCommissions]
          .filter((c) => c.referrerUid === me.uid || c.referredUid === me.uid)
          .reverse()
      : [],
    adminReferralCommissions: isAdmin ? [...db.referralCommissions].reverse() : [],
    adminUsers: isAdmin ? db.users.map((u) => u.privateUser) : [],
    adminAllJobs: isAdmin ? db.jobs : [],
    adminTransactions: isAdmin ? [...db.transactions].reverse() : [],
    syncedAt: new Date().toISOString(),
  };
}

// ==================== MARKETPLACE MUTATIONS (FULL CRUD) ====================

export async function updateUserProfile(
  uid: string,
  publicUpdates: Partial<{
    displayName: string;
    publicDisplayName: string;
    businessName: string;
    role: UserRole;
    networkIdentity: NetworkIdentity;
    city: string;
    skills: string[];
    bio: string;
    avatarUrl: string;
    coverTheme: CoverTheme;
    websiteUrl: string;
    instagramHandle: string;
    instagramUrl: string;
    socialWhatsApp: string;
    socialLinkedIn: string;
    socialInstagram: string;
    profilePhotos: ProfileGalleryPhoto[];
    qualifications: QualificationRecord[];
    availableForWork: boolean;
    extra: Record<string, unknown>;
  }>,
  privateUpdates?: Partial<{
    role: UserRole;
    networkIdentity: NetworkIdentity;
    phone: string;
    fullAddress: string;
    upiId: string;
    email: string;
    pinHash: string;
    pinSalt: string;
    hasPin: boolean;
    pinSetAt: string;
    themeMode: ThemeMode;
    accentTheme: AccentTheme;
    layoutDensity: LayoutDensity;
    dpiScale: AppDpiScale;
    textStyle: TextStylePreset;
    cardStyle: CardStylePreset;
    bottomNavStyle: BottomNavStyle;
    headerStyle: HeaderStyle;
    sidebarStyle: SidebarStyle;
    kycDocuments: KycDocumentItem[];
    reducedMotion: boolean;
    tactileFeedback: boolean;
    defaultStartTab: DefaultStartTab;
    defaultMapView: DefaultMapView;
    language: LanguageCode;
    pushEnabled: boolean;
    extra: Record<string, unknown>;
  }>
) {
  if (isLiveAppsScriptSession()) {
    const safePublic = { ...publicUpdates };
    const safePrivate = privateUpdates ? { ...privateUpdates } : {};
    delete safePublic.role;
    delete safePrivate.role;
    try {
      await callAppsScript('update_profile', { publicUpdates: safePublic, privateUpdates: safePrivate });
      return;
    } catch (err) {
      if (!isGoogleAuthBridgePendingError(err)) throw err;
      warnGoogleAuthBridgePending(err);
    }
  }
  const db = loadLocalDb();
  let user = db.users.find((u) => u.uid === uid);
  if (!user && uid === 'usr_prime_admin') {
    const nowInit = new Date().toISOString();
    user = {
      uid: 'usr_prime_admin',
      email: BOOTSTRAP_ADMIN_EMAIL,
      salt: generateSafeId('salt'),
      passwordHash: '',
      publicProfile: {
        uid: 'usr_prime_admin',
        displayName: 'Bhupendra Parte',
        publicDisplayName: 'Bhupendra Parte (Prime Super Admin)',
        businessName: 'Work Workers Platform Management',
        role: 'admin',
        city: 'Betul, Madhya Pradesh',
        skills: [],
        bio: 'Prime Super Administrator — Work Workers Platform Management',
        avatarUrl: '',
        coverTheme: 'indigo',
        subscriptionStatus: 'none',
        availableForWork: false,
        isAdmin: true,
        isPrimeAdmin: true,
        verificationStatus: 'verified',
        accountStatus: 'active',
        isPublic: true,
        ratingAvg: 5,
        ratingCount: 0,
        completedJobs: 0,
        createdAt: nowInit,
        updatedAt: nowInit,
      },
      privateUser: {
        uid: 'usr_prime_admin',
        email: BOOTSTRAP_ADMIN_EMAIL,
        role: 'admin',
        isAdmin: true,
        isPrimeAdmin: true,
        phone: '',
        fullAddress: 'Betul, Madhya Pradesh',
        idType: 'none',
        verificationStatus: 'verified',
        verificationNote: 'Prime Super Admin',
        accountStatus: 'active',
        defaultStartTab: 'admin',
        language: 'en',
        pushEnabled: true,
        createdAt: nowInit,
        updatedAt: nowInit,
      },
    };
    db.users.push(user);
  }
  if (!user) return;
  const now = new Date().toISOString();
  const sanitizedPublicUpdates = { ...publicUpdates };
  if (Array.isArray(sanitizedPublicUpdates.qualifications)) {
    const prevById = new Map((user.publicProfile.qualifications || []).map((q) => [q.id, q]));
    sanitizedPublicUpdates.qualifications = sanitizedPublicUpdates.qualifications.slice(0, 20).map((q) => {
      const prev = prevById.get(q.id);
      const unchangedApproved =
        Boolean(prev) &&
        prev!.status === 'approved' &&
        prev!.level === q.level &&
        prev!.title === q.title &&
        prev!.institute === q.institute &&
        prev!.rollNumber === q.rollNumber &&
        prev!.passingYear === q.passingYear &&
        (prev!.gradeOrPercent || '') === (q.gradeOrPercent || '') &&
        (prev!.stream || '') === (q.stream || '') &&
        (prev!.marksheetUrl || '') === (q.marksheetUrl || '') &&
        (prev!.marksheetFileId || '') === (q.marksheetFileId || '');
      if (unchangedApproved) {
        return {
          ...q,
          status: 'approved',
          submittedAt: prev!.submittedAt || prev!.addedAt,
          reviewedAt: prev!.reviewedAt,
          reviewedBy: prev!.reviewedBy,
        };
      }
      return {
        ...q,
        status: 'pending',
        submittedAt: now,
        reviewedAt: undefined,
        reviewedBy: undefined,
        rejectionReason: undefined,
      };
    });
  }
  const mergedExtra =
    sanitizedPublicUpdates.extra || privateUpdates?.extra
      ? {
          ...(user.publicProfile.extra || {}),
          ...(user.privateUser.extra || {}),
          ...(sanitizedPublicUpdates.extra || {}),
          ...(privateUpdates?.extra || {}),
        }
      : undefined;

  const existingIsAdm = Boolean(
    user.privateUser.isPrimeAdmin ||
      user.privateUser.isAdmin ||
      isBootstrapAdminEmail(user.email) ||
      db.admins.some((a) => a.email.toLowerCase() === user.email.toLowerCase() && a.status === 'active')
  );
  const lockedRole = coerceSelfProfileRole(existingIsAdm);
  user.publicProfile = {
    ...user.publicProfile,
    ...sanitizedPublicUpdates,
    role: lockedRole,
    updatedAt: now,
  };
  if (privateUpdates || mergedExtra) {
    user.privateUser = {
      ...user.privateUser,
      ...(privateUpdates || {}),
      ...(mergedExtra ? { extra: mergedExtra } : {}),
      role: lockedRole,
      updatedAt: now,
    };
  } else {
    user.privateUser.role = lockedRole;
  }
  saveLocalDb(db);
  if (memorySessionToken && memorySessionToken.startsWith('local_') && user.uid === uid) {
    const authUser = buildLocalAuthUser(user);
    await persistDurableAuthSession({
      token: memorySessionToken,
      uid: user.uid,
      user: authUser,
      publicProfile: user.publicProfile,
      privateUser: user.privateUser,
    });
  }
}

export async function saveKycDocuments(params: {
  uid: string;
  kycDocuments: KycDocumentItem[];
  verificationStatus?: 'unverified' | 'pending';
  idType?: IdDocType;
  idLastFour?: string;
  aadhaarMasked?: string;
  aadhaarHash?: string;
  businessRegNote?: string;
}) {
  // Enforce unique document types (no duplicate docType allowed)
  const seen = new Set<string>();
  const deduped: KycDocumentItem[] = [];
  for (const item of params.kycDocuments) {
    if (!item || !item.docType || seen.has(item.docType)) continue;
    seen.add(item.docType);
    deduped.push(item);
  }
  const primary = deduped.find((d) => d.isPrimary) || deduped[0];

  if (isLiveAppsScriptSession()) {
    try {
      await callAppsScript('save_kyc_documents', {
        ...params,
        kycDocuments: deduped,
      });
      return;
    } catch (err) {
      if (isGoogleAuthBridgePendingError(err)) {
        warnGoogleAuthBridgePending(err);
      } else {
        const msg = err instanceof Error ? err.message : '';
        if (!/Unknown action/i.test(msg)) {
          throw err;
        }
        // Graceful fallback for older deployed Code.gs
        await callAppsScript('update_profile', {
          publicUpdates: {},
          privateUpdates: { kycDocuments: deduped },
        });
        return;
      }
    }
  }

  const db = loadLocalDb();
  const user = db.users.find((u) => u.uid === params.uid);
  if (!user) return;
  const isVerified = user.privateUser.verificationStatus === 'verified';
  const now = new Date().toISOString();

  // If already verified by Admin, preserve permanent primary lock
  const finalDocs = isVerified
    ? deduped.map((d) => (d.isPrimary ? { ...d, lockState: 'permanent' as const } : d))
    : deduped;

  const nextStatus = isVerified
    ? 'verified'
    : params.verificationStatus || (primary ? 'pending' : 'unverified');

  user.privateUser = {
    ...user.privateUser,
    kycDocuments: finalDocs,
    idType: primary ? primary.docType : params.idType || 'none',
    idLastFour: primary ? clipString(primary.idLastFour, 16) : params.idLastFour || '',
    aadhaarMasked:
      primary && primary.docType === 'aadhaar'
        ? clipString(primary.docNumberMasked, 24)
        : primary
          ? ''
          : params.aadhaarMasked || '',
    aadhaarFrontFileId: primary?.frontFileId || '',
    aadhaarFrontUrl: primary?.frontUrl || '',
    aadhaarBackFileId: primary?.backFileId || '',
    aadhaarBackUrl: primary?.backUrl || '',
    businessRegNote:
      params.businessRegNote !== undefined
        ? clipString(params.businessRegNote, 240)
        : primary?.note !== undefined
          ? clipString(primary.note, 240)
          : user.privateUser.businessRegNote,
    verificationStatus: nextStatus,
    aadhaarLocked: isVerified,
    updatedAt: now,
  };
  if (params.aadhaarHash && /^[a-f0-9]{64}$/i.test(params.aadhaarHash)) {
    user.aadhaarHash = params.aadhaarHash.toLowerCase();
  }
  user.publicProfile.verificationStatus = nextStatus;
  user.publicProfile.updatedAt = now;
  saveLocalDb(db);
}

export async function submitVerificationRequest(params: {
  uid: string;
  idType: IdDocType;
  idLastFour: string;
  businessRegNote: string;
  aadhaarMasked?: string;
  aadhaarHash?: string;
  aadhaarFrontFileId?: string;
  aadhaarFrontUrl?: string;
  aadhaarBackFileId?: string;
  aadhaarBackUrl?: string;
}) {
  if (isLiveAppsScriptSession()) {
    try {
      await callAppsScript('submit_verification', params);
      return;
    } catch (err) {
      if (!isGoogleAuthBridgePendingError(err)) throw err;
      warnGoogleAuthBridgePending(err);
    }
  }
  const db = loadLocalDb();
  const user = db.users.find((u) => u.uid === params.uid);
  if (!user) return;
  if (user.privateUser.verificationStatus === 'verified') {
    throw new Error('Your Aadhaar KYC is verified and locked by Admin. Editing is disabled.');
  }
  const now = new Date().toISOString();
  const primaryDoc: KycDocumentItem | null =
    params.idType !== 'none'
      ? {
          id: generateSafeId('kyc'),
          docType: params.idType,
          docNumberMasked: params.aadhaarMasked || `•••• ${clipString(params.idLastFour, 16)}`,
          idLastFour: clipString(params.idLastFour, 16),
          frontFileId: params.aadhaarFrontFileId,
          frontUrl: params.aadhaarFrontUrl,
          backFileId: params.aadhaarBackFileId,
          backUrl: params.aadhaarBackUrl,
          note: clipString(params.businessRegNote, 240),
          isPrimary: true,
          lockState: 'temporary',
          addedAt: now,
        }
      : null;
  const existingOptionals = (user.privateUser.kycDocuments || []).filter(
    (d) => !d.isPrimary && d.docType !== params.idType
  );
  user.privateUser = {
    ...user.privateUser,
    idType: params.idType,
    idLastFour: clipString(params.idLastFour, 16),
    aadhaarMasked: params.aadhaarMasked
      ? clipString(params.aadhaarMasked, 24)
      : user.privateUser.aadhaarMasked,
    aadhaarFrontFileId:
      params.aadhaarFrontFileId !== undefined
        ? clipString(params.aadhaarFrontFileId, 120)
        : user.privateUser.aadhaarFrontFileId,
    aadhaarFrontUrl:
      params.aadhaarFrontUrl !== undefined
        ? params.aadhaarFrontUrl
        : user.privateUser.aadhaarFrontUrl,
    aadhaarBackFileId:
      params.aadhaarBackFileId !== undefined
        ? clipString(params.aadhaarBackFileId, 120)
        : user.privateUser.aadhaarBackFileId,
    aadhaarBackUrl:
      params.aadhaarBackUrl !== undefined
        ? params.aadhaarBackUrl
        : user.privateUser.aadhaarBackUrl,
    businessRegNote: clipString(params.businessRegNote, 240),
    kycDocuments: primaryDoc ? [primaryDoc, ...existingOptionals] : existingOptionals,
    verificationStatus: 'pending',
    updatedAt: now,
  };
  if (params.aadhaarHash && /^[a-f0-9]{64}$/i.test(params.aadhaarHash)) {
    user.aadhaarHash = params.aadhaarHash.toLowerCase();
  }
  user.publicProfile.verificationStatus = 'pending';
  user.publicProfile.updatedAt = now;
  saveLocalDb(db);
}

/**
 * Saves or edits Aadhaar KYC fields (number & Front/Back photos) while unlocked (before Admin approval).
 */
export async function updateAadhaarKycDraft(params: {
  uid: string;
  idLastFour?: string;
  aadhaarMasked?: string;
  aadhaarHash?: string;
  aadhaarFrontFileId?: string;
  aadhaarFrontUrl?: string;
  aadhaarBackFileId?: string;
  aadhaarBackUrl?: string;
  businessRegNote?: string;
}) {
  if (isLiveAppsScriptSession()) {
    try {
      await callAppsScript('update_aadhaar_kyc', params);
      return;
    } catch (err) {
      if (isGoogleAuthBridgePendingError(err)) {
        warnGoogleAuthBridgePending(err);
      } else {
        const msg = err instanceof Error ? err.message : '';
        if (!msg.includes('Unknown action')) throw err;
        // Graceful fallback if remote Apps Script hasn't been redeployed yet
        if (params.idLastFour && params.idLastFour.length >= 4) {
          await callAppsScript('submit_verification', {
            idType: 'aadhaar',
            idLastFour: params.idLastFour,
            businessRegNote: params.businessRegNote || '',
            aadhaarMasked: params.aadhaarMasked,
            aadhaarFrontFileId: params.aadhaarFrontFileId,
            aadhaarFrontUrl: params.aadhaarFrontUrl,
            aadhaarBackFileId: params.aadhaarBackFileId,
            aadhaarBackUrl: params.aadhaarBackUrl,
          });
        }
        return;
      }
    }
  }
  const db = loadLocalDb();
  const user = db.users.find((u) => u.uid === params.uid);
  if (!user) return;
  if (user.privateUser.verificationStatus === 'verified') {
    throw new Error('Your Aadhaar KYC is verified and locked by Admin. Editing is disabled.');
  }
  const now = new Date().toISOString();
  user.privateUser = {
    ...user.privateUser,
    idType: 'aadhaar',
    ...(params.idLastFour !== undefined ? { idLastFour: clipString(params.idLastFour, 16) } : {}),
    ...(params.aadhaarMasked !== undefined
      ? { aadhaarMasked: clipString(params.aadhaarMasked, 24) }
      : {}),
    ...(params.aadhaarFrontFileId !== undefined
      ? { aadhaarFrontFileId: clipString(params.aadhaarFrontFileId, 120) }
      : {}),
    ...(params.aadhaarFrontUrl !== undefined ? { aadhaarFrontUrl: params.aadhaarFrontUrl } : {}),
    ...(params.aadhaarBackFileId !== undefined
      ? { aadhaarBackFileId: clipString(params.aadhaarBackFileId, 120) }
      : {}),
    ...(params.aadhaarBackUrl !== undefined ? { aadhaarBackUrl: params.aadhaarBackUrl } : {}),
    ...(params.businessRegNote !== undefined
      ? { businessRegNote: clipString(params.businessRegNote, 240) }
      : {}),
    updatedAt: now,
  };
  if (params.aadhaarHash && /^[a-f0-9]{64}$/i.test(params.aadhaarHash)) {
    user.aadhaarHash = params.aadhaarHash.toLowerCase();
  }
  saveLocalDb(db);
}

/**
 * Deletes Aadhaar number and/or Front/Back photos while unlocked (before Admin approves KYC).
 */
export async function deleteAadhaarKycData(params: {
  uid: string;
  target: 'front' | 'back' | 'all';
}) {
  if (isLiveAppsScriptSession()) {
    try {
      await callAppsScript('delete_aadhaar_kyc', { target: params.target });
      return;
    } catch (err) {
      if (isGoogleAuthBridgePendingError(err)) {
        warnGoogleAuthBridgePending(err);
      } else {
        const msg = err instanceof Error ? err.message : '';
        if (!msg.includes('Unknown action')) throw err;
      }
    }
  }
  const db = loadLocalDb();
  const user = db.users.find((u) => u.uid === params.uid);
  if (!user) return;
  if (user.privateUser.verificationStatus === 'verified') {
    throw new Error('Aadhaar KYC is locked after Admin verification and cannot be deleted.');
  }
  const removeIds: string[] = [];
  if (params.target === 'front' || params.target === 'all') {
    if (user.privateUser.aadhaarFrontFileId) removeIds.push(user.privateUser.aadhaarFrontFileId);
    user.privateUser.aadhaarFrontFileId = '';
    user.privateUser.aadhaarFrontUrl = '';
  }
  if (params.target === 'back' || params.target === 'all') {
    if (user.privateUser.aadhaarBackFileId) removeIds.push(user.privateUser.aadhaarBackFileId);
    user.privateUser.aadhaarBackFileId = '';
    user.privateUser.aadhaarBackUrl = '';
  }
  if (params.target === 'all') {
    user.privateUser.idLastFour = '';
    user.privateUser.aadhaarMasked = '';
    user.privateUser.idType = 'none';
    if (user.privateUser.verificationStatus === 'pending') {
      user.privateUser.verificationStatus = 'unverified';
      user.publicProfile.verificationStatus = 'unverified';
    }
  }
  if (removeIds.length > 0) {
    db.driveFiles = db.driveFiles.filter((f) => !removeIds.includes(f.id));
  }
  user.privateUser.updatedAt = new Date().toISOString();
  saveLocalDb(db);
}

export async function createJobPosting(params: {
  employerId: string;
  employerName: string;
  shopName: string;
  employerVerified: boolean;
  title: string;
  category: JobCategory;
  customCategory?: string;
  description: string;
  payAmount: number;
  payUnit: PayUnit;
  wage_range?: WageRange;
  workersNeeded: number;
  shiftTime: string;
  address: string;
  landmark: string;
  city: string;
  lat: number;
  lng: number;
  skills: string[];
  requiredQualifications?: string[];
  qualificationNote?: string;
  contactVisibility?: ContactVisibility;
  employerContactPhone?: string;
  workPhotos?: JobWorkPhoto[];
  fundEscrowNow: boolean;
}) {
  const sanitizedPhotos = (params.workPhotos || []).slice(0, 4).map((p, idx) => ({
    id: clipString(p.id || `photo_${idx + 1}`, 80),
    url: clipString(p.url || '', 120000),
    caption: p.caption ? clipString(p.caption, 120) : undefined,
  })).filter((p) => Boolean(p.url));

  const contactVisibility: ContactVisibility =
    params.contactVisibility === 'public' ? 'public' : 'after_approval';
  const employerContactPhone = clipString(params.employerContactPhone || '', 24);
  const requiredQualifications = Array.isArray(params.requiredQualifications)
    ? params.requiredQualifications.map((q) => clipString(q, 40)).filter(Boolean).slice(0, 8)
    : [];
  const qualificationNote = clipString(params.qualificationNote || '', 160);
  const customCategory =
    params.category === 'other' ? clipString(params.customCategory || '', 60) : '';

  if (getAppsScriptUrl()) {
    const res = await callAppsScript<{ ok: boolean; jobId: string }>('create_job', {
      ...params,
      ...(customCategory ? { customCategory } : {}),
      requiredQualifications,
      qualificationNote,
      contactVisibility,
      employerContactPhone,
      workPhotos: sanitizedPhotos,
    });
    if (customCategory && res.jobId) {
      await patchCoreRecordExtra({
        entity: 'Jobs',
        id: res.jobId,
        extra: { customCategory },
      }).catch(() => {});
    }
    return res.jobId;
  }
  const db = loadLocalDb();
  const jobId = generateSafeId('job');
  const now = new Date().toISOString();
  const normalizedWage = params.wage_range
    ? buildWageRange(params.wage_range.min, params.wage_range.max, params.wage_range.period)
    : buildWageRange(params.payAmount, params.payAmount, params.payUnit);

  const employerRec = db.users.find((u) => u.uid === params.employerId);
  const employerAadhaarCheck = checkEmployerJobPostAadhaar(
    employerRec?.publicProfile,
    employerRec?.privateUser
  );
  if (!employerAadhaarCheck.allowed) {
    throw new Error(
      employerAadhaarCheck.description ||
        'Admin-approved Aadhaar verification is mandatory before posting any job.'
    );
  }
  const resolvedEmployerPhone =
    employerContactPhone || employerRec?.privateUser.phone || employerRec?.publicProfile.socialWhatsApp || '';

  db.jobs.unshift({
    id: jobId,
    employerId: params.employerId,
    employerName: clipString(params.employerName, 80),
    shopName: clipString(params.shopName, 100),
    employerVerified: employerAadhaarCheck.allowed,
    title: clipString(params.title, 120),
    category: params.category,
    ...(customCategory ? { customCategory, extra: { customCategory } } : {}),
    description: clipString(params.description, 1500),
    payAmount: normalizedWage.min,
    payUnit: normalizedWage.period,
    wage_range: normalizedWage,
    workersNeeded: Math.max(1, Math.min(50, Math.round(params.workersNeeded))),
    shiftTime: clipString(params.shiftTime, 80),
    address: clipString(params.address, 240),
    landmark: clipString(params.landmark, 140),
    city: clipString(params.city, 80),
    lat: params.lat,
    lng: params.lng,
    skills: params.skills.slice(0, 8),
    requiredQualifications,
    qualificationNote: qualificationNote || undefined,
    contactVisibility,
    employerContactPhone: resolvedEmployerPhone,
    workPhotos: sanitizedPhotos,
    status: 'open',
    escrowStatus: params.fundEscrowNow ? 'funded' : 'unfunded',
    isPublic: true,
    createdAt: now,
    updatedAt: now,
  });

  if (params.fundEscrowNow) {
    db.transactions.push({
      id: generateSafeId('tx'),
      fromUid: params.employerId,
      toUid: params.employerId,
      participantIds: [params.employerId],
      jobId,
      type: 'escrow_lock',
      method: 'wallet',
      amount: normalizedWage.min,
      status: 'held',
      reference: `ESC-${jobId.slice(-6).toUpperCase()}`,
      label: `Escrow locked for ${params.title}`,
      createdAt: now,
      updatedAt: now,
    });
  }
  saveLocalDb(db);
  return jobId;
}

export async function updateJobPosting(
  jobId: string,
  updates: Partial<{
    title: string;
    shopName: string;
    category: JobCategory;
    customCategory?: string;
    description: string;
    payAmount: number;
    payUnit: PayUnit;
    wage_range: WageRange;
    workersNeeded: number;
    shiftTime: string;
    address: string;
    landmark: string;
    city: string;
    lat: number;
    lng: number;
    skills: string[];
    requiredQualifications: string[];
    qualificationNote: string;
    contactVisibility: ContactVisibility;
    employerContactPhone: string;
    workPhotos: JobWorkPhoto[];
  }>
): Promise<Job | null> {
  const sanitizedPhotos = updates.workPhotos
    ? updates.workPhotos
        .slice(0, 4)
        .map((p, idx) => ({
          id: clipString(p.id || `photo_${idx + 1}`, 80),
          url: clipString(p.url || '', 120000),
          caption: p.caption ? clipString(p.caption, 120) : undefined,
        }))
        .filter((p) => Boolean(p.url))
    : undefined;

  const hasCustomCategoryUpdate =
    updates.category !== undefined || updates.customCategory !== undefined;
  const sanitizedCustomCategory =
    updates.category && updates.category !== 'other'
      ? ''
      : clipString(updates.customCategory || '', 60);

  if (getAppsScriptUrl()) {
    const res = await callAppsScript<{ ok: boolean; job: Job | null }>('update_job', {
      jobId,
      ...updates,
      ...(hasCustomCategoryUpdate ? { customCategory: sanitizedCustomCategory } : {}),
      ...(sanitizedPhotos !== undefined ? { workPhotos: sanitizedPhotos } : {}),
    });
    if (hasCustomCategoryUpdate) {
      await patchCoreRecordExtra({
        entity: 'Jobs',
        id: jobId,
        extra: { customCategory: sanitizedCustomCategory },
      }).catch(() => {});
    }
    return res.job || null;
  }
  const db = loadLocalDb();
  const job = db.jobs.find((j) => j.id === jobId);
  if (!job) throw new Error('Job not found.');
  const now = new Date().toISOString();
  if (updates.title !== undefined) job.title = clipString(updates.title, 120);
  if (updates.shopName !== undefined) job.shopName = clipString(updates.shopName, 100);
  if (updates.category !== undefined) job.category = updates.category;
  if (hasCustomCategoryUpdate) {
    const nextCat = updates.category ?? job.category;
    const nextCustom = nextCat === 'other' ? sanitizedCustomCategory : '';
    job.customCategory = nextCustom || undefined;
    job.extra = { ...(job.extra || {}), customCategory: nextCustom };
  }
  if (updates.description !== undefined) job.description = clipString(updates.description, 1500);
  if (updates.workersNeeded !== undefined) {
    const nextWorkersNeeded = Math.max(1, Math.min(50, Math.round(updates.workersNeeded)));
    job.workersNeeded = nextWorkersNeeded;
    const acceptedWorkerIds = new Set(
      db.applications
        .filter(
          (a) =>
            a.jobId === jobId &&
            (a.status === 'accepted' || a.status === 'completed')
        )
        .map((a) => a.workerId)
    );
    const hiredCount = Math.max(
      acceptedWorkerIds.size,
      Array.isArray(job.extra?.assignedWorkerIds)
        ? (job.extra?.assignedWorkerIds as unknown[]).length
        : job.assignedWorkerId
        ? 1
        : 0
    );
    if (job.status === 'assigned' && nextWorkersNeeded > hiredCount) {
      job.status = 'open';
      job.isPublic = true;
    }
  }
  if (updates.shiftTime !== undefined) job.shiftTime = clipString(updates.shiftTime, 80);
  if (updates.address !== undefined) job.address = clipString(updates.address, 240);
  if (updates.landmark !== undefined) job.landmark = clipString(updates.landmark, 140);
  if (updates.city !== undefined) job.city = clipString(updates.city, 80);
  if (updates.lat !== undefined) job.lat = updates.lat;
  if (updates.lng !== undefined) job.lng = updates.lng;
  if (updates.skills !== undefined) job.skills = updates.skills.slice(0, 8);
  if (updates.requiredQualifications !== undefined) {
    job.requiredQualifications = updates.requiredQualifications
      .map((q) => clipString(q, 40))
      .filter(Boolean)
      .slice(0, 8);
  }
  if (updates.qualificationNote !== undefined) {
    job.qualificationNote = clipString(updates.qualificationNote, 160) || undefined;
  }
  if (updates.contactVisibility !== undefined) {
    job.contactVisibility = updates.contactVisibility === 'public' ? 'public' : 'after_approval';
  }
  if (updates.employerContactPhone !== undefined) {
    job.employerContactPhone = clipString(updates.employerContactPhone, 24);
  }
  if (sanitizedPhotos !== undefined) {
    job.workPhotos = sanitizedPhotos;
  }
  if (updates.wage_range) {
    const wr = buildWageRange(
      updates.wage_range.min,
      updates.wage_range.max,
      updates.wage_range.period
    );
    job.wage_range = wr;
    job.payAmount = wr.min;
    job.payUnit = wr.period;
  } else if (updates.payAmount !== undefined) {
    const wr = buildWageRange(updates.payAmount, updates.payAmount, updates.payUnit || job.payUnit);
    job.wage_range = wr;
    job.payAmount = wr.min;
    job.payUnit = wr.period;
  }
  job.updatedAt = now;
  saveLocalDb(db);
  return job;
}

export async function deleteJobPosting(jobId: string): Promise<void> {
  if (getAppsScriptUrl()) {
    await callAppsScript('delete_job', { jobId });
    return;
  }
  const db = loadLocalDb();
  const job = db.jobs.find((j) => j.id === jobId);
  if (!job) throw new Error('Job not found.');
  if (job.status === 'assigned' || job.escrowStatus === 'disputed') {
    throw new Error('Cannot delete an assigned or disputed job.');
  }
  db.jobs = db.jobs.filter((j) => j.id !== jobId);
  saveLocalDb(db);
}

export async function toggleEmployerJobStatus(
  jobId: string,
  status: 'open' | 'paused'
): Promise<void> {
  if (getAppsScriptUrl()) {
    await callAppsScript('toggle_job_status', { jobId, status });
    return;
  }
  const db = loadLocalDb();
  const job = db.jobs.find((j) => j.id === jobId);
  if (!job) throw new Error('Job not found.');
  job.status = status;
  job.isPublic = status === 'open';
  job.updatedAt = new Date().toISOString();
  saveLocalDb(db);
}

export async function withdrawApplication(applicationId: string): Promise<void> {
  if (getAppsScriptUrl()) {
    await callAppsScript('withdraw_application', { applicationId });
    return;
  }
  const db = loadLocalDb();
  const app = db.applications.find((a) => a.id === applicationId);
  if (!app) throw new Error('Application not found.');
  if (app.status !== 'pending') {
    throw new Error('Only pending applications can be withdrawn.');
  }
  db.applications = db.applications.filter((a) => a.id !== applicationId);
  saveLocalDb(db);
}

export async function seedSampleLocalJobs(params: {
  employerId: string;
  employerName: string;
  employerVerified: boolean;
  center: { lat: number; lng: number };
}) {
  if (getAppsScriptUrl()) {
    await callAppsScript('seed_sample_jobs', { center: params.center });
    return;
  }
  const db = loadLocalDb();
  const now = new Date().toISOString();
  const samples: Array<{
    title: string;
    shopName: string;
    category: JobCategory;
    description: string;
    min: number;
    max: number;
    period: PayUnit;
    workersNeeded: number;
    shiftTime: string;
    address: string;
    landmark: string;
    city: string;
    dLat: number;
    dLng: number;
    skills: string[];
  }> = [
    {
      title: 'Counter Sales & Stock Helper',
      shopName: 'Shree Sai Electronics & Repairs',
      category: 'shops',
      description:
        'Assist walk-in customers with accessories, maintain shelf inventory, and help with evening billing counter tally.',
      min: 750,
      max: 950,
      period: 'daily',
      workersNeeded: 2,
      shiftTime: '10:00 AM - 7:30 PM',
      address: 'Shop 14, Main Market Road, Ganj',
      landmark: 'Near Bus Stand Chowk',
      city: 'Betul, Madhya Pradesh',
      dLat: 0.004,
      dLng: 0.006,
      skills: ['Customer Service', 'Hindi & English', 'Inventory'],
    },
    {
      title: 'Split AC Servicing & Wiring Check',
      shopName: 'Satpura Home Cooling Services',
      category: 'trades',
      description:
        'Routine foam jet servicing and voltage stabilizer check for two 1.5-ton split AC units at a clinic.',
      min: 1200,
      max: 1600,
      period: 'fixed',
      workersNeeded: 1,
      shiftTime: '11:00 AM - 3:00 PM',
      address: 'B-12 Commercial Plaza, Kothi Bazar',
      landmark: 'Near District Hospital Road',
      city: 'Betul, Madhya Pradesh',
      dLat: -0.006,
      dLng: 0.008,
      skills: ['AC Repair', 'Electrical', 'Own Toolkit'],
    },
    {
      title: 'Local Grocery & Parcel Delivery Rider',
      shopName: 'Apna Fresh Mart Betul',
      category: 'delivery',
      description:
        'Deliver pre-packed grocery crates within a 5 km radius on two-wheeler. Fuel allowance included.',
      min: 850,
      max: 1150,
      period: 'daily',
      workersNeeded: 3,
      shiftTime: '8:00 AM - 4:00 PM',
      address: 'Plot 7, Sadar Bazar Main Road',
      landmark: 'Next to State Bank ATM',
      city: 'Betul, Madhya Pradesh',
      dLat: 0.009,
      dLng: -0.007,
      skills: ['Two-Wheeler', 'Map Navigation', 'Punctual'],
    },
    {
      title: 'Clinic & Office Deep Cleaning Staff',
      shopName: 'SparkleCare Facility Services',
      category: 'cleaning',
      description:
        'Morning sanitization, floor mopping, glass wiping, and restroom disinfection for a dental clinic. Supplies provided.',
      min: 250,
      max: 350,
      period: 'hourly',
      workersNeeded: 2,
      shiftTime: '7:00 AM - 11:00 AM',
      address: 'C-18 Health Enclave, Civil Lines',
      landmark: 'Behind Collectorate Road',
      city: 'Betul, Madhya Pradesh',
      dLat: 0.002,
      dLng: -0.006,
      skills: ['Sanitization', 'Housekeeping', 'Floor Care'],
    },
    {
      title: 'Full-Time Billing & Tally Data Entry',
      shopName: 'Navkar Logistics & Traders Pvt. Ltd.',
      category: 'office',
      description:
        'Enter daily dispatch invoices into Tally Prime, verify GST challans, and coordinate parcel manifests.',
      min: 16000,
      max: 21000,
      period: 'monthly',
      workersNeeded: 1,
      shiftTime: '9:30 AM - 5:30 PM',
      address: '2nd Floor, Tikari Business Square',
      landmark: 'Near Railway Station Road',
      city: 'Betul, Madhya Pradesh',
      dLat: -0.004,
      dLng: -0.01,
      skills: ['Tally Prime', 'Excel', 'GST Invoicing'],
    },
  ];

  for (const s of samples) {
    const wr = buildWageRange(s.min, s.max, s.period);
    db.jobs.unshift({
      id: generateSafeId('job'),
      employerId: params.employerId,
      employerName: params.employerName,
      shopName: s.shopName,
      employerVerified: params.employerVerified,
      title: s.title,
      category: s.category,
      description: s.description,
      payAmount: wr.min,
      payUnit: wr.period,
      wage_range: wr,
      workersNeeded: s.workersNeeded,
      shiftTime: s.shiftTime,
      address: s.address,
      landmark: s.landmark,
      city: s.city,
      lat: Number((params.center.lat + s.dLat).toFixed(6)),
      lng: Number((params.center.lng + s.dLng).toFixed(6)),
      skills: s.skills,
      status: 'open',
      escrowStatus: 'funded',
      isPublic: true,
      createdAt: now,
      updatedAt: now,
    });
  }
  saveLocalDb(db);
}

export async function applyToJob(params: {
  job: Job;
  workerId: string;
  workerName: string;
  workerVerified: boolean;
  workerPhone?: string;
  note: string;
  eta: string;
}) {
  const cleanPhone = clipString(params.workerPhone || '', 24);
  if (getAppsScriptUrl()) {
    await callAppsScript('apply_job', {
      jobId: params.job.id,
      note: params.note,
      eta: params.eta,
      workerPhone: cleanPhone,
    });
    return;
  }
  const db = loadLocalDb();
  const now = new Date().toISOString();
  const workerRec = db.users.find((u) => u.uid === params.workerId);
  const eligibility = checkJobApplicationEligibility(workerRec?.publicProfile, workerRec?.privateUser);
  if (!eligibility.eligible) {
    throw new Error(eligibility.reason);
  }
  const resolvedPhone = cleanPhone || workerRec?.privateUser.phone || workerRec?.publicProfile.socialWhatsApp || '';
  if (cleanPhone && workerRec && !workerRec.privateUser.phone) {
    workerRec.privateUser.phone = cleanPhone;
    workerRec.privateUser.updatedAt = now;
  }
  db.applications.push({
    id: generateSafeId('app'),
    jobId: params.job.id,
    jobTitle: params.job.title,
    employerId: params.job.employerId,
    workerId: params.workerId,
    workerName: params.workerName,
    workerVerified: params.workerVerified,
    workerPhone: resolvedPhone,
    note: params.note || 'Ready to start on time.',
    eta: params.eta || '30 mins',
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  });
  db.notifications.unshift({
    id: generateSafeId('ntf'),
    recipientUid: params.job.employerId,
    senderUid: params.workerId,
    type: 'job_accepted',
    title: 'New worker applied for your job',
    message: `${params.workerName} applied for "${params.job.title}" (ETA: ${params.eta || '30 mins'}). Review their history & phone under My Work.`,
    read: false,
    targetView: 'my_work',
    jobId: params.job.id,
    createdAt: now,
  });
  saveLocalDb(db);
}

export async function confirmHireAndLockEscrow(params: {
  job: Job;
  applicationId: string;
  workerId: string;
  workerName: string;
  employerId: string;
  needsEscrowLock: boolean;
  jobAcceptanceFeePercent?: number;
  enableJobFees?: boolean;
}) {
  const passes = generateUniqueJobPasses({
    jobId: params.job.id,
    employerId: params.employerId,
    workerId: params.workerId,
  });
  const cfg = loadLocalCommerceConfig();
  const chargesEnabled =
    params.enableJobFees !== undefined ? params.enableJobFees : cfg.enableJobFees !== false;
  const feePct = chargesEnabled
    ? Math.min(
        50,
        Math.max(
          0,
          Number(
            params.jobAcceptanceFeePercent !== undefined
              ? params.jobAcceptanceFeePercent
              : cfg.jobAcceptanceFeePercent
          )
        )
      )
    : 0;
  if (getAppsScriptUrl()) {
    await callAppsScript('confirm_hire', {
      jobId: params.job.id,
      applicationId: params.applicationId,
      checkInPin: passes.checkInPin,
      checkInToken: passes.checkInToken,
      payoutPin: passes.payoutPin,
      payoutToken: passes.payoutToken,
      jobAcceptanceFeePercent: feePct,
      enableJobFees: chargesEnabled,
    });
    return;
  }
  const db = loadLocalDb();
  const now = new Date().toISOString();
  const app = db.applications.find((a) => a.id === params.applicationId);
  const job = db.jobs.find((j) => j.id === params.job.id);
  const workerRec = db.users.find((u) => u.uid === params.workerId);
  if (!hasVerifiedAadhaarKyc(workerRec?.publicProfile, workerRec?.privateUser)) {
    throw new Error(
      `Cannot hire ${params.workerName}: minimum Aadhaar KYC verification is mandatory before a worker can receive any job.`
    );
  }
  const feeAmount = chargesEnabled ? calculateJobAcceptanceFee(params.job.payAmount, feePct) : 0;
  const workerMetrics = computeWalletMetrics(params.workerId, db.transactions);

  if (chargesEnabled && feeAmount > 0 && workerMetrics.availableBalance < feeAmount) {
    db.notifications.unshift({
      id: generateSafeId('ntf'),
      recipientUid: params.workerId,
      senderUid: params.employerId,
      type: 'payment_released',
      title: 'Low Wallet Balance — Job Acceptance Blocked',
      message: `${params.job.shopName} tried to accept you for "${params.job.title}" (₹${params.job.payAmount}), which requires a ₹${feeAmount.toFixed(2)} (${feePct}%) wallet fee. Your available wallet balance is ₹${workerMetrics.availableBalance.toFixed(2)}. Add funds to your Wallet now!`,
      read: false,
      targetView: 'wallet',
      jobId: params.job.id,
      createdAt: now,
    });
    saveLocalDb(db);
    throw new Error(
      `${params.workerName}'s wallet balance is ₹${workerMetrics.availableBalance.toFixed(2)}, which is below the ₹${feeAmount.toFixed(2)} (${feePct}%) job acceptance fee. We have sent an urgent wallet top-up alert to the worker.`
    );
  }

  if (app) {
    app.status = 'accepted';
    app.updatedAt = now;
  }
  if (job) {
    const existingExtraIds = Array.isArray(job.extra?.assignedWorkerIds)
      ? (job.extra?.assignedWorkerIds as unknown[]).map((id) => String(id || '').trim()).filter(Boolean)
      : [];
    const acceptedWorkers = db.applications
      .filter(
        (a) =>
          a.jobId === job.id &&
          (a.status === 'accepted' || a.status === 'completed')
      )
      .map((a) => a.workerId);
    const hiredWorkerIds = Array.from(
      new Set<string>([
        ...existingExtraIds,
        ...(job.assignedWorkerId ? [job.assignedWorkerId] : []),
        ...acceptedWorkers,
        params.workerId,
      ].filter(Boolean))
    );
    const workersNeeded = Math.max(1, Number(job.workersNeeded) || 1);
    const hiredCount = hiredWorkerIds.length;
    const allSlotsFilled = hiredCount >= workersNeeded;

    job.status = allSlotsFilled ? 'assigned' : 'open';
    job.isPublic = !allSlotsFilled;
    job.escrowStatus = job.escrowStatus === 'funded' ? 'funded' : chargesEnabled ? 'funded' : 'waived';
    job.assignedWorkerId = params.workerId;
    job.assignedWorkerName =
      workersNeeded > 1 && hiredCount > 1
        ? `${params.workerName} (${hiredCount}/${workersNeeded} hired)`
        : params.workerName;
    job.extra = {
      ...(job.extra || {}),
      assignedWorkerIds: hiredWorkerIds,
    };
    job.checkInPin = passes.checkInPin;
    job.checkInToken = passes.checkInToken;
    job.payoutPin = passes.payoutPin;
    job.payoutToken = passes.payoutToken;
    job.updatedAt = now;
  }
  if (chargesEnabled && params.needsEscrowLock) {
    db.transactions.push({
      id: generateSafeId('tx'),
      fromUid: params.employerId,
      toUid: params.workerId,
      participantIds:
        params.employerId === params.workerId
          ? [params.employerId]
          : [params.employerId, params.workerId],
      jobId: params.job.id,
      type: 'escrow_lock',
      method: 'wallet',
      amount: params.job.payAmount,
      status: 'held',
      reference: `ESC-${params.job.id.slice(-6).toUpperCase()}`,
      label: `Escrow reserved for ${params.job.title}`,
      createdAt: now,
      updatedAt: now,
    });
  }
  if (feeAmount > 0) {
    db.transactions.push({
      id: generateSafeId('tx'),
      fromUid: params.workerId,
      toUid: 'platform_fee',
      participantIds: [params.workerId],
      jobId: params.job.id,
      type: 'platform_fee',
      method: 'wallet',
      amount: feeAmount,
      status: 'completed',
      reference: `FEE-${params.job.id.slice(-6).toUpperCase()}`,
      label: `${feePct}% job acceptance fee for ${params.job.title} (₹${params.job.payAmount})`,
      createdAt: now,
      updatedAt: now,
    });
  }
  const empRec = db.users.find((u) => u.uid === params.employerId);
  if (empRec) {
    empRec.publicProfile.lastWorkAt = now;
    empRec.privateUser.lastWorkAt = now;
  }
  db.notifications.unshift({
    id: generateSafeId('ntf'),
    recipientUid: params.workerId,
    senderUid: params.employerId,
    type: 'hire_confirmed',
    title: 'You are approved & hired!',
    message: `${params.job.shopName} approved you for "${params.job.title}".${feeAmount > 0 ? ` ₹${feeAmount.toFixed(2)} (${feePct}%) job acceptance fee deducted from your Wallet.` : ''} Show your Arrival QR or PIN ${passes.checkInPin} upon arrival.`,
    read: false,
    targetView: 'my_work',
    jobId: params.job.id,
    createdAt: now,
  });
  saveLocalDb(db);
}

export async function verifyShiftCheckIn(params: {
  job: Job;
  enteredPin?: string;
  scannedQr?: string;
  employerId: string;
}): Promise<{ checkedInAt: string }> {
  const passes = resolveTwoWayJobPasses(params.job);
  const expectedPin = resolveShiftCheckInPin(params.job);
  const cleanPin = params.scannedQr
    ? expectedPin
    : (params.enteredPin || '').replace(/\D+/g, '').slice(0, 4);

  if (params.scannedQr) {
    const check = validateScannedJobQr(params.scannedQr, { job: params.job, phase: 'CHK' });
    if (!check.valid) {
      throw new Error(check.error);
    }
  } else {
    if (cleanPin.length !== 4 || cleanPin !== expectedPin) {
      throw new Error('Incorrect 4-digit Arrival Check-In PIN. Scan the worker QR pass or enter the exact PIN shown on their My Shifts card.');
    }
  }

  const now = new Date().toISOString();
  if (getAppsScriptUrl()) {
    try {
      await callAppsScript('verify_checkin', {
        jobId: params.job.id,
        enteredPin: cleanPin,
        expectedPin,
        checkInToken: passes.checkInToken,
      });
      return { checkedInAt: now };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('unknown action')) {
        await callAppsScript('update_job', {
          jobId: params.job.id,
          status: 'in_progress',
          checkInPin: expectedPin,
          checkInToken: passes.checkInToken,
          checkedInAt: now,
        });
        return { checkedInAt: now };
      }
      throw err;
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 420));

  const db = loadLocalDb();
  const job = db.jobs.find((j) => j.id === params.job.id);
  if (job) {
    job.status = 'in_progress';
    job.checkInPin = expectedPin;
    job.checkInToken = passes.checkInToken;
    job.payoutPin = passes.payoutPin;
    job.payoutToken = passes.payoutToken;
    job.checkedInAt = now;
    job.updatedAt = now;
  }
  if (params.job.assignedWorkerId) {
    const workerRec = db.users.find((u) => u.uid === params.job.assignedWorkerId);
    if (workerRec) {
      workerRec.publicProfile.lastWorkAt = now;
      workerRec.privateUser.lastWorkAt = now;
    }
    db.notifications.unshift({
      id: generateSafeId('ntf'),
      recipientUid: params.job.assignedWorkerId,
      senderUid: params.employerId,
      type: 'hire_confirmed',
      title: 'Arrival Verified — Shift Started',
      message: `${params.job.shopName} verified your unique arrival pass for "${params.job.title}". Your shift is now officially In Progress.`,
      read: false,
      targetView: 'my_work',
      jobId: params.job.id,
      createdAt: now,
    });
  }
  saveLocalDb(db);
  return { checkedInAt: now };
}

export async function verifyEmployerPayoutPass(params: {
  job: Job;
  enteredPin?: string;
  scannedQr?: string;
  workerId: string;
}): Promise<{ payoutVerifiedAt: string }> {
  const passes = resolveTwoWayJobPasses(params.job);
  const expectedPin = resolveEmployerPayoutPin(params.job);
  const cleanPin = params.scannedQr
    ? expectedPin
    : (params.enteredPin || '').replace(/\D+/g, '').slice(0, 4);

  if (params.scannedQr) {
    const check = validateScannedJobQr(params.scannedQr, { job: params.job, phase: 'PAY' });
    if (!check.valid) {
      throw new Error(check.error);
    }
  } else {
    if (cleanPin.length !== 4 || cleanPin !== expectedPin) {
      throw new Error('Incorrect 4-digit Employer Payout PIN. Scan the Employer Completion QR or enter the exact PIN shown on their Hiring card.');
    }
  }

  const now = new Date().toISOString();
  if (getAppsScriptUrl()) {
    try {
      await callAppsScript('verify_payout', {
        jobId: params.job.id,
        enteredPin: cleanPin,
        expectedPin,
        payoutToken: passes.payoutToken,
      });
      return { payoutVerifiedAt: now };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('unknown action')) {
        await callAppsScript('update_job', {
          jobId: params.job.id,
          payoutPin: expectedPin,
          payoutToken: passes.payoutToken,
          payoutVerifiedAt: now,
        });
        return { payoutVerifiedAt: now };
      }
      throw err;
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 420));

  const db = loadLocalDb();
  const job = db.jobs.find((j) => j.id === params.job.id);
  if (job) {
    job.payoutPin = expectedPin;
    job.payoutToken = passes.payoutToken;
    job.payoutVerifiedAt = now;
    job.updatedAt = now;
  }
  db.notifications.unshift({
    id: generateSafeId('ntf'),
    recipientUid: params.job.employerId,
    senderUid: params.workerId,
    type: 'hire_confirmed',
    title: 'Employer Payout Pass Verified by Worker',
    message: `${params.job.assignedWorkerName || 'Worker'} verified your unique completion pass for "${params.job.title}". You can now release the shift payout.`,
    read: false,
    targetView: 'my_work',
    jobId: params.job.id,
    createdAt: now,
  });
  saveLocalDb(db);
  return { payoutVerifiedAt: now };
}

export async function sendJobInvite(params: {
  job: Job;
  workerUid: string;
  workerName: string;
  employerId: string;
  employerName: string;
  note?: string;
}): Promise<void> {
  const cleanNote = clipString(params.note || '', 240);
  if (getAppsScriptUrl()) {
    await callAppsScript('send_job_invite', {
      jobId: params.job.id,
      workerUid: params.workerUid,
      workerName: params.workerName,
      note: cleanNote,
    });
    return;
  }

  const db = loadLocalDb();
  const now = new Date().toISOString();
  db.notifications.unshift({
    id: generateSafeId('ntf'),
    recipientUid: params.workerUid,
    senderUid: params.employerId,
    type: 'job_invite',
    title: `Job Invite from ${params.job.shopName}`,
    message: `${params.employerName} invited you to apply for "${params.job.title}" (${params.job.city}).${cleanNote ? ` Note: ${cleanNote}` : ''}`,
    read: false,
    targetView: 'explore',
    jobId: params.job.id,
    createdAt: now,
  });
  saveLocalDb(db);
}

export async function completeJobAndReleaseEscrow(params: {
  job: Job;
  applicationId?: string;
  employerId: string;
  workerId: string;
  heldTxId?: string;
  finalAdjustmentAmount?: number;
  finalAdjustmentNote?: string;
}): Promise<{ finalTotalPaid: number; completedReceiptId: string }> {
  const baseWage = Math.max(0, Number(params.job.payAmount) || 0);
  const rawAdj = Number(params.finalAdjustmentAmount || 0);
  const adjustment = Number.isFinite(rawAdj)
    ? Math.max(-baseWage, Math.min(500000, Math.round(rawAdj)))
    : 0;
  const adjustmentNote = clipString(params.finalAdjustmentNote || '', 120);
  const finalTotalPaid = Math.max(0, baseWage + adjustment);
  const receiptId = `RM-${params.job.id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase() || 'SHIFT1'}`;

  if (getAppsScriptUrl()) {
    await callAppsScript('complete_job', {
      jobId: params.job.id,
      applicationId: params.applicationId,
      workerId: params.workerId,
      heldTxId: params.heldTxId,
      finalAdjustmentAmount: adjustment,
      finalAdjustmentNote: adjustmentNote,
      finalTotalPaid,
      completedReceiptId: receiptId,
    });
    return { finalTotalPaid, completedReceiptId: receiptId };
  }
  const db = loadLocalDb();
  const now = new Date().toISOString();
  const job = db.jobs.find((j) => j.id === params.job.id);
  if (job) {
    job.status = 'completed';
    job.escrowStatus = 'released';
    job.completedAt = now;
    job.finalAdjustmentAmount = adjustment;
    job.finalAdjustmentNote = adjustmentNote || undefined;
    job.finalTotalPaid = finalTotalPaid;
    job.completedReceiptId = receiptId;
    job.updatedAt = now;
  }
  const app = params.applicationId
    ? db.applications.find((a) => a.id === params.applicationId)
    : undefined;
  if (app) {
    app.status = 'completed';
    app.updatedAt = now;
  }
  const held = params.heldTxId
    ? db.transactions.find((t) => t.id === params.heldTxId)
    : undefined;
  if (held) {
    held.status = 'completed';
    held.updatedAt = now;
  }
  db.transactions.push({
    id: generateSafeId('tx'),
    fromUid: params.employerId,
    toUid: params.workerId,
    participantIds:
      params.employerId === params.workerId
        ? [params.employerId]
        : [params.employerId, params.workerId],
    jobId: params.job.id,
    type: 'escrow_release',
    method: 'wallet',
    amount: finalTotalPaid,
    status: 'completed',
    reference: receiptId,
    label: adjustment !== 0
      ? `Payout released for ${params.job.title} (incl. ${adjustment > 0 ? '+' : '-'}₹${Math.abs(adjustment)} ${adjustmentNote || 'adjustment'})`
      : `Payout released for ${params.job.title}`,
    createdAt: now,
    updatedAt: now,
  });
  const empUser = db.users.find((u) => u.uid === params.employerId);
  if (empUser) {
    empUser.publicProfile.lastWorkAt = now;
    empUser.privateUser.lastWorkAt = now;
  }
  const wrkUser = db.users.find((u) => u.uid === params.workerId);
  if (wrkUser) {
    wrkUser.publicProfile.lastWorkAt = now;
    wrkUser.privateUser.lastWorkAt = now;
  }
  db.notifications.unshift({
    id: generateSafeId('ntf'),
    recipientUid: params.workerId,
    senderUid: params.employerId,
    type: 'payment_released',
    title: 'Shift payout released to wallet',
    message: `₹${finalTotalPaid} released for "${params.job.title}" (Receipt #${receiptId}). You can now download the receipt & rate ${params.job.shopName} under My Shifts.`,
    read: false,
    targetView: 'wallet',
    jobId: params.job.id,
    createdAt: now,
  });
  saveLocalDb(db);
  return { finalTotalPaid, completedReceiptId: receiptId };
}

export async function recordWalletTransaction(params: {
  uid: string;
  type: 'deposit' | 'withdrawal';
  method: PaymentMethod;
  amount: number;
  reference: string;
  label: string;
}) {
  if (getAppsScriptUrl()) {
    await callAppsScript('wallet_transaction', params);
    return;
  }
  const db = loadLocalDb();
  const now = new Date().toISOString();
  db.transactions.push({
    id: generateSafeId('tx'),
    fromUid: params.uid,
    toUid: params.uid,
    participantIds: [params.uid],
    type: params.type,
    method: params.method,
    amount: Math.max(1, Math.min(500000, Math.round(params.amount))),
    status: 'completed',
    reference: params.reference,
    label: params.label,
    createdAt: now,
    updatedAt: now,
  });
  saveLocalDb(db);
}

export async function submitReview(params: {
  jobId: string;
  jobTitle: string;
  reviewerId: string;
  reviewerName: string;
  targetUid: string;
  targetName: string;
  rating: number;
  tags: string[];
  comment: string;
}) {
  const cleanComment = clipString((params.comment || '').trim(), 500);
  if (cleanComment.length < 3) {
    throw new Error('Please write a brief review description (at least 3 characters).');
  }
  if (getAppsScriptUrl()) {
    await callAppsScript('submit_review', { ...params, comment: cleanComment });
    return;
  }
  const db = loadLocalDb();
  if (
    params.jobId &&
    db.reviews.some(
      (r) =>
        r.jobId === params.jobId &&
        r.reviewerId === params.reviewerId &&
        r.targetUid === params.targetUid
    )
  ) {
    throw new Error('You have already submitted your rating for this completed shift.');
  }
  const rating = Math.max(1, Math.min(5, Math.round(params.rating || 5)));
  db.reviews.unshift({
    id: generateSafeId('rev'),
    jobId: params.jobId,
    jobTitle: params.jobTitle,
    reviewerId: params.reviewerId,
    reviewerName: params.reviewerName,
    targetUid: params.targetUid,
    targetName: params.targetName,
    rating,
    tags: params.tags.slice(0, 5),
    comment: cleanComment,
    isPublic: true,
    createdAt: new Date().toISOString(),
  });
  const targetUser = db.users.find((u) => u.uid === params.targetUid);
  if (targetUser) {
    const received = db.reviews.filter((r) => r.targetUid === params.targetUid);
    const total = received.reduce((sum, r) => sum + r.rating, 0);
    targetUser.publicProfile.ratingCount = received.length;
    targetUser.publicProfile.ratingAvg =
      received.length > 0 ? Math.round((total / received.length) * 10) / 10 : 0;
  }
  saveLocalDb(db);
}

export async function raiseJobDispute(params: {
  job: Job;
  reporterUid: string;
  reason: string;
  heldTxId?: string;
}) {
  if (getAppsScriptUrl()) {
    await callAppsScript('raise_dispute', {
      jobId: params.job.id,
      reason: params.reason,
      heldTxId: params.heldTxId,
    });
    return;
  }
  const db = loadLocalDb();
  const now = new Date().toISOString();
  const job = db.jobs.find((j) => j.id === params.job.id);
  if (job) {
    job.escrowStatus = 'disputed';
    job.disputeReason = params.reason;
    job.updatedAt = now;
  }
  const held = params.heldTxId
    ? db.transactions.find((t) => t.id === params.heldTxId)
    : undefined;
  if (held) {
    held.status = 'disputed';
    held.updatedAt = now;
  }
  saveLocalDb(db);
}

export async function toggleConnection(params: {
  existingConnectionId?: string;
  followerUid: string;
  targetUid: string;
  targetName: string;
  targetRole: UserRole;
}): Promise<boolean> {
  if (getAppsScriptUrl()) {
    const res = await callAppsScript<{ ok: boolean; added: boolean }>('toggle_connection', {
      targetUid: params.targetUid,
      targetName: params.targetName,
      targetRole: params.targetRole,
    });
    return Boolean(res.added);
  }
  const db = loadLocalDb();
  const idx = db.connections.findIndex(
    (c) => c.followerUid === params.followerUid && c.targetUid === params.targetUid
  );
  if (idx >= 0) {
    db.connections.splice(idx, 1);
    saveLocalDb(db);
    return false;
  }
  db.connections.push({
    id: generateSafeId('conn'),
    followerUid: params.followerUid,
    targetUid: params.targetUid,
    targetName: params.targetName,
    targetRole: params.targetRole,
    isPinned: false,
    createdAt: new Date().toISOString(),
  });
  saveLocalDb(db);
  return true;
}

const PINNED_WORKERS_LOCAL_KEY = 'rm_pinned_workers_v1';

export function loadLocalPinnedWorkerIds(ownerUid: string | null): string[] {
  if (!ownerUid) return [];
  try {
    const raw = localStorage.getItem(`${PINNED_WORKERS_LOCAL_KEY}_${ownerUid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveLocalPinnedWorkerIds(ownerUid: string, ids: string[]): void {
  try {
    localStorage.setItem(`${PINNED_WORKERS_LOCAL_KEY}_${ownerUid}`, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // Ignore storage errors
  }
}

export async function togglePinWorker(params: {
  followerUid: string;
  targetUid: string;
  targetName: string;
  targetRole: UserRole;
}): Promise<boolean> {
  if (params.followerUid === params.targetUid) {
    throw new Error('You cannot pin your own profile.');
  }

  // Always update instant local cache mirror for fast UX
  const currentLocal = new Set(loadLocalPinnedWorkerIds(params.followerUid));
  const nextPinnedOptimistic = !currentLocal.has(params.targetUid);
  if (nextPinnedOptimistic) currentLocal.add(params.targetUid);
  else currentLocal.delete(params.targetUid);
  saveLocalPinnedWorkerIds(params.followerUid, Array.from(currentLocal));

  if (getAppsScriptUrl()) {
    try {
      const res = await callAppsScript<{ ok: boolean; isPinned: boolean }>('toggle_pin_worker', {
        targetUid: params.targetUid,
        targetName: params.targetName,
        targetRole: params.targetRole,
      });
      const syncedSet = new Set(loadLocalPinnedWorkerIds(params.followerUid));
      if (res.isPinned) syncedSet.add(params.targetUid);
      else syncedSet.delete(params.targetUid);
      saveLocalPinnedWorkerIds(params.followerUid, Array.from(syncedSet));
      return Boolean(res.isPinned);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('Unknown action')) throw err;
      // Graceful local persistence if remote Apps Script hasn't been redeployed yet
      return nextPinnedOptimistic;
    }
  }

  const db = loadLocalDb();
  const existing = db.connections.find(
    (c) => c.followerUid === params.followerUid && c.targetUid === params.targetUid
  );
  if (existing) {
    existing.isPinned = !existing.isPinned;
    saveLocalDb(db);
    return Boolean(existing.isPinned);
  }
  db.connections.push({
    id: generateSafeId('conn'),
    followerUid: params.followerUid,
    targetUid: params.targetUid,
    targetName: params.targetName,
    targetRole: params.targetRole,
    isPinned: true,
    createdAt: new Date().toISOString(),
  });
  saveLocalDb(db);
  return true;
}

export async function markNotificationRead(notifId: string) {
  if (getAppsScriptUrl()) {
    await callAppsScript('mark_notification_read', { notifId });
    return;
  }
  const db = loadLocalDb();
  const n = db.notifications.find((x) => x.id === notifId);
  if (n) n.read = true;
  saveLocalDb(db);
}

export async function markAllNotificationsRead(uid: string) {
  if (getAppsScriptUrl()) {
    await callAppsScript('mark_all_notifications_read', {});
    return;
  }
  const db = loadLocalDb();
  db.notifications.forEach((n) => {
    if (n.recipientUid === uid) n.read = true;
  });
  saveLocalDb(db);
}

export async function toggleNotificationPin(notifId: string, nextPinned?: boolean): Promise<boolean> {
  if (getAppsScriptUrl()) {
    try {
      const res = await callAppsScript<{ ok: boolean; pinned?: boolean }>('update_notification_flags', {
        notifId,
        ...(nextPinned !== undefined ? { pinned: nextPinned } : { togglePin: true }),
      });
      if (typeof res.pinned === 'boolean') return res.pinned;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!/Unknown action/i.test(msg)) {
        throw err;
      }
    }
  }
  const db = loadLocalDb();
  const n = db.notifications.find((x) => x.id === notifId);
  const resolved = nextPinned !== undefined ? nextPinned : !n?.pinned;
  if (n) {
    n.pinned = resolved;
  }
  saveLocalDb(db);
  return resolved;
}

export async function toggleNotificationSave(notifId: string, nextSaved?: boolean): Promise<boolean> {
  if (getAppsScriptUrl()) {
    try {
      const res = await callAppsScript<{ ok: boolean; saved?: boolean }>('update_notification_flags', {
        notifId,
        ...(nextSaved !== undefined ? { saved: nextSaved } : { toggleSave: true }),
      });
      if (typeof res.saved === 'boolean') return res.saved;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!/Unknown action/i.test(msg)) {
        throw err;
      }
    }
  }
  const db = loadLocalDb();
  const n = db.notifications.find((x) => x.id === notifId);
  const resolved = nextSaved !== undefined ? nextSaved : !n?.saved;
  if (n) {
    n.saved = resolved;
  }
  saveLocalDb(db);
  return resolved;
}

// ==================== GOOGLE DRIVE SUBFOLDERS, COMPRESSION & FILE CRUD ====================

async function compressImageFile(
  file: File,
  category?: DriveFileCategory
): Promise<{
  blob: Blob;
  mimeType: string;
  fileName: string;
  originalBytes: number;
  compressedBytes: number;
}> {
  if (
    !file.type.startsWith('image/') ||
    file.type === 'image/svg+xml' ||
    file.type === 'image/gif'
  ) {
    return {
      blob: file,
      mimeType: file.type || 'application/octet-stream',
      fileName: file.name,
      originalBytes: file.size,
      compressedBytes: file.size,
    };
  }

  // Always compress every uploaded image strictly to <= 50 KB (51,200 bytes)
  const initialMaxDim = category === 'kyc_document' ? 1120 : 960;
  const compressed = await compressImageToMaxKb(file, {
    maxBytes: MAX_COMPRESSED_IMAGE_BYTES,
    initialMaxDim,
  });
  return {
    blob: compressed.file,
    mimeType: compressed.file.type,
    fileName: compressed.file.name,
    originalBytes: compressed.originalBytes,
    compressedBytes: compressed.compressedBytes,
  };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Unable to read selected file.'));
    reader.readAsDataURL(blob);
  });
}

export async function listDriveFoldersViaScript(): Promise<DriveFolderInfo[]> {
  if (getAppsScriptUrl()) {
    const res = await callAppsScript<{
      ok: boolean;
      folders: DriveFolderInfo[];
    }>('drive_folders_list', {});
    return res.folders || [];
  }

  const db = loadLocalDb();
  const counts: Record<string, number> = {};
  for (const f of db.driveFiles) {
    if (!localCurrentUid || f.ownerUid === localCurrentUid) {
      const fn = f.folderName || DRIVE_CATEGORY_FOLDERS[f.category] || 'General';
      counts[fn] = (counts[fn] || 0) + 1;
    }
  }
  return db.customFolders.map((folder) => ({
    ...folder,
    fileCount: counts[folder.name] || 0,
  }));
}

export async function ensureDriveFolderViaScript(folderName: string): Promise<DriveFolderInfo> {
  const clean = sanitizeFolderNameClient(folderName);
  if (clean.length < 2) {
    throw new Error('Folder name must be at least 2 characters.');
  }
  if (isLiveAppsScriptSession()) {
    try {
      const res = await callAppsScript<{ ok: boolean; folder: DriveFolderInfo }>(
        'ensure_drive_folder',
        { folderName: clean }
      );
      return res.folder;
    } catch (err) {
      if (!isGoogleAuthBridgePendingError(err)) throw err;
      warnGoogleAuthBridgePending(err);
    }
  }

  const db = loadLocalDb();
  const existing = db.customFolders.find((f) => f.name.toLowerCase() === clean.toLowerCase());
  if (existing) return existing;
  const created: DriveFolderInfo = {
    id: generateSafeId('fld'),
    name: clean,
    url: '',
    fileCount: 0,
  };
  db.customFolders.push(created);
  saveLocalDb(db);
  return created;
}

export async function uploadDriveFileViaScript(params: {
  file: File;
  category: DriveFileCategory;
  folderName?: string;
  setAsAvatar?: boolean;
}): Promise<DriveStoredFile> {
  if (params.file.size > 15 * 1024 * 1024) {
    throw new Error('Please choose a file smaller than 15 MB.');
  }

  const prepared = await compressImageFile(params.file, params.category);
  if (prepared.blob.size > 5 * 1024 * 1024) {
    throw new Error('File exceeds the 5 MB limit for Apps Script Google Drive upload.');
  }

  if (isLiveAppsScriptSession()) {
    const base64Data = await blobToBase64(prepared.blob);
    try {
      const res = await callAppsScript<{ ok: boolean; file: DriveStoredFile }>('drive_upload', {
        fileName: prepared.fileName,
        mimeType: prepared.mimeType,
        category: params.category,
        folderName: params.folderName ? sanitizeFolderNameClient(params.folderName) : undefined,
        base64Data,
        setAsAvatar: Boolean(params.setAsAvatar),
      });
      void syncDriveMediaRecordToFirestore(res.file);
      return res.file;
    } catch (err) {
      if (!isGoogleAuthBridgePendingError(err)) throw err;
      warnGoogleAuthBridgePending(err);
    }
  }

  // Local preview fallback
  const db = loadLocalDb();
  const targetFolder = params.folderName
    ? sanitizeFolderNameClient(params.folderName)
    : DRIVE_CATEGORY_FOLDERS[params.category];
  if (!db.customFolders.some((f) => f.name === targetFolder)) {
    db.customFolders.push({
      id: generateSafeId('fld'),
      name: targetFolder,
      url: '',
      fileCount: 0,
    });
  }
  const base64Data = await blobToBase64(prepared.blob);
  const dataUrl =
    prepared.mimeType.startsWith('image/') && prepared.blob.size < 400 * 1024
      ? `data:${prepared.mimeType};base64,${base64Data}`
      : '';
  const created: DriveStoredFile = {
    id: generateSafeId('drv'),
    ownerUid: localCurrentUid || 'local',
    category: params.category,
    name: prepared.fileName,
    mimeType: prepared.mimeType,
    size: String(prepared.blob.size),
    thumbnailLink: dataUrl,
    createdTime: new Date().toISOString(),
    folderName: targetFolder,
    folderId: `local_fld_${targetFolder}`,
  };
  db.driveFiles.push(created);
  if (params.setAsAvatar && dataUrl && localCurrentUid) {
    const u = db.users.find((x) => x.uid === localCurrentUid);
    if (u) {
      u.publicProfile.avatarUrl = dataUrl;
      if (memorySessionToken && memorySessionToken.startsWith('local_')) {
        await persistDurableAuthSession({
          token: memorySessionToken,
          uid: u.uid,
          user: buildLocalAuthUser(u),
          publicProfile: u.publicProfile,
          privateUser: u.privateUser,
        });
      }
    }
  }
  saveLocalDb(db);
  void syncDriveMediaRecordToFirestore(created);
  return created;
}

export async function updateDriveFileViaScript(params: {
  fileId: string;
  name?: string;
  category?: DriveFileCategory;
  folderName?: string;
}): Promise<DriveStoredFile | null> {
  if (isLiveAppsScriptSession()) {
    try {
      const res = await callAppsScript<{ ok: boolean; file: DriveStoredFile | null }>('drive_update', {
        fileId: params.fileId,
        name: params.name,
        category: params.category,
        folderName: params.folderName ? sanitizeFolderNameClient(params.folderName) : undefined,
      });
      if (res.file) {
        void syncDriveMediaRecordToFirestore(res.file);
      }
      return res.file || null;
    } catch (err) {
      if (!isGoogleAuthBridgePendingError(err)) throw err;
      warnGoogleAuthBridgePending(err);
    }
  }

  const db = loadLocalDb();
  const file = db.driveFiles.find((f) => f.id === params.fileId);
  if (!file) throw new Error('File not found.');
  if (params.name?.trim()) file.name = clipString(params.name.trim(), 140);
  if (params.category) {
    file.category = params.category;
    file.folderName = params.folderName
      ? sanitizeFolderNameClient(params.folderName)
      : DRIVE_CATEGORY_FOLDERS[params.category];
  } else if (params.folderName?.trim()) {
    file.folderName = sanitizeFolderNameClient(params.folderName);
  }
  if (file.folderName && !db.customFolders.some((f) => f.name === file.folderName)) {
    db.customFolders.push({
      id: generateSafeId('fld'),
      name: file.folderName,
      url: '',
      fileCount: 0,
    });
  }
  saveLocalDb(db);
  void syncDriveMediaRecordToFirestore(file);
  return file;
}

export async function getDriveFileViaScript(
  fileId: string,
  includeDataUrl = false
): Promise<{ file: DriveStoredFile | null; dataUrl?: string }> {
  const cleanId = String(fileId || '').trim();
  if (!cleanId) return { file: null };
  if (isLiveAppsScriptSession()) {
    try {
      const res = await callAppsScript<{
        ok: boolean;
        file?: DriveStoredFile | null;
        dataUrl?: string;
      }>('drive_get', { fileId: cleanId, includeDataUrl });
      if (res.file) {
        void syncDriveMediaRecordToFirestore(res.file);
      }
      return { file: res.file || null, dataUrl: res.dataUrl };
    } catch (err) {
      if (!isGoogleAuthBridgePendingError(err)) throw err;
      warnGoogleAuthBridgePending(err);
    }
  }
  const db = loadLocalDb();
  const localFile = db.driveFiles.find((f) => f.id === cleanId) || null;
  return {
    file: localFile,
    dataUrl: includeDataUrl ? localFile?.thumbnailLink : undefined,
  };
}

export async function deleteDriveFileViaScript(fileId: string): Promise<void> {
  if (isLiveAppsScriptSession()) {
    try {
      await callAppsScript('drive_delete', { fileId });
      void deleteDriveMediaRecordFromFirestore(fileId);
      return;
    } catch (err) {
      if (!isGoogleAuthBridgePendingError(err)) throw err;
      warnGoogleAuthBridgePending(err);
    }
  }
  const db = loadLocalDb();
  const targetFile = db.driveFiles.find((f) => f.id === fileId);
  if (targetFile && targetFile.category === 'kyc_document') {
    const owner = db.users.find((u) => u.uid === targetFile.ownerUid);
    if (
      owner &&
      owner.privateUser.verificationStatus === 'verified' &&
      (owner.privateUser.aadhaarFrontFileId === fileId ||
        owner.privateUser.aadhaarBackFileId === fileId)
    ) {
      throw new Error('Verified Aadhaar KYC photos are locked by Admin and cannot be deleted.');
    }
  }
  db.driveFiles = db.driveFiles.filter((f) => f.id !== fileId);
  saveLocalDb(db);
  void deleteDriveMediaRecordFromFirestore(fileId);
}

export async function saveUserBackupViaScript(): Promise<DriveStoredFile> {
  if (isLiveAppsScriptSession()) {
    try {
      const res = await callAppsScript<{ ok: boolean; file: DriveStoredFile }>('save_user_backup', {});
      return res.file;
    } catch (err) {
      if (!isGoogleAuthBridgePendingError(err)) throw err;
      warnGoogleAuthBridgePending(err);
    }
  }
  const db = loadLocalDb();
  const created: DriveStoredFile = {
    id: generateSafeId('bkp'),
    ownerUid: localCurrentUid || 'local',
    category: 'user_record',
    name: `RozgarMap_Backup_${new Date().toISOString().slice(0, 10)}.json`,
    mimeType: 'application/json',
    size: '2048',
    createdTime: new Date().toISOString(),
    folderName: DRIVE_CATEGORY_FOLDERS.user_record,
    folderId: `local_fld_${DRIVE_CATEGORY_FOLDERS.user_record}`,
  };
  db.driveFiles.push(created);
  saveLocalDb(db);
  return created;
}

const LOCAL_CLEANUP_META_KEY = 'rm_drive_cleanup_meta_v1';

const CATEGORY_DISPLAY_NAMES: Record<DriveFileCategory, string> = {
  shop_photo: 'Job & Worksite Photos',
  profile_photo: 'Profile Photos',
  kyc_document: 'Aadhaar & KYC Private',
  work_proof: 'Work Proofs & Receipts',
  user_record: 'Account Backups',
  app_icon: 'Developer App Icons',
};

export function buildStorageStatsFromFiles(
  files: DriveStoredFile[],
  meta?: { cleanupTriggerActive?: boolean; lastCleanupAt?: string; lastCleanupDeletedCount?: number }
): DriveStorageStats {
  const order: DriveFileCategory[] = [
    'shop_photo',
    'profile_photo',
    'kyc_document',
    'work_proof',
    'user_record',
    'app_icon',
  ];
  const map = new Map<DriveFileCategory, StorageCategoryBreakdown>();
  for (const cat of order) {
    map.set(cat, {
      category: cat,
      label: CATEGORY_DISPLAY_NAMES[cat],
      fileCount: 0,
      totalBytes: 0,
    });
  }
  let totalBytes = 0;
  for (const f of files) {
    const bytes = Math.max(0, Number(f.size || 0) || 0);
    totalBytes += bytes;
    const entry = map.get(f.category) || map.get('work_proof')!;
    entry.fileCount += 1;
    entry.totalBytes += bytes;
  }
  return {
    totalFiles: files.length,
    totalBytes,
    categories: order.map((c) => map.get(c)!),
    cleanupTriggerActive: Boolean(meta?.cleanupTriggerActive),
    lastCleanupAt: meta?.lastCleanupAt,
    lastCleanupDeletedCount: meta?.lastCleanupDeletedCount,
  };
}

export async function fetchDriveStorageStats(
  fallbackFiles: DriveStoredFile[]
): Promise<DriveStorageStats> {
  if (getAppsScriptUrl()) {
    try {
      const res = await callAppsScript<{
        ok: boolean;
        stats: DriveStorageStats;
      }>('get_storage_stats', {});
      if (res.stats) return res.stats;
    } catch {
      // Fallback cleanly to client-derived stats if older script is deployed
    }
  }
  let localMeta: {
    cleanupTriggerActive?: boolean;
    lastCleanupAt?: string;
    lastCleanupDeletedCount?: number;
  } = {};
  try {
    const raw = localStorage.getItem(LOCAL_CLEANUP_META_KEY);
    if (raw) localMeta = JSON.parse(raw);
  } catch {
    // Ignore
  }
  return buildStorageStatsFromFiles(fallbackFiles, localMeta);
}

export async function setupAutoCleanupTrigger(): Promise<{
  cleanupTriggerActive: boolean;
  message: string;
}> {
  if (getAppsScriptUrl()) {
    try {
      const res = await callAppsScript<{
        ok: boolean;
        cleanupTriggerActive: boolean;
        message?: string;
      }>('setup_cleanup_trigger', {});
      return {
        cleanupTriggerActive: Boolean(res.cleanupTriggerActive),
        message:
          res.message ||
          'Daily Google Apps Script auto-cleanup trigger installed. Completed job photos older than 7 days will be automatically deleted from Google Drive.',
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('Unknown action')) {
        throw new Error(
          'Please redeploy the updated Apps Script Code.gs once to activate the daily Google Drive auto-cleanup trigger.'
        );
      }
      throw err;
    }
  }

  try {
    const existing = JSON.parse(localStorage.getItem(LOCAL_CLEANUP_META_KEY) || '{}');
    localStorage.setItem(
      LOCAL_CLEANUP_META_KEY,
      JSON.stringify({ ...existing, cleanupTriggerActive: true })
    );
  } catch {
    // Ignore
  }
  return {
    cleanupTriggerActive: true,
    message: '7-day auto-cleanup schedule enabled in Local Preview Mode.',
  };
}

export async function runExpiredJobPhotosCleanup(): Promise<DriveCleanupResult> {
  if (getAppsScriptUrl()) {
    try {
      const res = await callAppsScript<{
        ok: boolean;
        result: DriveCleanupResult;
      }>('cleanup_expired_job_photos', {});
      if (res.result) return res.result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('Unknown action')) {
        throw new Error(
          'Please redeploy the updated Apps Script Code.gs to run server-side 7-day Google Drive cleanup.'
        );
      }
      throw err;
    }
  }

  const db = loadLocalDb();
  const expiries = computeCompletedJobPhotoExpiries(db.jobs);
  const expired = expiries.filter((item) => item.isExpired);
  let deletedFilesCount = 0;
  let cleanedJobsCount = 0;
  let freedBytes = 0;
  const now = new Date().toISOString();

  for (const item of expired) {
    const job = db.jobs.find((j) => j.id === item.jobId);
    if (!job) continue;
    const fileIdSet = new Set(item.driveFileIds);
    const beforeFiles = db.driveFiles.length;
    db.driveFiles = db.driveFiles.filter((f) => {
      if (fileIdSet.has(f.id)) {
        freedBytes += Number(f.size || 0) || 0;
        return false;
      }
      return true;
    });
    const removedDriveCount = beforeFiles - db.driveFiles.length;
    deletedFilesCount += Math.max(removedDriveCount, job.workPhotos?.length || 0);
    job.workPhotos = [];
    job.updatedAt = now;
    cleanedJobsCount += 1;
  }

  saveLocalDb(db);
  try {
    const existing = JSON.parse(localStorage.getItem(LOCAL_CLEANUP_META_KEY) || '{}');
    localStorage.setItem(
      LOCAL_CLEANUP_META_KEY,
      JSON.stringify({
        ...existing,
        lastCleanupAt: now,
        lastCleanupDeletedCount: deletedFilesCount,
      })
    );
  } catch {
    // Ignore
  }
  return {
    deletedFilesCount,
    cleanedJobsCount,
    freedBytes,
    cleanedAt: now,
  };
}

// ==================== UNIVERSAL ENGINE v2 (ZERO-REDEPLOY CLIENT SDK) ====================

export const EXPECTED_UNIVERSAL_ENGINE_VERSION = 2;

export const EXPECTED_UNIVERSAL_CAPABILITIES = [
  'auto_sheets',
  'auto_columns',
  'collection_policies',
  'structured_query',
  'collection_upsert',
  'core_extra_fields',
  'atomic_batch',
  'dynamic_drive_folders',
  'universal_kv',
  'universal_notifications',
] as const;

const ALL_COLLECTION_POLICIES: CollectionAccessPolicy[] = [
  'public_read_auth_write',
  'owner_only',
  'admin_only',
  'public_read_admin_write',
  'auth_read_owner_write',
];

function buildLocalCollectionsList(db: LocalDb): DynamicCollectionMeta[] {
  const list: DynamicCollectionMeta[] = [
    {
      name: 'Users',
      headers: ['uid', 'email', 'displayName', 'role', 'city', 'verificationStatus', 'extraJson'],
      rowCount: db.users.length,
      isCore: true,
      isReserved: true,
      policy: 'admin_only',
    },
    {
      name: 'Jobs',
      headers: ['id', 'title', 'shopName', 'category', 'city', 'payAmount', 'status', 'extraJson'],
      rowCount: db.jobs.length,
      isCore: true,
      policy: 'public_read_admin_write',
    },
    {
      name: 'Applications',
      headers: ['id', 'jobTitle', 'workerName', 'eta', 'status', 'extraJson'],
      rowCount: db.applications.length,
      isCore: true,
      policy: 'admin_only',
    },
    {
      name: 'Reviews',
      headers: ['id', 'jobTitle', 'reviewerName', 'targetName', 'rating', 'comment', 'extraJson'],
      rowCount: db.reviews.length,
      isCore: true,
      policy: 'public_read_admin_write',
    },
    {
      name: 'Drive_Files',
      headers: ['id', 'name', 'category', 'folderName', 'mimeType', 'size'],
      rowCount: db.driveFiles.length,
      isCore: true,
      policy: 'admin_only',
    },
  ];
  for (const [name, sheet] of Object.entries(db.customCollections)) {
    list.push({
      name,
      headers: sheet.headers,
      rowCount: sheet.rows.length,
      isCore: false,
      policy: sheet.policy || 'owner_only',
      description: sheet.description || '',
      updatedAt: sheet.updatedAt || '',
    });
  }
  return list;
}

export async function fetchUniversalCapabilities(): Promise<UniversalEngineCapabilities> {
  if (!getAppsScriptUrl()) {
    const db = loadLocalDb();
    return {
      connected: false,
      status: 'local_preview',
      engineVersion: EXPECTED_UNIVERSAL_ENGINE_VERSION,
      expectedVersion: EXPECTED_UNIVERSAL_ENGINE_VERSION,
      engineName: 'Local Browser Preview (Connect Apps Script to go live)',
      zeroRedeployReady: false,
      capabilities: [...EXPECTED_UNIVERSAL_CAPABILITIES],
      validPolicies: ALL_COLLECTION_POLICIES,
      collections: buildLocalCollectionsList(db),
      serverTime: new Date().toISOString(),
    };
  }

  try {
    const res = await callAppsScript<{
      ok: boolean;
      engineVersion?: number;
      engineName?: string;
      zeroRedeployReady?: boolean;
      capabilities?: string[];
      validPolicies?: CollectionAccessPolicy[];
      dataVersion?: string;
      spreadsheetId?: string;
      spreadsheetUrl?: string;
      folderId?: string;
      folderUrl?: string;
      collections?: DynamicCollectionMeta[];
      serverTime?: string;
    }>('universal_capabilities', {});

    const ver = Number(res.engineVersion) || 1;
    const ready = ver >= EXPECTED_UNIVERSAL_ENGINE_VERSION && Boolean(res.zeroRedeployReady);
    return {
      connected: true,
      status: ready ? 'ready' : 'upgrade_required',
      engineVersion: ver,
      expectedVersion: EXPECTED_UNIVERSAL_ENGINE_VERSION,
      engineName: res.engineName || (ready ? 'Work Workers Universal Engine v2' : 'Legacy Apps Script v1'),
      zeroRedeployReady: ready,
      capabilities: Array.isArray(res.capabilities) ? res.capabilities : [],
      validPolicies: Array.isArray(res.validPolicies) ? res.validPolicies : ALL_COLLECTION_POLICIES,
      dataVersion: res.dataVersion,
      spreadsheetId: res.spreadsheetId,
      spreadsheetUrl: res.spreadsheetUrl,
      folderId: res.folderId,
      folderUrl: res.folderUrl,
      collections: Array.isArray(res.collections) ? res.collections : [],
      serverTime: res.serverTime,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // If the live deployment responded with "Unknown action: universal_capabilities", it is an older v1 script!
    if (msg.toLowerCase().includes('unknown action')) {
      let legacyCollections: DynamicCollectionMeta[] = [];
      try {
        legacyCollections = await listCollections();
      } catch {
        legacyCollections = [];
      }
      return {
        connected: true,
        status: 'upgrade_required',
        engineVersion: 1,
        expectedVersion: EXPECTED_UNIVERSAL_ENGINE_VERSION,
        engineName: 'Legacy Apps Script (v1 — One-Time Universal Upgrade Required)',
        zeroRedeployReady: false,
        capabilities: ['auto_sheets', 'auto_columns'],
        validPolicies: ALL_COLLECTION_POLICIES,
        collections: legacyCollections,
      };
    }
    return {
      connected: false,
      status: 'error',
      engineVersion: 0,
      expectedVersion: EXPECTED_UNIVERSAL_ENGINE_VERSION,
      engineName: 'Apps Script Connection Error',
      zeroRedeployReady: false,
      capabilities: [],
      validPolicies: ALL_COLLECTION_POLICIES,
      collections: [],
      error: msg,
    };
  }
}

export async function listCollections(): Promise<DynamicCollectionMeta[]> {
  if (getAppsScriptUrl()) {
    const res = await callAppsScript<{
      ok: boolean;
      collections: DynamicCollectionMeta[];
    }>('collection_list', {});
    return res.collections || [];
  }

  const db = loadLocalDb();
  return buildLocalCollectionsList(db).filter((c) => !c.isReserved);
}

export async function ensureCollection(
  collection: string,
  columns: string[],
  opts?: { policy?: CollectionAccessPolicy; description?: string }
): Promise<{ collection: DynamicCollectionMeta; created: boolean }> {
  const cleanName = sanitizeSheetNameClient(collection);
  const cleanCols = columns.map(sanitizeColumnNameClient).filter(Boolean);

  if (getAppsScriptUrl()) {
    const res = await callAppsScript<{
      ok: boolean;
      collection: DynamicCollectionMeta;
      created: boolean;
    }>('ensure_collection', {
      collection: cleanName,
      columns: cleanCols,
      policy: opts?.policy,
      description: opts?.description,
    });
    return { collection: res.collection, created: res.created };
  }

  const db = loadLocalDb();
  const base = ['id', 'ownerUid', 'createdAt', 'updatedAt'];
  const existing = db.customCollections[cleanName];
  const now = new Date().toISOString();
  if (!existing) {
    const headers = [...base, ...cleanCols.filter((c) => !base.includes(c))];
    const policy = opts?.policy || 'owner_only';
    db.customCollections[cleanName] = {
      headers,
      rows: [],
      policy,
      description: opts?.description || '',
      updatedAt: now,
    };
    saveLocalDb(db);
    return {
      collection: {
        name: cleanName,
        headers,
        rowCount: 0,
        isCore: false,
        policy,
        description: opts?.description || '',
        updatedAt: now,
      },
      created: true,
    };
  }
  for (const c of cleanCols) {
    if (!existing.headers.includes(c)) existing.headers.push(c);
  }
  if (opts?.policy) existing.policy = opts.policy;
  if (opts?.description !== undefined) existing.description = opts.description;
  existing.updatedAt = now;
  saveLocalDb(db);
  return {
    collection: {
      name: cleanName,
      headers: existing.headers,
      rowCount: existing.rows.length,
      isCore: false,
      policy: existing.policy || 'owner_only',
      description: existing.description || '',
      updatedAt: existing.updatedAt,
    },
    created: false,
  };
}

export async function universalSetCollectionPolicy(params: {
  collection: string;
  policy: CollectionAccessPolicy;
  description?: string;
}): Promise<{ collection: string; policy: CollectionAccessPolicy; description: string }> {
  const cleanName = sanitizeSheetNameClient(params.collection);
  if (getAppsScriptUrl()) {
    const res = await callAppsScript<{
      ok: boolean;
      policyRecord: { collection: string; policy: CollectionAccessPolicy; description: string };
    }>('universal_set_policy', {
      collection: cleanName,
      policy: params.policy,
      description: params.description || '',
    });
    return res.policyRecord;
  }

  const db = loadLocalDb();
  const sheet = db.customCollections[cleanName];
  if (!sheet) throw new Error(`Collection "${cleanName}" not found.`);
  sheet.policy = params.policy;
  if (params.description !== undefined) sheet.description = params.description;
  sheet.updatedAt = new Date().toISOString();
  saveLocalDb(db);
  return { collection: cleanName, policy: params.policy, description: sheet.description || '' };
}

function matchesWhereClient(row: DynamicRecord, clause: UniversalWhereClause): boolean {
  const rawVal = row[clause.field];
  const op = clause.op || 'eq';
  const target = clause.value;
  if (op === 'eq') return String(rawVal ?? '') === String(target ?? '');
  if (op === 'neq') return String(rawVal ?? '') !== String(target ?? '');
  if (op === 'contains') return String(rawVal ?? '').toLowerCase().includes(String(target ?? '').toLowerCase());
  if (op === 'in') return Array.isArray(target) && target.map(String).includes(String(rawVal ?? ''));
  if (op === 'gte' || op === 'lte') {
    const na = Number(rawVal);
    const nb = Number(target);
    if (!Number.isNaN(na) && !Number.isNaN(nb) && rawVal !== '' && target !== '') {
      return op === 'gte' ? na >= nb : na <= nb;
    }
    return op === 'gte' ? String(rawVal ?? '') >= String(target ?? '') : String(rawVal ?? '') <= String(target ?? '');
  }
  return true;
}

export async function fetchCollectionRecords(params: {
  collection: string;
  search?: string;
  where?: UniversalWhereClause[];
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  ownerOnly?: boolean;
  aggregate?: UniversalAggregateQuery;
  page?: number;
  pageSize?: number;
}): Promise<{
  collection: string;
  policy?: CollectionAccessPolicy;
  headers: string[];
  rows: DynamicRecord[];
  total: number;
  page: number;
  pageSize: number;
  aggregate?: UniversalAggregateResult;
}> {
  const cleanName = sanitizeSheetNameClient(params.collection);
  const page = Math.max(1, params.page || 1);
  const pageSize = Math.max(1, Math.min(200, params.pageSize || 50));

  if (getAppsScriptUrl()) {
    const res = await callAppsScript<{
      ok: boolean;
      collection: string;
      policy?: CollectionAccessPolicy;
      headers: string[];
      rows: DynamicRecord[];
      total: number;
      page: number;
      pageSize: number;
      aggregate?: UniversalAggregateResult;
    }>('collection_fetch', {
      collection: cleanName,
      search: params.search || '',
      where: params.where,
      sortBy: params.sortBy,
      sortDir: params.sortDir,
      ownerOnly: params.ownerOnly,
      aggregate: params.aggregate,
      page,
      pageSize,
    });
    return {
      collection: res.collection,
      policy: res.policy,
      headers: res.headers || [],
      rows: res.rows || [],
      total: res.total || 0,
      page: res.page || page,
      pageSize: res.pageSize || pageSize,
      aggregate: res.aggregate,
    };
  }

  const db = loadLocalDb();
  let headers: string[] = [];
  let rawRows: DynamicRecord[] = [];
  let policy: CollectionAccessPolicy = 'owner_only';

  if (cleanName === 'Jobs') {
    headers = ['id', 'title', 'shopName', 'category', 'city', 'payAmount', 'status'];
    policy = 'public_read_admin_write';
    rawRows = db.jobs.map((j) => ({
      id: j.id,
      ownerUid: j.employerId,
      title: j.title,
      shopName: j.shopName,
      category: j.category,
      city: j.city,
      payAmount: j.payAmount,
      status: j.status,
      createdAt: j.createdAt || '',
    }));
  } else if (cleanName === 'Applications') {
    headers = ['id', 'jobTitle', 'workerName', 'eta', 'status'];
    policy = 'admin_only';
    rawRows = db.applications.map((a) => ({
      id: a.id,
      ownerUid: a.workerId,
      jobTitle: a.jobTitle,
      workerName: a.workerName,
      eta: a.eta,
      status: a.status,
      createdAt: a.createdAt || '',
    }));
  } else if (cleanName === 'Reviews') {
    headers = ['id', 'jobTitle', 'reviewerName', 'targetName', 'rating', 'comment'];
    policy = 'public_read_admin_write';
    rawRows = db.reviews.map((r) => ({
      id: r.id,
      ownerUid: r.reviewerId,
      jobTitle: r.jobTitle,
      reviewerName: r.reviewerName,
      targetName: r.targetName,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt || '',
    }));
  } else if (cleanName === 'Drive_Files') {
    headers = ['id', 'name', 'category', 'folderName', 'mimeType', 'size'];
    policy = 'admin_only';
    rawRows = db.driveFiles.map((f) => ({
      id: f.id,
      ownerUid: f.ownerUid || '',
      name: f.name,
      category: f.category,
      folderName: f.folderName || DRIVE_CATEGORY_FOLDERS[f.category],
      mimeType: f.mimeType,
      size: f.size || '',
      createdAt: f.createdTime || '',
    }));
  } else {
    const custom = db.customCollections[cleanName];
    if (custom) {
      headers = custom.headers;
      policy = custom.policy || 'owner_only';
      rawRows = [...custom.rows].reverse();
    }
  }

  const q = (params.search || '').trim().toLowerCase();
  let filtered = rawRows.filter((row) => {
    if (params.ownerOnly && localCurrentUid && String(row.ownerUid || '') !== localCurrentUid) {
      return false;
    }
    if (q && !Object.values(row).some((val) => String(val ?? '').toLowerCase().includes(q))) {
      return false;
    }
    if (params.where && params.where.length > 0) {
      return params.where.every((clause) => matchesWhereClient(row, clause));
    }
    return true;
  });

  if (params.sortBy) {
    const sf = params.sortBy;
    const asc = params.sortDir === 'asc';
    filtered = [...filtered].sort((a, b) => {
      const av = a[sf];
      const bv = b[sf];
      const na = Number(av);
      const nb = Number(bv);
      if (!Number.isNaN(na) && !Number.isNaN(nb) && av !== '' && bv !== '') {
        return asc ? na - nb : nb - na;
      }
      return asc
        ? String(av ?? '').localeCompare(String(bv ?? ''))
        : String(bv ?? '').localeCompare(String(av ?? ''));
    });
  }

  let aggregate: UniversalAggregateResult | undefined;
  if (params.aggregate) {
    aggregate = { totalMatched: filtered.length };
    if (params.aggregate.countBy) {
      const counts: Record<string, number> = {};
      for (const r of filtered) {
        const key = String(r[params.aggregate.countBy] || 'unspecified');
        counts[key] = (counts[key] || 0) + 1;
      }
      aggregate.countBy = counts;
    }
    if (params.aggregate.sumFields) {
      const sums: Record<string, number> = {};
      for (const f of params.aggregate.sumFields) {
        sums[f] = Math.round(filtered.reduce((acc, r) => acc + (Number(r[f]) || 0), 0) * 100) / 100;
      }
      aggregate.sums = sums;
    }
  }

  const start = (page - 1) * pageSize;
  return {
    collection: cleanName,
    policy,
    headers,
    rows: filtered.slice(start, start + pageSize),
    total: filtered.length,
    page,
    pageSize,
    aggregate,
  };
}

export const universalQuery = fetchCollectionRecords;

export async function createCollectionRecord(
  collection: string,
  record: Record<string, string | number | boolean | Record<string, unknown> | unknown[]>,
  opts?: { id?: string; policy?: CollectionAccessPolicy; description?: string }
): Promise<{ id: string; record: DynamicRecord; headers: string[] }> {
  const cleanName = sanitizeSheetNameClient(collection);
  if (getAppsScriptUrl()) {
    const res = await callAppsScript<{
      ok: boolean;
      id: string;
      record: DynamicRecord;
      headers: string[];
    }>('collection_create', {
      collection: cleanName,
      id: opts?.id,
      record,
      policy: opts?.policy,
      description: opts?.description,
    });
    return { id: res.id, record: res.record, headers: res.headers };
  }

  const db = loadLocalDb();
  const base = ['id', 'ownerUid', 'createdAt', 'updatedAt'];
  if (!db.customCollections[cleanName]) {
    db.customCollections[cleanName] = {
      headers: [...base],
      rows: [],
      policy: opts?.policy || 'owner_only',
      description: opts?.description || '',
    };
  }
  const sheet = db.customCollections[cleanName];
  const now = new Date().toISOString();
  const id = opts?.id || generateSafeId('rec');
  const fullRecord: DynamicRecord = {
    id,
    ownerUid: localCurrentUid || 'local',
    createdAt: now,
    updatedAt: now,
  };
  for (const [k, v] of Object.entries(record)) {
    const col = sanitizeColumnNameClient(k);
    if (!col || base.includes(col)) continue;
    if (!sheet.headers.includes(col)) sheet.headers.push(col);
    fullRecord[col] =
      typeof v === 'object' && v !== null ? JSON.stringify(v) : (v as string | number | boolean);
  }
  sheet.rows.push(fullRecord);
  sheet.updatedAt = now;
  saveLocalDb(db);
  return { id, record: fullRecord, headers: sheet.headers };
}

export async function universalUpsertRecord(params: {
  collection: string;
  id?: string;
  matchField?: string;
  matchValue?: string;
  record: Record<string, string | number | boolean | Record<string, unknown> | unknown[]>;
  policy?: CollectionAccessPolicy;
  description?: string;
}): Promise<{ id: string; record: DynamicRecord; headers: string[]; upserted: 'created' | 'updated' }> {
  const cleanName = sanitizeSheetNameClient(params.collection);
  if (getAppsScriptUrl()) {
    const res = await callAppsScript<{
      ok: boolean;
      id?: string;
      record: DynamicRecord;
      headers: string[];
      upserted?: 'created' | 'updated';
    }>('universal_upsert', {
      collection: cleanName,
      id: params.id,
      matchField: params.matchField,
      matchValue: params.matchValue,
      record: params.record,
      policy: params.policy,
      description: params.description,
    });
    return {
      id: res.id || res.record.id,
      record: res.record,
      headers: res.headers,
      upserted: res.upserted || 'created',
    };
  }

  const db = loadLocalDb();
  const sheet = db.customCollections[cleanName];
  const mField = params.matchField || 'id';
  const mVal = params.matchValue ?? params.id ?? String(params.record[mField] ?? '');
  if (sheet && mVal) {
    const existing = sheet.rows.find((r) => String(r[mField] ?? '') === String(mVal));
    if (existing) {
      const updated = await updateCollectionRecord(cleanName, existing.id, params.record);
      return { id: existing.id, ...updated, upserted: 'updated' };
    }
  }
  const created = await createCollectionRecord(cleanName, params.record, {
    id: mField === 'id' ? mVal || undefined : params.id,
    policy: params.policy,
    description: params.description,
  });
  return { ...created, upserted: 'created' };
}

export async function updateCollectionRecord(
  collection: string,
  id: string,
  updates: Record<string, string | number | boolean | Record<string, unknown> | unknown[]>
): Promise<{ record: DynamicRecord; headers: string[] }> {
  const cleanName = sanitizeSheetNameClient(collection);
  if (getAppsScriptUrl()) {
    const res = await callAppsScript<{
      ok: boolean;
      record: DynamicRecord;
      headers: string[];
    }>('collection_update', { collection: cleanName, id, updates });
    return { record: res.record, headers: res.headers };
  }

  const db = loadLocalDb();
  const sheet = db.customCollections[cleanName];
  if (!sheet) throw new Error('Custom sheet not found in local preview.');
  const idx = sheet.rows.findIndex((r) => r.id === id);
  if (idx < 0) throw new Error('Record not found.');
  const next: DynamicRecord = { ...sheet.rows[idx], updatedAt: new Date().toISOString() };
  for (const [k, v] of Object.entries(updates)) {
    const col = sanitizeColumnNameClient(k);
    if (!col || ['id', 'ownerUid', 'createdAt'].includes(col)) continue;
    if (!sheet.headers.includes(col)) sheet.headers.push(col);
    next[col] =
      typeof v === 'object' && v !== null ? JSON.stringify(v) : (v as string | number | boolean);
  }
  sheet.rows[idx] = next;
  saveLocalDb(db);
  return { record: next, headers: sheet.headers };
}

export async function deleteCollectionRecord(collection: string, id: string): Promise<void> {
  const cleanName = sanitizeSheetNameClient(collection);
  if (getAppsScriptUrl()) {
    await callAppsScript('collection_delete', { collection: cleanName, id });
    return;
  }
  const db = loadLocalDb();
  if (cleanName === 'Jobs') {
    db.jobs = db.jobs.filter((j) => j.id !== id);
    saveLocalDb(db);
    return;
  }
  const sheet = db.customCollections[cleanName];
  if (!sheet) throw new Error('Sheet not found.');
  sheet.rows = sheet.rows.filter((r) => r.id !== id);
  saveLocalDb(db);
}

export async function patchCoreRecordExtra(params: {
  entity: CorePatchEntity;
  id: string;
  extra: Record<string, unknown>;
}): Promise<{ entity: CorePatchEntity; id: string; extra: Record<string, unknown> }> {
  if (getAppsScriptUrl()) {
    const res = await callAppsScript<{
      ok: boolean;
      entity: CorePatchEntity;
      id: string;
      extra: Record<string, unknown>;
    }>('core_record_patch', params);
    return { entity: res.entity, id: res.id, extra: res.extra || {} };
  }

  const db = loadLocalDb();
  if (params.entity === 'Users') {
    const u = db.users.find((x) => x.uid === params.id);
    if (u) {
      const merged = { ...(u.publicProfile.extra || {}), ...params.extra };
      u.publicProfile.extra = merged;
      u.privateUser.extra = merged;
      saveLocalDb(db);
      return { entity: params.entity, id: params.id, extra: merged };
    }
  } else if (params.entity === 'Jobs') {
    const j = db.jobs.find((x) => x.id === params.id);
    if (j) {
      j.extra = { ...(j.extra || {}), ...params.extra };
      saveLocalDb(db);
      return { entity: params.entity, id: params.id, extra: j.extra };
    }
  }
  return { entity: params.entity, id: params.id, extra: params.extra };
}

export async function adminToggleProfileCoreLock(params: {
  targetUid: string;
  locked: boolean;
  adminEmail?: string;
}): Promise<{ extra: Record<string, unknown> }> {
  const now = new Date().toISOString();
  const res = await patchCoreRecordExtra({
    entity: 'Users',
    id: params.targetUid,
    extra: {
      profileCoreLocked: Boolean(params.locked),
      profileCoreLockUpdatedAt: now,
      profileCoreLockUpdatedBy: params.adminEmail || 'Admin',
    },
  });
  return { extra: res.extra };
}

export async function universalExecuteBatch(
  operations: UniversalBatchOperation[]
): Promise<UniversalBatchResult> {
  if (getAppsScriptUrl()) {
    return callAppsScript<UniversalBatchResult>('universal_batch', { operations });
  }
  const results: UniversalBatchResult['results'] = [];
  for (let i = 0; i < operations.length; i++) {
    const step = operations[i];
    try {
      let res: Record<string, unknown> = { ok: true };
      if (step.op === 'ensure_collection') {
        res = (await ensureCollection(
          String(step.payload.collection || ''),
          (step.payload.columns as string[]) || [],
          {
            policy: step.payload.policy as CollectionAccessPolicy | undefined,
            description: step.payload.description as string | undefined,
          }
        )) as unknown as Record<string, unknown>;
      } else if (step.op === 'collection_create') {
        res = (await createCollectionRecord(
          String(step.payload.collection || ''),
          (step.payload.record as Record<string, string | number | boolean>) || {}
        )) as unknown as Record<string, unknown>;
      } else if (step.op === 'collection_upsert') {
        res = (await universalUpsertRecord(
          step.payload as unknown as Parameters<typeof universalUpsertRecord>[0]
        )) as unknown as Record<string, unknown>;
      } else if (step.op === 'collection_update') {
        res = (await updateCollectionRecord(
          String(step.payload.collection || ''),
          String(step.payload.id || ''),
          (step.payload.updates as Record<string, string | number | boolean>) || {}
        )) as unknown as Record<string, unknown>;
      } else if (step.op === 'collection_delete') {
        await deleteCollectionRecord(String(step.payload.collection || ''), String(step.payload.id || ''));
      } else if (step.op === 'core_record_patch') {
        res = (await patchCoreRecordExtra(
          step.payload as unknown as Parameters<typeof patchCoreRecordExtra>[0]
        )) as unknown as Record<string, unknown>;
      }
      results.push({ index: i, op: step.op, ok: true, result: res });
    } catch (err) {
      results.push({
        index: i,
        op: step.op,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return {
    ok: results.every((r) => r.ok),
    totalOps: operations.length,
    results,
  };
}

export async function universalKvGet(params?: {
  namespace?: string;
  key?: string;
}): Promise<Record<string, { key: string; value: unknown; rawValue: string; scope: string; label: string; updatedAt: string }>> {
  if (getAppsScriptUrl()) {
    const res = await callAppsScript<{
      ok: boolean;
      entries: Record<string, { key: string; value: unknown; rawValue: string; scope: string; label: string; updatedAt: string }>;
    }>('universal_kv_get', params || {});
    return res.entries || {};
  }
  const db = loadLocalDb();
  const out: Record<string, { key: string; value: unknown; rawValue: string; scope: string; label: string; updatedAt: string }> = {};
  const prefix = (params?.namespace || 'FEATURE_').toUpperCase();
  for (const row of db.appConfig) {
    if (params?.key && row.key !== params.key.toUpperCase()) continue;
    if (!params?.key && prefix && !row.key.startsWith(prefix)) continue;
    let parsed: unknown = row.value;
    try {
      parsed = JSON.parse(row.value);
    } catch {
      parsed = row.value;
    }
    out[row.key] = {
      key: row.key,
      value: parsed,
      rawValue: row.value,
      scope: row.scope === 'public_client' ? 'public' : 'private',
      label: row.label,
      updatedAt: row.updatedAt || '',
    };
  }
  return out;
}

export async function universalKvSet(params: {
  key: string;
  value: unknown;
  scope?: 'public' | 'private';
  label?: string;
  description?: string;
}): Promise<{ key: string; scope: string; updatedAt: string }> {
  if (getAppsScriptUrl()) {
    const res = await callAppsScript<{ ok: boolean; key: string; scope: string; updatedAt: string }>(
      'universal_kv_set',
      params
    );
    return { key: res.key, scope: res.scope, updatedAt: res.updatedAt };
  }
  const cleanKey = sanitizeColumnNameClient(params.key).toUpperCase();
  const serialized = typeof params.value === 'object' && params.value !== null ? JSON.stringify(params.value) : String(params.value ?? '');
  const now = new Date().toISOString();
  const db = loadLocalDb();
  const idx = db.appConfig.findIndex((c) => c.key === cleanKey);
  const entry: AppConfigEntry = {
    key: cleanKey,
    label: params.label || cleanKey,
    value: serialized,
    maskedValue: serialized.slice(0, 12),
    hasValue: Boolean(serialized),
    category: 'custom',
    scope: params.scope === 'public' ? 'public_client' : 'server_private',
    description: params.description || 'Universal Feature Store entry',
    isActive: true,
    updatedAt: now,
  };
  if (idx >= 0) db.appConfig[idx] = entry;
  else db.appConfig.push(entry);
  saveLocalDb(db);
  return { key: cleanKey, scope: params.scope || 'private', updatedAt: now };
}

export async function universalKvDelete(key: string): Promise<void> {
  if (getAppsScriptUrl()) {
    await callAppsScript('universal_kv_delete', { key });
    return;
  }
  const cleanKey = sanitizeColumnNameClient(key).toUpperCase();
  const db = loadLocalDb();
  db.appConfig = db.appConfig.filter((c) => c.key !== cleanKey);
  saveLocalDb(db);
}

export async function universalNotify(params: {
  recipientUid?: string;
  broadcast?: boolean;
  type?: string;
  title: string;
  message: string;
  targetView?: string;
  jobId?: string;
}): Promise<{ ok: boolean; sentCount?: number }> {
  if (getAppsScriptUrl()) {
    return callAppsScript<{ ok: boolean; sentCount?: number }>('universal_notify', params);
  }
  return { ok: true, sentCount: 1 };
}

export async function runUniversalEngineSelfTest(): Promise<{
  ok: boolean;
  engineVersion: number;
  checks: Array<{ id: string; label: string; ok: boolean; detail: string }>;
}> {
  const checks: Array<{ id: string; label: string; ok: boolean; detail: string }> = [];
  const caps = await fetchUniversalCapabilities();

  checks.push({
    id: 'handshake',
    label: 'Universal Engine Handshake',
    ok: caps.zeroRedeployReady,
    detail: caps.zeroRedeployReady
      ? `v${caps.engineVersion} active · ${caps.capabilities.length} capabilities live`
      : caps.status === 'upgrade_required'
      ? `Live deployment is v${caps.engineVersion}. Paste & deploy Universal Engine v${caps.expectedVersion} once.`
      : caps.error || 'Connect your Apps Script Web App URL first.',
  });

  checks.push({
    id: 'schemas',
    label: 'Live Sheet & Policy Discovery',
    ok: caps.collections.length > 0,
    detail: `${caps.collections.length} sheet(s) detected (${caps.collections.filter((c) => !c.isCore).length} custom collections)`,
  });

  if (caps.zeroRedeployReady && caps.connected) {
    try {
      const kv = await universalKvGet({ namespace: 'FEATURE_' });
      checks.push({
        id: 'kv_store',
        label: 'Universal Feature Config Store',
        ok: true,
        detail: `Reachable (${Object.keys(kv).length} feature key(s) stored)`,
      });
    } catch (err) {
      checks.push({
        id: 'kv_store',
        label: 'Universal Feature Config Store',
        ok: false,
        detail: err instanceof Error ? err.message : 'Unable to query feature store',
      });
    }
  } else {
    checks.push({
      id: 'kv_store',
      label: 'Universal Feature Config Store',
      ok: false,
      detail: 'Requires Universal Engine v2 deployment',
    });
  }

  return {
    ok: checks.every((c) => c.ok),
    engineVersion: caps.engineVersion,
    checks,
  };
}

// ==================== ADMIN ACTIONS ====================

export async function adminUpdateVerification(params: {
  adminUid: string;
  targetUid: string;
  status: 'verified' | 'rejected';
  note: string;
}) {
  if (isLocalFallbackWithRemoteSheet()) {
    throw new Error(LOCAL_FALLBACK_ADMIN_ACTION_ERROR);
  }
  if (getAppsScriptUrl()) {
    await callAppsScript('admin_verify', params);
    return;
  }
  const db = loadLocalDb();
  const user = db.users.find((u) => u.uid === params.targetUid);
  if (user) {
    user.privateUser.verificationStatus = params.status;
    user.privateUser.verificationNote = params.note;
    user.privateUser.aadhaarLocked = params.status === 'verified';
    if (Array.isArray(user.privateUser.kycDocuments)) {
      user.privateUser.kycDocuments = user.privateUser.kycDocuments.map((doc) => ({
        ...doc,
        lockState: params.status === 'verified' ? 'permanent' : 'temporary',
      }));
    }
    user.publicProfile.verificationStatus = params.status;
    saveLocalDb(db);
  }
}

export async function adminToggleUserSuspension(params: {
  targetUid: string;
  suspend: boolean;
}) {
  if (isLocalFallbackWithRemoteSheet()) {
    throw new Error(LOCAL_FALLBACK_ADMIN_ACTION_ERROR);
  }
  if (getAppsScriptUrl()) {
    await callAppsScript('admin_suspend', params);
    return;
  }
  const db = loadLocalDb();
  const user = db.users.find((u) => u.uid === params.targetUid);
  if (user) {
    const status = params.suspend ? 'suspended' : 'active';
    user.privateUser.accountStatus = status;
    user.publicProfile.accountStatus = status;
    user.publicProfile.isPublic = !params.suspend;
    saveLocalDb(db);
  }
}

export async function adminModerateJob(params: {
  jobId: string;
  action: 'pause' | 'reopen' | 'delete';
}) {
  if (isLocalFallbackWithRemoteSheet()) {
    throw new Error(LOCAL_FALLBACK_ADMIN_ACTION_ERROR);
  }
  if (getAppsScriptUrl()) {
    await callAppsScript('admin_moderate_job', params);
    return;
  }
  const db = loadLocalDb();
  if (params.action === 'delete') {
    db.jobs = db.jobs.filter((j) => j.id !== params.jobId);
  } else {
    const job = db.jobs.find((j) => j.id === params.jobId);
    if (job) {
      job.status = params.action === 'reopen' ? 'open' : 'paused';
      job.isPublic = params.action === 'reopen';
    }
  }
  saveLocalDb(db);
}

export async function adminResolveDispute(params: {
  adminUid: string;
  job: Job;
  resolution: 'release_worker' | 'refund_employer';
}) {
  if (isLocalFallbackWithRemoteSheet()) {
    throw new Error(LOCAL_FALLBACK_ADMIN_ACTION_ERROR);
  }
  if (getAppsScriptUrl()) {
    await callAppsScript('admin_resolve_dispute', {
      jobId: params.job.id,
      resolution: params.resolution,
    });
    return;
  }
  const db = loadLocalDb();
  const job = db.jobs.find((j) => j.id === params.job.id);
  const isRelease = params.resolution === 'release_worker';
  if (job) {
    job.status = isRelease ? 'completed' : 'cancelled';
    job.escrowStatus = isRelease ? 'released' : 'refunded';
    saveLocalDb(db);
  }
}

// ==================== APP CONFIG & API KEYS MANAGEMENT (ADMIN-ONLY) ====================

export async function fetchAdminConfigList(): Promise<{
  entries: AppConfigEntry[];
  publicConfig: Record<string, string>;
}> {
  if (getAppsScriptUrl()) {
    const res = await callAppsScript<{
      ok: boolean;
      entries: AppConfigEntry[];
      publicConfig: Record<string, string>;
    }>('admin_config_list', {});
    return {
      entries: res.entries || [],
      publicConfig: res.publicConfig || {},
    };
  }
  const db = loadLocalDb();
  return {
    entries: db.appConfig,
    publicConfig: buildLocalPublicConfigMap(db.appConfig),
  };
}

export async function saveAdminConfigEntry(params: {
  key: string;
  label: string;
  value: string;
  category: AppConfigCategory;
  scope: AppConfigScope;
  description?: string;
  isActive?: boolean;
}): Promise<{
  entry: AppConfigEntry;
  publicConfig: Record<string, string>;
}> {
  const normalizedKey = params.key
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_]+/g, '_');
  if (!/^[A-Z][A-Z0-9_]{1,49}$/.test(normalizedKey)) {
    throw new Error('Config key must be 2–50 uppercase letters, digits, or underscores (e.g. GOOGLE_MAPS_API_KEY).');
  }

  if (getAppsScriptUrl()) {
    const res = await callAppsScript<{
      ok: boolean;
      entry: AppConfigEntry;
      publicConfig: Record<string, string>;
    }>('admin_config_save', {
      key: normalizedKey,
      label: clipString(params.label || normalizedKey, 80),
      value: params.value.trim(),
      category: params.category,
      scope: params.scope,
      description: clipString(params.description || '', 260),
      isActive: params.isActive !== undefined ? params.isActive : true,
    });
    return {
      entry: res.entry,
      publicConfig: res.publicConfig || {},
    };
  }

  const db = loadLocalDb();
  const me = db.users.find((u) => u.uid === localCurrentUid);
  const now = new Date().toISOString();
  const existingIdx = db.appConfig.findIndex((e) => e.key === normalizedKey);
  const incomingVal = params.value.trim();

  if (params.scope === 'server_private') {
    const storedSecret = incomingVal || localPrivateConfigValues.get(normalizedKey) || '';
    if (storedSecret) {
      localPrivateConfigValues.set(normalizedKey, storedSecret);
    }
    const entry: AppConfigEntry = {
      key: normalizedKey,
      label: clipString(params.label || normalizedKey, 80),
      value: '',
      maskedValue: maskSecretClient(storedSecret),
      hasValue: storedSecret.length > 0,
      category: params.category,
      scope: 'server_private',
      description: clipString(params.description || '', 260),
      isActive: params.isActive !== undefined ? params.isActive : true,
      updatedBy: me?.email || BOOTSTRAP_ADMIN_EMAIL || 'admin',
      updatedAt: now,
    };
    if (existingIdx >= 0) db.appConfig[existingIdx] = entry;
    else db.appConfig.push(entry);
    saveLocalDb(db);
    return { entry, publicConfig: buildLocalPublicConfigMap(db.appConfig) };
  }

  const entry: AppConfigEntry = {
    key: normalizedKey,
    label: clipString(params.label || normalizedKey, 80),
    value: incomingVal,
    maskedValue: maskSecretClient(incomingVal),
    hasValue: incomingVal.length > 0,
    category: params.category,
    scope: 'public_client',
    description: clipString(params.description || '', 260),
    isActive: params.isActive !== undefined ? params.isActive : true,
    updatedBy: me?.email || BOOTSTRAP_ADMIN_EMAIL || 'admin',
    updatedAt: now,
  };
  if (existingIdx >= 0) db.appConfig[existingIdx] = entry;
  else db.appConfig.push(entry);
  saveLocalDb(db);
  return { entry, publicConfig: buildLocalPublicConfigMap(db.appConfig) };
}

export async function deleteAdminConfigEntry(key: string): Promise<{
  publicConfig: Record<string, string>;
}> {
  const normalizedKey = key.trim().toUpperCase();
  if (getAppsScriptUrl()) {
    const res = await callAppsScript<{
      ok: boolean;
      publicConfig: Record<string, string>;
    }>('admin_config_delete', { key: normalizedKey });
    return { publicConfig: res.publicConfig || {} };
  }
  const db = loadLocalDb();
  localPrivateConfigValues.delete(normalizedKey);
  db.appConfig = db.appConfig.filter((e) => e.key !== normalizedKey);
  saveLocalDb(db);
  return { publicConfig: buildLocalPublicConfigMap(db.appConfig) };
}

// ==================== APP CONTROLLER PIN & MULTI-ADMIN REGISTRY ====================

const LOCAL_CONTROLLER_PIN_STORAGE_KEY = 'rm_local_ctrl_pin_v1';

async function ensureLocalControllerPinInitialized(): Promise<boolean> {
  if (localControllerPinHash && localControllerPinSalt) return true;
  try {
    const raw = localStorage.getItem(LOCAL_CONTROLLER_PIN_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { salt?: string; hash?: string };
      if (parsed.salt && parsed.hash) {
        localControllerPinSalt = parsed.salt;
        localControllerPinHash = parsed.hash;
        return true;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  if (!/^\d{6}$/.test(ENV_LOCAL_CONTROLLER_PIN)) {
    return false;
  }
  localControllerPinSalt = generateSafeId('cpin');
  localControllerPinHash = await sha256ClientHex(
    `${localControllerPinSalt}:${ENV_LOCAL_CONTROLLER_PIN}`
  );
  return true;
}

function persistLocalControllerPin(salt: string, hash: string) {
  localControllerPinSalt = salt;
  localControllerPinHash = hash;
  try {
    localStorage.setItem(LOCAL_CONTROLLER_PIN_STORAGE_KEY, JSON.stringify({ salt, hash }));
  } catch {
    // Ignore storage write errors
  }
}

export async function syncFirebaseBridgeEnvToAppsScript(): Promise<boolean> {
  if (!getAppsScriptUrl() || !isFirebaseConfigured()) return false;
  const bridge = getFirebaseBridgeConfig();
  if (!bridge.projectId || !bridge.apiKey) return false;
  if (!memoryControllerToken && !getCurrentFirebaseUser()) return false;
  try {
    await callAppsScript<{ ok: boolean }>('controller_sync_firebase_env', {
      projectId: bridge.projectId,
      apiKey: bridge.apiKey,
    });
    return true;
  } catch {
    return false;
  }
}

export async function verifyControllerPin(pin: string): Promise<{
  controllerToken: string;
  expiresAt: string;
  usedLocalFallback?: boolean;
}> {
  const cleanPin = pin.trim();
  if (!/^\d{6}$/.test(cleanPin)) {
    throw new Error('Please enter a valid 6-digit numeric PIN.');
  }

  let usedLocalFallback = false;

  if (getAppsScriptUrl()) {
    try {
      const res = await callAppsScript<{
        ok: boolean;
        controllerToken: string;
        expiresAt: string;
      }>('controller_verify_pin', { pin: cleanPin });
      setControllerToken(res.controllerToken);
      void syncFirebaseBridgeEnvToAppsScript();
      return { controllerToken: res.controllerToken, expiresAt: res.expiresAt };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      // If deployed Apps Script is an older version (or unreachable), fall back to local PIN if configured
      if (/unknown action|failed to fetch|network|unable to reach/i.test(msg)) {
        usedLocalFallback = true;
      } else {
        throw err;
      }
    }
  }

  const hasPin = await ensureLocalControllerPinInitialized();
  if (!hasPin) {
    throw new Error(
      'App Controller PIN is not configured. Set VITE_CONTROLLER_PIN in environment variables or connect Apps Script.'
    );
  }
  const computed = await sha256ClientHex(`${localControllerPinSalt}:${cleanPin}`);
  if (computed !== localControllerPinHash) {
    throw new Error('Incorrect App Controller PIN. Please try again.');
  }
  const token = generateSafeId('local_ctrl');
  const expiresAt = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();
  setControllerToken(token);
  return { controllerToken: token, expiresAt, usedLocalFallback };
}

export async function changeControllerPin(params: {
  currentPin: string;
  newPin: string;
}): Promise<{ expiresAt: string }> {
  const currentPin = params.currentPin.trim();
  const newPin = params.newPin.trim();
  if (!/^\d{6}$/.test(currentPin) || !/^\d{6}$/.test(newPin)) {
    throw new Error('Both current PIN and new PIN must be 6 digits.');
  }

  if (getAppsScriptUrl() && !memoryControllerToken?.startsWith('local_ctrl_')) {
    const res = await callAppsScript<{
      ok: boolean;
      controllerToken: string;
      expiresAt: string;
    }>('controller_change_pin', { currentPin, newPin });
    setControllerToken(res.controllerToken);
    return { expiresAt: res.expiresAt };
  }

  if (!memoryControllerToken) {
    throw new Error('Unlock App Controller first.');
  }
  const hasPin = await ensureLocalControllerPinInitialized();
  if (!hasPin) {
    throw new Error(
      'App Controller PIN is not configured. Set VITE_CONTROLLER_PIN in environment variables or connect Apps Script.'
    );
  }
  const computedCurrent = await sha256ClientHex(`${localControllerPinSalt}:${currentPin}`);
  if (computedCurrent !== localControllerPinHash) {
    throw new Error('Current PIN does not match.');
  }
  const nextSalt = generateSafeId('cpin');
  const nextHash = await sha256ClientHex(`${nextSalt}:${newPin}`);
  persistLocalControllerPin(nextSalt, nextHash);
  return { expiresAt: new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString() };
}

export async function listRegisteredAdmins(): Promise<RegisteredAdmin[]> {
  const mergedMap = new Map<string, RegisteredAdmin>();
  const addItems = (items: RegisteredAdmin[]) => {
    for (const item of items) {
      const em = String(item.email || '').trim().toLowerCase();
      if (!em) continue;
      const prev = mergedMap.get(em);
      if (!prev || (!prev.uid && item.uid) || (item.status && !prev.status)) {
        mergedMap.set(em, { ...(prev || {}), ...item, email: em });
      }
    }
  };

  const fbAdmins = await listFirestoreCoAdmins().catch(() => []);
  addItems(fbAdmins);

  if (getAppsScriptUrl() && !memoryControllerToken?.startsWith('local_ctrl_')) {
    try {
      const res = await callAppsScript<{
        ok: boolean;
        admins: RegisteredAdmin[];
      }>('controller_admins_list', {});
      addItems(res.admins || []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!/unknown action|failed to fetch|network|FIREBASE_API_KEY|Unlock App Controller/i.test(msg)) {
        if (mergedMap.size === 0) throw err;
      }
    }
  } else {
    const db = loadLocalDb();
    addItems(db.admins || []);
  }

  const bootEmail = BOOTSTRAP_ADMIN_EMAIL.trim().toLowerCase();
  if (bootEmail && !mergedMap.has(bootEmail)) {
    mergedMap.set(bootEmail, {
      id: 'adm_bootstrap',
      uid: 'bootstrap_admin',
      displayName: 'Primary Super Admin',
      email: bootEmail,
      phone: '',
      designation: 'Primary Super Admin',
      city: 'Betul, Madhya Pradesh',
      address: '',
      notes: 'Default primary administrator',
      status: 'active',
      isBootstrap: true,
      addedBy: 'system',
    });
  }

  return Array.from(mergedMap.values()).sort((a, b) => {
    if (Boolean(a.isBootstrap) !== Boolean(b.isBootstrap)) return a.isBootstrap ? -1 : 1;
    return a.displayName.localeCompare(b.displayName);
  });
}

export async function registerAdminAccount(params: {
  uid?: string;
  displayName: string;
  email: string;
  phone?: string;
  designation?: string;
  city?: string;
  address?: string;
  notes?: string;
  password?: string;
}): Promise<RegisteredAdmin> {
  const displayName = clipString((params.displayName || '').trim(), 80);
  const email = (params.email || '').trim().toLowerCase();
  const phone = clipString((params.phone || '').trim(), 24);
  const designation = clipString((params.designation || '').trim() || 'Co-Admin', 80);
  const city = clipString((params.city || '').trim() || 'Betul, Madhya Pradesh', 80);
  const address = clipString((params.address || '').trim(), 240);
  const notes = clipString((params.notes || '').trim(), 300);
  const password = String(params.password || '');

  if (displayName.length < 2) throw new Error('Enter the admin full name.');
  if (!email || !email.includes('@')) throw new Error('Enter a valid email address.');

  const fbAdmin = await registerCoAdminInFirestore({
    uid: params.uid,
    email,
    displayName,
    phone,
    designation,
    city,
    address,
    notes,
  });

  if (getAppsScriptUrl()) {
    try {
      const res = await callAppsScript<{
        ok: boolean;
        admin: RegisteredAdmin;
      }>('controller_admin_register', {
        ...(params.uid ? { uid: params.uid } : {}),
        displayName,
        email,
        phone,
        designation,
        city,
        address,
        notes,
        password,
      });
      if (res.admin) return fbAdmin ? { ...res.admin, ...fbAdmin, id: res.admin.id || fbAdmin.id } : res.admin;
    } catch (err) {
      if (!fbAdmin) throw err;
      console.warn('[Admin Register Sheet Mirror] Saved to Firebase; Sheet sync warning:', err);
    }
  }

  if (fbAdmin) {
    const db = loadLocalDb();
    const existingIdx = db.admins.findIndex((a) => a.email.toLowerCase() === email);
    if (existingIdx >= 0) db.admins[existingIdx] = fbAdmin;
    else db.admins.push(fbAdmin);
    saveLocalDb(db);
    return fbAdmin;
  }

  if (!memoryControllerToken) {
    throw new Error('Unlock App Controller with PIN or sign in as Prime Admin first.');
  }
  const db = loadLocalDb();
  const now = new Date().toISOString();
  let userRec = db.users.find((u) => u.email.toLowerCase() === email);
  if (!userRec) {
    const uid = params.uid || generateSafeId('usr');
    const salt = generateSafeId('slt');
    const passwordHash = password.length >= 6 ? await sha256ClientHex(`${salt}:${password}`) : '';
    userRec = {
      uid,
      email,
      passwordHash,
      salt,
      publicProfile: {
        uid,
        displayName,
        businessName: designation,
        role: 'admin',
        city,
        skills: [],
        bio: notes || `${designation} — Work Workers`,
        avatarUrl: ASSETS.employerAvatar,
        coverTheme: 'indigo',
        socialWhatsApp: phone,
        availableForWork: false,
        isAdmin: true,
        verificationStatus: 'verified',
        accountStatus: 'active',
        isPublic: true,
        ratingAvg: 0,
        ratingCount: 0,
        completedJobs: 0,
        createdAt: now,
        updatedAt: now,
      },
      privateUser: {
        uid,
        email,
        role: 'admin',
        isAdmin: true,
        phone,
        fullAddress: address,
        idType: 'none',
        verificationStatus: 'verified',
        accountStatus: 'active',
        createdAt: now,
        updatedAt: now,
      },
    };
    db.users.push(userRec);
  } else {
    userRec.publicProfile.role = 'admin';
    userRec.publicProfile.isAdmin = true;
    userRec.privateUser.role = 'admin';
    userRec.privateUser.isAdmin = true;
    userRec.publicProfile.displayName = displayName;
    userRec.publicProfile.city = city;
    if (phone) userRec.privateUser.phone = phone;
    userRec.privateUser.fullAddress = address || userRec.privateUser.fullAddress;
    if (password.length >= 6) {
      userRec.salt = generateSafeId('slt');
      userRec.passwordHash = await sha256ClientHex(`${userRec.salt}:${password}`);
    }
  }

  const existingIdx = db.admins.findIndex((a) => a.email.toLowerCase() === email);
  const record: RegisteredAdmin = {
    id: existingIdx >= 0 ? db.admins[existingIdx].id : generateSafeId('adm'),
    uid: userRec.uid,
    displayName,
    email,
    phone,
    designation,
    city,
    address,
    notes,
    status: 'active',
    isBootstrap: isBootstrapAdminEmail(email),
    addedBy: 'controller',
    createdAt: existingIdx >= 0 ? db.admins[existingIdx].createdAt : now,
    updatedAt: now,
  };
  if (existingIdx >= 0) db.admins[existingIdx] = record;
  else db.admins.push(record);
  saveLocalDb(db);
  return record;
}

export async function updateRegisteredAdminStatus(
  id: string,
  status: AdminStatus,
  hints?: { uid?: string; email?: string }
): Promise<RegisteredAdmin | null> {
  const fbUpdated = hints?.email
    ? await updateCoAdminStatusInFirestore({
        id,
        uid: hints.uid,
        email: hints.email,
        status,
      })
    : false;

  if (getAppsScriptUrl() && !id.startsWith('em_')) {
    try {
      const res = await callAppsScript<{
        ok: boolean;
        admin: RegisteredAdmin | null;
      }>('controller_admin_update_status', { id, status, ...(hints?.email ? { email: hints.email } : {}) });
      if (res.admin) return res.admin;
    } catch (err) {
      if (!fbUpdated) throw err;
    }
  }

  if (fbUpdated) {
    return {
      id,
      uid: hints?.uid || '',
      displayName: hints?.email?.split('@')[0] || 'Co-Admin',
      email: hints?.email || '',
      phone: '',
      designation: 'Co-Admin',
      city: '',
      address: '',
      notes: '',
      status,
      isBootstrap: false,
      addedBy: 'prime_admin',
      updatedAt: new Date().toISOString(),
    };
  }

  if (!memoryControllerToken) {
    throw new Error('Unlock App Controller with PIN or sign in as Prime Admin first.');
  }
  const db = loadLocalDb();
  const target = db.admins.find((a) => a.id === id);
  if (!target) throw new Error('Admin record not found.');
  if (target.isBootstrap && status !== 'active') {
    throw new Error('Primary bootstrap admin cannot be suspended or revoked.');
  }
  target.status = status;
  target.updatedAt = new Date().toISOString();
  saveLocalDb(db);
  return target;
}

// ==================== DEVELOPER APPS SHOWCASE & SHEET MANAGER ====================

const DEVELOPER_APPS_SHEET = 'Developer_Apps';
const DEVELOPER_APPS_COLUMNS = [
  'name',
  'appUrl',
  'iconUrl',
  'description',
  'platform',
  'category',
  'version',
  'ctaLabel',
  'whatsappInquiry',
  'featured',
  'isActive',
  'sortOrder',
];

function isSafeAppHttpUrlClient(raw: string): boolean {
  const s = raw.trim();
  if (!s) return false;
  try {
    const parsed = new URL(s);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isSafeAppIconUrlClient(raw: string): boolean {
  const s = raw.trim();
  if (!s) return true;
  if (isSafeAppHttpUrlClient(s)) return true;
  return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(s);
}

function toBoolClient(val: unknown, fallback = false): boolean {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'boolean') return val;
  const s = String(val).trim().toLowerCase();
  return s === 'true' || s === '1' || s === 'yes';
}

function normalizeDynamicAppRecord(r: DynamicRecord): DeveloperApp {
  return {
    id: String(r.id || ''),
    name: String(r.name || ''),
    appUrl: String(r.appUrl || ''),
    iconUrl: String(r.iconUrl || ''),
    description: String(r.description || ''),
    platform: String(r.platform || 'Web App'),
    category: String(r.category || 'Business'),
    version: String(r.version || ''),
    ctaLabel: String(r.ctaLabel || 'Try App'),
    whatsappInquiry: toBoolClient(r.whatsappInquiry, true),
    featured: toBoolClient(r.featured, false),
    isActive: toBoolClient(r.isActive, true),
    sortOrder: Number(r.sortOrder) || 0,
    createdAt: r.createdAt ? String(r.createdAt) : undefined,
    updatedAt: r.updatedAt ? String(r.updatedAt) : undefined,
  };
}

function sortDeveloperAppsClient(apps: DeveloperApp[]): DeveloperApp[] {
  return [...apps].sort((a, b) => {
    if (Boolean(a.featured) !== Boolean(b.featured)) {
      return a.featured ? -1 : 1;
    }
    const sa = Number(a.sortOrder) || 0;
    const sb = Number(b.sortOrder) || 0;
    if (sa !== sb) return sa - sb;
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });
}

function syncDeveloperAppsToLocalCollection(db: LocalDb) {
  db.customCollections[DEVELOPER_APPS_SHEET] = {
    headers: ['id', 'ownerUid', 'createdAt', 'updatedAt', ...DEVELOPER_APPS_COLUMNS],
    rows: db.developerApps.map((a) => ({
      id: a.id,
      ownerUid: 'controller',
      name: a.name,
      appUrl: a.appUrl,
      iconUrl: a.iconUrl,
      description: a.description,
      platform: a.platform,
      category: a.category,
      version: a.version,
      ctaLabel: a.ctaLabel,
      whatsappInquiry: a.whatsappInquiry,
      featured: a.featured,
      isActive: a.isActive,
      sortOrder: a.sortOrder,
      createdAt: a.createdAt || '',
      updatedAt: a.updatedAt || '',
    })),
  };
}

export async function listDeveloperApps(opts?: { publicOnly?: boolean }): Promise<DeveloperApp[]> {
  const publicOnly = Boolean(opts?.publicOnly);
  if (getAppsScriptUrl()) {
    try {
      const res = await callAppsScript<{
        ok: boolean;
        apps: DeveloperApp[];
      }>('developer_apps_list', {});
      const list = Array.isArray(res.apps) ? res.apps : [];
      return sortDeveloperAppsClient(
        publicOnly ? list.filter((a) => a.isActive && isSafeAppHttpUrlClient(a.appUrl)) : list
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/Unknown action/i.test(msg)) {
        const fetched = await fetchCollectionRecords({
          collection: DEVELOPER_APPS_SHEET,
          page: 1,
          pageSize: 100,
        });
        const mapped = fetched.rows
          .map(normalizeDynamicAppRecord)
          .filter((a) => a.name && isSafeAppHttpUrlClient(a.appUrl));
        return sortDeveloperAppsClient(publicOnly ? mapped.filter((a) => a.isActive) : mapped);
      }
      throw err;
    }
  }

  const db = loadLocalDb();
  const list = publicOnly || !memoryControllerToken
    ? db.developerApps.filter((a) => a.isActive && isSafeAppHttpUrlClient(a.appUrl))
    : db.developerApps;
  return sortDeveloperAppsClient(list);
}

export async function uploadDeveloperAppIcon(file: File): Promise<{
  iconUrl: string;
  usedDrive: boolean;
}> {
  const compressed = await compressImageToMaxKb(file, {
    maxBytes: 24 * 1024,
    initialMaxDim: 224,
  });
  const base64Data = compressed.dataUrl.split(',')[1] || '';

  if (getAppsScriptUrl()) {
    try {
      const res = await callAppsScript<{
        ok: boolean;
        iconUrl: string;
      }>('controller_app_upload_icon', {
        fileName: compressed.file.name,
        mimeType: compressed.file.type || 'image/jpeg',
        base64Data,
      });
      if (res.iconUrl) {
        return { iconUrl: res.iconUrl, usedDrive: true };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/Unknown action/i.test(msg) && memorySessionToken) {
        try {
          const uploaded = await uploadDriveFileViaScript({
            file: compressed.file,
            category: 'app_icon',
            folderName: 'Developer_App_Icons',
          });
          const url = uploaded.thumbnailLink || getDriveImageSrc(uploaded.id);
          return { iconUrl: url, usedDrive: true };
        } catch {
          // Fall through cleanly to compact compressed icon data URL
        }
      } else if (!/Unknown action/i.test(msg)) {
        throw err;
      }
    }
  }

  // Fallback compact square compressed image data URL (fits cleanly inside Google Sheet cell)
  return { iconUrl: compressed.dataUrl, usedDrive: false };
}

export async function saveDeveloperApp(input: {
  id?: string;
  name: string;
  appUrl: string;
  iconUrl: string;
  description: string;
  platform: string;
  category: string;
  version: string;
  ctaLabel: string;
  whatsappInquiry: boolean;
  featured: boolean;
  isActive: boolean;
  sortOrder: number;
}): Promise<DeveloperApp> {
  const name = clipString(input.name.trim(), 80);
  const appUrl = clipString(input.appUrl.trim(), 600);
  const iconUrl = clipString(input.iconUrl.trim(), 48000);
  const description = clipString(input.description.trim(), 600);
  const platform = clipString(input.platform.trim() || 'Web App', 40);
  const category = clipString(input.category.trim() || 'Business', 40);
  const version = clipString(input.version.trim(), 24);
  const ctaLabel = clipString(input.ctaLabel.trim() || 'Try App', 32);
  const sortOrder = Math.max(0, Math.min(9999, Math.round(Number(input.sortOrder) || 0)));

  if (name.length < 2) throw new Error('Please enter the App Name (at least 2 characters).');
  if (!isSafeAppHttpUrlClient(appUrl)) {
    throw new Error('Please enter a valid App Link URL starting with https:// or http://');
  }
  if (!isSafeAppIconUrlClient(iconUrl)) {
    throw new Error('App Icon must be an https:// image URL or uploaded image.');
  }
  if (description.length < 4) {
    throw new Error('Please add a short description explaining what this app does.');
  }

  const payload = {
    id: input.id || '',
    name,
    appUrl,
    iconUrl,
    description,
    platform,
    category,
    version,
    ctaLabel,
    whatsappInquiry: Boolean(input.whatsappInquiry),
    featured: Boolean(input.featured),
    isActive: Boolean(input.isActive),
    sortOrder,
  };

  if (getAppsScriptUrl()) {
    try {
      const res = await callAppsScript<{
        ok: boolean;
        app: DeveloperApp;
      }>('controller_app_save', payload);
      return res.app;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/Unknown action/i.test(msg)) {
        await ensureCollection(DEVELOPER_APPS_SHEET, DEVELOPER_APPS_COLUMNS);
        const sheetFields: Record<string, string | number | boolean> = {
          name,
          appUrl,
          iconUrl,
          description,
          platform,
          category,
          version,
          ctaLabel,
          whatsappInquiry: payload.whatsappInquiry,
          featured: payload.featured,
          isActive: payload.isActive,
          sortOrder,
        };
        if (input.id) {
          const updated = await updateCollectionRecord(DEVELOPER_APPS_SHEET, input.id, sheetFields);
          return normalizeDynamicAppRecord(updated.record);
        }
        const created = await createCollectionRecord(DEVELOPER_APPS_SHEET, sheetFields);
        return normalizeDynamicAppRecord(created.record);
      }
      throw err;
    }
  }

  if (!memoryControllerToken) {
    throw new Error('Unlock App Controller with PIN first.');
  }
  const db = loadLocalDb();
  const now = new Date().toISOString();
  const idx = input.id ? db.developerApps.findIndex((a) => a.id === input.id) : -1;
  const record: DeveloperApp = {
    id: idx >= 0 ? db.developerApps[idx].id : generateSafeId('dapp'),
    name,
    appUrl,
    iconUrl,
    description,
    platform,
    category,
    version,
    ctaLabel,
    whatsappInquiry: payload.whatsappInquiry,
    featured: payload.featured,
    isActive: payload.isActive,
    sortOrder,
    createdAt: idx >= 0 ? db.developerApps[idx].createdAt : now,
    updatedAt: now,
  };
  if (idx >= 0) db.developerApps[idx] = record;
  else db.developerApps.push(record);
  syncDeveloperAppsToLocalCollection(db);
  saveLocalDb(db);
  return record;
}

export async function deleteDeveloperApp(id: string): Promise<void> {
  if (!id) throw new Error('App ID is required.');
  if (getAppsScriptUrl()) {
    try {
      await callAppsScript('controller_app_delete', { id });
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/Unknown action/i.test(msg)) {
        await deleteCollectionRecord(DEVELOPER_APPS_SHEET, id);
        return;
      }
      throw err;
    }
  }

  if (!memoryControllerToken) {
    throw new Error('Unlock App Controller with PIN first.');
  }
  const db = loadLocalDb();
  db.developerApps = db.developerApps.filter((a) => a.id !== id);
  syncDeveloperAppsToLocalCollection(db);
  saveLocalDb(db);
}

export async function saveControllerAppDefaults(
  defaults: AppAppearanceDefaults
): Promise<{
  defaults: AppAppearanceDefaults;
  publicConfig: Record<string, string>;
  savedToSheet: boolean;
}> {
  const clean: AppAppearanceDefaults = {
    dpiScale: normalizeDpi(defaults.dpiScale, BUILTIN_APP_DEFAULTS.dpiScale),
    themeMode: normalizeThemeMode(defaults.themeMode, BUILTIN_APP_DEFAULTS.themeMode),
    accentTheme: normalizeAccentTheme(defaults.accentTheme, BUILTIN_APP_DEFAULTS.accentTheme),
    textStyle: normalizeTextStyle(defaults.textStyle, BUILTIN_APP_DEFAULTS.textStyle),
    cardStyle: normalizeCardStyle(defaults.cardStyle, BUILTIN_APP_DEFAULTS.cardStyle),
    layoutDensity: normalizeDensity(defaults.layoutDensity, BUILTIN_APP_DEFAULTS.layoutDensity),
    bottomNavStyle: normalizeBottomNavStyle(
      defaults.bottomNavStyle,
      BUILTIN_APP_DEFAULTS.bottomNavStyle
    ),
    headerStyle: normalizeHeaderStyle(defaults.headerStyle, BUILTIN_APP_DEFAULTS.headerStyle),
    sidebarStyle: normalizeSidebarStyle(defaults.sidebarStyle, BUILTIN_APP_DEFAULTS.sidebarStyle),
    defaultStartTab: normalizeStartTab(defaults.defaultStartTab, BUILTIN_APP_DEFAULTS.defaultStartTab),
    defaultMapView: normalizeMapView(defaults.defaultMapView, BUILTIN_APP_DEFAULTS.defaultMapView),
    reducedMotion: Boolean(defaults.reducedMotion),
    tactileFeedback: Boolean(defaults.tactileFeedback),
    notifSoundEnabled: Boolean(defaults.notifSoundEnabled),
    updatedAt: new Date().toISOString(),
  };

  saveLocalAppDefaults(clean);

  const configMapPatch: Record<string, string> = {
    APP_DEFAULT_DPI: clean.dpiScale,
    APP_DEFAULT_THEME: clean.themeMode,
    APP_DEFAULT_ACCENT: clean.accentTheme,
    APP_DEFAULT_TEXT_STYLE: clean.textStyle,
    APP_DEFAULT_CARD_STYLE: clean.cardStyle,
    APP_DEFAULT_DENSITY: clean.layoutDensity,
    APP_DEFAULT_BOTTOM_NAV: clean.bottomNavStyle,
    APP_DEFAULT_HEADER_STYLE: clean.headerStyle,
    APP_DEFAULT_SIDEBAR_STYLE: clean.sidebarStyle,
    APP_DEFAULT_START_TAB: clean.defaultStartTab,
    APP_DEFAULT_MAP_VIEW: clean.defaultMapView,
    APP_DEFAULT_REDUCED_MOTION: clean.reducedMotion ? 'true' : 'false',
    APP_DEFAULT_TACTILE: clean.tactileFeedback ? 'true' : 'false',
    APP_DEFAULT_SOUND: clean.notifSoundEnabled ? 'true' : 'false',
  };

  if (isFirebaseConfigured()) {
    const fbRes = await saveAppAppearanceDefaultsToFirestore(clean, defaults.updatedBy);
    if (!fbRes.ok) {
      throw new Error(fbRes.error || 'Could not save default app settings to Firebase.');
    }
    saveLocalAppDefaults(fbRes.defaults);
    return {
      defaults: fbRes.defaults,
      publicConfig: configMapPatch,
      savedToSheet: true,
    };
  }

  saveLocalAppDefaults(clean);
  return {
    defaults: clean,
    publicConfig: configMapPatch,
    savedToSheet: false,
  };
}

// ==================== COMMERCE, UPI VERIFICATION & REFERRAL COMMISSION ENGINE ====================

function mergeById<T extends { id: string }>(primary: T[], secondary: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of secondary) {
    if (item && item.id) map.set(item.id, item);
  }
  for (const item of primary) {
    if (item && item.id) map.set(item.id, item);
  }
  return Array.from(map.values()).sort((a, b) => {
    const ta = Date.parse((a as { createdAt?: string }).createdAt || '');
    const tb = Date.parse((b as { createdAt?: string }).createdAt || '');
    return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta);
  });
}

export async function saveControllerCommerceConfig(
  config: PlatformCommerceConfig
): Promise<{
  config: PlatformCommerceConfig;
  publicConfig: Record<string, string>;
  savedToSheet: boolean;
}> {
  const clean = mergeCommerceConfig({
    ...config,
    updatedAt: new Date().toISOString(),
  });
  saveLocalCommerceConfig(clean);

  const patch: Record<string, string> = {
    COMMERCE_ADMIN_UPI: clean.adminUpiId,
    COMMERCE_UPI_NAME: clean.adminUpiPayeeName,
    COMMERCE_REFERRAL_PCT: String(clean.referralCommissionPercent),
    COMMERCE_REFERRAL_L2_PCT: String(clean.referralL2Percent),
    COMMERCE_REFERRAL_L3_PCT: String(clean.referralL3Percent),
    COMMERCE_REFERRED_BONUS_PCT: String(clean.referredUserBonusPercent),
    COMMERCE_ENABLE_JOB_FEES: clean.enableJobFees !== false ? 'true' : 'false',
    COMMERCE_JOB_FEE_PCT: String(clean.jobAcceptanceFeePercent),
    COMMERCE_COUPON_JSON: JSON.stringify(clean.controllerCoupon),
    COMMERCE_PLANS_JSON: JSON.stringify(clean.subscriptionPlans),
    COMMERCE_SUBSCRIPTION_CONTROL_JSON: JSON.stringify(clean.subscriptionControl),
  };

  let firebaseSaved = false;
  if (isFirebaseConfigured()) {
    const fbRes = await saveCommerceConfigToFirestore(clean).catch(() => ({ ok: false }));
    firebaseSaved = Boolean(fbRes.ok);
  }

  if (getAppsScriptUrl()) {
    try {
      const res = await callAppsScript<{
        ok: boolean;
        publicConfig?: Record<string, string>;
      }>('save_commerce_config', { config: clean, patch });
      return {
        config: clean,
        publicConfig: { ...(res.publicConfig || {}), ...patch },
        savedToSheet: true,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!/Unknown action/i.test(msg) && !firebaseSaved) {
        throw err;
      }
    }
  }

  const db = loadLocalDb();
  const me = db.users.find((u) => u.uid === localCurrentUid);
  const now = new Date().toISOString();
  for (const [key, val] of Object.entries(patch)) {
    const existing = db.appConfig.find((c) => c.key === key);
    if (existing) {
      existing.value = val;
      existing.maskedValue = val;
      existing.hasValue = val.length > 0;
      existing.isActive = true;
      existing.scope = 'public_client';
      existing.updatedBy = me?.email || BOOTSTRAP_ADMIN_EMAIL || 'admin';
      existing.updatedAt = now;
    } else {
      db.appConfig.push({
        key,
        label: key,
        value: val,
        maskedValue: val,
        hasValue: val.length > 0,
        category: 'payments',
        scope: 'public_client',
        description: 'Platform Commerce, UPI, Referral & Subscription setting',
        isActive: true,
        updatedBy: me?.email || BOOTSTRAP_ADMIN_EMAIL || 'admin',
        updatedAt: now,
      });
    }
  }
  saveLocalDb(db);
  return {
    config: clean,
    publicConfig: { ...buildLocalPublicConfigMap(db.appConfig), ...patch },
    savedToSheet: false,
  };
}

export async function submitPaymentVerificationRequest(params: {
  uid: string;
  userName: string;
  userEmail: string;
  purpose: PaymentRequestPurpose;
  planId?: string;
  planName?: string;
  durationDays?: number;
  originalAmount: number;
  discountAmount: number;
  finalAmount: number;
  couponCodeUsed?: string;
  referralCodeUsed?: string;
  adminUpiId: string;
  utrNumber: string;
  receiptImageUrl: string;
}): Promise<PaymentVerificationRequest> {
  const cleanUtr = String(params.utrNumber || '').trim().replace(/\s+/g, '').slice(0, 32);
  if (cleanUtr.length < 6) {
    throw new Error('Please enter a valid UPI UTR / Transaction Reference ID (at least 6 characters).');
  }
  if (params.finalAmount < 1) {
    throw new Error('Payable amount must be at least ₹1.');
  }

  let resolvedReceiptUrl = String(params.receiptImageUrl || '').trim();
  if (isLiveAppsScriptSession() && resolvedReceiptUrl.startsWith('data:image/')) {
    try {
      const receiptFile = dataUrlToJpegFile(
        resolvedReceiptUrl,
        `upi_receipt_${cleanUtr.slice(-6)}_${Date.now()}.jpg`
      );
      if (receiptFile) {
        const uploaded = await uploadDriveFileViaScript({
          file: receiptFile,
          category: 'work_proof',
          setAsAvatar: false,
        });
        resolvedReceiptUrl = uploaded.thumbnailLink || getDriveImageSrc(uploaded.id);
      }
    } catch {
      // Non-fatal fallback: keep compressed data URL clamped safely below Google Sheets 50k cell limit
    }
  }

  const now = new Date().toISOString();
  const cleanReferralCode = params.referralCodeUsed
    ? clipString(params.referralCodeUsed.toUpperCase(), 32)
    : undefined;
  const reqRecord: PaymentVerificationRequest = {
    id: generateSafeId('payreq'),
    uid: params.uid,
    userName: clipString(params.userName || 'Member', 80),
    userEmail: clipString(params.userEmail || '', 120),
    purpose: params.purpose,
    planId: params.planId,
    planName: params.planName ? clipString(params.planName, 80) : undefined,
    durationDays: params.durationDays,
    originalAmount: Math.round(params.originalAmount),
    discountAmount: Math.max(0, Math.round(params.discountAmount || 0)),
    finalAmount: Math.max(1, Math.round(params.finalAmount)),
    couponCodeUsed: params.couponCodeUsed ? clipString(params.couponCodeUsed.toUpperCase(), 32) : undefined,
    referralCodeUsed: cleanReferralCode,
    adminUpiId: clipString(params.adminUpiId, 80),
    utrNumber: cleanUtr,
    receiptImageUrl: clipString(resolvedReceiptUrl, 48000),
    status: 'pending',
    createdAt: now,
  };

  if (isLiveAppsScriptSession()) {
    try {
      const res = await callAppsScript<{ ok: boolean; request?: PaymentVerificationRequest }>(
        'submit_payment_request',
        { request: reqRecord }
      );
      return res.request || reqRecord;
    } catch (err) {
      if (isGoogleAuthBridgePendingError(err)) {
        warnGoogleAuthBridgePending(err);
      } else {
        const msg = err instanceof Error ? err.message : '';
        if (!/Unknown action/i.test(msg)) {
          throw err;
        }
        // Fallback to local queue so verification still works immediately before Code.gs redeployment
      }
    }
  }

  const db = loadLocalDb();
  if (db.paymentRequests.some((r) => r.utrNumber.toLowerCase() === cleanUtr.toLowerCase() && r.status !== 'rejected')) {
    throw new Error('This UTR / Transaction ID has already been submitted. Please check your payment history.');
  }
  if (cleanReferralCode && params.purpose === 'subscription') {
    const meUser = db.users.find((u) => u.uid === params.uid);
    if (meUser && !meUser.privateUser.referredByUid && !meUser.privateUser.referredByCode) {
      const matchedReferrer = db.users.find(
        (u) =>
          u.uid !== params.uid &&
          (u.publicProfile.referralCode || '').trim().toUpperCase() === cleanReferralCode
      );
      if (matchedReferrer) {
        meUser.privateUser.referredByCode = cleanReferralCode;
        meUser.privateUser.referredByUid = matchedReferrer.uid;
        meUser.publicProfile.referredByUid = matchedReferrer.uid;
      }
    }
  }
  db.paymentRequests.push(reqRecord);
  db.notifications.unshift({
    id: generateSafeId('ntf'),
    recipientUid: params.uid,
    senderUid: params.uid,
    type: 'system',
    title:
      params.purpose === 'subscription'
        ? `Subscription payment submitted (${params.planName || 'Pro'})`
        : `Wallet top-up request submitted (₹${reqRecord.finalAmount})`,
    message: `UTR ${cleanUtr} received. Admin will verify your payment${resolvedReceiptUrl ? ' & receipt' : ''} and credit your account shortly.`,
    read: false,
    targetView: params.purpose === 'subscription' ? 'subscriptions' : 'wallet',
    createdAt: now,
  });
  saveLocalDb(db);
  return reqRecord;
}

export async function submitWithdrawalRequest(params: {
  uid: string;
  userName: string;
  userEmail: string;
  amount: number;
  upiId: string;
}): Promise<PaymentVerificationRequest> {
  const cleanAmount = Math.round((Number(params.amount) || 0) * 100) / 100;
  const cleanUpi = clipString(params.upiId || '', 80).trim();
  if (cleanAmount < 10) {
    throw new Error('Minimum withdrawal request is ₹10.');
  }
  if (!cleanUpi || !cleanUpi.includes('@')) {
    throw new Error('Please enter a valid UPI ID (e.g. name@upi).');
  }
  const now = new Date().toISOString();
  const wdrRef = `WDR-${Date.now().toString().slice(-6)}`;
  const reqRecord: PaymentVerificationRequest = {
    id: generateSafeId('wdrreq'),
    uid: params.uid,
    userName: clipString(params.userName || 'Member', 80),
    userEmail: clipString(params.userEmail || '', 120),
    purpose: 'withdrawal_request',
    planName: 'Wallet UPI Withdrawal',
    originalAmount: cleanAmount,
    discountAmount: 0,
    finalAmount: cleanAmount,
    adminUpiId: cleanUpi,
    userUpiId: cleanUpi,
    utrNumber: wdrRef,
    receiptImageUrl: '',
    status: 'pending',
    createdAt: now,
  };

  if (getAppsScriptUrl()) {
    try {
      const res = await callAppsScript<{ ok: boolean; request?: PaymentVerificationRequest }>(
        'submit_payment_request',
        { request: reqRecord }
      );
      return res.request || reqRecord;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!/Unknown action/i.test(msg)) {
        throw err;
      }
    }
  }

  const db = loadLocalDb();
  const metrics = computeWalletMetrics(
    params.uid,
    db.transactions,
    db.referralCommissions,
    db.paymentRequests
  );
  if (cleanAmount > metrics.availableBalance) {
    throw new Error(
      `Requested ₹${cleanAmount.toFixed(2)} exceeds your available balance (₹${metrics.availableBalance.toFixed(2)}).`
    );
  }
  db.paymentRequests.push(reqRecord);
  db.notifications.unshift({
    id: generateSafeId('ntf'),
    recipientUid: params.uid,
    senderUid: params.uid,
    type: 'system',
    title: `Withdrawal Request Submitted (₹${cleanAmount.toLocaleString('en-IN')})`,
    message: `Your withdrawal of ₹${cleanAmount.toLocaleString('en-IN')} to ${cleanUpi} is queued for Admin UPI transfer.`,
    read: false,
    targetView: 'wallet',
    createdAt: now,
  });
  saveLocalDb(db);
  return reqRecord;
}

export async function adminReviewPaymentRequest(params: {
  requestId: string;
  decision: 'approved' | 'rejected';
  adminNote?: string;
  payoutReference?: string;
  reviewerEmail?: string;
  commerceConfig?: PlatformCommerceConfig;
  fallbackRequest?: PaymentVerificationRequest;
}): Promise<{
  request: PaymentVerificationRequest;
  commissionCreated?: ReferralCommissionRecord | null;
  commissionsCreated?: ReferralCommissionRecord[];
}> {
  const note = clipString(params.adminNote || '', 240);
  const payoutReference = clipString(params.payoutReference || '', 60);
  const cfg = params.commerceConfig || loadLocalCommerceConfig();

  if (getAppsScriptUrl()) {
    try {
      const res = await callAppsScript<{
        ok: boolean;
        request: PaymentVerificationRequest;
        commissionCreated?: ReferralCommissionRecord | null;
        commissionsCreated?: ReferralCommissionRecord[];
      }>('review_payment_request', {
        requestId: params.requestId,
        decision: params.decision,
        adminNote: note,
        payoutReference: payoutReference || undefined,
        referralCommissionPercent: cfg.referralCommissionPercent,
        referralL2Percent: cfg.referralL2Percent,
        referralL3Percent: cfg.referralL3Percent,
        referredUserBonusPercent: cfg.referredUserBonusPercent,
        fallbackRequest: params.fallbackRequest,
      });
      const list = Array.isArray(res.commissionsCreated)
        ? res.commissionsCreated
        : res.commissionCreated
          ? [res.commissionCreated]
          : [];
      return {
        request: res.request,
        commissionCreated: list[0] || null,
        commissionsCreated: list,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!/Unknown action/i.test(msg)) {
        throw err;
      }
      // Fallback to local processing if remote Code.gs hasn't been redeployed
    }
  }

  const db = loadLocalDb();
  const req = db.paymentRequests.find((r) => r.id === params.requestId);
  if (!req) {
    throw new Error('Payment verification request not found.');
  }
  if (req.status !== 'pending') {
    throw new Error(`This payment request is already ${req.status}.`);
  }

  const now = new Date().toISOString();
  req.status = params.decision;
  req.adminNote = note || undefined;
  req.reviewedBy = params.reviewerEmail || BOOTSTRAP_ADMIN_EMAIL || 'admin';
  req.reviewedAt = now;

  const commissionsCreated: ReferralCommissionRecord[] = [];
  const payer = db.users.find((u) => u.uid === req.uid);

  if (params.decision === 'approved') {
    if (req.purpose === 'withdrawal_request') {
      const targetUpi = req.userUpiId || req.adminUpiId || payer?.privateUser.upiId || 'UPI';
      const paidRef = payoutReference || `WDR-PAID-${Date.now().toString().slice(-6)}`;
      req.utrNumber = paidRef;
      db.transactions.push({
        id: generateSafeId('tx'),
        fromUid: req.uid,
        toUid: 'upi_payout',
        participantIds: [req.uid],
        type: 'admin_payout',
        method: 'upi',
        amount: req.finalAmount,
        status: 'completed',
        reference: paidRef,
        label: `Withdrawal Request Paid via UPI to ${targetUpi} (Approved by ${req.reviewedBy})${note ? ` — ${note}` : ''}`,
        createdAt: now,
        updatedAt: now,
      });
      db.notifications.unshift({
        id: generateSafeId('ntf'),
        recipientUid: req.uid,
        senderUid: 'admin',
        type: 'payment_released',
        title: `₹${req.finalAmount.toLocaleString('en-IN')} Withdrawal Paid to UPI`,
        message: `Admin transferred ₹${req.finalAmount.toLocaleString('en-IN')} to ${targetUpi} (Ref: ${paidRef}).`,
        read: false,
        targetView: 'wallet',
        createdAt: now,
      });
    } else if (req.purpose === 'wallet_topup') {
      db.transactions.push({
        id: generateSafeId('tx'),
        fromUid: req.uid,
        toUid: req.uid,
        participantIds: [req.uid],
        type: 'deposit',
        method: 'upi',
        amount: req.finalAmount,
        status: 'completed',
        reference: `UTR-${req.utrNumber.slice(-8).toUpperCase()}`,
        label: `Verified UPI wallet top-up (UTR: ${req.utrNumber})`,
        createdAt: now,
        updatedAt: now,
      });
      db.notifications.unshift({
        id: generateSafeId('ntf'),
        recipientUid: req.uid,
        senderUid: 'admin',
        type: 'payment_released',
        title: `₹${req.finalAmount.toLocaleString('en-IN')} added to your Wallet`,
        message: `Admin verified your UPI payment (UTR ${req.utrNumber}). Balance is now available in your Wallet.`,
        read: false,
        targetView: 'wallet',
        createdAt: now,
      });
    } else if (req.purpose === 'subscription') {
      const days = Math.max(1, Number(req.durationDays || 30));
      const existingEndMs =
        payer?.publicProfile.subscriptionExpiresAt &&
        Date.parse(payer.publicProfile.subscriptionExpiresAt) > Date.now()
          ? Date.parse(payer.publicProfile.subscriptionExpiresAt)
          : Date.now();
      const startsIso =
        payer?.publicProfile.subscriptionStatus === 'active' &&
        payer?.publicProfile.subscriptionStartsAt &&
        existingEndMs > Date.now()
          ? payer.publicProfile.subscriptionStartsAt
          : now;
      const expiresIso = new Date(existingEndMs + days * 24 * 60 * 60 * 1000).toISOString();

      if (payer) {
        payer.publicProfile.subscriptionPlanId = req.planId || 'plan_pro';
        payer.publicProfile.subscriptionPlanName = req.planName || 'Pro Plan';
        payer.publicProfile.subscriptionStatus = 'active';
        payer.publicProfile.subscriptionStartsAt = startsIso;
        payer.publicProfile.subscriptionExpiresAt = expiresIso;
        payer.publicProfile.updatedAt = now;
      }

      db.transactions.push({
        id: generateSafeId('tx'),
        fromUid: req.uid,
        toUid: 'platform_subscription',
        participantIds: [req.uid],
        type: 'subscription_payment',
        method: 'upi',
        amount: req.finalAmount,
        status: 'completed',
        reference: `SUB-${req.utrNumber.slice(-8).toUpperCase()}`,
        label: `${req.planName || 'Pro Subscription'} activated via verified UPI`,
        createdAt: now,
        updatedAt: now,
      });

      db.notifications.unshift({
        id: generateSafeId('ntf'),
        recipientUid: req.uid,
        senderUid: 'admin',
        type: 'payment_released',
        title: `${req.planName || 'Pro Plan'} Activated!`,
        message: `Your UPI payment of ₹${req.finalAmount.toLocaleString('en-IN')} (UTR ${req.utrNumber}) is verified. Plan valid until ${new Date(expiresIso).toLocaleDateString('en-IN')}.`,
        read: false,
        targetView: 'subscriptions',
        createdAt: now,
      });

      // Two-Party & 3-Level Referral Wallet Credit (Referrer L1/L2/L3 + Referred Buyer Welcome Bonus)
      if (payer) {
        const created = creditReferralCommissionsLocal(db, {
          payer,
          planName: req.planName || 'Pro Plan',
          planAmount: req.finalAmount,
          sourceRefId: req.id,
          overrideRefCode: req.referralCodeUsed,
          cfg,
          now,
        });
        commissionsCreated.push(...created);
      }
    }
  } else {
    db.notifications.unshift({
      id: generateSafeId('ntf'),
      recipientUid: req.uid,
      senderUid: 'admin',
      type: 'verification_update',
      title:
        req.purpose === 'withdrawal_request'
          ? 'Withdrawal Request Rejected'
          : 'UPI Payment Verification Rejected',
      message:
        req.purpose === 'withdrawal_request'
          ? `Your withdrawal request of ₹${req.finalAmount.toLocaleString('en-IN')} was rejected and funds remain in your Available Balance.${note ? ` Reason: ${note}` : ''}`
          : `Your payment request (UTR ${req.utrNumber}) could not be verified.${note ? ` Reason: ${note}` : ' Please re-check your UTR and receipt screenshot.'}`,
      read: false,
      targetView: req.purpose === 'subscription' ? 'subscriptions' : 'wallet',
      createdAt: now,
    });
  }

  saveLocalDb(db);
  return {
    request: req,
    commissionCreated: commissionsCreated[0] || null,
    commissionsCreated,
  };
}

export async function adminMarkCommissionUpiTransferred(params: {
  commissionId: string;
  payoutReference: string;
}): Promise<ReferralCommissionRecord> {
  const ref = clipString(params.payoutReference || 'UPI-PAID', 60);
  if (getAppsScriptUrl()) {
    try {
      const res = await callAppsScript<{ ok: boolean; commission: ReferralCommissionRecord }>(
        'mark_commission_paid',
        { commissionId: params.commissionId, payoutReference: ref }
      );
      return res.commission;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!/Unknown action/i.test(msg)) {
        throw err;
      }
    }
  }
  const db = loadLocalDb();
  const comm = db.referralCommissions.find((c) => c.id === params.commissionId);
  if (!comm) throw new Error('Referral commission record not found.');
  const now = new Date().toISOString();
  comm.payoutStatus = 'upi_transferred';
  comm.payoutReference = ref;
  comm.updatedAt = now;
  db.notifications.unshift({
    id: generateSafeId('ntf'),
    recipientUid: comm.referrerUid,
    senderUid: 'admin',
    type: 'payment_released',
    title: `Commission ₹${comm.commissionAmount} Transferred to UPI`,
    message: `Admin marked your ₹${comm.commissionAmount} referral commission as transferred to ${comm.referrerUpiId || 'your UPI ID'} (Ref: ${ref}).`,
    read: false,
    targetView: 'subscriptions',
    createdAt: now,
  });
  saveLocalDb(db);
  return comm;
}

export async function adminDeletePaymentRequest(
  requestId: string
): Promise<{ ok: boolean; driveDeleted?: boolean }> {
  if (getAppsScriptUrl()) {
    try {
      return await callAppsScript<{ ok: boolean; driveDeleted?: boolean }>(
        'delete_payment_request',
        { requestId }
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!/Unknown action/i.test(msg)) {
        throw err;
      }
    }
  }
  const db = loadLocalDb();
  const target = db.paymentRequests.find((r) => r.id === requestId);
  if (target?.receiptImageUrl) {
    const idMatch = target.receiptImageUrl.match(/\/d\/([a-zA-Z0-9_-]{12,})|[?&]id=([a-zA-Z0-9_-]{12,})/);
    const fid = idMatch?.[1] || idMatch?.[2] || '';
    if (fid) {
      db.driveFiles = db.driveFiles.filter((f) => f.id !== fid);
    }
  }
  db.paymentRequests = db.paymentRequests.filter((r) => r.id !== requestId);
  saveLocalDb(db);
  return { ok: true, driveDeleted: false };
}

export async function adminDeleteReferralCommission(
  commissionId: string
): Promise<{ ok: boolean }> {
  if (getAppsScriptUrl()) {
    try {
      return await callAppsScript<{ ok: boolean }>('delete_referral_commission', {
        commissionId,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!/Unknown action/i.test(msg)) {
        throw err;
      }
    }
  }
  const db = loadLocalDb();
  db.referralCommissions = db.referralCommissions.filter((c) => c.id !== commissionId);
  saveLocalDb(db);
  return { ok: true };
}

export async function adminDeleteUserKyc(
  targetUid: string
): Promise<{ ok: boolean; driveDeletedCount?: number }> {
  if (getAppsScriptUrl()) {
    try {
      return await callAppsScript<{ ok: boolean; driveDeletedCount?: number }>(
        'admin_delete_kyc',
        { targetUid }
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!/Unknown action/i.test(msg)) {
        throw err;
      }
    }
  }
  const db = loadLocalDb();
  const user = db.users.find((u) => u.uid === targetUid);
  if (user) {
    const removeIds = [
      user.privateUser.aadhaarFrontFileId,
      user.privateUser.aadhaarBackFileId,
    ].filter(Boolean) as string[];
    user.privateUser.idType = 'none';
    user.privateUser.idLastFour = '';
    user.privateUser.aadhaarMasked = '';
    user.privateUser.aadhaarFrontFileId = '';
    user.privateUser.aadhaarFrontUrl = '';
    user.privateUser.aadhaarBackFileId = '';
    user.privateUser.aadhaarBackUrl = '';
    user.privateUser.verificationStatus = 'unverified';
    user.privateUser.verificationNote = 'KYC details & images cleared by Admin.';
    user.privateUser.aadhaarLocked = false;
    user.privateUser.updatedAt = new Date().toISOString();
    user.publicProfile.verificationStatus = 'unverified';
    if (removeIds.length > 0) {
      db.driveFiles = db.driveFiles.filter((f) => !removeIds.includes(f.id));
    }
  }
  saveLocalDb(db);
  return { ok: true, driveDeletedCount: 0 };
}

export async function adminReviewQualification(params: {
  targetUid: string;
  qualificationId: string;
  decision: 'approved' | 'rejected';
  rejectionReason?: string;
  reviewerEmail?: string;
}): Promise<QualificationRecord[]> {
  const reason = clipString(params.rejectionReason || '', 240);
  if (isLocalFallbackWithRemoteSheet()) {
    throw new Error(LOCAL_FALLBACK_ADMIN_ACTION_ERROR);
  }
  if (getAppsScriptUrl()) {
    const res = await callAppsScript<{ ok: boolean; qualifications: QualificationRecord[] }>(
      'admin_review_qualification',
      {
        targetUid: params.targetUid,
        qualificationId: params.qualificationId,
        decision: params.decision,
        rejectionReason: reason,
      }
    );
    return res.qualifications || [];
  }
  const db = loadLocalDb();
  const user = db.users.find((u) => u.uid === params.targetUid);
  if (!user) throw new Error('Target member not found.');
  const now = new Date().toISOString();
  let matchedTitle = 'Qualification';
  const nextList = (user.publicProfile.qualifications || []).map((q) => {
    if (q.id !== params.qualificationId) return q;
    matchedTitle = q.title || q.level;
    return {
      ...q,
      status: params.decision,
      reviewedAt: now,
      reviewedBy: params.reviewerEmail || BOOTSTRAP_ADMIN_EMAIL || 'admin',
      rejectionReason: params.decision === 'rejected' ? reason || 'Document unclear or mismatched' : undefined,
    };
  });
  user.publicProfile.qualifications = nextList;
  user.publicProfile.updatedAt = now;
  db.notifications.unshift({
    id: generateSafeId('ntf'),
    recipientUid: params.targetUid,
    senderUid: 'admin',
    type: 'verification_update',
    title:
      params.decision === 'approved'
        ? `Qualification Approved: ${matchedTitle}`
        : `Qualification Rejected: ${matchedTitle}`,
    message:
      params.decision === 'approved'
        ? `Admin verified your "${matchedTitle}" record. It is now visible to employers on your public profile and Resume.`
        : `Your "${matchedTitle}" submission was rejected.${reason ? ` Reason: ${reason}` : ' Please update your details or upload a clear marksheet.'}`,
    read: false,
    targetView: 'settings',
    createdAt: now,
  });
  saveLocalDb(db);
  return nextList;
}

export async function adminAdjustUserWallet(params: {
  targetUid: string;
  actionType: 'credit' | 'debit' | 'payout';
  amount: number;
  note?: string;
  utrReference?: string;
  deductFromWallet?: boolean;
}): Promise<Transaction> {
  const cleanAmount = Math.round(Number(params.amount || 0) * 100) / 100;
  if (cleanAmount <= 0) {
    throw new Error('Enter a valid amount greater than ₹0.');
  }
  const cleanNote = clipString(params.note || '', 180);
  const cleanUtr = clipString(params.utrReference || '', 60);
  const deductFromWallet = params.actionType === 'payout' ? params.deductFromWallet !== false : undefined;

  if (isLocalFallbackWithRemoteSheet()) {
    throw new Error(LOCAL_FALLBACK_ADMIN_ACTION_ERROR);
  }
  if (getAppsScriptUrl()) {
    const res = await callAppsScript<{ ok: boolean; transaction: Transaction }>('admin_wallet_adjust', {
      targetUid: params.targetUid,
      actionType: params.actionType,
      amount: cleanAmount,
      note: cleanNote,
      utrReference: cleanUtr,
      deductFromWallet,
    });
    return res.transaction;
  }

  const db = loadLocalDb();
  const user = db.users.find((u) => u.uid === params.targetUid);
  if (!user) throw new Error('Target member not found.');

  const metrics = computeWalletMetrics(params.targetUid, db.transactions);
  if (
    (params.actionType === 'debit' || (params.actionType === 'payout' && deductFromWallet)) &&
    metrics.availableBalance < cleanAmount
  ) {
    throw new Error(
      `User only has ₹${metrics.availableBalance.toFixed(2)} available in Wallet, which is less than ₹${cleanAmount.toFixed(2)}.`
    );
  }

  const now = new Date().toISOString();
  let tx: Transaction;

  if (params.actionType === 'credit') {
    tx = {
      id: generateSafeId('tx'),
      fromUid: 'platform_admin',
      toUid: params.targetUid,
      participantIds: [params.targetUid],
      type: 'admin_credit',
      method: 'wallet',
      amount: cleanAmount,
      status: 'completed',
      reference: `ADM-CR-${Date.now().toString().slice(-6)}`,
      label: cleanNote || 'Admin manual wallet credit',
      createdAt: now,
      updatedAt: now,
    };
  } else if (params.actionType === 'debit') {
    tx = {
      id: generateSafeId('tx'),
      fromUid: params.targetUid,
      toUid: 'platform_admin',
      participantIds: [params.targetUid],
      type: 'admin_debit',
      method: 'wallet',
      amount: cleanAmount,
      status: 'completed',
      reference: `ADM-DB-${Date.now().toString().slice(-6)}`,
      label: cleanNote || 'Admin wallet adjustment debit',
      createdAt: now,
      updatedAt: now,
    };
  } else {
    const ref = cleanUtr || `PAYOUT-${Date.now().toString().slice(-6)}`;
    tx = {
      id: generateSafeId('tx'),
      fromUid: deductFromWallet ? params.targetUid : 'platform_treasury',
      toUid: deductFromWallet ? 'upi_payout' : params.targetUid,
      participantIds: [params.targetUid],
      type: 'admin_payout',
      method: 'upi',
      amount: cleanAmount,
      status: 'completed',
      reference: ref,
      label:
        cleanNote ||
        (deductFromWallet
          ? `Admin UPI payout from Wallet (Ref: ${ref})`
          : `Admin direct UPI payout (Ref: ${ref})`),
      createdAt: now,
      updatedAt: now,
    };
  }

  db.transactions.push(tx);
  db.notifications.unshift({
    id: generateSafeId('ntf'),
    recipientUid: params.targetUid,
    senderUid: 'admin',
    type: 'payment_released',
    title:
      params.actionType === 'credit'
        ? `₹${cleanAmount.toLocaleString('en-IN')} Credited by Admin`
        : params.actionType === 'debit'
          ? `₹${cleanAmount.toLocaleString('en-IN')} Debited from Wallet`
          : `₹${cleanAmount.toLocaleString('en-IN')} UPI Payout Issued`,
    message: `${tx.label} (Ref: ${tx.reference}).`,
    read: false,
    targetView: 'wallet',
    createdAt: now,
  });
  saveLocalDb(db);
  return tx;
}

function creditReferralCommissionsLocal(
  db: LocalDb,
  opts: {
    payer: LocalUserRecord;
    planName: string;
    planAmount: number;
    sourceRefId: string;
    overrideRefCode?: string;
    cfg: PlatformCommerceConfig;
    now: string;
  }
): ReferralCommissionRecord[] {
  const { payer, planName, planAmount, sourceRefId, overrideRefCode, cfg, now } = opts;
  const cleanAmount = Math.max(0, Math.round((Number(planAmount) || 0) * 100) / 100);
  if (cleanAmount <= 0) return [];

  const levelPcts: Array<{ level: 1 | 2 | 3; pct: number }> = [
    { level: 1, pct: Math.max(0, Math.min(50, Number(cfg.referralCommissionPercent || 0))) },
    { level: 2, pct: Math.max(0, Math.min(50, Number(cfg.referralL2Percent || 0))) },
    { level: 3, pct: Math.max(0, Math.min(50, Number(cfg.referralL3Percent || 0))) },
  ];
  const buyerBonusPct = Math.max(0, Math.min(50, Number(cfg.referredUserBonusPercent ?? 5)));
  const buyerBonusAmount =
    buyerBonusPct > 0 ? Math.round(((cleanAmount * buyerBonusPct) / 100) * 100) / 100 : 0;

  // Apply checkout referral code fallback if buyer wasn't linked at signup
  const cleanOverride = (overrideRefCode || '').trim().toUpperCase();
  if (cleanOverride && !payer.privateUser.referredByUid && !payer.privateUser.referredByCode) {
    const refOwner = db.users.find(
      (u) =>
        u.uid !== payer.uid &&
        (u.publicProfile.referralCode || '').trim().toUpperCase() === cleanOverride
    );
    if (refOwner) {
      payer.privateUser.referredByCode = cleanOverride;
      payer.privateUser.referredByUid = refOwner.uid;
      payer.publicProfile.referredByUid = refOwner.uid;
    }
  }

  const visited = new Set<string>([payer.uid]);
  let currentMember = payer;
  const buyerName =
    payer.publicProfile.publicDisplayName || payer.publicProfile.displayName || 'Member';
  const created: ReferralCommissionRecord[] = [];
  let directReferrer: LocalUserRecord | null = null;
  let directReferrerPct = levelPcts[0].pct;
  let directReferrerAmt = Math.round(((cleanAmount * levelPcts[0].pct) / 100) * 100) / 100;
  let appliedRefCode = (payer.privateUser.referredByCode || cleanOverride || '').trim().toUpperCase();

  for (const step of levelPcts) {
    const refUid = currentMember.privateUser.referredByUid || currentMember.publicProfile.referredByUid;
    const refCode = (currentMember.privateUser.referredByCode || '').trim().toUpperCase();
    const upline =
      (refUid ? db.users.find((u) => u.uid === refUid) : undefined) ||
      (refCode
        ? db.users.find(
            (u) =>
              u.uid !== currentMember.uid &&
              (u.publicProfile.referralCode || '').trim().toUpperCase() === refCode
          )
        : undefined);
    if (!upline || visited.has(upline.uid)) break;
    visited.add(upline.uid);
    if (step.level === 1) {
      directReferrer = upline;
      if (!appliedRefCode) appliedRefCode = (upline.publicProfile.referralCode || '').trim().toUpperCase();
    }

    const alreadyCredited = db.referralCommissions.some(
      (existing) =>
        existing.paymentRequestId === sourceRefId &&
        existing.referrerUid === upline.uid &&
        existing.recipientRole !== 'referred_buyer' &&
        (existing.referralLevel || 1) === step.level
    );
    if (alreadyCredited) {
      currentMember = upline;
      continue;
    }

    if (step.pct > 0) {
      const commissionAmount = Math.round(((cleanAmount * step.pct) / 100) * 100) / 100;
      if (commissionAmount > 0) {
        if (step.level === 1) {
          directReferrerPct = step.pct;
          directReferrerAmt = commissionAmount;
        }
        const commRecord: ReferralCommissionRecord = {
          id: generateSafeId('comm'),
          referrerUid: upline.uid,
          referrerName: upline.publicProfile.publicDisplayName || upline.publicProfile.displayName,
          referrerUpiId: upline.privateUser.upiId || undefined,
          referredUid: payer.uid,
          referredName: buyerName,
          paymentRequestId: sourceRefId,
          subscriptionPlanName: planName || 'Pro Plan',
          subscriptionAmount: cleanAmount,
          referralLevel: step.level,
          recipientRole: 'referrer',
          referralCodeUsed: appliedRefCode || undefined,
          commissionPercent: step.pct,
          commissionAmount,
          counterpartPercent: step.level === 1 ? buyerBonusPct : 0,
          counterpartAmount: step.level === 1 ? buyerBonusAmount : 0,
          payoutStatus: 'credited_to_wallet',
          createdAt: now,
          updatedAt: now,
        };
        db.referralCommissions.push(commRecord);
        created.push(commRecord);

        db.transactions.push({
          id: generateSafeId('tx'),
          fromUid: 'platform_referral',
          toUid: upline.uid,
          participantIds: [upline.uid],
          type: 'referral_commission',
          method: 'wallet',
          amount: commissionAmount,
          status: 'completed',
          reference: `REF-L${step.level}-${sourceRefId.slice(-6).toUpperCase()}`,
          label: `Level ${step.level} (${step.pct}%) referral reward from ${buyerName}'s ${commRecord.subscriptionPlanName} (₹${cleanAmount})`,
          createdAt: now,
          updatedAt: now,
        });

        db.notifications.unshift({
          id: generateSafeId('ntf'),
          recipientUid: upline.uid,
          senderUid: 'platform_referral',
          type: 'payment_released',
          title: `₹${commissionAmount.toLocaleString('en-IN')} (${step.pct}%) Referral Reward Credited!`,
          message: `${buyerName} activated ${commRecord.subscriptionPlanName} (₹${cleanAmount}). You received ₹${commissionAmount} (${step.pct}% L${step.level}) in Wallet${step.level === 1 && buyerBonusAmount > 0 ? ` · ${buyerName} also received ₹${buyerBonusAmount} (${buyerBonusPct}%).` : '.'}`,
          read: false,
          targetView: 'referrals',
          createdAt: now,
        });
      }
    }
    currentMember = upline;
  }

  // Credit Welcome Bonus to Referred Buyer (Two-Party Reward)
  if (directReferrer && buyerBonusAmount > 0) {
    const buyerAlreadyCredited = db.referralCommissions.some(
      (existing) =>
        existing.paymentRequestId === sourceRefId &&
        existing.referredUid === payer.uid &&
        (existing.recipientRole === 'referred_buyer' || existing.referralLevel === 0)
    );
    if (!buyerAlreadyCredited) {
      const refName =
        directReferrer.publicProfile.publicDisplayName || directReferrer.publicProfile.displayName;
      const buyerRecord: ReferralCommissionRecord = {
        id: generateSafeId('comm'),
        referrerUid: directReferrer.uid,
        referrerName: refName,
        referrerUpiId: payer.privateUser.upiId || undefined,
        referredUid: payer.uid,
        referredName: buyerName,
        paymentRequestId: sourceRefId,
        subscriptionPlanName: planName || 'Pro Plan',
        subscriptionAmount: cleanAmount,
        referralLevel: 0,
        recipientRole: 'referred_buyer',
        referralCodeUsed: appliedRefCode || undefined,
        commissionPercent: buyerBonusPct,
        commissionAmount: buyerBonusAmount,
        counterpartPercent: directReferrerPct,
        counterpartAmount: directReferrerAmt,
        payoutStatus: 'credited_to_wallet',
        createdAt: now,
        updatedAt: now,
      };
      db.referralCommissions.push(buyerRecord);
      created.push(buyerRecord);

      db.transactions.push({
        id: generateSafeId('tx'),
        fromUid: 'platform_referral',
        toUid: payer.uid,
        participantIds: [payer.uid],
        type: 'referral_commission',
        method: 'wallet',
        amount: buyerBonusAmount,
        status: 'completed',
        reference: `REF-BUYER-${sourceRefId.slice(-6).toUpperCase()}`,
        label: `Referral Welcome Bonus (${buyerBonusPct}%) on ${buyerRecord.subscriptionPlanName} via ${refName}${appliedRefCode ? ` (${appliedRefCode})` : ''}`,
        createdAt: now,
        updatedAt: now,
      });

      db.notifications.unshift({
        id: generateSafeId('ntf'),
        recipientUid: payer.uid,
        senderUid: 'platform_referral',
        type: 'payment_released',
        title: `₹${buyerBonusAmount.toLocaleString('en-IN')} (${buyerBonusPct}%) Referral Bonus Credited!`,
        message: `Using referral code${appliedRefCode ? ` ${appliedRefCode}` : ''} (${refName}) credited ₹${buyerBonusAmount} (${buyerBonusPct}%) to your Wallet and ₹${directReferrerAmt} (${directReferrerPct}%) to ${refName}.`,
        read: false,
        targetView: 'referrals',
        createdAt: now,
      });
    }
  }

  return created;
}

export async function adminUpdateUserMembership(params: {
  targetUid: string;
  subscriptionStatus: 'none' | 'active' | 'expired';
  subscriptionPlanId?: string;
  subscriptionPlanName?: string;
  subscriptionExpiresAt?: string;
  planAmount?: number;
  role?: UserRole;
  note?: string;
}): Promise<PublicProfile> {
  const cleanNote = clipString(params.note || '', 180);
  const cfg = loadLocalCommerceConfig();
  const matchedPlan = cfg.subscriptionPlans.find(
    (pl) =>
      (params.subscriptionPlanId && pl.id === params.subscriptionPlanId) ||
      (params.subscriptionPlanName &&
        pl.name.trim().toLowerCase() === params.subscriptionPlanName.trim().toLowerCase())
  );
  const resolvedPlanAmount =
    typeof params.planAmount === 'number' && params.planAmount >= 0
      ? params.planAmount
      : matchedPlan?.priceInr ?? 0;

  if (isLocalFallbackWithRemoteSheet()) {
    throw new Error(LOCAL_FALLBACK_ADMIN_ACTION_ERROR);
  }
  if (getAppsScriptUrl()) {
    const res = await callAppsScript<{ ok: boolean; publicProfile: PublicProfile }>(
      'admin_update_membership',
      {
        ...params,
        planAmount: resolvedPlanAmount,
        referralCommissionPercent: cfg.referralCommissionPercent,
        referralL2Percent: cfg.referralL2Percent,
        referralL3Percent: cfg.referralL3Percent,
        referredUserBonusPercent: cfg.referredUserBonusPercent,
      }
    );
    return res.publicProfile;
  }

  const db = loadLocalDb();
  const user = db.users.find((u) => u.uid === params.targetUid);
  if (!user) throw new Error('Target member not found.');
  const now = new Date().toISOString();
  const prevStatus = user.publicProfile.subscriptionStatus || 'none';
  const prevPlanId = user.publicProfile.subscriptionPlanId || '';

  user.publicProfile.subscriptionStatus = params.subscriptionStatus;
  if (params.subscriptionPlanId !== undefined) {
    user.publicProfile.subscriptionPlanId = params.subscriptionPlanId || undefined;
  }
  if (params.subscriptionPlanName !== undefined) {
    user.publicProfile.subscriptionPlanName = params.subscriptionPlanName || undefined;
  }
  if (params.subscriptionStatus === 'active') {
    user.publicProfile.subscriptionStartsAt = user.publicProfile.subscriptionStartsAt || now;
    if (params.subscriptionExpiresAt) {
      user.publicProfile.subscriptionExpiresAt = params.subscriptionExpiresAt;
    } else if (!user.publicProfile.subscriptionExpiresAt) {
      user.publicProfile.subscriptionExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    }
  } else if (params.subscriptionExpiresAt !== undefined) {
    user.publicProfile.subscriptionExpiresAt = params.subscriptionExpiresAt || undefined;
  }
  if (params.role && ['user', 'admin'].includes(params.role)) {
    const targetIsPrime =
      Boolean(user.privateUser.isPrimeAdmin) ||
      isBootstrapAdminEmail(user.email);
    const actorRec = db.users.find((u) => u.uid === localCurrentUid);
    const actorIsPrime =
      Boolean(actorRec?.privateUser.isPrimeAdmin) ||
      isBootstrapAdminEmail(actorRec?.email);
    const resolvedRole = resolveAdminAssignedRole({
      requestedRole: params.role,
      currentRole: user.publicProfile.role,
      actorIsPrimeAdmin: actorIsPrime,
      targetIsPrimeAdmin: targetIsPrime,
    });
    user.publicProfile.role = resolvedRole;
    user.privateUser.role = resolvedRole;
    user.publicProfile.isAdmin = resolvedRole === 'admin' ? true : undefined;
    user.privateUser.isAdmin = resolvedRole === 'admin' ? true : undefined;
    user.privateUser.updatedAt = now;
    const targetEmail = user.email.trim().toLowerCase();
    const existingAdm = db.admins.find((a) => a.email.toLowerCase() === targetEmail);
    if (resolvedRole === 'admin') {
      if (existingAdm) {
        existingAdm.status = 'active';
      } else {
        db.admins.push({
          id: generateSafeId('adm'),
          uid: user.uid,
          displayName: user.publicProfile.displayName || 'Admin',
          email: targetEmail,
          phone: user.privateUser.phone || '',
          designation: 'Platform Admin',
          city: user.publicProfile.city || 'Betul, Madhya Pradesh',
          address: user.privateUser.fullAddress || '',
          notes: 'Promoted via Admin Inspector',
          status: 'active',
          addedBy: actorRec?.email || BOOTSTRAP_ADMIN_EMAIL || 'admin',
          createdAt: now,
          updatedAt: now,
        });
      }
    } else if (existingAdm && !targetIsPrime) {
      existingAdm.status = 'revoked';
    }
  }
  user.publicProfile.updatedAt = now;

  // Auto-credit 3-level referral commissions when Admin activates or upgrades a paid plan
  const isActivationOrUpgrade =
    params.subscriptionStatus === 'active' &&
    (prevStatus !== 'active' ||
      (params.subscriptionPlanId && params.subscriptionPlanId !== prevPlanId));
  if (isActivationOrUpgrade && resolvedPlanAmount > 0) {
    const planLabel =
      user.publicProfile.subscriptionPlanName || matchedPlan?.name || 'Pro Plan';
    const activationRef = `ADM-SUB-${params.targetUid.slice(-4).toUpperCase()}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
    db.transactions.push({
      id: generateSafeId('tx'),
      fromUid: params.targetUid,
      toUid: 'platform_subscription',
      participantIds: [params.targetUid],
      type: 'subscription_payment',
      method: 'upi',
      amount: resolvedPlanAmount,
      status: 'completed',
      reference: activationRef,
      label: `${planLabel} activated by Admin`,
      createdAt: now,
      updatedAt: now,
    });
    creditReferralCommissionsLocal(db, {
      payer: user,
      planName: planLabel,
      planAmount: resolvedPlanAmount,
      sourceRefId: activationRef,
      cfg,
      now,
    });
  }

  db.notifications.unshift({
    id: generateSafeId('ntf'),
    recipientUid: params.targetUid,
    senderUid: 'admin',
    type: 'verification_update',
    title: `Membership Updated: ${params.subscriptionStatus.toUpperCase()}`,
    message:
      params.subscriptionStatus === 'active'
        ? `Admin activated ${user.publicProfile.subscriptionPlanName || 'Pro Membership'}${user.publicProfile.subscriptionExpiresAt ? ` until ${new Date(user.publicProfile.subscriptionExpiresAt).toLocaleDateString('en-IN')}` : ''}.${cleanNote ? ` Note: ${cleanNote}` : ''}`
        : `Admin set your membership status to ${params.subscriptionStatus}.${cleanNote ? ` Note: ${cleanNote}` : ''}`,
    read: false,
    targetView: 'subscriptions',
    createdAt: now,
  });
  saveLocalDb(db);
  return user.publicProfile;
}

export interface AdminDeleteUserCounts {
  driveFilesTrashed: number;
  driveRowsDeleted: number;
  sessionsDeleted: number;
  jobsDeleted: number;
  applicationsDeleted: number;
  transactionsDeleted: number;
  reviewsDeleted: number;
  notificationsDeleted: number;
  connectionsDeleted: number;
  paymentRequestsDeleted: number;
  referralCommissionsDeleted: number;
  instantReferralsDeleted: number;
  adminsDeleted: number;
  dynamicRowsDeleted: number;
  unlinkedDownlines: number;
  usersDeleted: number;
}

export interface AdminDeleteUserResult {
  deletedUid: string;
  deletedName: string;
  deletedEmail?: string;
  counts: AdminDeleteUserCounts;
  mode: 'apps_script_full' | 'apps_script_partial' | 'local';
  needsScriptVersionBump?: boolean;
}

function purgeUserFromLocalDb(targetUid: string): {
  deletedName: string;
  deletedEmail: string;
  counts: AdminDeleteUserCounts;
} {
  const db = loadLocalDb();
  const targetRecord = db.users.find((u) => u.uid === targetUid);
  const deletedName =
    targetRecord?.publicProfile.displayName ||
    targetRecord?.privateUser.email ||
    'Member';
  const deletedEmail = (targetRecord?.privateUser.email || '').trim().toLowerCase();
  const targetRefCode = (targetRecord?.publicProfile.referralCode || '').trim().toUpperCase();

  const beforeJobs = db.jobs.length;
  db.jobs = db.jobs
    .filter((j) => j.employerId !== targetUid)
    .map((j) =>
      j.assignedWorkerId === targetUid
        ? { ...j, assignedWorkerId: undefined, assignedWorkerName: undefined }
        : j
    );

  const beforeApps = db.applications.length;
  db.applications = db.applications.filter(
    (a) => a.workerId !== targetUid && a.employerId !== targetUid
  );

  const beforeTxs = db.transactions.length;
  db.transactions = db.transactions.filter(
    (t) =>
      t.fromUid !== targetUid &&
      t.toUid !== targetUid &&
      !(Array.isArray(t.participantIds) && t.participantIds.includes(targetUid))
  );

  const beforeRevs = db.reviews.length;
  db.reviews = db.reviews.filter(
    (r) => r.reviewerId !== targetUid && r.targetUid !== targetUid
  );

  const beforeNotifs = db.notifications.length;
  db.notifications = db.notifications.filter(
    (n) => n.recipientUid !== targetUid && n.senderUid !== targetUid
  );

  const beforeConns = db.connections.length;
  db.connections = db.connections.filter(
    (c) => c.followerUid !== targetUid && c.targetUid !== targetUid
  );

  const beforePayReqs = db.paymentRequests.length;
  db.paymentRequests = db.paymentRequests.filter((p) => p.uid !== targetUid);

  const beforeComms = db.referralCommissions.length;
  db.referralCommissions = db.referralCommissions.filter(
    (c) => c.referrerUid !== targetUid && c.referredUid !== targetUid
  );

  const beforeFiles = db.driveFiles.length;
  db.driveFiles = db.driveFiles.filter((f) => f.ownerUid !== targetUid);

  let unlinkedDownlines = 0;
  const beforeUsers = db.users.length;
  db.users = db.users
    .filter((u) => u.uid !== targetUid)
    .map((u) => {
      const refUidMatch = u.publicProfile.referredByUid === targetUid || u.privateUser.referredByUid === targetUid;
      const refCodeMatch =
        Boolean(targetRefCode) &&
        (u.privateUser.referredByCode || '').trim().toUpperCase() === targetRefCode;
      if (refUidMatch || refCodeMatch) {
        unlinkedDownlines++;
        return {
          ...u,
          publicProfile: { ...u.publicProfile, referredByUid: undefined },
          privateUser: {
            ...u.privateUser,
            referredByUid: undefined,
            referredByCode: undefined,
          },
        };
      }
      return u;
    });

  saveLocalDb(db);

  const driveDeleted = beforeFiles - db.driveFiles.length;
  return {
    deletedName,
    deletedEmail,
    counts: {
      driveFilesTrashed: driveDeleted,
      driveRowsDeleted: driveDeleted,
      sessionsDeleted: 0,
      jobsDeleted: beforeJobs - db.jobs.length,
      applicationsDeleted: beforeApps - db.applications.length,
      transactionsDeleted: beforeTxs - db.transactions.length,
      reviewsDeleted: beforeRevs - db.reviews.length,
      notificationsDeleted: beforeNotifs - db.notifications.length,
      connectionsDeleted: beforeConns - db.connections.length,
      paymentRequestsDeleted: beforePayReqs - db.paymentRequests.length,
      referralCommissionsDeleted: beforeComms - db.referralCommissions.length,
      instantReferralsDeleted: 0,
      adminsDeleted: 0,
      dynamicRowsDeleted: 0,
      unlinkedDownlines,
      usersDeleted: beforeUsers - db.users.length,
    },
  };
}

/**
 * Permanently deletes a member and ALL related data (Sheets rows, referral records & downline links,
 * jobs, transactions, KYC & profile photos in Google Drive).
 * Enforces strict server-side Prime Super Admin & self-delete protections.
 */
export async function adminDeleteUserCompletely(params: {
  targetUid: string;
  targetName?: string;
  targetEmail?: string;
  memberDriveFiles?: DriveStoredFile[];
  memberJobs?: Job[];
}): Promise<AdminDeleteUserResult> {
  const targetUid = String(params.targetUid || '').trim();
  if (!targetUid) throw new Error('Target member UID is required.');
  if (isBootstrapAdminEmail(params.targetEmail)) {
    throw new Error('Prime Super Admin account is permanently protected and cannot be deleted.');
  }

  if (isLocalFallbackWithRemoteSheet()) {
    throw new Error(LOCAL_FALLBACK_ADMIN_ACTION_ERROR);
  }

  if (getAppsScriptUrl()) {
    try {
      const res = await callAppsScript<{
        ok: boolean;
        deletedUid: string;
        deletedName: string;
        deletedEmail?: string;
        counts: AdminDeleteUserCounts;
      }>('admin_delete_user', { targetUid });

      purgeUserFromLocalDb(targetUid);
      return {
        deletedUid: res.deletedUid || targetUid,
        deletedName: res.deletedName || params.targetName || 'Member',
        deletedEmail: res.deletedEmail || params.targetEmail,
        counts: res.counts,
        mode: 'apps_script_full',
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!/Unknown action/i.test(msg)) {
        throw err;
      }

      // Graceful partial cleanup when deployed Code.gs hasn't been bumped to the new version yet:
      // Clean reachable Drive files, Jobs, and suspend account immediately, then advise 1-click New Version deploy (same URL).
      let driveFilesTrashed = 0;
      for (const f of params.memberDriveFiles || []) {
        if (!f?.id) continue;
        try {
          await deleteDriveFileViaScript(f.id);
          driveFilesTrashed++;
        } catch {
          // Locked verified Aadhaar file requires updated Code.gs admin_delete_user
        }
      }
      let jobsDeleted = 0;
      for (const j of params.memberJobs || []) {
        if (!j?.id) continue;
        try {
          await adminModerateJob({ jobId: j.id, action: 'delete' });
          jobsDeleted++;
        } catch {
          // Non-fatal
        }
      }
      try {
        await adminToggleUserSuspension({ targetUid, suspend: true });
      } catch {
        // Non-fatal
      }

      const localPurge = purgeUserFromLocalDb(targetUid);
      return {
        deletedUid: targetUid,
        deletedName: params.targetName || localPurge.deletedName,
        deletedEmail: params.targetEmail || localPurge.deletedEmail,
        counts: {
          ...localPurge.counts,
          driveFilesTrashed,
          driveRowsDeleted: driveFilesTrashed,
          jobsDeleted,
        },
        mode: 'apps_script_partial',
        needsScriptVersionBump: true,
      };
    }
  }

  const localPurge = purgeUserFromLocalDb(targetUid);
  return {
    deletedUid: targetUid,
    deletedName: params.targetName || localPurge.deletedName,
    deletedEmail: params.targetEmail || localPurge.deletedEmail,
    counts: localPurge.counts,
    mode: 'local',
  };
}

export interface SheetRoleMigrationResult {
  totalScanned: number;
  updatedCount: number;
  updates: Array<{
    uid: string;
    email?: string;
    previousRole: string;
    nextRole: UserRole;
  }>;
  mode: 'apps_script' | 'local';
  needsScriptVersionBump?: boolean;
}

export async function adminMigrateSheetRoles(): Promise<SheetRoleMigrationResult> {
  // Always normalize local DB entries immediately
  const db = loadLocalDb();
  const activeAdmins = db.admins
    .filter((a) => a && a.email && a.status === 'active')
    .map((a) => a.email);
  const localDiff = computeSheetRoleMigrations(
    db.users.map((u) => ({
      uid: u.uid,
      email: u.email,
      role: u.publicProfile?.role ?? u.privateUser?.role,
    })),
    activeAdmins,
    BOOTSTRAP_ADMIN_EMAIL
  );
  if (localDiff.length > 0) {
    const byUid = new Map(localDiff.map((u) => [u.uid, u.nextRole]));
    const now = new Date().toISOString();
    for (const rec of db.users) {
      const nextRole = byUid.get(rec.uid);
      if (!nextRole) continue;
      rec.publicProfile.role = nextRole;
      rec.publicProfile.isAdmin = nextRole === 'admin' ? true : undefined;
      rec.publicProfile.updatedAt = now;
      rec.privateUser.role = nextRole;
      rec.privateUser.isAdmin = nextRole === 'admin' ? true : undefined;
      rec.privateUser.updatedAt = now;
    }
    saveLocalDb(db);
  }

  if (getAppsScriptUrl()) {
    try {
      const res = await callAppsScript<{
        ok: boolean;
        totalScanned: number;
        updatedCount: number;
        updates: Array<{
          uid: string;
          email?: string;
          previousRole: string;
          nextRole: UserRole;
        }>;
      }>('admin_migrate_roles', {});
      return {
        totalScanned: res.totalScanned ?? 0,
        updatedCount: res.updatedCount ?? 0,
        updates: Array.isArray(res.updates) ? res.updates : [],
        mode: 'apps_script',
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/Unknown action/i.test(msg)) {
        return {
          totalScanned: db.users.length,
          updatedCount: localDiff.length,
          updates: localDiff,
          mode: 'local',
          needsScriptVersionBump: true,
        };
      }
      throw err;
    }
  }

  return {
    totalScanned: db.users.length,
    updatedCount: localDiff.length,
    updates: localDiff,
    mode: 'local',
  };
}

export interface BulkSyncUserInput {
  uid: string;
  email: string;
  displayName?: string;
  role?: UserRole;
  networkIdentity?: NetworkIdentity;
  phone?: string;
  city?: string;
  fullAddress?: string;
  upiId?: string;
  idType?: IdDocType;
  idLastFour?: string;
  aadhaarMasked?: string;
  aadhaarFrontFileId?: string;
  aadhaarFrontUrl?: string;
  aadhaarBackFileId?: string;
  aadhaarBackUrl?: string;
  kycDocuments?: KycDocumentItem[];
  businessRegNote?: string;
  verificationNote?: string;
  verificationStatus?: string;
  accountStatus?: string;
  avatarUrl?: string;
  pinHash?: string;
  pinSalt?: string;
  hasPin?: boolean;
  pinSetAt?: string;
}

export async function bulkSyncUsersToDriveAndSheet(
  users: BulkSyncUserInput[]
): Promise<{
  syncedCount: number;
  createdCount: number;
  updatedCount: number;
  folderCount: number;
  mode: 'apps_script' | 'local';
}> {
  const validUsers = users.filter((u) => u && u.uid && u.email);
  if (validUsers.length === 0) {
    return { syncedCount: 0, createdCount: 0, updatedCount: 0, folderCount: 0, mode: 'local' };
  }

  if (isLiveAppsScriptSession()) {
    try {
      const res = await callAppsScript<{
        ok: boolean;
        syncedCount?: number;
        createdCount?: number;
        updatedCount?: number;
        folderCount?: number;
      }>('admin_bulk_sync_users', {
        users: validUsers.slice(0, 200),
        createDriveFolders: true,
      });
      return {
        syncedCount: res.syncedCount ?? validUsers.length,
        createdCount: res.createdCount ?? 0,
        updatedCount: res.updatedCount ?? validUsers.length,
        folderCount: res.folderCount ?? 0,
        mode: 'apps_script',
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!isGoogleAuthBridgePendingError(err) && !/Unknown action/i.test(msg)) {
        throw err;
      }
      warnGoogleAuthBridgePending(err);
    }
  }

  // Local fallback upsert
  const db = loadLocalDb();
  const now = new Date().toISOString();
  let createdCount = 0;
  let updatedCount = 0;
  for (const u of validUsers) {
    const existing = db.users.find((x) => x.uid === u.uid || x.email.toLowerCase() === u.email.toLowerCase());
    if (existing) {
      existing.privateUser = {
        ...existing.privateUser,
        phone: u.phone || existing.privateUser.phone,
        fullAddress: u.fullAddress || existing.privateUser.fullAddress,
        upiId: u.upiId || existing.privateUser.upiId,
        idType: u.idType || existing.privateUser.idType,
        idLastFour: u.idLastFour || existing.privateUser.idLastFour,
        aadhaarMasked: u.aadhaarMasked || existing.privateUser.aadhaarMasked,
        aadhaarFrontFileId: u.aadhaarFrontFileId || existing.privateUser.aadhaarFrontFileId,
        aadhaarFrontUrl: u.aadhaarFrontUrl || existing.privateUser.aadhaarFrontUrl,
        aadhaarBackFileId: u.aadhaarBackFileId || existing.privateUser.aadhaarBackFileId,
        aadhaarBackUrl: u.aadhaarBackUrl || existing.privateUser.aadhaarBackUrl,
        kycDocuments: u.kycDocuments || existing.privateUser.kycDocuments,
        verificationStatus: (u.verificationStatus as PrivateUser['verificationStatus']) || existing.privateUser.verificationStatus,
        hasPin: u.hasPin ?? existing.privateUser.hasPin,
        pinHash: u.pinHash || existing.privateUser.pinHash,
        pinSalt: u.pinSalt || existing.privateUser.pinSalt,
        pinSetAt: u.pinSetAt || existing.privateUser.pinSetAt,
        updatedAt: now,
      };
      existing.publicProfile = {
        ...existing.publicProfile,
        displayName: u.displayName || existing.publicProfile.displayName,
        city: u.city || existing.publicProfile.city,
        verificationStatus: (u.verificationStatus as PublicProfile['verificationStatus']) || existing.publicProfile.verificationStatus,
        updatedAt: now,
      };
      updatedCount++;
    } else {
      const displayName = u.displayName || u.email.split('@')[0] || 'Member';
      const role: UserRole = isBootstrapAdminEmail(u.email) || u.role === 'admin' ? 'admin' : 'user';
      db.users.push({
        uid: u.uid,
        email: u.email.toLowerCase(),
        salt: generateSafeId('salt'),
        passwordHash: '',
        publicProfile: {
          uid: u.uid,
          displayName,
          email: u.email.toLowerCase(),
          role,
          networkIdentity: u.networkIdentity || 'worker',
          city: u.city || '',
          skills: [],
          avatarUrl: u.avatarUrl || '',
          availableForWork: true,
          verificationStatus: (u.verificationStatus as PublicProfile['verificationStatus']) || 'unverified',
          accountStatus: u.accountStatus === 'suspended' ? 'suspended' : 'active',
          isPublic: true,
          ratingAvg: 0,
          ratingCount: 0,
          completedJobs: 0,
          createdAt: now,
          updatedAt: now,
        },
        privateUser: {
          uid: u.uid,
          email: u.email.toLowerCase(),
          role,
          networkIdentity: u.networkIdentity || 'worker',
          phone: u.phone || '',
          fullAddress: u.fullAddress || '',
          upiId: u.upiId || '',
          idType: u.idType || 'none',
          idLastFour: u.idLastFour || '',
          aadhaarMasked: u.aadhaarMasked,
          aadhaarFrontFileId: u.aadhaarFrontFileId,
          aadhaarFrontUrl: u.aadhaarFrontUrl,
          aadhaarBackFileId: u.aadhaarBackFileId,
          aadhaarBackUrl: u.aadhaarBackUrl,
          kycDocuments: u.kycDocuments,
          businessRegNote: u.businessRegNote,
          verificationNote: u.verificationNote,
          verificationStatus: (u.verificationStatus as PrivateUser['verificationStatus']) || 'unverified',
          accountStatus: u.accountStatus === 'suspended' ? 'suspended' : 'active',
          hasPin: u.hasPin,
          pinHash: u.pinHash,
          pinSalt: u.pinSalt,
          pinSetAt: u.pinSetAt,
          language: 'en',
          pushEnabled: false,
          createdAt: now,
          updatedAt: now,
        },
      });
      createdCount++;
    }
  }
  saveLocalDb(db);
  return {
    syncedCount: validUsers.length,
    createdCount,
    updatedCount,
    folderCount: 0,
    mode: 'local',
  };
}

export async function fetchAdminStorageBreakdown(params: {
  publicUsers: PublicProfile[];
  privateUsers?: PrivateUser[];
  jobs: Job[];
  applications: Application[];
  transactions: Transaction[];
  paymentRequests: PaymentVerificationRequest[];
  reviews: Review[];
  notifications: AppNotification[];
  driveFiles: DriveStoredFile[];
  protectedEmails?: string[];
  protectedUids?: string[];
}): Promise<StorageBreakdownReport> {
  const [firestoreCollectionBytes, remoteSheetStats] = await Promise.all([
    isFirebaseConfigured()
      ? fetchFirestoreStorageStats().catch(() => undefined)
      : Promise.resolve(undefined),
    isLiveAppsScriptSession()
      ? callAppsScript<{
          ok: boolean;
          sheets?: { totalRows: number; estimatedBytes: number; sheetCounts?: Record<string, number> };
          drive?: {
            filesCount: number;
            photosCount: number;
            docsCount: number;
            totalBytes: number;
            photosBytes: number;
            docsBytes: number;
          };
        }>('admin_storage_breakdown', {}).catch(() => null)
      : Promise.resolve(null),
  ]);

  const effectiveDriveFiles: DriveStoredFile[] =
    remoteSheetStats?.drive && remoteSheetStats.drive.filesCount > 0 && params.driveFiles.length === 0
      ? [
          {
            id: 'remote_drive_photos_agg',
            ownerUid: 'platform',
            category: 'shop_photo',
            name: `${remoteSheetStats.drive.photosCount} Drive Photos`,
            mimeType: 'image/jpeg',
            size: String(remoteSheetStats.drive.photosBytes || 0),
            createdTime: new Date().toISOString(),
          },
          ...(remoteSheetStats.drive.docsCount > 0
            ? [
                {
                  id: 'remote_drive_docs_agg',
                  ownerUid: 'platform',
                  category: 'other' as DriveFileCategory,
                  name: `${remoteSheetStats.drive.docsCount} Drive Documents`,
                  mimeType: 'application/pdf',
                  size: String(remoteSheetStats.drive.docsBytes || 0),
                  createdTime: new Date().toISOString(),
                },
              ]
            : []),
        ]
      : params.driveFiles;

  const report = buildStorageBreakdownReport({
    publicUsers: params.publicUsers,
    privateUsers: params.privateUsers,
    jobs: params.jobs,
    applications: params.applications,
    transactions: params.transactions,
    paymentRequests: params.paymentRequests,
    reviews: params.reviews,
    notifications: params.notifications,
    driveFiles: effectiveDriveFiles,
    firestoreCollectionBytes,
    sheetsRemoteStats: remoteSheetStats?.sheets || null,
    protectedEmails: params.protectedEmails,
    protectedUids: params.protectedUids,
  });

  // Override Drive bucket with exact recursive Drive stats when available
  if (remoteSheetStats?.drive && remoteSheetStats.drive.totalBytes > 0) {
    report.drive = {
      label: 'Google Drive (Media & KYC)',
      recordsCount: remoteSheetStats.drive.filesCount,
      mediaCount: remoteSheetStats.drive.photosCount,
      textBytes: remoteSheetStats.drive.docsBytes,
      mediaBytes: remoteSheetStats.drive.photosBytes,
      totalBytes: remoteSheetStats.drive.totalBytes,
      details: {
        photosCount: remoteSheetStats.drive.photosCount,
        documentsCount: remoteSheetStats.drive.docsCount,
        photosBytes: remoteSheetStats.drive.photosBytes,
        documentsBytes: remoteSheetStats.drive.docsBytes,
      },
    };
    report.combinedBytes =
      report.firebase.totalBytes + report.sheets.totalBytes + report.drive.totalBytes;
  }

  return report;
}

export async function runAdminOneYearInactiveCleanup(params: {
  publicUsers: PublicProfile[];
  privateUsers?: PrivateUser[];
  protectedEmails?: string[];
  protectedUids?: string[];
  cutoffDays?: number;
}): Promise<InactiveCleanupResult> {
  const merged = (
    params.privateUsers && params.privateUsers.length > 0
      ? params.privateUsers.map((priv) => {
          const pub = params.publicUsers.find((p) => p.uid === priv.uid);
          return { ...(pub || {}), ...priv };
        })
      : params.publicUsers
  ) as Array<PublicProfile & Partial<PrivateUser>>;

  const inactive = findOneYearInactiveUsers(
    merged,
    Date.now(),
    params.protectedEmails,
    params.protectedUids
  );
  const inactiveUids = inactive.map((u) => u.uid);
  const skippedAdminsCount = merged.filter((u) =>
    isAdminProtectedAccount(u, params.protectedEmails, params.protectedUids)
  ).length;
  const cutoffIso = new Date(
    Date.now() - (params.cutoffDays || 365) * 24 * 60 * 60 * 1000
  ).toISOString();

  const errors: string[] = [];
  let deletedDriveFilesCount = 0;
  let sheetOk = false;
  let fbOk = false;

  if (isFirebaseConfigured() && inactiveUids.length > 0) {
    const fbRes = await cleanupOneYearInactiveUsersInFirestore(
      inactiveUids,
      params.protectedUids,
      params.protectedEmails
    ).catch((err) => ({
      deletedUsers: 0,
      deletedRelatedDocs: 0,
      errors: [err instanceof Error ? err.message : String(err)],
    }));
    fbOk = fbRes.deletedUsers > 0 || inactiveUids.length === 0;
    errors.push(...fbRes.errors);
  }

  if (isLiveAppsScriptSession()) {
    try {
      const sheetRes = await callAppsScript<{
        ok: boolean;
        deletedUsersCount?: number;
        deletedDriveFilesCount?: number;
      }>('admin_cleanup_inactive_users', {
        inactiveUids,
        cutoffDays: params.cutoffDays || 365,
      });
      sheetOk = Boolean(sheetRes.ok);
      deletedDriveFilesCount = Number(sheetRes.deletedDriveFilesCount || 0);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  // Also purge from local fallback DB
  if (inactiveUids.length > 0) {
    for (const uid of inactiveUids) {
      purgeUserFromLocalDb(uid);
    }
  }

  return {
    success: errors.length === 0,
    cutoffIso,
    deletedUsersCount: inactiveUids.length,
    deletedUserUids: inactiveUids,
    deletedDriveFilesCount,
    freedEstimatedBytes: inactive.length * 4096 + deletedDriveFilesCount * 180 * 1024,
    skippedAdminsCount,
    sources: {
      firebase: fbOk,
      sheets: sheetOk,
      drive: deletedDriveFilesCount > 0 || sheetOk,
    },
    errors,
  };
}

export async function runAdminHyperReset(params: {
  adminEmails: string[];
  protectedAdminUids: string[];
}): Promise<HyperResetResult> {
  const errors: string[] = [];
  let firebaseDocs = 0;
  let rtdbCleared = false;
  let sheetRows = 0;
  let driveFiles = 0;

  // 1. Wipe Firestore non-admin data + RTDB live events
  if (isFirebaseConfigured()) {
    const fbRes = await hyperResetFirestoreAndRtdb(
      params.adminEmails,
      params.protectedAdminUids
    ).catch((err) => ({
      deletedDocs: 0,
      rtdbCleared: false,
      errors: [err instanceof Error ? err.message : String(err)],
    }));
    firebaseDocs = fbRes.deletedDocs;
    rtdbCleared = fbRes.rtdbCleared;
    errors.push(...fbRes.errors);
  }

  // 2. Wipe Google Sheets & Google Drive test data (keeping App_Config, Admins, Developer_Apps, & Admin rows)
  if (isLiveAppsScriptSession()) {
    try {
      const sheetRes = await callAppsScript<{
        ok: boolean;
        deletedSheetRows?: number;
        deletedDriveFiles?: number;
      }>('admin_hyper_reset', {
        adminEmails: params.adminEmails,
      });
      sheetRows = Number(sheetRes.deletedSheetRows || 0);
      driveFiles = Number(sheetRes.deletedDriveFiles || 0);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  // 3. Wipe local DB fallback EXCEPT Admin users, admins registry, and appConfig (API keys & fee/style settings)
  try {
    const localDb = loadLocalDb();
    const adminEmailsSet = new Set(
      [BOOTSTRAP_ADMIN_EMAIL, ...params.adminEmails]
        .map((e) => String(e || '').trim().toLowerCase())
        .filter(Boolean)
    );
    const adminUidsSet = new Set(params.protectedAdminUids.filter(Boolean));
    localDb.users = localDb.users.filter(
      (u) =>
        adminUidsSet.has(u.uid) ||
        adminEmailsSet.has(String(u.email || '').trim().toLowerCase()) ||
        u.publicProfile?.role === 'admin'
    );
    localDb.jobs = [];
    localDb.applications = [];
    localDb.transactions = [];
    localDb.reviews = [];
    localDb.notifications = [];
    localDb.connections = [];
    localDb.driveFiles = [];
    localDb.paymentRequests = [];
    localDb.referralCommissions = [];
    // Preserve localDb.admins and localDb.appConfig intact!
    saveLocalDb(localDb);
  } catch {
    // Non-fatal
  }

  return {
    success: errors.length === 0,
    executedAt: new Date().toISOString(),
    deletedCounts: {
      firebaseDocs,
      rtdbCleared,
      sheetRows,
      driveFiles,
    },
    preserved: {
      adminEmails: params.adminEmails,
      adminUids: params.protectedAdminUids,
      keptAppSettings: true,
      keptApiConfig: true,
    },
    errors,
  };
}









