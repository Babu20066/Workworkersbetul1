import type { IdDocType, KycDocumentItem, PrivateUser } from '../types';

export type DeliveryPopupCategory =
  | 'kyc_approved'
  | 'kyc_rejected'
  | 'topup_approved'
  | 'topup_rejected'
  | 'withdrawal_paid'
  | 'withdrawal_rejected'
  | 'subscription_approved'
  | 'subscription_rejected'
  | 'referral_used'
  | 'referral_bonus'
  | 'wallet_adjusted';

export type DeliveryPopupTone = 'confirm' | 'success' | 'info' | 'destructive';

export interface DeliveryPopupRecord {
  id: string;
  recipientUid: string;
  senderUid: string;
  senderName?: string;
  category: DeliveryPopupCategory;
  tone: DeliveryPopupTone;
  title: string;
  description: string;
  details: string[];
  amount?: number;
  targetView?: string;
  targetSection?: string;
  createdAt?: string;
}

export type NewDeliveryPopupInput = Omit<DeliveryPopupRecord, 'createdAt'>;

export type KycDocVisualStatus = 'verified' | 'pending' | 'rejected' | 'missing';

export interface KycDocOptionMeta {
  key: Exclude<IdDocType, 'none'>;
  shortLabel: string;
  label: string;
  placeholder: string;
}

export interface KycDocStatusItem {
  docType: Exclude<IdDocType, 'none'>;
  shortLabel: string;
  label: string;
  status: KycDocVisualStatus;
  doc: KycDocumentItem | null;
}

export const DEFAULT_KYC_DOC_OPTIONS: KycDocOptionMeta[] = [
  {
    key: 'aadhaar',
    label: 'Aadhaar Card (12-Digit + Front Photo, Back Optional)',
    shortLabel: 'Aadhaar',
    placeholder: '1234 5678 9012',
  },
  {
    key: 'pan',
    label: 'PAN Card',
    shortLabel: 'PAN',
    placeholder: 'e.g., ABCDE1234F (or last 4-6 chars)',
  },
  {
    key: 'voter_id',
    label: 'Voter ID (EPIC Card)',
    shortLabel: 'Voter ID',
    placeholder: 'e.g., ABC1234567',
  },
  {
    key: 'driving_license',
    label: 'Driving License (DL)',
    shortLabel: 'DL',
    placeholder: 'e.g., MP0920200012345',
  },
  {
    key: 'gst',
    label: 'Shop GST Certificate',
    shortLabel: 'GST',
    placeholder: 'e.g., 23ABCDE1234F1Z5',
  },
  {
    key: 'trade_license',
    label: 'Municipal Trade License',
    shortLabel: 'Trade',
    placeholder: 'e.g., TL-4829',
  },
  {
    key: 'udyam',
    label: 'Udyam / MSME / Shop Act Registration',
    shortLabel: 'Udyam',
    placeholder: 'e.g., UDYAM-MP-00-0012345',
  },
  {
    key: 'passport',
    label: 'Passport / National ID',
    shortLabel: 'Passport',
    placeholder: 'e.g., M4829102',
  },
  {
    key: 'bank_passbook',
    label: 'Bank Passbook / Cancelled Cheque',
    shortLabel: 'Bank Doc',
    placeholder: 'e.g., A/C ending 4829 or IFSC',
  },
  {
    key: 'other',
    label: 'Other Document (Custom Name)',
    shortLabel: 'Other',
    placeholder: 'Document / ID / Certificate number',
  },
];

function formatInrSimple(amount: number): string {
  const num = Number(amount) || 0;
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function sanitizePopupIdPart(raw: string, fallback: string): string {
  const clean = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 64);
  return clean || fallback;
}

export function formatKycDocLabel(docType?: string, customLabel?: string): string {
  const cleanCustom = String(customLabel || '').trim();
  if (cleanCustom) return cleanCustom;
  const key = String(docType || '').trim() as Exclude<IdDocType, 'none'>;
  const matched = DEFAULT_KYC_DOC_OPTIONS.find((o) => o.key === key);
  if (matched) return matched.label.split(' (')[0];
  if (!key || key === ('none' as string)) return 'Identity Document';
  return key.replace(/_/g, ' ').toUpperCase();
}

