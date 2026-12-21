import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildKycDecisionPopup,
  buildKycTimelineEntries,
  buildPaymentDecisionPopup,
  buildReferralRewardPopup,
  DEFAULT_KYC_DOC_OPTIONS,
  formatExactKycTimestamp,
  formatKycDocLabel,
  hasPendingExtraKycDocs,
  pickNextPendingDeliveryPopup,
  resolveSingleLineKycDocStatuses,
  stampKycDocumentsDecision,
  type DeliveryPopupRecord,
} from './deliveryPopupsAndKycStatus';
import type { PrivateUser } from '../types';

describe('Delivery Confirmation Popups', () => {
  it('builds rich KYC approved and rejected confirmation payloads', () => {
    const ok = buildKycDecisionPopup({
      recipientUid: 'u_worker_1',
      senderUid: 'u_admin',
      decision: 'verified',
      docType: 'aadhaar',
      docNumberMasked: 'XXXX XXXX 9012',
      note: 'All documents clear',
      decidedAtIso: '2026-12-20T10:00:00.000Z',
    });
    assert.equal(ok.category, 'kyc_approved');
    assert.equal(ok.tone, 'success');
    assert.match(ok.title, /KYC is Approved/i);
    assert.ok(ok.details.some((d) => d.includes('XXXX XXXX 9012')));
    assert.equal(ok.targetView, 'profile');
    assert.equal(ok.targetSection, 'verification');

    const rej = buildKycDecisionPopup({
      recipientUid: 'u_worker_1',
      senderUid: 'u_admin',
      decision: 'rejected',
      docType: 'pan',
      note: 'Blur image uploaded',
    });
    assert.equal(rej.category, 'kyc_rejected');
    assert.equal(rej.tone, 'destructive');
    assert.ok(rej.details.some((d) => d.includes('Blur image uploaded')));
  });

  it('builds withdrawal paid, wallet top-up approved, and referral reward confirmation dialogs', () => {
    const wd = buildPaymentDecisionPopup({
      requestId: 'req_123',
      recipientUid: 'u_1',
      senderUid: 'u_admin',
      purpose: 'withdrawal_request',
      decision: 'approved',
      amount: 1500,
      userUpiId: 'worker@ybl',
      payoutReference: 'UTR998877',
    });
    assert.equal(wd.category, 'withdrawal_paid');
    assert.equal(wd.tone, 'success');
    assert.ok(wd.title.includes('₹1,500'));
    assert.ok(wd.details.some((d) => d.includes('worker@ybl')));
    assert.ok(wd.details.some((d) => d.includes('UTR998877')));

    const topup = buildPaymentDecisionPopup({
      requestId: 'req_456',
      recipientUid: 'u_1',
      senderUid: 'u_admin',
      purpose: 'wallet_topup',
      decision: 'approved',
      amount: 500,
      utrNumber: 'UTR445566',
    });
    assert.equal(topup.category, 'topup_approved');
    assert.ok(topup.title.includes('₹500'));
    assert.ok(topup.details.some((d) => d.includes('UTR445566')));

    const ref = buildReferralRewardPopup({
      id: 'signup_u2_L1',
      recipientUid: 'u_referrer',
      senderUid: 'u_new',
      referredName: 'Ramesh Verma',
      referralCodeUsed: 'PRIYA55',
      amount: 25,
      triggerType: 'signup',
      level: 1,
    });
    assert.equal(ref.category, 'referral_used');
    assert.ok(ref.title.includes('₹25'));
    assert.ok(ref.description.includes('Ramesh Verma'));
    assert.ok(ref.details.some((d) => d.includes('PRIYA55')));
  });

  it('picks oldest undelivered popup and skips already delivered IDs', () => {
    const popups: DeliveryPopupRecord[] = [
      {
        id: 'p_newer',
        recipientUid: 'u_1',
        senderUid: 'admin',
        category: 'topup_approved',
        tone: 'success',
        title: 'Newer',
        description: 'Newer popup',
        details: [],
        createdAt: '2026-12-20T12:00:00.000Z',
      },
      {
        id: 'p_older',
        recipientUid: 'u_1',
        senderUid: 'admin',
        category: 'kyc_approved',
        tone: 'success',
        title: 'Older',
        description: 'Older popup',
        details: [],
        createdAt: '2026-12-20T09:00:00.000Z',
      },
    ];

    const first = pickNextPendingDeliveryPopup(popups, new Set());
    assert.equal(first?.id, 'p_older');

    const second = pickNextPendingDeliveryPopup(popups, new Set(['p_older']));
    assert.equal(second?.id, 'p_newer');

    const done = pickNextPendingDeliveryPopup(popups, new Set(['p_older', 'p_newer']));
    assert.equal(done, null);
  });
});

