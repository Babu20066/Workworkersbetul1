import React, { useEffect, useMemo, useState } from 'react';
import { useFormShieldLock } from '../utils/formShield';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  ExternalLink,
  FileImage,
  Gift,
  GitFork,
  Info,
  QrCode,
  Receipt,
  RotateCw,
  Search,
  ShieldCheck,
  Users,
  Wallet,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  InstantReferralTransferRecord,
  Job,
  PaymentMethod,
  PaymentVerificationRequest,
  PlatformCommerceConfig,
  PrivateUser,
  PublicProfile,
  ReferralCommissionRecord,
  Transaction,
} from '../types';
import {
  computeSharedAdminTreasury,
  DEFAULT_COMMERCE_CONFIG,
  getPublicDisplayName,
  type AdminTreasuryEntry,
  type AdminTreasuryEntryCategory,
} from '../utils/commerceAndProfile';
import { getDriveImageSrc, isSafeHttpUrl } from '../services/appsScriptBackend';
import { formatINR, formatJobWage } from '../utils/geo';
import { UpiPaymentModal } from './UpiPaymentModal';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';
import { SprinkleOverlay, ThemeStageBanner } from './ThemeStageBanner';
import { WalletTrendChart } from './WalletTrendChart';
import { buildMember7DayTrend, buildTreasury7DayTrend } from '../utils/walletTrend';

interface WalletViewProps {
  uid: string | null;
  isAdmin?: boolean;
  transactions: Transaction[];
  allAdminTransactions?: Transaction[];
  allAdminPaymentRequests?: PaymentVerificationRequest[];
  allAdminReferralCommissions?: ReferralCommissionRecord[];
  referralCommissions?: ReferralCommissionRecord[];
  instantReferralTransfers?: InstantReferralTransferRecord[];
  allProfiles?: PublicProfile[];
  allUsers?: PrivateUser[];
  jobs?: Job[];
  availableBalance: number;
  pendingWithdrawalHold?: number;
  escrowHeld: number;
  totalEarned: number;
  referralEarned?: number;
  userUpiId?: string;
  commerceConfig?: PlatformCommerceConfig;
  paymentRequests?: PaymentVerificationRequest[];
  onDeposit: (amount: number, method: PaymentMethod, reference: string) => Promise<void>;
  onSubmitWalletTopupProof?: (payload: {
    amount: number;
    utrNumber: string;
    receiptImageUrl: string;
  }) => Promise<void>;
  onSubmitWithdrawalRequest?: (amount: number, upiId: string) => Promise<void>;
  onWithdraw: (amount: number, upiId: string) => Promise<void>;
  onRequireAuth: () => void;
  onOpenSubscriptions?: () => void;
  onOpenReferrals?: () => void;
  onOpenAdminWallets?: () => void;
  forceOpenDeposit?: boolean;
  onCloseForceDeposit?: () => void;
}

interface SelectedLedgerDetail {
  kind: 'transaction' | 'payment_request' | 'treasury_entry';
  id: string;
  title: string;
  subtitle: string;
  amount: number;
  isCredit: boolean;
  status: string;
  method: string;
  reference: string;
  createdAt?: string;
  updatedAt?: string;
  transaction?: Transaction | null;
  paymentRequest?: PaymentVerificationRequest | null;
  referralRecord?: ReferralCommissionRecord | null;
  instantReferral?: InstantReferralTransferRecord | null;
  linkedJob?: Job | null;
  treasuryEntry?: AdminTreasuryEntry | null;
}

type MemberLedgerFilter = 'all' | 'credit' | 'debit' | 'escrow' | 'referral';