export function buildKycDecisionPopup(opts: {
  recipientUid: string;
  senderUid: string;
  senderName?: string;
  decision: 'verified' | 'rejected';
  docType?: string;
  docNumberMasked?: string;
  note?: string;
  decidedAtIso?: string;
}): NewDeliveryPopupInput {
  const docLabel = formatKycDocLabel(opts.docType);
  const masked = String(opts.docNumberMasked || '').trim();
  const note = String(opts.note || '').trim();
  const ts = opts.decidedAtIso || new Date().toISOString();
  const idSuffix = Date.parse(ts) || Date.now();
  const safeTarget = sanitizePopupIdPart(opts.recipientUid, 'user');

  const decidedLabel = formatExactKycTimestamp(ts);

  if (opts.decision === 'verified') {
    const details = [
      `Document Approved: ${docLabel}${masked ? ` (${masked})` : ''}`,
      `Approved On: ${decidedLabel}`,
      'Verification Status: Approved & Permanently Locked',
      'Trust Badge: Live on your Public Profile, Jobs & Resume',
      ...(note ? [`Admin Note: ${note}`] : []),
    ];
    return {
      id: `dp_kyc_ok_${safeTarget}_${idSuffix}`,
      recipientUid: opts.recipientUid,
      senderUid: opts.senderUid,
      senderName: opts.senderName || 'Platform Admin',
      category: 'kyc_approved',
      tone: 'success',
      title: 'Your KYC is Approved! ✓',
      description:
        'Congratulations! Admin has verified and approved your KYC details. Your verified badge and full hiring/work trust access are now active.',
      details,
      targetView: 'profile',
      targetSection: 'verification',
    };
  }

  return {
    id: `dp_kyc_rej_${safeTarget}_${idSuffix}`,
    recipientUid: opts.recipientUid,
    senderUid: opts.senderUid,
    senderName: opts.senderName || 'Platform Admin',
    category: 'kyc_rejected',
    tone: 'destructive',
    title: 'KYC Needs Resubmission',
    description:
      'Admin reviewed your KYC submission and requested updates before your profile can be verified.',
    details: [
      `Document Reviewed: ${docLabel}${masked ? ` (${masked})` : ''}`,
      `Reviewed On: ${decidedLabel}`,
      `Admin Feedback: ${note || 'Please upload a clearer document photo and verify your ID number.'}`,
      'Next Step: Open KYC Verification to update and resubmit.',
    ],
    targetView: 'profile',
    targetSection: 'verification',
  };
}

