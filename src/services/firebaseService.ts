import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  getDatabase,
  onDisconnect,
  onValue,
  ref as dbRef,
  remove as dbRemove,
  serverTimestamp as rtdbServerTimestamp,
  set as dbSet,
  update as dbUpdate,
  type Database,
} from 'firebase/database';
import {
  getAnalytics,
  isSupported as isAnalyticsSupported,
  type Analytics,
} from 'firebase/analytics';
import type {
  AdminStatus,
  AppAppearanceDefaults,
  Application,
  ApplicationStatus,
  AuthUser,
  DriveStoredFile,
  Job,
  KycDocumentItem,
  NetworkIdentity,
  PaymentVerificationRequest,
  PlatformCommerceConfig,
  PrivateUser,
  PublicProfile,
  RegisteredAdmin,
  Review,
  Transaction,
  VerificationStatus,
  WalletPaymentRecord,
} from '../types';
import {
  emailToAdminInviteDocId,
  getEffectivePrimeAdminEmail,
  isPrimeAdminAddress,
  normalizeAdminEmail,
} from '../utils/adminRegistry';
import { estimateUtf8Bytes, isAdminProtectedAccount } from '../utils/adminStorageAndReset';
import type {
  DeliveryPopupRecord,
  NewDeliveryPopupInput,
} from '../utils/deliveryPopupsAndKycStatus';
import type { WorkIntent } from '../utils/introAnd3DPrefs';

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  databaseURL?: string;
  firestoreDatabaseId?: string;
  measurementId?: string;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export type RealtimePresenceState = 'online' | 'busy' | 'offline';

export interface RealtimeMemberStatus {
  uid: string;
  state: RealtimePresenceState;
  availableForWork: boolean;
  networkIdentity: NetworkIdentity;
  workIntent: WorkIntent;
  displayName?: string;
  avatarUrl?: string;
  lastSeen?: number;
  updatedAt?: number;
}

export interface RealtimeJobStatusRecord {
  jobId: string;
  status: string;
  escrowStatus?: string;
  assignedWorkerId?: string;
  updatedBy?: string;
  updatedAt?: number;
}

// Optional compile-time discovery of firebase-applet-config.json (never fails build when absent)
const appletConfigModules = import.meta.glob('../../firebase-applet-config.json', {
  eager: true,
}) as Record<string, { default?: Partial<FirebaseClientConfig> } | Partial<FirebaseClientConfig>>;

function readBundledAppletConfig(): Partial<FirebaseClientConfig> {
  const firstKey = Object.keys(appletConfigModules)[0];
  if (!firstKey) return {};
  const mod = appletConfigModules[firstKey];
  if (mod && typeof mod === 'object' && 'default' in mod && mod.default) {
    return mod.default;
  }
  return (mod as Partial<FirebaseClientConfig>) || {};
}

function normalizeFirebaseAppId(raw?: string | null): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  if (/^\d+:(web|ios|android):[a-f0-9]+$/i.test(clean)) {
    return `1:${clean}`;
  }
  return clean;
}

export function isValidFirebaseAppId(appId?: string | null): boolean {
  return /^\d+:\d+:(web|ios|android):[a-f0-9]+$/i.test(String(appId || '').trim());
}

function normalizeConfig(raw: Partial<FirebaseClientConfig>): FirebaseClientConfig {
  return {
    apiKey: String(raw.apiKey || '').trim(),
    authDomain: String(raw.authDomain || '').trim(),
    projectId: String(raw.projectId || '').trim(),
    storageBucket: String(raw.storageBucket || '').trim(),
    messagingSenderId: String(raw.messagingSenderId || '').trim(),
    appId: normalizeFirebaseAppId(raw.appId),
    databaseURL: String(raw.databaseURL || '').trim(),
    firestoreDatabaseId: String(raw.firestoreDatabaseId || '').trim(),
    measurementId: String(raw.measurementId || '').trim(),
  };
}

export function isValidFirebaseConfig(cfg: Partial<FirebaseClientConfig> | null | undefined): cfg is FirebaseClientConfig {
  if (!cfg) return false;
  const apiKey = String(cfg.apiKey || '').trim();
  const projectId = String(cfg.projectId || '').trim();
  const authDomain = String(cfg.authDomain || '').trim();
  const appId = normalizeFirebaseAppId(cfg.appId);
  if (!apiKey || !projectId || !authDomain || !appId) return false;
  if (/dummy|placeholder|your[-_]|example|remixed/i.test(apiKey)) return false;
  if (/dummy|placeholder|example|remixed/i.test(projectId)) return false;
  return apiKey.startsWith('AIza');
}

export function isValidRealtimeDbUrl(url?: string): boolean {
  const clean = String(url || '').trim();
  if (!clean) return false;
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname.endsWith('.firebaseio.com') ||
      parsed.hostname.endsWith('.firebasedatabase.app')
    );
  } catch {
    return false;
  }
}

const bundledConfig = readBundledAppletConfig();
let activeConfig: FirebaseClientConfig = normalizeConfig({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || bundledConfig.apiKey || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || bundledConfig.authDomain || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || bundledConfig.projectId || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || bundledConfig.storageBucket || '',
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || bundledConfig.messagingSenderId || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || bundledConfig.appId || '',
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL || bundledConfig.databaseURL || '',
  firestoreDatabaseId:
    import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID || bundledConfig.firestoreDatabaseId || '',
  measurementId:
    import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || bundledConfig.measurementId || '',
});

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let rtdb: Database | null = null;
let analytics: Analytics | null = null;
let connectionTested = false;
let initErrorMessage: string | null = null;

function initFirebaseInstances(cfg: FirebaseClientConfig): boolean {
  if (!isValidFirebaseConfig(cfg)) {
    app = null;
    auth = null;
    db = null;
    rtdb = null;
    analytics = null;
    return false;
  }

  try {
    app = getApps().length > 0 ? getApp() : initializeApp({
      apiKey: cfg.apiKey,
      authDomain: cfg.authDomain,
      projectId: cfg.projectId,
      storageBucket: cfg.storageBucket || undefined,
      messagingSenderId: cfg.messagingSenderId || undefined,
      appId: cfg.appId,
      databaseURL: isValidRealtimeDbUrl(cfg.databaseURL) ? cfg.databaseURL : undefined,
      measurementId: cfg.measurementId || undefined,
    });
    auth = getAuth(app);
    void setPersistence(auth, browserLocalPersistence).catch((err) => {
      console.warn('[Firebase Auth] Failed to set local persistence:', err);
    });
    try {
      db = initializeFirestore(
        app,
        {
          experimentalForceLongPolling: true,
          ignoreUndefinedProperties: true,
        },
        cfg.firestoreDatabaseId || undefined
      );
    } catch {
      db = cfg.firestoreDatabaseId
        ? getFirestore(app, cfg.firestoreDatabaseId)
        : getFirestore(app);
    }
    rtdb = isValidRealtimeDbUrl(cfg.databaseURL)
      ? getDatabase(app, cfg.databaseURL)
      : null;

    if (
      typeof window !== 'undefined' &&
      cfg.measurementId &&
      isValidFirebaseAppId(cfg.appId) &&
      !analytics &&
      app
    ) {
      const currentApp = app;
      void isAnalyticsSupported()
        .then((supported) => {
          if (supported) {
            try {
              analytics = getAnalytics(currentApp);
            } catch {
              analytics = null;
            }
          }
        })
        .catch(() => {});
    }

    initErrorMessage = null;

    if (!connectionTested && db) {
      connectionTested = true;
      void testFirestoreConnection();
    }
    return true;
  } catch (err) {
    initErrorMessage = err instanceof Error ? err.message : String(err);
    console.error('[Firebase] Failed to initialize:', initErrorMessage);
    app = null;
    auth = null;
    db = null;
    rtdb = null;
    analytics = null;
    return false;
  }
}

initFirebaseInstances(activeConfig);

/**
 * Hydrates public Firebase web config from /api/runtime-config if env vars were set on the server.
 * Never throws or uses dummy keys.
 */
export function hydrateFirebaseRuntimeConfig(runtimeCfg?: Partial<FirebaseClientConfig> | null): boolean {
  if (!runtimeCfg) return isFirebaseConfigured();
  const candidate = normalizeConfig({
    apiKey: runtimeCfg.apiKey || activeConfig.apiKey,
    authDomain: runtimeCfg.authDomain || activeConfig.authDomain,
    projectId: runtimeCfg.projectId || activeConfig.projectId,
    storageBucket: runtimeCfg.storageBucket || activeConfig.storageBucket,
    messagingSenderId: runtimeCfg.messagingSenderId || activeConfig.messagingSenderId,
    appId: runtimeCfg.appId || activeConfig.appId,
    databaseURL: runtimeCfg.databaseURL || activeConfig.databaseURL,
    firestoreDatabaseId: runtimeCfg.firestoreDatabaseId || activeConfig.firestoreDatabaseId,
    measurementId: runtimeCfg.measurementId || activeConfig.measurementId,
  });

  if (!isValidFirebaseConfig(candidate)) return isFirebaseConfigured();

  const configChanged =
    candidate.apiKey !== activeConfig.apiKey ||
    candidate.projectId !== activeConfig.projectId ||
    candidate.appId !== activeConfig.appId ||
    candidate.databaseURL !== activeConfig.databaseURL ||
    candidate.firestoreDatabaseId !== activeConfig.firestoreDatabaseId ||
    candidate.measurementId !== activeConfig.measurementId;

  activeConfig = candidate;
  if (!app || configChanged) {
    return initFirebaseInstances(activeConfig);
  }
  return true;
}

export function isFirebaseConfigured(): boolean {
  return Boolean(app && auth && db && isValidFirebaseConfig(activeConfig));
}

export function isRealtimeDbConfigured(): boolean {
  return Boolean(rtdb && isValidRealtimeDbUrl(activeConfig.databaseURL));
}

export function getFirebaseBridgeConfig(): { projectId: string; apiKey: string } {
  return {
    projectId: String(activeConfig.projectId || '').trim(),
    apiKey: String(activeConfig.apiKey || '').trim(),
  };
}

export function getFirebaseStatusSummary(): {
  configured: boolean;
  firestoreReady: boolean;
  realtimeDbReady: boolean;
  projectId: string | null;
  databaseURL: string | null;
  error: string | null;
} {
  return {
    configured: isFirebaseConfigured(),
    firestoreReady: Boolean(db),
    realtimeDbReady: Boolean(rtdb),
    projectId: isFirebaseConfigured() ? activeConfig.projectId : null,
    databaseURL: isRealtimeDbConfigured() ? activeConfig.databaseURL || null : null,
    error: initErrorMessage,
  };
}

export async function testFirestoreConnection(): Promise<boolean> {
  if (!db) return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (client appears offline).');
    }
    return false;
  }
}

