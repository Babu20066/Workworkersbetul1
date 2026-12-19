import type {
  DriveFileCategory,
  QueuedBinaryAttachment,
  QueuedSyncTask,
  QueuedTaskKind,
  QueuedTaskStatus,
} from '../types';
import { generateSafeId } from './geo';

const DB_NAME = 'rozgarmap_sync_queue_v1';
const DB_VERSION = 1;
const STORE_NAME = 'tasks';
const CHANNEL_NAME = 'rozgarmap_sync_queue_channel_v1';

type QueueListener = (tasks: QueuedSyncTask[]) => void;

const listeners = new Set<QueueListener>();
let broadcast: BroadcastChannel | null = null;

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!broadcast) {
    try {
      broadcast = new BroadcastChannel(CHANNEL_NAME);
      broadcast.onmessage = () => {
        void emitQueueUpdate();
      };
    } catch {
      return null;
    }
  }
  return broadcast;
}

function notifyBroadcast(): void {
  try {
    getBroadcastChannel()?.postMessage({ ts: Date.now() });
  } catch {
    // Ignore broadcast failures
  }
}

function openQueueDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB unavailable in this browser.'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('uid', 'uid', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open queue database.'));
  });
}

async function runReadWrite<T>(fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openQueueDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = fn(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB write failed.'));
    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
  });
}

async function runReadOnly<T>(fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openQueueDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = fn(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB read failed.'));
    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
  });
}

export async function listSyncTasks(uid?: string | null): Promise<QueuedSyncTask[]> {
  try {
    const all = await runReadOnly<QueuedSyncTask[]>((store) => store.getAll());
    const sorted = (all || []).sort((a, b) =>
      String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
    );
    return uid ? sorted.filter((t) => t.uid === uid) : sorted;
  } catch {
    return [];
  }
}

async function emitQueueUpdate(): Promise<void> {
  const all = await listSyncTasks();
  listeners.forEach((cb) => {
    try {
      cb(all);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function subscribeSyncQueue(cb: QueueListener): () => void {
  listeners.add(cb);
  getBroadcastChannel();
  void listSyncTasks().then((all) => cb(all));
  return () => {
    listeners.delete(cb);
  };
}

export async function enqueueSyncTask(input: {
  uid: string;
  kind: QueuedTaskKind;
  label: string;
  payload: Record<string, unknown>;
  attachments?: QueuedBinaryAttachment[];
  initialStatus?: QueuedTaskStatus;
  lastError?: string;
}): Promise<QueuedSyncTask> {
  const now = new Date().toISOString();
  const task: QueuedSyncTask = {
    id: generateSafeId('qtask'),
    uid: input.uid,
    kind: input.kind,
    label: input.label,
    payload: input.payload,
    attachments: input.attachments || [],
    status: input.initialStatus || (typeof navigator !== 'undefined' && !navigator.onLine ? 'paused_offline' : 'queued'),
    attempts: 0,
    lastError: input.lastError,
    createdAt: now,
    updatedAt: now,
  };
  await runReadWrite((store) => store.put(task));
  notifyBroadcast();
  await emitQueueUpdate();
  return task;
}

export async function updateSyncTask(
  id: string,
  patch: Partial<Pick<QueuedSyncTask, 'status' | 'attempts' | 'lastError' | 'payload' | 'attachments'>>
): Promise<QueuedSyncTask | null> {
  const existing = await runReadOnly<QueuedSyncTask | undefined>((store) => store.get(id));
  if (!existing) return null;
  const updated: QueuedSyncTask = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  await runReadWrite((store) => store.put(updated));
  notifyBroadcast();
  await emitQueueUpdate();
  return updated;
}

export async function removeSyncTask(id: string): Promise<void> {
  await runReadWrite((store) => store.delete(id));
  notifyBroadcast();
  await emitQueueUpdate();
}

export async function recoverInterruptedQueueTasks(): Promise<number> {
  const all = await listSyncTasks();
  let recovered = 0;
  for (const task of all) {
    if (task.status === 'uploading') {
      recovered += 1;
      await runReadWrite((store) =>
        store.put({
          ...task,
          status: 'queued' as QueuedTaskStatus,
          lastError: 'Interrupted before completion — ready to resume.',
          updatedAt: new Date().toISOString(),
        })
      );
    }
  }
  if (recovered > 0) {
    notifyBroadcast();
    await emitQueueUpdate();
  }
  return recovered;
}

export async function requeuePausedAndFailedTasks(uid?: string | null): Promise<number> {
  const tasks = await listSyncTasks(uid);
  let count = 0;
  for (const task of tasks) {
    if (task.status === 'paused_offline' || task.status === 'failed') {
      count += 1;
      await runReadWrite((store) =>
        store.put({
          ...task,
          status: 'queued' as QueuedTaskStatus,
          lastError: undefined,
          updatedAt: new Date().toISOString(),
        })
      );
    }
  }
  if (count > 0) {
    notifyBroadcast();
    await emitQueueUpdate();
  }
  return count;
}

export function isLikelyNetworkFailure(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  const msg = String(err instanceof Error ? err.message : err || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('offline') ||
    msg.includes('timed out') ||
    msg.includes('timeout') ||
    msg.includes('aborted')
  );
}

export function fileToAttachment(
  file: File,
  key: string,
  category?: DriveFileCategory,
  folderName?: string
): QueuedBinaryAttachment {
  const inferredCategory: DriveFileCategory =
    category ||
    (key.includes('avatar')
      ? 'profile_photo'
      : key.includes('kyc') || key.includes('opt')
      ? 'kyc_document'
      : 'shop_photo');
  return {
    key,
    name: file.name,
    mimeType: file.type || 'image/jpeg',
    category: inferredCategory,
    folderName,
    blob: file,
  };
}

export function attachmentToFile(att: QueuedBinaryAttachment): File {
  return new File([att.blob], att.name, { type: att.mimeType || att.blob.type || 'image/jpeg' });
}
