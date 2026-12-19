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
  AppAppearanceDefaults,
  Application,
  ApplicationStatus,
  AuthUser,
  Job,
  NetworkIdentity,
  PrivateUser,
  PublicProfile,
  Review,
  WalletPaymentRecord,
} from '../types';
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
    const safeRole = params.publicProfile?.role === 'admin' ? 'admin' : 'user';
    const safePrivRole = params.privateUser?.role === 'admin' ? 'admin' : 'user';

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

    const pubPayload: Record<string, unknown> = {
      uid,
      displayName: safeDisplayName,
      role: hasExistingPub && typeof existingPubData?.role === 'string'
        ? existingPubData.role
        : safeRole,
      networkIdentity: safePubIdentity,
      city: (params.publicProfile?.city || '').slice(0, 120),
      skills: Array.isArray(params.publicProfile?.skills)
        ? params.publicProfile!.skills.slice(0, 20)
        : [],
      avatarUrl: safeDpAvatarUrl,
      availableForWork: params.publicProfile?.availableForWork ?? true,
      verificationStatus:
        hasExistingPub && typeof existingPubData?.verificationStatus === 'string'
          ? existingPubData.verificationStatus
          : params.publicProfile?.verificationStatus || 'unverified',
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

    const privPayload: Record<string, unknown> = {
      uid,
      email: (authEmail || cleanEmail).slice(0, 160),
      role: hasExistingPriv && typeof existingPrivData?.role === 'string'
        ? existingPrivData.role
        : safePrivRole,
      networkIdentity: safePrivIdentity,
      phone: (params.privateUser?.phone || '').slice(0, 32),
      fullAddress: (params.privateUser?.fullAddress || '').slice(0, 300),
      verificationStatus:
        hasExistingPriv && typeof existingPrivData?.verificationStatus === 'string'
          ? existingPrivData.verificationStatus
          : params.privateUser?.verificationStatus || 'unverified',
      accountStatus:
        hasExistingPriv && typeof existingPrivData?.accountStatus === 'string'
          ? existingPrivData.accountStatus
          : params.privateUser?.accountStatus || 'active',
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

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
  { otp: string; expiresAt: number; jobId: string; workerPhone: string }
>();

export function generateJobApplyOtp(jobId: string, workerPhone: string): string {
  const cleanPhone = String(workerPhone || '').replace(/\D+/g, '').slice(-10);
  const otp = Math.floor(1000 + Math.random() * 9000).toString();
  const key = `${jobId}_${cleanPhone}`;
  const expiresAt = Date.now() + 10 * 60 * 1000;
  activeOtps.set(key, { otp, expiresAt, jobId, workerPhone: cleanPhone });

  if (db && auth?.currentUser) {
    void setDoc(doc(db, 'job_otps', key), {
      jobId,
      workerPhone: cleanPhone,
      uid: auth.currentUser.uid,
      otp,
      verified: false,
      expiresAt,
      createdAt: serverTimestamp(),
    }).catch(() => {});
  }
  return otp;
}

export function verifyJobApplyOtp(jobId: string, workerPhone: string, enteredOtp: string): boolean {
  const cleanPhone = String(workerPhone || '').replace(/\D+/g, '').slice(-10);
  const key = `${jobId}_${cleanPhone}`;
  const record = activeOtps.get(key);
  if (!record) return false;
  if (Date.now() > record.expiresAt) {
    activeOtps.delete(key);
    return false;
  }
  if (record.otp === enteredOtp.trim()) {
    activeOtps.delete(key);
    if (db && auth?.currentUser) {
      void updateDoc(doc(db, 'job_otps', key), {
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
 * Firebase Firestore `job_otps/{jobId}_{phone}` so verification survives reloads.
 */
export async function verifyJobApplyOtpAsync(
  jobId: string,
  workerPhone: string,
  enteredOtp: string
): Promise<boolean> {
  const cleanOtp = String(enteredOtp || '').replace(/\D+/g, '').slice(0, 4);
  if (cleanOtp.length !== 4) return false;
  if (verifyJobApplyOtp(jobId, workerPhone, cleanOtp)) return true;

  const cleanPhone = String(workerPhone || '').replace(/\D+/g, '').slice(-10);
  const safeJobId = sanitizeRtdbKey(jobId);
  if (!db || !auth?.currentUser || !safeJobId || cleanPhone.length !== 10) return false;

  const key = `${safeJobId}_${cleanPhone}`;
  try {
    const snap = await getDoc(doc(db, 'job_otps', key));
    if (!snap.exists()) return false;
    const data = snap.data() as Record<string, unknown>;
    if (String(data.uid || '') !== auth.currentUser.uid) return false;
    const expiresAt = Number(data.expiresAt || 0);
    if (expiresAt > 0 && Date.now() > expiresAt) return false;
    if (String(data.otp || '') !== cleanOtp) return false;
    if (data.verified !== true) {
      await updateDoc(doc(db, 'job_otps', key), {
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

export function subscribeToFirestoreJobs(
  callback: (jobs: Job[]) => void
): Unsubscribe {
  if (!db) {
    callback([]);
    return () => {};
  }
  try {
    const q = query(collection(db, 'jobs'), where('isPublic', '==', true), limit(200));
    return onSnapshot(
      q,
      (snapshot) => {
        const list: Job[] = snapshot.docs.map((d) => {
          const raw = d.data() as Record<string, unknown>;
          const createdMs = extractMillis(raw.createdAt);
          const updatedMs = extractMillis(raw.updatedAt);
          return {
            ...(raw as unknown as Job),
            id: d.id,
            createdAt: createdMs > 0 ? new Date(createdMs).toISOString() : undefined,
            updatedAt: updatedMs > 0 ? new Date(updatedMs).toISOString() : undefined,
          };
        });
        callback(list);
      },
      (err) => {
        console.warn('[Firestore Jobs] Listener warning:', err);
        callback([]);
      }
    );
  } catch (err) {
    console.warn('[Firestore Jobs] Subscribe setup warning:', err);
    callback([]);
    return () => {};
  }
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
}): Promise<Application | null> {
  if (!db || !auth?.currentUser || auth.currentUser.uid !== input.workerId) {
    return null;
  }
  const id = normalizeFirestoreDocId(
    input.id || `app_${input.jobId}_${input.workerId}`.slice(0, 110),
    'app'
  );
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