function isAuthTransitionFirestoreError(error: unknown): boolean {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const msg = error instanceof Error ? error.message : String(error || '');
  return (
    !auth?.currentUser ||
    code === 'permission-denied' ||
    code === 'unauthenticated' ||
    code === 'cancelled' ||
    /permission[-_ ]denied|missing or insufficient permissions|unauthenticated/i.test(msg)
  );
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export { app, auth, db, rtdb, analytics };

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const FIREBASE_SESSION_CACHE_KEY = 'ww_firebase_auth_cache_v1';

export interface FirebaseCachedSession {
  uid: string;
  user: AuthUser;
  publicProfile: PublicProfile | null;
  privateUser: PrivateUser | null;
  updatedAt: string;
}

export function saveFirebaseSessionCache(params: {
  user: AuthUser;
  publicProfile: PublicProfile | null;
  privateUser: PrivateUser | null;
}): void {
  if (!params.user?.uid || typeof localStorage === 'undefined') return;
  try {
    const payload: FirebaseCachedSession = {
      uid: params.user.uid,
      user: params.user,
      publicProfile: params.publicProfile,
      privateUser: params.privateUser,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(FIREBASE_SESSION_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

export function readFirebaseSessionCache(): FirebaseCachedSession | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(FIREBASE_SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FirebaseCachedSession>;
    if (!parsed || typeof parsed.uid !== 'string' || !parsed.uid || !parsed.user?.uid) {
      return null;
    }
    return {
      uid: parsed.uid,
      user: parsed.user,
      publicProfile: parsed.publicProfile || null,
      privateUser: parsed.privateUser || null,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function clearFirebaseSessionCache(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(FIREBASE_SESSION_CACHE_KEY);
  } catch {
    // Ignore
  }
}

export function getCurrentFirebaseUser(): FirebaseUser | null {
  return auth?.currentUser ?? null;
}

/**
 * Returns a fresh Google/Firebase ID token for authenticating backend requests.
 * Pass forceRefresh=true after a token verification or expiry error.
 */
export async function getFreshFirebaseIdToken(forceRefresh = false): Promise<string> {
  const user = auth?.currentUser;
  if (!user) return '';
  try {
    return await user.getIdToken(forceRefresh);
  } catch (err) {
    console.warn('[Firebase Auth] Failed to get ID token:', err);
    return '';
  }
}

export function hasActiveFirebaseSession(): boolean {
  return Boolean(auth?.currentUser || readFirebaseSessionCache());
}

export function subscribeFirebaseAuthState(
  callback: (user: FirebaseUser | null) => void
): () => void {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

/**
 * Real Google Authentication via Firebase Auth popup with explicit local persistence
 * so login stays saved across page reloads and browser restarts until logout.
 */
export async function signInWithGoogleFirebase(): Promise<FirebaseUser> {
  if (!isFirebaseConfigured() || !auth) {
    throw new Error(
      'Firebase is not connected yet. Configure VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_APP_ID, and VITE_FIREBASE_DATABASE_URL (or complete AI Studio Firebase setup) to enable Google Sign-In.'
    );
  }
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch (err) {
    console.warn('[Firebase Auth] Persistence fallback warning:', err);
  }
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

/**
 * Full-page redirect fallback for mobile browsers, PWAs, or embedded previews
 * where popups are blocked or closed automatically.
 */
export async function signInWithGoogleRedirectFirebase(): Promise<void> {
  if (!isFirebaseConfigured() || !auth) {
    throw new Error(
      'Firebase is not connected yet. Configure your Firebase Web App config to enable Google Sign-In.'
    );
  }
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch (err) {
    console.warn('[Firebase Auth] Persistence fallback warning:', err);
  }
  await signInWithRedirect(auth, googleProvider);
}

/**
 * Completes a pending Google redirect sign-in on page load, if one exists.
 */
export async function completeGoogleRedirectSignIn(): Promise<{
  user: FirebaseUser | null;
  errorCode: string | null;
  errorMessage: string | null;
}> {
  if (!isFirebaseConfigured() || !auth) {
    return { user: null, errorCode: null, errorMessage: null };
  }
  try {
    const result = await getRedirectResult(auth);
    return {
      user: result?.user ?? null,
      errorCode: null,
      errorMessage: null,
    };
  } catch (err: unknown) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
    const message = err instanceof Error ? err.message : String(err);
    console.warn('[Firebase Auth] Redirect result warning:', code || message);
    return { user: null, errorCode: code || null, errorMessage: message };
  }
}

export async function signOutFirebase(): Promise<void> {
  clearFirebaseSessionCache();
  if (!auth) return;
  try {
    await signOut(auth);
  } catch (err) {
    console.warn('[Firebase Auth] Sign out warning:', err);
  }
}

// ============================================================================
// FIREBASE REALTIME DATABASE + FIRESTORE (`member_statuses`) — LIVE STATUS
// ============================================================================
function sanitizeRtdbKey(raw: string): string {
  return String(raw || '').trim().replace(/[.#$/\[\]]/g, '_').slice(0, 128);
}

const VALID_IDENTITIES: NetworkIdentity[] = [
  'worker',
  'employee',
  'shop_owner',
  'contractor',
  'freelancer',
];

const memberStatusCache = new Map<string, RealtimeMemberStatus>();

function normalizeMemberStatusPayload(
  safeUid: string,
  base: Partial<RealtimeMemberStatus> | undefined,
  patch: Partial<RealtimeMemberStatus>
): RealtimeMemberStatus {
  const availableForWork =
    typeof patch.availableForWork === 'boolean'
      ? patch.availableForWork
      : typeof base?.availableForWork === 'boolean'
        ? base.availableForWork
        : true;
  const rawState = patch.state || base?.state;
  const state: RealtimePresenceState =
    rawState === 'online' || rawState === 'busy' || rawState === 'offline'
      ? rawState
      : availableForWork
        ? 'online'
        : 'busy';
  const rawIdentity = patch.networkIdentity || base?.networkIdentity;
  const networkIdentity: NetworkIdentity =
    rawIdentity && VALID_IDENTITIES.includes(rawIdentity) ? rawIdentity : 'worker';
  const rawIntent = patch.workIntent || base?.workIntent;
  const workIntent: WorkIntent =
    rawIntent === 'hire' || rawIntent === 'work'
      ? rawIntent
      : networkIdentity === 'worker'
        ? 'work'
        : 'hire';
  const rawAvatar = String(patch.avatarUrl ?? base?.avatarUrl ?? '');
  const safeStatusAvatar = rawAvatar.startsWith('data:') ? '' : rawAvatar.slice(0, 500);
  const now = Date.now();
  return {
    uid: safeUid,
    state,
    availableForWork,
    networkIdentity,
    workIntent,
    displayName: (patch.displayName ?? base?.displayName ?? '').slice(0, 80),
    avatarUrl: safeStatusAvatar,
    lastSeen: now,
    updatedAt: now,
  };
}

async function writeFirestoreMemberStatus(
  safeUid: string,
  status: RealtimeMemberStatus
): Promise<boolean> {
  if (!db || !auth?.currentUser || auth.currentUser.uid !== safeUid) return false;
  try {
    await setDoc(doc(db, 'member_statuses', safeUid), status, { merge: true });
    return true;
  } catch (err) {
    console.warn('[Firestore Status] Failed to write member_statuses:', err);
    return false;
  }
}

/**
 * Tracks online/offline presence and active role/work status in Realtime Database (`status/{uid}`)
 * when configured, and mirrors/falls back to Firestore (`member_statuses/{uid}`) so live status
 * works immediately even before a Realtime Database URL is configured.
 */
export function startPresenceTracking(
  uid: string,
  meta: {
    displayName?: string;
    avatarUrl?: string;
    networkIdentity: NetworkIdentity;
    workIntent: WorkIntent;
    availableForWork: boolean;
  }
): () => void {
  if (!uid) return () => {};
  const safeUid = sanitizeRtdbKey(uid);
  const fullStatus = normalizeMemberStatusPayload(safeUid, memberStatusCache.get(safeUid), {
    state: meta.availableForWork ? 'online' : 'busy',
    availableForWork: Boolean(meta.availableForWork),
    networkIdentity: meta.networkIdentity,
    workIntent: meta.workIntent,
    displayName: meta.displayName || '',
    avatarUrl: meta.avatarUrl || '',
  });
  memberStatusCache.set(safeUid, fullStatus);

  const cleanups: Array<() => void> = [];

  if (rtdb && auth) {
    let unsubConnected: (() => void) | null = null;
    const attachRtdbPresence = () => {
      if (unsubConnected || !rtdb) return;
      const statusRef = dbRef(rtdb, `status/${safeUid}`);
      const connectedRef = dbRef(rtdb, '.info/connected');

      unsubConnected = onValue(
        connectedRef,
        (snapshot) => {
          if (snapshot.val() === false) return;
          const onDisconnectRef = onDisconnect(statusRef);
          void onDisconnectRef
            .update({
              state: 'offline',
              lastSeen: rtdbServerTimestamp(),
              updatedAt: rtdbServerTimestamp(),
            })
            .then(() => {
              return dbUpdate(statusRef, {
                ...fullStatus,
                lastSeen: rtdbServerTimestamp(),
                updatedAt: rtdbServerTimestamp(),
              });
            })
            .catch((err) => {
              console.warn('[RTDB Status] Presence update error:', err);
            });
        },
        (err) => {
          console.warn('[RTDB Status] Connection listener error:', err);
        }
      );
    };

    if (auth.currentUser?.uid === safeUid) {
      attachRtdbPresence();
    }
    const unsubRtdbAuth = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser?.uid === safeUid) {
        attachRtdbPresence();
      } else if (unsubConnected) {
        unsubConnected();
        unsubConnected = null;
      }
    });
    cleanups.push(() => {
      unsubRtdbAuth();
      if (unsubConnected) {
        unsubConnected();
        unsubConnected = null;
      }
    });
  }

  // Mirror/fallback to Firestore member_statuses whenever the matching Firebase Auth user is active
  if (db && auth) {
    let innerCleanup: (() => void) | null = null;
    const attachFirestorePresence = () => {
      if (innerCleanup) return;
      void writeFirestoreMemberStatus(safeUid, fullStatus);

      if (typeof window !== 'undefined' && typeof document !== 'undefined') {
        const handleOfflineSignal = () => {
          const current = memberStatusCache.get(safeUid) || fullStatus;
          const offlinePayload = normalizeMemberStatusPayload(safeUid, current, {
            state: 'offline',
          });
          memberStatusCache.set(safeUid, offlinePayload);
          void writeFirestoreMemberStatus(safeUid, offlinePayload);
        };

        const handleVisibilityChange = () => {
          if (document.visibilityState === 'visible') {
            const current = memberStatusCache.get(safeUid) || fullStatus;
            const onlinePayload = normalizeMemberStatusPayload(safeUid, current, {
              state: current.availableForWork ? 'online' : 'busy',
            });
            memberStatusCache.set(safeUid, onlinePayload);
            void writeFirestoreMemberStatus(safeUid, onlinePayload);
          }
        };

        window.addEventListener('pagehide', handleOfflineSignal);
        window.addEventListener('beforeunload', handleOfflineSignal);
        document.addEventListener('visibilitychange', handleVisibilityChange);
        innerCleanup = () => {
          window.removeEventListener('pagehide', handleOfflineSignal);
          window.removeEventListener('beforeunload', handleOfflineSignal);
          document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
      }
    };

    if (auth.currentUser?.uid === safeUid) {
      attachFirestorePresence();
    }
    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser?.uid === safeUid) {
        attachFirestorePresence();
      } else if (innerCleanup) {
        innerCleanup();
        innerCleanup = null;
      }
    });
    cleanups.push(() => {
      unsubAuth();
      if (innerCleanup) {
        innerCleanup();
        innerCleanup = null;
      }
    });
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}

export async function updateRealtimeStatus(
  uid: string,
  patch: Partial<{
    state: RealtimePresenceState;
    availableForWork: boolean;
    networkIdentity: NetworkIdentity;
    workIntent: WorkIntent;
    displayName: string;
    avatarUrl: string;
  }>
): Promise<boolean> {
  if (!uid) return false;
  const safeUid = sanitizeRtdbKey(uid);
  const fullStatus = normalizeMemberStatusPayload(safeUid, memberStatusCache.get(safeUid), {
    ...patch,
    state:
      patch.state ||
      (typeof patch.availableForWork === 'boolean'
        ? patch.availableForWork
          ? 'online'
          : 'busy'
        : undefined),
  });
  memberStatusCache.set(safeUid, fullStatus);

  let rtdbOk = false;
  if (rtdb && auth?.currentUser?.uid === safeUid) {
    const rtdbPayload: Record<string, unknown> = {
      uid: safeUid,
      updatedAt: rtdbServerTimestamp(),
      lastSeen: rtdbServerTimestamp(),
    };
    if (patch.state) rtdbPayload.state = patch.state;
    if (typeof patch.availableForWork === 'boolean') {
      rtdbPayload.availableForWork = patch.availableForWork;
      if (!patch.state) rtdbPayload.state = patch.availableForWork ? 'online' : 'busy';
    }
    if (patch.networkIdentity) rtdbPayload.networkIdentity = patch.networkIdentity;
    if (patch.workIntent) rtdbPayload.workIntent = patch.workIntent;
    if (typeof patch.displayName === 'string') {
      rtdbPayload.displayName = patch.displayName.slice(0, 80);
    }
    if (typeof patch.avatarUrl === 'string') {
      rtdbPayload.avatarUrl = patch.avatarUrl.startsWith('data:')
        ? ''
        : patch.avatarUrl.slice(0, 500);
    }

    try {
      await dbUpdate(dbRef(rtdb, `status/${safeUid}`), rtdbPayload);
      rtdbOk = true;
    } catch (err) {
      console.warn('[RTDB Status] Failed to update status:', err);
    }
  }

  const fsOk = await writeFirestoreMemberStatus(safeUid, fullStatus);
  return rtdbOk || fsOk;
}

export async function setRealtimeStatusOffline(uid: string): Promise<void> {
  if (!uid) return;
  const safeUid = sanitizeRtdbKey(uid);
  const offlineStatus = normalizeMemberStatusPayload(safeUid, memberStatusCache.get(safeUid), {
    state: 'offline',
  });
  memberStatusCache.set(safeUid, offlineStatus);

  const tasks: Promise<unknown>[] = [];
  if (rtdb && auth?.currentUser?.uid === safeUid) {
    tasks.push(
      dbUpdate(dbRef(rtdb, `status/${safeUid}`), {
        state: 'offline',
        lastSeen: rtdbServerTimestamp(),
        updatedAt: rtdbServerTimestamp(),
      }).catch(() => {})
    );
  }
  if (db && auth?.currentUser?.uid === safeUid) {
    tasks.push(writeFirestoreMemberStatus(safeUid, offlineStatus));
  }
  await Promise.all(tasks);
}

export function subscribeUserRealtimeStatus(
  uid: string,
  callback: (status: RealtimeMemberStatus | null) => void
): () => void {
  if (!uid) {
    callback(null);
    return () => {};
  }
  const safeUid = sanitizeRtdbKey(uid);

  if (rtdb && auth) {
    let unsubVal: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      if (unsubVal) {
        unsubVal();
        unsubVal = null;
      }
      if (!fbUser || !rtdb) {
        callback(null);
        return;
      }
      unsubVal = onValue(
        dbRef(rtdb, `status/${safeUid}`),
        (snapshot) => {
          const val = snapshot.val();
          if (!val || typeof val !== 'object') {
            callback(null);
            return;
          }
          callback(val as RealtimeMemberStatus);
        },
        (err) => {
          console.warn('[RTDB Status] User status listener error:', err);
          callback(null);
        }
      );
    });
    return () => {
      unsubAuth();
      if (unsubVal) unsubVal();
    };
  }

  if (db && auth) {
    let unsubSnap: Unsubscribe | null = null;
    const path = `member_statuses/${safeUid}`;
    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      if (unsubSnap) {
        unsubSnap();
        unsubSnap = null;
      }
      if (!fbUser || !db) {
        callback(null);
        return;
      }
      unsubSnap = onSnapshot(
        doc(db, 'member_statuses', safeUid),
        (snapshot) => {
          callback(snapshot.exists() ? (snapshot.data() as RealtimeMemberStatus) : null);
        },
        (err) => {
          if (isAuthTransitionFirestoreError(err)) {
            callback(null);
            return;
          }
          try {
            handleFirestoreError(err, OperationType.GET, path);
          } catch {
            callback(null);
          }
        }
      );
    });
    return () => {
      unsubAuth();
      if (unsubSnap) unsubSnap();
    };
  }

  callback(null);
  return () => {};
}

export function subscribeAllRealtimeStatuses(
  callback: (statuses: Record<string, RealtimeMemberStatus>) => void
): () => void {
  if (rtdb && auth) {
    let unsubVal: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      if (unsubVal) {
        unsubVal();
        unsubVal = null;
      }
      if (!fbUser || !rtdb) {
        callback({});
        return;
      }
      unsubVal = onValue(
        dbRef(rtdb, 'status'),
        (snapshot) => {
          const raw = snapshot.val();
          if (!raw || typeof raw !== 'object') {
            callback({});
            return;
          }
          callback(raw as Record<string, RealtimeMemberStatus>);
        },
        (err) => {
          console.warn('[RTDB Status] All statuses listener error:', err);
          callback({});
        }
      );
    });
    return () => {
      unsubAuth();
      if (unsubVal) unsubVal();
    };
  }

  if (db && auth) {
    let unsubSnap: Unsubscribe | null = null;
    const path = 'member_statuses';
    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      if (unsubSnap) {
        unsubSnap();
        unsubSnap = null;
      }
      if (!fbUser || !db) {
        callback({});
        return;
      }
      unsubSnap = onSnapshot(
        query(collection(db, path), limit(200)),
        (snapshot) => {
          const map: Record<string, RealtimeMemberStatus> = {};
          for (const d of snapshot.docs) {
            map[d.id] = d.data() as RealtimeMemberStatus;
          }
          callback(map);
        },
        (err) => {
          if (isAuthTransitionFirestoreError(err)) {
            callback({});
            return;
          }
          try {
            handleFirestoreError(err, OperationType.LIST, path);
          } catch {
            callback({});
          }
        }
      );
    });
    return () => {
      unsubAuth();
      if (unsubSnap) unsubSnap();
    };
  }

  callback({});
  return () => {};
}

export async function updateRealtimeJobStatus(
  jobId: string,
  statusPatch: {
    status: string;
    escrowStatus?: string;
    assignedWorkerId?: string;
    updatedBy?: string;
  }
): Promise<boolean> {
  if (!rtdb || !jobId) return false;
  const safeJobId = sanitizeRtdbKey(jobId);
  try {
    await dbSet(dbRef(rtdb, `job_status/${safeJobId}`), {
      jobId: safeJobId,
      status: statusPatch.status,
      escrowStatus: statusPatch.escrowStatus || '',
      assignedWorkerId: statusPatch.assignedWorkerId || '',
      updatedBy: statusPatch.updatedBy || '',
      updatedAt: rtdbServerTimestamp(),
    });
    return true;
  } catch (err) {
    console.warn('[RTDB Job Status] Write error:', err);
    return false;
  }
}

export function subscribeRealtimeJobStatus(
  jobId: string,
  callback: (record: RealtimeJobStatusRecord | null) => void
): () => void {
  if (!rtdb || !jobId) {
    callback(null);
    return () => {};
  }
  const safeJobId = sanitizeRtdbKey(jobId);
  return onValue(
    dbRef(rtdb, `job_status/${safeJobId}`),
    (snapshot) => {
      const val = snapshot.val();
      callback(val && typeof val === 'object' ? (val as RealtimeJobStatusRecord) : null);
    },
    () => callback(null)
  );
}

// ============================================================================
// CLOUD FIRESTORE — PROFILES (PII SPLIT), CHAT, NOTIFICATIONS & OTP
// ============================================================================
export async function fetchUserFromFirestore(uid: string): Promise<{
  publicProfile: PublicProfile | null;
  privateUser: PrivateUser | null;
}> {
  if (!db || !uid) return { publicProfile: null, privateUser: null };
  try {
    const [pubSnap, privSnap] = await Promise.all([
      getDoc(doc(db, 'users_public', uid)),
      getDoc(doc(db, 'users', uid)),
    ]);
    return {
      publicProfile: pubSnap.exists() ? (pubSnap.data() as PublicProfile) : null,
      privateUser: privSnap.exists() ? (privSnap.data() as PrivateUser) : null,
    };
  } catch (err) {
    console.warn('[Firestore User] Fetch warning:', err);
    return { publicProfile: null, privateUser: null };
  }
}

export async function syncUserToFirestore(params: {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  publicProfile?: Partial<PublicProfile>;
  privateUser?: Partial<PrivateUser>;
}): Promise<boolean> {
  if (!db || !params.uid) return false;
  const currentAuth = auth?.currentUser;
  if (!currentAuth || currentAuth.uid !== params.uid) return false;
  const uid = params.uid;
  try {
    const rawAvatarUrl = String(params.publicProfile?.avatarUrl || params.photoURL || '');
    const safeDpAvatarUrl =
      rawAvatarUrl.length <= 75000 ? rawAvatarUrl : rawAvatarUrl.startsWith('data:') ? '' : rawAvatarUrl.slice(0, 500);

    const authEmail = (currentAuth.email || '').trim().toLowerCase().slice(0, 160);
    const cleanEmail = (params.publicProfile?.email || params.privateUser?.email || params.email || authEmail)
      .trim()
      .toLowerCase()
      .slice(0, 160);
    const safePublicEmail = authEmail && cleanEmail === authEmail ? cleanEmail : authEmail;

    const rawPubIdentity = params.publicProfile?.networkIdentity;
    const safePubIdentity: NetworkIdentity =
      rawPubIdentity && VALID_IDENTITIES.includes(rawPubIdentity) ? rawPubIdentity : 'worker';
    const rawPrivIdentity = params.privateUser?.networkIdentity || safePubIdentity;
    const safePrivIdentity: NetworkIdentity = VALID_IDENTITIES.includes(rawPrivIdentity)
      ? rawPrivIdentity
      : safePubIdentity;

    const safeDisplayName = (params.publicProfile?.displayName || params.displayName || 'Member')
      .trim()
      .slice(0, 80) || 'Member';
    const isAdminFlag = Boolean(
      params.publicProfile?.isAdmin ||
        params.privateUser?.isAdmin ||
        params.publicProfile?.role === 'admin' ||
        params.privateUser?.role === 'admin' ||
        isPrimeAdminAddress(authEmail || cleanEmail)
    );
    const safeRole = isAdminFlag ? 'admin' : 'user';
    const safePrivRole = isAdminFlag ? 'admin' : 'user';

    // Check existing doc so we don't trigger rules violations on immutable/create-only fields
    const [existingPubSnap, existingPrivSnap] = await Promise.all([
      getDoc(doc(db, 'users_public', uid)).catch(() => null),
      getDoc(doc(db, 'users', uid)).catch(() => null),
    ]);
    const hasExistingPub = Boolean(existingPubSnap?.exists());
    const hasExistingPriv = Boolean(existingPrivSnap?.exists());
    const existingPubData = existingPubSnap?.exists()
      ? (existingPubSnap.data() as Record<string, unknown>)
      : null;
    const existingPrivData = existingPrivSnap?.exists()
      ? (existingPrivSnap.data() as Record<string, unknown>)
      : null;

    const existingPubVer = typeof existingPubData?.verificationStatus === 'string'
      ? existingPubData.verificationStatus
      : undefined;
    const incomingPubVer = params.publicProfile?.verificationStatus;
    const resolvedPubVer =
      isAdminFlag && (isPrimeAdminAddress(authEmail || cleanEmail) || incomingPubVer === 'verified')
        ? 'verified'
        : existingPubVer === 'verified'
        ? 'verified'
        : incomingPubVer === 'pending' || incomingPubVer === 'unverified'
          ? incomingPubVer
          : existingPubVer || incomingPubVer || 'unverified';

    const pubPayload: Record<string, unknown> = {
      uid,
      displayName: safeDisplayName,
      role: isAdminFlag
        ? 'admin'
        : hasExistingPub && typeof existingPubData?.role === 'string'
        ? existingPubData.role
        : safeRole,
      networkIdentity: safePubIdentity,
      city: (params.publicProfile?.city || '').slice(0, 120),
      skills: Array.isArray(params.publicProfile?.skills)
        ? params.publicProfile!.skills.slice(0, 20)
        : [],
      avatarUrl: safeDpAvatarUrl,
      availableForWork: params.publicProfile?.availableForWork ?? true,
      verificationStatus: resolvedPubVer,
      accountStatus:
        hasExistingPub && typeof existingPubData?.accountStatus === 'string'
          ? existingPubData.accountStatus
          : params.publicProfile?.accountStatus || 'active',
      isPublic: true,
      updatedAt: serverTimestamp(),
    };
    if (!hasExistingPub) {
      pubPayload.ratingAvg = Number(params.publicProfile?.ratingAvg ?? 0);
      pubPayload.ratingCount = Number(params.publicProfile?.ratingCount ?? 0);
      pubPayload.completedJobs = Number(params.publicProfile?.completedJobs ?? 0);
    }
    if (safePublicEmail) {
      pubPayload.email = safePublicEmail;
    }
    if (params.publicProfile?.businessName) {
      pubPayload.businessName = params.publicProfile.businessName.slice(0, 120);
    }

    const existingPrivVer = typeof existingPrivData?.verificationStatus === 'string'
      ? existingPrivData.verificationStatus
      : undefined;
    const incomingPrivVer = params.privateUser?.verificationStatus;
    const resolvedPrivVer =
      isAdminFlag && (isPrimeAdminAddress(authEmail || cleanEmail) || incomingPrivVer === 'verified')
        ? 'verified'
        : existingPrivVer === 'verified'
        ? 'verified'
        : incomingPrivVer === 'pending' || incomingPrivVer === 'unverified'
          ? incomingPrivVer
          : existingPrivVer || incomingPrivVer || 'unverified';

    const clampMediaUrl = (raw?: string): string | undefined => {
      if (raw === undefined) return undefined;
      const clean = String(raw || '').trim();
      if (!clean) return '';
      if (clean.length <= 88000) return clean;
      return clean.startsWith('data:') ? '' : clean.slice(0, 500);
    };

    const privPayload: Record<string, unknown> = {
      uid,
      email: (authEmail || cleanEmail).slice(0, 160),
      role: isAdminFlag
        ? 'admin'
        : hasExistingPriv && typeof existingPrivData?.role === 'string'
        ? existingPrivData.role
        : safePrivRole,
      networkIdentity: safePrivIdentity,
      phone: (params.privateUser?.phone || existingPrivData?.phone || '').toString().slice(0, 32),
      fullAddress: (params.privateUser?.fullAddress || existingPrivData?.fullAddress || '').toString().slice(0, 300),
      verificationStatus: resolvedPrivVer,
      accountStatus:
        hasExistingPriv && typeof existingPrivData?.accountStatus === 'string'
          ? existingPrivData.accountStatus
          : params.privateUser?.accountStatus || 'active',
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    // Optional profile, KYC, and hashed 6-digit PIN fields (all validated in firestore.rules)
    const p = params.privateUser || {};
    if (p.upiId !== undefined) privPayload.upiId = String(p.upiId || '').slice(0, 120);
    if (p.idType !== undefined) {
      const allowedTypes = [
        'none',
        'aadhaar',
        'pan',
        'voter_id',
        'driving_license',
        'passport',
        'gst',
        'trade_license',
        'udyam',
        'bank_passbook',
        'other',
      ];
      if (allowedTypes.includes(p.idType)) privPayload.idType = p.idType;
    }
    if (p.idLastFour !== undefined) privPayload.idLastFour = String(p.idLastFour || '').slice(0, 16);
    if (p.aadhaarMasked !== undefined) privPayload.aadhaarMasked = String(p.aadhaarMasked || '').slice(0, 32);
    if (p.aadhaarFrontFileId !== undefined) privPayload.aadhaarFrontFileId = String(p.aadhaarFrontFileId || '').slice(0, 160);
    const clampedFront = clampMediaUrl(p.aadhaarFrontUrl);
    if (clampedFront !== undefined) privPayload.aadhaarFrontUrl = clampedFront;
    if (p.aadhaarBackFileId !== undefined) privPayload.aadhaarBackFileId = String(p.aadhaarBackFileId || '').slice(0, 160);
    const clampedBack = clampMediaUrl(p.aadhaarBackUrl);
    if (clampedBack !== undefined) privPayload.aadhaarBackUrl = clampedBack;
    if (Array.isArray(p.kycDocuments)) {
      privPayload.kycDocuments = p.kycDocuments.slice(0, 10).map((d) => ({
        ...d,
        customLabel: d.customLabel ? String(d.customLabel).trim().slice(0, 80) : undefined,
        frontUrl: clampMediaUrl(d.frontUrl) ?? '',
        backUrl: clampMediaUrl(d.backUrl) ?? '',
        note: d.note ? String(d.note).slice(0, 240) : '',
        reviewPending: d.reviewPending ? true : false,
      }));
    }
    if (p.businessRegNote !== undefined) privPayload.businessRegNote = String(p.businessRegNote || '').slice(0, 300);
    if (p.pinHash !== undefined && p.pinHash) privPayload.pinHash = String(p.pinHash).slice(0, 128);
    if (p.pinSalt !== undefined && p.pinSalt) privPayload.pinSalt = String(p.pinSalt).slice(0, 64);
    if (p.hasPin !== undefined) privPayload.hasPin = Boolean(p.hasPin);
    if (p.pinSetAt !== undefined && p.pinSetAt) privPayload.pinSetAt = String(p.pinSetAt).slice(0, 48);
    if (Array.isArray(p.qualifications)) {
      privPayload.qualifications = p.qualifications.slice(0, 25);
    }
    if (p.language !== undefined) privPayload.language = p.language;
    if (p.pushEnabled !== undefined) privPayload.pushEnabled = Boolean(p.pushEnabled);
    if (!hasExistingPriv && p.createdAt) privPayload.createdAt = String(p.createdAt).slice(0, 48);

    // Only write referredByCode when empty in Firestore (write-once immutability)
    const existingRefCode = String(existingPrivData?.referredByCode || '').trim();
    const incomingRefCode = String(params.privateUser?.referredByCode || '').trim().slice(0, 32);
    if (!existingRefCode && incomingRefCode) {
      privPayload.referredByCode = incomingRefCode;
    } else if (!existingRefCode && !hasExistingPriv) {
      privPayload.referredByCode = '';
    }

    await Promise.all([
      setDoc(doc(db, 'users_public', uid), pubPayload, { merge: true }),
      setDoc(doc(db, 'users', uid), privPayload, { merge: true }),
    ]);
    void publishRealtimeEvent('users', { action: 'user_synced', uid, verificationStatus: resolvedPrivVer });
    return true;
  } catch (err) {
    console.warn('[Firestore User Sync] Warning:', err);
    return false;
  }
}

// Real-time Chat Service
export interface ChatMessagePayload {
  jobId: string;
  jobTitle: string;
  senderUid: string;
  senderName: string;
  recipientUid: string;
  recipientName: string;
  text: string;
  replyToId?: string;
  replyToText?: string;
  replyToSenderUid?: string;
  replyToSenderName?: string;
  createdAt?: unknown;
}

export interface ChatSendResult {
  ok: boolean;
  id?: string;
  createdAt?: string;
  error?: string;
}

export interface ChatEditResult {
  ok: boolean;
  editedAt?: string;
  editCount?: number;
  error?: string;
}

const CHAT_EDIT_WINDOW_MS = 5 * 60 * 1000;
const markedDeliveredIds = new Set<string>();
const markedReadIds = new Set<string>();

function extractMillis(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof val === 'object' && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    try {
      return (val as { toMillis: () => number }).toMillis();
    } catch {
      return 0;
    }
  }
  return 0;
}

