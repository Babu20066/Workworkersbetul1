import { DRIVE_CATEGORY_FOLDERS, type DriveFileCategory, type DriveStoredFile } from '../types';
import {
  getAppsScriptUrl,
  getDriveImageSrc,
  uploadDriveFileViaScript,
} from '../services/appsScriptBackend';
import { compressImageToMaxKb, type CompressedImageResult } from './mediaAndAudio';

export type EagerUploadStatus = 'compressing' | 'uploading' | 'uploaded' | 'queued_offline' | 'failed';

export interface EagerUploadResult {
  uploadId: string;
  driveFileId: string;
  url: string;
  sizeBytes: number;
  driveFile: DriveStoredFile;
}

const inFlightUploads = new Map<string, Promise<EagerUploadResult | null>>();
const completedUploads = new Map<string, EagerUploadResult>();
const activeCountListeners = new Set<(count: number) => void>();

function notifyActiveCount(): void {
  const count = inFlightUploads.size;
  activeCountListeners.forEach((fn) => {
    try {
      fn(count);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function getActiveEagerUploadCount(): number {
  return inFlightUploads.size;
}

export function subscribeActiveEagerUploads(listener: (count: number) => void): () => void {
  activeCountListeners.add(listener);
  listener(inFlightUploads.size);
  return () => {
    activeCountListeners.delete(listener);
  };
}

export function getCompletedEagerUpload(uploadId?: string | null): EagerUploadResult | null {
  if (!uploadId) return null;
  return completedUploads.get(uploadId) || null;
}

export async function awaitEagerUploadIfInFlight(
  uploadId?: string | null,
  timeoutMs = 12000
): Promise<EagerUploadResult | null> {
  if (!uploadId) return null;
  const cached = completedUploads.get(uploadId);
  if (cached) return cached;
  const pending = inFlightUploads.get(uploadId);
  if (!pending) return null;

  return new Promise<EagerUploadResult | null>((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(completedUploads.get(uploadId) || null);
      }
    }, timeoutMs);
    pending
      .then((res) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(res);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(null);
        }
      });
  });
}

export function generateEagerUploadId(prefix = 'eup'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Immediately compresses the picked image and uploads it to Google Drive in the background
 * without blocking user input. Automatically invokes `onUploaded` with the permanent Drive
 * link once complete, and falls back gracefully to offline/queue handoff if disconnected.
 */
export function startEagerDrivePhotoUpload(opts: {
  file: File;
  category: DriveFileCategory;
  folderName?: string;
  uploadId?: string;
  maxBytes?: number;
  initialMaxDim?: number;
  skipCompression?: boolean;
  onCompressed?: (compressed: CompressedImageResult) => void;
  onUploaded?: (res: EagerUploadResult) => void;
  onStatusChange?: (status: EagerUploadStatus, error?: string) => void;
}): {
  uploadId: string;
  promise: Promise<EagerUploadResult | null>;
} {
  const uploadId = opts.uploadId || generateEagerUploadId();
  const folderName = opts.folderName || DRIVE_CATEGORY_FOLDERS[opts.category];

  const run = async (): Promise<EagerUploadResult | null> => {
    try {
      let fileToUpload = opts.file;
      if (!opts.skipCompression && opts.file.type.startsWith('image/')) {
        opts.onStatusChange?.('compressing');
        const compressed = await compressImageToMaxKb(opts.file, {
          maxBytes: opts.maxBytes ?? 48 * 1024,
          initialMaxDim: opts.initialMaxDim ?? 1024,
        });
        fileToUpload = compressed.file;
        opts.onCompressed?.(compressed);
      }

      const scriptUrl = getAppsScriptUrl();
      const online = typeof navigator === 'undefined' ? true : navigator.onLine;
      if (!scriptUrl || !online) {
        opts.onStatusChange?.('queued_offline');
        return null;
      }

      opts.onStatusChange?.('uploading');
      const driveFile = await uploadDriveFileViaScript({
        file: fileToUpload,
        category: opts.category,
        folderName,
        setAsAvatar: false,
      });

      const result: EagerUploadResult = {
        uploadId,
        driveFileId: driveFile.id,
        url: driveFile.thumbnailLink || getDriveImageSrc(driveFile.id),
        sizeBytes: Number(driveFile.size) || fileToUpload.size,
        driveFile,
      };
      completedUploads.set(uploadId, result);
      // Cap cache size to 60 recent uploads
      if (completedUploads.size > 60) {
        const firstKey = completedUploads.keys().next().value;
        if (firstKey) completedUploads.delete(firstKey);
      }
      opts.onStatusChange?.('uploaded');
      opts.onUploaded?.(result);
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload paused — will finish in background queue';
      const offline = typeof navigator !== 'undefined' && !navigator.onLine;
      opts.onStatusChange?.(offline ? 'queued_offline' : 'failed', msg);
      return null;
    } finally {
      inFlightUploads.delete(uploadId);
      notifyActiveCount();
    }
  };

  const promise = run();
  inFlightUploads.set(uploadId, promise);
  notifyActiveCount();
  return { uploadId, promise };
}
