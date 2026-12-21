import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStorageBreakdownReport,
  findOneYearInactiveUsers,
  formatStorageBytes,
  isAdminProtectedAccount,
} from './adminStorageAndReset';
import type { PublicProfile } from '../types';

test('findOneYearInactiveUsers detects >= 365 days inactive users and strictly spares Admin accounts', () => {
  const nowMs = Date.parse('2026-12-20T00:00:00.000Z');
  const users: PublicProfile[] = [
    {
      uid: 'u_stale_worker',
      displayName: 'Old Worker',
      email: 'oldworker@example.com',
      role: 'user',
      verificationStatus: 'unverified',
      accountStatus: 'active',
      isPublic: true,
      ratingAvg: 0,
      ratingCount: 0,
      completedJobs: 0,
      lastLoginAt: '2025-10-01T00:00:00.000Z',
    },
    {
      uid: 'u_active_worker',
      displayName: 'Recent Worker',
      email: 'recent@example.com',
      role: 'user',
      verificationStatus: 'verified',
      accountStatus: 'active',
      isPublic: true,
      ratingAvg: 5,
      ratingCount: 2,
      completedJobs: 2,
      lastWorkAt: '2026-08-01T00:00:00.000Z',
    },
    {
      uid: 'u_prime_admin',
      displayName: 'Prime Admin',
      email: 'partebhupendra8989@gmail.com',
      role: 'admin',
      isAdmin: true,
      isPrimeAdmin: true,
      verificationStatus: 'verified',
      accountStatus: 'active',
      isPublic: false,
      ratingAvg: 5,
      ratingCount: 0,
      completedJobs: 0,
      lastLoginAt: '2024-01-01T00:00:00.000Z',
    },
  ];

  const inactive = findOneYearInactiveUsers(users, nowMs);
  assert.deepEqual(inactive.map((u) => u.uid), ['u_stale_worker']);
  assert.equal(isAdminProtectedAccount(users[2]), true);
  assert.equal(isAdminProtectedAccount(users[0]), false);
});

test('buildStorageBreakdownReport separates Firebase, Google Sheets, and Google Drive storage metrics', () => {
  const nowMs = Date.parse('2026-12-20T00:00:00.000Z');
  const report = buildStorageBreakdownReport({
    publicUsers: [
      {
        uid: 'u1',
        displayName: 'Asha',
        role: 'user',
        verificationStatus: 'verified',
        accountStatus: 'active',
        isPublic: true,
        ratingAvg: 4.5,
        ratingCount: 2,
        completedJobs: 3,
        lastLoginAt: '2025-01-01T00:00:00.000Z',
      },
      {
        uid: 'admin1',
        displayName: 'Admin',
        email: 'partebhupendra8989@gmail.com',
        role: 'admin',
        isAdmin: true,
        isPrimeAdmin: true,
        verificationStatus: 'verified',
        accountStatus: 'active',
        isPublic: false,
        ratingAvg: 5,
        ratingCount: 0,
        completedJobs: 0,
        lastLoginAt: '2026-12-19T00:00:00.000Z',
      },
    ],
    jobs: [],
    applications: [],
    transactions: [],
    paymentRequests: [],
    reviews: [],
    notifications: [],
    driveFiles: [
      {
        id: 'drv_1',
        ownerUid: 'u1',
        category: 'kyc_document',
        name: 'aadhaar.jpg',
        mimeType: 'image/jpeg',
        size: '512000',
        webViewLink: 'https://drive.google.com/file/d/drv_1/view',
      },
    ],
    nowMs,
  });

  assert.ok(report.firebase.totalBytes > 0);
  assert.ok(report.sheets.totalBytes > 0);
  assert.equal(report.drive.totalBytes, 512000);
  assert.equal(report.drive.mediaCount, 1);
  assert.equal(report.inactiveOneYearUsersCount, 1);
  assert.equal(report.adminProtectedCount, 1);
  assert.equal(formatStorageBytes(512000), '500 KB');
});
