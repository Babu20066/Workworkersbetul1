import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Job } from '../types';
import {
  extractLocalAreaSuggestions,
  filterAndSortJobsForArea,
  resolveAreaAnchorFromQuery,
  stepNextJobOnMap,
} from './areaSearchAndStep';

function makeJob(overrides: Partial<Job> & { id: string }): Job {
  return {
    id: overrides.id,
    employerId: overrides.employerId || 'emp_1',
    employerName: overrides.employerName || 'Owner',
    shopName: overrides.shopName || 'Betul Shop',
    employerVerified: overrides.employerVerified ?? true,
    title: overrides.title || 'Helper Needed',
    category: overrides.category || 'shops',
    description: overrides.description || 'Shop counter helper',
    payAmount: overrides.payAmount || 800,
    payUnit: overrides.payUnit || 'daily',
    workersNeeded: overrides.workersNeeded || 1,
    shiftTime: overrides.shiftTime || '10 AM - 6 PM',
    address: overrides.address || 'Main Market Road, Ganj',
    landmark: overrides.landmark || 'Bus Stand Chowk',
    city: overrides.city || 'Betul, Madhya Pradesh',
    lat: overrides.lat ?? 21.9052,
    lng: overrides.lng ?? 77.9072,
    status: overrides.status || 'open',
    escrowStatus: overrides.escrowStatus || 'funded',
    isPublic: overrides.isPublic ?? true,
    createdAt: overrides.createdAt || '2026-12-17T10:00:00.000Z',
  };
}

const SAMPLE_JOBS: Job[] = [
  makeJob({
    id: 'job_ganj',
    title: 'Counter Sales Helper',
    shopName: 'Sai Electronics',
    address: 'Shop 14, Main Market Road, Ganj',
    landmark: 'Near Bus Stand Chowk',
    lat: 21.9052,
    lng: 77.9072,
    employerVerified: false,
  }),
  makeJob({
    id: 'job_sadar',
    title: 'Delivery Rider',
    shopName: 'Apna Fresh Mart',
    category: 'delivery',
    address: 'Plot 7, Sadar Bazar Main Road',
    landmark: 'State Bank ATM',
    lat: 21.9102,
    lng: 77.8942,
    employerVerified: true,
  }),
  makeJob({
    id: 'job_amla',
    title: 'AC Technician',
    shopName: 'Amla Cooling Point',
    category: 'trades',
    address: 'Station Road, Amla',
    city: 'Amla, Betul',
    lat: 21.9261,
    lng: 78.1282, // ~23 km away from Betul center
    employerVerified: true,
  }),
];