/**
 * Rule-compliant real-time chat subscription.
 * Runs two single-field listeners (senderUid == me, recipientUid == me) so Firestore security rules
 * always approve the queries without needing composite indexes, and merges + filters by jobId client-side.
 */
export function subscribeToJobChat(
  jobId: string,
  callback: (messages: Array<Record<string, unknown>>) => void
): Unsubscribe {
  if (!db || !auth || !jobId) {
    callback([]);
    return () => {};
  }
  const path = 'job_chats';
  let unsubSent: Unsubscribe | null = null;
  let unsubRecv: Unsubscribe | null = null;
  const sentMap = new Map<string, Record<string, unknown>>();
  const recvMap = new Map<string, Record<string, unknown>>();

  const emitMerged = () => {
    const combined = new Map<string, Record<string, unknown>>();
    for (const [id, docData] of sentMap.entries()) combined.set(id, docData);
    for (const [id, docData] of recvMap.entries()) combined.set(id, docData);

    const isDirect = !jobId || jobId === 'direct';
    const cutoffMs = Date.now() - FOUR_DAYS_MS;
    const msgs = Array.from(combined.values())
      .filter((m) => {
        if (!isDirect && m.jobId !== jobId && m.jobId !== 'direct') return false;
        const createdMs = extractMillis(m.createdAt);
        return createdMs === 0 || createdMs >= cutoffMs;
      })
      .sort((a, b) => extractMillis(a.createdAt) - extractMillis(b.createdAt));
    callback(msgs);
  };

  const cleanupQueries = () => {
    if (unsubSent) {
      unsubSent();
      unsubSent = null;
    }
    if (unsubRecv) {
      unsubRecv();
      unsubRecv = null;
    }
    sentMap.clear();
    recvMap.clear();
  };

  const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
    cleanupQueries();
    if (!fbUser || !db) {
      callback([]);
      return;
    }
    const uid = fbUser.uid;
    try {
      const sentQuery = query(
        collection(db, path),
        where('senderUid', '==', uid),
        limit(150)
      );
      const recvQuery = query(
        collection(db, path),
        where('recipientUid', '==', uid),
        limit(150)
      );

      unsubSent = onSnapshot(
        sentQuery,
        (snapshot) => {
          sentMap.clear();
          for (const d of snapshot.docs) {
            sentMap.set(d.id, { id: d.id, ...(d.data() as Record<string, unknown>) });
          }
          emitMerged();
        },
        (err) => {
          if (!isAuthTransitionFirestoreError(err)) {
            console.warn('[Firestore Chat] Sent listener warning:', err);
          }
        }
      );

      unsubRecv = onSnapshot(
        recvQuery,
        (snapshot) => {
          recvMap.clear();
          for (const d of snapshot.docs) {
            recvMap.set(d.id, { id: d.id, ...(d.data() as Record<string, unknown>) });
          }
          emitMerged();
        },
        (err) => {
          if (!isAuthTransitionFirestoreError(err)) {
            console.warn('[Firestore Chat] Received listener warning:', err);
          }
        }
      );
    } catch (err) {
      console.warn('[Firestore Chat] Subscribe setup warning:', err);
      callback([]);
    }
  });

  return () => {
    unsubAuth();
    cleanupQueries();
  };
}

/**
 * Global real-time Firebase subscription for all active (last 4 days) chat messages
 * involving the currently signed-in user across every job & direct thread.
 */
export function subscribeToAllUserChatMessages(
  callback: (messages: Array<Record<string, unknown>>) => void
): Unsubscribe {
  return subscribeToJobChat('direct', callback);
}

export async function sendFirebaseChatMessage(payload: ChatMessagePayload): Promise<ChatSendResult> {
  if (!db || !auth?.currentUser) {
    return { ok: false, error: 'Please continue with Google before sending messages.' };
  }
  const path = 'job_chats';
  const cleanText = payload.text.trim().slice(0, 1000);
  if (!cleanText) {
    return { ok: false, error: 'Message cannot be empty.' };
  }
  const senderUid = auth.currentUser.uid;
  const recipientUid = payload.recipientUid;
  const data: Record<string, unknown> = {
    jobId: (payload.jobId || 'direct').slice(0, 128),
    jobTitle: (payload.jobTitle || 'Direct Chat').slice(0, 160),
    senderUid,
    senderName: (payload.senderName || 'Work Workers Member').slice(0, 80),
    recipientUid,
    recipientName: (payload.recipientName || 'Member').slice(0, 80),
    participants: [senderUid, recipientUid],
    text: cleanText,
    read: false,
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + FOUR_DAYS_MS),
  };
  if (payload.replyToId) {
    data.replyToId = payload.replyToId.slice(0, 128);
    if (payload.replyToText) {
      data.replyToText = payload.replyToText.trim().slice(0, 240);
    }
    if (payload.replyToSenderUid) {
      data.replyToSenderUid = payload.replyToSenderUid.slice(0, 128);
    }
    if (payload.replyToSenderName) {
      data.replyToSenderName = payload.replyToSenderName.slice(0, 80);
    }
  }
  try {
    const docRef = await addDoc(collection(db, path), data);
    return {
      ok: true,
      id: docRef.id,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn('[Firestore Chat] Send warning:', msg);
    return { ok: false, error: msg };
  }
}

export async function markFirebaseChatMessageDelivered(chatId: string): Promise<void> {
  if (!db || !chatId || !auth?.currentUser || markedDeliveredIds.has(chatId)) return;
  markedDeliveredIds.add(chatId);
  try {
    await updateDoc(doc(db, 'job_chats', chatId), {
      deliveredAt: serverTimestamp(),
    });
  } catch {
    markedDeliveredIds.delete(chatId);
  }
}

export async function markFirebaseChatMessageRead(
  chatId: string,
  hasDeliveredAt?: boolean
): Promise<void> {
  if (!db || !chatId || !auth?.currentUser || markedReadIds.has(chatId)) return;
  markedReadIds.add(chatId);
  try {
    const patch: Record<string, unknown> = {
      read: true,
      readAt: serverTimestamp(),
    };
    if (!hasDeliveredAt) {
      patch.deliveredAt = serverTimestamp();
    }
    await updateDoc(doc(db, 'job_chats', chatId), patch);
    markedDeliveredIds.add(chatId);
  } catch {
    markedReadIds.delete(chatId);
  }
}

export async function editFirebaseChatMessage(params: {
  chatId: string;
  newText: string;
  createdAtMs: number;
  currentEditCount?: number;
}): Promise<ChatEditResult> {
  if (!db || !auth?.currentUser) {
    return { ok: false, error: 'Please continue with Google before editing messages.' };
  }
  const cleanText = params.newText.trim().slice(0, 1000);
  if (!cleanText) {
    return { ok: false, error: 'Edited message cannot be empty.' };
  }
  if (!params.createdAtMs || Date.now() - params.createdAtMs > CHAT_EDIT_WINDOW_MS) {
    return { ok: false, error: 'Messages can only be edited within 5 minutes of sending.' };
  }
  const nextCount = Math.min(20, (params.currentEditCount || 0) + 1);
  try {
    await updateDoc(doc(db, 'job_chats', params.chatId), {
      text: cleanText,
      editedAt: serverTimestamp(),
      editCount: nextCount,
    });
    return {
      ok: true,
      editedAt: new Date().toISOString(),
      editCount: nextCount,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const friendly = /permission|denied/i.test(rawMsg)
      ? 'Edit window expired (5-minute limit reached).'
      : rawMsg;
    return { ok: false, error: friendly };
  }
}

// Real-time Notifications Service
export interface NotificationPayload {
  userId: string;
  senderUid?: string;
  senderName?: string;
  title: string;
  message: string;
  type: string;
  read: boolean;
  jobId?: string;
  jobTitle?: string;
  targetView?: string;
}

export function subscribeToUserNotifications(
  userId: string,
  callback: (notifs: Array<Record<string, unknown>>) => void
): Unsubscribe {
  if (!db || !auth || !userId) {
    callback([]);
    return () => {};
  }
  const path = 'notifications';
  let unsubSnap: Unsubscribe | null = null;
  const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
    if (unsubSnap) {
      unsubSnap();
      unsubSnap = null;
    }
    if (!fbUser || !db || fbUser.uid !== userId) {
      callback([]);
      return;
    }
    try {
      const q = query(
        collection(db, path),
        where('userId', '==', fbUser.uid),
        limit(50)
      );
      unsubSnap = onSnapshot(
        q,
        (snapshot) => {
          const notifs: Array<Record<string, unknown>> = snapshot.docs
            .map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as Record<string, unknown>)
            .sort((a, b) => extractMillis(b.createdAt) - extractMillis(a.createdAt));
          callback(notifs);
        },
        (err) => {
          if (isAuthTransitionFirestoreError(err)) {
            callback([]);
            return;
          }
          try {
            handleFirestoreError(err, OperationType.LIST, path);
          } catch {
            callback([]);
          }
        }
      );
    } catch {
      callback([]);
    }
  });

  return () => {
    unsubAuth();
    if (unsubSnap) unsubSnap();
  };
}

export async function sendFirebaseNotification(payload: NotificationPayload): Promise<boolean> {
  if (!db || !auth?.currentUser) return false;
  const path = 'notifications';
  try {
    const docData: Record<string, unknown> = {
      userId: payload.userId,
      senderUid: payload.senderUid || auth.currentUser.uid,
      title: payload.title.slice(0, 120),
      message: payload.message.slice(0, 500),
      type: payload.type.slice(0, 40),
      read: Boolean(payload.read),
      jobId: (payload.jobId || '').slice(0, 128),
      targetView: (payload.targetView || '').slice(0, 64),
      createdAt: serverTimestamp(),
      expiresAt: Timestamp.fromMillis(Date.now() + FOUR_DAYS_MS),
    };
    if (payload.senderName) {
      docData.senderName = payload.senderName.slice(0, 80);
    }
    if (payload.jobTitle) {
      docData.jobTitle = payload.jobTitle.slice(0, 160);
    }
    await addDoc(collection(db, path), docData);
    void publishRealtimeEvent('notifications', {
      action: 'notification_sent',
      uid: payload.userId,
      targetId: payload.jobId || '',
    });
    return true;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.CREATE, path);
    } catch {
      return false;
    }
  }
}

export async function markFirebaseNotificationRead(notifId: string): Promise<void> {
  if (!db || !notifId || !auth?.currentUser) return;
  try {
    await updateDoc(doc(db, 'notifications', notifId), {
      read: true,
    });
  } catch {
    // non-fatal
  }
}

// ============================================================================
// DELIVER-ONCE CONFIRMATION POPUPS (`delivery_popups/{popupId}`)
// Stored in Firestore until delivered to recipient, then deleted immediately.
// ============================================================================

export async function enqueueDeliveryPopup(popup: NewDeliveryPopupInput): Promise<boolean> {
  if (!db || !auth?.currentUser) return false;
  const recipientUid = String(popup.recipientUid || '').trim();
  if (!recipientUid) return false;

  const safeId = sanitizeRtdbKey(popup.id) || `dp_${Date.now().toString(36)}`;
  const path = `delivery_popups/${safeId}`;
  try {
    const cleanDetails = Array.isArray(popup.details)
      ? popup.details
          .map((d) => String(d || '').trim().slice(0, 200))
          .filter(Boolean)
          .slice(0, 8)
      : [];

    const docData: Record<string, unknown> = {
      id: safeId,
      recipientUid: recipientUid.slice(0, 128),
      senderUid: auth.currentUser.uid,
      category: String(popup.category).slice(0, 40),
      tone: popup.tone || 'success',
      title: String(popup.title || 'Update').slice(0, 140),
      description: String(popup.description || '').slice(0, 500) || 'Account update received.',
      details: cleanDetails,
      createdAt: serverTimestamp(),
    };
    if (popup.senderName) {
      docData.senderName = String(popup.senderName).slice(0, 80);
    }
    if (typeof popup.amount === 'number' && Number.isFinite(popup.amount) && popup.amount >= 0) {
      docData.amount = Math.round(popup.amount * 100) / 100;
    }
    if (popup.targetView) {
      docData.targetView = String(popup.targetView).slice(0, 64);
    }
    if (popup.targetSection) {
      docData.targetSection = String(popup.targetSection).slice(0, 64);
    }

    await setDoc(doc(db, 'delivery_popups', safeId), docData);
    void publishRealtimeEvent('notifications', {
      action: 'delivery_popup_enqueued',
      uid: recipientUid,
      targetId: safeId,
    });
    return true;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.CREATE, path);
    } catch {
      return false;
    }
  }
}

export function subscribeToDeliveryPopups(
  userId: string,
  callback: (popups: DeliveryPopupRecord[]) => void
): Unsubscribe {
  if (!db || !auth || !userId) {
    callback([]);
    return () => {};
  }

  let unsubSnap: Unsubscribe | null = null;
  const path = 'delivery_popups';

  const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
    if (unsubSnap) {
      unsubSnap();
      unsubSnap = null;
    }
    if (!fbUser || !db || fbUser.uid !== userId) {
      callback([]);
      return;
    }
    try {
      const q = query(
        collection(db, path),
        where('recipientUid', '==', fbUser.uid),
        limit(20)
      );
      unsubSnap = onSnapshot(
        q,
        (snapshot) => {
          const items: DeliveryPopupRecord[] = snapshot.docs.map((d) => {
            const raw = d.data() as Record<string, unknown>;
            const rawCreated = raw.createdAt as { toDate?: () => Date } | string | number | undefined;
            const createdAtIso =
              rawCreated && typeof rawCreated === 'object' && typeof rawCreated.toDate === 'function'
                ? rawCreated.toDate().toISOString()
                : typeof rawCreated === 'string'
                ? rawCreated
                : typeof rawCreated === 'number'
                ? new Date(rawCreated).toISOString()
                : new Date().toISOString();

            return {
              id: d.id,
              recipientUid: String(raw.recipientUid || fbUser.uid),
              senderUid: String(raw.senderUid || 'system'),
              senderName: typeof raw.senderName === 'string' ? raw.senderName : undefined,
              category: String(raw.category || 'kyc_approved') as DeliveryPopupRecord['category'],
              tone: (raw.tone as DeliveryPopupRecord['tone']) || 'success',
              title: String(raw.title || 'Confirmation'),
              description: String(raw.description || ''),
              details: Array.isArray(raw.details) ? raw.details.map((v) => String(v)) : [],
              amount: typeof raw.amount === 'number' ? raw.amount : undefined,
              targetView: typeof raw.targetView === 'string' ? raw.targetView : undefined,
              targetSection: typeof raw.targetSection === 'string' ? raw.targetSection : undefined,
              createdAt: createdAtIso,
            };
          });
          callback(items);
        },
        (err) => {
          if (isAuthTransitionFirestoreError(err)) {
            callback([]);
            return;
          }
          try {
            handleFirestoreError(err, OperationType.LIST, path);
          } catch {
            callback([]);
          }
        }
      );
    } catch {
      callback([]);
    }
  });

  return () => {
    unsubAuth();
    if (unsubSnap) unsubSnap();
  };
}

