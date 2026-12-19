import type {
  AppNotification,
  Application,
  Connection,
  DeveloperApp,
  DriveStoredFile,
  Job,
  PaymentVerificationRequest,
  PublicProfile,
  PrivateUser,
  ReferralCommissionRecord,
  Review,
  Transaction,
} from '../types';
import {
  MAX_NOTIFICATIONS_PER_USER,
  pruneNotificationsForUser,
  sortNotificationsForDisplay,
} from './notifications';

export interface SyncDeltaSummary {
  added: number;
  updated: number;
  skipped: number;
  deleted: number;
  totalCached: number;
  queueUploaded: number;
  deltaMode: boolean;
  syncedAt: string;
}

export interface LocalCacheCounts {
  publicJobs: number;
  publicProfiles: number;
  reviews: number;
  employerJobs: number;
  applications: number;
  transactions: number;
  notifications: number;
  connections: number;
  driveFiles: number;
  paymentRequests: number;
  referralCommissions: number;
  developerApps: number;
}

export interface LocalCacheQuickIndex {
  version: 1;
  endpointKey: string;
  uid: string;
  dataVersion: string;
  lastSyncedAt: string;
  counts: LocalCacheCounts;
  lastSummary: SyncDeltaSummary | null;
}

export interface ActiveIdManifest {
  publicJobs?: string[];
  publicProfiles?: string[];
  reviews?: string[];
  developerApps?: string[];
  employerJobs?: string[];
  applications?: string[];
  transactions?: string[];
  notifications?: string[];
  connections?: string[];
  driveFiles?: string[];
  paymentRequests?: string[];
  adminPaymentRequests?: string[];
  referralCommissions?: string[];
  adminReferralCommissions?: string[];
  adminUsers?: string[];
  adminAllJobs?: string[];
  adminTransactions?: string[];
}

export interface CachedWorkspaceSnapshot {
  endpointKey: string;
  uid: string;
  dataVersion: string;
  lastSyncedAt: string;
  spreadsheetId: string | null;
  spreadsheetUrl: string | null;
  folderId: string | null;
  folderUrl: string | null;
  publicJobs: Job[];
  publicProfiles: PublicProfile[];
  reviews: Review[];
  publicConfig: Record<string, string>;
  developerApps: DeveloperApp[];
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
}

interface StoredCollectionRecord<T = unknown> {
  key: string;
  endpointKey: string;
  scope: 'public' | 'private';
  uid: string;
  items: T[];
  updatedAt: string;
}

interface StoredMetaRecord {
  key: string;
  endpointKey: string;
  uid: string;
  dataVersion: string;
  lastSyncedAt: string;
  spreadsheetId: string | null;
  spreadsheetUrl: string | null;
  folderId: string | null;
  folderUrl: string | null;
  publicConfig: Record<string, string>;
}

const CACHE_DB_NAME = 'rozgarmap_local_cache_v1';
const CACHE_DB_VERSION = 1;
const COLLECTIONS_STORE = 'collections';
const META_STORE = 'meta';
const QUICK_INDEX_KEY = 'rozgarmap_cache_index_v1';

export function normalizeEndpointCacheKey(url?: string | null): string {
  const clean = String(url || '').trim();
  if (!clean) return 'local_preview';
  return clean.replace(/\/+$/, '');
}

function emptyCounts(): LocalCacheCounts {
  return {
    publicJobs: 0,
    publicProfiles: 0,
    reviews: 0,
    employerJobs: 0,
    applications: 0,
    transactions: 0,
    notifications: 0,
    connections: 0,
    driveFiles: 0,
    paymentRequests: 0,
    referralCommissions: 0,
    developerApps: 0,
  };
}

export function readCacheQuickIndex(): LocalCacheQuickIndex | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(QUICK_INDEX_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalCacheQuickIndex>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      version: 1,
      endpointKey: String(parsed.endpointKey || 'local_preview'),
      uid: String(parsed.uid || ''),
      dataVersion: String(parsed.dataVersion || ''),
      lastSyncedAt: String(parsed.lastSyncedAt || ''),
      counts: { ...emptyCounts(), ...(parsed.counts || {}) },
      lastSummary: parsed.lastSummary || null,
    };
  } catch {
    return null;
  }
}

