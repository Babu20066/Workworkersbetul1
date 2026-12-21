import type { Application, Job } from '../types';

function toEpochMs(iso?: string): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

const JOB_STATUS_RANK: Record<string, number> = {
  open: 0,
  paused: 1,
  assigned: 2,
  in_progress: 3,
  cancelled: 3,
  completed: 4,
};

/**
 * Merges jobs from public map list, live Firestore listener, and Apps Script employer cache.
 * Prevents stale Apps Script rows from overwriting a fresher Firestore approval/check-in/completion.
 */
export function mergeMarketplaceJobs(params: {
  publicJobs: Job[];
  firestoreJobs: Job[];
  employerJobs: Job[];
}): Job[] {
  const byId = new Map<string, Job>();

  const upsert = (incoming: Job, preferNewerLifecycle: boolean) => {
    if (!incoming?.id) return;
    const prev = byId.get(incoming.id);
    if (!prev) {
      byId.set(incoming.id, incoming);
      return;
    }

    const prevMs = toEpochMs(prev.updatedAt || prev.createdAt);
    const nextMs = toEpochMs(incoming.updatedAt || incoming.createdAt);

    if (preferNewerLifecycle) {
      const prevRank = JOB_STATUS_RANK[prev.status] ?? 0;
      const nextRank = JOB_STATUS_RANK[incoming.status] ?? 0;
      // Keep the later lifecycle stage unless the earlier record is strictly newer by > 2 seconds
      if (prevRank > nextRank && nextMs <= prevMs + 2000) {
        byId.set(incoming.id, { ...incoming, ...prev });
        return;
      }
      if (nextRank > prevRank && prevMs <= nextMs + 2000) {
        byId.set(incoming.id, { ...prev, ...incoming });
        return;
      }
    }

    if (nextMs >= prevMs) {
      byId.set(incoming.id, { ...prev, ...incoming });
    } else {
      byId.set(incoming.id, { ...incoming, ...prev });
    }
  };

  for (const j of params.publicJobs) upsert(j, false);
  for (const j of params.employerJobs) upsert(j, true);
  // Firestore is real-time primary; merge it last with lifecycle protection
  for (const j of params.firestoreJobs) upsert(j, true);

  return Array.from(byId.values());
}

/**
 * Merges worker/employer applications preferring the freshest status
 * so an approved (`accepted` / `completed`) application never regresses to `pending`.
 */
export function mergeApplicationLists(params: {
  baseApps: Application[];
  firestoreApps: Application[];
}): Application[] {
  const APP_STATUS_RANK: Record<string, number> = {
    pending: 0,
    withdrawn: 1,
    rejected: 1,
    accepted: 2,
    hired: 2,
    disputed: 2,
    completed: 3,
  };
  const byId = new Map<string, Application>();

  const upsert = (incoming: Application) => {
    if (!incoming?.id) return;
    const prev = byId.get(incoming.id);
    if (!prev) {
      byId.set(incoming.id, incoming);
      return;
    }
    const prevMs = toEpochMs(prev.updatedAt || prev.createdAt);
    const nextMs = toEpochMs(incoming.updatedAt || incoming.createdAt);
    const prevRank = APP_STATUS_RANK[prev.status] ?? 0;
    const nextRank = APP_STATUS_RANK[incoming.status] ?? 0;

    if (prevRank > nextRank && nextMs <= prevMs + 2000) {
      byId.set(incoming.id, { ...incoming, ...prev });
      return;
    }
    if (nextRank > prevRank && prevMs <= nextMs + 2000) {
      byId.set(incoming.id, { ...prev, ...incoming });
      return;
    }
    byId.set(incoming.id, nextMs >= prevMs ? { ...prev, ...incoming } : { ...incoming, ...prev });
  };

  for (const a of params.baseApps) upsert(a);
  for (const a of params.firestoreApps) upsert(a);

  return Array.from(byId.values()).sort(
    (a, b) => toEpochMs(b.createdAt) - toEpochMs(a.createdAt)
  );
}

/**
 * Builds the Firebase Firestore notification payload for direct Member Job Invites.
 * Eliminates reliance on Apps Script Web App tokens when inviting from Members/Network.
 */
export function buildJobInviteNotificationPayload(params: {
  job: Pick<Job, 'id' | 'title' | 'shopName' | 'city'>;
  workerUid: string;
  employerId: string;
  employerName: string;
  note?: string;
}): {
  userId: string;
  senderUid: string;
  senderName: string;
  type: 'job_invite';
  title: string;
  message: string;
  read: false;
  jobId: string;
  jobTitle: string;
  targetView: 'explore';
} {
  const cleanNote = String(params.note || '').trim().slice(0, 220);
  const shopLabel = String(params.job.shopName || params.employerName || 'Employer').trim();
  const cityLabel = String(params.job.city || 'nearby').trim();
  const title = `Job Invite from ${shopLabel}`.slice(0, 120);
  const baseMessage = `${params.employerName || shopLabel} invited you to apply for "${params.job.title}" (${cityLabel}).`;
  const message = (cleanNote ? `${baseMessage} Note: ${cleanNote}` : baseMessage).slice(0, 500);

  return {
    userId: String(params.workerUid).trim().slice(0, 128),
    senderUid: String(params.employerId).trim().slice(0, 128),
    senderName: String(params.employerName || shopLabel).trim().slice(0, 80),
    type: 'job_invite',
    title,
    message,
    read: false,
    jobId: String(params.job.id).trim().slice(0, 128),
    jobTitle: String(params.job.title || '').trim().slice(0, 160),
    targetView: 'explore',
  };
}
