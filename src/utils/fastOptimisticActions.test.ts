import test from 'node:test';
import assert from 'node:assert/strict';
import type { Application, Job, Transaction } from '../types';
import {
  buildDownloadableResumeHtml,
  buildOptimisticCompletionState,
  buildOptimisticHireState,
  shouldTriggerCoalescedSync,
  validateAndApplyOptimisticOtpPass,
} from './fastOptimisticActions';
import { resolveEmployerPayoutPin, resolveShiftCheckInPin } from './marketplaceTrust';

const sampleJob: Job = {
  id: 'job_fast_1',
  employerId: 'emp_1',
  employerName: 'Rao Store',
  employerVerified: true,
  shopName: 'Rao General Store',
  title: 'Shop Helper',
  description: 'Assist customers with billing and packing.',
  category: 'shops',
  payAmount: 600,
  payUnit: 'daily',
  shiftTime: '10 AM - 6 PM',
  workersNeeded: 1,
  city: 'Betul',
  address: 'Main Market Road',
  landmark: 'Near Bus Stand',
  lat: 21.9,
  lng: 77.9,
  status: 'open',
  escrowStatus: 'unfunded',
  isPublic: true,
  createdAt: '2026-12-17T10:00:00.000Z',
  updatedAt: '2026-12-17T10:00:00.000Z',
};

const sampleApp: Application = {
  id: 'app_fast_1',
  jobId: 'job_fast_1',
  jobTitle: 'Shop Helper',
  employerId: 'emp_1',
  workerId: 'wrk_1',
  workerName: 'Amit Verma',
  workerVerified: true,
  workerPhone: '9876543210',
  note: 'Ready immediately',
  eta: '15 mins',
  status: 'pending',
  createdAt: '2026-12-17T10:05:00.000Z',
  updatedAt: '2026-12-17T10:05:00.000Z',
};

test('buildOptimisticHireState immediately assigns worker, generates passes, and reserves escrow', () => {
  const result = buildOptimisticHireState({
    job: sampleJob,
    application: sampleApp,
    employerId: 'emp_1',
    jobs: [sampleJob],
    applications: [sampleApp],
    transactions: [],
    jobAcceptanceFeePercent: 2,
    nowIso: '2026-12-17T10:10:00.000Z',
  });

  assert.equal(result.jobs[0].status, 'assigned');
  assert.equal(result.jobs[0].isPublic, false);
  assert.equal(result.jobs[0].escrowStatus, 'funded');
  assert.equal(result.jobs[0].assignedWorkerId, 'wrk_1');
  assert.equal(result.jobs[0].checkInPin, result.passes.checkInPin);
  assert.equal(result.applications[0].status, 'accepted');
  assert.equal(result.feeAmount, 12);
  assert.equal(result.transactions.length, 2);
  assert.equal(result.allSlotsFilled, true);
});

test('buildOptimisticHireState keeps multi-worker jobs open & public until hiredCount reaches workersNeeded', () => {
  const multiJob: Job = { ...sampleJob, id: 'job_multi_2', workersNeeded: 2 };
  const app1: Application = { ...sampleApp, id: 'app_m1', jobId: 'job_multi_2', workerId: 'wrk_1', workerName: 'Amit' };
  const app2: Application = { ...sampleApp, id: 'app_m2', jobId: 'job_multi_2', workerId: 'wrk_2', workerName: 'Rohan' };

  const afterFirst = buildOptimisticHireState({
    job: multiJob,
    application: app1,
    employerId: 'emp_1',
    jobs: [multiJob],
    applications: [app1, app2],
    transactions: [],
    jobAcceptanceFeePercent: 2,
    nowIso: '2026-12-17T10:10:00.000Z',
  });

  assert.equal(afterFirst.hiredCount, 1);
  assert.equal(afterFirst.allSlotsFilled, false);
  assert.equal(afterFirst.jobs[0].status, 'open');
  assert.equal(afterFirst.jobs[0].isPublic, true);

  const afterSecond = buildOptimisticHireState({
    job: afterFirst.jobs[0],
    application: app2,
    employerId: 'emp_1',
    jobs: afterFirst.jobs,
    applications: afterFirst.applications,
    transactions: afterFirst.transactions,
    jobAcceptanceFeePercent: 2,
    nowIso: '2026-12-17T10:15:00.000Z',
  });

  assert.equal(afterSecond.hiredCount, 2);
  assert.equal(afterSecond.allSlotsFilled, true);
  assert.equal(afterSecond.jobs[0].status, 'assigned');
  assert.equal(afterSecond.jobs[0].isPublic, false);
});