export function buildPaymentDecisionPopup(opts: {
  requestId: string;
  recipientUid: string;
  senderUid: string;
  senderName?: string;
  purpose: 'wallet_topup' | 'withdrawal_request' | 'subscription' | 'job_escrow';
  decision: 'approved' | 'rejected';
  amount: number;
  utrNumber?: string;
  payoutReference?: string;
  userUpiId?: string;
  planName?: string;
  adminNote?: string;
}): NewDeliveryPopupInput {
  const safeReq = sanitizePopupIdPart(opts.requestId, String(Date.now()));
  const amount = Math.max(0, Math.round((Number(opts.amount) || 0) * 100) / 100);
  const amountText = formatInrSimple(amount);
  const utr = String(opts.utrNumber || '').trim();
  const payoutRef = String(opts.payoutReference || '').trim();
  const userUpi = String(opts.userUpiId || '').trim();
  const planName = String(opts.planName || 'Pro Plan').trim();
  const note = String(opts.adminNote || '').trim();

  if (opts.purpose === 'withdrawal_request') {
    if (opts.decision === 'approved') {
      return {
        id: `dp_wd_ok_${safeReq}`,
        recipientUid: opts.recipientUid,
        senderUid: opts.senderUid,
        senderName: opts.senderName || 'Platform Admin',
        category: 'withdrawal_paid',
        tone: 'success',
        title: `Withdrawal Paid: ${amountText} ✓`,
        description: `Admin has processed and transferred your withdrawal payout of ${amountText} to your UPI account.`,
        details: [
          `Payout Amount: ${amountText}`,
          ...(userUpi ? [`Transferred To UPI: ${userUpi}`] : []),
          ...(payoutRef ? [`Bank / Payout UTR: ${payoutRef}`] : []),
          ...(note ? [`Admin Note: ${note}`] : []),
          'Status: Completed & Disbursed',
        ],
        amount,
        targetView: 'wallet',
      };
    }

    return {
      id: `dp_wd_rej_${safeReq}`,
      recipientUid: opts.recipientUid,
      senderUid: opts.senderUid,
      senderName: opts.senderName || 'Platform Admin',
      category: 'withdrawal_rejected',
      tone: 'destructive',
      title: `Withdrawal Declined (${amountText})`,
      description: `Your withdrawal request for ${amountText} was declined by Admin and the reserved amount has been released back to your wallet.`,
      details: [
        `Released Amount: ${amountText}`,
        ...(userUpi ? [`Requested UPI: ${userUpi}`] : []),
        `Reason: ${note || 'UPI details could not be verified — please check your UPI ID and retry.'}`,
      ],
      amount,
      targetView: 'wallet',
    };
  }

  if (opts.purpose === 'subscription') {
    if (opts.decision === 'approved') {
      return {
        id: `dp_sub_ok_${safeReq}`,
        recipientUid: opts.recipientUid,
        senderUid: opts.senderUid,
        senderName: opts.senderName || 'Platform Admin',
        category: 'subscription_approved',
        tone: 'success',
        title: `${planName} Activated! ✓`,
        description: `Your payment of ${amountText} was verified by Admin and ${planName} is now active on your account.`,
        details: [
          `Plan Activated: ${planName}`,
          `Amount Verified: ${amountText}`,
          ...(utr ? [`Payment UTR: ${utr}`] : []),
          'Status: Active Membership',
        ],
        amount,
        targetView: 'subscriptions',
      };
    }

    return {
      id: `dp_sub_rej_${safeReq}`,
      recipientUid: opts.recipientUid,
      senderUid: opts.senderUid,
      senderName: opts.senderName || 'Platform Admin',
      category: 'subscription_rejected',
      tone: 'destructive',
      title: `${planName} Payment Declined`,
      description: `Admin could not verify your ${amountText} payment for ${planName}.`,
      details: [
        `Plan: ${planName} (${amountText})`,
        ...(utr ? [`Submitted UTR: ${utr}`] : []),
        `Reason: ${note || 'UTR reference did not match Admin bank statement.'}`,
      ],
      amount,
      targetView: 'subscriptions',
    };
  }

  // Default: wallet_topup or job_escrow topup
  if (opts.decision === 'approved') {
    return {
      id: `dp_topup_ok_${safeReq}`,
      recipientUid: opts.recipientUid,
      senderUid: opts.senderUid,
      senderName: opts.senderName || 'Platform Admin',
      category: 'topup_approved',
      tone: 'success',
      title: `Wallet Credited ${amountText}! ✓`,
      description: `Admin verified your UPI payment and added ${amountText} to your available Wallet balance.`,
      details: [
        `Amount Added: ${amountText}`,
        ...(utr ? [`UPI / UTR Reference: ${utr}`] : []),
        ...(note ? [`Admin Note: ${note}`] : []),
        'Status: Credited & Ready to Use',
      ],
      amount,
      targetView: 'wallet',
    };
  }

  return {
    id: `dp_topup_rej_${safeReq}`,
    recipientUid: opts.recipientUid,
    senderUid: opts.senderUid,
    senderName: opts.senderName || 'Platform Admin',
    category: 'topup_rejected',
    tone: 'destructive',
    title: `Wallet Top-Up Declined (${amountText})`,
    description: `Your UPI top-up request of ${amountText} could not be approved by Admin.`,
    details: [
      `Requested Amount: ${amountText}`,
      ...(utr ? [`Submitted UTR: ${utr}`] : []),
      `Reason: ${note || 'Payment reference did not match — please recheck UTR and submit again.'}`,
    ],
    amount,
    targetView: 'wallet',
  };
}

