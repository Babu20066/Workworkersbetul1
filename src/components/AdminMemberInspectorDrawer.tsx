import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  BadgeCheck,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  ExternalLink,
  FileImage,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  QrCode,
  Shield,
  Smartphone,
  Trash2,
  Unlock,
  UserCheck,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  ASSETS,
  type DriveStoredFile,
  type InstantReferralTransferRecord,
  type PaymentVerificationRequest,
  type PlatformCommerceConfig,
  type PrivateUser,
  type PublicProfile,
  type ReferralCommissionRecord,
  type Transaction,
  type UserRole,
} from '../types';
import { normalizeAccountRole } from '../utils/accountRole';
import { getDriveImageSrc, isSafeHttpUrl } from '../services/appsScriptBackend';
import {
  buildUpiPayUri,
  collectUserKycDocuments,
  computeValiditySummary,
  computeWalletMetrics,
  getPublicDisplayName,
  isPrimeAdminEmail,
  resolveProfileCoreLockState,
  type ResolvedKycDocAsset,
} from '../utils/commerceAndProfile';
import { formatINR } from '../utils/geo';
import { maskAadhaarNumber } from '../utils/validation';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';
import type { WorkspaceConfirmRequest } from './WorkspaceConfirmModal';

export type MemberInspectorTab = 'overview' | 'kyc' | 'wallet' | 'membership';

export interface InspectorLightboxDoc {
  url: string;
  title: string;
  subtitle?: string;
}

interface AdminMemberInspectorDrawerProps {
  user: PrivateUser | null;
  profile: PublicProfile | null;
  referrerProfile?: PublicProfile | null;
  initialTab?: MemberInspectorTab;
  initialWalletAction?: 'credit' | 'debit' | 'payout';
  initialWalletAmount?: number;
  isPrimeAdmin: boolean;
  currentAdminUid?: string | null;
  transactions: Transaction[];
  paymentRequests: PaymentVerificationRequest[];
  referralCommissions: ReferralCommissionRecord[];
  instantReferralTransfers?: InstantReferralTransferRecord[];
  driveFiles: DriveStoredFile[];
  commerceConfig: PlatformCommerceConfig;
  busyKeys: Record<string, string>;
  optimisticQuals: Record<string, 'approved' | 'rejected'>;
  onClose: () => void;
  onOpenLightbox: (doc: InspectorLightboxDoc) => void;
  onAskConfirm: (req: WorkspaceConfirmRequest) => void;
  onRunBackground: (
    key: string,
    label: string,
    fn: () => Promise<void>,
    onRollback?: () => void
  ) => void;
  onSetOptimisticKyc: (uid: string, status: 'verified' | 'rejected' | null) => void;
  onSetOptimisticQual: (rowKey: string, status: 'approved' | 'rejected' | null) => void;
  onSetOptimisticPayment: (reqId: string, status: 'approved' | 'rejected' | null) => void;
  onSetOptimisticSuspended: (uid: string, suspended: boolean | null) => void;
  optimisticCoreLock?: Record<string, boolean>;
  onSetOptimisticCoreLock?: (uid: string, locked: boolean | null) => void;
  onApproveVerification: (uid: string) => Promise<void>;
  onRejectVerification: (uid: string, note: string) => Promise<void>;
  onReviewQualification?: (params: {
    targetUid: string;
    qualificationId: string;
    decision: 'approved' | 'rejected';
    rejectionReason?: string;
  }) => Promise<void>;
  onReviewPaymentRequest?: (
    requestId: string,
    decision: 'approved' | 'rejected',
    adminNote?: string,
    payoutReference?: string
  ) => Promise<void>;
  onAdjustUserWallet?: (params: {
    targetUid: string;
    actionType: 'credit' | 'debit' | 'payout';
    amount: number;
    note?: string;
    utrReference?: string;
    deductFromWallet?: boolean;
  }) => Promise<void>;
  onUpdateUserMembership?: (params: {
    targetUid: string;
    subscriptionStatus: 'none' | 'active' | 'expired';
    subscriptionPlanId?: string;
    subscriptionPlanName?: string;
    subscriptionExpiresAt?: string;
    role?: UserRole;
    note?: string;
  }) => Promise<void>;
  onToggleSuspend: (uid: string, suspend: boolean) => Promise<void>;
  onToggleProfileCoreLock?: (uid: string, locked: boolean) => Promise<void>;
  onDeleteUser?: (uid: string) => Promise<void>;
  onNotify?: (msg: string) => void;
}

