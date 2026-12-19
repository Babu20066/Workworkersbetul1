import test from 'node:test';
import assert from 'node:assert/strict';
import { buildJobCategoryGroups, normalizeJobCategory } from './jobGroups.ts';
import type { Job } from '../types.ts';

function makeJob(overrides: Partial<Job> & { id: string }): Job {
  const base: Job = {
    id: overrides.id,
    employerId: 'emp1',
    employerName: 'Shop',
    employerVerified: false,
    shopName: 'Demo Shop',
    title: 'Demo Role',
    category: 'shops',
    description: 'desc',
    payAmount: 500,
    payUnit: 'daily',
    workersNeeded: 1,
    shiftTime: 'Today',
    address: 'Ganj, Betul',
    landmark: 'Near Bus Stand',
    city: 'Betul',
    lat: 21.905,
    lng: 77.907,
    status: 'open',
    escrowStatus: 'unfunded',
    isPublic: true,
    createdAt: new Date().toISOString(),
  };
  return Object.assign(base, overrides);
}

test('normalizeJobCategory maps aliases cleanly', () => {
  assert.equal(normalizeJobCategory({ category: 'shops' }), 'shops');
  assert.equal(normalizeJobCategory({ category: 'retail' as Job['category'] }), 'shops');
  assert.equal(normalizeJobCategory({ category: 'skilled' as Job['category'] }), 'trades');
  assert.equal(normalizeJobCategory({ category: 'trade' as Job['category'] }), 'trades');
  assert.equal(normalizeJobCategory({ category: 'delivery' }), 'delivery');
  assert.equal(normalizeJobCategory({ category: 'unknown' as Job['category'] }), 'other');
});

test('buildJobCategoryGroups groups jobs with counts, pay range, nearestKm and sorts largest first', () => {
  const labels = {
    shops: 'Shops',
    trades: 'Trades',
    delivery: 'Delivery',
    cleaning: 'Cleaning',
    office: 'Office',
    other: 'Other',
  };
  const groups = buildJobCategoryGroups(
    [
      { job: makeJob({ id: '1', category: 'shops', title: 'Cashier', payAmount: 400, employerVerified: true }), distanceKm: 2.2, matchesSearchedAreaText: false },
      { job: makeJob({ id: '2', category: 'shops', title: 'Helper', payAmount: 700, escrowStatus: 'funded' }), distanceKm: 0.8, matchesSearchedAreaText: false },
      { job: makeJob({ id: '3', category: 'delivery', title: 'Rider', payAmount: 900, payUnit: 'daily' }), distanceKm: 1.5, matchesSearchedAreaText: false },
    ],
    labels
  );

  assert.equal(groups.length, 2);
  assert.equal(groups[0].id, 'shops');
  assert.equal(groups[0].count, 2);
  assert.equal(groups[0].minPay, 400);
  assert.equal(groups[0].maxPay, 700);
  assert.equal(groups[0].verifiedCount, 1);
  assert.equal(groups[0].escrowCount, 1);
  assert.equal(groups[0].nearestKm, 0.8);
  assert.deepEqual(groups[0].previewTitles, ['Cashier', 'Helper']);
  assert.equal(groups[1].id, 'delivery');
  assert.equal(groups[1].count, 1);
});
