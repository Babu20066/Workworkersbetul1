import type {
  Application,
  Job,
  PlatformCommerceConfig,
  PublicProfile,
  QualificationRecord,
  Review,
  Transaction,
} from '../types';
import { calculateJobAcceptanceFee } from './commerceAndProfile';
import { formatJobWage } from './geo';
import {
  generateUniqueJobPasses,
  resolveEmployerPayoutPin,
  resolveShiftCheckInPin,
  validateScannedJobQr,
} from './marketplaceTrust';

export interface OptimisticHireResult {
  jobs: Job[];
  applications: Application[];
  transactions: Transaction[];
  passes: ReturnType<typeof generateUniqueJobPasses>;
  feeAmount: number;
  hiredCount: number;
  workersNeeded: number;
  allSlotsFilled: boolean;
}

/**
 * Computes immediate optimistic state updates when an employer approves & hires a worker,
 * unlocking shift PINs/QRs and escrow status in <16ms while background sync runs.
 * For multi-worker postings (`workersNeeded > 1`), keeps the job `'open'` and `isPublic: true`
 * on the map until the hired worker count reaches `workersNeeded`.
 */
export function buildOptimisticHireState(params: {
  job: Job;
  application: Application;
  employerId: string;
  jobs: Job[];
  applications: Application[];
  transactions: Transaction[];
  jobAcceptanceFeePercent?: number;
  enableJobFees?: boolean;
  nowIso?: string;
}): OptimisticHireResult {
  const nowIso = params.nowIso || new Date().toISOString();
  const passes = generateUniqueJobPasses({
    jobId: params.job.id,
    employerId: params.employerId,
    workerId: params.application.workerId,
  });

  const chargesEnabled = params.enableJobFees !== false;
  const feePct = chargesEnabled
    ? Math.min(50, Math.max(0, Number(params.jobAcceptanceFeePercent) || 0))
    : 0;
  const feeAmount = chargesEnabled ? calculateJobAcceptanceFee(params.job.payAmount, feePct) : 0;
  const needsEscrowLock = chargesEnabled && params.job.escrowStatus !== 'funded';

  const nextApplications = params.applications.map((a) =>
    a.id === params.application.id
      ? { ...a, status: 'accepted' as const, updatedAt: nowIso }
      : a
  );

  const existingExtraIds = Array.isArray(params.job.extra?.assignedWorkerIds)
    ? (params.job.extra?.assignedWorkerIds as unknown[]).map((id) => String(id || '').trim()).filter(Boolean)
    : [];
  const acceptedAppWorkers = nextApplications.filter(
    (a) =>
      a.jobId === params.job.id &&
      (a.status === 'accepted' || a.status === 'completed')
  );
  const hiredWorkerIds = Array.from(
    new Set<string>([
      ...existingExtraIds,
      ...(params.job.assignedWorkerId ? [params.job.assignedWorkerId] : []),
      ...acceptedAppWorkers.map((a) => a.workerId),
      params.application.workerId,
    ].filter(Boolean))
  );

  const workersNeeded = Math.max(1, Number(params.job.workersNeeded) || 1);
  const hiredCount = hiredWorkerIds.length;
  const allSlotsFilled = hiredCount >= workersNeeded;
  const nextStatus: Job['status'] = allSlotsFilled ? 'assigned' : 'open';
  const nextIsPublic = !allSlotsFilled;

  const displayWorkerName =
    workersNeeded > 1 && hiredCount > 1
      ? `${params.application.workerName} (${hiredCount}/${workersNeeded} hired)`
      : params.application.workerName;

  const nextEscrowStatus: Job['escrowStatus'] =
    params.job.escrowStatus === 'funded'
      ? 'funded'
      : chargesEnabled
      ? 'funded'
      : 'waived';

  const nextJobs = params.jobs.map((j) =>
    j.id === params.job.id
      ? {
          ...j,
          status: nextStatus,
          isPublic: nextIsPublic,
          escrowStatus: nextEscrowStatus,
          assignedWorkerId: params.application.workerId,
          assignedWorkerName: displayWorkerName,
          extra: {
            ...(j.extra || {}),
            assignedWorkerIds: hiredWorkerIds,
          },
          checkInPin: passes.checkInPin,
          checkInToken: passes.checkInToken,
          payoutPin: passes.payoutPin,
          payoutToken: passes.payoutToken,
          updatedAt: nowIso,
        }
      : j
  );

  const newTransactions: Transaction[] = [...params.transactions];
  if (needsEscrowLock) {
    newTransactions.unshift({
      id: `opt_esc_${params.job.id}_${Date.now().toString(36)}`,
      fromUid: params.employerId,
      toUid: params.application.workerId,
      participantIds:
        params.employerId === params.application.workerId
          ? [params.employerId]
          : [params.employerId, params.application.workerId],
      jobId: params.job.id,
      type: 'escrow_lock',
      method: 'wallet',
      amount: params.job.payAmount,
      status: 'held',
      reference: `ESC-${params.job.id.slice(-6).toUpperCase()}`,
      label: `Escrow reserved for ${params.job.title}`,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  if (feeAmount > 0) {
    newTransactions.unshift({
      id: `opt_fee_${params.job.id}_${Date.now().toString(36)}`,
      fromUid: params.application.workerId,
      toUid: 'platform_fee',
      participantIds: [params.application.workerId],
      jobId: params.job.id,
      type: 'platform_fee',
      method: 'wallet',
      amount: feeAmount,
      status: 'completed',
      reference: `FEE-${params.job.id.slice(-6).toUpperCase()}`,
      label: `${feePct}% job acceptance fee for ${params.job.title} (₹${params.job.payAmount})`,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  return {
    jobs: nextJobs,
    applications: nextApplications,
    transactions: newTransactions,
    passes,
    feeAmount,
    hiredCount,
    workersNeeded,
    allSlotsFilled,
  };
}

/**
 * Validates and builds an immediate optimistic update for Worker Arrival (CHK)
 * or Employer Payout Pass (PAY) verification via QR scan or 4-digit OTP/PIN.
 */
export function validateAndApplyOptimisticOtpPass(params: {
  job: Job;
  phase: 'CHK' | 'PAY';
  enteredPin?: string;
  scannedQr?: string;
  jobs: Job[];
  nowIso?: string;
}): {
  valid: boolean;
  error?: string;
  jobs: Job[];
  verifiedAt: string;
} {
  const nowIso = params.nowIso || new Date().toISOString();
  const expectedPin =
    params.phase === 'CHK'
      ? resolveShiftCheckInPin(params.job)
      : resolveEmployerPayoutPin(params.job);

  if (params.scannedQr) {
    const qrCheck = validateScannedJobQr(params.scannedQr, {
      job: params.job,
      phase: params.phase,
    });
    if (!qrCheck.valid) {
      return {
        valid: false,
        error: qrCheck.error || 'QR pass mismatch.',
        jobs: params.jobs,
        verifiedAt: '',
      };
    }
  } else {
    const cleanPin = (params.enteredPin || '').replace(/\D+/g, '').slice(0, 4);
    if (cleanPin.length !== 4 || cleanPin !== expectedPin) {
      return {
        valid: false,
        error:
          params.phase === 'CHK'
            ? 'Incorrect 4-digit Arrival Check-In PIN. Check the worker pass or enter the exact 4 digits.'
            : 'Incorrect 4-digit Employer Payout PIN. Check the employer card or enter the exact 4 digits.',
        jobs: params.jobs,
        verifiedAt: '',
      };
    }
  }

  const nextJobs = params.jobs.map((j) => {
    if (j.id !== params.job.id) return j;
    if (params.phase === 'CHK') {
      return {
        ...j,
        status: 'in_progress' as const,
        checkInPin: expectedPin,
        checkedInAt: nowIso,
        updatedAt: nowIso,
      };
    }
    return {
      ...j,
      payoutPin: expectedPin,
      payoutVerifiedAt: nowIso,
      updatedAt: nowIso,
    };
  });

  return {
    valid: true,
    jobs: nextJobs,
    verifiedAt: nowIso,
  };
}

/**
 * Computes optimistic completion & escrow payout state for <50ms receipt generation.
 */
export function buildOptimisticCompletionState(params: {
  job: Job;
  applicationId?: string;
  employerId: string;
  workerId: string;
  heldTxId?: string;
  finalAdjustmentAmount?: number;
  finalAdjustmentNote?: string;
  jobs: Job[];
  applications: Application[];
  transactions: Transaction[];
  nowIso?: string;
}): {
  jobs: Job[];
  applications: Application[];
  transactions: Transaction[];
  finalTotalPaid: number;
  completedReceiptId: string;
  completedJob: Job;
} {
  const nowIso = params.nowIso || new Date().toISOString();
  const baseWage = Math.max(0, Number(params.job.payAmount) || 0);
  const rawAdj = Number(params.finalAdjustmentAmount || 0);
  const adjustment = Number.isFinite(rawAdj)
    ? Math.max(-baseWage, Math.min(500000, Math.round(rawAdj)))
    : 0;
  const adjustmentNote = (params.finalAdjustmentNote || '').trim().slice(0, 120);
  const finalTotalPaid = Math.max(0, baseWage + adjustment);
  const completedReceiptId = `RM-${params.job.id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase() || 'SHIFT1'}`;

  const completedJob: Job = {
    ...params.job,
    status: 'completed',
    escrowStatus: 'released',
    completedAt: nowIso,
    finalAdjustmentAmount: adjustment,
    finalAdjustmentNote: adjustmentNote || undefined,
    finalTotalPaid,
    completedReceiptId,
    updatedAt: nowIso,
  };

  const nextJobs = params.jobs.map((j) => (j.id === params.job.id ? completedJob : j));
  const nextApplications = params.applicationId
    ? params.applications.map((a) =>
        a.id === params.applicationId ? { ...a, status: 'completed' as const, updatedAt: nowIso } : a
      )
    : params.applications;

  const nextTransactions = params.transactions.map((t) =>
    params.heldTxId && t.id === params.heldTxId
      ? { ...t, status: 'completed' as const, updatedAt: nowIso }
      : t
  );
  nextTransactions.unshift({
    id: `opt_rel_${params.job.id}_${Date.now().toString(36)}`,
    fromUid: params.employerId,
    toUid: params.workerId,
    participantIds:
      params.employerId === params.workerId
        ? [params.employerId]
        : [params.employerId, params.workerId],
    jobId: params.job.id,
    type: 'escrow_release',
    method: 'wallet',
    amount: finalTotalPaid,
    status: 'completed',
    reference: completedReceiptId,
    label:
      adjustment !== 0
        ? `Payout released for ${params.job.title} (${adjustment > 0 ? '+' : '-'}₹${Math.abs(adjustment)})`
        : `Payout released for ${params.job.title}`,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  return {
    jobs: nextJobs,
    applications: nextApplications,
    transactions: nextTransactions,
    finalTotalPaid,
    completedReceiptId,
    completedJob,
  };
}

/**
 * Coalesces repeated background sync / prefetch triggers so bursts of actions
 * don't queue duplicate heavy fetches.
 */
export function shouldTriggerCoalescedSync(
  lastSyncAtMs: number,
  nowMs: number,
  minCooldownMs = 1500
): boolean {
  if (!Number.isFinite(lastSyncAtMs) || lastSyncAtMs <= 0) return true;
  return nowMs - lastSyncAtMs >= minCooldownMs;
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Builds a clean, standalone A4-ready HTML resume file for one-click download
 * without header overlap or web-chrome clutter.
 */
export function buildDownloadableResumeHtml(params: {
  displayName: string;
  roleLabel: string;
  city: string;
  bio: string;
  businessName?: string;
  skills: string[];
  avgRating: number;
  reviewCount: number;
  completedCount: number;
  qualifications: QualificationRecord[];
  completedJobs: Job[];
  reviews: Review[];
  resumeUrl: string;
  verifiedLabel?: string;
  commerceConfig?: PlatformCommerceConfig;
  profile?: PublicProfile | null;
}): string {
  const safeName = escapeHtml(params.displayName);
  const safeRole = escapeHtml(params.roleLabel);
  const safeCity = escapeHtml(params.city || 'India');
  const safeBio = escapeHtml(
    params.bio || `Verified member on Work Workers based in ${params.city || 'India'}.`
  );
  const safeBusiness = params.businessName ? escapeHtml(params.businessName) : '';
  const safeResumeUrl = escapeHtml(params.resumeUrl);
  const ratingText = params.avgRating > 0 ? `${params.avgRating.toFixed(1)} / 5.0` : 'New';

  const skillsHtml =
    params.skills.length > 0
      ? params.skills.map((s) => `<span class="skill">${escapeHtml(s)}</span>`).join('')
      : '<span class="muted">General Local Shifts &amp; Operations</span>';

  const qualsHtml =
    params.qualifications.length > 0
      ? `<table class="table">
          <thead><tr><th>Qualification</th><th>Institute</th><th>Roll No</th><th>Year</th><th>Result</th></tr></thead>
          <tbody>
            ${params.qualifications
              .map(
                (q) => `<tr>
                  <td><strong>${escapeHtml(q.title)}</strong> (${escapeHtml(q.level)})</td>
                  <td>${escapeHtml(q.institute)}</td>
                  <td class="mono">${escapeHtml(q.rollNumber)}</td>
                  <td class="mono">${escapeHtml(q.passingYear)}</td>
                  <td class="mono">${escapeHtml(q.gradeOrPercent || 'Verified')}</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>`
      : '<p class="muted">No verified educational records listed yet.</p>';

  const jobsHtml =
    params.completedJobs.length > 0
      ? params.completedJobs
          .slice(0, 6)
          .map(
            (j) => `<div class="item">
              <div class="row"><strong>${escapeHtml(j.title)}</strong><span class="mono">${escapeHtml(formatJobWage(j).full)}</span></div>
              <div class="muted">${escapeHtml(j.shopName)} · ${escapeHtml(j.city)}</div>
            </div>`
          )
          .join('')
      : '<p class="muted">No completed platform shifts recorded yet.</p>';

  const reviewsHtml =
    params.reviews.length > 0
      ? params.reviews
          .slice(0, 5)
          .map(
            (r) => `<div class="item">
              <div class="row"><strong>${escapeHtml(r.reviewerName)}</strong><span class="mono">${r.rating}.0 ★</span></div>
              <div class="body">${escapeHtml(r.comment)}</div>
            </div>`
          )
          .join('')
      : '<p class="muted">No verified reviews received yet.</p>';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeName} — Verified Resume | Work Workers</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0f172a;
      background: #f8fafc;
      line-height: 1.5;
    }
    .sheet {
      max-width: 820px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      padding: 28px 32px;
    }
    .header {
      border-bottom: 2px solid #0f172a;
      padding-bottom: 14px;
      margin-bottom: 18px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      flex-wrap: wrap;
    }
    h1 { margin: 0 0 4px; font-size: 24px; font-weight: 800; letter-spacing: -0.02em; }
    .sub { font-size: 13px; font-weight: 600; color: #334155; }
    .meta { font-size: 12px; color: #475569; margin-top: 4px; }
    .stats { text-align: right; font-size: 12px; color: #334155; }
    .stats div { margin-bottom: 2px; }
    h2 {
      margin: 20px 0 8px;
      font-size: 12px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #1e293b;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 4px;
    }
    p { margin: 0 0 10px; font-size: 13px; color: #334155; }
    .skills { display: flex; flex-wrap: wrap; gap: 6px; }
    .skill {
      display: inline-block;
      padding: 3px 9px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 600;
      background: #f8fafc;
    }
    .table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 6px; }
    .table th, .table td { border: 1px solid #e2e8f0; padding: 7px 9px; text-align: left; }
    .table th { background: #f1f5f9; font-weight: 700; color: #334155; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
    .item { border-bottom: 1px solid #f1f5f9; padding: 7px 0; }
    .item:last-child { border-bottom: none; }
    .row { display: flex; justify-content: space-between; gap: 10px; font-size: 12.5px; }
    .body { font-size: 12px; color: #334155; margin-top: 2px; }
    .muted { font-size: 12px; color: #64748b; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .footer {
      margin-top: 22px;
      padding-top: 10px;
      border-top: 1px solid #cbd5e1;
      font-size: 11px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }
    @media print {
      body { padding: 0; background: #fff; }
      .sheet { border: none; border-radius: 0; padding: 0; max-width: 100%; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <h1>${safeName}</h1>
        ${safeBusiness ? `<div class="sub">${safeBusiness}</div>` : ''}
        <div class="meta">${safeRole} · ${safeCity}${params.verifiedLabel ? ` · ${escapeHtml(params.verifiedLabel)}` : ''}</div>
      </div>
      <div class="stats">
        <div><strong>Rating:</strong> <span class="mono">${escapeHtml(ratingText)} (${params.reviewCount})</span></div>
        <div><strong>Completed Shifts:</strong> <span class="mono">${params.completedCount}</span></div>
      </div>
    </div>

    <h2>Professional Summary</h2>
    <p>${safeBio}</p>

    <h2>Core Skills</h2>
    <div class="skills">${skillsHtml}</div>

    <h2>Verified Qualifications</h2>
    ${qualsHtml}

    <div class="grid">
      <div>
        <h2>Completed Shift History</h2>
        ${jobsHtml}
      </div>
      <div>
        <h2>Verified Reviews</h2>
        ${reviewsHtml}
      </div>
    </div>

    <div class="footer">
      <span>Work Workers Verified Digital Resume</span>
      <span class="mono">${safeResumeUrl}</span>
    </div>
  </div>
</body>
</html>`;
}