describe('areaSearchAndStep utilities', () => {
  it('extracts and ranks matching local area suggestions from jobs and presets', () => {
    const ganjMatches = extractLocalAreaSuggestions('Ganj', SAMPLE_JOBS);
    assert.ok(ganjMatches.length >= 1);
    assert.equal(ganjMatches[0].label, 'Ganj, Betul');
    assert.ok(ganjMatches[0].jobCount >= 1);

    const amlaMatches = extractLocalAreaSuggestions('Amla', SAMPLE_JOBS);
    assert.equal(amlaMatches[0].label, 'Amla, Betul');
    assert.ok(Math.abs(amlaMatches[0].lat - 21.9261) < 0.01);
  });

  it('resolves typed area query into map focus anchor coordinates', () => {
    const resolved = resolveAreaAnchorFromQuery('Sadar Bazar', SAMPLE_JOBS, 5);
    assert.ok(resolved !== null);
    assert.equal(resolved.label, 'Sadar Bazar, Betul');
    assert.equal(resolved.radiusKm, 5);
    assert.ok(Math.abs(resolved.lat - 21.9102) < 0.01);
    assert.ok(Math.abs(resolved.lng - 77.8942) < 0.01);

    const empty = resolveAreaAnchorFromQuery('   ', SAMPLE_JOBS);
    assert.equal(empty, null);
  });

  it('filters jobs within searched area radius and prioritizes nearest area jobs first', () => {
    const res = filterAndSortJobsForArea({
      jobs: SAMPLE_JOBS,
      searchQuery: '',
      searchAreaFocus: {
        label: 'Ganj, Betul',
        lat: 21.9052,
        lng: 77.9072,
        radiusKm: 5,
        source: 'preset',
      },
      userCoords: null,
      category: 'all',
      payPeriod: 'all',
      sortBy: 'nearest',
      verifiedOnly: false,
      escrowOnly: false,
      todayOnly: false,
      savedOnly: false,
      savedJobIds: new Set(),
      maxRadiusKm: 5,
    });

    // Amla (~23 km away) must be filtered out under 5 km Ganj search; Ganj job comes first
    assert.equal(res.items.length, 2);
    assert.equal(res.items[0].job.id, 'job_ganj');
    assert.equal(res.items[1].job.id, 'job_sadar');
    assert.equal(res.anchorLabel, 'Ganj, Betul');

    // Searching Amla with 5 km radius shows only Amla job
    const amlaRes = filterAndSortJobsForArea({
      jobs: SAMPLE_JOBS,
      searchQuery: '',
      searchAreaFocus: {
        label: 'Amla, Betul',
        lat: 21.9261,
        lng: 78.1282,
        radiusKm: 5,
        source: 'preset',
      },
      userCoords: null,
      category: 'all',
      payPeriod: 'all',
      sortBy: 'nearest',
      verifiedOnly: false,
      escrowOnly: false,
      todayOnly: false,
      savedOnly: false,
      savedJobIds: new Set(),
      maxRadiusKm: 5,
    });
    assert.equal(amlaRes.items.length, 1);
    assert.equal(amlaRes.items[0].job.id, 'job_amla');
  });

  it('combines keyword search with searched area filter cleanly', () => {
    const res = filterAndSortJobsForArea({
      jobs: SAMPLE_JOBS,
      searchQuery: 'Rider',
      searchAreaFocus: {
        label: 'Ganj, Betul',
        lat: 21.9052,
        lng: 77.9072,
        radiusKm: 10,
        source: 'preset',
      },
      userCoords: null,
      category: 'all',
      payPeriod: 'all',
      sortBy: 'nearest',
      verifiedOnly: false,
      escrowOnly: false,
      todayOnly: false,
      savedOnly: false,
      savedJobIds: new Set(),
      maxRadiusKm: 10,
    });
    assert.equal(res.items.length, 1);
    assert.equal(res.items[0].job.id, 'job_sadar');
  });

  it('steps forward and backward cleanly across mapped jobs for Next Job map locate', () => {
    const first = stepNextJobOnMap(SAMPLE_JOBS, null, 1);
    assert.ok(first);
    assert.equal(first.job.id, 'job_ganj');
    assert.equal(first.index, 0);
    assert.equal(first.total, 3);

    const second = stepNextJobOnMap(SAMPLE_JOBS, first.job.id, 1);
    assert.ok(second);
    assert.equal(second.job.id, 'job_sadar');
    assert.equal(second.index, 1);

    const third = stepNextJobOnMap(SAMPLE_JOBS, second.job.id, 1);
    assert.ok(third);
    assert.equal(third.job.id, 'job_amla');
    assert.equal(third.index, 2);

    const wrapped = stepNextJobOnMap(SAMPLE_JOBS, third.job.id, 1);
    assert.ok(wrapped);
    assert.equal(wrapped.job.id, 'job_ganj');
    assert.equal(wrapped.index, 0);

    const prevFromFirst = stepNextJobOnMap(SAMPLE_JOBS, first.job.id, -1);
    assert.ok(prevFromFirst);
    assert.equal(prevFromFirst.job.id, 'job_amla');
    assert.equal(prevFromFirst.index, 2);
  });
});
