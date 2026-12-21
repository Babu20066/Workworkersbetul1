import type {
  AppNotification,
  Application,
  DriveStoredFile,
  Job,
  JobDirectMessage,
  PaymentVerificationRequest,
  PrivateUser,
  PublicProfile,
  Review,
  StorageBreakdownReport,
  StorageBucketStats,
  Transaction,
} from '../types';
import { DEFAULT_PRIME_ADMIN_EMAIL } from '../types';

export const ONE_YEAR_INACTIVE_MS = 365 * 24 * 60 * 60 * 1000;

export function estimateUtf8Bytes(value: unknown): number {
  if (value === null || value === undefined) return 0;
  try {
    const str = typeof value === 'string' ? value : JSON.stringify(value);
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(str).length;
    }
    return str.length * 2;
  } catch {
    return 0;
  }
}

export function formatStorageBytes(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe < 1024) return `${Math.round(safe)} B`;
  const kb = safe / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 1 : 2)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

export interface ActivityComparableUser {
  uid: string;
  email?: string;
  role?: string;
  isAdmin?: boolean;
  isPrimeAdmin?: boolean;
  lastLoginAt?: string;
  lastWorkAt?: string;
  updatedAt?: string;
  createdAt?: string;
}

export function getUserLastActivityMs(user: ActivityComparableUser): number {
  const timestamps = [user.lastLoginAt, user.lastWorkAt, user.updatedAt, user.createdAt]
    .map((v) => (v ? Date.parse(String(v)) : NaN))
    .filter((ms) => Number.isFinite(ms) && ms > 0);
  if (timestamps.length === 0) return 0;
  return Math.max(...timestamps);
}

export function isAdminProtectedAccount(
  user: Partial<ActivityComparableUser> | null | undefined,
  extraProtectedEmails: string[] = [],
  extraProtectedUids: string[] = []
): boolean {
  if (!user) return false;
  if (user.isPrimeAdmin || user.isAdmin || user.role === 'admin') return true;
  const email = String(user.email || '').trim().toLowerCase();
  const normalizedProtectedEmails = new Set(
    [DEFAULT_PRIME_ADMIN_EMAIL, ...extraProtectedEmails]
      .map((e) => String(e || '').trim().toLowerCase())
      .filter(Boolean)
  );
  if (email && normalizedProtectedEmails.has(email)) return true;
  const uid = String(user.uid || '').trim();
  if (uid && extraProtectedUids.includes(uid)) return true;
  return false;
}

/**
 * Identifies non-admin users who have not logged in, worked, or updated their
 * account for at least 365 days (`>= 1 year`) so Admin can purge stale data first.
 */
export function findOneYearInactiveUsers<T extends ActivityComparableUser>(
  users: T[],
  nowMs = Date.now(),
  extraProtectedEmails: string[] = [],
  extraProtectedUids: string[] = []
): T[] {
  if (!Array.isArray(users) || users.length === 0) return [];
  const cutoffMs = nowMs - ONE_YEAR_INACTIVE_MS;
  return users.filter((u) => {
    if (!u || !u.uid) return false;
    if (isAdminProtectedAccount(u, extraProtectedEmails, extraProtectedUids)) return false;
    const lastMs = getUserLastActivityMs(u);
    if (lastMs <= 0) return false;
    return lastMs <= cutoffMs;
  });
}

function isMediaStringOrUrl(val?: string | null): boolean {
  if (!val) return false;
  const s = String(val).trim();
  return s.startsWith('data:image/') || s.startsWith('http://') || s.startsWith('https://');
}

function countUserMediaAndBytes(users: Array<Partial<PublicProfile & PrivateUser>>): {
  mediaCount: number;
  mediaBytes: number;
  textBytes: number;
} {
  let mediaCount = 0;
  let mediaBytes = 0;
  let textBytes = 0;

  for (const u of users) {
    if (!u) continue;
    const clone: Record<string, unknown> = { ...(u as Record<string, unknown>) };
    if (isMediaStringOrUrl(u.avatarUrl)) {
      mediaCount += 1;
      mediaBytes += estimateUtf8Bytes(u.avatarUrl);
      delete clone.avatarUrl;
    }
    if (isMediaStringOrUrl(u.aadhaarFrontUrl)) {
      mediaCount += 1;
      mediaBytes += estimateUtf8Bytes(u.aadhaarFrontUrl);
      delete clone.aadhaarFrontUrl;
    }
    if (isMediaStringOrUrl(u.aadhaarBackUrl)) {
      mediaCount += 1;
      mediaBytes += estimateUtf8Bytes(u.aadhaarBackUrl);
      delete clone.aadhaarBackUrl;
    }
    if (Array.isArray(u.profilePhotos)) {
      for (const p of u.profilePhotos) {
        if (p && (p.url || p.driveFileId)) {
          mediaCount += 1;
          mediaBytes += Number(p.sizeBytes) || estimateUtf8Bytes(p);
        }
      }
      delete clone.profilePhotos;
    }
    if (Array.isArray(u.kycDocuments)) {
      for (const d of u.kycDocuments) {
        if (d?.frontUrl) {
          mediaCount += 1;
          mediaBytes += estimateUtf8Bytes(d.frontUrl);
        }
        if (d?.backUrl) {
          mediaCount += 1;
          mediaBytes += estimateUtf8Bytes(d.backUrl);
        }
      }
      delete clone.kycDocuments;
    }
    textBytes += estimateUtf8Bytes(clone);
  }

  return { mediaCount, mediaBytes, textBytes };
}

