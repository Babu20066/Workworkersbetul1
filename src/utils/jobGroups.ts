import type { Job, JobCategory } from '../types';
import type { JobWithAreaDistance } from './areaSearchAndStep';

export const JOB_SET_ORDER: JobCategory[] = [
  'shops',
  'trades',
  'delivery',
  'cleaning',
  'office',
  'other',
];

export interface JobCategoryGroup {
  id: JobCategory;
  label: string;
  items: JobWithAreaDistance[];
  count: number;
  verifiedCount: number;
  escrowCount: number;
  minPay: number;
  maxPay: number;
  payUnitLabel: string;
  nearestKm: number | null;
  previewTitles: string[];
}

export function normalizeJobCategory(job: Pick<Job, 'category'>): JobCategory {
  const raw = String(job.category || '').trim().toLowerCase();
  if (raw === 'shop' || raw === 'retail' || raw === 'shops') return 'shops';
  if (raw === 'skilled' || raw === 'trade' || raw === 'trades') return 'trades';
  if (raw === 'delivery' || raw === 'courier' || raw === 'rider') return 'delivery';
  if (raw === 'cleaning' || raw === 'housekeeping' || raw === 'clean') return 'cleaning';
  if (raw === 'office' || raw === 'admin' || raw === 'desk') return 'office';
  return 'other';
}

function getEffectivePayValue(job: Job): number {
  const minVal = job.wage_range?.min;
  const maxVal = job.wage_range?.max;
  if (Number.isFinite(maxVal) && (maxVal as number) > 0) return maxVal as number;
  if (Number.isFinite(minVal) && (minVal as number) > 0) return minVal as number;
  return Number.isFinite(job.payAmount) ? job.payAmount : 0;
}

function getEffectiveMinPayValue(job: Job): number {
  const minVal = job.wage_range?.min;
  if (Number.isFinite(minVal) && (minVal as number) > 0) return minVal as number;
  return Number.isFinite(job.payAmount) ? job.payAmount : 0;
}

export function getShortPayUnitLabel(unit?: string): string {
  switch (unit) {
    case 'hourly':
      return 'hr';
    case 'daily':
      return 'day';
    case 'monthly':
      return 'mo';
    case 'fixed':
      return 'fixed';
    default:
      return 'shift';
  }
}

export function buildJobCategoryGroups(
  items: JobWithAreaDistance[],
  labels: Record<JobCategory, string>
): JobCategoryGroup[] {
  const buckets = new Map<JobCategory, JobWithAreaDistance[]>();

  for (const entry of items) {
    const cat = normalizeJobCategory(entry.job);
    const list = buckets.get(cat);
    if (list) {
      list.push(entry);
    } else {
      buckets.set(cat, [entry]);
    }
  }

  const groups: JobCategoryGroup[] = [];

  for (const id of JOB_SET_ORDER) {
    const bucket = buckets.get(id);
    if (!bucket || bucket.length === 0) continue;

    let minPay = Number.POSITIVE_INFINITY;
    let maxPay = 0;
    let verifiedCount = 0;
    let escrowCount = 0;
    let nearestKm: number | null = null;
    const unitCounts = new Map<string, number>();

    for (const { job, distanceKm } of bucket) {
      const lo = getEffectiveMinPayValue(job);
      const hi = getEffectivePayValue(job);
      if (lo > 0 && lo < minPay) minPay = lo;
      if (hi > maxPay) maxPay = hi;
      if (job.employerVerified) verifiedCount += 1;
      if (job.escrowStatus === 'funded') escrowCount += 1;
      if (distanceKm !== null && (nearestKm === null || distanceKm < nearestKm)) {
        nearestKm = distanceKm;
      }
      const unitKey = job.wage_range?.period || job.payUnit || 'daily';
      unitCounts.set(unitKey, (unitCounts.get(unitKey) || 0) + 1);
    }

    let dominantUnit = 'daily';
    let topUnitCount = -1;
    for (const [unit, count] of unitCounts.entries()) {
      if (count > topUnitCount) {
        topUnitCount = count;
        dominantUnit = unit;
      }
    }

    const previewTitles: string[] = [];
    for (const { job } of bucket) {
      const title = (job.title || '').trim();
      if (title && !previewTitles.includes(title)) {
        previewTitles.push(title);
      }
      if (previewTitles.length >= 2) break;
    }

    groups.push({
      id,
      label: labels[id] || id,
      items: bucket,
      count: bucket.length,
      verifiedCount,
      escrowCount,
      minPay: Number.isFinite(minPay) ? Math.round(minPay) : 0,
      maxPay: Math.round(maxPay),
      payUnitLabel: getShortPayUnitLabel(dominantUnit),
      nearestKm,
      previewTitles,
    });
  }

  return groups.sort((a, b) => b.count - a.count);
}