test('validateAndApplyOptimisticOtpPass verifies Arrival CHK PIN & Payout PAY PIN immediately', () => {
  const assignedJob: Job = {
    ...sampleJob,
    status: 'assigned',
    assignedWorkerId: 'wrk_1',
    assignedWorkerName: 'Amit Verma',
  };
  const chkPin = resolveShiftCheckInPin(assignedJob);
  const payPin = resolveEmployerPayoutPin(assignedJob);

  const wrongCheck = validateAndApplyOptimisticOtpPass({
    job: assignedJob,
    phase: 'CHK',
    enteredPin: '0000' === chkPin ? '1111' : '0000',
    jobs: [assignedJob],
  });
  assert.equal(wrongCheck.valid, false);
  assert.ok(wrongCheck.error);

  const okCheck = validateAndApplyOptimisticOtpPass({
    job: assignedJob,
    phase: 'CHK',
    enteredPin: chkPin,
    jobs: [assignedJob],
    nowIso: '2026-12-17T11:00:00.000Z',
  });
  assert.equal(okCheck.valid, true);
  assert.equal(okCheck.jobs[0].status, 'in_progress');
  assert.equal(okCheck.jobs[0].checkedInAt, '2026-12-17T11:00:00.000Z');

  const okPay = validateAndApplyOptimisticOtpPass({
    job: okCheck.jobs[0],
    phase: 'PAY',
    enteredPin: payPin,
    jobs: okCheck.jobs,
    nowIso: '2026-12-17T18:00:00.000Z',
  });
  assert.equal(okPay.valid, true);
  assert.equal(okPay.jobs[0].payoutVerifiedAt, '2026-12-17T18:00:00.000Z');
});

test('buildOptimisticCompletionState produces receipt and escrow release immediately', () => {
  const heldTx: Transaction = {
    id: 'tx_held_1',
    fromUid: 'emp_1',
    toUid: 'wrk_1',
    participantIds: ['emp_1', 'wrk_1'],
    jobId: 'job_fast_1',
    type: 'escrow_lock',
    method: 'wallet',
    amount: 600,
    status: 'held',
    reference: 'ESC-FAST',
    label: 'Escrow',
    createdAt: '2026-12-17T10:10:00.000Z',
    updatedAt: '2026-12-17T10:10:00.000Z',
  };

  const out = buildOptimisticCompletionState({
    job: { ...sampleJob, status: 'in_progress', assignedWorkerId: 'wrk_1' },
    applicationId: 'app_fast_1',
    employerId: 'emp_1',
    workerId: 'wrk_1',
    heldTxId: 'tx_held_1',
    finalAdjustmentAmount: 50,
    finalAdjustmentNote: 'Overtime bonus',
    jobs: [{ ...sampleJob, status: 'in_progress', assignedWorkerId: 'wrk_1' }],
    applications: [{ ...sampleApp, status: 'accepted' }],
    transactions: [heldTx],
  });

  assert.equal(out.jobs[0].status, 'completed');
  assert.equal(out.jobs[0].escrowStatus, 'released');
  assert.equal(out.finalTotalPaid, 650);
  assert.equal(out.applications[0].status, 'completed');
  assert.equal(out.transactions[0].type, 'escrow_release');
});

test('shouldTriggerCoalescedSync throttles back-to-back sync bursts within cooldown window', () => {
  assert.equal(shouldTriggerCoalescedSync(0, 5000, 1500), true);
  assert.equal(shouldTriggerCoalescedSync(4000, 4800, 1500), false);
  assert.equal(shouldTriggerCoalescedSync(4000, 5600, 1500), true);
});

test('buildDownloadableResumeHtml outputs clean A4 self-contained printable HTML', () => {
  const html = buildDownloadableResumeHtml({
    displayName: 'Amit <Verma>',
    roleLabel: 'Skilled Worker',
    city: 'Betul',
    bio: 'Reliable electrician & helper.',
    skills: ['Wiring', 'Billing'],
    avgRating: 4.8,
    reviewCount: 4,
    completedCount: 5,
    qualifications: [],
    completedJobs: [sampleJob],
    reviews: [],
    resumeUrl: 'https://workworkers.app/?resume=wrk_1',
  });

  assert.ok(html.includes('Amit &lt;Verma&gt;'));
  assert.ok(html.includes('@page { size: A4; margin: 14mm; }'));
  assert.ok(html.includes('Work Workers Verified Digital Resume'));
});