export function writeCacheQuickIndex(index: LocalCacheQuickIndex): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(QUICK_INDEX_KEY, JSON.stringify(index));
  } catch {
    // Ignore storage quota issues for compact quick index
  }
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(CACHE_DB_NAME, CACHE_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(COLLECTIONS_STORE)) {
          db.createObjectStore(COLLECTIONS_STORE, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function idbGet<T>(db: IDBDatabase, storeName: string, key: string): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve((req.result as T) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function idbGetAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as T[]) : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

function makeCollectionKey(
  endpointKey: string,
  scope: 'public' | 'private',
  uid: string,
  name: string
): string {
  return scope === 'public'
    ? `pub::${endpointKey}::${name}`
    : `priv::${endpointKey}::${uid || 'anon'}::${name}`;
}

function makeMetaKey(endpointKey: string): string {
  return `meta::${endpointKey}`;
}

/**
 * Fast deterministic FNV-1a fingerprint over serialized record content so we detect
 * manual Google Sheet / Drive edits even when updatedAt wasn't touched.
 */
function fingerprintRecord(item: unknown): string {
  let raw = '';
  try {
    raw = JSON.stringify(item) || '';
  } catch {
    raw = String(item);
  }
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `${raw.length}:${(hash >>> 0).toString(36)}`;
}

export interface ReconcileCollectionResult<T> {
  items: T[];
  added: number;
  updated: number;
  skipped: number;
  deleted: number;
  changed: boolean;
}

/**
 * Reconciles a local cached collection against remote Google Sheet / Drive data:
 * - New IDs are added
 * - Existing IDs with changed fingerprint are updated
 * - Existing IDs with identical fingerprint are skipped (no churn / rewrite)
 * - Local IDs absent from the live server (either full payload or delta activeIds) are deleted
 */
export function reconcileCollection<T>(
  existingItems: T[],
  incomingItems: T[],
  getKey: (item: T) => string,
  opts?: {
    deltaMode?: boolean;
    activeIds?: string[];
    preserveOrderFromIncoming?: boolean;
  }
): ReconcileCollectionResult<T> {
  const existingMap = new Map<string, { item: T; fp: string }>();
  const existingOrder: string[] = [];
  for (const item of existingItems) {
    const k = String(getKey(item) || '').trim();
    if (!k) continue;
    if (!existingMap.has(k)) existingOrder.push(k);
    existingMap.set(k, { item, fp: fingerprintRecord(item) });
  }

  const incomingMap = new Map<string, { item: T; fp: string }>();
  const incomingOrder: string[] = [];
  for (const item of incomingItems) {
    const k = String(getKey(item) || '').trim();
    if (!k) continue;
    if (!incomingMap.has(k)) incomingOrder.push(k);
    incomingMap.set(k, { item, fp: fingerprintRecord(item) });
  }

  let added = 0;
  let updated = 0;
  let skipped = 0;
  let deleted = 0;

  const isDelta = Boolean(opts?.deltaMode && Array.isArray(opts?.activeIds));
  const activeIdSet = isDelta
    ? new Set((opts?.activeIds || []).map((id) => String(id || '').trim()).filter(Boolean))
    : new Set(incomingOrder);

  // Ensure incoming items are always considered active
  for (const k of incomingOrder) {
    activeIdSet.add(k);
  }

  const nextMap = new Map<string, T>();

  // 1. Apply incoming items (add new / update changed / skip identical)
  for (const [k, inc] of incomingMap.entries()) {
    const prev = existingMap.get(k);
    if (!prev) {
      added += 1;
      nextMap.set(k, inc.item);
    } else if (prev.fp !== inc.fp) {
      updated += 1;
      nextMap.set(k, inc.item);
    } else {
      skipped += 1;
      nextMap.set(k, prev.item);
    }
  }

  // 2. Evaluate previously cached items not in incoming
  for (const [k, prev] of existingMap.entries()) {
    if (incomingMap.has(k)) continue;
    if (isDelta && activeIdSet.has(k)) {
      // Untouched record still live on server -> skip downloading & keep cached
      skipped += 1;
      nextMap.set(k, prev.item);
    } else {
      // Removed from Google Sheets or Google Drive -> delete from local cache
      deleted += 1;
    }
  }

  // 3. Produce clean ordered array
  const resultItems: T[] = [];
  const emitted = new Set<string>();

  if (isDelta) {
    // Preserve activeIds order if provided, then any newly added items, then remaining existing
    for (const rawId of opts?.activeIds || []) {
      const k = String(rawId || '').trim();
      if (!k || emitted.has(k)) continue;
      const val = nextMap.get(k);
      if (val !== undefined) {
        resultItems.push(val);
        emitted.add(k);
      }
    }
    for (const k of incomingOrder) {
      if (emitted.has(k)) continue;
      const val = nextMap.get(k);
      if (val !== undefined) {
        resultItems.push(val);
        emitted.add(k);
      }
    }
    for (const k of existingOrder) {
      if (emitted.has(k)) continue;
      const val = nextMap.get(k);
      if (val !== undefined) {
        resultItems.push(val);
        emitted.add(k);
      }
    }
  } else {
    for (const k of incomingOrder) {
      if (emitted.has(k)) continue;
      const val = nextMap.get(k);
      if (val !== undefined) {
        resultItems.push(val);
        emitted.add(k);
      }
    }
  }

  return {
    items: resultItems,
    added,
    updated,
    skipped,
    deleted,
    changed: added > 0 || updated > 0 || deleted > 0,
  };
}

export async function loadCachedWorkspaceSnapshot(
  endpointUrl: string,
  uid: string
): Promise<CachedWorkspaceSnapshot | null> {
  const endpointKey = normalizeEndpointCacheKey(endpointUrl);
  const db = await openCacheDb();
  if (!db) return null;

  try {
    const meta = await idbGet<StoredMetaRecord>(db, META_STORE, makeMetaKey(endpointKey));
    const readCol = async <T,>(scope: 'public' | 'private', name: string): Promise<T[]> => {
      if (scope === 'private' && !uid) return [];
      const rec = await idbGet<StoredCollectionRecord<T>>(
        db,
        COLLECTIONS_STORE,
        makeCollectionKey(endpointKey, scope, uid, name)
      );
      return Array.isArray(rec?.items) ? rec.items : [];
    };

    const [
      publicJobs,
      publicProfiles,
      reviews,
      developerApps,
      employerJobs,
      applications,
      transactions,
      notifications,
      connections,
      driveFiles,
      paymentRequests,
      adminPaymentRequests,
      referralCommissions,
      adminReferralCommissions,
      adminUsers,
      adminAllJobs,
      adminTransactions,
    ] = await Promise.all([
      readCol<Job>('public', 'publicJobs'),
      readCol<PublicProfile>('public', 'publicProfiles'),
      readCol<Review>('public', 'reviews'),
      readCol<DeveloperApp>('public', 'developerApps'),
      readCol<Job>('private', 'employerJobs'),
      readCol<Application>('private', 'applications'),
      readCol<Transaction>('private', 'transactions'),
      readCol<AppNotification>('private', 'notifications'),
      readCol<Connection>('private', 'connections'),
      readCol<DriveStoredFile>('private', 'driveFiles'),
      readCol<PaymentVerificationRequest>('private', 'paymentRequests'),
      readCol<PaymentVerificationRequest>('private', 'adminPaymentRequests'),
      readCol<ReferralCommissionRecord>('private', 'referralCommissions'),
      readCol<ReferralCommissionRecord>('private', 'adminReferralCommissions'),
      readCol<PrivateUser>('private', 'adminUsers'),
      readCol<Job>('private', 'adminAllJobs'),
      readCol<Transaction>('private', 'adminTransactions'),
    ]);

    const hasAnyData =
      Boolean(meta?.lastSyncedAt) ||
      publicJobs.length > 0 ||
      publicProfiles.length > 0 ||
      reviews.length > 0 ||
      driveFiles.length > 0;

    if (!hasAnyData) return null;

    return {
      endpointKey,
      uid: meta?.uid || uid,
      dataVersion: meta?.dataVersion || '',
      lastSyncedAt: meta?.lastSyncedAt || '',
      spreadsheetId: meta?.spreadsheetId ?? null,
      spreadsheetUrl: meta?.spreadsheetUrl ?? null,
      folderId: meta?.folderId ?? null,
      folderUrl: meta?.folderUrl ?? null,
      publicJobs,
      publicProfiles,
      reviews,
      publicConfig: meta?.publicConfig || {},
      developerApps,
      employerJobs,
      applications,
      transactions,
      notifications,
      connections,
      driveFiles,
      paymentRequests,
      adminPaymentRequests,
      referralCommissions,
      adminReferralCommissions,
      adminUsers,
      adminAllJobs,
      adminTransactions,
    };
  } catch {
    return null;
  } finally {
    db.close();
  }
}

export interface IncomingSyncPayload {
  endpointUrl: string;
  uid: string;
  dataVersion: string;
  syncedAt: string;
  deltaMode?: boolean;
  activeIds?: ActiveIdManifest;
  queueUploaded?: number;
  spreadsheetId: string | null;
  spreadsheetUrl: string | null;
  folderId: string | null;
  folderUrl: string | null;
  publicJobs: Job[];
  publicProfiles: PublicProfile[];
  reviews: Review[];
  publicConfig: Record<string, string>;
  developerApps: DeveloperApp[];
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
}

export interface ReconcileWorkspaceOutcome {
  snapshot: CachedWorkspaceSnapshot;
  summary: SyncDeltaSummary;
  quickIndex: LocalCacheQuickIndex;
}

export async function reconcileAndPersistWorkspace(
  incoming: IncomingSyncPayload,
  existingSnapshot?: CachedWorkspaceSnapshot | null
): Promise<ReconcileWorkspaceOutcome> {
  const endpointKey = normalizeEndpointCacheKey(incoming.endpointUrl);
  const uid = String(incoming.uid || '').trim();
  const base = existingSnapshot ?? (await loadCachedWorkspaceSnapshot(endpointKey, uid));
  const deltaMode = Boolean(incoming.deltaMode && incoming.activeIds);
  const ids = incoming.activeIds || {};

  const rPublicJobs = reconcileCollection(base?.publicJobs || [], incoming.publicJobs, (x) => x.id, {
    deltaMode,
    activeIds: ids.publicJobs,
  });
  const rPublicProfiles = reconcileCollection(
    base?.publicProfiles || [],
    incoming.publicProfiles,
    (x) => x.uid,
    { deltaMode, activeIds: ids.publicProfiles }
  );
  const rReviews = reconcileCollection(base?.reviews || [], incoming.reviews, (x) => x.id, {
    deltaMode,
    activeIds: ids.reviews,
  });
  const rDevApps = reconcileCollection(
    base?.developerApps || [],
    incoming.developerApps,
    (x) => x.id,
    { deltaMode, activeIds: ids.developerApps }
  );

  // Private collections (only reconciled when signed in; otherwise empty)
  const rEmployerJobs = uid
    ? reconcileCollection(base?.employerJobs || [], incoming.employerJobs, (x) => x.id, {
        deltaMode,
        activeIds: ids.employerJobs,
      })
    : { items: [] as Job[], added: 0, updated: 0, skipped: 0, deleted: 0, changed: false };
  const rApplications = uid
    ? reconcileCollection(base?.applications || [], incoming.applications, (x) => x.id, {
        deltaMode,
        activeIds: ids.applications,
      })
    : { items: [] as Application[], added: 0, updated: 0, skipped: 0, deleted: 0, changed: false };
  const rTransactions = uid
    ? reconcileCollection(base?.transactions || [], incoming.transactions, (x) => x.id, {
        deltaMode,
        activeIds: ids.transactions,
      })
    : { items: [] as Transaction[], added: 0, updated: 0, skipped: 0, deleted: 0, changed: false };
  const rNotificationsRaw = uid
    ? reconcileCollection(base?.notifications || [], incoming.notifications, (x) => x.id, {
        deltaMode,
        activeIds: ids.notifications,
      })
    : { items: [] as AppNotification[], added: 0, updated: 0, skipped: 0, deleted: 0, changed: false };
  const prunedNotifItems = uid
    ? sortNotificationsForDisplay(
        pruneNotificationsForUser(rNotificationsRaw.items, uid, MAX_NOTIFICATIONS_PER_USER)
      )
    : [];
  const rNotifications = {
    ...rNotificationsRaw,
    items: prunedNotifItems,
    changed: rNotificationsRaw.changed || prunedNotifItems.length !== rNotificationsRaw.items.length,
  };
  const rConnections = uid
    ? reconcileCollection(base?.connections || [], incoming.connections, (x) => x.id, {
        deltaMode,
        activeIds: ids.connections,
      })
    : { items: [] as Connection[], added: 0, updated: 0, skipped: 0, deleted: 0, changed: false };
  const rDriveFiles = uid
    ? reconcileCollection(base?.driveFiles || [], incoming.driveFiles, (x) => x.id, {
        deltaMode,
        activeIds: ids.driveFiles,
      })
    : { items: [] as DriveStoredFile[], added: 0, updated: 0, skipped: 0, deleted: 0, changed: false };
  const rPaymentReqs = uid
    ? reconcileCollection(base?.paymentRequests || [], incoming.paymentRequests, (x) => x.id, {
        deltaMode,
        activeIds: ids.paymentRequests,
      })
    : {
        items: [] as PaymentVerificationRequest[],
        added: 0,
        updated: 0,
        skipped: 0,
        deleted: 0,
        changed: false,
      };
  const rAdminPaymentReqs = uid
    ? reconcileCollection(
        base?.adminPaymentRequests || [],
        incoming.adminPaymentRequests,
        (x) => x.id,
        { deltaMode, activeIds: ids.adminPaymentRequests }
      )
    : {
        items: [] as PaymentVerificationRequest[],
        added: 0,
        updated: 0,
        skipped: 0,
        deleted: 0,
        changed: false,
      };
  const rCommissions = uid
    ? reconcileCollection(
        base?.referralCommissions || [],
        incoming.referralCommissions,
        (x) => x.id,
        { deltaMode, activeIds: ids.referralCommissions }
      )
    : {
        items: [] as ReferralCommissionRecord[],
        added: 0,
        updated: 0,
        skipped: 0,
        deleted: 0,
        changed: false,
      };
  const rAdminCommissions = uid
    ? reconcileCollection(
        base?.adminReferralCommissions || [],
        incoming.adminReferralCommissions,
        (x) => x.id,
        { deltaMode, activeIds: ids.adminReferralCommissions }
      )
    : {
        items: [] as ReferralCommissionRecord[],
        added: 0,
        updated: 0,
        skipped: 0,
        deleted: 0,
        changed: false,
      };
  const rAdminUsers = uid
    ? reconcileCollection(base?.adminUsers || [], incoming.adminUsers, (x) => x.uid, {
        deltaMode,
        activeIds: ids.adminUsers,
      })
    : { items: [] as PrivateUser[], added: 0, updated: 0, skipped: 0, deleted: 0, changed: false };
  const rAdminAllJobs = uid
    ? reconcileCollection(base?.adminAllJobs || [], incoming.adminAllJobs, (x) => x.id, {
        deltaMode,
        activeIds: ids.adminAllJobs,
      })
    : { items: [] as Job[], added: 0, updated: 0, skipped: 0, deleted: 0, changed: false };
  const rAdminTx = uid
    ? reconcileCollection(
        base?.adminTransactions || [],
        incoming.adminTransactions,
        (x) => x.id,
        { deltaMode, activeIds: ids.adminTransactions }
      )
    : { items: [] as Transaction[], added: 0, updated: 0, skipped: 0, deleted: 0, changed: false };

  const results = [
    rPublicJobs,
    rPublicProfiles,
    rReviews,
    rDevApps,
    rEmployerJobs,
    rApplications,
    rTransactions,
    rNotifications,
    rConnections,
    rDriveFiles,
    rPaymentReqs,
    rAdminPaymentReqs,
    rCommissions,
    rAdminCommissions,
    rAdminUsers,
    rAdminAllJobs,
    rAdminTx,
  ];

  const added = results.reduce((s, r) => s + r.added, 0);
  const updated = results.reduce((s, r) => s + r.updated, 0);
  const skipped = results.reduce((s, r) => s + r.skipped, 0);
  const deleted = results.reduce((s, r) => s + r.deleted, 0);

  const syncedAt = incoming.syncedAt || new Date().toISOString();
  const nextPublicConfig =
    Object.keys(incoming.publicConfig || {}).length > 0
      ? incoming.publicConfig
      : base?.publicConfig || {};

  const snapshot: CachedWorkspaceSnapshot = {
    endpointKey,
    uid,
    dataVersion: incoming.dataVersion || base?.dataVersion || '',
    lastSyncedAt: syncedAt,
    spreadsheetId: incoming.spreadsheetId ?? base?.spreadsheetId ?? null,
    spreadsheetUrl: incoming.spreadsheetUrl ?? base?.spreadsheetUrl ?? null,
    folderId: incoming.folderId ?? base?.folderId ?? null,
    folderUrl: incoming.folderUrl ?? base?.folderUrl ?? null,
    publicJobs: rPublicJobs.items,
    publicProfiles: rPublicProfiles.items,
    reviews: rReviews.items,
    publicConfig: nextPublicConfig,
    developerApps: rDevApps.items,
    employerJobs: rEmployerJobs.items,
    applications: rApplications.items,
    transactions: rTransactions.items,
    notifications: rNotifications.items,
    connections: rConnections.items,
    driveFiles: rDriveFiles.items,
    paymentRequests: rPaymentReqs.items,
    adminPaymentRequests: rAdminPaymentReqs.items,
    referralCommissions: rCommissions.items,
    adminReferralCommissions: rAdminCommissions.items,
    adminUsers: rAdminUsers.items,
    adminAllJobs: rAdminAllJobs.items,
    adminTransactions: rAdminTx.items,
  };

  const counts: LocalCacheCounts = {
    publicJobs: snapshot.publicJobs.length,
    publicProfiles: snapshot.publicProfiles.length,
    reviews: snapshot.reviews.length,
    employerJobs: snapshot.employerJobs.length,
    applications: snapshot.applications.length,
    transactions: snapshot.transactions.length,
    notifications: snapshot.notifications.length,
    connections: snapshot.connections.length,
    driveFiles: snapshot.driveFiles.length,
    paymentRequests: snapshot.paymentRequests.length,
    referralCommissions: snapshot.referralCommissions.length,
    developerApps: snapshot.developerApps.length,
  };

  const totalCached =
    counts.publicJobs +
    counts.publicProfiles +
    counts.reviews +
    counts.employerJobs +
    counts.applications +
    counts.transactions +
    counts.notifications +
    counts.connections +
    counts.driveFiles +
    counts.paymentRequests +
    counts.referralCommissions +
    counts.developerApps;

  const summary: SyncDeltaSummary = {
    added,
    updated,
    skipped,
    deleted,
    totalCached,
    queueUploaded: incoming.queueUploaded || 0,
    deltaMode,
    syncedAt,
  };

  const quickIndex: LocalCacheQuickIndex = {
    version: 1,
    endpointKey,
    uid,
    dataVersion: snapshot.dataVersion,
    lastSyncedAt: syncedAt,
    counts,
    lastSummary: summary,
  };

  // Persist ONLY changed collections + updated meta to IndexedDB in a single atomic transaction
  const db = await openCacheDb();
  if (db) {
    try {
      const writes: StoredCollectionRecord[] = [];
      const enqueueWrite = (
        scope: 'public' | 'private',
        name: string,
        res: { items: unknown[]; changed: boolean }
      ) => {
        if (scope === 'private' && !uid) return;
        // Write if changed or if there was no prior cached snapshot yet
        if (res.changed || !base) {
          writes.push({
            key: makeCollectionKey(endpointKey, scope, uid, name),
            endpointKey,
            scope,
            uid: scope === 'public' ? '' : uid,
            items: res.items,
            updatedAt: syncedAt,
          });
        }
      };

      enqueueWrite('public', 'publicJobs', rPublicJobs);
      enqueueWrite('public', 'publicProfiles', rPublicProfiles);
      enqueueWrite('public', 'reviews', rReviews);
      enqueueWrite('public', 'developerApps', rDevApps);
      enqueueWrite('private', 'employerJobs', rEmployerJobs);
      enqueueWrite('private', 'applications', rApplications);
      enqueueWrite('private', 'transactions', rTransactions);
      enqueueWrite('private', 'notifications', rNotifications);
      enqueueWrite('private', 'connections', rConnections);
      enqueueWrite('private', 'driveFiles', rDriveFiles);
      enqueueWrite('private', 'paymentRequests', rPaymentReqs);
      enqueueWrite('private', 'adminPaymentRequests', rAdminPaymentReqs);
      enqueueWrite('private', 'referralCommissions', rCommissions);
      enqueueWrite('private', 'adminReferralCommissions', rAdminCommissions);
      enqueueWrite('private', 'adminUsers', rAdminUsers);
      enqueueWrite('private', 'adminAllJobs', rAdminAllJobs);
      enqueueWrite('private', 'adminTransactions', rAdminTx);

      const metaRec: StoredMetaRecord = {
        key: makeMetaKey(endpointKey),
        endpointKey,
        uid,
        dataVersion: snapshot.dataVersion,
        lastSyncedAt: syncedAt,
        spreadsheetId: snapshot.spreadsheetId,
        spreadsheetUrl: snapshot.spreadsheetUrl,
        folderId: snapshot.folderId,
        folderUrl: snapshot.folderUrl,
        publicConfig: snapshot.publicConfig,
      };

      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction([COLLECTIONS_STORE, META_STORE], 'readwrite');
          const colStore = tx.objectStore(COLLECTIONS_STORE);
          for (const rec of writes) {
            colStore.put(rec);
          }
          tx.objectStore(META_STORE).put(metaRec);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
          tx.onabort = () => resolve();
        } catch {
          resolve();
        }
      });
    } finally {
      db.close();
    }
  }

  writeCacheQuickIndex(quickIndex);

  return { snapshot, summary, quickIndex };
}