export async function deleteDeliveryPopup(popupId: string): Promise<boolean> {
  if (!db || !auth?.currentUser || !popupId) return false;
  const safeId = sanitizeRtdbKey(popupId);
  if (!safeId) return false;
  const path = `delivery_popups/${safeId}`;
  try {
    await deleteDoc(doc(db, 'delivery_popups', safeId));
    return true;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.DELETE, path);
    } catch {
      return false;
    }
  }
}

// ============================================================================
// FIREBASE PUSH SUBSCRIPTION REGISTRY (`push_subscriptions/{uid}`)
// ============================================================================
export interface FirebasePushSubscriptionRecord {
  uid: string;
  enabled: boolean;
  permission: string;
  mode: 'hybrid' | 'firebase' | 'vapid' | 'off';
  deviceLabel?: string;
  webPushEndpoint?: string;
  p256dh?: string;
  authKey?: string;
  preferences?: Record<string, unknown>;
  updatedAt?: unknown;
}

export async function saveFirebasePushSubscription(
  uid: string,
  payload: Omit<FirebasePushSubscriptionRecord, 'uid' | 'updatedAt'>
): Promise<boolean> {
  if (!db || !auth?.currentUser || !uid || auth.currentUser.uid !== uid) return false;
  const safeUid = sanitizeRtdbKey(uid);
  if (!safeUid) return false;
  try {
    const cleanData: Record<string, unknown> = {
      uid: safeUid,
      enabled: Boolean(payload.enabled),
      permission: String(payload.permission || 'default').slice(0, 24),
      mode: payload.mode || 'firebase',
      updatedAt: serverTimestamp(),
    };
    if (payload.deviceLabel) {
      cleanData.deviceLabel = String(payload.deviceLabel).slice(0, 80);
    }
    if (payload.webPushEndpoint) {
      cleanData.webPushEndpoint = String(payload.webPushEndpoint).slice(0, 1000);
    }
    if (payload.p256dh) {
      cleanData.p256dh = String(payload.p256dh).slice(0, 200);
    }
    if (payload.authKey) {
      cleanData.authKey = String(payload.authKey).slice(0, 100);
    }
    if (payload.preferences && typeof payload.preferences === 'object') {
      cleanData.preferences = { ...payload.preferences };
    }
    await setDoc(doc(db, 'push_subscriptions', safeUid), cleanData, { merge: true });
    return true;
  } catch (err) {
    console.warn('[Firestore Push] Failed to save push subscription:', err);
    return false;
  }
}

export async function getFirebasePushSubscription(
  uid: string
): Promise<FirebasePushSubscriptionRecord | null> {
  if (!db || !auth?.currentUser || !uid || auth.currentUser.uid !== uid) return null;
  const safeUid = sanitizeRtdbKey(uid);
  if (!safeUid) return null;
  try {
    const snap = await getDoc(doc(db, 'push_subscriptions', safeUid));
    if (!snap.exists()) return null;
    return snap.data() as FirebasePushSubscriptionRecord;
  } catch {
    return null;
  }
}

export async function removeFirebasePushSubscription(uid: string): Promise<boolean> {
  if (!db || !auth?.currentUser || !uid || auth.currentUser.uid !== uid) return false;
  const safeUid = sanitizeRtdbKey(uid);
  if (!safeUid) return false;
  try {
    await setDoc(
      doc(db, 'push_subscriptions', safeUid),
      {
        uid: safeUid,
        enabled: false,
        permission: typeof Notification !== 'undefined' ? Notification.permission : 'default',
        mode: 'off',
        webPushEndpoint: '',
        p256dh: '',
        authKey: '',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

// Job Application OTP Verification Service
const activeOtps = new Map<
  string,
  { otp: string; expiresAt: number; jobId: string; workerPhone: string; docId: string }
>();

function buildOtpMapKey(jobId: string, workerPhone: string): {
  safeJobId: string;
  cleanPhone: string;
  mapKey: string;
} {
  const safeJobId = sanitizeRtdbKey(jobId).slice(0, 80) || 'job';
  const cleanPhone = String(workerPhone || '').replace(/\D+/g, '').slice(-10);
  return { safeJobId, cleanPhone, mapKey: `${safeJobId}_${cleanPhone}` };
}

export function generateJobApplyOtp(jobId: string, workerPhone: string): string {
  const { safeJobId, cleanPhone, mapKey } = buildOtpMapKey(jobId, workerPhone);
  const otp = Math.floor(1000 + Math.random() * 9000).toString();
  const nonce = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  // Unique Firestore doc ID per issue/resend so `allow create` always succeeds cleanly
  const docId = `${safeJobId}_${cleanPhone}_${nonce}`.slice(0, 120);
  const expiresAt = Date.now() + 10 * 60 * 1000;
  activeOtps.set(mapKey, { otp, expiresAt, jobId: safeJobId, workerPhone: cleanPhone, docId });

  if (db && auth?.currentUser && cleanPhone.length === 10) {
    void setDoc(doc(db, 'job_otps', docId), {
      jobId: safeJobId,
      workerPhone: cleanPhone,
      uid: auth.currentUser.uid,
      otp,
      verified: false,
      expiresAt,
      createdAt: serverTimestamp(),
    }).catch((err) => {
      console.warn('[Firestore OTP] Create warning:', err);
    });
  }
  return otp;
}

export function verifyJobApplyOtp(jobId: string, workerPhone: string, enteredOtp: string): boolean {
  const { mapKey } = buildOtpMapKey(jobId, workerPhone);
  const record = activeOtps.get(mapKey);
  if (!record) return false;
  if (Date.now() > record.expiresAt) {
    activeOtps.delete(mapKey);
    return false;
  }
  if (record.otp === String(enteredOtp || '').trim()) {
    activeOtps.delete(mapKey);
    if (db && auth?.currentUser && record.docId) {
      void updateDoc(doc(db, 'job_otps', record.docId), {
        verified: true,
        verifiedAt: serverTimestamp(),
      }).catch(() => {});
    }
    return true;
  }
  return false;
}

/**
 * Verifies a job application OTP against memory first, then falls back to
 * Firebase Firestore `job_otps` so verification survives reloads.
 */
export async function verifyJobApplyOtpAsync(
  jobId: string,
  workerPhone: string,
  enteredOtp: string
): Promise<boolean> {
  const cleanOtp = String(enteredOtp || '').replace(/\D+/g, '').slice(0, 4);
  if (cleanOtp.length !== 4) return false;
  const { safeJobId, cleanPhone, mapKey } = buildOtpMapKey(jobId, workerPhone);
  const rememberedDocId = activeOtps.get(mapKey)?.docId;
  if (verifyJobApplyOtp(jobId, workerPhone, cleanOtp)) return true;

  if (!db || !auth?.currentUser || !safeJobId || cleanPhone.length !== 10) return false;

  const candidateDocId = rememberedDocId || `${safeJobId}_${cleanPhone}`;
  try {
    const snap = await getDoc(doc(db, 'job_otps', candidateDocId));
    if (!snap.exists()) return false;
    const data = snap.data() as Record<string, unknown>;
    if (String(data.uid || '') !== auth.currentUser.uid) return false;
    const expiresAt = Number(data.expiresAt || 0);
    if (expiresAt > 0 && Date.now() > expiresAt) return false;
    if (String(data.otp || '') !== cleanOtp) return false;
    if (data.verified !== true) {
      await updateDoc(doc(db, 'job_otps', candidateDocId), {
        verified: true,
        verifiedAt: serverTimestamp(),
      }).catch(() => {});
    }
    return true;
  } catch (err) {
    console.warn('[Firestore OTP] Verification warning:', err);
    return false;
  }
}

// ============================================================================
// 4-DAY AUTO-CLEANUP (CHATS & NOTIFICATIONS) + FIRESTORE JOBS MIRROR
// ============================================================================
export const FOUR_DAYS_MS = 4 * 24 * 60 * 60 * 1000;
const CLEANUP_THROTTLE_MS = 10 * 60 * 1000;
const lastCleanupByUid = new Map<string, number>();

/**
 * Deletes the signed-in user's own `job_chats` and `notifications` older than 4 days.
 * Mirrors Firestore TTL (`expiresAt` Timestamp) so stale records are cleaned even before
 * server-side TTL is enabled in the Firebase Console.
 */
export async function cleanupExpiredFirebaseRecords(uid: string): Promise<{
  deletedChats: number;
  deletedNotifications: number;
}> {
  if (!db || !auth?.currentUser || auth.currentUser.uid !== uid) {
    return { deletedChats: 0, deletedNotifications: 0 };
  }
  const now = Date.now();
  const prevRun = lastCleanupByUid.get(uid) || 0;
  if (now - prevRun < CLEANUP_THROTTLE_MS) {
    return { deletedChats: 0, deletedNotifications: 0 };
  }
  lastCleanupByUid.set(uid, now);
  const cutoffMs = now - FOUR_DAYS_MS;

  let deletedChats = 0;
  let deletedNotifications = 0;

  const isExpired = (data: Record<string, unknown>): boolean => {
    const createdMs = extractMillis(data.createdAt);
    return createdMs > 0 && createdMs < cutoffMs;
  };

  try {
    const [sentSnap, recvSnap, notifSnap] = await Promise.all([
      getDocs(query(collection(db, 'job_chats'), where('senderUid', '==', uid), limit(150))),
      getDocs(query(collection(db, 'job_chats'), where('recipientUid', '==', uid), limit(150))),
      getDocs(query(collection(db, 'notifications'), where('userId', '==', uid), limit(100))),
    ]);

    const chatDeletes = new Map<string, ReturnType<typeof deleteDoc>>();
    for (const d of [...sentSnap.docs, ...recvSnap.docs]) {
      if (!chatDeletes.has(d.id) && isExpired(d.data() as Record<string, unknown>)) {
        chatDeletes.set(d.id, deleteDoc(doc(db, 'job_chats', d.id)));
      }
    }

    const notifDeletes: Array<ReturnType<typeof deleteDoc>> = [];
    for (const d of notifSnap.docs) {
      if (isExpired(d.data() as Record<string, unknown>)) {
        notifDeletes.push(deleteDoc(doc(db, 'notifications', d.id)));
      }
    }

    const chatResults = await Promise.allSettled(chatDeletes.values());
    deletedChats = chatResults.filter((r) => r.status === 'fulfilled').length;

    const notifResults = await Promise.allSettled(notifDeletes);
    deletedNotifications = notifResults.filter((r) => r.status === 'fulfilled').length;
  } catch (err) {
    console.warn('[Firestore Cleanup] 4-day retention sweep warning:', err);
  }

  return { deletedChats, deletedNotifications };
}

function sanitizeWorkPhotosForFirestore(photos: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(photos)) return [];
  const cleaned: Array<Record<string, unknown>> = [];
  for (const raw of photos.slice(0, 12)) {
    if (!raw || typeof raw !== 'object') continue;
    const p = raw as Record<string, unknown>;
    const url = typeof p.url === 'string' ? p.url.trim() : '';
    const driveFileId = typeof p.driveFileId === 'string' ? p.driveFileId.trim() : '';
    // Keep strictly Drive / http(s) links in Firestore — never raw base64 blobs
    if (url.startsWith('data:') && !driveFileId) continue;
    cleaned.push({
      id: String(p.id || driveFileId || '').slice(0, 128),
      driveFileId: driveFileId.slice(0, 128),
      url: url.startsWith('data:') ? '' : url.slice(0, 600),
      caption: typeof p.caption === 'string' ? p.caption.slice(0, 160) : '',
      uploadedAt: typeof p.uploadedAt === 'string' ? p.uploadedAt.slice(0, 64) : '',
    });
  }
  return cleaned;
}

/**
 * Mirrors a structured Job posting to Firestore `/jobs/{jobId}`.
 * Work photos are kept as Google Drive URLs only (never raw base64 images).
 */
export async function syncJobToFirestore(
  jobId: string,
  jobData: Partial<Job> & { employerId?: string }
): Promise<boolean> {
  const safeId = sanitizeRtdbKey(jobId);
  if (!db || !auth?.currentUser || !safeId) return false;
  const employerId = String(jobData.employerId || auth.currentUser.uid).slice(0, 128);
  const title = String(jobData.title || '').trim().slice(0, 160);
  if (!title) return false;

  const payload: Record<string, unknown> = {
    id: safeId,
    employerId,
    title,
    status: String(jobData.status || 'open').slice(0, 40),
    isPublic: jobData.isPublic !== false,
    updatedAt: serverTimestamp(),
  };

  if (jobData.employerName) payload.employerName = String(jobData.employerName).slice(0, 120);
  if (jobData.shopName) payload.shopName = String(jobData.shopName).slice(0, 160);
  if (typeof jobData.employerVerified === 'boolean') {
    payload.employerVerified = jobData.employerVerified;
  }
  if (jobData.category) payload.category = String(jobData.category).slice(0, 64);
  if (jobData.customCategory) payload.customCategory = String(jobData.customCategory).slice(0, 80);
  if (typeof jobData.description === 'string') {
    payload.description = jobData.description.slice(0, 3000);
  }
  if (typeof jobData.payAmount === 'number' && Number.isFinite(jobData.payAmount)) {
    payload.payAmount = jobData.payAmount;
  }
  if (jobData.payUnit) payload.payUnit = String(jobData.payUnit).slice(0, 40);
  if (jobData.wage_range && typeof jobData.wage_range === 'object') {
    payload.wage_range = jobData.wage_range;
  }
  if (typeof jobData.workersNeeded === 'number' && Number.isFinite(jobData.workersNeeded)) {
    payload.workersNeeded = jobData.workersNeeded;
  }
  if (typeof jobData.shiftTime === 'string') payload.shiftTime = jobData.shiftTime.slice(0, 120);
  if (typeof jobData.address === 'string') payload.address = jobData.address.slice(0, 400);
  if (typeof jobData.landmark === 'string') payload.landmark = jobData.landmark.slice(0, 200);
  if (typeof jobData.city === 'string') payload.city = jobData.city.slice(0, 120);
  if (typeof jobData.lat === 'number' && Number.isFinite(jobData.lat)) payload.lat = jobData.lat;
  if (typeof jobData.lng === 'number' && Number.isFinite(jobData.lng)) payload.lng = jobData.lng;
  if (Array.isArray(jobData.skills)) payload.skills = jobData.skills.slice(0, 20);
  if (Array.isArray(jobData.requiredQualifications)) {
    payload.requiredQualifications = jobData.requiredQualifications.slice(0, 20);
  }
  if (typeof jobData.qualificationNote === 'string') {
    payload.qualificationNote = jobData.qualificationNote.slice(0, 400);
  }
  if (jobData.contactVisibility) {
    payload.contactVisibility = String(jobData.contactVisibility).slice(0, 40);
  }
  if (typeof jobData.employerContactPhone === 'string') {
    payload.employerContactPhone = jobData.employerContactPhone.slice(0, 32);
  }
  if (Array.isArray(jobData.workPhotos)) {
    payload.workPhotos = sanitizeWorkPhotosForFirestore(jobData.workPhotos);
  }
  if (jobData.escrowStatus) payload.escrowStatus = String(jobData.escrowStatus).slice(0, 40);
  if (jobData.assignedWorkerId) {
    payload.assignedWorkerId = String(jobData.assignedWorkerId).slice(0, 128);
  }
  if (jobData.assignedWorkerName) {
    payload.assignedWorkerName = String(jobData.assignedWorkerName).slice(0, 120);
  }
  if (typeof jobData.checkInPin === 'string' && jobData.checkInPin.trim()) {
    payload.checkInPin = jobData.checkInPin.trim().slice(0, 12);
  }
  if (typeof jobData.checkInToken === 'string' && jobData.checkInToken.trim()) {
    payload.checkInToken = jobData.checkInToken.trim().slice(0, 120);
  }
  if (typeof jobData.payoutPin === 'string' && jobData.payoutPin.trim()) {
    payload.payoutPin = jobData.payoutPin.trim().slice(0, 12);
  }
  if (typeof jobData.payoutToken === 'string' && jobData.payoutToken.trim()) {
    payload.payoutToken = jobData.payoutToken.trim().slice(0, 120);
  }
  if (typeof jobData.checkedInAt === 'string' && jobData.checkedInAt.trim()) {
    payload.checkedInAt = jobData.checkedInAt.trim().slice(0, 64);
  }
  if (typeof jobData.payoutVerifiedAt === 'string' && jobData.payoutVerifiedAt.trim()) {
    payload.payoutVerifiedAt = jobData.payoutVerifiedAt.trim().slice(0, 64);
  }
  if (typeof jobData.completedAt === 'string' && jobData.completedAt.trim()) {
    payload.completedAt = jobData.completedAt.trim().slice(0, 64);
  }
  if (typeof jobData.finalAdjustmentAmount === 'number' && Number.isFinite(jobData.finalAdjustmentAmount)) {
    payload.finalAdjustmentAmount = jobData.finalAdjustmentAmount;
  }
  if (typeof jobData.finalAdjustmentNote === 'string' && jobData.finalAdjustmentNote.trim()) {
    payload.finalAdjustmentNote = jobData.finalAdjustmentNote.trim().slice(0, 240);
  }
  if (typeof jobData.finalTotalPaid === 'number' && Number.isFinite(jobData.finalTotalPaid)) {
    payload.finalTotalPaid = jobData.finalTotalPaid;
  }
  if (typeof jobData.completedReceiptId === 'string' && jobData.completedReceiptId.trim()) {
    payload.completedReceiptId = jobData.completedReceiptId.trim().slice(0, 40);
  }
  if (!jobData.createdAt) {
    payload.createdAt = serverTimestamp();
  }

  try {
    await setDoc(doc(db, 'jobs', safeId), payload, { merge: true });
    return true;
  } catch (err) {
    console.warn('[Firestore Jobs] Sync warning:', err);
    return false;
  }
}

export async function updateFirestoreJobFields(
  jobId: string,
  fields: { payoutVerifiedAt?: string; escrowStatus?: Job['escrowStatus'] }
): Promise<boolean> {
  const safeId = sanitizeRtdbKey(jobId);
  if (!db || !auth?.currentUser || !safeId) return false;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (typeof fields.payoutVerifiedAt === 'string' && fields.payoutVerifiedAt.trim()) {
    payload.payoutVerifiedAt = fields.payoutVerifiedAt.trim().slice(0, 64);
  }
  if (fields.escrowStatus) {
    payload.escrowStatus = String(fields.escrowStatus).slice(0, 40);
  }
  try {
    await updateDoc(doc(db, 'jobs', safeId), payload);
    return true;
  } catch (err) {
    console.warn('[Firestore Jobs] Field update warning:', err);
    return false;
  }
}

export async function deleteJobFromFirestore(jobId: string): Promise<boolean> {
  const safeId = sanitizeRtdbKey(jobId);
  if (!db || !auth?.currentUser || !safeId) return false;
  try {
    await deleteDoc(doc(db, 'jobs', safeId));
    return true;
  } catch (err) {
    console.warn('[Firestore Jobs] Delete warning:', err);
    return false;
  }
}

function mapFirestoreJobDocs(
  docs: Array<{ id: string; data: () => Record<string, unknown> }>
): Job[] {
  return docs.map((d) => {
    const raw = d.data();
    const createdMs = extractMillis(raw.createdAt);
    const updatedMs = extractMillis(raw.updatedAt);
    return {
      ...(raw as unknown as Job),
      id: d.id,
      createdAt: createdMs > 0 ? new Date(createdMs).toISOString() : undefined,
      updatedAt: updatedMs > 0 ? new Date(updatedMs).toISOString() : undefined,
    };
  });
}

export function subscribeToFirestoreJobs(
  callback: (jobs: Job[]) => void,
  opts?: { uid?: string | null; isAdmin?: boolean }
): Unsubscribe {
  if (!db) {
    callback([]);
    return () => {};
  }
  const activeUid = String(opts?.uid || '').trim();
  const isAdminUser = Boolean(opts?.isAdmin);

  let publicDocs: Job[] = [];
  let employerDocs: Job[] = [];
  let workerDocs: Job[] = [];
  let adminDocs: Job[] = [];

  const emitMerged = () => {
    const byId = new Map<string, Job>();
    for (const j of [...publicDocs, ...employerDocs, ...workerDocs, ...adminDocs]) {
      const prev = byId.get(j.id);
      if (!prev) {
        byId.set(j.id, j);
      } else {
        const prevMs = Date.parse(prev.updatedAt || prev.createdAt || '') || 0;
        const nextMs = Date.parse(j.updatedAt || j.createdAt || '') || 0;
        byId.set(j.id, nextMs >= prevMs ? { ...prev, ...j } : { ...j, ...prev });
      }
    }
    callback(Array.from(byId.values()));
  };

  const unsubs: Unsubscribe[] = [];
  try {
    const qPublic = query(collection(db, 'jobs'), where('isPublic', '==', true), limit(200));
    unsubs.push(
      onSnapshot(
        qPublic,
        (snapshot) => {
          publicDocs = mapFirestoreJobDocs(
            snapshot.docs as Array<{ id: string; data: () => Record<string, unknown> }>
          );
          emitMerged();
        },
        (err) => {
          console.warn('[Firestore Jobs] Public listener warning:', err);
          publicDocs = [];
          emitMerged();
        }
      )
    );
  } catch (err) {
    console.warn('[Firestore Jobs] Public subscribe warning:', err);
  }

  let privateUnsubs: Unsubscribe[] = [];
  const cleanupPrivate = () => {
    for (const u of privateUnsubs) {
      try {
        u();
      } catch {
        // Ignore cleanup errors
      }
    }
    privateUnsubs = [];
  };

  if (auth && activeUid) {
    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      cleanupPrivate();
      employerDocs = [];
      workerDocs = [];
      adminDocs = [];
      if (!fbUser || !db || fbUser.uid !== activeUid) {
        emitMerged();
        return;
      }
      try {
        if (isAdminUser) {
          const qAll = query(collection(db, 'jobs'), limit(300));
          privateUnsubs.push(
            onSnapshot(
              qAll,
              (snap) => {
                adminDocs = mapFirestoreJobDocs(
                  snap.docs as Array<{ id: string; data: () => Record<string, unknown> }>
                );
                emitMerged();
              },
              (err) => console.warn('[Firestore Jobs] Admin listener warning:', err)
            )
          );
        } else {
          // Keep employer's own assigned/in_progress/paused/completed jobs live even when isPublic == false
          const qEmp = query(
            collection(db, 'jobs'),
            where('employerId', '==', activeUid),
            limit(200)
          );
          privateUnsubs.push(
            onSnapshot(
              qEmp,
              (snap) => {
                employerDocs = mapFirestoreJobDocs(
                  snap.docs as Array<{ id: string; data: () => Record<string, unknown> }>
                );
                emitMerged();
              },
              (err) => console.warn('[Firestore Jobs] Employer listener warning:', err)
            )
          );
          // Keep worker's assigned/completed shifts live even when isPublic == false
          const qWorker = query(
            collection(db, 'jobs'),
            where('assignedWorkerId', '==', activeUid),
            limit(200)
          );
          privateUnsubs.push(
            onSnapshot(
              qWorker,
              (snap) => {
                workerDocs = mapFirestoreJobDocs(
                  snap.docs as Array<{ id: string; data: () => Record<string, unknown> }>
                );
                emitMerged();
              },
              (err) => console.warn('[Firestore Jobs] Assigned worker listener warning:', err)
            )
          );
        }
      } catch (err) {
        console.warn('[Firestore Jobs] Private subscribe warning:', err);
      }
    });
    unsubs.push(() => {
      cleanupPrivate();
      unsubAuth();
    });
  }

  return () => {
    cleanupPrivate();
    for (const u of unsubs) {
      try {
        u();
      } catch {
        // Ignore
      }
    }
  };
}

export function subscribeToFirestorePublicProfiles(
  callback: (profiles: PublicProfile[]) => void
): Unsubscribe {
  if (!db || !auth) {
    callback([]);
    return () => {};
  }
  let unsubSnap: Unsubscribe | null = null;
  const cleanupSnap = () => {
    if (unsubSnap) {
      unsubSnap();
      unsubSnap = null;
    }
  };

  const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
    cleanupSnap();
    if (!fbUser || !db) {
      callback([]);
      return;
    }
    try {
      const q = query(collection(db, 'users_public'), where('isPublic', '==', true), limit(200));
      unsubSnap = onSnapshot(
        q,
        (snapshot) => {
          const list: PublicProfile[] = snapshot.docs.map((d) => {
            const raw = d.data() as Record<string, unknown>;
            const updatedMs = extractMillis(raw.updatedAt);
            return {
              ...(raw as unknown as PublicProfile),
              uid: d.id,
              email: typeof raw.email === 'string' ? raw.email : undefined,
              updatedAt: updatedMs > 0 ? new Date(updatedMs).toISOString() : undefined,
            };
          });
          callback(list);
        },
        (err) => {
          if (!isAuthTransitionFirestoreError(err)) {
            console.warn('[Firestore PublicProfiles] Listener warning:', err);
          }
          callback([]);
        }
      );
    } catch (err) {
      console.warn('[Firestore PublicProfiles] Subscribe setup warning:', err);
      callback([]);
    }
  });

  return () => {
    unsubAuth();
    cleanupSnap();
  };
}

