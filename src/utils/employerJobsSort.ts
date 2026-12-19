import type { Application, Job } from '../types';

export type EmployerJobsFilter =
  | 'all'
  | 'pending_requests'
  | 'open'
  | 'active'
  | 'completed';

export interface EmployerJobCounts {
  pendingCount: number;
  acceptedCount: number;
  totalCount: number;
}

export function getEmployerJobCounts(
  jobId: string,
  applications: Pick<Application, 'jobId' | 'status'>[]
): EmployerJobCounts {
  let pendingCount = 0;
  let acceptedCount = 0;
  let totalCount = 0;
  for (const app of applications) {
    if (app.jobId !== jobId) continue;
    totalCount += 1;
    if (app.status === 'pending') pendingCount += 1;
    if (app.status === 'accepted' || app.status === 'completed') acceptedCount += 1;
  }
  return { pendingCount, acceptedCount, totalCount };
}

function getTimestampMs(iso?: string): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Employer hiring queue sort rank:
 * 0 - Jobs with pending applicant requests (always at the very top, most requests first)
 * 1 - Open jobs awaiting first request
 * 2 - Assigned / In-progress active shifts
 * 3 - Paused / Cancelled jobs
 * 4 - Completed jobs (always last)
 */
export function getEmployerJobSortTier(
  job: Pick<Job, 'id' | 'status'>,
  applications: Pick<Application, 'jobId' | 'status'>[]
): number {
  if (job.status === 'completed') return 4;
  if (job.status === 'paused' || job.status === 'cancelled') return 3;
  const { pendingCount } = getEmployerJobCounts(job.id, applications);
  if (pendingCount > 0) return 0;
  if (job.status === 'open') return 1;
  return 2;
}

export function sortEmployerJobs(
  jobs: Job[],
  applications: Pick<Application, 'jobId' | 'status'>[]
): Job[] {
  return [...jobs].sort((a, b) => {
    const tierA = getEmployerJobSortTier(a, applications);
    const tierB = getEmployerJobSortTier(b, applications);
    if (tierA !== tierB) return tierA - tierB;

    const countsA = getEmployerJobCounts(a.id, applications);
    const countsB = getEmployerJobCounts(b.id, applications);

    if (tierA === 0 && countsA.pendingCount !== countsB.pendingCount) {
      return countsB.pendingCount - countsA.pendingCount;
    }

    if (tierA === 2 && a.status !== b.status) {
      const activeRank = (s: Job['status']) => (s === 'in_progress' ? 0 : 1);
      return activeRank(a.status) - activeRank(b.status);
    }

    if (tierA === 3 && a.status !== b.status) {
      const archiveRank = (s: Job['status']) => (s === 'paused' ? 0 : 1);
      return archiveRank(a.status) - archiveRank(b.status);
    }

    const timeA = getTimestampMs(
      tierA === 4 ? a.completedAt || a.updatedAt || a.createdAt : a.updatedAt || a.createdAt
    );
    const timeB = getTimestampMs(
      tierB === 4 ? b.completedAt || b.updatedAt || b.createdAt : b.updatedAt || b.createdAt
    );
    return timeB - timeA;
  });
}

export function filterEmployerJobs(
  jobs: Job[],
  applications: Pick<Application, 'jobId' | 'status'>[],
  filter: EmployerJobsFilter
): Job[] {
  const sorted = sortEmployerJobs(jobs, applications);
  if (filter === 'all') return sorted;

  return sorted.filter((job) => {
    const { pendingCount, acceptedCount } = getEmployerJobCounts(job.id, applications);
    switch (filter) {
      case 'pending_requests':
        return pendingCount > 0 && job.status !== 'completed' && job.status !== 'cancelled';
      case 'open':
        return job.status === 'open';
      case 'active':
        return (
          job.status === 'assigned' ||
          job.status === 'in_progress' ||
          (job.status === 'open' && acceptedCount > 0)
        );
      case 'completed':
        return job.status === 'completed';
      default:
        return true;
    }
  });
}
