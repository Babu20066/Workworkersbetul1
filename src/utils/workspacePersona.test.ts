import test from 'node:test';
import assert from 'node:assert/strict';
import type { Job } from '../types';
import {
  filterJobsForPersonaMap,
  getPersonaSidebarSpec,
  getPersonaUiConfig,
  isJobVisibleForPersona,
  resolveWorkspacePersona,
} from './workspacePersona';

function makeJob(id: string, employerId: string, shopName: string): Job {
  return {
    id,
    employerId,
    employerName: shopName,
    shopName,
    employerVerified: true,
    title: `Shift ${id}`,
    category: 'shops',
    description: 'Local shift work',
    payAmount: 700,
    payUnit: 'daily',
    workersNeeded: 1,
    shiftTime: '9 AM - 6 PM',
    address: `${shopName}, Main Market`,
    landmark: 'Near Bus Stand',
    city: 'Betul, Madhya Pradesh',
    lat: 21.9018,
    lng: 77.9017,
    status: 'open',
    escrowStatus: 'funded',
    isPublic: true,
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
  };
}

test('resolveWorkspacePersona distinguishes admin, worker, and hiring employer identities', () => {
  assert.equal(resolveWorkspacePersona({ isAdmin: true, networkIdentity: 'worker' }), 'admin');
  assert.equal(resolveWorkspacePersona({ isAdmin: false, networkIdentity: 'worker' }), 'worker');
  assert.equal(resolveWorkspacePersona({ isAdmin: false, networkIdentity: 'shop_owner' }), 'employer');
  assert.equal(resolveWorkspacePersona({ isAdmin: false, networkIdentity: 'contractor' }), 'employer');
  assert.equal(resolveWorkspacePersona({ isAdmin: false, networkIdentity: 'employee' }), 'employer');
  assert.equal(resolveWorkspacePersona({ isAdmin: false, networkIdentity: 'freelancer' }), 'employer');
  assert.equal(
    resolveWorkspacePersona({ isAdmin: false, networkIdentity: 'employee', workIntent: 'work' }),
    'worker'
  );
  assert.equal(
    resolveWorkspacePersona({ isAdmin: false, networkIdentity: 'freelancer', workIntent: 'work' }),
    'worker'
  );
  assert.equal(
    resolveWorkspacePersona({ isAdmin: false, networkIdentity: 'freelancer', workIntent: 'hire' }),
    'employer'
  );
});

test('filterJobsForPersonaMap strictly hides competitor shops from employers and returns empty if unauthenticated', () => {
  const jobs = [
    makeJob('j1', 'emp_me', 'My Own Hardware Shop'),
    makeJob('j2', 'emp_rival_1', 'Rival Electronics Shop'),
    makeJob('j3', 'emp_rival_2', 'Competitor Grocery Store'),
  ];

  const employerVisible = filterJobsForPersonaMap({
    jobs,
    persona: 'employer',
    uid: 'emp_me',
  });
  assert.equal(employerVisible.length, 1);
  assert.equal(employerVisible[0].id, 'j1');
  assert.equal(employerVisible[0].shopName, 'My Own Hardware Shop');

  const unauthEmployerVisible = filterJobsForPersonaMap({
    jobs,
    persona: 'employer',
    uid: '',
  });
  assert.equal(unauthEmployerVisible.length, 0);
});

test('filterJobsForPersonaMap allows workers and admins to see all available map pins', () => {
  const jobs = [
    makeJob('j1', 'emp_a', 'Shop A'),
    makeJob('j2', 'emp_b', 'Shop B'),
  ];

  assert.equal(filterJobsForPersonaMap({ jobs, persona: 'worker', uid: 'worker_1' }).length, 2);
  assert.equal(filterJobsForPersonaMap({ jobs, persona: 'admin', uid: 'admin_1' }).length, 2);
});

test('isJobVisibleForPersona guards single-job selection & deep links for employers', () => {
  const rivalJob = makeJob('j_rival', 'other_shop', 'Rival Shop');
  const ownJob = makeJob('j_own', 'my_shop', 'My Shop');

  assert.equal(isJobVisibleForPersona({ job: rivalJob, persona: 'employer', uid: 'my_shop' }), false);
  assert.equal(isJobVisibleForPersona({ job: ownJob, persona: 'employer', uid: 'my_shop' }), true);
  assert.equal(isJobVisibleForPersona({ job: rivalJob, persona: 'worker', uid: 'w1' }), true);
});

test('getPersonaUiConfig and getPersonaSidebarSpec return tailored labels, defaults, and FAB flags', () => {
  const workerUi = getPersonaUiConfig('worker');
  const employerUi = getPersonaUiConfig('employer', 'Shop Owner');
  const adminUi = getPersonaUiConfig('admin');

  assert.equal(workerUi.showPostJobFab, false);
  assert.equal(workerUi.myWorkDefaultTab, 'shifts');
  assert.equal(workerUi.defaultNetworkFilter, 'all');

  assert.equal(employerUi.showPostJobFab, true);
  assert.equal(employerUi.myWorkDefaultTab, 'hiring');
  assert.equal(employerUi.defaultNetworkFilter, 'worker');
  assert.match(employerUi.mapTitle, /My Shop/i);
  assert.match(employerUi.mapEmptySubtitle, /Other shops are kept hidden/i);

  assert.equal(adminUi.mapTitle, 'Operations Map');

  assert.equal(getPersonaSidebarSpec('worker').postJobCta, null);
  assert.equal(getPersonaSidebarSpec('employer').postJobCta, 'Post New Job / Shift');
  assert.equal(getPersonaSidebarSpec('employer').network, 'Find Workers');
  assert.equal(getPersonaSidebarSpec('worker').explore, 'Find Shifts');
});