// ============================================================================
// FIRESTORE APPLICATIONS, REVIEWS & OPTIONAL WALLET PAYMENTS
// ============================================================================

const ALLOWED_APP_STATUSES = new Set<string>([
  'pending',
  'hired',
  'accepted',
  'rejected',
  'withdrawn',
  'completed',
  'disputed',
]);

function normalizeFirestoreDocId(raw: string, prefix: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  if (cleaned.length >= 1) return cleaned;
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export async function createFirestoreApplication(input: {
  id?: string;
  jobId: string;
  jobTitle: string;
  employerId: string;
  workerId: string;
  workerName: string;
  workerVerified: boolean;
  workerPhone?: string;
  note: string;
  eta: string;
  otpVerified?: boolean;
  isReapply?: boolean;
}): Promise<Application | null> {
  if (!db || !auth?.currentUser || auth.currentUser.uid !== input.workerId) {
    return null;
  }
  const safeJobId = normalizeFirestoreDocId(input.jobId, 'job').slice(0, 56);
  const safeWorkerId = normalizeFirestoreDocId(input.workerId, 'usr').slice(0, 40);
  const rawId = input.id
    ? input.id
    : input.isReapply
    ? `app_${safeJobId}_${safeWorkerId}_${Date.now().toString(36)}`
    : `app_${safeJobId}_${safeWorkerId}`;
  const id = normalizeFirestoreDocId(rawId.slice(0, 118), 'app');
  const nowIso = new Date().toISOString();
  const payload = {
    id,
    jobId: String(input.jobId || '').slice(0, 128),
    jobTitle: String(input.jobTitle || '').slice(0, 160),
    employerId: String(input.employerId || '').slice(0, 128),
    workerId: auth.currentUser.uid,
    workerName: String(input.workerName || 'Worker').slice(0, 100),
    workerVerified: Boolean(input.workerVerified),
    workerPhone: String(input.workerPhone || '').slice(0, 32),
    note: String(input.note || '').slice(0, 1000),
    eta: String(input.eta || '').slice(0, 80),
    status: 'pending' as ApplicationStatus,
    otpVerified: Boolean(input.otpVerified),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'applications', id), payload, { merge: false });
    return {
      id,
      jobId: payload.jobId,
      jobTitle: payload.jobTitle,
      employerId: payload.employerId,
      workerId: payload.workerId,
      workerName: payload.workerName,
      workerVerified: payload.workerVerified,
      workerPhone: payload.workerPhone,
      note: payload.note,
      eta: payload.eta,
      status: 'pending',
      otpVerified: payload.otpVerified,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    console.warn('[Firestore Applications] Create warning:', err);
    return null;
  }
}

export async function updateFirestoreApplicationStatus(
  appId: string,
  status: ApplicationStatus
): Promise<boolean> {
  const safeId = normalizeFirestoreDocId(appId, 'app');
  if (!db || !auth?.currentUser || !safeId) return false;
  const safeStatus = ALLOWED_APP_STATUSES.has(status) ? status : 'pending';
  try {
    const snap = await getDoc(doc(db, 'applications', safeId));
    if (!snap.exists()) return false;
    const raw = snap.data() as Record<string, unknown>;
    await setDoc(
      doc(db, 'applications', safeId),
      {
        id: safeId,
        jobId: String(raw.jobId || '').slice(0, 128),
        jobTitle: String(raw.jobTitle || '').slice(0, 160),
        employerId: String(raw.employerId || '').slice(0, 128),
        workerId: String(raw.workerId || '').slice(0, 128),
        workerName: String(raw.workerName || 'Worker').slice(0, 100),
        workerVerified: Boolean(raw.workerVerified),
        workerPhone: String(raw.workerPhone || '').slice(0, 32),
        note: String(raw.note || '').slice(0, 1000),
        eta: String(raw.eta || '').slice(0, 80),
        status: safeStatus,
        otpVerified: Boolean(raw.otpVerified),
        createdAt: raw.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: false }
    );
    return true;
  } catch (err) {
    console.warn('[Firestore Applications] Status update warning:', err);
    return false;
  }
}

export function subscribeToFirestoreApplications(
  uid: string,
  isAdmin: boolean,
  callback: (apps: Application[]) => void
): Unsubscribe {
  if (!db || !auth || !uid) {
    callback([]);
    return () => {};
  }
  const mapSnap = (docs: Array<{ id: string; data: () => Record<string, unknown> }>): Application[] =>
    docs.map((d) => {
      const raw = d.data();
      const createdMs = extractMillis(raw.createdAt);
      const updatedMs = extractMillis(raw.updatedAt);
      return {
        id: d.id,
        jobId: String(raw.jobId || ''),
        jobTitle: String(raw.jobTitle || ''),
        employerId: String(raw.employerId || ''),
        workerId: String(raw.workerId || ''),
        workerName: String(raw.workerName || 'Worker'),
        workerVerified: Boolean(raw.workerVerified),
        workerPhone: typeof raw.workerPhone === 'string' ? raw.workerPhone : undefined,
        note: String(raw.note || ''),
        eta: String(raw.eta || ''),
        status: (ALLOWED_APP_STATUSES.has(String(raw.status))
          ? String(raw.status)
          : 'pending') as ApplicationStatus,
        otpVerified: Boolean(raw.otpVerified),
        createdAt: createdMs > 0 ? new Date(createdMs).toISOString() : undefined,
        updatedAt: updatedMs > 0 ? new Date(updatedMs).toISOString() : undefined,
      };
    });

  let workerApps: Application[] = [];
  let employerApps: Application[] = [];
  const emitMerged = () => {
    const byId = new Map<string, Application>();
    for (const a of [...workerApps, ...employerApps]) {
      byId.set(a.id, a);
    }
    const merged = Array.from(byId.values()).sort(
      (a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')
    );
    callback(merged);
  };

  let unsub1: Unsubscribe | null = null;
  let unsub2: Unsubscribe | null = null;
  const cleanup = () => {
    if (unsub1) {
      unsub1();
      unsub1 = null;
    }
    if (unsub2) {
      unsub2();
      unsub2 = null;
    }
  };

  const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
    cleanup();
    if (!fbUser || !db || fbUser.uid !== uid) {
      callback([]);
      return;
    }
    try {
      if (isAdmin) {
        const qAll = query(collection(db, 'applications'), limit(300));
        unsub1 = onSnapshot(
          qAll,
          (snap) => {
            workerApps = mapSnap(snap.docs as Array<{ id: string; data: () => Record<string, unknown> }>);
            employerApps = [];
            emitMerged();
          },
          () => callback([])
        );
      } else {
        const qWorker = query(collection(db, 'applications'), where('workerId', '==', uid), limit(150));
        const qEmployer = query(collection(db, 'applications'), where('employerId', '==', uid), limit(150));
        unsub1 = onSnapshot(
          qWorker,
          (snap) => {
            workerApps = mapSnap(snap.docs as Array<{ id: string; data: () => Record<string, unknown> }>);
            emitMerged();
          },
          () => {
            workerApps = [];
            emitMerged();
          }
        );
        unsub2 = onSnapshot(
          qEmployer,
          (snap) => {
            employerApps = mapSnap(snap.docs as Array<{ id: string; data: () => Record<string, unknown> }>);
            emitMerged();
          },
          () => {
            employerApps = [];
            emitMerged();
          }
        );
      }
    } catch {
      callback([]);
    }
  });

  return () => {
    unsubAuth();
    cleanup();
  };
}

export async function createFirestoreReview(input: {
  id?: string;
  jobId: string;
  jobTitle: string;
  reviewerId: string;
  reviewerName: string;
  targetUid: string;
  targetName: string;
  rating: number;
  tags: string[];
  comment: string;
}): Promise<Review | null> {
  if (!db || !auth?.currentUser || auth.currentUser.uid !== input.reviewerId) {
    return null;
  }
  const id = normalizeFirestoreDocId(
    input.id || `rev_${input.jobId}_${input.reviewerId}`.slice(0, 110),
    'rev'
  );
  const safeRating = Math.max(1, Math.min(5, Math.round(Number(input.rating) || 5)));
  const safeTags = Array.isArray(input.tags)
    ? input.tags.map((t) => String(t).slice(0, 40)).slice(0, 10)
    : [];
  const safeComment = String(input.comment || '').trim().slice(0, 1000);
  if (!safeComment) return null;
  const nowIso = new Date().toISOString();
  const payload = {
    id,
    jobId: String(input.jobId || '').slice(0, 128),
    jobTitle: String(input.jobTitle || '').slice(0, 160),
    reviewerId: auth.currentUser.uid,
    reviewerName: String(input.reviewerName || 'Member').slice(0, 100),
    targetUid: String(input.targetUid || '').slice(0, 128),
    targetName: String(input.targetName || 'Member').slice(0, 100),
    rating: safeRating,
    tags: safeTags,
    comment: safeComment,
    isPublic: true,
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'reviews', id), payload, { merge: false });
    return {
      ...payload,
      createdAt: nowIso,
    };
  } catch (err) {
    console.warn('[Firestore Reviews] Create warning:', err);
    return null;
  }
}

export async function deleteFirestoreReview(reviewId: string): Promise<boolean> {
  const safeId = normalizeFirestoreDocId(reviewId, 'rev');
  if (!db || !auth?.currentUser || !safeId) return false;
  try {
    await deleteDoc(doc(db, 'reviews', safeId));
    return true;
  } catch {
    return false;
  }
}

export function subscribeToFirestoreReviews(callback: (reviews: Review[]) => void): Unsubscribe {
  if (!db) {
    callback([]);
    return () => {};
  }
  try {
    const q = query(collection(db, 'reviews'), where('isPublic', '==', true), limit(250));
    return onSnapshot(
      q,
      (snap) => {
        const list: Review[] = snap.docs
          .map((d) => {
            const raw = d.data() as Record<string, unknown>;
            const createdMs = extractMillis(raw.createdAt);
            return {
              id: d.id,
              jobId: String(raw.jobId || ''),
              jobTitle: String(raw.jobTitle || ''),
              reviewerId: String(raw.reviewerId || ''),
              reviewerName: String(raw.reviewerName || 'Member'),
              targetUid: String(raw.targetUid || ''),
              targetName: String(raw.targetName || 'Member'),
              rating: Math.max(1, Math.min(5, Number(raw.rating) || 5)),
              tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
              comment: String(raw.comment || ''),
              isPublic: raw.isPublic !== false,
              createdAt: createdMs > 0 ? new Date(createdMs).toISOString() : undefined,
            };
          })
          .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
        callback(list);
      },
      () => callback([])
    );
  } catch {
    callback([]);
    return () => {};
  }
}

