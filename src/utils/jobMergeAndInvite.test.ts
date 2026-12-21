import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildJobInviteNotificationPayload,
  mergeApplicationLists,
  mergeMarketplaceJobs,
} from './jobMergeAndInvite';
import type { Application, Job } from '../types';

function makeJob(overrides: Partial<Job>): Job {
  return {
    id: 'job_1',
    employerId: 'emp_1',
    employerName: 'Shop Owner',
    shopName: 'Betul Hardware',
    employerVerified: true,
    title: 'Shop Assistant',
    category: 'shops',
    description: 'Help customers',
    payAmount: 500,
    payUnit: 'daily',
    workersNeeded: 1,
    shiftTime: '9 AM - 6 PM',
    address: 'Main Road',
    landmark: '',
    city: 'Betul',
    lat: 21.9,
    lng: 77.9,
    skills: [],
    contactVisibility: 'after_approval',
    status: 'open',
    escrowStatus: 'unfunded',
    isPublic: true,
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: '2026-12-20T10:00:00.000Z',
    ...overrides,
  };
}

function makeApp(overrides: Partial<Application>): Application {
  return {
    id: 'app_1',
    jobId: 'job_1',
    jobTitle: 'Shop Assistant',
    employerId: 'emp_1',
    workerId: 'wrk_1',
    workerName: 'Rahul',
    workerVerified: true,
    note: 'Ready to work',
    eta: '20 min',
    status: 'pending',
    createdAt: '2026-12-20T10:05:00.000Z',
    updatedAt: '2026-12-20T10:05:00.000Z',
    ...overrides,
  };
}

test('mergeMarketplaceJobs keeps approved Firestore job over stale Apps Script open row', () => {
  const staleEmployerJob = makeJob({
    status: 'open',
    isPublic: true,
    updatedAt: '2026-12-20T10:00:00.000Z',
  });
  const approvedFirestoreJob = makeJob({
    status: 'assigned',
    isPublic: false,
    assignedWorkerId: 'wrk_1',
    assignedWorkerName: 'Rahul',
    escrowStatus: 'waived',
    updatedAt: '2026-12-20T10:01:00.000Z',
  });

  const merged = mergeMarketplaceJobs({
    publicJobs: [staleEmployerJob],
    employerJobs: [staleEmployerJob],
    firestoreJobs: [approvedFirestoreJob],
  });

  assert.equal(merged.length, 1);
  assert.equal(merged[0].status, 'assigned');
  assert.equal(merged[0].assignedWorkerId, 'wrk_1');
  assert.equal(merged[0].isPublic, false);
});

test('mergeMarketplaceJobs preserves optimistic assigned job when stale Firestore open snapshot arrives', () => {
  const optimisticAssigned = makeJob({
    status: 'assigned',
    isPublic: false,
    assignedWorkerId: 'wrk_1',
    updatedAt: '2026-12-20T10:02:00.000Z',
  });
  const staleFirestoreOpen = makeJob({
    status: 'open',
    isPublic: true,
    updatedAt: '2026-12-20T10:01:00.000Z',
  });

  const merged = mergeMarketplaceJobs({
    publicJobs: [],
    employerJobs: [optimisticAssigned],
    firestoreJobs: [staleFirestoreOpen],
  });

  assert.equal(merged[0].status, 'assigned');
  assert.equal(merged[0].assignedWorkerId, 'wrk_1');
});

test('mergeApplicationLists prevents accepted application from regressing to pending', () => {
  const acceptedApp = makeApp({
    status: 'accepted',
    updatedAt: '2026-12-20T10:10:00.000Z',
  });
  const stalePending = makeApp({
    status: 'pending',
    updatedAt: '2026-12-20T10:05:00.000Z',
  });

  const merged = mergeApplicationLists({
    baseApps: [acceptedApp],
    firestoreApps: [stalePending],
  });

  assert.equal(merged.length, 1);
  assert.equal(merged[0].status, 'accepted');
});

test('buildJobInviteNotificationPayload produces rule-compliant Firestore notification', () => {
  const payload = buildJobInviteNotificationPayload({
    job: {
      id: 'job_99',
      title: 'Delivery Rider',
      shopName: 'Fast Mart',
      city: 'Betul',
    },
    workerUid: 'wrk_7',
    employerId: 'emp_3',
    employerName: 'Anil',
    note: 'Please join by 10 AM',
  });

  assert.equal(payload.userId, 'wrk_7');
  assert.equal(payload.senderUid, 'emp_3');
  assert.equal(payload.type, 'job_invite');
  assert.equal(payload.read, false);
  assert.equal(payload.targetView, 'explore');
  assert.equal(payload.jobId, 'job_99');
  assert.ok(payload.title.length <= 120);
  assert.ok(payload.message.length <= 500);
  assert.match(payload.message, /Please join by 10 AM/);
});