export function buildWalletAdjustedPopup(opts: {
  recipientUid: string;
  senderUid: string;
  senderName?: string;
  actionType: 'credit' | 'debit' | 'upi_payout' | 'payout';
  amount: number;
  label: string;
}): NewDeliveryPopupInput {
  const amount = Math.max(0, Math.round((Number(opts.amount) || 0) * 100) / 100);
  const amountText = formatInrSimple(amount);
  const safeTarget = sanitizePopupIdPart(opts.recipientUid, 'user');
  const stamp = Date.now().toString(36);

  if (opts.actionType === 'credit') {
    return {
      id: `dp_wadj_cr_${safeTarget}_${stamp}`,
      recipientUid: opts.recipientUid,
      senderUid: opts.senderUid,
      senderName: opts.senderName || 'Platform Admin',
      category: 'topup_approved',
      tone: 'success',
      title: `Wallet Credited ${amountText}! ✓`,
      description: `Admin added ${amountText} directly to your Wallet balance.`,
      details: [
        `Credited Amount: ${amountText}`,
        `Details: ${opts.label || 'Admin Wallet Credit'}`,
      ],
      amount,
      targetView: 'wallet',
    };
  }

  if (opts.actionType === 'upi_payout' || opts.actionType === 'payout') {
    return {
      id: `dp_wadj_pay_${safeTarget}_${stamp}`,
      recipientUid: opts.recipientUid,
      senderUid: opts.senderUid,
      senderName: opts.senderName || 'Platform Admin',
      category: 'withdrawal_paid',
      tone: 'success',
      title: `Direct UPI Payout Sent: ${amountText} ✓`,
      description: `Admin recorded a direct UPI transfer of ${amountText} to your account.`,
      details: [
        `Payout Amount: ${amountText}`,
        `Details: ${opts.label || 'Direct UPI Payout'}`,
      ],
      amount,
      targetView: 'wallet',
    };
  }

  return {
    id: `dp_wadj_db_${safeTarget}_${stamp}`,
    recipientUid: opts.recipientUid,
    senderUid: opts.senderUid,
    senderName: opts.senderName || 'Platform Admin',
    category: 'wallet_adjusted',
    tone: 'info',
    title: `Wallet Debited ${amountText}`,
    description: `Admin updated your Wallet balance by deducting ${amountText}.`,
    details: [
      `Adjusted Amount: ${amountText}`,
      `Reason: ${opts.label || 'Admin Wallet Adjustment'}`,
    ],
    amount,
    targetView: 'wallet',
  };
}

export function buildReferralRewardPopup(opts: {
  id: string;
  recipientUid: string;
  senderUid: string;
  referredName: string;
  referralCodeUsed: string;
  amount: number;
  triggerType: 'signup' | 'pro_plan';
  level: 0 | 1 | 2 | 3;
  percentApplied?: number;
  planName?: string;
  recipientRole?: 'referrer' | 'referred_buyer';
}): NewDeliveryPopupInput {
  const safeId = `dp_ref_${sanitizePopupIdPart(opts.id, `${opts.recipientUid}_${Date.now()}`)}`;
  const amount = Math.max(0, Math.round((Number(opts.amount) || 0) * 100) / 100);
  const amountText = formatInrSimple(amount);
  const codeUsed = String(opts.referralCodeUsed || 'REFERRAL').trim().toUpperCase();
  const memberName = String(opts.referredName || 'A new member').trim();
  const levelLabel = opts.level === 0 ? 'Welcome Bonus' : `Level ${opts.level}`;

  if (opts.recipientRole === 'referred_buyer') {
    return {
      id: safeId,
      recipientUid: opts.recipientUid,
      senderUid: opts.senderUid,
      senderName: memberName,
      category: 'referral_bonus',
      tone: 'success',
      title: `Referral Bonus Earned: ${amountText}! ✓`,
      description: `Because you used referral code ${codeUsed}, ${amountText} has been credited to your Wallet.`,
      details: [
        `Code Applied: ${codeUsed}`,
        `Bonus Credited: ${amountText}`,
        opts.triggerType === 'pro_plan'
          ? `Membership Bonus (${opts.planName || 'Pro Plan'})`
          : 'Signup Welcome Bonus',
      ],
      amount,
      targetView: 'wallet',
    };
  }

  if (opts.triggerType === 'pro_plan') {
    const pct = opts.percentApplied ? ` (${opts.percentApplied}%)` : '';
    return {
      id: safeId,
      recipientUid: opts.recipientUid,
      senderUid: opts.senderUid,
      senderName: memberName,
      category: 'referral_bonus',
      tone: 'success',
      title: `Referral Reward Earned: +${amountText}!`,
      description: `${memberName} activated ${opts.planName || 'a Pro Plan'} using your referral network. You earned ${amountText}!`,
      details: [
        `Used By: ${memberName}`,
        `Referral Code: ${codeUsed}`,
        `Tier: ${levelLabel}${pct}`,
        `Amount Credited to Wallet: ${amountText}`,
      ],
      amount,
      targetView: 'referrals',
    };
  }

  return {
    id: safeId,
    recipientUid: opts.recipientUid,
    senderUid: opts.senderUid,
    senderName: memberName,
    category: 'referral_used',
    tone: 'success',
    title:
      amount > 0
        ? `Your Referral Code Used! +${amountText}`
        : 'Your Referral Code Was Used!',
    description:
      amount > 0
        ? `${memberName} registered using your referral code (${codeUsed}). You earned ${amountText} in your Wallet!`
        : `${memberName} just registered using your referral code (${codeUsed}) and joined your referral network.`,
    details: [
      `Referred User: ${memberName}`,
      `Code Used: ${codeUsed}`,
      `Tier: ${levelLabel} Signup Referral`,
      `Amount Earned: ${amount > 0 ? amountText : '₹0 (Pro Plan commissions active)'}`,
    ],
    amount,
    targetView: 'referrals',
  };
}