export async function recordFirestoreWalletPayment(input: {
  id?: string;
  payerUid: string;
  payerName?: string;
  recipientUid: string;
  recipientName?: string;
  purpose: 'subscription' | 'job_escrow' | 'direct_payment' | 'wallet_topup';
  amount: number;
  status?: 'pending' | 'completed' | 'refunded' | 'failed';
  reference?: string;
  planId?: string;
  planName?: string;
  jobId?: string;
  note?: string;
}): Promise<WalletPaymentRecord | null> {
  if (!db || !auth?.currentUser || auth.currentUser.uid !== input.payerUid) {
    return null;
  }
  const safeAmount = Math.round((Number(input.amount) || 0) * 100) / 100;
  if (safeAmount <= 0 || safeAmount > 500000) return null;
  const id = normalizeFirestoreDocId(
    input.id || `wpay_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    'wpay'
  );
  const nowIso = new Date().toISOString();
  const payload = {
    id,
    payerUid: auth.currentUser.uid,
    payerName: String(input.payerName || '').slice(0, 100),
    recipientUid: String(input.recipientUid || 'platform_wallet').slice(0, 128),
    recipientName: String(input.recipientName || '').slice(0, 100),
    purpose: input.purpose,
    amount: safeAmount,
    status: input.status || 'completed',
    reference: String(input.reference || `WPAY-${Date.now().toString().slice(-6)}`).slice(0, 80),
    planId: String(input.planId || '').slice(0, 80),
    planName: String(input.planName || '').slice(0, 120),
    jobId: String(input.jobId || '').slice(0, 128),
    note: String(input.note || '').slice(0, 400),
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'wallet_payments', id), payload, { merge: false });
    return {
      ...payload,
      createdAt: nowIso,
    };
  } catch (err) {
    console.warn('[Firestore WalletPayments] Create warning:', err);
    return null;
  }
}

export function subscribeToFirestoreWalletPayments(
  uid: string,
  isAdmin: boolean,
  callback: (payments: WalletPaymentRecord[]) => void
): Unsubscribe {
  if (!db || !auth || !uid) {
    callback([]);
    return () => {};
  }
  const mapSnap = (
    docs: Array<{ id: string; data: () => Record<string, unknown> }>
  ): WalletPaymentRecord[] =>
    docs.map((d) => {
      const raw = d.data();
      const createdMs = extractMillis(raw.createdAt);
      return {
        id: d.id,
        payerUid: String(raw.payerUid || ''),
        payerName: typeof raw.payerName === 'string' ? raw.payerName : undefined,
        recipientUid: String(raw.recipientUid || ''),
        recipientName: typeof raw.recipientName === 'string' ? raw.recipientName : undefined,
        purpose: (raw.purpose || 'direct_payment') as WalletPaymentRecord['purpose'],
        amount: Number(raw.amount) || 0,
        status: (raw.status || 'completed') as WalletPaymentRecord['status'],
        reference: typeof raw.reference === 'string' ? raw.reference : undefined,
        planId: typeof raw.planId === 'string' ? raw.planId : undefined,
        planName: typeof raw.planName === 'string' ? raw.planName : undefined,
        jobId: typeof raw.jobId === 'string' ? raw.jobId : undefined,
        note: typeof raw.note === 'string' ? raw.note : undefined,
        createdAt: createdMs > 0 ? new Date(createdMs).toISOString() : undefined,
      };
    });

  let sent: WalletPaymentRecord[] = [];
  let received: WalletPaymentRecord[] = [];
  const emitMerged = () => {
    const byId = new Map<string, WalletPaymentRecord>();
    for (const p of [...sent, ...received]) byId.set(p.id, p);
    callback(
      Array.from(byId.values()).sort(
        (a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')
      )
    );
  };

  let unsub1: Unsubscribe | null = null;
  let unsub2: Unsubscribe | null = null;
  const cleanup = () => {
    if (unsub1) {
      unsub1();
      unsub1 = null;
    }
    if (unsub2) {
      unsub2();
      unsub2 = null;
    }
  };

  const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
    cleanup();
    if (!fbUser || !db || fbUser.uid !== uid) {
      callback([]);
      return;
    }
    try {
      if (isAdmin) {
        const qAll = query(collection(db, 'wallet_payments'), limit(250));
        unsub1 = onSnapshot(
          qAll,
          (snap) => {
            sent = mapSnap(snap.docs as Array<{ id: string; data: () => Record<string, unknown> }>);
            received = [];
            emitMerged();
          },
          () => callback([])
        );
      } else {
        const qPayer = query(collection(db, 'wallet_payments'), where('payerUid', '==', uid), limit(100));
        const qRecipient = query(
          collection(db, 'wallet_payments'),
          where('recipientUid', '==', uid),
          limit(100)
        );
        unsub1 = onSnapshot(
          qPayer,
          (snap) => {
            sent = mapSnap(snap.docs as Array<{ id: string; data: () => Record<string, unknown> }>);
            emitMerged();
          },
          () => {
            sent = [];
            emitMerged();
          }
        );
        unsub2 = onSnapshot(
          qRecipient,
          (snap) => {
            received = mapSnap(snap.docs as Array<{ id: string; data: () => Record<string, unknown> }>);
            emitMerged();
          },
          () => {
            received = [];
            emitMerged();
          }
        );
      }
    } catch {
      callback([]);
    }
  });

  return () => {
    unsubAuth();
    cleanup();
  };
}

// ==================== GLOBAL APP DEFAULT VIEW & STYLE SETTINGS (FIRESTORE) ====================

export const APP_SETTINGS_COLLECTION = 'app_settings';
export const DEFAULT_APPEARANCE_DOC_ID = 'default_appearance';

export async function fetchAppAppearanceDefaultsFromFirestore(): Promise<Partial<AppAppearanceDefaults> | null> {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, APP_SETTINGS_COLLECTION, DEFAULT_APPEARANCE_DOC_ID));
    if (!snap.exists()) return null;
    return snap.data() as Partial<AppAppearanceDefaults>;
  } catch (err) {
    if (!isAuthTransitionFirestoreError(err)) {
      console.warn('[Firestore Settings] Fetch default appearance warning:', err);
    }
    return null;
  }
}

/**
 * Live real-time listener for global default view & appearance settings.
 * Works for both signed-in members and signed-out visitors so Admin edits propagate instantly.
 */
export function subscribeToAppAppearanceDefaults(
  callback: (defaults: Partial<AppAppearanceDefaults> | null) => void
): Unsubscribe {
  if (!db) {
    callback(null);
    return () => {};
  }
  try {
    return onSnapshot(
      doc(db, APP_SETTINGS_COLLECTION, DEFAULT_APPEARANCE_DOC_ID),
      (snap) => {
        if (!snap.exists()) {
          callback(null);
          return;
        }
        callback(snap.data() as Partial<AppAppearanceDefaults>);
      },
      (err) => {
        if (!isAuthTransitionFirestoreError(err)) {
          console.warn('[Firestore Settings] Subscribe default appearance warning:', err);
        }
      }
    );
  } catch {
    callback(null);
    return () => {};
  }
}

export async function saveAppAppearanceDefaultsToFirestore(
  defaults: AppAppearanceDefaults,
  updatedBy?: string
): Promise<{ ok: boolean; defaults: AppAppearanceDefaults; error?: string }> {
  if (!db || !auth?.currentUser) {
    return {
      ok: false,
      defaults,
      error: 'Please sign in as Admin with Google before saving default app settings to Firebase.',
    };
  }
  const actor = String(updatedBy || auth.currentUser.email || auth.currentUser.uid).slice(0, 120);
  const nowIso = new Date().toISOString();
  const payload: AppAppearanceDefaults = {
    dpiScale: defaults.dpiScale,
    themeMode: defaults.themeMode,
    accentTheme: defaults.accentTheme,
    textStyle: defaults.textStyle,
    cardStyle: defaults.cardStyle,
    layoutDensity: defaults.layoutDensity,
    bottomNavStyle: defaults.bottomNavStyle,
    headerStyle: defaults.headerStyle,
    sidebarStyle: defaults.sidebarStyle,
    defaultStartTab: defaults.defaultStartTab,
    defaultMapView: defaults.defaultMapView,
    reducedMotion: Boolean(defaults.reducedMotion),
    tactileFeedback: Boolean(defaults.tactileFeedback),
    notifSoundEnabled: Boolean(defaults.notifSoundEnabled),
    updatedBy: actor,
    updatedAt: nowIso,
  };
  try {
    await setDoc(doc(db, APP_SETTINGS_COLLECTION, DEFAULT_APPEARANCE_DOC_ID), payload, {
      merge: true,
    });
    return { ok: true, defaults: payload };
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    const friendly = /permission|denied/i.test(raw)
      ? 'Only verified Admin accounts can update global app view & style settings in Firebase.'
      : raw;
    console.warn('[Firestore Settings] Save default appearance warning:', raw);
    return { ok: false, defaults: payload, error: friendly };
  }
}

// ============================================================================
// 6-DIGIT PIN HASHING (Web Crypto SHA-256 — NEVER stores plaintext PIN)
// ============================================================================

export {
  generatePinSalt,
  hashUserPin,
  isValidSixDigitPin,
  verifyUserPin,
} from '../utils/securityPin';

// ============================================================================
// REALTIME DATABASE LIVE SYNC SIGNALS (Graceful no-op when RTDB URL unset)
// ============================================================================

export type RealtimeEventChannel =
  | 'users'
  | 'kyc'
  | 'payments'
  | 'transactions'
  | 'notifications'
  | 'settings'
  | 'drive_media'
  | 'jobs'
  | 'admins';

export interface RealtimeSyncEvent {
  action: string;
  uid?: string;
  email?: string;
  targetId?: string;
  verificationStatus?: string;
  status?: string;
  at?: number;
}

export async function publishRealtimeEvent(
  channel: RealtimeEventChannel,
  payload: Omit<RealtimeSyncEvent, 'at'>
): Promise<boolean> {
  if (!rtdb) return false;
  try {
    await dbSet(dbRef(rtdb, `live_events/${channel}`), {
      ...payload,
      at: rtdbServerTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

export function subscribeRealtimeEvents(
  channel: RealtimeEventChannel,
  callback: (event: RealtimeSyncEvent) => void
): Unsubscribe {
  if (!rtdb) return () => {};
  try {
    const r = dbRef(rtdb, `live_events/${channel}`);
    return onValue(
      r,
      (snap) => {
        const val = snap.val();
        if (val && typeof val === 'object') {
          callback(val as RealtimeSyncEvent);
        }
      },
      () => {}
    );
  } catch {
    return () => {};
  }
}

// ============================================================================
// ADMIN REAL-TIME FIRESTORE USERS & KYC MANAGEMENT
// ============================================================================

export function subscribeToFirestoreAdminUsers(
  isAdmin: boolean,
  callback: (users: PrivateUser[]) => void
): Unsubscribe {
  if (!db || !auth || !isAdmin) {
    callback([]);
    return () => {};
  }
  let unsubSnap: Unsubscribe | null = null;
  const cleanupSnap = () => {
    if (unsubSnap) {
      unsubSnap();
      unsubSnap = null;
    }
  };
  const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
    cleanupSnap();
    if (!fbUser || !db || !isAdmin) {
      callback([]);
      return;
    }
    try {
      const q = query(collection(db, 'users'), limit(500));
      unsubSnap = onSnapshot(
        q,
        (snap) => {
          const list: PrivateUser[] = snap.docs.map((d) => {
            const raw = d.data() as Record<string, unknown>;
            const updatedMs = extractMillis(raw.updatedAt);
            const lastLoginMs = extractMillis(raw.lastLoginAt);
            return {
              ...(raw as unknown as PrivateUser),
              uid: d.id,
              email: typeof raw.email === 'string' ? raw.email : '',
              role: raw.role === 'admin' ? 'admin' : 'user',
              verificationStatus: (raw.verificationStatus as VerificationStatus) || 'unverified',
              accountStatus: raw.accountStatus === 'suspended' ? 'suspended' : 'active',
              updatedAt: updatedMs > 0 ? new Date(updatedMs).toISOString() : undefined,
              lastLoginAt: lastLoginMs > 0 ? new Date(lastLoginMs).toISOString() : undefined,
            };
          });
          callback(list);
        },
        (err) => {
          if (!isAuthTransitionFirestoreError(err)) {
            console.warn('[Firestore Admin Users] Listener warning:', err);
          }
          callback([]);
        }
      );
    } catch (err) {
      console.warn('[Firestore Admin Users] Subscribe error:', err);
      callback([]);
    }
  });
  return () => {
    unsubAuth();
    cleanupSnap();
  };
}

export async function adminUpdateUserVerificationInFirestore(params: {
  targetUid: string;
  status: VerificationStatus;
  note?: string;
  kycDocuments?: KycDocumentItem[];
}): Promise<boolean> {
  if (!db || !auth?.currentUser || !params.targetUid) return false;
  try {
    const cleanNote = String(params.note || '').slice(0, 300);
    const patch: Record<string, unknown> = {
      verificationStatus: params.status,
      verificationNote: cleanNote,
      aadhaarLocked: params.status === 'verified',
      updatedAt: serverTimestamp(),
    };
    if (Array.isArray(params.kycDocuments) && params.kycDocuments.length > 0) {
      patch.kycDocuments = params.kycDocuments.slice(0, 10);
    }
    await Promise.all([
      updateDoc(doc(db, 'users', params.targetUid), patch),
      updateDoc(doc(db, 'users_public', params.targetUid), {
        verificationStatus: params.status,
        updatedAt: serverTimestamp(),
      }).catch(() => {}),
    ]);
    void publishRealtimeEvent('kyc', {
      action: `kyc_${params.status}`,
      uid: params.targetUid,
      verificationStatus: params.status,
    });
    return true;
  } catch (err) {
    console.warn('[Firestore Admin KYC] Update failed:', err);
    return false;
  }
}

export async function adminToggleSuspendUserInFirestore(
  targetUid: string,
  suspended: boolean
): Promise<boolean> {
  if (!db || !auth?.currentUser || !targetUid) return false;
  const accountStatus = suspended ? 'suspended' : 'active';
  try {
    await Promise.all([
      updateDoc(doc(db, 'users', targetUid), { accountStatus, updatedAt: serverTimestamp() }),
      updateDoc(doc(db, 'users_public', targetUid), { accountStatus, updatedAt: serverTimestamp() }).catch(() => {}),
    ]);
    void publishRealtimeEvent('users', { action: 'suspend_toggled', uid: targetUid, status: accountStatus });
    return true;
  } catch (err) {
    console.warn('[Firestore Admin Suspend] Update failed:', err);
    return false;
  }
}

export async function adminDeleteUserKycInFirestore(targetUid: string): Promise<boolean> {
  if (!db || !auth?.currentUser || !targetUid) return false;
  try {
    await Promise.all([
      updateDoc(doc(db, 'users', targetUid), {
        idType: 'none',
        idLastFour: '',
        aadhaarMasked: '',
        aadhaarFrontFileId: '',
        aadhaarFrontUrl: '',
        aadhaarBackFileId: '',
        aadhaarBackUrl: '',
        kycDocuments: [],
        aadhaarLocked: false,
        verificationStatus: 'unverified',
        verificationNote: 'KYC cleared by Admin',
        updatedAt: serverTimestamp(),
      }),
      updateDoc(doc(db, 'users_public', targetUid), {
        verificationStatus: 'unverified',
        updatedAt: serverTimestamp(),
      }).catch(() => {}),
    ]);
    void publishRealtimeEvent('kyc', { action: 'kyc_deleted', uid: targetUid, verificationStatus: 'unverified' });
    return true;
  } catch (err) {
    console.warn('[Firestore Admin KYC Delete] Failed:', err);
    return false;
  }
}

// ============================================================================
// FIRESTORE PAYMENT VERIFICATION REQUESTS (Real-time User -> Admin)
// ============================================================================

export async function createFirestorePaymentRequest(
  req: PaymentVerificationRequest
): Promise<boolean> {
  if (!db || !auth?.currentUser || !req.id) return false;
  try {
    const safeId = normalizeFirestoreDocId(req.id, 'payreq');
    const safeReceipt = String(req.receiptImageUrl || '');
    const payload: Record<string, unknown> = {
      id: safeId,
      uid: auth.currentUser.uid,
      userName: String(req.userName || 'Member').slice(0, 100),
      userEmail: String(req.userEmail || auth.currentUser.email || '').slice(0, 160),
      purpose: String(req.purpose || 'wallet_topup').slice(0, 40),
      ...(req.planId ? { planId: String(req.planId).slice(0, 80) } : {}),
      ...(req.planName ? { planName: String(req.planName).slice(0, 100) } : {}),
      ...(typeof req.durationDays === 'number' ? { durationDays: req.durationDays } : {}),
      ...(typeof req.originalAmount === 'number' ? { originalAmount: req.originalAmount } : {}),
      ...(typeof req.discountAmount === 'number' ? { discountAmount: req.discountAmount } : {}),
      finalAmount: Math.max(1, Number(req.finalAmount) || 1),
      ...(req.couponCodeUsed ? { couponCodeUsed: String(req.couponCodeUsed).slice(0, 32) } : {}),
      ...(req.referralCodeUsed ? { referralCodeUsed: String(req.referralCodeUsed).slice(0, 32) } : {}),
      adminUpiId: String(req.adminUpiId || '').slice(0, 120),
      ...(req.userUpiId ? { userUpiId: String(req.userUpiId).slice(0, 120) } : {}),
      utrNumber: String(req.utrNumber || '').slice(0, 80),
      receiptImageUrl: safeReceipt.length <= 88000 ? safeReceipt : safeReceipt.startsWith('data:') ? '' : safeReceipt.slice(0, 500),
      status: 'pending',
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'payment_requests', safeId), payload);
    void publishRealtimeEvent('payments', { action: 'payment_request_created', targetId: safeId, uid: auth.currentUser.uid });
    return true;
  } catch (err) {
    console.warn('[Firestore PaymentRequest] Create failed:', err);
    return false;
  }
}

export function subscribeToFirestorePaymentRequests(
  uid: string | null,
  isAdmin: boolean,
  callback: (requests: PaymentVerificationRequest[]) => void
): Unsubscribe {
  if (!db || !auth || !uid) {
    callback([]);
    return () => {};
  }
  try {
    const q = isAdmin
      ? query(collection(db, 'payment_requests'), limit(200))
      : query(collection(db, 'payment_requests'), where('uid', '==', uid), limit(100));
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const raw = d.data() as Record<string, unknown>;
            const createdMs = extractMillis(raw.createdAt);
            const reviewedMs = extractMillis(raw.reviewedAt);
            return {
              ...(raw as unknown as PaymentVerificationRequest),
              id: d.id,
              createdAt: createdMs > 0 ? new Date(createdMs).toISOString() : new Date().toISOString(),
              reviewedAt: reviewedMs > 0 ? new Date(reviewedMs).toISOString() : undefined,
            };
          })
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        callback(list);
      },
      (err) => {
        if (!isAuthTransitionFirestoreError(err)) {
          console.warn('[Firestore PaymentRequest] Listener warning:', err);
        }
        callback([]);
      }
    );
  } catch {
    return () => {};
  }
}

export async function reviewFirestorePaymentRequest(
  reqId: string,
  status: 'approved' | 'rejected',
  adminNote?: string,
  knownReq?: Partial<PaymentVerificationRequest>
): Promise<boolean> {
  if (!db || !auth?.currentUser || !reqId) return false;
  try {
    const safeId = normalizeFirestoreDocId(reqId, 'payreq');
    let reqData: Partial<PaymentVerificationRequest> | undefined = knownReq;
    if (!reqData || !reqData.uid) {
      const snap = await getDoc(doc(db, 'payment_requests', safeId)).catch(() => null);
      if (snap?.exists()) {
        reqData = snap.data() as Partial<PaymentVerificationRequest>;
      }
    }

    await updateDoc(doc(db, 'payment_requests', safeId), {
      status,
      adminNote: String(adminNote || '').slice(0, 300),
      reviewedAt: serverTimestamp(),
    });

    // Ensure approved top-up, withdrawal, or subscription immediately records in Firestore /transactions
    if (status === 'approved' && reqData?.uid) {
      const targetUid = String(reqData.uid);
      const amount = Math.max(0, Number(reqData.finalAmount) || 0);
      const cleanUtr = String(reqData.utrNumber || '').trim();
      const refCode = cleanUtr
        ? `UTR-${cleanUtr.slice(-8).toUpperCase()}`
        : `REQ-${safeId.slice(-6).toUpperCase()}`;

      if (reqData.purpose === 'wallet_topup' && amount > 0) {
        await createFirestoreTransaction({
          id: normalizeFirestoreDocId(`tx_topup_${safeId}`, 'tx'),
          fromUid: 'upi_topup',
          toUid: targetUid,
          participantIds: [targetUid],
          type: 'deposit',
          method: 'upi',
          amount,
          status: 'completed',
          reference: refCode,
          label: cleanUtr
            ? `UPI Wallet Top-Up Approved (UTR: ${cleanUtr})`
            : 'UPI Wallet Top-Up Approved',
        });
      } else if (reqData.purpose === 'withdrawal_request' && amount > 0) {
        await createFirestoreTransaction({
          id: normalizeFirestoreDocId(`tx_wdr_${safeId}`, 'tx'),
          fromUid: targetUid,
          toUid: 'bank_upi_payout',
          participantIds: [targetUid],
          type: 'admin_payout',
          method: 'upi',
          amount,
          status: 'completed',
          reference: refCode,
          label: `Wallet withdrawal settled to ${reqData.userUpiId || 'UPI'} (${refCode})`,
        });
      } else if (reqData.purpose === 'subscription') {
        if (amount > 0) {
          await createFirestoreTransaction({
            id: normalizeFirestoreDocId(`tx_sub_${safeId}`, 'tx'),
            fromUid: targetUid,
            toUid: 'platform_subscription',
            participantIds: [targetUid],
            type: 'subscription_payment',
            method: 'upi',
            amount,
            status: 'completed',
            reference: refCode,
            label: `${reqData.planName || 'Pro Plan'} Activated (${refCode})`,
          });
        }
        const durationDays = Math.max(1, Number(reqData.durationDays) || 30);
        const now = new Date();
        const expires = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);
        await updateDoc(doc(db, 'users_public', normalizeFirestoreDocId(targetUid, 'usr')), {
          subscriptionPlanId: reqData.planId || 'pro_plan',
          subscriptionPlanName: reqData.planName || 'Pro Plan',
          subscriptionStatus: 'active',
          subscriptionStartsAt: now.toISOString(),
          subscriptionExpiresAt: expires.toISOString(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    }

    void publishRealtimeEvent('payments', {
      action: `payment_${status}`,
      targetId: safeId,
      uid: reqData?.uid ? String(reqData.uid) : undefined,
      status,
    });
    return true;
  } catch (err) {
    console.warn('[Firestore PaymentRequest] Review failed:', err);
    return false;
  }
}

export async function deleteFirestorePaymentRequest(reqId: string): Promise<boolean> {
  if (!db || !auth?.currentUser || !reqId) return false;
  try {
    await deleteDoc(doc(db, 'payment_requests', normalizeFirestoreDocId(reqId, 'payreq')));
    void publishRealtimeEvent('payments', { action: 'payment_deleted', targetId: reqId });
    return true;
  } catch {
    return false;
  }
}

// ============================================================================
// GOOGLE DRIVE MEDIA INDEX MIRRORED IN FIRESTORE
// ============================================================================

const PUBLIC_DRIVE_CATEGORIES = new Set<string>([
  'shop_photo',
  'profile_photo',
  'banner',
  'work_sample',
  'work_proof',
  'qualification_doc',
]);

export async function syncDriveMediaRecordToFirestore(file: DriveStoredFile): Promise<boolean> {
  if (!db || !auth?.currentUser || !file?.id) return false;
  try {
    const safeId = normalizeFirestoreDocId(file.id, 'drv');
    const rawThumb = String(file.thumbnailLink || '');
    const safeThumb =
      rawThumb.length <= 88000 ? rawThumb : rawThumb.startsWith('data:') ? '' : rawThumb.slice(0, 500);
    const isPublic = PUBLIC_DRIVE_CATEGORIES.has(String(file.category || ''));
    await setDoc(
      doc(db, 'drive_media', safeId),
      {
        id: safeId,
        ownerUid: String(file.ownerUid || auth.currentUser.uid).slice(0, 128),
        category: String(file.category || 'other').slice(0, 48),
        name: String(file.name || 'image').slice(0, 160),
        mimeType: String(file.mimeType || 'image/jpeg').slice(0, 80),
        size: String(file.size || '0').slice(0, 32),
        folderId: String(file.folderId || '').slice(0, 160),
        folderName: String(file.folderName || '').slice(0, 120),
        webViewLink: String(file.webViewLink || '').slice(0, 500),
        thumbnailLink: safeThumb,
        isPublic,
        createdTime: String(file.createdTime || new Date().toISOString()).slice(0, 48),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    void publishRealtimeEvent('drive_media', { action: 'media_synced', targetId: safeId, uid: auth.currentUser.uid });
    return true;
  } catch (err) {
    console.warn('[Firestore DriveMedia] Sync warning:', err);
    return false;
  }
}

export async function deleteDriveMediaRecordFromFirestore(fileId: string): Promise<boolean> {
  if (!db || !auth?.currentUser || !fileId) return false;
  try {
    await deleteDoc(doc(db, 'drive_media', normalizeFirestoreDocId(fileId, 'drv')));
    void publishRealtimeEvent('drive_media', { action: 'media_deleted', targetId: fileId, uid: auth.currentUser.uid });
    return true;
  } catch {
    return false;
  }
}

export function subscribeToFirestoreDriveMedia(
  uid: string | null,
  isAdmin: boolean,
  callback: (files: DriveStoredFile[]) => void
): Unsubscribe {
  if (!db || !auth || !uid) {
    callback([]);
    return () => {};
  }
  try {
    const q = isAdmin
      ? query(collection(db, 'drive_media'), limit(300))
      : query(collection(db, 'drive_media'), where('ownerUid', '==', uid), limit(150));
    return onSnapshot(
      q,
      (snap) => {
        const list: DriveStoredFile[] = snap.docs.map((d) => {
          const raw = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            ownerUid: String(raw.ownerUid || ''),
            category: (raw.category || 'other') as DriveStoredFile['category'],
            name: String(raw.name || ''),
            mimeType: String(raw.mimeType || 'image/jpeg'),
            size: String(raw.size || '0'),
            folderId: raw.folderId ? String(raw.folderId) : undefined,
            folderName: raw.folderName ? String(raw.folderName) : undefined,
            webViewLink: raw.webViewLink ? String(raw.webViewLink) : undefined,
            thumbnailLink: raw.thumbnailLink ? String(raw.thumbnailLink) : undefined,
            createdTime: String(raw.createdTime || new Date().toISOString()),
          };
        });
        callback(list);
      },
      () => callback([])
    );
  } catch {
    return () => {};
  }
}

// ============================================================================
// PRIME ADMIN & CO-ADMIN REGISTRY (`/admins` + `/admin_emails`)
// ============================================================================

export async function resolveFirestoreAdminAccess(
  uid?: string | null,
  email?: string | null
): Promise<{ isAdmin: boolean; isPrimeAdmin: boolean }> {
  const normEmail = normalizeAdminEmail(email || auth?.currentUser?.email);
  if (isPrimeAdminAddress(normEmail)) {
    return { isAdmin: true, isPrimeAdmin: true };
  }
  if (!db || !auth?.currentUser || !uid) {
    return { isAdmin: false, isPrimeAdmin: false };
  }
  try {
    const emailKey = normEmail ? emailToAdminInviteDocId(normEmail) : '';
    const [adminDocSnap, inviteSnap] = await Promise.all([
      getDoc(doc(db, 'admins', normalizeFirestoreDocId(uid, 'adm'))).catch(() => null),
      emailKey
        ? getDoc(doc(db, 'admin_emails', emailKey)).catch(() => null)
        : Promise.resolve(null),
    ]);
    const adminActive = Boolean(
      adminDocSnap?.exists() &&
        String((adminDocSnap.data() as Record<string, unknown>)?.status || 'active') === 'active'
    );
    const inviteActive = Boolean(
      inviteSnap?.exists() &&
        String((inviteSnap.data() as Record<string, unknown>)?.status || 'active') === 'active'
    );
    return { isAdmin: adminActive || inviteActive, isPrimeAdmin: false };
  } catch {
    return { isAdmin: false, isPrimeAdmin: false };
  }
}

export async function listFirestoreCoAdmins(): Promise<RegisteredAdmin[]> {
  const primeEmail = getEffectivePrimeAdminEmail();
  const byEmail = new Map<string, RegisteredAdmin>();
  const ensurePrimeEntry = () => {
    if (!primeEmail || byEmail.has(primeEmail)) return;
    byEmail.set(primeEmail, {
      id: 'adm_bootstrap',
      uid: 'bootstrap_admin',
      displayName: 'Primary Super Admin',
      email: primeEmail,
      phone: '',
      designation: 'Primary Super Admin',
      city: 'Betul, Madhya Pradesh',
      address: '',
      notes: 'Default Prime Super Admin',
      status: 'active',
      isBootstrap: true,
      addedBy: 'system',
    });
  };

  if (!db || !auth?.currentUser) {
    ensurePrimeEntry();
    return Array.from(byEmail.values());
  }

  try {
    const [adminsSnap, invitesSnap] = await Promise.all([
      getDocs(query(collection(db, 'admins'), limit(100))).catch(() => null),
      getDocs(query(collection(db, 'admin_emails'), limit(100))).catch(() => null),
    ]);

    const pushRow = (raw: Record<string, unknown>, fallbackId: string) => {
      const em = normalizeAdminEmail(String(raw.email || ''));
      if (!em) return;
      const isPrime = isPrimeAdminAddress(em);
      const status = (['active', 'suspended', 'revoked'].includes(String(raw.status || 'active'))
        ? String(raw.status || 'active')
        : 'active') as AdminStatus;
      const candidate: RegisteredAdmin = {
        id: String(raw.id || fallbackId),
        uid: String(raw.uid || ''),
        displayName: String(raw.displayName || em.split('@')[0] || 'Admin'),
        email: em,
        phone: String(raw.phone || ''),
        designation: String(raw.designation || (isPrime ? 'Primary Super Admin' : 'Co-Admin')),
        city: String(raw.city || ''),
        address: String(raw.address || ''),
        notes: String(raw.notes || ''),
        status: isPrime ? 'active' : status,
        isBootstrap: isPrime || Boolean(raw.isBootstrap),
        addedBy: String(raw.addedBy || ''),
        createdAt:
          typeof raw.createdAt === 'string'
            ? raw.createdAt
            : extractMillis(raw.createdAt)
              ? new Date(extractMillis(raw.createdAt)).toISOString()
              : undefined,
        updatedAt:
          typeof raw.updatedAt === 'string'
            ? raw.updatedAt
            : extractMillis(raw.updatedAt)
              ? new Date(extractMillis(raw.updatedAt)).toISOString()
              : undefined,
      };
      const prev = byEmail.get(em);
      if (!prev || (candidate.uid && !prev.uid)) {
        byEmail.set(em, { ...(prev || {}), ...candidate });
      }
    };

    invitesSnap?.docs.forEach((d) => pushRow(d.data() as Record<string, unknown>, d.id));
    adminsSnap?.docs.forEach((d) => pushRow(d.data() as Record<string, unknown>, d.id));
  } catch (err) {
    console.warn('[Firestore CoAdmins] List warning:', err);
  }

  ensurePrimeEntry();
  return Array.from(byEmail.values()).sort((a, b) => {
    if (Boolean(a.isBootstrap) !== Boolean(b.isBootstrap)) return a.isBootstrap ? -1 : 1;
    return a.displayName.localeCompare(b.displayName);
  });
}

export async function registerCoAdminInFirestore(params: {
  uid?: string;
  email: string;
  displayName: string;
  phone?: string;
  designation?: string;
  city?: string;
  address?: string;
  notes?: string;
  addedBy?: string;
}): Promise<RegisteredAdmin | null> {
  if (!db || !auth?.currentUser) return null;
  const email = normalizeAdminEmail(params.email);
  const emailKey = emailToAdminInviteDocId(email);
  if (!email || !emailKey) {
    throw new Error('Enter a valid email address for the Co-Admin.');
  }
  const nowIso = new Date().toISOString();
  const displayName = String(params.displayName || email.split('@')[0] || 'Co-Admin')
    .trim()
    .slice(0, 80);

  let targetUid = params.uid ? normalizeFirestoreDocId(params.uid, 'usr') : '';
  if (!targetUid) {
    try {
      const pubSnap = await getDocs(
        query(collection(db, 'users_public'), where('email', '==', email), limit(1))
      );
      if (!pubSnap.empty) {
        targetUid = pubSnap.docs[0].id;
      }
    } catch {
      // Optional lookup
    }
  }

  const adminDocId = targetUid || emailKey;
  const addedBy = String(params.addedBy || auth.currentUser.email || 'prime_admin').slice(0, 160);
  const phone = String(params.phone || '').trim().slice(0, 32);
  const designation = String(params.designation || 'Co-Admin').trim().slice(0, 80);
  const city = String(params.city || 'Betul, Madhya Pradesh').trim().slice(0, 120);
  const address = String(params.address || '').trim().slice(0, 240);
  const notes = String(params.notes || '').trim().slice(0, 300);

  const invitePayload: Record<string, unknown> = {
    emailKey,
    email,
    ...(targetUid ? { uid: targetUid } : {}),
    displayName,
    phone,
    designation,
    city,
    address,
    notes,
    status: 'active',
    addedBy,
    updatedAt: nowIso,
  };

  const registryPayload: Record<string, unknown> = {
    id: adminDocId,
    ...(targetUid ? { uid: targetUid } : {}),
    displayName,
    email,
    phone,
    designation,
    city,
    address,
    notes,
    status: 'active',
    isBootstrap: isPrimeAdminAddress(email),
    addedBy,
    updatedAt: nowIso,
  };

  try {
    await Promise.all([
      setDoc(doc(db, 'admin_emails', emailKey), { ...invitePayload, createdAt: nowIso }, { merge: true }),
      setDoc(doc(db, 'admins', adminDocId), { ...registryPayload, createdAt: nowIso }, { merge: true }),
    ]);

    if (targetUid) {
      await Promise.all([
        updateDoc(doc(db, 'users', targetUid), {
          role: 'admin',
          verificationStatus: 'verified',
          updatedAt: serverTimestamp(),
        }).catch(() => {}),
        updateDoc(doc(db, 'users_public', targetUid), {
          role: 'admin',
          verificationStatus: 'verified',
          updatedAt: serverTimestamp(),
        }).catch(() => {}),
      ]);
    }
    void publishRealtimeEvent('admins', { action: 'co_admin_registered', email, uid: targetUid });
    return {
      id: adminDocId,
      uid: targetUid,
      displayName,
      email,
      phone,
      designation,
      city,
      address,
      notes,
      status: 'active',
      isBootstrap: isPrimeAdminAddress(email),
      addedBy,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    console.warn('[Firestore CoAdmins] Register warning:', err);
    return null;
  }
}

export async function updateCoAdminStatusInFirestore(params: {
  id?: string;
  uid?: string;
  email: string;
  status: AdminStatus;
}): Promise<boolean> {
  const firestore = db;
  if (!firestore || !auth?.currentUser) return false;
  const email = normalizeAdminEmail(params.email);
  if (!email) return false;
  if (isPrimeAdminAddress(email) && params.status !== 'active') {
    throw new Error('Prime Super Admin cannot be suspended or revoked.');
  }
  const emailKey = emailToAdminInviteDocId(email);
  const nowIso = new Date().toISOString();
  const nextRole = params.status === 'active' ? 'admin' : 'user';
  try {
    const ops: Promise<unknown>[] = [
      setDoc(
        doc(firestore, 'admin_emails', emailKey),
        {
          emailKey,
          email,
          displayName: email.split('@')[0] || 'Admin',
          status: params.status,
          updatedAt: nowIso,
        },
        { merge: true }
      ).catch(() => {}),
    ];

    const docIds = new Set<string>();
    if (params.id && !params.id.startsWith('adm_bootstrap')) {
      docIds.add(normalizeFirestoreDocId(params.id, 'adm'));
    }
    if (params.uid) {
      docIds.add(normalizeFirestoreDocId(params.uid, 'adm'));
    }
    docIds.forEach((docId) => {
      ops.push(
        updateDoc(doc(firestore, 'admins', docId), {
          status: params.status,
          updatedAt: nowIso,
        }).catch(() => {})
      );
    });

    if (params.uid) {
      const targetUid = normalizeFirestoreDocId(params.uid, 'usr');
      ops.push(
        updateDoc(doc(firestore, 'users', targetUid), {
          role: nextRole,
          updatedAt: serverTimestamp(),
        }).catch(() => {}),
        updateDoc(doc(firestore, 'users_public', targetUid), {
          role: nextRole,
          updatedAt: serverTimestamp(),
        }).catch(() => {})
      );
    }

    await Promise.all(ops);
    void publishRealtimeEvent('admins', { action: 'co_admin_status', email, status: params.status });
    return true;
  } catch (err) {
    console.warn('[Firestore CoAdmins] Status update warning:', err);
    return false;
  }
}

// ============================================================================
// REAL-TIME FIRESTORE TRANSACTIONS LEDGER (`/transactions`)
// ============================================================================

export async function createFirestoreTransaction(tx: Transaction): Promise<boolean> {
  if (!db || !auth?.currentUser || !tx?.id) return false;
  try {
    const safeId = normalizeFirestoreDocId(tx.id, 'tx');
    const fromUid = String(tx.fromUid || auth.currentUser.uid).slice(0, 128);
    const toUid = String(tx.toUid || auth.currentUser.uid).slice(0, 128);
    const participantIds = Array.from(
      new Set([
        ...(Array.isArray(tx.participantIds) ? tx.participantIds.map(String) : []),
        fromUid,
        toUid,
      ].filter((id) => Boolean(id) && id.length <= 128))
    ).slice(0, 6);

    const payload: Record<string, unknown> = {
      id: safeId,
      fromUid,
      toUid,
      participantIds: participantIds.length > 0 ? participantIds : [auth.currentUser.uid],
      ...(tx.jobId ? { jobId: String(tx.jobId).slice(0, 128) } : {}),
      type: String(tx.type || 'deposit'),
      method: tx.method === 'upi' || tx.method === 'card' || tx.method === 'wallet' ? tx.method : 'wallet',
      amount: Math.max(0, Math.min(1000000, Math.round((Number(tx.amount) || 0) * 100) / 100)),
      status:
        tx.status === 'held' || tx.status === 'disputed' || tx.status === 'refunded'
          ? tx.status
          : 'completed',
      reference: String(tx.reference || '').slice(0, 120),
      label: String(tx.label || '').slice(0, 240),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'transactions', safeId), payload, { merge: true });
    void publishRealtimeEvent('transactions', {
      action: 'transaction_created',
      targetId: safeId,
      uid: toUid,
    });
    return true;
  } catch (err) {
    console.warn('[Firestore Transactions] Create failed:', err);
    return false;
  }
}

export function subscribeToFirestoreTransactions(
  uid: string | null,
  isAdmin: boolean,
  callback: (txs: Transaction[]) => void
): Unsubscribe {
  if (!db || !auth || !uid) {
    callback([]);
    return () => {};
  }

  let unsubSnap: Unsubscribe | null = null;
  const cleanup = () => {
    if (unsubSnap) {
      unsubSnap();
      unsubSnap = null;
    }
  };

  const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
    cleanup();
    if (!fbUser || !db || fbUser.uid !== uid) {
      callback([]);
      return;
    }
    try {
      const q = isAdmin
        ? query(collection(db, 'transactions'), limit(500))
        : query(
            collection(db, 'transactions'),
            where('participantIds', 'array-contains', uid),
            limit(300)
          );
      unsubSnap = onSnapshot(
        q,
        (snap) => {
          const list: Transaction[] = snap.docs
            .map((d) => {
              const raw = d.data() as Record<string, unknown>;
              const createdMs = extractMillis(raw.createdAt);
              const updatedMs = extractMillis(raw.updatedAt);
              return {
                id: d.id,
                fromUid: String(raw.fromUid || ''),
                toUid: String(raw.toUid || ''),
                participantIds: Array.isArray(raw.participantIds)
                  ? raw.participantIds.map(String)
                  : [String(raw.fromUid || ''), String(raw.toUid || '')].filter(Boolean),
                jobId: typeof raw.jobId === 'string' ? raw.jobId : undefined,
                type: (raw.type || 'deposit') as Transaction['type'],
                method: (raw.method || 'wallet') as Transaction['method'],
                amount: Number(raw.amount) || 0,
                status: (raw.status || 'completed') as Transaction['status'],
                reference: String(raw.reference || ''),
                label: String(raw.label || ''),
                createdAt: createdMs > 0 ? new Date(createdMs).toISOString() : undefined,
                updatedAt: updatedMs > 0 ? new Date(updatedMs).toISOString() : undefined,
              };
            })
            .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
          callback(list);
        },
        (err) => {
          if (!isAuthTransitionFirestoreError(err)) {
            console.warn('[Firestore Transactions] Listener warning:', err);
          }
          callback([]);
        }
      );
    } catch {
      callback([]);
    }
  });

  return () => {
    unsubAuth();
    cleanup();
  };
}

// ============================================================================
// GLOBAL COMMERCE & JOB FEE TOGGLE SETTINGS (`app_settings/commerce_config`)
// ============================================================================

export const COMMERCE_CONFIG_DOC_ID = 'commerce_config';

export async function saveCommerceConfigToFirestore(
  config: PlatformCommerceConfig,
  updatedBy?: string
): Promise<{ ok: boolean; error?: string }> {
  if (!db || !auth?.currentUser) {
    return {
      ok: false,
      error: 'Please sign in as Admin with Google before saving fee & commerce settings.',
    };
  }
  const actor = String(updatedBy || auth.currentUser.email || auth.currentUser.uid).slice(0, 120);
  const nowIso = new Date().toISOString();
  const payload = {
    enableJobFees: config.enableJobFees !== false,
    jobAcceptanceFeePercent: Number(config.jobAcceptanceFeePercent) || 0,
    adminUpiId: String(config.adminUpiId || '').slice(0, 120),
    adminUpiPayeeName: String(config.adminUpiPayeeName || '').slice(0, 120),
    referralCommissionPercent: Number(config.referralCommissionPercent) || 0,
    referralL2Percent: Number(config.referralL2Percent) || 0,
    referralL3Percent: Number(config.referralL3Percent) || 0,
    referredUserBonusPercent: Number(config.referredUserBonusPercent) || 0,
    controllerCoupon: config.controllerCoupon,
    subscriptionPlans: config.subscriptionPlans,
    ...(config.subscriptionControl ? { subscriptionControl: config.subscriptionControl } : {}),
    updatedBy: actor,
    updatedAt: nowIso,
  };
  try {
    await setDoc(doc(db, APP_SETTINGS_COLLECTION, COMMERCE_CONFIG_DOC_ID), payload, {
      merge: true,
    });
    void publishRealtimeEvent('settings', {
      action: 'commerce_config_updated',
      uid: auth.currentUser.uid,
    });
    return { ok: true };
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    console.warn('[Firestore CommerceConfig] Save warning:', raw);
    return { ok: false, error: raw };
  }
}

export function subscribeToCommerceConfigFromFirestore(
  callback: (cfg: Partial<PlatformCommerceConfig> | null) => void
): Unsubscribe {
  if (!db) {
    callback(null);
    return () => {};
  }
  try {
    return onSnapshot(
      doc(db, APP_SETTINGS_COLLECTION, COMMERCE_CONFIG_DOC_ID),
      (snap) => {
        if (!snap.exists()) {
          callback(null);
          return;
        }
        callback(snap.data() as Partial<PlatformCommerceConfig>);
      },
      (err) => {
        if (!isAuthTransitionFirestoreError(err)) {
          console.warn('[Firestore CommerceConfig] Listener warning:', err);
        }
      }
    );
  } catch {
    callback(null);
    return () => {};
  }
}

// ============================================================================
// ADMIN STORAGE ANALYTICS, 1-YEAR INACTIVE CLEANUP & PRE-LAUNCH HYPER RESET
// ============================================================================

export async function fetchFirestoreStorageStats(): Promise<
  Record<string, { count: number; textBytes: number; mediaBytes: number; mediaCount: number }>
> {
  const result: Record<
    string,
    { count: number; textBytes: number; mediaBytes: number; mediaCount: number }
  > = {};
  if (!db || !auth?.currentUser) return result;

  const collectionsToMeasure = [
    'users',
    'users_public',
    'jobs',
    'applications',
    'transactions',
    'payment_requests',
    'wallet_payments',
    'drive_media',
    'job_chats',
    'notifications',
    'reviews',
  ];

  await Promise.all(
    collectionsToMeasure.map(async (colName) => {
      try {
        const snap = await getDocs(query(collection(db!, colName), limit(500)));
        let textBytes = 0;
        let mediaBytes = 0;
        let mediaCount = 0;
        snap.docs.forEach((d) => {
          const data = d.data() as Record<string, unknown>;
          const clone: Record<string, unknown> = { ...data };
          const mediaFields = ['avatarUrl', 'aadhaarFrontUrl', 'aadhaarBackUrl', 'receiptImageUrl', 'thumbnailLink'];
          for (const key of mediaFields) {
            const val = clone[key];
            if (typeof val === 'string' && val.trim().length > 0) {
              mediaCount += 1;
              mediaBytes += estimateUtf8Bytes(val);
              delete clone[key];
            }
          }
          if (Array.isArray(clone.workPhotos)) {
            mediaCount += clone.workPhotos.length;
            mediaBytes += estimateUtf8Bytes(clone.workPhotos);
            delete clone.workPhotos;
          }
          if (Array.isArray(clone.kycDocuments)) {
            mediaCount += clone.kycDocuments.length;
            mediaBytes += estimateUtf8Bytes(clone.kycDocuments);
            delete clone.kycDocuments;
          }
          textBytes += estimateUtf8Bytes(clone);
        });
        result[colName] = {
          count: snap.size,
          textBytes,
          mediaBytes,
          mediaCount,
        };
      } catch {
        // Skip restricted or empty collections gracefully
      }
    })
  );

  return result;
}

export async function cleanupOneYearInactiveUsersInFirestore(
  inactiveUids: string[],
  protectedUids: string[] = [],
  protectedEmails: string[] = []
): Promise<{ deletedUsers: number; deletedRelatedDocs: number; errors: string[] }> {
  const firestore = db;
  if (!firestore || !auth?.currentUser || inactiveUids.length === 0) {
    return { deletedUsers: 0, deletedRelatedDocs: 0, errors: [] };
  }
  const safeProtectedUids = new Set(protectedUids.filter(Boolean));
  const safeProtectedEmails = new Set(
    [getEffectivePrimeAdminEmail(), ...protectedEmails].map((e) => e.toLowerCase()).filter(Boolean)
  );
  const errors: string[] = [];
  let deletedUsers = 0;
  let deletedRelatedDocs = 0;

  for (const rawUid of inactiveUids) {
    const uid = String(rawUid || '').trim();
    if (!uid || safeProtectedUids.has(uid)) continue;
    try {
      const privSnap = await getDoc(doc(firestore, 'users', uid)).catch(() => null);
      if (privSnap?.exists()) {
        const data = privSnap.data() as Record<string, unknown>;
        const em = String(data.email || '').trim().toLowerCase();
        if (
          data.role === 'admin' ||
          safeProtectedEmails.has(em) ||
          isAdminProtectedAccount(
            { uid, email: em, role: String(data.role || '') },
            Array.from(safeProtectedEmails),
            Array.from(safeProtectedUids)
          )
        ) {
          continue;
        }
      }

      // 1. Delete user profile, public profile, member status, push subscription FIRST
      await Promise.allSettled([
        deleteDoc(doc(firestore, 'users', uid)),
        deleteDoc(doc(firestore, 'users_public', uid)),
        deleteDoc(doc(firestore, 'member_statuses', uid)),
        deleteDoc(doc(firestore, 'push_subscriptions', uid)),
      ]);
      deletedUsers += 1;

      // 2. Delete inactive user's stale media, notification, and pending popup docs
      const [mediaSnap, notifSnap, popupSnap] = await Promise.all([
        getDocs(query(collection(firestore, 'drive_media'), where('ownerUid', '==', uid), limit(100))).catch(() => null),
        getDocs(query(collection(firestore, 'notifications'), where('userId', '==', uid), limit(100))).catch(() => null),
        getDocs(query(collection(firestore, 'delivery_popups'), where('recipientUid', '==', uid), limit(100))).catch(() => null),
      ]);
      const relatedDeletes: Promise<unknown>[] = [];
      mediaSnap?.docs.forEach((d) => relatedDeletes.push(deleteDoc(d.ref)));
      notifSnap?.docs.forEach((d) => relatedDeletes.push(deleteDoc(d.ref)));
      popupSnap?.docs.forEach((d) => relatedDeletes.push(deleteDoc(d.ref)));
      if (relatedDeletes.length > 0) {
        const res = await Promise.allSettled(relatedDeletes);
        deletedRelatedDocs += res.filter((r) => r.status === 'fulfilled').length;
      }

      if (rtdb) {
        void dbRemove(dbRef(rtdb, `status/${sanitizeRtdbKey(uid)}`)).catch(() => {});
      }
    } catch (err) {
      errors.push(`${uid}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  void publishRealtimeEvent('users', { action: 'inactive_1y_cleanup', uid: auth.currentUser.uid });
  return { deletedUsers, deletedRelatedDocs, errors };
}

/**
 * Admin Hyper Reset (Pre-Launch Clean Wipe):
 * Deletes all test/marketplace user accounts & operational collections in Firebase,
 * while strictly preserving ONLY Admin records (`/admins`, `/admin_emails`, Admin rows in `/users` & `/users_public`),
 * and `/app_settings` (global app styles, defaults, & fee switches).
 */
export async function hyperResetFirestoreAndRtdb(
  adminEmails: string[] = [],
  protectedAdminUids: string[] = []
): Promise<{ deletedDocs: number; rtdbCleared: boolean; errors: string[] }> {
  const firestore = db;
  if (!firestore || !auth?.currentUser) {
    return { deletedDocs: 0, rtdbCleared: false, errors: ['Firebase Admin session required.'] };
  }

  const protectedEmailsSet = new Set(
    [getEffectivePrimeAdminEmail(), auth.currentUser.email || '', ...adminEmails]
      .map((e) => normalizeAdminEmail(e))
      .filter(Boolean)
  );
  const protectedUidsSet = new Set(
    [auth.currentUser.uid, ...protectedAdminUids].map((u) => String(u || '').trim()).filter(Boolean)
  );

  // Include active admins discovered in `/admins` and `/admin_emails`
  try {
    const [adminsSnap, inviteSnap] = await Promise.all([
      getDocs(query(collection(firestore, 'admins'), limit(100))),
      getDocs(query(collection(firestore, 'admin_emails'), limit(100))),
    ]);
    adminsSnap.docs.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      if (data.status === 'active') {
        if (data.uid) protectedUidsSet.add(String(data.uid));
        if (data.email) protectedEmailsSet.add(normalizeAdminEmail(String(data.email)));
      }
    });
    inviteSnap.docs.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      if (data.status === 'active') {
        if (data.uid) protectedUidsSet.add(String(data.uid));
        if (data.email) protectedEmailsSet.add(normalizeAdminEmail(String(data.email)));
      }
    });
  } catch {
    // Keep provided protected lists
  }

  let deletedDocs = 0;
  const errors: string[] = [];

  const wipeCollection = async (
    colName: string,
    shouldSkip?: (docId: string, data: Record<string, unknown>) => boolean
  ) => {
    for (let pass = 0; pass < 6; pass++) {
      let snap;
      try {
        snap = await getDocs(query(collection(firestore, colName), limit(300)));
      } catch (err) {
        errors.push(`${colName}: ${err instanceof Error ? err.message : String(err)}`);
        break;
      }
      if (snap.empty) break;
      const targets = snap.docs.filter((d) =>
        shouldSkip ? !shouldSkip(d.id, d.data() as Record<string, unknown>) : true
      );
      if (targets.length === 0) break;

      for (let i = 0; i < targets.length; i += 35) {
        const chunk = targets.slice(i, i + 35);
        const res = await Promise.allSettled(chunk.map((d) => deleteDoc(d.ref)));
        deletedDocs += res.filter((r) => r.status === 'fulfilled').length;
      }
      if (targets.length < 300) break;
    }
  };

  // Non-admin collections wiped completely
  const testCollections = [
    'jobs',
    'applications',
    'job_chats',
    'notifications',
    'delivery_popups',
    'job_otps',
    'reviews',
    'wallet_payments',
    'payment_requests',
    'transactions',
    'drive_media',
    'push_subscriptions',
  ];
  for (const col of testCollections) {
    await wipeCollection(col);
  }

  // Filter Admin docs out of users, users_public, and member_statuses
  const isProtectedDoc = (docId: string, data: Record<string, unknown>): boolean => {
    if (protectedUidsSet.has(docId)) return true;
    const em = normalizeAdminEmail(String(data.email || ''));
    if (em && protectedEmailsSet.has(em)) return true;
    if (data.role === 'admin' || data.isAdmin === true || data.isPrimeAdmin === true) return true;
    return false;
  };

  await wipeCollection('users', isProtectedDoc);
  await wipeCollection('users_public', isProtectedDoc);
  await wipeCollection('member_statuses', (docId) => protectedUidsSet.has(docId));

  let rtdbCleared = false;
  if (rtdb) {
    try {
      await Promise.allSettled([
        dbRemove(dbRef(rtdb, 'live_events')),
        dbRemove(dbRef(rtdb, 'status')),
      ]);
      rtdbCleared = true;
    } catch {
      rtdbCleared = false;
    }
  }

  void publishRealtimeEvent('settings', { action: 'hyper_reset_completed', uid: auth.currentUser.uid });
  return { deletedDocs, rtdbCleared, errors };
}

