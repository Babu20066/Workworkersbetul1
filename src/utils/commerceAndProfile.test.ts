import test from 'node:test';
import assert from 'node:assert/strict';
import type { PlatformCommerceConfig, PublicProfile } from '../types';
import {
  checkEmployerJobPostAadhaar,
  checkJobApplicationEligibility,
  DEFAULT_COMMERCE_CONFIG,
  evaluateQualificationGate,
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

test('evaluateQualificationGate blocks missing or rejected-only qualifications and unlocks on pending/approved match', () => {
  const job = { requiredQualifications: ['iti', '10th'], qualificationNote: 'Electrician trade preferred' };

  const missing = evaluateQualificationGate(job, []);
  assert.equal(missing.hasRequirement, true);
  assert.equal(missing.canApply, false);
  assert.equal(missing.suggestedLevel, 'iti');
  assert.equal(missing.missingKeys.length, 2);

  const rejectedOnly = evaluateQualificationGate(job, [
    {
      id: 'q1',
      level: 'iti',
      title: 'ITI Electrician',
      institute: 'Govt ITI Betul',
      rollNumber: 'ITI-01',
      passingYear: '2022',
      addedAt: '2026-12-01T00:00:00Z',
      status: 'rejected',
      rejectionReason: 'Blurry marksheet',
    },
  ]);
  assert.equal(rejectedOnly.canApply, false);
  assert.equal(rejectedOnly.rejectedRecords.length, 1);
  assert.match(rejectedOnly.reason, /rejected/i);

  const pendingMatch = evaluateQualificationGate(job, [
    {
      id: 'q2',
      level: '10th',
      title: '10th Pass',
      institute: 'MP Board',
      rollNumber: 'MP-1234',
      passingYear: '2020',
      addedAt: '2026-12-01T00:00:00Z',
      status: 'pending',
    },
  ]);
  assert.equal(pendingMatch.canApply, true);
  assert.equal(pendingMatch.isPendingMatch, true);
  assert.equal(pendingMatch.isApprovedMatch, false);

  const approvedMatch = evaluateQualificationGate(job, [
    {
      id: 'q3',
      level: 'iti',
      title: 'ITI Electrician',
      institute: 'Govt ITI Betul',
      rollNumber: 'ITI-09',
      passingYear: '2023',
      addedAt: '2026-12-01T00:00:00Z',
      status: 'approved',
    },
  ]);
  assert.equal(approvedMatch.canApply, true);
  assert.equal(approvedMatch.isApprovedMatch, true);

  const noReq = evaluateQualificationGate({ requiredQualifications: [] }, []);
  assert.equal(noReq.hasRequirement, false);
  assert.equal(noReq.canApply, true);
});

test('checkEmployerJobPostAadhaar strictly requires Admin-approved Aadhaar doc before posting jobs', () => {
  const verifiedPub = makeProfile({
    networkIdentity: 'shop_owner',
    verificationStatus: 'verified',
  });

  // Missing privateUser record -> blocked (cannot prove Aadhaar)
  assert.equal(checkEmployerJobPostAadhaar(verifiedPub, null).allowed, false);

  // Pending Aadhaar -> blocked
  assert.equal(
    checkEmployerJobPostAadhaar(
      makeProfile({ networkIdentity: 'shop_owner', verificationStatus: 'pending' }),
      {
        uid: 'u1',
        email: 'emp@example.com',
        role: 'user',
        phone: '+91 98765 43210',
        fullAddress: 'Betul',
        idType: 'aadhaar',
        aadhaarMasked: 'XXXX-XXXX-4321',
        verificationStatus: 'pending',
        accountStatus: 'active',
        language: 'en',
        pushEnabled: false,
      }
    ).allowed,
    false
  );

  // Verified with PAN only (no Aadhaar) -> blocked
  assert.equal(
    checkEmployerJobPostAadhaar(verifiedPub, {
      uid: 'u1',
      email: 'emp@example.com',
      role: 'user',
      phone: '+91 98765 43210',
      fullAddress: 'Betul',
      idType: 'pan',
      idLastFour: '9999',
      verificationStatus: 'verified',
      accountStatus: 'active',
      language: 'en',
      pushEnabled: false,
    }).allowed,
    false
  );

  // Verified with Aadhaar uploaded/approved by Admin -> allowed
  const okRes = checkEmployerJobPostAadhaar(verifiedPub, {
    uid: 'u1',
    email: 'emp@example.com',
    role: 'user',
    phone: '+91 98765 43210',
    fullAddress: 'Betul',
    idType: 'aadhaar',
    aadhaarMasked: 'XXXX-XXXX-4321',
    verificationStatus: 'verified',
    accountStatus: 'active',
    language: 'en',
    pushEnabled: false,
  });
  assert.equal(okRes.allowed, true);

  // Verified with Front Aadhaar image ONLY (back optional / omitted) -> allowed
  const frontOnlyRes = checkEmployerJobPostAadhaar(verifiedPub, {
    uid: 'u1',
    email: 'emp@example.com',
    role: 'user',
    phone: '+91 98765 43210',
    fullAddress: 'Betul',
    idType: 'aadhaar',
    aadhaarFrontUrl: 'data:image/jpeg;base64,abc123',
    verificationStatus: 'verified',
    accountStatus: 'active',
    language: 'en',
    pushEnabled: false,
  });
  assert.equal(frontOnlyRes.allowed, true);
});

import {
  areJobChargesEnabled,
  computeWalletMetrics,
  mergeCommerceConfig,
  reconcileApprovedTopupTransactions,
  resolveEffectiveJobFeePercent,
} from './commerceAndProfile';

test('computeWalletMetrics credits approved wallet_topup requests even before deposit tx row syncs and prevents double counting', () => {
  const approvedReq = {
    id: 'payreq_101',
    uid: 'worker_1',
    userName: 'Raju',
    userEmail: 'raju@example.com',
    purpose: 'wallet_topup' as const,
    originalAmount: 500,
    discountAmount: 0,
    finalAmount: 500,
    adminUpiId: 'admin@upi',
    utrNumber: '429188271122',
    receiptImageUrl: '',
    status: 'approved' as const,
    createdAt: '2026-12-10T10:00:00.000Z',
    reviewedAt: '2026-12-10T10:05:00.000Z',
  };

  // Case A: Approved payment_request exists in Firestore/UI, but deposit tx row is missing -> STILL credits ₹500
  const metricsNoTx = computeWalletMetrics('worker_1', [], [], [approvedReq]);
  assert.equal(metricsNoTx.availableBalance, 500);

  // Synthesized ledger entry includes UTR reference for chart & history
  const reconciled = reconcileApprovedTopupTransactions('worker_1', [], [approvedReq]);
  assert.equal(reconciled.length, 1);
  assert.equal(reconciled[0].type, 'deposit');
  assert.equal(reconciled[0].amount, 500);

  // Case B: Both Firestore deposit tx and Google Sheets deposit tx with same UTR reference exist -> no double counting!
  const dupTxs = [
    {
      id: 'tx_fs_1',
      fromUid: 'upi_topup',
      toUid: 'worker_1',
      participantIds: ['worker_1'],
      type: 'deposit' as const,
      method: 'upi' as const,
      amount: 500,
      status: 'completed' as const,
      reference: 'UTR-88271122',
      label: 'UPI Wallet Top-Up Approved (UTR: 429188271122)',
      createdAt: '2026-12-10T10:05:00.000Z',
    },
    {
      id: 'tx_sheet_1',
      fromUid: 'upi_topup',
      toUid: 'worker_1',
      participantIds: ['worker_1'],
      type: 'deposit' as const,
      method: 'upi' as const,
      amount: 500,
      status: 'completed' as const,
      reference: 'UTR-88271122',
      label: 'UPI Wallet Top-Up Approved (UTR: 429188271122)',
      createdAt: '2026-12-10T10:05:00.000Z',
    },
  ];
  const metricsWithBoth = computeWalletMetrics('worker_1', dupTxs, [], [approvedReq]);
  assert.equal(metricsWithBoth.availableBalance, 500);
});

test('enableJobFees toggle zeroes out effective job fee percent when disabled by Admin', () => {
  const activeCfg = mergeCommerceConfig({ enableJobFees: true, jobAcceptanceFeePercent: 4 });
  assert.equal(areJobChargesEnabled(activeCfg), true);
  assert.equal(resolveEffectiveJobFeePercent(activeCfg), 4);

  const waivedCfg = mergeCommerceConfig({ enableJobFees: false, jobAcceptanceFeePercent: 4 });
  assert.equal(areJobChargesEnabled(waivedCfg), false);
  assert.equal(resolveEffectiveJobFeePercent(waivedCfg), 0);
});