describe('Single-Line KYC Document Status Mapper', () => {
  it('maps verified, pending, rejected, and missing states across all 5 documents', () => {
    const baseUser: PrivateUser = {
      uid: 'u_1',
      email: 'u1@example.com',
      role: 'user',
      verificationStatus: 'pending',
      accountStatus: 'active',
      kycDocuments: [
        {
          id: 'doc_1',
          docType: 'aadhaar',
          docNumberMasked: 'XXXX XXXX 1234',
          idLastFour: '1234',
          isPrimary: true,
          lockState: 'temporary',
          addedAt: '2026-12-20T08:00:00.000Z',
        },
        {
          id: 'doc_2',
          docType: 'gst',
          docNumberMasked: '••••F1Z5',
          idLastFour: 'F1Z5',
          isPrimary: false,
          lockState: 'temporary',
          addedAt: '2026-12-20T08:05:00.000Z',
        },
      ],
    };

    const pendingStrip = resolveSingleLineKycDocStatuses(baseUser);
    assert.equal(pendingStrip.length, DEFAULT_KYC_DOC_OPTIONS.length);
    assert.equal(pendingStrip.length, 10);
    assert.equal(pendingStrip.find((x) => x.docType === 'aadhaar')?.status, 'pending');
    assert.equal(pendingStrip.find((x) => x.docType === 'gst')?.status, 'pending');
    assert.equal(pendingStrip.find((x) => x.docType === 'pan')?.status, 'missing');
    assert.equal(pendingStrip.find((x) => x.docType === 'voter_id')?.status, 'missing');
    assert.equal(pendingStrip.find((x) => x.docType === 'driving_license')?.status, 'missing');
    assert.equal(pendingStrip.find((x) => x.docType === 'trade_license')?.status, 'missing');
    assert.equal(pendingStrip.find((x) => x.docType === 'udyam')?.status, 'missing');
    assert.equal(pendingStrip.find((x) => x.docType === 'passport')?.status, 'missing');
    assert.equal(pendingStrip.find((x) => x.docType === 'bank_passbook')?.status, 'missing');
    assert.equal(pendingStrip.find((x) => x.docType === 'other')?.status, 'missing');

    const verifiedStrip = resolveSingleLineKycDocStatuses({
      ...baseUser,
      verificationStatus: 'verified',
      aadhaarLocked: true,
    });
    assert.equal(verifiedStrip.find((x) => x.docType === 'aadhaar')?.status, 'verified');
    assert.equal(verifiedStrip.find((x) => x.docType === 'gst')?.status, 'verified');
    assert.equal(verifiedStrip.find((x) => x.docType === 'pan')?.status, 'missing');

    const rejectedStrip = resolveSingleLineKycDocStatuses({
      ...baseUser,
      verificationStatus: 'rejected',
    });
    assert.equal(rejectedStrip.find((x) => x.docType === 'aadhaar')?.status, 'rejected');
  });

  it('supports legacy idType fallback when kycDocuments array is empty', () => {
    const legacyUser: PrivateUser = {
      uid: 'u_legacy',
      email: 'legacy@example.com',
      role: 'user',
      verificationStatus: 'verified',
      accountStatus: 'active',
      idType: 'pan',
      idLastFour: '234F',
    };

    const strip = resolveSingleLineKycDocStatuses(legacyUser);
    const pan = strip.find((x) => x.docType === 'pan');
    assert.equal(pan?.status, 'verified');
    assert.equal(pan?.doc?.docNumberMasked, '••••234F');
  });
});