// ============================================================================
// EMAIL NOTIFICATION QUEUE (`/mail/{mailId}` — Firebase Trigger Email compatible)
// ============================================================================

export async function resolveFirestoreRecipientEmail(recipientUid: string): Promise<string> {
  const cleanUid = String(recipientUid || '').trim();
  if (!cleanUid || cleanUid.length > 128) return '';
  if (
    auth?.currentUser &&
    auth.currentUser.uid === cleanUid &&
    auth.currentUser.email &&
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(auth.currentUser.email.trim())
  ) {
    return auth.currentUser.email.trim().toLowerCase();
  }
  if (!db) return '';
  try {
    const pubSnap = await getDoc(doc(db, 'users_public', cleanUid));
    if (pubSnap.exists()) {
      const pubEmail = String((pubSnap.data() as Record<string, unknown>).email || '')
        .trim()
        .toLowerCase();
      if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(pubEmail)) {
        return pubEmail;
      }
    }
  } catch {
    // Non-fatal fallback to users doc below (only succeeds for self/admin)
  }
  try {
    const privSnap = await getDoc(doc(db, 'users', cleanUid));
    if (privSnap.exists()) {
      const privEmail = String((privSnap.data() as Record<string, unknown>).email || '')
        .trim()
        .toLowerCase();
      if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(privEmail)) {
        return privEmail;
      }
    }
  } catch {
    // Non-fatal: non-admin callers cannot read other users' private docs
  }
  return '';
}

