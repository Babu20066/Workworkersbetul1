import test from 'node:test';
import assert from 'node:assert/strict';
import type { PlatformCommerceConfig, PublicProfile } from '../types';
import {
  checkJobApplicationEligibility,
  DEFAULT_COMMERCE_CONFIG,
  mergeSubscriptionControlConfig,
  parseCommerceConfigFromPublicConfig,
} from './commerceAndProfile';

function makeProfile(overrides: Partial<PublicProfile> = {}): PublicProfile {
  return {
    uid: 'usr_test_1',
    displayName: 'Test Worker',
    role: 'user',
    networkIdentity: 'worker',
    city: 'Betul',
    skills: [],
    verificationStatus: 'unverified',
    subscriptionStatus: 'none',
    ratingAvg: 0,
    ratingCount: 0,
    completedJobs: 0,
    accountStatus: 'active',
    availableForWork: true,
    isPublic: true,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

test('parseCommerceConfigFromPublicConfig preserves ₹0 subscription plans without forcing 99', () => {
  const parsed = parseCommerceConfigFromPublicConfig({
    COMMERCE_PLANS_JSON: JSON.stringify([
      {
        id: 'free_pro',
        name: 'Zero Cost Access',
        tagline: 'Free plan',
        durationDays: 30,
        priceInr: 0,
        features: ['Full access'],
        isActive: true,
      },
    ]),
  });
  assert.equal(parsed.subscriptionPlans[0].priceInr, 0);
});

test('checkJobApplicationEligibility unlocks subscription gate when masterEnabled is false but still enforces mandatory Aadhaar KYC', () => {
  const baseCtrl = mergeSubscriptionControlConfig(DEFAULT_COMMERCE_CONFIG.subscriptionControl);
  const config: PlatformCommerceConfig = {
    ...DEFAULT_COMMERCE_CONFIG,
    subscriptionControl: {
      ...baseCtrl,
      masterEnabled: false,
      requireKycWithSubscription: true,
      roles: {
        ...baseCtrl.roles,
        worker: {
          ...baseCtrl.roles.worker,
          enabled: true,
          lockedServices: {
            ...baseCtrl.roles.worker.lockedServices,
            applyJobs: true,
          },
        },
      },
    },
  };

  const unverifiedFreeWorker = makeProfile({
    verificationStatus: 'unverified',
    subscriptionStatus: 'none',
  });

  const resUnverified = checkJobApplicationEligibility(unverifiedFreeWorker, null, config);
  assert.equal(resUnverified.eligible, false);
  assert.equal(resUnverified.kycRequired, true);
  assert.equal(resUnverified.kycApproved, false);
  assert.equal(resUnverified.membershipRequired, false);
  assert.match(resUnverified.reason, /Aadhaar KYC/i);

  // PAN-only verified worker without Aadhaar must still be blocked
  const panOnlyWorker = makeProfile({ verificationStatus: 'verified', subscriptionStatus: 'none' });
  const resPanOnly = checkJobApplicationEligibility(
    panOnlyWorker,
    {
      uid: panOnlyWorker.uid,
      email: 'pan@example.com',
      role: 'user',
      phone: '+91 98765 43210',
      fullAddress: 'Betul',
      idType: 'pan',
      idLastFour: '1234',
      verificationStatus: 'verified',
      accountStatus: 'active',
      language: 'en',
      pushEnabled: false,
    },
    config
  );
  assert.equal(resPanOnly.eligible, false);
  assert.equal(resPanOnly.kycApproved, false);

  // Aadhaar-verified worker is eligible when subscription gate is off
  const resAadhaarVerified = checkJobApplicationEligibility(
    panOnlyWorker,
    {
      uid: panOnlyWorker.uid,
      email: 'aadhaar@example.com',
      role: 'user',
      phone: '+91 98765 43210',
      fullAddress: 'Betul',
      idType: 'aadhaar',
      idLastFour: '9012',
      aadhaarMasked: 'XXXX-XXXX-9012',
      verificationStatus: 'verified',
      accountStatus: 'active',
      language: 'en',
      pushEnabled: false,
    },
    config
  );
  assert.equal(resAadhaarVerified.eligible, true);
  assert.equal(resAadhaarVerified.kycApproved, true);
  assert.equal(resAadhaarVerified.membershipRequired, false);
});

test('checkJobApplicationEligibility enforces KYC and Subscription when masterEnabled is true', () => {
  const baseCtrl = mergeSubscriptionControlConfig(DEFAULT_COMMERCE_CONFIG.subscriptionControl);
  const config: PlatformCommerceConfig = {
    ...DEFAULT_COMMERCE_CONFIG,
    subscriptionControl: {
      ...baseCtrl,
      masterEnabled: true,
      requireKycWithSubscription: true,
      roles: {
        ...baseCtrl.roles,
        worker: {
          ...baseCtrl.roles.worker,
          enabled: true,
          lockedServices: {
            ...baseCtrl.roles.worker.lockedServices,
            applyJobs: true,
          },
        },
      },
    },
  };

  const unverifiedFreeWorker = makeProfile({
    verificationStatus: 'unverified',
    subscriptionStatus: 'none',
  });
  const resKyc = checkJobApplicationEligibility(unverifiedFreeWorker, null, config);
  assert.equal(resKyc.eligible, false);
  assert.equal(resKyc.kycRequired, true);
  assert.equal(resKyc.kycApproved, false);
  assert.equal(resKyc.membershipRequired, true);
  assert.match(resKyc.reason, /KYC Approval/i);
});
