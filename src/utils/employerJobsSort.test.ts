import test from 'node:test';
import assert from 'node:assert/strict';
import type { Application, Job } from '../types';
import { filterEmployerJobs, sortEmployerJobs } from './employerJobsSort';

const makeJob = (overrides: Partial<Job>): Job => ({
  id: 'job_base',
  employerId: 'emp_1',
  employerName: 'Shop Owner',
  employerVerified: true,
  shopName: 'Rao Mart',
  title: 'Helper',
  category: 'shops',
  description: 'Assist at counter',
  payAmount: 700,
  payUnit: 'daily',
  workersNeeded: 1,
  shiftTime: '10 AM - 6 PM',
  address: 'Main Road',
  landmark: 'Bus Stand',
  city: 'Betul',
  lat: 21.9,
  lng: 77.9,
  status: 'open',
  escrowStatus: 'unfunded',
  isPublic: true,
  createdAt: '2026-12-17T08:00:00.000Z',
  updatedAt: '2026-12-17T08:00:00.000Z',
  ...overrides,
});

const makeApp = (overrides: Partial<Application>): Application => ({
  id: 'app_1',
  jobId: 'job_base',
  jobTitle: 'Helper',
  employerId: 'emp_1',
  workerId: 'wrk_1',
  workerName: 'Ravi',
  workerVerified: true,
  note: 'Ready',
  eta: '15m',
  status: 'pending',
  createdAt: '2026-12-17T09:00:00.000Z',
  updatedAt: '2026-12-17T09:00:00.000Z',
  ...overrides,
});

test('sortEmployerJobs places pending-request jobs at the very top and completed jobs strictly last', () => {
  const completedJob = makeJob({
    id: 'job_completed',
    status: 'completed',
    completedAt: '2026-12-17T18:00:00.000Z',
    updatedAt: '2026-12-17T18:00:00.000Z',
  });
  const openNoRequests = makeJob({
    id: 'job_open_no_req',
    status: 'open',
    updatedAt: '2026-12-17T15:00:00.000Z',
  });
  const assignedJob = makeJob({
    id: 'job_assigned',
    status: 'assigned',
    assignedWorkerId: 'wrk_9',
    updatedAt: '2026-12-17T14:00:00.000Z',
  });
  const openWithOnePending = makeJob({
    id: 'job_pending_1',
    status: 'open',
    updatedAt: '2026-12-17T10:00:00.000Z',
  });
  const openWithTwoPending = makeJob({
    id: 'job_pending_2',
    status: 'open',
    updatedAt: '2026-12-17T09:00:00.000Z',
  });

  const apps: Application[] = [
    makeApp({ id: 'a1', jobId: 'job_pending_1', workerId: 'w1', status: 'pending' }),
    makeApp({ id: 'a2', jobId: 'job_pending_2', workerId: 'w2', status: 'pending' }),
    makeApp({ id: 'a3', jobId: 'job_pending_2', workerId: 'w3', status: 'pending' }),
    makeApp({ id: 'a4', jobId: 'job_assigned', workerId: 'wrk_9', status: 'accepted' }),
    makeApp({ id: 'a5', jobId: 'job_completed', workerId: 'wrk_10', status: 'completed' }),
  ];

  const sorted = sortEmployerJobs(
    [completedJob, openNoRequests, assignedJob, openWithOnePending, openWithTwoPending],
    apps
  );

  assert.deepEqual(
    sorted.map((j) => j.id),
    ['job_pending_2', 'job_pending_1', 'job_open_no_req', 'job_assigned', 'job_completed']
  );

  assert.deepEqual(
    filterEmployerJobs(sorted, apps, 'pending_requests').map((j) => j.id),
    ['job_pending_2', 'job_pending_1']
  );
  assert.deepEqual(
    filterEmployerJobs(sorted, apps, 'completed').map((j) => j.id),
    ['job_completed']
  );
});