export async function enqueueFirestoreMailDoc(params: {
  to: string;
  recipientUid: string;
  eventType: 'job_application_received' | 'job_application_approved' | 'wallet_transaction';
  eventKey?: string;
  subject: string;
  text: string;
  html: string;
}): Promise<boolean> {
  if (!db || !auth?.currentUser) return false;
  const cleanTo = String(params.to || '').trim().toLowerCase();
  if (cleanTo.length < 5 || cleanTo.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanTo)) {
    return false;
  }
  const cleanRecipientUid = String(params.recipientUid || '').trim().slice(0, 128);
  if (!cleanRecipientUid) return false;

  const safeSubject = String(params.subject || 'Work Workers Notification')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 180);
  const safeText = String(params.text || '').trim().slice(0, 6000);
  const safeHtml = String(params.html || '').trim().slice(0, 24000);
  if (!safeSubject || !safeText || !safeHtml) return false;

  const rawKey = params.eventKey
    ? `mail_${params.eventKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96)}`
    : `mail_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const mailId = normalizeFirestoreDocId(rawKey, 'mail');

  const payload: Record<string, unknown> = {
    id: mailId,
    to: cleanTo,
    recipientUid: cleanRecipientUid,
    senderUid: auth.currentUser.uid,
    eventType: params.eventType,
    ...(params.eventKey ? { eventKey: String(params.eventKey).slice(0, 120) } : {}),
    message: {
      subject: safeSubject,
      text: safeText,
      html: safeHtml,
    },
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'mail', mailId), payload);
    return true;
  } catch (err) {
    console.warn('[Firestore Mail] Queue write warning:', err);
    return false;
  }
}