/**
 * Purges user-private cached collections on Sign Out while keeping public marketplace
 * listings & Network profiles cached for instant reload.
 */
export async function clearPrivateLocalCache(endpointUrl?: string): Promise<void> {
  const endpointKey = endpointUrl ? normalizeEndpointCacheKey(endpointUrl) : null;
  const db = await openCacheDb();
  if (db) {
    try {
      const all = await idbGetAll<StoredCollectionRecord>(db, COLLECTIONS_STORE);
      const keysToDelete = all
        .filter((rec) => rec.scope === 'private' && (!endpointKey || rec.endpointKey === endpointKey))
        .map((rec) => rec.key);
      if (keysToDelete.length > 0) {
        await new Promise<void>((resolve) => {
          try {
            const tx = db.transaction(COLLECTIONS_STORE, 'readwrite');
            const store = tx.objectStore(COLLECTIONS_STORE);
            for (const k of keysToDelete) store.delete(k);
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
          } catch {
            resolve();
          }
        });
      }
    } finally {
      db.close();
    }
  }

  const idx = readCacheQuickIndex();
  if (idx) {
    writeCacheQuickIndex({
      ...idx,
      uid: '',
      counts: {
        ...idx.counts,
        employerJobs: 0,
        applications: 0,
        transactions: 0,
        notifications: 0,
        connections: 0,
        driveFiles: 0,
        paymentRequests: 0,
        referralCommissions: 0,
      },
    });
  }
}

/**
 * Clears all cached Sheets & Drive records on this device (does NOT touch login session or Sync Queue).
 */
export async function clearAllLocalCache(): Promise<void> {
  const db = await openCacheDb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction([COLLECTIONS_STORE, META_STORE], 'readwrite');
          tx.objectStore(COLLECTIONS_STORE).clear();
          tx.objectStore(META_STORE).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    } finally {
      db.close();
    }
  }
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(QUICK_INDEX_KEY);
    } catch {
      // Ignore
    }
  }
}