export function pickNextPendingDeliveryPopup(
  popups: DeliveryPopupRecord[],
  alreadyDeliveredIds: ReadonlySet<string>
): DeliveryPopupRecord | null {
  if (!Array.isArray(popups) || popups.length === 0) return null;
  const candidates = popups.filter((p) => p && p.id && !alreadyDeliveredIds.has(p.id));
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    const tA = a.createdAt ? Date.parse(a.createdAt) : 0;
    const tB = b.createdAt ? Date.parse(b.createdAt) : 0;
    return (Number.isFinite(tA) ? tA : 0) - (Number.isFinite(tB) ? tB : 0);
  });
  return candidates[0];
}

export function normalizePrivateKycDocuments(privateUser?: PrivateUser | null): KycDocumentItem[] {
  if (!privateUser) return [];
  const isPermanent =
    privateUser.verificationStatus === 'verified' || Boolean(privateUser.aadhaarLocked);
  if (Array.isArray(privateUser.kycDocuments) && privateUser.kycDocuments.length > 0) {
    return privateUser.kycDocuments.map((doc, idx) => {
      const isPendingExtra = Boolean(!doc.isPrimary && doc.reviewPending && !doc.approvedAt);
      return {
        ...doc,
        isPrimary: idx === 0 ? true : Boolean(doc.isPrimary),
        lockState: isPendingExtra ? 'temporary' : isPermanent ? 'permanent' : doc.lockState || 'temporary',
      };
    });
  }
  if (
    privateUser.idType &&
    privateUser.idType !== 'none' &&
    (privateUser.idLastFour || privateUser.aadhaarMasked)
  ) {
    const lastFour = String(privateUser.idLastFour || '').slice(-4).toUpperCase();
    const masked =
      privateUser.idType === 'aadhaar'
        ? privateUser.aadhaarMasked || (lastFour ? `XXXX XXXX ${lastFour}` : 'XXXX XXXX')
        : lastFour
        ? `••••${lastFour}`
        : 'Submitted';
    return [
      {
        id: `kyc_primary_${privateUser.idType}`,
        docType: privateUser.idType,
        docNumberMasked: masked,
        idLastFour: lastFour,
        frontFileId: privateUser.aadhaarFrontFileId,
        frontUrl: privateUser.aadhaarFrontUrl,
        backFileId: privateUser.aadhaarBackFileId,
        backUrl: privateUser.aadhaarBackUrl,
        note: privateUser.businessRegNote,
        isPrimary: true,
        lockState: isPermanent ? 'permanent' : 'temporary',
        addedAt: privateUser.updatedAt || privateUser.createdAt || new Date().toISOString(),
      },
    ];
  }
  return [];
}

export function hasPendingExtraKycDocs(privateUser?: PrivateUser | null): boolean {
  if (!privateUser || !Array.isArray(privateUser.kycDocuments)) return false;
  return privateUser.kycDocuments.some((d) => Boolean(d && d.reviewPending && !d.approvedAt));
}

