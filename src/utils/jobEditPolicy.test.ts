import test from 'node:test';
import assert from 'node:assert/strict';
import type { Application, Job } from '../types';
import { buildSafeJobUpdatePayload, resolveJobEditPolicy } from './jobEditPolicy';

const baseJob: Job = {
  id: 'job_policy_1',
  employerId: 'emp_1',
  employerName: 'Rao Store',
  employerVerified: true,
  shopName: 'Rao General Store',
  title: 'Counter Helper',
  description: 'Original work details',
  category: 'shops',
  payAmount: 750,
  payUnit: 'daily',
  wage_range: { min: 750, max: 900, period: 'daily', label: '₹750–₹900/day' },
  shiftTime: '10 AM - 6 PM',
  workersNeeded: 2,
  city: 'Betul',
  address: 'Old Market',
  landmark: 'Near Clock Tower',
  lat: 21.9,
  lng: 77.9,
  skills: ['Billing'],
  requiredQualifications: ['10th Pass'],
  qualificationNote: 'Basic maths',
  contactVisibility: 'after_approval',
  employerContactPhone: '9876543210',
  workPhotos: [],
  status: 'open',
  escrowStatus: 'unfunded',
  isPublic: true,
  createdAt: '2026-12-17T10:00:00.000Z',
  updatedAt: '2026-12-17T10:00:00.000Z',
};

const sampleApp: Application = {
  id: 'app_1',
  jobId: 'job_policy_1',
  jobTitle: 'Counter Helper',
  employerId: 'emp_1',
  workerId: 'wrk_1',
  workerName: 'Aman',
  workerVerified: true,
  workerPhone: '9999999999',
  note: 'Ready',
  eta: '10 mins',
  status: 'pending',
  createdAt: '2026-12-17T10:15:00.000Z',
  updatedAt: '2026-12-17T10:15:00.000Z',
};

test('resolveJobEditPolicy allows full edit only before any application request arrives', () => {
  const before = resolveJobEditPolicy(baseJob, []);
  assert.equal(before.mode, 'full');
  assert.equal(before.canShowGenericEdit, true);

  const afterRequest = resolveJobEditPolicy(baseJob, [sampleApp]);
  assert.equal(afterRequest.mode, 'restricted_after_request');
  assert.equal(afterRequest.canShowGenericEdit, false);
  assert.equal(afterRequest.canShowLimitedDetailsEdit, true);
  assert.equal(afterRequest.applicantsCount, 1);

  const completed = resolveJobEditPolicy({ ...baseJob, status: 'completed' }, [sampleApp]);
  assert.equal(completed.mode, 'locked');
  assert.equal(completed.canShowGenericEdit, false);
  assert.equal(completed.canShowLimitedDetailsEdit, false);
});

test('buildSafeJobUpdatePayload blocks pay/title/shift changes after an application request while allowing details, workersNeeded (>= hired count), location, and optional phone', () => {
  const tamperedAttempt = buildSafeJobUpdatePayload(
    baseJob,
    {
      title: 'TAMPERED LOWER ROLE',
      shopName: 'Fake Shop',
      category: 'delivery',
      description: 'Updated clear shift instructions and inventory shelf help.',
      payAmount: 150,
      payUnit: 'hourly',
      wage_range: { min: 150, max: 150, period: 'hourly', label: '₹150/hr' },
      workersNeeded: 10,
      shiftTime: '12 AM - 12 PM',
      address: 'New Civil Lines Shop No. 4',
      landmark: 'Opposite District Hospital',
      city: 'Betul',
      lat: 21.912,
      lng: 77.912,
      skills: ['Tally'],
      requiredQualifications: ['Graduate'],
      qualificationNote: 'Changed note',
      contactVisibility: 'public',
      employerContactPhone: '9111122222',
      workPhotos: [],
    },
    'restricted_after_request',
    1
  );

  assert.ok(tamperedAttempt);
  // Locked fields remain strictly preserved from baseJob
  assert.equal(tamperedAttempt.title, 'Counter Helper');
  assert.equal(tamperedAttempt.shopName, 'Rao General Store');
  assert.equal(tamperedAttempt.category, 'shops');
  assert.equal(tamperedAttempt.payAmount, 750);
  assert.equal(tamperedAttempt.payUnit, 'daily');
  assert.equal(tamperedAttempt.shiftTime, '10 AM - 6 PM');
  assert.deepEqual(tamperedAttempt.skills, ['Billing']);

  // workersNeeded is editable and clamped to [acceptedCount, 50]
  assert.equal(tamperedAttempt.workersNeeded, 10);
  const clampedDown = buildSafeJobUpdatePayload(
    baseJob,
    { ...tamperedAttempt, workersNeeded: 1 },
    'restricted_after_request',
    2
  );
  assert.equal(clampedDown?.workersNeeded, 2);

  // Allowed fields update cleanly
  assert.equal(
    tamperedAttempt.description,
    'Updated clear shift instructions and inventory shelf help.'
  );
  assert.equal(tamperedAttempt.address, 'New Civil Lines Shop No. 4');
  assert.equal(tamperedAttempt.landmark, 'Opposite District Hospital');
  assert.equal(tamperedAttempt.lat, 21.912);
  assert.equal(tamperedAttempt.lng, 77.912);
  assert.equal(tamperedAttempt.contactVisibility, 'public');
  assert.equal(tamperedAttempt.employerContactPhone, '9111122222');

  // Locked job rejects updates completely
  assert.equal(buildSafeJobUpdatePayload(baseJob, tamperedAttempt, 'locked'), null);
});