export function buildStorageBreakdownReport(params: {
  publicUsers: PublicProfile[];
  privateUsers?: PrivateUser[];
  jobs: Job[];
  applications: Application[];
  transactions: Transaction[];
  paymentRequests: PaymentVerificationRequest[];
  reviews: Review[];
  notifications: AppNotification[];
  chats?: JobDirectMessage[];
  driveFiles: DriveStoredFile[];
  firestoreCollectionBytes?: Partial<Record<string, { count: number; textBytes: number; mediaBytes: number; mediaCount: number }>>;
  sheetsRemoteStats?: {
    totalRows: number;
    estimatedBytes: number;
    sheetCounts?: Record<string, number>;
  } | null;
  protectedEmails?: string[];
  protectedUids?: string[];
  nowMs?: number;
}): StorageBreakdownReport {
  const nowMs = params.nowMs ?? Date.now();
  const mergedUsers: Array<Partial<PublicProfile> & Partial<PrivateUser> & ActivityComparableUser> =
    params.privateUsers && params.privateUsers.length > 0
      ? params.privateUsers.map((priv) => {
          const pub = params.publicUsers.find((p) => p.uid === priv.uid);
          return { ...(pub || {}), ...priv };
        })
      : params.publicUsers;

  const protectedAdmins = mergedUsers.filter((u) =>
    isAdminProtectedAccount(u, params.protectedEmails, params.protectedUids)
  );
  const inactiveUsers = findOneYearInactiveUsers(
    mergedUsers,
    nowMs,
    params.protectedEmails,
    params.protectedUids
  );

  // 1. Google Drive stats (actual uploaded files & photos)
  let drivePhotoCount = 0;
  let driveDocCount = 0;
  let driveMediaBytes = 0;
  let driveDocBytes = 0;
  for (const f of params.driveFiles || []) {
    if (!f) continue;
    const sizeNum = Math.max(0, Number(f.size) || 0) || 180 * 1024;
    const isImage =
      String(f.mimeType || '').startsWith('image/') ||
      f.category === 'profile_photo' ||
      f.category === 'shop_photo' ||
      f.category === 'work_proof' ||
      f.category === 'kyc_document' ||
      f.category === 'app_icon';
    if (isImage) {
      drivePhotoCount += 1;
      driveMediaBytes += sizeNum;
    } else {
      driveDocCount += 1;
      driveDocBytes += sizeNum;
    }
  }
  const driveStats: StorageBucketStats = {
    label: 'Google Drive (Media & KYC)',
    recordsCount: (params.driveFiles || []).length,
    mediaCount: drivePhotoCount,
    textBytes: driveDocBytes,
    mediaBytes: driveMediaBytes,
    totalBytes: driveMediaBytes + driveDocBytes,
    details: {
      photosCount: drivePhotoCount,
      documentsCount: driveDocCount,
      photosBytes: driveMediaBytes,
      documentsBytes: driveDocBytes,
    },
  };

  // 2. Firebase stats (prefer live Firestore collection scan if provided, otherwise estimate from live app state)
  const fsScan = params.firestoreCollectionBytes;
  let fbTextBytes = 0;
  let fbMediaBytes = 0;
  let fbRecordsCount = 0;
  let fbMediaCount = 0;
  const fbDetails: Record<string, number> = {};

  if (fsScan && Object.keys(fsScan).length > 0) {
    for (const [colName, colStats] of Object.entries(fsScan)) {
      if (!colStats) continue;
      fbRecordsCount += colStats.count;
      fbTextBytes += colStats.textBytes;
      fbMediaBytes += colStats.mediaBytes;
      fbMediaCount += colStats.mediaCount;
      fbDetails[`${colName}_docs`] = colStats.count;
      fbDetails[`${colName}_bytes`] = colStats.textBytes + colStats.mediaBytes;
    }
  } else {
    const userMem = countUserMediaAndBytes(mergedUsers);
    let jobMediaCount = 0;
    let jobMediaBytes = 0;
    let jobTextBytes = 0;
    for (const j of params.jobs) {
      const photos = Array.isArray(j.workPhotos) ? j.workPhotos : [];
      jobMediaCount += photos.length;
      jobMediaBytes += estimateUtf8Bytes(photos);
      jobTextBytes += estimateUtf8Bytes({ ...j, workPhotos: undefined });
    }
    let reqMediaCount = 0;
    let reqMediaBytes = 0;
    let reqTextBytes = 0;
    for (const r of params.paymentRequests) {
      if (isMediaStringOrUrl(r.receiptImageUrl)) {
        reqMediaCount += 1;
        reqMediaBytes += estimateUtf8Bytes(r.receiptImageUrl);
      }
      reqTextBytes += estimateUtf8Bytes({ ...r, receiptImageUrl: undefined });
    }

    const appsBytes = estimateUtf8Bytes(params.applications);
    const txBytes = estimateUtf8Bytes(params.transactions);
    const reviewBytes = estimateUtf8Bytes(params.reviews);
    const notifBytes = estimateUtf8Bytes(params.notifications);
    const chatBytes = estimateUtf8Bytes(params.chats || []);

    fbTextBytes =
      userMem.textBytes + jobTextBytes + reqTextBytes + appsBytes + txBytes + reviewBytes + notifBytes + chatBytes;
    fbMediaBytes = userMem.mediaBytes + jobMediaBytes + reqMediaBytes;
    fbMediaCount = userMem.mediaCount + jobMediaCount + reqMediaCount;
    fbRecordsCount =
      mergedUsers.length +
      params.jobs.length +
      params.applications.length +
      params.transactions.length +
      params.paymentRequests.length +
      params.reviews.length +
      params.notifications.length +
      (params.chats?.length || 0);

    fbDetails.users_docs = mergedUsers.length;
    fbDetails.jobs_docs = params.jobs.length;
    fbDetails.applications_docs = params.applications.length;
    fbDetails.transactions_docs = params.transactions.length;
    fbDetails.payment_requests_docs = params.paymentRequests.length;
    fbDetails.notifications_docs = params.notifications.length;
    fbDetails.chats_docs = params.chats?.length || 0;
    fbDetails.reviews_docs = params.reviews.length;
  }

  const firebaseStats: StorageBucketStats = {
    label: 'Firebase (Firestore + RTDB)',
    recordsCount: fbRecordsCount,
    mediaCount: fbMediaCount,
    textBytes: fbTextBytes,
    mediaBytes: fbMediaBytes,
    totalBytes: fbTextBytes + fbMediaBytes,
    details: fbDetails,
  };

  // 3. Google Sheets stats
  const userCellBytes = estimateUtf8Bytes(params.publicUsers);
  const jobCellBytes = estimateUtf8Bytes(params.jobs);
  const appCellBytes = estimateUtf8Bytes(params.applications);
  const txCellBytes = estimateUtf8Bytes(params.transactions);
  const reqCellBytes = estimateUtf8Bytes(params.paymentRequests);
  const revCellBytes = estimateUtf8Bytes(params.reviews);

  const estimatedSheetsRows =
    params.sheetsRemoteStats?.totalRows ??
    mergedUsers.length +
      params.jobs.length +
      params.applications.length +
      params.transactions.length +
      params.paymentRequests.length +
      params.reviews.length;
  const estimatedSheetsBytes =
    params.sheetsRemoteStats?.estimatedBytes ??
    Math.round((userCellBytes + jobCellBytes + appCellBytes + txCellBytes + reqCellBytes + revCellBytes) * 0.85);

  const sheetsStats: StorageBucketStats = {
    label: 'Google Sheets (Ledger & Archive)',
    recordsCount: estimatedSheetsRows,
    mediaCount: 0,
    textBytes: estimatedSheetsBytes,
    mediaBytes: 0,
    totalBytes: estimatedSheetsBytes,
    details: params.sheetsRemoteStats?.sheetCounts || {
      users_rows: mergedUsers.length,
      jobs_rows: params.jobs.length,
      applications_rows: params.applications.length,
      transactions_rows: params.transactions.length,
      payment_requests_rows: params.paymentRequests.length,
      reviews_rows: params.reviews.length,
    },
  };

  return {
    generatedAt: new Date(nowMs).toISOString(),
    firebase: firebaseStats,
    sheets: sheetsStats,
    drive: driveStats,
    combinedBytes: firebaseStats.totalBytes + sheetsStats.totalBytes + driveStats.totalBytes,
    inactiveOneYearUsersCount: inactiveUsers.length,
    inactiveOneYearUserUids: inactiveUsers.map((u) => u.uid),
    adminProtectedCount: protectedAdmins.length,
  };
}