describe('KYC Decision Timestamps & Interactive Timeline', () => {
  it('stamps exact approval and rejection timestamps and orders timeline newest-first', () => {
    const docs = stampKycDocumentsDecision(
      [
        {
          id: 'd1',
          docType: 'aadhaar',
          docNumberMasked: 'XXXX XXXX 9012',
          idLastFour: '9012',
          isPrimary: true,
          lockState: 'temporary',
          addedAt: '2026-12-19T10:00:00.000Z',
        },
      ],
      {
        decision: 'verified',
        decidedAtIso: '2026-12-20T12:30:00.000Z',
        reviewedBy: 'Bhupendra Admin',
      }
    );
    assert.equal(docs[0].approvedAt, '2026-12-20T12:30:00.000Z');
    assert.equal(docs[0].reviewedBy, 'Bhupendra Admin');
    assert.equal(docs[0].lockState, 'permanent');

    const user: PrivateUser = {
      uid: 'u1',
      email: 'u1@example.com',
      role: 'user',
      verificationStatus: 'verified',
      accountStatus: 'active',
      aadhaarLocked: true,
      kycDocuments: docs,
    };

    const timeline = buildKycTimelineEntries(user, 'all');
    assert.equal(timeline[0].stage, 'approved');
    assert.equal(timeline[0].timestampIso, '2026-12-20T12:30:00.000Z');
    assert.equal(timeline[1].stage, 'submitted');
    assert.match(formatExactKycTimestamp('2026-12-20T12:30:00.000Z'), /2026/);

    const missingTimeline = buildKycTimelineEntries(user, 'passport');
    assert.equal(missingTimeline.length, 1);
    assert.equal(missingTimeline[0].stage, 'missing');
  });

  it('keeps Aadhaar verified while marking newly added extra and custom documents pending until Admin approves', () => {
    const user: PrivateUser = {
      uid: 'u_extra',
      email: 'extra@example.com',
      role: 'user',
      verificationStatus: 'verified',
      accountStatus: 'active',
      aadhaarLocked: true,
      kycDocuments: [
        {
          id: 'doc_aadhaar',
          docType: 'aadhaar',
          docNumberMasked: 'XXXX XXXX 9012',
          idLastFour: '9012',
          isPrimary: true,
          lockState: 'permanent',
          addedAt: '2026-12-19T10:00:00.000Z',
          approvedAt: '2026-12-19T12:00:00.000Z',
        },
        {
          id: 'doc_voter',
          docType: 'voter_id',
          docNumberMasked: '••••4567',
          idLastFour: '4567',
          isPrimary: false,
          lockState: 'temporary',
          reviewPending: true,
          addedAt: '2026-12-20T09:00:00.000Z',
        },
        {
          id: 'doc_other',
          docType: 'other',
          customLabel: 'Ration Card',
          docNumberMasked: '••••7788',
          idLastFour: '7788',
          isPrimary: false,
          lockState: 'temporary',
          reviewPending: true,
          addedAt: '2026-12-20T09:05:00.000Z',
        },
      ],
    };

    assert.equal(hasPendingExtraKycDocs(user), true);
    assert.equal(formatKycDocLabel('other', 'Ration Card'), 'Ration Card');
    const strip = resolveSingleLineKycDocStatuses(user);
    assert.equal(strip.find((x) => x.docType === 'aadhaar')?.status, 'verified');
    assert.equal(strip.find((x) => x.docType === 'voter_id')?.status, 'pending');
    assert.equal(strip.find((x) => x.docType === 'other')?.status, 'pending');

    const timeline = buildKycTimelineEntries(user, 'other');
    assert.equal(timeline[0].docLabel, 'Ration Card');
    assert.equal(timeline[0].stage, 'in_review');

    const approved = stampKycDocumentsDecision(user.kycDocuments, {
      decision: 'verified',
      decidedAtIso: '2026-12-20T14:00:00.000Z',
      reviewedBy: 'Admin',
    });
    assert.equal(hasPendingExtraKycDocs({ ...user, kycDocuments: approved }), false);
    assert.equal(approved.every((d) => d.lockState === 'permanent' && !d.reviewPending), true);
  });
});