function formatDateTimeShort(iso?: string): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  return new Date(ms).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateCompact(iso?: string): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  return new Date(ms).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatExtraKeyLabel(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function extractExtraScreenshotUrl(extra?: Record<string, unknown>): string {
  if (!extra) return '';
  const candidates = [
    extra.receiptImageUrl,
    extra.screenshotUrl,
    extra.proofImageUrl,
    extra.paymentProofUrl,
    extra.imageUrl,
    extra.receiptUrl,
  ];
  for (const val of candidates) {
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return '';
}

function isRenderableImageUrl(url: string): boolean {
  if (!url) return false;
  return url.startsWith('data:image/') || isSafeHttpUrl(url);
}

const TREASURY_CATEGORY_LABELS: Record<AdminTreasuryEntryCategory, string> = {
  subscription: 'Subscription',
  platform_fee: 'Job / Platform Fee',
  user_payout: 'User Payout',
  referral_payout: 'Referral Payout',
  adjustment: 'Adjustment',
};

const PURPOSE_LABELS: Record<PaymentVerificationRequest['purpose'], string> = {
  wallet_topup: 'Wallet Top-Up (UPI)',
  subscription: 'Pro Plan Subscription',
  withdrawal_request: 'UPI Withdrawal Request',
};

export const WalletView: React.FC<WalletViewProps> = ({
  uid,
  isAdmin = false,
  transactions,
  allAdminTransactions,
  allAdminPaymentRequests,
  allAdminReferralCommissions,
  referralCommissions = [],
  instantReferralTransfers = [],
  allProfiles = [],
  allUsers = [],
  jobs = [],
  availableBalance,
  pendingWithdrawalHold = 0,
  escrowHeld,
  totalEarned,
  referralEarned = 0,
  userUpiId = '',
  commerceConfig = DEFAULT_COMMERCE_CONFIG,
  paymentRequests = [],
  onDeposit,
  onSubmitWalletTopupProof,
  onSubmitWithdrawalRequest,
  onWithdraw,
  onRequireAuth,
  onOpenSubscriptions,
  onOpenReferrals,
  onOpenAdminWallets,
  forceOpenDeposit,
  onCloseForceDeposit,
}) => {
  const [modalMode, setModalMode] = useState<'deposit' | 'withdraw' | null>(null);
  const [upiVerifyOpen, setUpiVerifyOpen] = useState(false);
  const [amount, setAmount] = useState<number>(1000);
  const [upiId, setUpiId] = useState(userUpiId || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Member ledger filters
  const [memberFilter, setMemberFilter] = useState<MemberLedgerFilter>('all');
  const [memberSearch, setMemberSearch] = useState('');

  // Admin Treasury filters
  const [treasuryFilter, setTreasuryFilter] = useState<'all' | AdminTreasuryEntryCategory>('all');
  const [treasuryDirection, setTreasuryDirection] = useState<'all' | 'inflow' | 'outflow'>('all');
  const [treasurySearch, setTreasurySearch] = useState('');

  // Clickable Transaction & Proof Detail Modal + Screenshot Lightbox
  const [selectedDetail, setSelectedDetail] = useState<SelectedLedgerDetail | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [failedPreviewUrls, setFailedPreviewUrls] = useState<Record<string, boolean>>({});
  const [lightboxImage, setLightboxImage] = useState<{
    url: string;
    rawUrl: string;
    title: string;
    subtitle?: string;
  } | null>(null);
  const [lightboxZoom, setLightboxZoom] = useState(1);
  const [lightboxRotate, setLightboxRotate] = useState(0);

  const activeModal = !isAdmin && forceOpenDeposit ? 'deposit' : modalMode;

  useFormShieldLock('wallet_payment_modal', Boolean(activeModal || upiVerifyOpen || busy));

  useEffect(() => {
    if (userUpiId && !activeModal) setUpiId(userUpiId);
  }, [userUpiId, activeModal]);

  // Combined lookup pools for cross-referencing receipts, jobs, members & referral commissions
  const allKnownPaymentRequests = useMemo(() => {
    const map = new Map<string, PaymentVerificationRequest>();
    for (const r of allAdminPaymentRequests || []) {
      if (r?.id) map.set(r.id, r);
    }
    for (const r of paymentRequests || []) {
      if (r?.id && !map.has(r.id)) map.set(r.id, r);
    }
    return Array.from(map.values());
  }, [allAdminPaymentRequests, paymentRequests]);

  const allKnownTransactions = useMemo(() => {
    const map = new Map<string, Transaction>();
    for (const t of allAdminTransactions || []) {
      if (t?.id) map.set(t.id, t);
    }
    for (const t of transactions || []) {
      if (t?.id && !map.has(t.id)) map.set(t.id, t);
    }
    return Array.from(map.values());
  }, [allAdminTransactions, transactions]);

  const allKnownReferralCommissions = useMemo(() => {
    const map = new Map<string, ReferralCommissionRecord>();
    for (const c of allAdminReferralCommissions || []) {
      if (c?.id) map.set(c.id, c);
    }
    for (const c of referralCommissions || []) {
      if (c?.id && !map.has(c.id)) map.set(c.id, c);
    }
    return Array.from(map.values());
  }, [allAdminReferralCommissions, referralCommissions]);

  const memberNameByUid = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of allProfiles) {
      if (p?.uid) map.set(p.uid, getPublicDisplayName(p));
    }
    for (const u of allUsers) {
      if (u?.uid && !map.has(u.uid)) {
        map.set(u.uid, u.email || u.phone || 'Member');
      }
    }
    return map;
  }, [allProfiles, allUsers]);

  const jobById = useMemo(() => {
    const map = new Map<string, Job>();
    for (const j of jobs) {
      if (j?.id) map.set(j.id, j);
    }
    return map;
  }, [jobs]);

  const resolveAccountLabel = (accountUid?: string): string => {
    if (!accountUid) return '—';
    if (accountUid === uid) return 'Your Wallet';
    if (accountUid === 'external') return 'External UPI / Bank';
    if (accountUid === 'platform_admin' || accountUid === 'platform_treasury') {
      return 'Work Workers Treasury';
    }
    if (accountUid === 'upi_payout') return 'Personal UPI Account';
    if (accountUid === 'escrow_vault') return 'Protected Escrow Vault';
    return memberNameByUid.get(accountUid) || accountUid;
  };

  const findMatchedPaymentRequest = (params: {
    reference?: string;
    memberUid?: string;
    amount?: number;
    createdAt?: string;
    txType?: Transaction['type'];
  }): PaymentVerificationRequest | null => {
    const refNorm = (params.reference || '').trim().toLowerCase();
    if (refNorm) {
      const exact = allKnownPaymentRequests.find((req) => {
        const reqUtr = (req.utrNumber || '').trim().toLowerCase();
        const reqId = (req.id || '').trim().toLowerCase();
        if (reqUtr && (reqUtr === refNorm || refNorm.includes(reqUtr) || reqUtr.includes(refNorm))) {
          return true;
        }
        if (reqId && (reqId === refNorm || refNorm.includes(reqId))) return true;
        return false;
      });
      if (exact) return exact;
    }

    if (params.memberUid && typeof params.amount === 'number') {
      const targetMs = params.createdAt ? Date.parse(params.createdAt) : NaN;
      const expectedPurpose =
        params.txType === 'deposit'
          ? 'wallet_topup'
          : params.txType === 'subscription_payment'
            ? 'subscription'
            : params.txType === 'withdrawal' || params.txType === 'admin_payout'
              ? 'withdrawal_request'
              : null;

      let best: PaymentVerificationRequest | null = null;
      let bestDiff = Number.POSITIVE_INFINITY;
      for (const req of allKnownPaymentRequests) {
        if (req.uid !== params.memberUid) continue;
        if (expectedPurpose && req.purpose !== expectedPurpose) continue;
        if (Math.abs((Number(req.finalAmount) || 0) - params.amount) > 0.5) continue;
        const reqMs = Date.parse(req.reviewedAt || req.createdAt || '');
        const diff =
          !Number.isNaN(targetMs) && !Number.isNaN(reqMs)
            ? Math.abs(targetMs - reqMs)
            : 1000 * 60 * 60 * 24;
        if (diff < 1000 * 60 * 60 * 72 && diff < bestDiff) {
          best = req;
          bestDiff = diff;
        }
      }
      if (best) return best;
    }
    return null;
  };

  const findMatchedReferralRecord = (tx: Transaction): {
    commission: ReferralCommissionRecord | null;
    instant: InstantReferralTransferRecord | null;
  } => {
    const refNorm = (tx.reference || '').trim().toLowerCase();
    const instant =
      instantReferralTransfers.find(
        (tr) =>
          tr.id === tx.id ||
          (tr.coreWalletRef && tr.coreWalletRef === tx.reference) ||
          (refNorm &&
            ((tr.coreWalletRef || '').toLowerCase() === refNorm ||
              (tr.sourceRefId || '').toLowerCase() === refNorm ||
              (tr.id || '').toLowerCase() === refNorm))
      ) || null;

    const commission =
      allKnownReferralCommissions.find(
        (c) =>
          c.id === tx.id ||
          (refNorm &&
            ((c.payoutReference || '').toLowerCase() === refNorm ||
              (c.paymentRequestId || '').toLowerCase() === refNorm ||
              (c.id || '').toLowerCase() === refNorm)) ||
          (tx.type === 'referral_commission' &&
            c.referrerUid === tx.toUid &&
            Math.abs((Number(c.commissionAmount) || 0) - tx.amount) < 0.5 &&
            tx.createdAt &&
            c.createdAt &&
            Math.abs(Date.parse(tx.createdAt) - Date.parse(c.createdAt)) < 1000 * 60 * 60 * 24)
      ) || null;

    return { commission, instant };
  };

  const isTransactionCreditForMember = (tx: Transaction): boolean =>
    (tx.type === 'deposit' && tx.toUid === uid) ||
    (tx.type === 'referral_commission' && tx.toUid === uid) ||
    (tx.type === 'escrow_release' && tx.toUid === uid) ||
    (tx.type === 'escrow_refund' && tx.toUid === uid) ||
    (tx.type === 'admin_credit' && tx.toUid === uid) ||
    (tx.type === 'admin_payout' && tx.toUid === uid && tx.fromUid !== uid);

  const openTransactionDetail = (tx: Transaction) => {
    const memberUid =
      tx.fromUid && tx.fromUid !== 'external' && tx.fromUid !== 'platform_admin'
        ? tx.fromUid
        : tx.toUid;
    const matchedReq = findMatchedPaymentRequest({
      reference: tx.reference,
      memberUid: uid && !isAdmin ? uid : memberUid,
      amount: tx.amount,
      createdAt: tx.createdAt || tx.updatedAt,
      txType: tx.type,
    });
    const { commission, instant } = findMatchedReferralRecord(tx);
    const linkedJob = tx.jobId ? jobById.get(tx.jobId) || null : null;

    setSelectedDetail({
      kind: 'transaction',
      id: tx.id,
      title: tx.label || tx.type.replace(/_/g, ' '),
      subtitle: tx.type.replace(/_/g, ' '),
      amount: tx.amount,
      isCredit: isTransactionCreditForMember(tx),
      status: tx.status,
      method: tx.method,
      reference: tx.reference || tx.id,
      createdAt: tx.createdAt,
      updatedAt: tx.updatedAt,
      transaction: tx,
      paymentRequest: matchedReq,
      referralRecord: commission,
      instantReferral: instant,
      linkedJob,
    });
  };

  const openPaymentRequestDetail = (req: PaymentVerificationRequest) => {
    const isCredit = req.purpose === 'wallet_topup';
    const matchedTx =
      allKnownTransactions.find(
        (t) =>
          (req.utrNumber && t.reference === req.utrNumber) ||
          t.reference === req.id ||
          (t.amount === req.finalAmount &&
            (t.toUid === req.uid || t.fromUid === req.uid) &&
            req.createdAt &&
            t.createdAt &&
            Math.abs(Date.parse(t.createdAt) - Date.parse(req.createdAt)) < 1000 * 60 * 60 * 48)
      ) || null;

    setSelectedDetail({
      kind: 'payment_request',
      id: req.id,
      title:
        req.purpose === 'wallet_topup'
          ? 'UPI Wallet Top-Up Request'
          : req.purpose === 'subscription'
            ? req.planName || 'Pro Plan Payment'
            : 'UPI Withdrawal Request',
      subtitle: PURPOSE_LABELS[req.purpose],
      amount: req.finalAmount,
      isCredit,
      status: req.status,
      method: 'upi',
      reference: req.utrNumber || req.id,
      createdAt: req.createdAt,
      updatedAt: req.reviewedAt,
      transaction: matchedTx,
      paymentRequest: req,
    });
  };

  const openTreasuryEntryDetail = (entry: AdminTreasuryEntry) => {
    const matchedTx = allKnownTransactions.find((t) => t.id === entry.id) || null;
    const matchedReq = findMatchedPaymentRequest({
      reference: entry.reference,
      memberUid: entry.memberUid,
      amount: entry.amount,
      createdAt: entry.createdAt,
      txType: matchedTx?.type,
    });
    const matchedCommission =
      allKnownReferralCommissions.find(
        (c) =>
          c.id === entry.id ||
          (entry.reference && c.payoutReference === entry.reference)
      ) || null;
    const linkedJob = matchedTx?.jobId ? jobById.get(matchedTx.jobId) || null : null;

    setSelectedDetail({
      kind: 'treasury_entry',
      id: entry.id,
      title: entry.label,
      subtitle: TREASURY_CATEGORY_LABELS[entry.category],
      amount: entry.amount,
      isCredit: entry.direction === 'inflow',
      status: matchedTx?.status || matchedReq?.status || 'completed',
      method: entry.method,
      reference: entry.reference || entry.id,
      createdAt: entry.createdAt,
      updatedAt: matchedTx?.updatedAt || matchedReq?.reviewedAt,
      transaction: matchedTx,
      paymentRequest: matchedReq,
      referralRecord: matchedCommission,
      linkedJob,
      treasuryEntry: entry,
    });
  };

  const handleCopyText = (key: string, value: string) => {
    if (!value) return;
    void navigator.clipboard?.writeText(value);
    setCopiedField(key);
    window.setTimeout(() => setCopiedField(null), 1800);
  };

  const openReceiptLightbox = (rawUrl: string, title: string, subtitle?: string) => {
    const displayUrl = rawUrl.startsWith('data:image/') ? rawUrl : getDriveImageSrc(rawUrl);
    setLightboxZoom(1);
    setLightboxRotate(0);
    setLightboxImage({ url: displayUrl, rawUrl, title, subtitle });
  };

  const adminTreasury = useMemo(() => {
    if (!isAdmin) return null;
    return computeSharedAdminTreasury(
      allAdminTransactions || transactions,
      allAdminPaymentRequests || paymentRequests,
      allAdminReferralCommissions || [],
      allProfiles,
      allUsers,
      instantReferralTransfers
    );
  }, [
    isAdmin,
    allAdminTransactions,
    transactions,
    allAdminPaymentRequests,
    paymentRequests,
    allAdminReferralCommissions,
    allProfiles,
    allUsers,
    instantReferralTransfers,
  ]);

  const memberTrend = useMemo(
    () => buildMember7DayTrend({ uid, transactions }),
    [uid, transactions]
  );

  const treasuryTrend = useMemo(
    () =>
      buildTreasury7DayTrend({
        entries: adminTreasury?.entries || [],
      }),
    [adminTreasury]
  );

  const filteredTreasuryEntries = useMemo(() => {
    if (!adminTreasury) return [];
    const q = treasurySearch.trim().toLowerCase();
    return adminTreasury.entries.filter((entry) => {
      if (treasuryFilter !== 'all' && entry.category !== treasuryFilter) return false;
      if (treasuryDirection !== 'all' && entry.direction !== treasuryDirection) return false;
      if (q) {
        const hay = `${entry.label} ${entry.memberName} ${entry.reference} ${entry.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [adminTreasury, treasuryFilter, treasuryDirection, treasurySearch]);

  const filteredMemberTransactions = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return transactions.filter((tx) => {
      const isCredit = isTransactionCreditForMember(tx);
      if (memberFilter === 'credit' && !isCredit) return false;
      if (memberFilter === 'debit' && isCredit) return false;
      if (
        memberFilter === 'escrow' &&
        tx.type !== 'escrow_lock' &&
        tx.type !== 'escrow_release' &&
        tx.type !== 'escrow_refund'
      ) {
        return false;
      }
      if (memberFilter === 'referral' && tx.type !== 'referral_commission') return false;
      if (q) {
        const linkedJobTitle = tx.jobId ? jobById.get(tx.jobId)?.title || '' : '';
        const hay = `${tx.label} ${tx.type} ${tx.reference} ${tx.method} ${tx.status} ${linkedJobTitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions, memberFilter, memberSearch, uid, jobById]);

  const pendingTopups = paymentRequests.filter(
    (r) => r.uid === uid && r.purpose === 'wallet_topup' && r.status === 'pending'
  );
  const myWithdrawalRequests = paymentRequests
    .filter((r) => r.uid === uid && r.purpose === 'withdrawal_request')
    .sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0));
  const pendingWithdrawals = myWithdrawalRequests.filter((r) => r.status === 'pending');

  const closeModal = () => {
    setModalMode(null);
    setError(null);
    onCloseForceDeposit?.();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (activeModal === 'deposit') {
      if (amount < 50 || amount > 500000) {
        setError('Enter a top-up amount between ₹50 and ₹5,00,000.');
        return;
      }
      if (onSubmitWalletTopupProof) {
        closeModal();
        setUpiVerifyOpen(true);
        return;
      }
      setBusy(true);
      try {
        await onDeposit(amount, 'upi', `UPI-${Date.now().toString().slice(-6)}`);
        closeModal();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Transaction failed.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (amount < 10 || amount > 500000) {
      setError('Enter a withdrawal amount between ₹10 and ₹5,00,000.');
      return;
    }
    if (amount > availableBalance) {
      setError('Withdrawal amount exceeds your available balance.');
      return;
    }
    const cleanUpi = upiId.trim();
    if (!cleanUpi || !cleanUpi.includes('@')) {
      setError('Please enter a valid UPI ID (e.g. yourname@okaxis).');
      return;
    }

    setBusy(true);
    try {
      if (onSubmitWithdrawalRequest) {
        await onSubmitWithdrawalRequest(amount, cleanUpi);
      } else {
        await onWithdraw(amount, cleanUpi);
      }
      closeModal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Withdrawal request failed.');
    } finally {
      setBusy(false);
    }
  };

  // ==================== SHARED TRANSACTION & PROOF DETAIL SHEET / MODAL ====================
  const renderTransactionDetailModal = () => {
    if (!selectedDetail) return null;
    const req = selectedDetail.paymentRequest;
    const tx = selectedDetail.transaction;
    const job = selectedDetail.linkedJob;
    const refRec = selectedDetail.referralRecord;
    const instRef = selectedDetail.instantReferral;

    const rawReceiptUrl =
      (req?.receiptImageUrl && req.receiptImageUrl.trim()) ||
      extractExtraScreenshotUrl(req?.extra);
    const displayReceiptUrl = rawReceiptUrl
      ? rawReceiptUrl.startsWith('data:image/')
        ? rawReceiptUrl
        : getDriveImageSrc(rawReceiptUrl)
      : '';
    const canShowReceiptImg =
      Boolean(displayReceiptUrl) &&
      !failedPreviewUrls[displayReceiptUrl] &&
      isRenderableImageUrl(displayReceiptUrl);

    const extraEntries: Array<[string, string]> = [];
    if (req?.extra && typeof req.extra === 'object') {
      const ignored = new Set([
        'receiptImageUrl',
        'screenshotUrl',
        'proofImageUrl',
        'paymentProofUrl',
        'imageUrl',
        'receiptUrl',
      ]);
      for (const [k, v] of Object.entries(req.extra)) {
        if (ignored.has(k) || v === null || v === undefined || v === '') continue;
        const formatted =
          typeof v === 'object' ? JSON.stringify(v) : String(v);
        if (formatted.trim()) extraEntries.push([formatExtraKeyLabel(k), formatted]);
      }
    }

    const statusToneClass =
      selectedDetail.status === 'completed' || selectedDetail.status === 'approved'
        ? 'text-emerald-700 dark:text-emerald-400'
        : selectedDetail.status === 'held'
          ? 'text-indigo-700 dark:text-indigo-400'
          : selectedDetail.status === 'disputed' || selectedDetail.status === 'rejected'
            ? 'text-red-600 dark:text-red-400'
            : 'text-amber-700 dark:text-amber-400';

    return (
      <OverlayPortal>
        <div
          onClick={() => setSelectedDetail(null)}
          className={`fixed inset-0 ${OVERLAY_Z.modal} bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4`}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tx-detail-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-xl max-h-[90vh] rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Mobile Drag Handle */}
            <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
              <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>

            {/* Modal Header */}
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    selectedDetail.isCredit
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {selectedDetail.isCredit ? (
                    <ArrowDownLeft className="w-5 h-5" />
                  ) : (
                    <ArrowUpRight className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3
                    id="tx-detail-modal-title"
                    className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate"
                  >
                    Transaction Details
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 capitalize truncate">
                    {selectedDetail.subtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="min-w-[40px] min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center shrink-0"
                aria-label="Close transaction details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Hero Amount & Description Summary */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-4 space-y-2">
                <div className="flex items-baseline justify-between gap-3 flex-wrap">
                  <div
                    className={`font-mono text-2xl sm:text-3xl font-bold tabular-nums ${
                      selectedDetail.isCredit
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {selectedDetail.isCredit ? '+' : '-'}
                    {formatINR(selectedDetail.amount)}
                  </div>
                  <span className={`text-xs font-bold capitalize ${statusToneClass}`}>
                    {selectedDetail.status === 'approved'
                      ? 'Approved / Completed'
                      : selectedDetail.status}
                  </span>
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                  {selectedDetail.title}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 flex-wrap font-mono">
                  <span>{formatDateTimeShort(selectedDetail.createdAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="uppercase">{selectedDetail.method}</span>
                  {selectedDetail.updatedAt &&
                    selectedDetail.updatedAt !== selectedDetail.createdAt && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Updated {formatDateCompact(selectedDetail.updatedAt)}</span>
                      </>
                    )}
                </div>
              </div>

              {/* Payment Proof / Uploaded Screenshot Section */}
              {rawReceiptUrl && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/50 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                      <FileImage className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      Uploaded Payment Screenshot / Receipt
                    </span>
                    <div className="flex items-center gap-2">
                      {canShowReceiptImg && (
                        <button
                          type="button"
                          onClick={() =>
                            openReceiptLightbox(
                              rawReceiptUrl,
                              selectedDetail.title,
                              `Ref / UTR: ${selectedDetail.reference} · ${formatINR(selectedDetail.amount)}`
                            )
                          }
                          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                          Full Screen
                        </button>
                      )}
                      {isSafeHttpUrl(rawReceiptUrl) && (
                        <a
                          href={rawReceiptUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Open
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="p-3 bg-slate-100/70 dark:bg-slate-950 flex items-center justify-center">
                    {canShowReceiptImg ? (
                      <button
                        type="button"
                        onClick={() =>
                          openReceiptLightbox(
                            rawReceiptUrl,
                            selectedDetail.title,
                            `Ref / UTR: ${selectedDetail.reference} · ${formatINR(selectedDetail.amount)}`
                          )
                        }
                        className="relative group rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 max-h-64 w-full flex items-center justify-center bg-white dark:bg-slate-900"
                      >
                        <img loading="lazy" decoding="async"
                          src={displayReceiptUrl}
                          alt="Uploaded payment receipt screenshot"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedPreviewUrls((prev) => ({
                              ...prev,
                              [displayReceiptUrl]: true,
                            }))
                          }
                          className="max-h-64 w-auto object-contain group-hover:scale-[1.02] transition-transform"
                        />
                        <span className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-slate-950/75 text-white text-[11px] font-semibold inline-flex items-center gap-1">
                          <ZoomIn className="w-3.5 h-3.5" />
                          Tap to zoom
                        </span>
                      </button>
                    ) : (
                      <div className="py-6 px-4 text-center space-y-2">
                        <FileImage className="w-7 h-7 mx-auto text-slate-400" />
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Receipt image stored externally on Google Drive.
                        </p>
                        {isSafeHttpUrl(rawReceiptUrl) && (
                          <a
                            href={rawReceiptUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="brand-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            View Receipt Screenshot
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Core Ledger Metadata */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-500 dark:text-slate-400">Reference / UTR</span>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {selectedDetail.reference || '—'}
                    </span>
                    {selectedDetail.reference && (
                      <button
                        type="button"
                        onClick={() => handleCopyText('ref', selectedDetail.reference)}
                        className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white shrink-0"
                        title="Copy reference"
                      >
                        {copiedField === 'ref' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-500 dark:text-slate-400">Record ID</span>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono text-slate-700 dark:text-slate-300 truncate max-w-[200px]">
                      {selectedDetail.id}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyText('id', selectedDetail.id)}
                      className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white shrink-0"
                      title="Copy ID"
                    >
                      {copiedField === 'id' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {tx && (
                  <>
                    <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <span className="text-slate-500 dark:text-slate-400">From</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100 text-right truncate">
                        {resolveAccountLabel(tx.fromUid)}
                      </span>
                    </div>
                    <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <span className="text-slate-500 dark:text-slate-400">To</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100 text-right truncate">
                        {resolveAccountLabel(tx.toUid)}
                      </span>
                    </div>
                  </>
                )}

                {selectedDetail.treasuryEntry && !tx && (
                  <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                    <span className="text-slate-500 dark:text-slate-400">Member</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100 text-right">
                      {selectedDetail.treasuryEntry.memberName}
                    </span>
                  </div>
                )}
              </div>

              {/* Linked Payment Request / UPI Proof Details */}
              {req && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50/80 dark:bg-slate-950/60 border-b border-slate-100 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <QrCode className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    UPI &amp; Verification Details
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <span className="text-slate-500 dark:text-slate-400">Purpose</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {PURPOSE_LABELS[req.purpose]}
                      </span>
                    </div>
                    {req.userName && (
                      <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <span className="text-slate-500 dark:text-slate-400">Submitted By</span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100 text-right">
                          {req.userName}
                          {req.userEmail ? ` (${req.userEmail})` : ''}
                        </span>
                      </div>
                    )}
                    {req.userUpiId && (
                      <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <span className="text-slate-500 dark:text-slate-400">Member UPI ID</span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {req.userUpiId}
                        </span>
                      </div>
                    )}
                    {req.adminUpiId && (
                      <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <span className="text-slate-500 dark:text-slate-400">Platform UPI ID</span>
                        <span className="font-mono text-slate-700 dark:text-slate-300">
                          {req.adminUpiId}
                        </span>
                      </div>
                    )}
                    {req.planName && (
                      <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <span className="text-slate-500 dark:text-slate-400">Plan</span>
                        <span className="font-semibold text-amber-700 dark:text-amber-400">
                          {req.planName}
                          {req.durationDays ? ` (${req.durationDays} days)` : ''}
                        </span>
                      </div>
                    )}
                    {req.discountAmount > 0 && (
                      <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <span className="text-slate-500 dark:text-slate-400">Pricing Breakdown</span>
                        <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {formatINR(req.originalAmount)} − {formatINR(req.discountAmount)} ={' '}
                          <strong>{formatINR(req.finalAmount)}</strong>
                        </span>
                      </div>
                    )}
                    {req.couponCodeUsed && (
                      <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <span className="text-slate-500 dark:text-slate-400">Coupon Used</span>
                        <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                          {req.couponCodeUsed}
                        </span>
                      </div>
                    )}
                    {req.referralCodeUsed && (
                      <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <span className="text-slate-500 dark:text-slate-400">Referral Code Used</span>
                        <span className="font-mono font-semibold text-indigo-700 dark:text-indigo-400">
                          {req.referralCodeUsed}
                        </span>
                      </div>
                    )}
                    {req.adminNote && (
                      <div className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <span className="text-slate-500 dark:text-slate-400">Admin Note</span>
                        <span className="font-medium text-slate-900 dark:text-slate-100 sm:text-right">
                          {req.adminNote}
                        </span>
                      </div>
                    )}
                    {req.reviewedAt && (
                      <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <span className="text-slate-500 dark:text-slate-400">Reviewed At</span>
                        <span className="font-mono text-slate-700 dark:text-slate-300">
                          {formatDateTimeShort(req.reviewedAt)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Linked Job Details (for Escrow / Job Fees) */}
              {job && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50/80 dark:bg-slate-950/60 border-b border-slate-100 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Briefcase className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    Linked Job &amp; Escrow Info
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <span className="text-slate-500 dark:text-slate-400">Job Title</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100 text-right">
                        {job.title}
                      </span>
                    </div>
                    <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <span className="text-slate-500 dark:text-slate-400">Shop / Employer</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200 text-right">
                        {job.shopName}
                      </span>
                    </div>
                    <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <span className="text-slate-500 dark:text-slate-400">Location</span>
                      <span className="text-slate-700 dark:text-slate-300 text-right">
                        {job.city}
                      </span>
                    </div>
                    <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <span className="text-slate-500 dark:text-slate-400">Job Wage &amp; Escrow</span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatJobWage(job).full} · {job.escrowStatus}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Linked Referral Commission Details */}
              {(refRec || instRef) && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50/80 dark:bg-slate-950/60 border-b border-slate-100 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Gift className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    Referral Commission Breakdown
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <span className="text-slate-500 dark:text-slate-400">Level</span>
                      <span className="font-semibold text-indigo-700 dark:text-indigo-400">
                        {instRef?.referralLevel === 0 || refRec?.referralLevel === 0
                          ? 'Welcome Bonus'
                          : `Level ${instRef?.referralLevel ?? refRec?.referralLevel ?? 1}`}
                      </span>
                    </div>
                    <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <span className="text-slate-500 dark:text-slate-400">Referred Member</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {instRef?.referredName || refRec?.referredName || '—'}
                      </span>
                    </div>
                    {(instRef?.referralCodeUsed || refRec?.referralCodeUsed) && (
                      <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <span className="text-slate-500 dark:text-slate-400">Referral Code</span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {instRef?.referralCodeUsed || refRec?.referralCodeUsed}
                        </span>
                      </div>
                    )}
                    {instRef?.triggerType && (
                      <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <span className="text-slate-500 dark:text-slate-400">Trigger Event</span>
                        <span className="font-medium capitalize text-slate-800 dark:text-slate-200">
                          {instRef.triggerType === 'pro_plan' ? 'Pro Plan Activation' : 'Signup Bonus'}
                        </span>
                      </div>
                    )}
                    {(typeof refRec?.commissionPercent === 'number' && refRec.commissionPercent > 0) ||
                    (typeof instRef?.percentApplied === 'number' && instRef.percentApplied > 0) ? (
                      <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <span className="text-slate-500 dark:text-slate-400">Commission Rate</span>
                        <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                          {refRec?.commissionPercent ?? instRef?.percentApplied}%
                          {refRec?.subscriptionAmount
                            ? ` of ${formatINR(refRec.subscriptionAmount)}`
                            : instRef?.planAmount
                              ? ` of ${formatINR(instRef.planAmount)}`
                              : ''}
                        </span>
                      </div>
                    ) : null}
                  </div>
                </div>
              )}

              {/* Extra Metadata Submitted */}
              {extraEntries.length > 0 && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50/80 dark:bg-slate-950/60 border-b border-slate-100 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-slate-100">
                    Additional Submitted Details
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {extraEntries.map(([label, val]) => (
                      <div key={label} className="px-4 py-2.5 flex items-start justify-between gap-3">
                        <span className="text-slate-500 dark:text-slate-400 shrink-0">{label}</span>
                        <span className="font-medium text-slate-900 dark:text-slate-100 text-right break-all">
                          {val}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="w-full sm:w-auto min-h-[42px] px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </OverlayPortal>
    );
  };

  // ==================== FULL-SCREEN RECEIPT SCREENSHOT LIGHTBOX ====================
  const renderReceiptLightbox = () => {
    if (!lightboxImage) return null;
    return (
      <OverlayPortal>
        <div
          onClick={() => setLightboxImage(null)}
          className={`fixed inset-0 ${OVERLAY_Z.lightbox} bg-slate-950/90 backdrop-blur-xs p-3 sm:p-5 flex flex-col`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-4xl w-full mx-auto flex items-center justify-between gap-3 pb-3 text-white"
          >
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">{lightboxImage.title}</div>
              {lightboxImage.subtitle && (
                <div className="text-xs font-mono text-slate-300 truncate">
                  {lightboxImage.subtitle}
                </div>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setLightboxZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setLightboxZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setLightboxRotate((r) => (r + 90) % 360)}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center"
                aria-label="Rotate receipt"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              {isSafeHttpUrl(lightboxImage.rawUrl) && (
                <a
                  href={lightboxImage.rawUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center"
                  aria-label="Open original image"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-red-600 hover:bg-red-700 flex items-center justify-center"
                aria-label="Close fullscreen preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex-1 overflow-auto flex items-center justify-center"
          >
            <img loading="lazy" decoding="async"
              src={lightboxImage.url}
              alt={lightboxImage.title}
              referrerPolicy="no-referrer"
              style={{
                transform: `scale(${lightboxZoom}) rotate(${lightboxRotate}deg)`,
                transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
              className="max-h-[80vh] max-w-full object-contain rounded-xl shadow-2xl"
             
            />
          </div>
        </div>
      </OverlayPortal>
    );
  };

  if (!uid) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
        <Wallet className="w-8 h-8 mx-auto text-slate-400" />
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
          Protected Escrow Wallet
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Continue with Google to add funds via UPI, lock job escrow safely before work begins, and request UPI payouts from your earnings.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="brand-btn min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold"
        >
          Continue with Google
        </button>
      </div>
    );
  }

  // ==================== SINGLE UNIFIED SHARED ADMIN TREASURY WALLET ====================
  if (isAdmin && adminTreasury) {
    return (
      <div className="space-y-5">
        <ThemeStageBanner
          variant="wallet"
          icon={<Building2 className="w-4 h-4 text-amber-300 shrink-0" />}
          title="Shared Admin Treasury Wallet"
          subtitle="Unified platform treasury shared across all Admins — tap any ledger entry to inspect full details and receipts."
          metrics={
            <>
              <span className="font-mono text-amber-300 font-semibold">
                Net {formatINR(adminTreasury.netTreasuryBalance)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{adminTreasury.pendingWithdrawalCount} Pending Payouts</span>
            </>
          }
          actions={
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
              {onOpenAdminWallets && (
                <button
                  type="button"
                  onClick={onOpenAdminWallets}
                  className="btn-3d-royal btn-shine-sweep min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Users className="w-4 h-4 shrink-0" />
                  User Payouts
                  {adminTreasury.pendingWithdrawalCount > 0
                    ? ` (${adminTreasury.pendingWithdrawalCount})`
                    : ''}
                </button>
              )}
              {onOpenReferrals && (
                <button
                  type="button"
                  onClick={onOpenReferrals}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <GitFork className="w-4 h-4 shrink-0" />
                  Referral Tree
                </button>
              )}
            </div>
          }
        />

        {/* 7-Day Earnings / Spending Trend Chart directly above Treasury Balance Summary */}
        <WalletTrendChart
          trend={treasuryTrend}
          title="7-Day Treasury Cash Flow"
          subtitle="Daily platform inflow vs payouts over the past 7 days"
          earningsLabel="Inflow"
          spendingLabel="Payouts"
        />

        {/* 2x2 Mobile / 4-Col Desktop Financial KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4">
            <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
              Net Treasury Balance
            </div>
            <div
              className={`font-mono text-lg sm:text-2xl font-bold tabular-nums mt-1 ${
                adminTreasury.netTreasuryBalance >= 0
                  ? 'text-slate-900 dark:text-slate-100'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {formatINR(adminTreasury.netTreasuryBalance)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 truncate">
              Revenue minus Payouts
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4">
            <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
              Gross Revenue (Inflow)
            </div>
            <div className="font-mono text-lg sm:text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1">
              +{formatINR(adminTreasury.grossAppRevenue)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums truncate">
              Plans {formatINR(adminTreasury.subscriptionRevenue)} · Fees {formatINR(adminTreasury.jobFeeRevenue)}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4">
            <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
              Payouts Disbursed
            </div>
            <div className="font-mono text-lg sm:text-2xl font-bold text-red-600 dark:text-red-400 tabular-nums mt-1">
              -{formatINR(adminTreasury.totalPayoutsDisbursed)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums truncate">
              Users {formatINR(adminTreasury.userPayoutsDisbursed)} · Ref {formatINR(adminTreasury.referralPayoutsDisbursed)}
            </div>
          </div>

          <div
            onClick={onOpenAdminWallets}
            role={onOpenAdminWallets ? 'button' : undefined}
            tabIndex={onOpenAdminWallets ? 0 : undefined}
            onKeyDown={(e) => {
              if (onOpenAdminWallets && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                onOpenAdminWallets();
              }
            }}
            className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4 ${
              onOpenAdminWallets
                ? 'cursor-pointer hover:border-amber-400 dark:hover:border-amber-700 transition-colors'
                : ''
            }`}
          >
            <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center justify-between gap-1">
              <span className="truncate">Pending Payouts</span>
              {onOpenAdminWallets && (
                <span className="text-[11px] font-semibold brand-text shrink-0">Pay →</span>
              )}
            </div>
            <div className="font-mono text-lg sm:text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-1">
              {formatINR(adminTreasury.pendingWithdrawalTotal)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 truncate">
              {adminTreasury.pendingWithdrawalCount} awaiting transfer
            </div>
          </div>
        </div>

        {/* Accounting Summary Strip */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 px-4 py-3 text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              Receive UPI:{' '}
              <strong className="font-mono text-slate-900 dark:text-slate-100">
                {commerceConfig.adminUpiId}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Referred Plan Rev:{' '}
              <strong className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatINR(adminTreasury.revenueFromReferredPlans)}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Ref Commissions:{' '}
              <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatINR(adminTreasury.referralCommissionsAwarded)}
              </strong>
            </span>
          </div>
          <span className="text-slate-500 dark:text-slate-400">
            Shared across all active Admins
          </span>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="overflow-x-auto pb-0.5">
            <div className="inline-flex gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              {(
                [
                  { key: 'all', label: `All (${adminTreasury.entries.length})` },
                  { key: 'subscription', label: 'Subscriptions' },
                  { key: 'platform_fee', label: 'Job Fees' },
                  { key: 'user_payout', label: 'User Payouts' },
                  { key: 'referral_payout', label: 'Ref Payouts' },
                  { key: 'adjustment', label: 'Adjustments' },
                ] as const
              ).map((tabItem) => (
                <button
                  key={tabItem.key}
                  type="button"
                  onClick={() => setTreasuryFilter(tabItem.key)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    treasuryFilter === tabItem.key
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tabItem.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs self-start sm:self-auto">
              {(
                [
                  { key: 'all', label: 'All' },
                  { key: 'inflow', label: 'Inflow (+)' },
                  { key: 'outflow', label: 'Outflow (-)' },
                ] as const
              ).map((dir) => (
                <button
                  key={dir.key}
                  type="button"
                  onClick={() => setTreasuryDirection(dir.key)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg font-semibold whitespace-nowrap ${
                    treasuryDirection === dir.key
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {dir.label}
                </button>
              ))}
            </div>

            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={treasurySearch}
                onChange={(e) => setTreasurySearch(e.target.value)}
                placeholder="Search member, UTR, description..."
                className="w-full min-h-[40px] pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {/* Shared Treasury History Ledger (Mobile Cards + Desktop Table — All Clickable) */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Platform Treasury History
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Tap any entry to view full payment details &amp; receipt screenshot
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
              {filteredTreasuryEntries.length} records
            </span>
          </div>

          {filteredTreasuryEntries.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No treasury entries match the selected filter yet. Approved Pro subscriptions, job acceptance fees, and settled user payouts appear here automatically.
            </div>
          ) : (
            <>
              {/* Mobile Interactive List */}
              <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                {filteredTreasuryEntries.map((entry) => {
                  const isInflow = entry.direction === 'inflow';
                  const hasReceipt = Boolean(
                    findMatchedPaymentRequest({
                      reference: entry.reference,
                      memberUid: entry.memberUid,
                      amount: entry.amount,
                      createdAt: entry.createdAt,
                    })?.receiptImageUrl
                  );
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => openTreasuryEntryDetail(entry)}
                      className="w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 active:bg-slate-100/70 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                            isInflow
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                              : 'bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400'
                          }`}
                        >
                          {isInflow ? (
                            <ArrowDownLeft className="w-4 h-4" />
                          ) : (
                            <ArrowUpRight className="w-4 h-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {entry.label}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {entry.memberName} · {TREASURY_CATEGORY_LABELS[entry.category]}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <span>{formatDateCompact(entry.createdAt)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-[120px]">{entry.reference}</span>
                            {hasReceipt && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-0.5 font-sans font-semibold">
                                  <FileImage className="w-3 h-3" />
                                  Receipt
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="text-right">
                          <div
                            className={`font-mono text-sm font-bold tabular-nums ${
                              isInflow
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {isInflow ? '+' : '-'}
                            {formatINR(entry.amount)}
                          </div>
                          <div className="text-[10px] uppercase font-mono text-slate-400">
                            {entry.method}
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                    <tr>
                      <th className="px-5 py-3 font-medium">Date &amp; Time</th>
                      <th className="px-4 py-3 font-medium">Description &amp; Member</th>
                      <th className="px-4 py-3 font-medium">Category</th>
                      <th className="px-4 py-3 font-medium">Reference / UTR</th>
                      <th className="px-5 py-3 font-medium text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredTreasuryEntries.map((entry) => {
                      const isInflow = entry.direction === 'inflow';
                      const hasReceipt = Boolean(
                        findMatchedPaymentRequest({
                          reference: entry.reference,
                          memberUid: entry.memberUid,
                          amount: entry.amount,
                          createdAt: entry.createdAt,
                        })?.receiptImageUrl
                      );
                      return (
                        <tr
                          key={entry.id}
                          onClick={() => openTreasuryEntryDetail(entry)}
                          className="cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="px-5 py-3 text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                            {formatDateTimeShort(entry.createdAt)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                              <span>{entry.label}</span>
                              {hasReceipt && (
                                <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                                  <FileImage className="w-3.5 h-3.5" />
                                  Receipt
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500">
                              {entry.memberName} · <span className="uppercase font-mono">{entry.method}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {TREASURY_CATEGORY_LABELS[entry.category]}
                          </td>
                          <td className="px-4 py-3 text-xs font-mono text-slate-500 whitespace-nowrap">
                            {entry.reference}
                          </td>
                          <td className="px-5 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <span
                                className={`font-mono font-semibold tabular-nums ${
                                  isInflow
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-red-600 dark:text-red-400'
                                }`}
                              >
                                {isInflow ? '+' : '-'}
                                {formatINR(entry.amount)}
                              </span>
                              <ChevronRight className="w-4 h-4 text-slate-400" />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {renderTransactionDetailModal()}
        {renderReceiptLightbox()}
      </div>
    );
  }

  // ==================== MEMBER ESCROW WALLET & WITHDRAWAL REQUESTS ====================
  return (
    <div className="space-y-5">
      {/* 7-Day Earnings / Spending Trend Chart directly above Wallet Balance Summary */}
      <WalletTrendChart
        trend={memberTrend}
        title="7-Day Earnings & Spending"
        subtitle="Your daily wallet credits and outflows over the past 7 days"
        earningsLabel="Earnings"
        spendingLabel="Spending"
      />

      {/* Executive Balance Hero Card (Mobile-First Ergonomic Action Hub) */}
      <div className="shine-card-3d relative overflow-hidden rounded-2xl border border-slate-700/80 bg-[#081026] bg-gradient-to-br from-slate-950 via-[#0f1c3f] to-indigo-950 text-white p-5 sm:p-6 shadow-[0_20px_42px_-16px_rgba(15,23,42,0.55)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 texture-brushed-lux opacity-90"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 texture-crystalline-grid opacity-50"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 86% 22%, rgba(251, 191, 36, 0.24), transparent 56%)',
          }}
        />
        <SprinkleOverlay count={14} seed={202} />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-amber-300/95 font-semibold">
              <Wallet className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Protected Escrow Wallet · Available Balance</span>
            </div>
            <div className="font-mono text-3xl sm:text-4xl font-bold tabular-nums tracking-tight text-white">
              {formatINR(availableBalance)}
            </div>
            <div className="text-xs text-slate-300 flex items-center gap-2 flex-wrap">
              <span>
                Escrow Locked:{' '}
                <strong className="font-mono tabular-nums text-indigo-300">
                  {formatINR(escrowHeld)}
                </strong>
              </span>
              {pendingWithdrawalHold > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Payout Hold:{' '}
                    <strong className="font-mono tabular-nums text-amber-300">
                      {formatINR(pendingWithdrawalHold)}
                    </strong>
                  </span>
                </>
              )}
              {userUpiId && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-300 truncate">UPI: {userUpiId}</span>
                </>
              )}
            </div>
          </div>

          {/* Primary Actions: 2-Col Full Touch Targets on Mobile */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setAmount(1000);
                setModalMode('deposit');
              }}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.98] transition-transform shadow-sm"
            >
              <ArrowDownLeft className="w-4 h-4 text-emerald-600 shrink-0" />
              Add Money
            </button>
            <button
              type="button"
              onClick={() => {
                setAmount(Math.max(10, Math.min(500, Math.floor(availableBalance || 0) || 100)));
                setModalMode('withdraw');
              }}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-600/80 bg-slate-800/90 hover:bg-slate-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.98] transition-transform"
            >
              <ArrowUpRight className="w-4 h-4 text-amber-400 shrink-0" />
              Withdraw UPI
            </button>
            {onOpenReferrals && (
              <button
                type="button"
                onClick={onOpenReferrals}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-emerald-500/35 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <GitFork className="w-4 h-4 shrink-0" />
                Referral Tree
              </button>
            )}
            {onOpenSubscriptions && (
              <button
                type="button"
                onClick={onOpenSubscriptions}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-amber-500/35 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Crown className="w-4 h-4 shrink-0" />
                Pro Plans
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2x2 Mobile / 4-Col Desktop KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="shine-card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
              Available Balance
            </span>
            <Wallet className="w-4 h-4 text-slate-400 shrink-0" />
          </div>
          <div className="font-mono text-lg sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-1.5">
            {formatINR(availableBalance)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 line-clamp-1">
            {pendingWithdrawalHold > 0
              ? `${formatINR(pendingWithdrawalHold)} held for payout`
              : 'Ready for escrow or payout'}
          </div>
        </div>

        <div className="shine-card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
              Locked in Escrow
            </span>
            <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
          </div>
          <div className="font-mono text-lg sm:text-2xl font-bold text-indigo-700 dark:text-indigo-400 tabular-nums mt-1.5">
            {formatINR(escrowHeld)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 line-clamp-1">
            Released on job sign-off
          </div>
        </div>

        <div className="shine-card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
              Worker Earnings
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          <div className="font-mono text-lg sm:text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1.5">
            {formatINR(totalEarned)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 line-clamp-1">
            From completed shifts
          </div>
        </div>

        <div
          onClick={onOpenReferrals}
          role={onOpenReferrals ? 'button' : undefined}
          tabIndex={onOpenReferrals ? 0 : undefined}
          onKeyDown={(e) => {
            if (onOpenReferrals && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              onOpenReferrals();
            }
          }}
          className={`shine-card-3d rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4 ${
            onOpenReferrals
              ? 'cursor-pointer hover:border-emerald-300 dark:hover:border-emerald-700 transition-colors'
              : ''
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              Referral Earned
            </span>
            <Gift className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          </div>
          <div className="font-mono text-lg sm:text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-1.5">
            {formatINR(referralEarned)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 line-clamp-1">
            L1 {commerceConfig.referralCommissionPercent}% · L2 {commerceConfig.referralL2Percent}% · L3 {commerceConfig.referralL3Percent}%
          </div>
        </div>
      </div>

      {/* Pending Admin UPI Verification Banner (Clickable for Full Proof & Screenshot) */}
      {pendingTopups.length > 0 && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/80 dark:bg-amber-950/25 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-amber-200/70 dark:border-amber-900/50 text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4 shrink-0" />
              Pending UPI Top-Up Verification ({pendingTopups.length})
            </span>
            <span className="text-[11px] font-medium opacity-80">Tap to view receipt</span>
          </div>
          <div className="divide-y divide-amber-200/60 dark:divide-amber-900/40">
            {pendingTopups.map((req) => (
              <button
                key={req.id}
                type="button"
                onClick={() => openPaymentRequestDetail(req)}
                className="w-full text-left px-4 py-3 text-xs text-slate-700 dark:text-slate-300 hover:bg-amber-100/50 dark:hover:bg-amber-950/40 flex items-center justify-between gap-3 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <strong className="font-mono text-sm tabular-nums text-slate-900 dark:text-white">
                      {formatINR(req.finalAmount)}
                    </strong>
                    <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400 truncate">
                      UTR: {req.utrNumber}
                    </span>
                    {req.receiptImageUrl && (
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-400">
                        <FileImage className="w-3.5 h-3.5" />
                        Screenshot
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Submitted {formatDateCompact(req.createdAt)} · Awaiting Admin Verification
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Pending Withdrawal Requests Banner (Clickable) */}
      {pendingWithdrawals.length > 0 && (
        <div className="rounded-2xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/70 dark:bg-blue-950/25 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-blue-200/70 dark:border-blue-900/50 text-xs font-bold text-blue-800 dark:text-blue-300 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4 shrink-0" />
              Pending UPI Withdrawal Requests ({pendingWithdrawals.length})
            </span>
            <span className="text-[11px] font-medium opacity-80">Tap for details</span>
          </div>
          <div className="divide-y divide-blue-200/60 dark:divide-blue-900/40">
            {pendingWithdrawals.map((req) => (
              <button
                key={req.id}
                type="button"
                onClick={() => openPaymentRequestDetail(req)}
                className="w-full text-left px-4 py-3 text-xs text-slate-700 dark:text-slate-300 hover:bg-blue-100/50 dark:hover:bg-blue-950/40 flex items-center justify-between gap-3 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <strong className="font-mono text-sm tabular-nums text-slate-900 dark:text-white">
                      {formatINR(req.finalAmount)}
                    </strong>
                    <span className="font-mono text-[11px] truncate">
                      → {req.userUpiId || req.adminUpiId}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Ref: <span className="font-mono">{req.utrNumber}</span> · Reserved · Awaiting Admin Transfer
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Wallet Fee Notice */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 px-4 py-3 text-xs text-slate-600 dark:text-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <Info className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
          {commerceConfig.enableJobFees === false ? (
            <span>
              <strong className="text-emerald-700 dark:text-emerald-400">
                Job Charges OFF (Free Hiring &amp; Applying):
              </strong>{' '}
              Admin has waived job acceptance fees &amp; escrow balance locks — workers can apply and employers can approve with ₹0 Wallet balance.
            </span>
          ) : (
            <span>
              <strong className="text-slate-900 dark:text-white">
                Job Acceptance Fee ({commerceConfig.jobAcceptanceFeePercent}%):
              </strong>{' '}
              When an employer confirms your hire,{' '}
              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                {commerceConfig.jobAcceptanceFeePercent}%
              </span>{' '}
              of the job price (e.g.{' '}
              <span className="font-mono font-semibold">
                {formatINR(Math.round(((100 * commerceConfig.jobAcceptanceFeePercent) / 100) * 100) / 100)}
              </span>{' '}
              on ₹100) is deducted from Available Balance.
            </span>
          )}
        </div>
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
          PAN / KYC docs stay in Identity Vault
        </span>
      </div>

      {/* Recent Withdrawal Requests History (Clickable) */}
      {myWithdrawalRequests.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Your UPI Withdrawal Requests
            </h2>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {myWithdrawalRequests.length} requests
            </span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {myWithdrawalRequests.slice(0, 6).map((req) => (
              <button
                key={req.id}
                type="button"
                onClick={() => openPaymentRequestDetail(req)}
                className="w-full text-left px-4 sm:px-5 py-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 flex items-center justify-between gap-3 text-xs transition-colors"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                    UPI: <span className="font-mono">{req.userUpiId || req.adminUpiId}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {formatDateCompact(req.createdAt)} · Ref:{' '}
                    <span className="font-mono">{req.utrNumber}</span>
                    {req.adminNote ? ` · ${req.adminNote}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="text-right">
                    <div className="font-mono font-bold tabular-nums text-sm text-slate-900 dark:text-slate-100">
                      {formatINR(req.finalAmount)}
                    </div>
                    <div
                      className={`text-[11px] font-semibold ${
                        req.status === 'approved'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : req.status === 'rejected'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {req.status === 'approved'
                        ? 'Paid'
                        : req.status === 'rejected'
                          ? 'Rejected'
                          : 'Pending Payout'}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ==================== TRANSACTION & ESCROW LEDGER ==================== */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {/* Ledger Header + Filters */}
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Receipt className="w-4 h-4 brand-text shrink-0" />
                Transaction &amp; Escrow Ledger
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Tap any transaction to inspect full details, UTR, job info &amp; receipt screenshot
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-slate-500 tabular-nums shrink-0">
              {filteredMemberTransactions.length} / {transactions.length}
            </span>
          </div>

          {transactions.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="overflow-x-auto pb-0.5">
                <div className="inline-flex gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                  {(
                    [
                      { key: 'all', label: 'All' },
                      { key: 'credit', label: 'Credits (+)' },
                      { key: 'debit', label: 'Debits (-)' },
                      { key: 'escrow', label: 'Escrow' },
                      { key: 'referral', label: 'Referrals' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setMemberFilter(f.key)}
                      className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        memberFilter === f.key
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative flex-1 sm:max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search UTR, description, job..."
                  className="w-full min-h-[38px] pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          )}
        </div>

        {transactions.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No transactions yet. Add funds via UPI to pre-fund jobs or complete your first shift.
          </div>
        ) : filteredMemberTransactions.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No transactions match your current filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setMemberFilter('all');
                setMemberSearch('');
              }}
              className="text-xs font-semibold brand-text hover:underline"
            >
              Reset ledger filter
            </button>
          </div>
        ) : (
          <>
            {/* Mobile-First Interactive Card List */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filteredMemberTransactions.map((tx) => {
                const isCredit = isTransactionCreditForMember(tx);
                const matchedReq = findMatchedPaymentRequest({
                  reference: tx.reference,
                  memberUid: uid,
                  amount: tx.amount,
                  createdAt: tx.createdAt || tx.updatedAt,
                  txType: tx.type,
                });
                const hasReceipt = Boolean(
                  matchedReq?.receiptImageUrl || extractExtraScreenshotUrl(matchedReq?.extra)
                );
                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => openTransactionDetail(tx)}
                    className="w-full text-left px-4 py-3.5 min-h-[68px] flex items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 active:bg-slate-100/70 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                          isCredit
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                            : tx.status === 'held'
                              ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-400'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {isCredit ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : tx.status === 'held' ? (
                          <ShieldCheck className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {tx.label}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 capitalize flex items-center gap-1.5 flex-wrap mt-0.5">
                          <span>{tx.type.replace(/_/g, ' ')}</span>
                          <span aria-hidden="true">·</span>
                          <span className="uppercase font-mono">{tx.method}</span>
                          {hasReceipt && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-0.5 font-semibold text-indigo-600 dark:text-indigo-400 normal-case">
                                <FileImage className="w-3 h-3" />
                                Receipt
                              </span>
                            </>
                          )}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1.5 mt-0.5">
                          <span>{formatDateCompact(tx.createdAt)}</span>
                          {tx.reference && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate max-w-[115px]">{tx.reference}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="text-right">
                        <div
                          className={`font-mono text-sm font-bold tabular-nums ${
                            isCredit
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {isCredit ? '+' : '-'}
                          {formatINR(tx.amount)}
                        </div>
                        <div
                          className={`text-[11px] font-semibold capitalize ${
                            tx.status === 'completed'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : tx.status === 'held'
                                ? 'text-indigo-700 dark:text-indigo-400'
                                : tx.status === 'disputed'
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {tx.status}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Desktop Clean Clickable Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                  <tr>
                    <th className="px-5 py-3 font-medium">Description &amp; Date</th>
                    <th className="px-4 py-3 font-medium">Method</th>
                    <th className="px-4 py-3 font-medium">Reference / UTR</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredMemberTransactions.map((tx) => {
                    const isCredit = isTransactionCreditForMember(tx);
                    const matchedReq = findMatchedPaymentRequest({
                      reference: tx.reference,
                      memberUid: uid,
                      amount: tx.amount,
                      createdAt: tx.createdAt || tx.updatedAt,
                      txType: tx.type,
                    });
                    const hasReceipt = Boolean(
                      matchedReq?.receiptImageUrl || extractExtraScreenshotUrl(matchedReq?.extra)
                    );
                    return (
                      <tr
                        key={tx.id}
                        onClick={() => openTransactionDetail(tx)}
                        className="cursor-pointer hover:bg-slate-50/90 dark:hover:bg-slate-800/45 transition-colors"
                      >
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <span
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                isCredit
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                                  : tx.status === 'held'
                                    ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-400'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {isCredit ? (
                                <ArrowDownLeft className="w-4 h-4" />
                              ) : tx.status === 'held' ? (
                                <ShieldCheck className="w-4 h-4" />
                              ) : (
                                <ArrowUpRight className="w-4 h-4" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2 flex-wrap">
                                <span>{tx.label}</span>
                                {hasReceipt && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                                    <FileImage className="w-3.5 h-3.5" />
                                    Receipt
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
                                <span className="capitalize">{tx.type.replace(/_/g, ' ')}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono">{formatDateCompact(tx.createdAt)}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs uppercase font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {tx.method}
                        </td>
                        <td className="px-4 py-3 text-xs font-mono text-slate-500 whitespace-nowrap">
                          {tx.reference || '—'}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold capitalize whitespace-nowrap">
                          <span
                            className={
                              tx.status === 'completed'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : tx.status === 'held'
                                  ? 'text-indigo-700 dark:text-indigo-400'
                                  : tx.status === 'disputed'
                                    ? 'text-red-600 dark:text-red-400'
                                    : 'text-amber-700 dark:text-amber-400'
                            }
                          >
                            {tx.status}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <span
                              className={`font-mono font-bold tabular-nums ${
                                isCredit
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {isCredit ? '+' : '-'}
                              {formatINR(tx.amount)}
                            </span>
                            <ChevronRight className="w-4 h-4 text-slate-400" />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* UPI Top-Up / Withdrawal Request Modal */}
      {activeModal && (
        <OverlayPortal>
          <div
            onClick={closeModal}
            className={`fixed inset-0 ${OVERLAY_Z.modal} flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs sm:p-4`}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
            >
              <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
                <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
              </div>
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  {activeModal === 'deposit' ? 'Add Funds to Escrow Wallet' : 'Request UPI Payout'}
                </h3>
                <button
                  type="button"
                  onClick={closeModal}
                  className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-5 space-y-4">
                {error && (
                  <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/40 dark:border-red-900 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                    {error}
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Amount (INR)
                    </label>
                    {activeModal === 'withdraw' && (
                      <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                        Available: {formatINR(availableBalance)}
                      </span>
                    )}
                  </div>
                  <input
                    type="number"
                    min={activeModal === 'deposit' ? 50 : 10}
                    max={500000}
                    required
                    value={amount}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    className="w-full min-h-[46px] px-3 py-2.5 text-lg font-mono font-bold tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <div className="grid grid-cols-4 gap-2 mt-2">
                    {(activeModal === 'deposit'
                      ? [500, 1500, 3000, 5000]
                      : [100, 250, 500, Math.floor(availableBalance)]
                    )
                      .filter((v, idx, arr) => v >= 10 && arr.indexOf(v) === idx)
                      .slice(0, 4)
                      .map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setAmount(preset)}
                          className="min-h-[38px] py-1.5 text-xs font-mono font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          ₹{preset}
                        </button>
                      ))}
                  </div>
                </div>

                {activeModal === 'deposit' ? (
                  <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/25 p-3 text-xs text-slate-700 dark:text-slate-300 space-y-1">
                    <div className="font-semibold text-indigo-800 dark:text-indigo-300 flex items-center gap-1.5">
                      <QrCode className="w-4 h-4" />
                      Direct Verified UPI Payment
                    </div>
                    <p>
                      You will pay <strong className="font-mono">{formatINR(amount)}</strong> directly to official Admin UPI{' '}
                      <strong className="font-mono">{commerceConfig.adminUpiId}</strong> via UPI link or QR, then enter your UTR (receipt screenshot optional) for fast approval.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Your Personal UPI ID *
                      </label>
                      <input
                        type="text"
                        required
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        placeholder="yourname@okaxis"
                        className="w-full min-h-[44px] px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Your request goes directly to the Admin Payout Desk. Funds are reserved until Admin sends the exact amount via UPI and records the UTR reference.
                    </p>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="brand-btn w-full min-h-[46px] py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50"
                >
                  {busy
                    ? 'Submitting Request...'
                    : activeModal === 'deposit'
                      ? `Continue to Pay ${formatINR(amount)} via UPI →`
                      : `Request ${formatINR(amount)} UPI Payout`}
                </button>
              </form>
            </div>
          </div>
        </OverlayPortal>
      )}

      {/* Official Admin UPI Payment & Proof Verification Modal */}
      {onSubmitWalletTopupProof && (
        <UpiPaymentModal
          isOpen={upiVerifyOpen}
          onClose={() => setUpiVerifyOpen(false)}
          purpose="wallet_topup"
          title="Add Money to Wallet via Official UPI"
          subtitle="Pay exact amount to Admin UPI ID, then enter your UTR ID (receipt screenshot optional) for verification."
          originalAmount={amount}
          finalAmount={amount}
          commerceConfig={commerceConfig}
          onSubmitProof={async ({ utrNumber, receiptImageUrl }) => {
            await onSubmitWalletTopupProof({ amount, utrNumber, receiptImageUrl });
          }}
        />
      )}

      {renderTransactionDetailModal()}
      {renderReceiptLightbox()}
    </div>
  );
};