export function resolveSingleLineKycDocStatuses(
  privateUser: PrivateUser | null | undefined,
  options: KycDocOptionMeta[] = DEFAULT_KYC_DOC_OPTIONS
): KycDocStatusItem[] {
  const docs = normalizePrivateKycDocuments(privateUser);
  const byType = new Map<Exclude<IdDocType, 'none'>, KycDocumentItem[]>();
  for (const doc of docs) {
    const rawDocType = doc?.docType as string | undefined;
    if (rawDocType && rawDocType !== 'none') {
      const typedDocType = rawDocType as Exclude<IdDocType, 'none'>;
      const list = byType.get(typedDocType) || [];
      list.push(doc);
      byType.set(typedDocType, list);
    }
  }

  const userVerified = Boolean(
    privateUser && (privateUser.verificationStatus === 'verified' || privateUser.aadhaarLocked)
  );
  const userRejected = Boolean(privateUser && privateUser.verificationStatus === 'rejected');

  return options.map((opt) => {
    const list = byType.get(opt.key) || [];
    const matched = list.find((d) => d.reviewPending && !d.approvedAt) || list[0] || null;
    if (!matched) {
      return {
        docType: opt.key,
        shortLabel: opt.shortLabel,
        label: opt.label,
        status: 'missing',
        doc: null,
      };
    }
    const isExtraPending = Boolean(matched.reviewPending && !matched.approvedAt);
    const status: KycDocVisualStatus = isExtraPending
      ? 'pending'
      : userVerified || matched.lockState === 'permanent'
      ? 'verified'
      : userRejected
      ? 'rejected'
      : 'pending';
    return {
      docType: opt.key,
      shortLabel: opt.shortLabel,
      label: opt.label,
      status,
      doc: matched,
    };
  });
}

export interface KycTimelineEntry {
  id: string;
  docType?: Exclude<IdDocType, 'none'>;
  docLabel: string;
  stage: 'submitted' | 'in_review' | 'approved' | 'rejected' | 'missing';
  title: string;
  description: string;
  timestampIso?: string;
  reviewerName?: string;
  maskedNumber?: string;
  note?: string;
}

/**
 * Stamps exact ISO review/approval/rejection timestamps onto each document in `kycDocuments`
 * so the interactive timeline modal can display real approval history without adding top-level
 * Firestore keys outside security rule allowlists.
 */
export function stampKycDocumentsDecision(
  docs: KycDocumentItem[] | undefined | null,
  opts: {
    decision: 'verified' | 'rejected';
    decidedAtIso?: string;
    reviewedBy?: string;
    note?: string;
  }
): KycDocumentItem[] {
  if (!Array.isArray(docs) || docs.length === 0) return [];
  const iso = opts.decidedAtIso || new Date().toISOString();
  const reviewer = String(opts.reviewedBy || 'Platform Admin').trim().slice(0, 80);
  const cleanNote = String(opts.note || '').trim().slice(0, 300);

  return docs.map((doc) => ({
    ...doc,
    submittedAt: doc.submittedAt || doc.addedAt || iso,
    reviewedAt: iso,
    reviewedBy: reviewer,
    reviewPending: false,
    lockState: opts.decision === 'verified' ? 'permanent' : 'temporary',
    approvedAt: opts.decision === 'verified' ? iso : doc.approvedAt,
    rejectedAt: opts.decision === 'rejected' ? iso : undefined,
    rejectionReason: opts.decision === 'rejected' ? cleanNote || doc.rejectionReason : undefined,
  }));
}

/**
 * Formats an ISO timestamp into a clear local date + time label (e.g., "20 Dec 2026, 5:24 PM").
 */
export function formatExactKycTimestamp(iso?: string): string {
  if (!iso) return 'Pending';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Pending';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().replace('T', ' ').slice(0, 16);
  }
}

/**
 * Builds a chronological KYC verification timeline across all documents (or one selected doc),
 * surfacing exact submission, admin review, and approval/rejection timestamps.
 */
