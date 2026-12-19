import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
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
import type { AuthUser, Job, NetworkIdentity, PrivateUser, PublicProfile } from '../types';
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

function normalizeConfig(raw: Partial<FirebaseClientConfig>): FirebaseClientConfig {
  return {
    apiKey: String(raw.apiKey || '').trim(),
    authDomain: String(raw.authDomain || '').trim(),
    projectId: String(raw.projectId || '').trim(),
    storageBucket: String(raw.storageBucket || '').trim(),
    messagingSenderId: String(raw.messagingSenderId || '').trim(),
    appId: String(raw.appId || '').trim(),
    databaseURL: String(raw.databaseURL || '').trim(),
    firestoreDatabaseId: String(raw.firestoreDatabaseId || '').trim(),
  };
}

export function isValidFirebaseConfig(cfg: Partial<FirebaseClientConfig> | null | undefined): cfg is FirebaseClientConfig {
  if (!cfg) return false;
  const apiKey = String(cfg.apiKey || '').trim();
  const projectId = String(cfg.projectId || '').trim();
  const authDomain = String(cfg.authDomain || '').trim();
  const appId = String(cfg.appId || '').trim();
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
  apiKey: bundledConfig.apiKey || import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: bundledConfig.authDomain || import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: bundledConfig.projectId || import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: bundledConfig.storageBucket || import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId:
    bundledConfig.messagingSenderId || import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: bundledConfig.appId || import.meta.env.VITE_FIREBASE_APP_ID || '',
  databaseURL: bundledConfig.databaseURL || import.meta.env.VITE_FIREBASE_DATABASE_URL || '',
  firestoreDatabaseId:
    bundledConfig.firestoreDatabaseId || import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID || '',
});

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let rtdb: Database | null = null;
let connectionTested = false;
let initErrorMessage: string | null = null;

function initFirebaseInstances(cfg: FirebaseClientConfig): boolean {
  if (!isValidFirebaseConfig(cfg)) {
    app = null;
    auth = null;
    db = null;
    rtdb = null;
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
  });

  if (!isValidFirebaseConfig(candidate)) return isFirebaseConfigured();

  const configChanged =
    candidate.apiKey !== activeConfig.apiKey ||
    candidate.projectId !== activeConfig.projectId ||
    candidate.databaseURL !== activeConfig.databaseURL ||
    candidate.firestoreDatabaseId !== activeConfig.firestoreDatabaseId;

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

export { app, auth, db, rtdb };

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

  if (rtdb) {
    const statusRef = dbRef(rtdb, `status/${safeUid}`);
    const connectedRef = dbRef(rtdb, '.info/connected');

    const unsubscribeConnected = onValue(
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
    cleanups.push(unsubscribeConnected);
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
  if (rtdb) {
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
  if (rtdb) {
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

  if (rtdb) {
    return onValue(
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
  if (rtdb) {
    return onValue(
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
  const uid = params.uid;
  try {
    const rawAvatarUrl = String(params.publicProfile?.avatarUrl || params.photoURL || '');
    const safeDpAvatarUrl =
      rawAvatarUrl.length <= 75000 ? rawAvatarUrl : rawAvatarUrl.startsWith('data:') ? '' : rawAvatarUrl.slice(0, 500);

    const pubPayload: Record<string, unknown> = {
      uid,
      displayName: (params.publicProfile?.displayName || params.displayName || 'Member').slice(0, 80),
      role: params.publicProfile?.role || 'user',
      networkIdentity: params.publicProfile?.networkIdentity || 'worker',
      city: (params.publicProfile?.city || '').slice(0, 120),
      skills: Array.isArray(params.publicProfile?.skills)
        ? params.publicProfile!.skills.slice(0, 20)
        : [],
      avatarUrl: safeDpAvatarUrl,
      availableForWork: params.publicProfile?.availableForWork ?? true,
      verificationStatus: params.publicProfile?.verificationStatus || 'unverified',
      accountStatus: params.publicProfile?.accountStatus || 'active',
      isPublic: true,
      ratingAvg: Number(params.publicProfile?.ratingAvg ?? 0),
      ratingCount: Number(params.publicProfile?.ratingCount ?? 0),
      completedJobs: Number(params.publicProfile?.completedJobs ?? 0),
      updatedAt: serverTimestamp(),
    };
    if (params.publicProfile?.businessName) {
      pubPayload.businessName = params.publicProfile.businessName.slice(0, 120);
    }

    const privPayload: Record<string, unknown> = {
      uid,
      email: (params.privateUser?.email || params.email || '').slice(0, 160),
      role: params.privateUser?.role || 'user',
      networkIdentity:
        params.privateUser?.networkIdentity || params.publicProfile?.networkIdentity || 'worker',
      phone: (params.privateUser?.phone || '').slice(0, 32),
      fullAddress: (params.privateUser?.fullAddress || '').slice(0, 300),
      referredByCode: (params.privateUser?.referredByCode || '').slice(0, 32),
      verificationStatus: params.privateUser?.verificationStatus || 'unverified',
      accountStatus: params.privateUser?.accountStatus || 'active',
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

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
  createdAt?: unknown;
}

export interface ChatSendResult {
  ok: boolean;
  id?: string;
  createdAt?: string;
  error?: string;
}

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
          console.warn('[Firestore Chat] Sent listener warning:', err);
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
          console.warn('[Firestore Chat] Received listener warning:', err);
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
  try {
    const docRef = await addDoc(collection(db, path), {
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
    });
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

export async function markFirebaseChatMessageRead(chatId: string): Promise<void> {
  if (!db || !chatId || !auth?.currentUser) return;
  try {
    await updateDoc(doc(db, 'job_chats', chatId), {
      read: true,
    });
  } catch {
    // Non-fatal
  }
}

// Real-time Notifications Service
export interface NotificationPayload {
  userId: string;
  senderUid?: string;
  title: string;
  message: string;
  type: string;
  read: boolean;
  jobId?: string;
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
    await addDoc(collection(db, path), {
      userId: payload.userId,
      senderUid: payload.senderUid || auth.currentUser.uid,
      title: payload.title.slice(0, 120),
      message: payload.message.slice(0, 500),
      type: payload.type.slice(0, 40),
      read: Boolean(payload.read),
      jobId: payload.jobId || '',
      targetView: payload.targetView || '',
      createdAt: serverTimestamp(),
      expiresAt: Timestamp.fromMillis(Date.now() + FOUR_DAYS_MS),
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

