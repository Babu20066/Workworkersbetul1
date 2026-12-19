import type {
  Application,
  ContactVisibility,
  Job,
  JobCategory,
  JobWorkPhoto,
  PayUnit,
  WageRange,
} from '../types';

export type JobEditAccessMode = 'full' | 'restricted_after_request' | 'locked';

export interface JobEditPolicyResult {
  mode: JobEditAccessMode;
  canShowGenericEdit: boolean;
  canShowLimitedDetailsEdit: boolean;
  applicantsCount: number;
  acceptedCount: number;
  reason: string;
}

/**
 * Determines whether an employer can perform a full job edit, only limited post-request updates
 * (work details, workers needed >= hired count, job location, and optional contact visibility/number), or no edits at all.
 */
export function resolveJobEditPolicy(
  job: Pick<Job, 'id' | 'status' | 'assignedWorkerId'>,
  applications: Pick<Application, 'jobId' | 'status'>[]
): JobEditPolicyResult {
  const jobApps = applications.filter((a) => a.jobId === job.id);
  const applicantsCount = jobApps.length;
  const appAcceptedCount = jobApps.filter(
    (a) => a.status === 'accepted' || a.status === 'completed'
  ).length;
  const acceptedCount = Math.max(appAcceptedCount, job.assignedWorkerId ? 1 : 0);

  if (
    job.status === 'completed' ||
    job.status === 'cancelled' ||
    job.status === 'in_progress'
  ) {
    return {
      mode: 'locked',
      canShowGenericEdit: false,
      canShowLimitedDetailsEdit: false,
      applicantsCount,
      acceptedCount,
      reason: `Job is ${job.status.replace('_', ' ')} and can no longer be edited.`,
    };
  }

  if (applicantsCount > 0 || job.status === 'assigned' || Boolean(job.assignedWorkerId)) {
    return {
      mode: 'restricted_after_request',
      canShowGenericEdit: false,
      canShowLimitedDetailsEdit: true,
      applicantsCount,
      acceptedCount,
      reason:
        'An application request has been received. You can update work details, workers needed, job location, and optional contact number.',
    };
  }

  return {
    mode: 'full',
    canShowGenericEdit: true,
    canShowLimitedDetailsEdit: true,
    applicantsCount: 0,
    acceptedCount: 0,
    reason: 'No applications received yet — full listing edit unlocked.',
  };
}

export interface JobUpdatePayloadShape {
  title: string;
  shopName: string;
  category: JobCategory;
  customCategory?: string;
  description: string;
  payAmount: number;
  payUnit: PayUnit;
  wage_range: WageRange;
  workersNeeded: number;
  shiftTime: string;
  address: string;
  landmark: string;
  city: string;
  lat: number;
  lng: number;
  skills: string[];
  requiredQualifications?: string[];
  qualificationNote?: string;
  contactVisibility: ContactVisibility;
  employerContactPhone: string;
  workPhotos: JobWorkPhoto[];
}

/**
 * Enforces post-request immutability at the data layer so even programmatic calls
 * cannot alter pay, title, category, shift time, qualifications, or photos
 * once an applicant request has arrived, while still letting employers adjust
 * workersNeeded (>= already accepted count), description, location, and contact preference.
 */
export function buildSafeJobUpdatePayload(
  existingJob: Job,
  incoming: JobUpdatePayloadShape,
  mode: JobEditAccessMode,
  acceptedCount = 0
): JobUpdatePayloadShape | null {
  if (mode === 'locked') {
    return null;
  }

  const minWorkers = Math.max(1, acceptedCount);
  const clampedIncomingWorkers = Math.max(
    minWorkers,
    Math.min(50, Math.round(Number(incoming.workersNeeded) || existingJob.workersNeeded || 1))
  );

  if (mode === 'restricted_after_request') {
    return {
      title: existingJob.title,
      shopName: existingJob.shopName,
      category: existingJob.category,
      customCategory: existingJob.customCategory,
      payAmount: existingJob.payAmount,
      payUnit: existingJob.payUnit,
      wage_range: existingJob.wage_range || {
        min: existingJob.payAmount,
        max: existingJob.payAmount,
        period: existingJob.payUnit,
        label: `₹${existingJob.payAmount}`,
      },
      workersNeeded: clampedIncomingWorkers,
      shiftTime: existingJob.shiftTime,
      skills: existingJob.skills || [],
      requiredQualifications: existingJob.requiredQualifications,
      qualificationNote: existingJob.qualificationNote,
      workPhotos: existingJob.workPhotos || [],
      // Strictly allowed post-request editable fields:
      description: incoming.description.trim(),
      address: incoming.address.trim(),
      landmark: incoming.landmark.trim(),
      city: incoming.city.trim() || existingJob.city,
      lat: incoming.lat,
      lng: incoming.lng,
      contactVisibility: incoming.contactVisibility,
      employerContactPhone: incoming.employerContactPhone.trim(),
    };
  }

  return {
    ...incoming,
    workersNeeded: clampedIncomingWorkers,
  };
}