export function buildKycTimelineEntries(
  privateUser: PrivateUser | null | undefined,
  filterDocType?: Exclude<IdDocType, 'none'> | 'all'
): KycTimelineEntry[] {
  if (!privateUser) return [];
  const docs = normalizePrivateKycDocuments(privateUser);
  const filteredDocs =
    filterDocType && filterDocType !== 'all'
      ? docs.filter((d) => d.docType === filterDocType)
      : docs;

  if (filteredDocs.length === 0) {
    const label =
      filterDocType && filterDocType !== 'all'
        ? formatKycDocLabel(filterDocType)
        : 'Identity Verification';
    return [
      {
        id: `kyc_missing_${filterDocType || 'all'}`,
        docType: filterDocType && filterDocType !== 'all' ? filterDocType : undefined,
        docLabel: label,
        stage: 'missing',
        title: `${label} Not Submitted Yet`,
        description:
          'Upload a clear photo of your document to start Admin verification and unlock your Verified trust badge.',
      },
    ];
  }

  const userVerified =
    privateUser.verificationStatus === 'verified' || Boolean(privateUser.aadhaarLocked);
  const userRejected = privateUser.verificationStatus === 'rejected';
  const entries: KycTimelineEntry[] = [];

  for (const doc of filteredDocs) {
    const docLabel = formatKycDocLabel(doc.docType, doc.customLabel);
    const submittedIso = doc.submittedAt || doc.addedAt || privateUser.createdAt;
    const isExtraPending = Boolean(doc.reviewPending && !doc.approvedAt);
    const isDocVerified =
      !isExtraPending &&
      (userVerified || doc.lockState === 'permanent' || Boolean(doc.approvedAt && !doc.rejectedAt));
    const isDocRejected = !isDocVerified && !isExtraPending && (userRejected || Boolean(doc.rejectedAt));

    entries.push({
      id: `tl_sub_${doc.id}`,
      docType: doc.docType,
      docLabel,
      stage: 'submitted',
      title: `${docLabel} Submitted`,
      description: `Document uploaded${doc.isPrimary ? ' as Primary ID' : ' as Additional ID'} and locked for review.`,
      timestampIso: submittedIso,
      maskedNumber: doc.docNumberMasked,
      note: doc.note,
    });

    if (isDocVerified) {
      const approvedIso = doc.approvedAt || doc.reviewedAt || privateUser.updatedAt || submittedIso;
      entries.push({
        id: `tl_ok_${doc.id}`,
        docType: doc.docType,
        docLabel,
        stage: 'approved',
        title: `${docLabel} Approved & Locked`,
        description: 'Identity verified by Admin. Trust badge is live across your profile and jobs.',
        timestampIso: approvedIso,
        reviewerName: doc.reviewedBy || 'Platform Admin',
        maskedNumber: doc.docNumberMasked,
      });
    } else if (isDocRejected) {
      const rejectedIso = doc.rejectedAt || doc.reviewedAt || privateUser.updatedAt || submittedIso;
      entries.push({
        id: `tl_rej_${doc.id}`,
        docType: doc.docType,
        docLabel,
        stage: 'rejected',
        title: `${docLabel} Needs Resubmission`,
        description:
          doc.rejectionReason ||
          privateUser.verificationNote ||
          'Admin requested a clearer photo or updated document details.',
        timestampIso: rejectedIso,
        reviewerName: doc.reviewedBy || 'Platform Admin',
        maskedNumber: doc.docNumberMasked,
        note: doc.rejectionReason || privateUser.verificationNote,
      });
    } else {
      entries.push({
        id: `tl_rev_${doc.id}`,
        docType: doc.docType,
        docLabel,
        stage: 'in_review',
        title: `${docLabel} Under Admin Review`,
        description: 'Your document is in the verification queue. You will receive a direct alert once decided.',
        timestampIso: submittedIso,
        maskedNumber: doc.docNumberMasked,
      });
    }
  }

  // Sort newest milestone first so latest approval/rejection is immediately visible at top
  entries.sort((a, b) => {
    const tA = a.timestampIso ? Date.parse(a.timestampIso) : 0;
    const tB = b.timestampIso ? Date.parse(b.timestampIso) : 0;
    if (tB !== tA) return tB - tA;
    const rank = { approved: 4, rejected: 3, in_review: 2, submitted: 1, missing: 0 };
    return (rank[b.stage] || 0) - (rank[a.stage] || 0);
  });

  return entries;
}