function formatShortDate(iso?: string): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  return new Date(ms).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const AdminMemberInspectorDrawer: React.FC<AdminMemberInspectorDrawerProps> = ({
  user,
  profile,
  referrerProfile,
  initialTab = 'overview',
  initialWalletAction = 'payout',
  initialWalletAmount = 100,
  isPrimeAdmin,
  currentAdminUid,
  transactions,
  paymentRequests,
  referralCommissions,
  instantReferralTransfers = [],
  driveFiles,
  commerceConfig,
  busyKeys,
  optimisticQuals,
  onClose,
  onOpenLightbox,
  onAskConfirm,
  onRunBackground,
  onSetOptimisticKyc,
  onSetOptimisticQual,
  onSetOptimisticPayment,
  onSetOptimisticSuspended,
  optimisticCoreLock = {},
  onSetOptimisticCoreLock,
  onApproveVerification,
  onRejectVerification,
  onReviewQualification,
  onReviewPaymentRequest,
  onAdjustUserWallet,
  onUpdateUserMembership,
  onToggleSuspend,
  onToggleProfileCoreLock,
  onDeleteUser,
  onNotify,
}) => {
  useBodyScrollLock(Boolean(user));

  const [activeTab, setActiveTab] = useState<MemberInspectorTab>(initialTab);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [failedThumbUrls, setFailedThumbUrls] = useState<Record<string, boolean>>({});

  // KYC reject note
  const [kycRejectNote, setKycRejectNote] = useState('');

  // Pending withdrawal inline UTR & note map
  const [wdrRefById, setWdrRefById] = useState<Record<string, string>>({});
  const [wdrNoteById, setWdrNoteById] = useState<Record<string, string>>({});

  // Direct wallet action form
  const [walletAction, setWalletAction] = useState<'credit' | 'debit' | 'payout'>(initialWalletAction);
  const [walletAmount, setWalletAmount] = useState<number>(initialWalletAmount);
  const [walletNote, setWalletNote] = useState('');
  const [walletUtr, setWalletUtr] = useState('');
  const [payoutDeductWallet, setPayoutDeductWallet] = useState(true);

  // Membership & role editor form
  const [editSubStatus, setEditSubStatus] = useState<'none' | 'active' | 'expired'>('none');
  const [editPlanId, setEditPlanId] = useState<string>(
    commerceConfig.subscriptionPlans[0]?.id || 'plan_monthly_pro'
  );
  const [editPlanName, setEditPlanName] = useState<string>(
    commerceConfig.subscriptionPlans[0]?.name || 'Monthly Pro'
  );
  const [editSubExpires, setEditSubExpires] = useState<string>('');
  const [editUserRole, setEditUserRole] = useState<UserRole>('user');
  const [editMembershipNote, setEditMembershipNote] = useState('');

  useEffect(() => {
    if (!user) return;
    setActiveTab(initialTab);
    setWalletAction(initialWalletAction);
    setWalletAmount(initialWalletAmount > 0 ? Math.round(initialWalletAmount) : 100);
    setWalletNote('');
    setWalletUtr('');
    setPayoutDeductWallet(true);
    setKycRejectNote(user.verificationNote || '');

    const defaultPlan = commerceConfig.subscriptionPlans[0];
    setEditSubStatus(profile?.subscriptionStatus || 'none');
    setEditPlanId(profile?.subscriptionPlanId || defaultPlan?.id || 'plan_monthly_pro');
    setEditPlanName(profile?.subscriptionPlanName || defaultPlan?.name || 'Monthly Pro');
    setEditSubExpires(
      profile?.subscriptionExpiresAt
        ? profile.subscriptionExpiresAt.slice(0, 10)
        : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    );
    setEditUserRole(
      normalizeAccountRole(user.role, {
        isAdmin: Boolean(user.isAdmin || profile?.isAdmin),
        isPrimeAdmin: Boolean(user.isPrimeAdmin || profile?.isPrimeAdmin),
        email: user.email,
      })
    );
    setEditMembershipNote('');
  }, [
    user?.uid,
    initialTab,
    initialWalletAction,
    initialWalletAmount,
    profile?.subscriptionStatus,
    profile?.subscriptionPlanId,
    profile?.subscriptionPlanName,
    profile?.subscriptionExpiresAt,
    user?.role,
    user?.verificationNote,
    commerceConfig.subscriptionPlans,
  ]);

  useEffect(() => {
    if (!user) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [user, onClose]);

  if (!user) return null;

  const memberName = getPublicDisplayName(profile, user.email || 'Member');
  const targetIsPrime = Boolean(user.isPrimeAdmin || isPrimeAdminEmail(user.email));
  const targetIsAdmin = Boolean(user.isAdmin || targetIsPrime);
  const isProtected = targetIsPrime && !isPrimeAdmin;
  const isSuspended = user.accountStatus === 'suspended';
  const resolvedCoreLock = resolveProfileCoreLockState(profile, user);
  const effectiveCoreLocked =
    typeof optimisticCoreLock[user.uid] === 'boolean'
      ? optimisticCoreLock[user.uid]
      : resolvedCoreLock.isAnyLocked;

  const walletMetrics = computeWalletMetrics(
    user.uid,
    transactions,
    referralCommissions,
    paymentRequests,
    instantReferralTransfers
  );
  const kycDocs: ResolvedKycDocAsset[] = collectUserKycDocuments(user, driveFiles, getDriveImageSrc);
  const qualifications = profile?.qualifications || [];
  const pendingQualsCount = qualifications.filter((q) => {
    const st = optimisticQuals[`${user.uid}:${q.id}`] || q.status;
    return st !== 'approved' && st !== 'rejected';
  }).length;

  const memberPaymentRequests = paymentRequests
    .filter((r) => r.uid === user.uid)
    .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));

  const memberPendingWithdrawals = memberPaymentRequests.filter(
    (r) => r.purpose === 'withdrawal_request' && r.status === 'pending'
  );

  const memberRecentTx = transactions
    .filter(
      (tx) =>
        tx.toUid === user.uid ||
        tx.fromUid === user.uid ||
        (Array.isArray(tx.participantIds) && tx.participantIds.includes(user.uid))
    )
    .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''))
    .slice(0, 12);

  const validity =
    profile?.subscriptionStatus === 'active' && profile?.subscriptionExpiresAt
      ? computeValiditySummary(profile.subscriptionStartsAt, profile.subscriptionExpiresAt)
      : null;

  const copyValue = async (key: string, value: string, label: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      onNotify?.(`${label} copied.`);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      onNotify?.('Copy failed.');
    }
  };

  const tabs: Array<{
    key: MemberInspectorTab;
    label: string;
    count?: number;
  }> = [
    { key: 'overview', label: 'Overview' },
    {
      key: 'kyc',
      label: 'KYC & Quals',
      count:
        (user.verificationStatus === 'pending' && !targetIsAdmin ? 1 : 0) + pendingQualsCount,
    },
    {
      key: 'wallet',
      label: 'Wallet & Payouts',
      count: memberPendingWithdrawals.length,
    },
    { key: 'membership', label: 'Plan & History' },
  ];

  return (
    <OverlayPortal>
      <div
        onClick={onClose}
        className={`fixed inset-0 ${OVERLAY_Z.drawer} bg-slate-950/55 backdrop-blur-xs flex justify-end`}
      >
        <aside
          role="dialog"
          aria-modal="true"
          aria-label={`Inspect ${memberName}`}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-2xl h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Drawer Executive Header */}
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 shrink-0 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img loading="lazy" decoding="async"
                  src={profile?.avatarUrl || ASSETS.workerAvatar}
                  alt={memberName}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    if (e.currentTarget.src !== ASSETS.workerAvatar) {
                      e.currentTarget.src = ASSETS.workerAvatar;
                    }
                  }}
                  className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 bg-slate-200 shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                      {memberName}
                    </h2>
                    {targetIsPrime ? (
                      <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-400">
                        · Prime Super Admin
                      </span>
                    ) : targetIsAdmin ? (
                      <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                        · Platform Admin
                      </span>
                    ) : user.verificationStatus === 'verified' ? (
                      <BadgeCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : null}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                    <span className="capitalize">
                      {targetIsAdmin ? 'Admin' : 'User'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{profile?.city || 'Betul'}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        isSuspended
                          ? 'font-semibold text-red-600 dark:text-red-400'
                          : 'text-emerald-700 dark:text-emerald-400 font-medium'
                      }
                    >
                      {isSuspended ? 'Suspended' : 'Active'}
                    </span>
                    {!targetIsAdmin && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                          Wallet {formatINR(walletMetrics.availableBalance)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close member inspector"
                className="min-w-[38px] min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 4-Tab Drawer Switcher */}
            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/90">
              {tabs.map((item) => {
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setActiveTab(item.key)}
                    className={`min-h-[36px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {item.label}
                    {item.count && item.count > 0 ? (
                      <span className="ml-1 font-mono tabular-nums text-amber-700 dark:text-amber-400">
                        ({item.count})
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Drawer Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {isProtected && (
              <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/60 dark:bg-indigo-950/30 p-3.5 text-xs text-indigo-900 dark:text-indigo-200 flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  Prime Super Admin account is read-only for other Admins. Only Prime Super Admin can modify their own details.
                </span>
              </div>
            )}

            {/* ==============================================================
             * TAB 1: OVERVIEW & ACCOUNT CONTROL
             * ============================================================== */}
            {activeTab === 'overview' && (
              <div className="space-y-5">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5" />
                      Email
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyValue('email', user.email, 'Email')}
                      className="font-mono text-slate-900 dark:text-slate-100 hover:underline inline-flex items-center gap-1 truncate"
                    >
                      {user.email || '—'}
                      {copiedKey === 'email' ? (
                        <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                      ) : (
                        <Copy className="w-3 h-3 text-slate-400 shrink-0" />
                      )}
                    </button>
                  </div>
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5" />
                      Legal Full Name
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                      {profile?.displayName || '—'}
                      {!targetIsAdmin && effectiveCoreLocked && (
                        <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                      )}
                    </span>
                  </div>
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5" />
                      Phone
                    </span>
                    <span className="font-mono text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                      {user.phone || 'Not provided'}
                      {!targetIsAdmin && effectiveCoreLocked && (
                        <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                      )}
                    </span>
                  </div>
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" />
                      City / Area
                    </span>
                    <span className="text-slate-900 dark:text-slate-100 font-medium inline-flex items-center gap-1.5">
                      {profile?.city || 'Betul'}
                      {!targetIsAdmin && effectiveCoreLocked && (
                        <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                      )}
                    </span>
                  </div>
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" />
                      Full Address
                    </span>
                    <span className="text-slate-900 dark:text-slate-100 text-right max-w-[65%]">
                      {user.fullAddress || 'Not provided'}
                    </span>
                  </div>
                  {!targetIsAdmin && (
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <span className="text-slate-500 flex items-center gap-1.5">
                        <QrCode className="w-3.5 h-3.5" />
                        Saved UPI ID
                      </span>
                      {user.upiId ? (
                        <button
                          type="button"
                          onClick={() => void copyValue('upi', user.upiId || '', 'UPI ID')}
                          className="font-mono font-semibold text-slate-900 dark:text-slate-100 hover:underline inline-flex items-center gap-1"
                        >
                          {user.upiId}
                          {copiedKey === 'upi' ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3 text-slate-400" />
                          )}
                        </button>
                      ) : (
                        <span className="text-slate-400">Not saved</span>
                      )}
                    </div>
                  )}
                  {!targetIsAdmin && (
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <span className="text-slate-500">Referral Code</span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {profile?.referralCode || '—'}
                      </span>
                    </div>
                  )}
                  {!targetIsAdmin && (
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <span className="text-slate-500">Referred By</span>
                      <span className="text-slate-900 dark:text-slate-100 font-medium">
                        {referrerProfile
                          ? `${getPublicDisplayName(referrerProfile)} (${referrerProfile.referralCode || 'Member'})`
                          : profile?.referredByUid
                          ? profile.referredByUid
                          : 'Direct signup'}
                      </span>
                    </div>
                  )}
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <span className="text-slate-500">Joined On</span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatShortDate(user.createdAt || profile?.createdAt)}
                    </span>
                  </div>
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <span className="text-slate-500">Account ID</span>
                    <span className="font-mono text-[11px] text-slate-500">{user.uid}</span>
                  </div>
                </div>

                {/* Quick Jump Cards inside Overview */}
                {!targetIsAdmin && (
                  <div className="grid grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setActiveTab('kyc')}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <div className="text-[11px] text-slate-500">KYC Vault</div>
                      <div className="font-mono text-sm font-bold text-slate-900 dark:text-white capitalize mt-0.5">
                        {user.verificationStatus}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                        {kycDocs.length} doc{kycDocs.length === 1 ? '' : 's'}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('wallet')}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <div className="text-[11px] text-slate-500">Available</div>
                      <div className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                        {formatINR(walletMetrics.availableBalance)}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                        {memberPendingWithdrawals.length} req
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('membership')}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <div className="text-[11px] text-slate-500">Pro Plan</div>
                      <div className="font-mono text-sm font-bold text-slate-900 dark:text-white capitalize mt-0.5 truncate">
                        {profile?.subscriptionStatus === 'active'
                          ? profile.subscriptionPlanName || 'Active'
                          : profile?.subscriptionStatus || 'Free'}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5 truncate">
                        {validity ? validity.remainingLabel : 'No active plan'}
                      </div>
                    </button>
                  </div>
                )}

                {/* Profile Identity Lock (Legal Full Name, Contact & Location — All 3 Together) */}
                {onToggleProfileCoreLock && !isProtected && !targetIsAdmin && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        {effectiveCoreLocked ? (
                          <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                        Profile Lock: Legal Name, Contact &amp; Location
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                        {effectiveCoreLocked
                          ? 'Locked — member cannot edit Legal Full Name, Mobile Number, City, or Address until you unlock all 3 fields.'
                          : 'Unlocked — member can edit Legal Full Name, Contact, and Location once (auto-locks again when saved).'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(busyKeys[`corelock:${user.uid}`])}
                      onClick={() =>
                        onAskConfirm({
                          title: effectiveCoreLocked
                            ? `Unlock Name, Contact & Location for ${memberName}?`
                            : `Lock Name, Contact & Location for ${memberName}?`,
                          description: effectiveCoreLocked
                            ? `All 3 protected fields (Legal Full Name, Contact Number, and Location/Address) will be unlocked together so ${memberName} can edit and re-save them.`
                            : `All 3 protected fields (Legal Full Name, Contact Number, and Location/Address) will be locked immediately so ${memberName} cannot modify them.`,
                          confirmLabel: effectiveCoreLocked
                            ? 'Yes, Unlock All 3'
                            : 'Yes, Lock All 3',
                          onConfirm: () => {
                            const nextLocked = !effectiveCoreLocked;
                            onSetOptimisticCoreLock?.(user.uid, nextLocked);
                            onRunBackground(
                              `corelock:${user.uid}`,
                              nextLocked
                                ? `Locking Legal Name, Contact & Location for ${memberName}`
                                : `Unlocking Legal Name, Contact & Location for ${memberName}`,
                              () => onToggleProfileCoreLock(user.uid, nextLocked),
                              () => onSetOptimisticCoreLock?.(user.uid, null)
                            );
                          },
                        })
                      }
                      className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 ${
                        effectiveCoreLocked
                          ? 'bg-amber-600 hover:bg-amber-700 text-white'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {busyKeys[`corelock:${user.uid}`] ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : effectiveCoreLocked ? (
                        <Unlock className="w-3.5 h-3.5" />
                      ) : (
                        <Lock className="w-3.5 h-3.5" />
                      )}
                      {effectiveCoreLocked ? 'Unlock All 3' : 'Lock All 3'}
                    </button>
                  </div>
                )}

                {/* Account Governance (Suspend / Restore) */}
                {!isProtected && !targetIsAdmin && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        Account Access Control
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {isSuspended
                          ? 'This account is currently suspended and cannot apply or post jobs.'
                          : 'Account is active and in good standing.'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(busyKeys[`susp:${user.uid}`])}
                      onClick={() =>
                        onAskConfirm({
                          title: isSuspended ? `Restore ${memberName}?` : `Suspend ${memberName}?`,
                          description: isSuspended
                            ? `Restore full marketplace access for ${memberName}.`
                            : `Temporarily suspend ${memberName} from applying or posting jobs.`,
                          confirmLabel: isSuspended ? 'Yes, Restore Account' : 'Yes, Suspend Account',
                          destructive: !isSuspended,
                          onConfirm: () => {
                            onSetOptimisticSuspended(user.uid, !isSuspended);
                            onRunBackground(
                              `susp:${user.uid}`,
                              isSuspended ? `Restoring ${memberName}` : `Suspending ${memberName}`,
                              () => onToggleSuspend(user.uid, !isSuspended),
                              () => onSetOptimisticSuspended(user.uid, null)
                            );
                          },
                        })
                      }
                      className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 ${
                        isSuspended
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'border border-red-200 dark:border-red-900/70 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30'
                      }`}
                    >
                      {isSuspended ? <UserCheck className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                      {isSuspended ? 'Restore Account' : 'Suspend Account'}
                    </button>
                  </div>
                )}

                {/* Permanent Member & Data Deletion */}
                {onDeleteUser &&
                  !isProtected &&
                  user.uid !== currentAdminUid &&
                  (!targetIsAdmin || isPrimeAdmin) && (
                    <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/40 dark:bg-red-950/15 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-red-700 dark:text-red-400">
                          Permanently Delete Member &amp; All Data
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                          Removes this member&apos;s Google Sheet row, Jobs, Applications, Wallet Transactions, Referral Commissions, Instant Referrals, Downline links, and all Google Drive photos &amp; KYC files.
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(busyKeys[`del:${user.uid}`])}
                        onClick={() =>
                          onAskConfirm({
                            title: `Permanently Delete ${memberName}?`,
                            description: `This action cannot be undone. All Google Sheet rows (Users, Sessions, Jobs, Applications, Transactions, Reviews, Notifications, Connections, Payment Requests, Referral Commissions, Instant Referrals), downline referral links, and every Google Drive photo, KYC document, marksheet, and receipt for ${memberName} will be permanently removed.`,
                            confirmLabel: 'Yes, Delete Everything',
                            destructive: true,
                            onConfirm: () => {
                              onRunBackground(
                                `del:${user.uid}`,
                                `Permanently deleting ${memberName}`,
                                async () => {
                                  await onDeleteUser(user.uid);
                                  onClose();
                                }
                              );
                            },
                          })
                        }
                        className="min-h-[38px] px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        {busyKeys[`del:${user.uid}`] ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                        Delete Permanently
                      </button>
                    </div>
                  )}

                {targetIsAdmin && user.uid === currentAdminUid && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-600 dark:text-slate-300">
                    This is your own Admin account. Update your Admin name, phone, city, and profile photo anytime from <strong>My Admin Profile</strong> in the sidebar.
                  </div>
                )}
              </div>
            )}

            {/* ==============================================================
             * TAB 2: KYC DOCUMENTS & QUALIFICATIONS
             * ============================================================== */}
            {activeTab === 'kyc' && (
              <div className="space-y-5">
                {targetIsAdmin ? (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
                    Platform Admins do not require personal KYC verification or worker qualification records.
                  </div>
                ) : (
                  <>
                    {/* KYC Identity Details & All Uploaded Documents */}
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Shield className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                          Identity &amp; KYC Vault
                        </div>
                        <span
                          className={`text-xs font-semibold capitalize ${
                            user.verificationStatus === 'verified'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : user.verificationStatus === 'rejected'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {user.verificationStatus}
                        </span>
                      </div>

                      <div className="text-xs text-slate-600 dark:text-slate-300 font-mono flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span>ID Type: {(user.idType || 'none').toUpperCase()}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Number: {maskAadhaarNumber(user.aadhaarMasked || user.idLastFour || '')}
                        </span>
                        {user.businessRegNote && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans">Note: {user.businessRegNote}</span>
                          </>
                        )}
                      </div>

                      {kycDocs.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-700 p-4 text-xs text-slate-500 text-center">
                          No KYC document photos uploaded by this member yet.
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                          {kycDocs.map((doc) => {
                            const canRender =
                              !failedThumbUrls[doc.url] &&
                              (doc.url.startsWith('data:image/') || isSafeHttpUrl(doc.url));
                            return (
                              <div
                                key={doc.id}
                                className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-950 flex flex-col"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenLightbox({
                                      url: doc.url,
                                      title: `${memberName} · ${doc.label}`,
                                      subtitle: doc.maskedNumber
                                        ? `${doc.docType.toUpperCase()} · ${doc.maskedNumber}`
                                        : doc.docType.toUpperCase(),
                                    })
                                  }
                                  className="relative w-full h-24 bg-slate-100 dark:bg-slate-900 flex items-center justify-center overflow-hidden group"
                                  title={`Zoom & inspect ${doc.label}`}
                                >
                                  {canRender ? (
                                    <img loading="lazy" decoding="async"
                                      src={doc.url}
                                      alt={doc.label}
                                      referrerPolicy="no-referrer"
                                      onError={() =>
                                        setFailedThumbUrls((prev) => ({ ...prev, [doc.url]: true }))
                                      }
                                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                    />
                                  ) : (
                                    <div className="flex flex-col items-center gap-1 text-slate-400">
                                      <FileImage className="w-5 h-5" />
                                      <span className="text-[10px]">Inspect</span>
                                    </div>
                                  )}
                                </button>
                                <div className="px-2.5 py-1.5 flex items-center justify-between gap-1 text-[11px]">
                                  <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                                    {doc.label}
                                  </span>
                                  {isSafeHttpUrl(doc.url) && (
                                    <a
                                      href={doc.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                                      title="Open original"
                                    >
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* KYC Approve / Reject Bar */}
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                        <input
                          type="text"
                          value={kycRejectNote}
                          onChange={(e) => setKycRejectNote(e.target.value)}
                          placeholder="Optional verification / rejection feedback note..."
                          className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          {user.verificationStatus !== 'verified' && (
                            <button
                              type="button"
                              disabled={Boolean(busyKeys[`kyc:${user.uid}`])}
                              onClick={() =>
                                onAskConfirm({
                                  title: `Verify KYC for ${memberName}?`,
                                  description: `Mark ${memberName}'s identity as Verified and lock submitted Aadhaar records.`,
                                  confirmLabel: 'Yes, Verify KYC',
                                  onConfirm: () => {
                                    onSetOptimisticKyc(user.uid, 'verified');
                                    onRunBackground(
                                      `kyc:${user.uid}`,
                                      `Verifying KYC for ${memberName}`,
                                      () => onApproveVerification(user.uid),
                                      () => onSetOptimisticKyc(user.uid, null)
                                    );
                                  },
                                })
                              }
                              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                            >
                              {busyKeys[`kyc:${user.uid}`] ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              )}
                              Approve KYC
                            </button>
                          )}
                          {user.verificationStatus !== 'rejected' && (
                            <button
                              type="button"
                              disabled={Boolean(busyKeys[`kyc:${user.uid}`])}
                              onClick={() =>
                                onAskConfirm({
                                  title: `Reject KYC for ${memberName}?`,
                                  description:
                                    kycRejectNote.trim() ||
                                    'Reject KYC so the member can upload clearer documents.',
                                  confirmLabel: 'Yes, Reject KYC',
                                  destructive: true,
                                  onConfirm: () => {
                                    const note =
                                      kycRejectNote.trim() ||
                                      'Document photo was unclear. Please re-upload clear front & back images.';
                                    onSetOptimisticKyc(user.uid, 'rejected');
                                    onRunBackground(
                                      `kyc:${user.uid}`,
                                      `Rejecting KYC for ${memberName}`,
                                      () => onRejectVerification(user.uid, note),
                                      () => onSetOptimisticKyc(user.uid, null)
                                    );
                                  },
                                })
                              }
                              className="min-h-[38px] px-3.5 py-2 rounded-xl border border-red-200 dark:border-red-900/70 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject KYC
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Qualifications List */}
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Award className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                        Uploaded Qualifications ({qualifications.length})
                      </div>

                      {qualifications.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-700 p-4 text-xs text-slate-500 text-center">
                          No marksheets or trade certificates uploaded by this member.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {qualifications.map((q) => {
                            const rowKey = `${user.uid}:${q.id}`;
                            const st = optimisticQuals[rowKey] || q.status || 'pending';
                            const busyKey = `qual:${rowKey}`;
                            const docUrl =
                              q.marksheetUrl ||
                              (q.marksheetFileId ? getDriveImageSrc(q.marksheetFileId) : '');
                            return (
                              <div
                                key={q.id}
                                className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                              >
                                <div className="min-w-0 space-y-1">
                                  <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                                    <span>{q.title}</span>
                                    <span
                                      className={`text-[11px] font-semibold ${
                                        st === 'approved'
                                          ? 'text-emerald-700 dark:text-emerald-400'
                                          : st === 'rejected'
                                          ? 'text-red-600 dark:text-red-400'
                                          : 'text-amber-700 dark:text-amber-400'
                                      }`}
                                    >
                                      · {st}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {q.institute || '—'}
                                    {q.passingYear ? ` · ${q.passingYear}` : ''}
                                    {q.gradeOrPercent ? ` · ${q.gradeOrPercent}` : ''}
                                  </div>
                                  {docUrl && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenLightbox({
                                          url: docUrl,
                                          title: `${memberName} · ${q.title}`,
                                          subtitle: q.institute || q.level,
                                        })
                                      }
                                      className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
                                    >
                                      <FileImage className="w-3 h-3" />
                                      Inspect Document
                                    </button>
                                  )}
                                </div>

                                {onReviewQualification && (
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {st !== 'approved' && (
                                      <button
                                        type="button"
                                        disabled={Boolean(busyKeys[busyKey])}
                                        onClick={() =>
                                          onAskConfirm({
                                            title: `Approve "${q.title}"?`,
                                            description: `Approve this qualification for ${memberName} so employers can verify it.`,
                                            confirmLabel: 'Yes, Approve',
                                            onConfirm: () => {
                                              onSetOptimisticQual(rowKey, 'approved');
                                              onRunBackground(
                                                busyKey,
                                                `Approving ${q.title}`,
                                                () =>
                                                  onReviewQualification({
                                                    targetUid: user.uid,
                                                    qualificationId: q.id,
                                                    decision: 'approved',
                                                  }),
                                                () => onSetOptimisticQual(rowKey, null)
                                              );
                                            },
                                          })
                                        }
                                        className="min-h-[32px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold whitespace-nowrap disabled:opacity-50"
                                      >
                                        Approve
                                      </button>
                                    )}
                                    {st !== 'rejected' && (
                                      <button
                                        type="button"
                                        disabled={Boolean(busyKeys[busyKey])}
                                        onClick={() =>
                                          onAskConfirm({
                                            title: `Reject "${q.title}"?`,
                                            description: 'Hide this document from employers with feedback.',
                                            confirmLabel: 'Yes, Reject',
                                            destructive: true,
                                            onConfirm: () => {
                                              onSetOptimisticQual(rowKey, 'rejected');
                                              onRunBackground(
                                                busyKey,
                                                `Rejecting ${q.title}`,
                                                () =>
                                                  onReviewQualification({
                                                    targetUid: user.uid,
                                                    qualificationId: q.id,
                                                    decision: 'rejected',
                                                    rejectionReason: 'Document could not be verified.',
                                                  }),
                                                () => onSetOptimisticQual(rowKey, null)
                                              );
                                            },
                                          })
                                        }
                                        className="min-h-[32px] px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 text-[11px] font-semibold whitespace-nowrap disabled:opacity-50"
                                      >
                                        Reject
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* ==============================================================
             * TAB 3: WALLET, PENDING WITHDRAWAL PAYOUTS & DIRECT UPI
             * ============================================================== */}
            {activeTab === 'wallet' && (
              <div className="space-y-5">
                {targetIsAdmin ? (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
                    All Platform Admins share the single unified Shared Admin Treasury Wallet. Open <strong>Admin Treasury</strong> from the sidebar to view platform inflows and payouts.
                  </div>
                ) : (
                  <>
                    {/* 4-Cell Executive Wallet Summary */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                        <div className="text-[11px] text-slate-500">Available</div>
                        <div className="font-mono text-base font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                          {formatINR(walletMetrics.availableBalance)}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                        <div className="text-[11px] text-slate-500">Payout Hold</div>
                        <div className="font-mono text-base font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">
                          {formatINR(walletMetrics.pendingWithdrawalHold || 0)}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                        <div className="text-[11px] text-slate-500">Escrow Held</div>
                        <div className="font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                          {formatINR(walletMetrics.escrowHeld)}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                        <div className="text-[11px] text-slate-500">Ref Earned</div>
                        <div className="font-mono text-base font-bold text-indigo-700 dark:text-indigo-400 tabular-nums mt-0.5">
                          {formatINR(walletMetrics.referralEarned)}
                        </div>
                      </div>
                    </div>

                    {/* Pending Withdrawal Requests for this User */}
                    {memberPendingWithdrawals.length > 0 && onReviewPaymentRequest && (
                      <div className="rounded-xl border border-amber-300/80 dark:border-amber-800/80 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-3">
                        <div className="text-xs font-bold text-amber-900 dark:text-amber-300">
                          Pending Withdrawal Requests ({memberPendingWithdrawals.length})
                        </div>
                        <div className="space-y-3">
                          {memberPendingWithdrawals.map((req) => {
                            const targetUpi = req.userUpiId || req.adminUpiId || user.upiId || '';
                            const rowKey = `withdraw:${req.id}`;
                            const upiLink = targetUpi
                              ? buildUpiPayUri({
                                  upiId: targetUpi,
                                  payeeName: memberName,
                                  amount: req.finalAmount,
                                  note: `Work Workers Withdrawal (${req.id.slice(-6)})`,
                                })
                              : '';
                            return (
                              <div
                                key={req.id}
                                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2.5"
                              >
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <div>
                                    <span className="font-mono text-base font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                                      {formatINR(req.finalAmount)}
                                    </span>
                                    <span className="text-xs text-slate-500 ml-2">
                                      Requested {formatShortDate(req.createdAt)}
                                    </span>
                                  </div>
                                  {upiLink && (
                                    <a
                                      href={upiLink}
                                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                                    >
                                      <Smartphone className="w-3.5 h-3.5" />
                                      Pay via UPI ({formatINR(req.finalAmount)})
                                    </a>
                                  )}
                                </div>
                                <div className="text-xs font-mono text-slate-600 dark:text-slate-300">
                                  UPI: <strong className="text-slate-900 dark:text-white">{targetUpi || 'Not set'}</strong>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <input
                                    type="text"
                                    value={wdrRefById[req.id] || ''}
                                    onChange={(e) =>
                                      setWdrRefById((prev) => ({
                                        ...prev,
                                        [req.id]: e.target.value.toUpperCase(),
                                      }))
                                    }
                                    placeholder="UPI UTR / Transaction Ref"
                                    className="min-h-[36px] px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                                  />
                                  <input
                                    type="text"
                                    value={wdrNoteById[req.id] || ''}
                                    onChange={(e) =>
                                      setWdrNoteById((prev) => ({
                                        ...prev,
                                        [req.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Optional note / reject reason"
                                    className="min-h-[36px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                                  />
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={Boolean(busyKeys[rowKey])}
                                    onClick={() => {
                                      const utr = (wdrRefById[req.id] || '').trim();
                                      const note = (wdrNoteById[req.id] || '').trim();
                                      onAskConfirm({
                                        title: `Approve & Mark ${formatINR(req.finalAmount)} Paid?`,
                                        description: `Confirm UPI payout of ${formatINR(req.finalAmount)} to ${targetUpi || memberName}. This deducts from the Shared Admin Treasury Wallet.`,
                                        confirmLabel: 'Yes, Mark Paid',
                                        onConfirm: () => {
                                          onSetOptimisticPayment(req.id, 'approved');
                                          onRunBackground(
                                            rowKey,
                                            `Settling ${formatINR(req.finalAmount)}`,
                                            () =>
                                              onReviewPaymentRequest(
                                                req.id,
                                                'approved',
                                                note || undefined,
                                                utr || undefined
                                              ),
                                            () => onSetOptimisticPayment(req.id, null)
                                          );
                                        },
                                      });
                                    }}
                                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                                  >
                                    Approve &amp; Mark Paid
                                  </button>
                                  <button
                                    type="button"
                                    disabled={Boolean(busyKeys[rowKey])}
                                    onClick={() => {
                                      const note =
                                        (wdrNoteById[req.id] || '').trim() ||
                                        'Withdrawal request declined by Admin.';
                                      onAskConfirm({
                                        title: `Reject Withdrawal of ${formatINR(req.finalAmount)}?`,
                                        description: `Decline request and release ${formatINR(req.finalAmount)} back to ${memberName}'s Available Balance.`,
                                        confirmLabel: 'Yes, Reject',
                                        destructive: true,
                                        onConfirm: () => {
                                          onSetOptimisticPayment(req.id, 'rejected');
                                          onRunBackground(
                                            rowKey,
                                            `Rejecting withdrawal`,
                                            () => onReviewPaymentRequest(req.id, 'rejected', note),
                                            () => onSetOptimisticPayment(req.id, null)
                                          );
                                        },
                                      });
                                    }}
                                    className="min-h-[36px] px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                                  >
                                    Reject
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Direct UPI Payout / Credit / Debit Form */}
                    {onAdjustUserWallet && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                        <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          Direct UPI Payout, Credit, or Debit
                        </div>

                        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs">
                          {(
                            [
                              { key: 'payout', label: 'Direct UPI Payout' },
                              { key: 'credit', label: 'Credit +₹' },
                              { key: 'debit', label: 'Debit -₹' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => setWalletAction(opt.key)}
                              className={`min-h-[34px] py-1.5 rounded-md font-semibold transition-colors ${
                                walletAction === opt.key
                                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                                  : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Amount (₹) *
                            </label>
                            <input
                              type="number"
                              min={1}
                              step={1}
                              value={walletAmount}
                              onChange={(e) =>
                                setWalletAmount(Math.max(0, Number(e.target.value) || 0))
                              }
                              className="w-full min-h-[38px] px-3 py-1.5 text-sm font-mono font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Reason / Note
                            </label>
                            <input
                              type="text"
                              value={walletNote}
                              onChange={(e) => setWalletNote(e.target.value)}
                              placeholder={
                                walletAction === 'credit'
                                  ? 'Bonus or refund credit'
                                  : walletAction === 'debit'
                                  ? 'Adjustment debit'
                                  : 'Direct UPI settlement'
                              }
                              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                            />
                          </div>
                        </div>

                        {walletAction === 'payout' && (
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="text-slate-500">
                                Member UPI:{' '}
                                <strong className="font-mono text-slate-900 dark:text-white">
                                  {user.upiId || 'Not set'}
                                </strong>
                              </span>
                              {user.upiId && (
                                <a
                                  href={buildUpiPayUri({
                                    upiId: user.upiId,
                                    payeeName: memberName,
                                    amount: walletAmount || 1,
                                    note: walletNote || 'Work Workers Direct Payout',
                                  })}
                                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                                >
                                  <Smartphone className="w-3.5 h-3.5" />
                                  Open UPI App ({formatINR(walletAmount || 0)})
                                </a>
                              )}
                            </div>
                            <input
                              type="text"
                              value={walletUtr}
                              onChange={(e) => setWalletUtr(e.target.value.toUpperCase())}
                              placeholder="UPI UTR / Transaction Reference ID"
                              className="w-full min-h-[38px] px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                            />
                            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={payoutDeductWallet}
                                onChange={(e) => setPayoutDeductWallet(e.target.checked)}
                              />
                              Deduct from member&apos;s Wallet balance (also deducts Shared Admin Treasury)
                            </label>
                          </div>
                        )}

                        <button
                          type="button"
                          disabled={Boolean(busyKeys[`wallet:${user.uid}`]) || walletAmount <= 0}
                          onClick={() => {
                            const labelAction =
                              walletAction === 'credit'
                                ? `Credit +${formatINR(walletAmount)}`
                                : walletAction === 'debit'
                                ? `Debit -${formatINR(walletAmount)}`
                                : `Issue Direct UPI Payout ${formatINR(walletAmount)}`;
                            onAskConfirm({
                              title: `${labelAction} for ${memberName}?`,
                              description:
                                walletAction === 'credit'
                                  ? `Adds ${formatINR(walletAmount)} to ${memberName}'s Available Balance.`
                                  : walletAction === 'debit'
                                  ? `Deducts ${formatINR(walletAmount)} from ${memberName}'s Available Balance.`
                                  : `Records a ${formatINR(walletAmount)} UPI payout (deducting from Shared Admin Treasury).`,
                              confirmLabel: `Yes, ${labelAction}`,
                              destructive: walletAction === 'debit',
                              onConfirm: () =>
                                onRunBackground(`wallet:${user.uid}`, labelAction, () =>
                                  onAdjustUserWallet({
                                    targetUid: user.uid,
                                    actionType: walletAction,
                                    amount: walletAmount,
                                    note: walletNote.trim() || undefined,
                                    utrReference: walletUtr.trim() || undefined,
                                    deductFromWallet:
                                      walletAction === 'payout' ? payoutDeductWallet : undefined,
                                  })
                                ),
                            });
                          }}
                          className={`w-full min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-50 ${
                            walletAction === 'debit'
                              ? 'bg-red-600 hover:bg-red-700'
                              : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900'
                          }`}
                        >
                          {walletAction === 'credit'
                            ? `Credit +${formatINR(walletAmount || 0)} to Wallet`
                            : walletAction === 'debit'
                            ? `Debit -${formatINR(walletAmount || 0)} from Wallet`
                            : `Issue ${formatINR(walletAmount || 0)} Direct UPI Payout`}
                        </button>
                      </div>
                    )}

                    {/* Recent Ledger Entries */}
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                      <div className="px-4 py-2.5 bg-slate-50/80 dark:bg-slate-950/50 border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200">
                        Recent Wallet Ledger ({memberRecentTx.length})
                      </div>
                      {memberRecentTx.length === 0 ? (
                        <div className="p-4 text-xs text-slate-500 text-center">
                          No wallet transactions recorded for this member yet.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                          {memberRecentTx.map((tx) => {
                            const isIn = tx.toUid === user.uid;
                            return (
                              <div
                                key={tx.id}
                                className="px-4 py-2.5 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                                    {tx.label}
                                  </div>
                                  <div className="text-[11px] font-mono text-slate-500">
                                    {tx.reference || tx.type} · {formatShortDate(tx.createdAt)}
                                  </div>
                                </div>
                                <span
                                  className={`font-mono font-bold tabular-nums shrink-0 inline-flex items-center gap-1 ${
                                    isIn
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-rose-600 dark:text-rose-400'
                                  }`}
                                >
                                  {isIn ? (
                                    <ArrowDownLeft className="w-3.5 h-3.5" />
                                  ) : (
                                    <ArrowUpRight className="w-3.5 h-3.5" />
                                  )}
                                  {isIn ? '+' : '-'}
                                  {formatINR(tx.amount)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* ==============================================================
             * TAB 4: MEMBERSHIP PLAN & PAYMENT HISTORY
             * ============================================================== */}
            {activeTab === 'membership' && (
              <div className="space-y-5">
                {targetIsAdmin ? (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
                    Platform Admins do not use Pro Membership plans or Job Passes.
                  </div>
                ) : (
                  <>
                    {/* Active Plan Status */}
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <div className="text-xs text-slate-500">Current Membership</div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                          {profile?.subscriptionStatus === 'active'
                            ? `${profile.subscriptionPlanName || 'Pro Plan'} · Active`
                            : profile?.subscriptionStatus === 'expired'
                            ? 'Pro Plan Expired'
                            : 'Free Account'}
                        </div>
                      </div>
                      <div className="text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                        {validity ? (
                          <>
                            <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                              {validity.remainingLabel}
                            </div>
                            <div>Expires {validity.endFormatted}</div>
                          </>
                        ) : (
                          <div>No expiry set</div>
                        )}
                      </div>
                    </div>

                    {/* Membership & Role Editor */}
                    {onUpdateUserMembership && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                        <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                          Update Membership Plan &amp; Role
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Membership Status
                            </label>
                            <select
                              value={editSubStatus}
                              onChange={(e) =>
                                setEditSubStatus(e.target.value as 'none' | 'active' | 'expired')
                              }
                              className="w-full min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                            >
                              <option value="active">Active (Pro Member)</option>
                              <option value="none">Free / None</option>
                              <option value="expired">Expired</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Account Role (Admin / User)
                            </label>
                            <select
                              value={editUserRole}
                              disabled={targetIsPrime}
                              onChange={(e) => setEditUserRole(e.target.value as UserRole)}
                              className="w-full min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
                            >
                              <option value="user">User (App Member)</option>
                              <option value="admin">Admin (Management)</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Plan Preset
                            </label>
                            <select
                              value={editPlanId}
                              onChange={(e) => {
                                const id = e.target.value;
                                setEditPlanId(id);
                                const matched = commerceConfig.subscriptionPlans.find(
                                  (p) => p.id === id
                                );
                                if (matched) {
                                  setEditPlanName(matched.name);
                                  setEditSubExpires(
                                    new Date(Date.now() + matched.durationDays * 24 * 60 * 60 * 1000)
                                      .toISOString()
                                      .slice(0, 10)
                                  );
                                }
                              }}
                              className="w-full min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                            >
                              {commerceConfig.subscriptionPlans.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} ({p.durationDays}d · {formatINR(p.priceInr)})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Expires On
                            </label>
                            <input
                              type="date"
                              value={editSubExpires}
                              onChange={(e) => setEditSubExpires(e.target.value)}
                              className="w-full min-h-[38px] px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                            />
                          </div>
                        </div>

                        <input
                          type="text"
                          value={editMembershipNote}
                          onChange={(e) => setEditMembershipNote(e.target.value)}
                          placeholder="Optional note sent to member..."
                          className="w-full min-h-[36px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />

                        <button
                          type="button"
                          disabled={Boolean(busyKeys[`sub:${user.uid}`])}
                          onClick={() =>
                            onAskConfirm({
                              title: `Update Membership for ${memberName}?`,
                              description: `Set membership to "${editSubStatus.toUpperCase()}" (${editPlanName}) and role to "${editUserRole}". Activating Pro also credits Shared Admin Treasury & 3-level referral tree.`,
                              confirmLabel: 'Yes, Save Changes',
                              onConfirm: () =>
                                onRunBackground(`sub:${user.uid}`, 'Updating membership', () =>
                                  onUpdateUserMembership({
                                    targetUid: user.uid,
                                    subscriptionStatus: editSubStatus,
                                    subscriptionPlanId: editPlanId,
                                    subscriptionPlanName: editPlanName,
                                    subscriptionExpiresAt: editSubExpires
                                      ? `${editSubExpires}T23:59:59.000Z`
                                      : undefined,
                                    role: editUserRole,
                                    note: editMembershipNote.trim() || undefined,
                                  })
                                ),
                            })
                          }
                          className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 text-white text-xs font-semibold disabled:opacity-50"
                        >
                          Save Membership &amp; Role Changes
                        </button>
                      </div>
                    )}

                    {/* Payment & Withdrawal Requests History */}
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                      <div className="px-4 py-2.5 bg-slate-50/80 dark:bg-slate-950/50 border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200">
                        Payment &amp; Withdrawal Requests ({memberPaymentRequests.length})
                      </div>
                      {memberPaymentRequests.length === 0 ? (
                        <div className="p-4 text-xs text-slate-500 text-center">
                          No UPI payment or withdrawal requests submitted by this member.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                          {memberPaymentRequests.map((req) => (
                            <div
                              key={req.id}
                              className="px-4 py-3 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 dark:text-white truncate">
                                  {req.purpose === 'withdrawal_request'
                                    ? 'Withdrawal Request'
                                    : req.planName ||
                                      (req.purpose === 'subscription'
                                        ? 'Pro Membership'
                                        : 'Wallet Top-Up')}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500">
                                  {req.utrNumber || req.userUpiId || '—'} ·{' '}
                                  {formatShortDate(req.createdAt)}
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                                  {formatINR(req.finalAmount)}
                                </div>
                                <div
                                  className={`text-[11px] font-semibold capitalize ${
                                    req.status === 'approved'
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : req.status === 'rejected'
                                      ? 'text-red-600 dark:text-red-400'
                                      : 'text-amber-700 dark:text-amber-400'
                                  }`}
                                >
                                  {req.status}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </OverlayPortal>
  );
};
