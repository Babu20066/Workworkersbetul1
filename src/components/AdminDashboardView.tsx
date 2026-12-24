import React, { useEffect, useMemo, useState } from 'react';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  BadgeCheck,
  Ban,
  Check,
  CheckCircle2,
  CloudUpload,
  Compass,
  Copy,
  Crown,
  Database,
  ExternalLink,
  FileImage,
  Flame,
  Gift,
  GitFork,
  HardDrive,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Lock,
  PauseCircle,
  PlayCircle,
  QrCode,
  Receipt,
  RefreshCw,
  RotateCw,
  Scale,
  Search,
  Shield,
  Sliders,
  Smartphone,
  Trash2,
  Unlock,
  UserCheck,
  UserCircle,
  Users,
  Wallet,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  DriveStoredFile,
  HyperResetResult,
  InactiveCleanupResult,
  InstantReferralQueueItem,
  InstantReferralRules,
  InstantReferralTransferRecord,
  Job,
  PaymentVerificationRequest,
  PlatformCommerceConfig,
  PrivateUser,
  PublicProfile,
  QualificationRecord,
  ReferralCommissionRecord,
  SettingsSection,
  StorageBreakdownReport,
  Transaction,
  UserRole,
} from '../types';
import { BOOTSTRAP_ADMIN_EMAIL } from '../types';
import {
  getDriveImageSrc,
  isLocalFallbackWithRemoteSheet,
  isSafeHttpUrl,
} from '../services/appsScriptBackend';
import { DEFAULT_INSTANT_REFERRAL_RULES } from '../services/instantReferralEngine';
import {
  areJobChargesEnabled,
  buildUpiPayUri,
  collectUserKycDocuments,
  computeSharedAdminTreasury,
  computeWalletMetrics,
  DEFAULT_COMMERCE_CONFIG,
  isPrimeAdminEmail,
  QUALIFICATION_LEVEL_OPTIONS,
  resolveEffectiveJobFeePercent,
  resolveProfileCoreLockState,
  type ResolvedKycDocAsset,
} from '../utils/commerceAndProfile';
import {
  findOneYearInactiveUsers,
  formatStorageBytes,
} from '../utils/adminStorageAndReset';
import { formatExactKycTimestamp, formatKycDocLabel, hasPendingExtraKycDocs } from '../utils/deliveryPopupsAndKycStatus';
import { formatINR, formatJobWage } from '../utils/geo';
import { maskAadhaarNumber } from '../utils/validation';
import { ApiKeysConfigPanel } from './ApiKeysConfigPanel';
import { AdminInstantReferralsPanel } from './AdminInstantReferralsPanel';
import { AdminSubscriptionControlPanel } from './AdminSubscriptionControlPanel';
import {
  AdminMemberInspectorDrawer,
  type MemberInspectorTab,
} from './AdminMemberInspectorDrawer';
import { resolveJobStatusStyle } from './JobStatusBanner';
import { WorkspaceConfirmModal, type WorkspaceConfirmRequest } from './WorkspaceConfirmModal';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

export type AdminConsoleTab =
  | 'overview'
  | 'subscriptions'
  | 'kyc'
  | 'wallets'
  | 'qualifications'
  | 'payments'
  | 'referrals'
  | 'instant_referrals'
  | 'jobs'
  | 'users'
  | 'disputes'
  | 'config';

interface AdminDashboardViewProps {
  isAdmin: boolean;
  isPrimeAdmin?: boolean;
  currentAdminUid?: string | null;
  initialTab?: AdminConsoleTab;
  onTabChange?: (tab: AdminConsoleTab) => void;
  onNavigateAdminTarget?: (target: {
    view: 'wallet' | 'referrals' | 'explore' | 'settings';
    settingsSection?: SettingsSection;
    controllerTab?: import('./AppControllerPanel').AppControllerTab;
  }) => void;
  onOpenCommandPalette?: () => void;
  inspectUserRequest?: { uid: string; tab?: MemberInspectorTab; nonce: number } | null;
  users: PrivateUser[];
  profiles: PublicProfile[];
  jobs: Job[];
  transactions: Transaction[];
  paymentRequests?: PaymentVerificationRequest[];
  referralCommissions?: ReferralCommissionRecord[];
  instantReferralTransfers?: InstantReferralTransferRecord[];
  instantReferralRules?: InstantReferralRules;
  instantReferralRetryQueue?: InstantReferralQueueItem[];
  instantReferralsLoading?: boolean;
  onSaveInstantReferralRules?: (
    nextRules: InstantReferralRules,
    syncProToCommerce: boolean
  ) => Promise<void>;
  onFlushInstantReferralQueue?: () => Promise<void>;
  onSyncInstantReferralsToCore?: () => Promise<void>;
  onReconcileMissedReferrals?: () => Promise<void>;
  onRefreshInstantReferrals?: () => Promise<void>;
  driveFiles?: DriveStoredFile[];
  onBulkSyncUsersToDriveAndSheet?: () => Promise<{
    syncedCount: number;
    createdCount: number;
    updatedCount: number;
    folderCount: number;
  }>;
  commerceConfig?: PlatformCommerceConfig;
  onSaveCommerceConfig?: (next: PlatformCommerceConfig) => Promise<void>;
  appsScriptConnected: boolean;
  hasEnvMapsKey: boolean;
  publicConfig: Record<string, string>;
  onConfigUpdated: (nextPublicConfig: Record<string, string>) => void;
  onNotify?: (message: string) => void;
  onApproveVerification: (uid: string) => Promise<void>;
  onRejectVerification: (uid: string, note: string) => Promise<void>;
  onReviewQualification?: (params: {
    targetUid: string;
    qualificationId: string;
    decision: 'approved' | 'rejected';
    rejectionReason?: string;
  }) => Promise<void>;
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
  onReviewPaymentRequest?: (
    requestId: string,
    decision: 'approved' | 'rejected',
    adminNote?: string,
    payoutReference?: string
  ) => Promise<void>;
  onMarkCommissionPaid?: (commissionId: string, payoutReference: string) => Promise<void>;
  onDeleteUserKyc?: (targetUid: string) => Promise<void>;
  onDeletePaymentRequest?: (requestId: string) => Promise<void>;
  onDeleteReferralCommission?: (commissionId: string) => Promise<void>;
  firestoreAppsCount?: number;
  firestoreReviewsCount?: number;
  firestoreWalletPaymentsCount?: number;
  onToggleSuspend: (uid: string, suspend: boolean) => Promise<void>;
  onToggleProfileCoreLock?: (uid: string, locked: boolean) => Promise<void>;
  onToggleCoAdmin?: (
    user: { uid: string; email: string; displayName: string; phone?: string; city?: string },
    makeAdmin: boolean
  ) => Promise<void>;
  onDeleteUser?: (uid: string) => Promise<void>;
  onModerateJob: (jobId: string, action: 'pause' | 'reopen' | 'delete') => Promise<void>;
  onResolveDispute: (job: Job, resolution: 'release_worker' | 'refund_employer') => Promise<void>;
  activeMapsKeyIndex?: number;
  onShiftMapsKey?: () => void;
  storageBreakdown?: StorageBreakdownReport | null;
  storageBreakdownLoading?: boolean;
  onRefreshStorageBreakdown?: () => Promise<void>;
  onCleanupInactiveUsers?: () => Promise<InactiveCleanupResult | void>;
  onHyperResetPlatform?: () => Promise<HyperResetResult | void>;
}

interface LightboxDocState {
  url: string;
  title: string;
  subtitle?: string;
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

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  isAdmin,
  isPrimeAdmin = false,
  currentAdminUid = null,
  initialTab,
  onTabChange,
  onNavigateAdminTarget,
  onOpenCommandPalette,
  inspectUserRequest = null,
  users,
  profiles,
  jobs,
  transactions,
  paymentRequests = [],
  referralCommissions = [],
  instantReferralTransfers = [],
  instantReferralRules = DEFAULT_INSTANT_REFERRAL_RULES,
  instantReferralRetryQueue = [],
  instantReferralsLoading = false,
  onSaveInstantReferralRules,
  onFlushInstantReferralQueue,
  onSyncInstantReferralsToCore,
  onReconcileMissedReferrals,
  onRefreshInstantReferrals,
  driveFiles = [],
  onBulkSyncUsersToDriveAndSheet,
  commerceConfig = DEFAULT_COMMERCE_CONFIG,
  onSaveCommerceConfig,
  appsScriptConnected,
  hasEnvMapsKey,
  publicConfig,
  onConfigUpdated,
  onNotify,
  onApproveVerification,
  onRejectVerification,
  onReviewQualification,
  onAdjustUserWallet,
  onUpdateUserMembership,
  onReviewPaymentRequest,
  onMarkCommissionPaid,
  onDeleteUserKyc,
  onDeletePaymentRequest,
  onDeleteReferralCommission,
  firestoreAppsCount = 0,
  firestoreReviewsCount = 0,
  firestoreWalletPaymentsCount = 0,
  onToggleSuspend,
  onToggleProfileCoreLock,
  onToggleCoAdmin,
  onDeleteUser,
  onModerateJob,
  onResolveDispute,
  activeMapsKeyIndex,
  onShiftMapsKey,
  storageBreakdown = null,
  storageBreakdownLoading = false,
  onRefreshStorageBreakdown,
  onCleanupInactiveUsers,
  onHyperResetPlatform,
}) => {
  const [tab, setTabState] = useState<AdminConsoleTab>(initialTab || 'overview');

  const setTab = (next: AdminConsoleTab) => {
    setTabState(next);
    onTabChange?.(next);
  };

  useEffect(() => {
    if (initialTab) setTabState(initialTab);
  }, [initialTab]);

  // Per-item non-blocking background queue + instant optimistic UI overrides
  const [busyKeys, setBusyKeys] = useState<Record<string, string>>({});
  const [optimisticKyc, setOptimisticKyc] = useState<Record<string, 'verified' | 'rejected'>>({});
  const [optimisticQuals, setOptimisticQuals] = useState<Record<string, 'approved' | 'rejected'>>({});
  const [optimisticPayments, setOptimisticPayments] = useState<Record<string, 'approved' | 'rejected'>>({});
  const [optimisticComms, setOptimisticComms] = useState<Record<string, { ref: string }>>({});
  const [optimisticJobs, setOptimisticJobs] = useState<Record<string, 'paused' | 'open' | 'deleted'>>({});
  const [optimisticSuspended, setOptimisticSuspended] = useState<Record<string, boolean>>({});
  const [optimisticCoreLock, setOptimisticCoreLock] = useState<Record<string, boolean>>({});
  const [optimisticDeletedUids, setOptimisticDeletedUids] = useState<Record<string, boolean>>({});
  const [optimisticDisputesResolved, setOptimisticDisputesResolved] = useState<Record<string, boolean>>({});

  // KYC Vault filters & notes
  const [kycFilter, setKycFilter] = useState<'pending' | 'verified' | 'rejected' | 'all'>('pending');
  const [kycSearch, setKycSearch] = useState('');
  const [rejectNoteByUid, setRejectNoteByUid] = useState<Record<string, string>>({});
  const [failedThumbUrls, setFailedThumbUrls] = useState<Record<string, boolean>>({});

  // Qualifications filters & notes
  const [qualRejectNoteByKey, setQualRejectNoteByKey] = useState<Record<string, string>>({});
  const [qualFilter, setQualFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');

  // Incoming UPI Payments & Outgoing Withdrawals filters & notes
  const [paymentNoteById, setPaymentNoteById] = useState<Record<string, string>>({});
  const [paymentFilter, setPaymentFilter] = useState<'pending' | 'all'>('pending');
  const [paymentSearch, setPaymentSearch] = useState('');
  const [referralSearch, setReferralSearch] = useState('');
  const [withdrawalFilter, setWithdrawalFilter] = useState<'pending' | 'all'>('pending');
  const [withdrawalRefById, setWithdrawalRefById] = useState<Record<string, string>>({});
  const [withdrawalNoteById, setWithdrawalNoteById] = useState<Record<string, string>>({});

  // User Wallets directory filters
  const [walletSearch, setWalletSearch] = useState('');
  const [walletDirFilter, setWalletDirFilter] = useState<'all' | 'positive' | 'pending_request'>('all');

  // Document Lightbox state with Zoom & Rotate
  const [receiptPreview, setReceiptPreview] = useState<LightboxDocState | null>(null);
  const [lightboxZoom, setLightboxZoom] = useState<number>(1);
  const [lightboxRotate, setLightboxRotate] = useState<number>(0);

  const [pendingConfirm, setPendingConfirm] = useState<WorkspaceConfirmRequest | null>(null);
  const [payoutRefById, setPayoutRefById] = useState<Record<string, string>>({});
  const [copiedUpiId, setCopiedUpiId] = useState<string | null>(null);

  // User Control filters & 360-degree Slide-Over Member Inspector state
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'pro' | 'pending_kyc' | 'suspended'>('all');
  const debouncedKycSearch = useDebouncedValue(kycSearch, 300);
  const debouncedPaymentSearch = useDebouncedValue(paymentSearch, 300);
  const debouncedReferralSearch = useDebouncedValue(referralSearch, 300);
  const debouncedWalletSearch = useDebouncedValue(walletSearch, 300);
  const debouncedUserSearch = useDebouncedValue(userSearch, 300);
  const [inspectedMember, setInspectedMember] = useState<{
    uid: string;
    tab: MemberInspectorTab;
    walletAction?: 'credit' | 'debit' | 'payout';
    walletAmount?: number;
  } | null>(null);

  // Storage Breakdown, 1-Year Cleanup, Fee Toggle & Hyper Reset states
  const [hyperResetModalOpen, setHyperResetModalOpen] = useState(false);
  const [hyperResetConfirmText, setHyperResetConfirmText] = useState('');
  const [hyperResetBusy, setHyperResetBusy] = useState(false);
  const [cleanupBusy, setCleanupBusy] = useState(false);
  const [feeToggleBusy, setFeeToggleBusy] = useState(false);
  const [lastCleanupResult, setLastCleanupResult] = useState<InactiveCleanupResult | null>(null);
  const [lastHyperResetResult, setLastHyperResetResult] = useState<HyperResetResult | null>(null);
  const storageAutoFetchedRef = React.useRef(false);

  useEffect(() => {
    if (
      tab === 'overview' &&
      !storageBreakdown &&
      !storageBreakdownLoading &&
      onRefreshStorageBreakdown &&
      !storageAutoFetchedRef.current
    ) {
      storageAutoFetchedRef.current = true;
      void onRefreshStorageBreakdown();
    }
  }, [tab, storageBreakdown, storageBreakdownLoading, onRefreshStorageBreakdown]);

  useEffect(() => {
    if (inspectUserRequest?.uid) {
      setInspectedMember({
        uid: inspectUserRequest.uid,
        tab: inspectUserRequest.tab || 'overview',
      });
    }
  }, [inspectUserRequest?.uid, inspectUserRequest?.tab, inspectUserRequest?.nonce]);

  const openLightbox = (doc: LightboxDocState) => {
    setLightboxZoom(1);
    setLightboxRotate(0);
    setReceiptPreview(doc);
  };

  // Clear optimistic overrides once authoritative props catch up
  useEffect(() => {
    setOptimisticKyc((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const u of users) {
        if (next[u.uid] && u.verificationStatus === next[u.uid]) {
          delete next[u.uid];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [users]);

  useEffect(() => {
    setOptimisticPayments((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const r of paymentRequests) {
        if (next[r.id] && r.status === next[r.id]) {
          delete next[r.id];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [paymentRequests]);

  const profileByUid = useMemo(() => {
    const map: Record<string, PublicProfile> = {};
    for (const p of profiles) map[p.uid] = p;
    return map;
  }, [profiles]);

  // Apply optimistic status overrides to users and merge any public Sheet profiles missing from adminUsers
  const effectiveUsers = useMemo(() => {
    const merged: PrivateUser[] = [];
    const seen = new Set<string>();
    for (const u of users) {
      if (!u?.uid || seen.has(u.uid) || optimisticDeletedUids[u.uid]) continue;
      seen.add(u.uid);
      const nextKyc = optimisticKyc[u.uid];
      const nextSusp = optimisticSuspended[u.uid];
      if (!nextKyc && typeof nextSusp === 'undefined') {
        merged.push(u);
      } else {
        merged.push({
          ...u,
          verificationStatus: nextKyc || u.verificationStatus,
          accountStatus:
            typeof nextSusp === 'boolean' ? (nextSusp ? 'suspended' : 'active') : u.accountStatus,
        });
      }
    }
    for (const p of profiles) {
      if (!p?.uid || seen.has(p.uid) || optimisticDeletedUids[p.uid]) continue;
      seen.add(p.uid);
      const nextKyc = optimisticKyc[p.uid];
      const nextSusp = optimisticSuspended[p.uid];
      merged.push({
        uid: p.uid,
        email: p.email || (p.isPrimeAdmin ? (BOOTSTRAP_ADMIN_EMAIL || 'Prime Super Admin') : 'No email synced yet'),
        role: p.isAdmin || p.isPrimeAdmin || p.role === 'admin' ? 'admin' : 'user',
        networkIdentity: p.networkIdentity,
        isAdmin: p.isAdmin,
        isPrimeAdmin: p.isPrimeAdmin,
        phone: '',
        fullAddress: p.city || '',
        idType: 'none',
        verificationStatus: nextKyc || p.verificationStatus || 'unverified',
        accountStatus:
          typeof nextSusp === 'boolean' ? (nextSusp ? 'suspended' : 'active') : p.accountStatus || 'active',
        language: 'en',
        pushEnabled: false,
        lastLoginAt: p.lastLoginAt,
        lastWorkAt: p.lastWorkAt,
        createdAt: p.createdAt || '',
        updatedAt: p.updatedAt || '',
      });
    }
    return merged;
  }, [users, profiles, optimisticKyc, optimisticSuspended, optimisticDeletedUids]);

  const localFallbackWithRemote = isLocalFallbackWithRemoteSheet();

  const effectivePaymentRequests = useMemo(
    () =>
      paymentRequests.map((r) =>
        optimisticPayments[r.id] ? { ...r, status: optimisticPayments[r.id] } : r
      ),
    [paymentRequests, optimisticPayments]
  );

  const effectiveCommissions = useMemo(
    () =>
      referralCommissions.map((c) =>
        optimisticComms[c.id]
          ? {
              ...c,
              payoutStatus: 'upi_transferred' as const,
              payoutReference: optimisticComms[c.id].ref,
            }
          : c
      ),
    [referralCommissions, optimisticComms]
  );

  const effectiveJobs = useMemo(
    () =>
      jobs
        .filter((j) => optimisticJobs[j.id] !== 'deleted')
        .map((j) => {
          const ov = optimisticJobs[j.id];
          if (ov === 'paused' || ov === 'open') {
            return { ...j, status: ov };
          }
          return j;
        }),
    [jobs, optimisticJobs]
  );

  const userByUid = useMemo(() => {
    const map: Record<string, PrivateUser> = {};
    for (const u of effectiveUsers) map[u.uid] = u;
    return map;
  }, [effectiveUsers]);

  const isAccountAdmin = (u: PrivateUser): boolean => {
    const prof = profileByUid[u.uid];
    return Boolean(
      u.isAdmin ||
        u.isPrimeAdmin ||
        u.role === 'admin' ||
        prof?.isAdmin ||
        prof?.isPrimeAdmin ||
        prof?.role === 'admin' ||
        isPrimeAdminEmail(u.email)
    );
  };

  const isAccountPrimeAdmin = (u: PrivateUser): boolean => {
    const prof = profileByUid[u.uid];
    return Boolean(u.isPrimeAdmin || prof?.isPrimeAdmin || isPrimeAdminEmail(u.email));
  };

  const nonAdminUsers = useMemo(
    () => effectiveUsers.filter((u) => !isAccountAdmin(u)),
    [effectiveUsers, profileByUid]
  );

  const oneYearInactiveUsers = useMemo(
    () => findOneYearInactiveUsers(nonAdminUsers),
    [nonAdminUsers]
  );

  const chargesEnabled = areJobChargesEnabled(commerceConfig);
  const effectiveJobFeePct = resolveEffectiveJobFeePercent(commerceConfig);

  const allQualifications = useMemo(() => {
    const items: Array<{ profile: PublicProfile; qual: QualificationRecord }> = [];
    for (const p of profiles) {
      if (p.isAdmin || p.isPrimeAdmin) continue;
      for (const q of p.qualifications || []) {
        if (!q || !q.id) continue;
        const rowKey = `${p.uid}:${q.id}`;
        const ov = optimisticQuals[rowKey];
        items.push({ profile: p, qual: ov ? { ...q, status: ov } : q });
      }
    }
    return items.sort(
      (a, b) =>
        Date.parse(b.qual.submittedAt || b.profile.updatedAt || '') -
        Date.parse(a.qual.submittedAt || a.profile.updatedAt || '')
    );
  }, [profiles, optimisticQuals]);

  const treasury = useMemo(
    () =>
      computeSharedAdminTreasury(
        transactions,
        effectivePaymentRequests,
        effectiveCommissions,
        profiles,
        effectiveUsers,
        instantReferralTransfers
      ),
    [
      transactions,
      effectivePaymentRequests,
      effectiveCommissions,
      profiles,
      effectiveUsers,
      instantReferralTransfers,
    ]
  );

  if (!isAdmin) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-2">
        <Shield className="w-8 h-8 mx-auto text-slate-400" />
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
          Admin Authorization Required
        </h2>
        <p className="text-sm text-slate-500">
          Sign in with an authorized platform administrator account to manage verifications, user wallets, jobs, and escrow disputes.
        </p>
      </div>
    );
  }

  // Non-blocking background runner: tracks per-item key, never locks other items or modal
  const runBackgroundAction = (
    key: string,
    label: string,
    fn: () => Promise<void>,
    onRollback?: () => void
  ) => {
    setBusyKeys((prev) => ({ ...prev, [key]: label }));
    void fn()
      .catch((err: unknown) => {
        onRollback?.();
        const message =
          err instanceof Error && err.message ? err.message : 'Action failed — reverted.';
        onNotify?.(message);
      })
      .finally(() => {
        setBusyKeys((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      });
  };

  const askConfirm = (req: WorkspaceConfirmRequest) => {
    setPendingConfirm(req);
  };

  // KYC Vault datasets (non-admin members only; includes verified users who added new pending extra docs)
  const pendingKycUsers = nonAdminUsers.filter(
    (u) => u.verificationStatus === 'pending' || hasPendingExtraKycDocs(u)
  );
  const verifiedKycUsers = nonAdminUsers.filter((u) => u.verificationStatus === 'verified');
  const rejectedKycUsers = nonAdminUsers.filter((u) => u.verificationStatus === 'rejected');

  const filteredKycUsers = useMemo(() => {
    const q = debouncedKycSearch.trim().toLowerCase();
    return nonAdminUsers
      .filter((u) => {
        if (kycFilter === 'pending')
          return u.verificationStatus === 'pending' || hasPendingExtraKycDocs(u);
        if (kycFilter === 'verified') return u.verificationStatus === 'verified';
        if (kycFilter === 'rejected') return u.verificationStatus === 'rejected';
        return true;
      })
      .filter((u) => {
        if (!q) return true;
        const prof = profileByUid[u.uid];
        const hay = `${prof?.displayName || ''} ${u.email || ''} ${u.phone || ''} ${u.idType || ''} ${u.idLastFour || ''} ${u.aadhaarMasked || ''}`.toLowerCase();
        return hay.includes(q);
      });
  }, [nonAdminUsers, kycFilter, debouncedKycSearch, profileByUid]);

  // Qualifications datasets
  const pendingQualsCount = useMemo(
    () =>
      allQualifications.filter(
        (item) => item.qual.status !== 'approved' && item.qual.status !== 'rejected'
      ).length,
    [allQualifications]
  );
  const filteredQuals = useMemo(
    () =>
      allQualifications.filter((item) => {
        const st = item.qual.status || 'pending';
        if (qualFilter === 'pending') return st !== 'approved' && st !== 'rejected';
        if (qualFilter === 'approved') return st === 'approved';
        if (qualFilter === 'rejected') return st === 'rejected';
        return true;
      }),
    [allQualifications, qualFilter]
  );

  // Split incoming UPI payments vs outgoing User Withdrawal Requests
  const incomingPayments = useMemo(
    () => effectivePaymentRequests.filter((p) => p.purpose !== 'withdrawal_request'),
    [effectivePaymentRequests]
  );
  const pendingIncomingPayments = useMemo(
    () => incomingPayments.filter((p) => p.status === 'pending'),
    [incomingPayments]
  );
  const paymentSearchNorm = debouncedPaymentSearch.trim().toLowerCase();
  const filteredIncomingPayments = useMemo(
    () =>
      (paymentFilter === 'pending'
        ? pendingIncomingPayments
        : [...incomingPayments].sort(
            (a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')
          )
      ).filter((p) => {
        if (!paymentSearchNorm) return true;
        return (
          (p.userName || '').toLowerCase().includes(paymentSearchNorm) ||
          (p.userEmail || '').toLowerCase().includes(paymentSearchNorm) ||
          (p.utrNumber || '').toLowerCase().includes(paymentSearchNorm) ||
          (p.planName || '').toLowerCase().includes(paymentSearchNorm)
        );
      }),
    [paymentFilter, pendingIncomingPayments, incomingPayments, paymentSearchNorm]
  );

  const referralSearchNorm = debouncedReferralSearch.trim().toLowerCase();
  const filteredCommissions = useMemo(
    () =>
      effectiveCommissions.filter((c) => {
        if (!referralSearchNorm) return true;
        return (
          (c.referrerName || '').toLowerCase().includes(referralSearchNorm) ||
          (c.referredName || '').toLowerCase().includes(referralSearchNorm) ||
          (c.referrerUpiId || '').toLowerCase().includes(referralSearchNorm) ||
          (c.payoutReference || '').toLowerCase().includes(referralSearchNorm) ||
          (c.subscriptionPlanName || '').toLowerCase().includes(referralSearchNorm)
        );
      }),
    [effectiveCommissions, referralSearchNorm]
  );

  const withdrawalRequests = useMemo(
    () => effectivePaymentRequests.filter((p) => p.purpose === 'withdrawal_request'),
    [effectivePaymentRequests]
  );
  const pendingWithdrawalRequests = useMemo(
    () => withdrawalRequests.filter((p) => p.status === 'pending'),
    [withdrawalRequests]
  );
  const filteredWithdrawalRequests = useMemo(
    () =>
      withdrawalFilter === 'pending'
        ? pendingWithdrawalRequests
        : [...withdrawalRequests].sort(
            (a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')
          ),
    [withdrawalFilter, pendingWithdrawalRequests, withdrawalRequests]
  );

  // Memoize expensive per-user wallet metric aggregations so typing/tabbing never stalls the main thread
  const baseMemberWalletRows = useMemo(
    () =>
      nonAdminUsers.map((u) => {
        const prof = profileByUid[u.uid];
        const metrics = computeWalletMetrics(
          u.uid,
          transactions,
          effectiveCommissions,
          effectivePaymentRequests,
          instantReferralTransfers
        );
        const pendingReqs = pendingWithdrawalRequests.filter((r) => r.uid === u.uid);
        return {
          user: u,
          profile: prof,
          metrics,
          pendingReqs,
        };
      }),
    [
      nonAdminUsers,
      profileByUid,
      transactions,
      effectiveCommissions,
      effectivePaymentRequests,
      instantReferralTransfers,
      pendingWithdrawalRequests,
    ]
  );

  const memberWalletRows = useMemo(() => {
    const q = debouncedWalletSearch.trim().toLowerCase();
    return baseMemberWalletRows
      .filter((row) => {
        if (
          walletDirFilter === 'positive' &&
          row.metrics.availableBalance <= 0 &&
          (row.metrics.pendingWithdrawalHold || 0) <= 0
        ) {
          return false;
        }
        if (walletDirFilter === 'pending_request' && row.pendingReqs.length === 0) {
          return false;
        }
        if (q) {
          const hay = `${row.profile?.displayName || ''} ${row.user.email || ''} ${row.user.phone || ''} ${row.user.upiId || ''} ${row.profile?.city || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (b.pendingReqs.length !== a.pendingReqs.length) {
          return b.pendingReqs.length - a.pendingReqs.length;
        }
        return b.metrics.availableBalance - a.metrics.availableBalance;
      });
  }, [baseMemberWalletRows, walletDirFilter, debouncedWalletSearch]);

  const pendingCommissions = useMemo(
    () => effectiveCommissions.filter((c) => c.payoutStatus !== 'upi_transferred'),
    [effectiveCommissions]
  );
  const disputedJobs = useMemo(
    () =>
      effectiveJobs.filter(
        (j) => j.escrowStatus === 'disputed' && !optimisticDisputesResolved[j.id]
      ),
    [effectiveJobs, optimisticDisputesResolved]
  );

  const filteredUsers = useMemo(() => {
    const q = debouncedUserSearch.trim().toLowerCase();
    return effectiveUsers.filter((u) => {
      const prof = profileByUid[u.uid];
      if (userFilter === 'pro' && prof?.subscriptionStatus !== 'active') return false;
      if (userFilter === 'pending_kyc' && (u.verificationStatus !== 'pending' || isAccountAdmin(u))) return false;
      if (userFilter === 'suspended' && u.accountStatus !== 'suspended') return false;
      if (q) {
        const haystack = `${prof?.displayName || ''} ${u.email || ''} ${u.phone || ''} ${prof?.city || ''}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [effectiveUsers, profileByUid, userFilter, debouncedUserSearch]);

  const openManageUser = (
    u: PrivateUser,
    presetAction?: { action: 'credit' | 'debit' | 'payout'; amount?: number },
    openTab?: MemberInspectorTab
  ) => {
    setInspectedMember({
      uid: u.uid,
      tab: openTab || (presetAction ? 'wallet' : 'overview'),
      walletAction: presetAction?.action,
      walletAmount: presetAction?.amount,
    });
  };

  const level1Total = effectiveCommissions
    .filter((c) => (c.referralLevel || 1) === 1)
    .reduce((s, c) => s + c.commissionAmount, 0);
  const level2Total = effectiveCommissions
    .filter((c) => c.referralLevel === 2)
    .reduce((s, c) => s + c.commissionAmount, 0);
  const level3Total = effectiveCommissions
    .filter((c) => c.referralLevel === 3)
    .reduce((s, c) => s + c.commissionAmount, 0);

  const inspectedUser = inspectedMember ? userByUid[inspectedMember.uid] || null : null;
  const inspectedProfile = inspectedMember ? profileByUid[inspectedMember.uid] || null : null;
  const inspectedReferrer =
    inspectedProfile?.referredByUid ? profileByUid[inspectedProfile.referredByUid] || null : null;

  const activeProCount = nonAdminUsers.filter(
    (u) => profileByUid[u.uid]?.subscriptionStatus === 'active'
  ).length;
  const totalPendingApprovals =
    pendingKycUsers.length +
    pendingWithdrawalRequests.length +
    pendingIncomingPayments.length +
    pendingQualsCount +
    disputedJobs.length;
  const pendingQualsList = allQualifications.filter(
    (item) => item.qual.status !== 'approved' && item.qual.status !== 'rejected'
  );

  const activeBackgroundCount = Object.keys(busyKeys).length;

  const renderKycDocGrid = (docs: ResolvedKycDocAsset[], memberName: string) => {
    if (docs.length === 0) {
      return (
        <div className="text-xs text-slate-500 dark:text-slate-400 italic pt-1">
          No KYC document image files uploaded yet.
        </div>
      );
    }
    return (
      <div className="flex flex-wrap items-start gap-2.5 pt-1.5">
        {docs.map((doc) => {
          const canRender =
            !failedThumbUrls[doc.url] &&
            (doc.url.startsWith('data:image/') || isSafeHttpUrl(doc.url));
          const docTitle = `${memberName} · ${doc.label}`;
          return (
            <div
              key={doc.id}
              className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-950 w-32 flex flex-col"
            >
              <button
                type="button"
                onClick={() =>
                  openLightbox({
                    url: doc.url,
                    title: docTitle,
                    subtitle: doc.maskedNumber
                      ? `${doc.docType.toUpperCase()} · ${doc.maskedNumber}`
                      : doc.docType.toUpperCase(),
                  })
                }
                className="relative w-full h-20 bg-slate-100 dark:bg-slate-900 flex items-center justify-center overflow-hidden group"
                title={`Inspect ${doc.label}`}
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
                  <div className="flex flex-col items-center justify-center gap-1 text-slate-400 p-2 text-center">
                    <FileImage className="w-5 h-5" />
                    <span className="text-[10px]">Open Document</span>
                  </div>
                )}
                <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-slate-950/75 text-white text-[9px] font-semibold">
                  View
                </span>
              </button>
              <div className="px-2 py-1.5 flex items-center justify-between gap-1 text-[10px] border-t border-slate-200 dark:border-slate-800">
                <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                  {doc.label}
                </span>
                {isSafeHttpUrl(doc.url) && (
                  <a
                    href={doc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                    title="Open original file"
                  >
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const sectionHeadingMeta: Record<AdminConsoleTab, { title: string; subtitle: string }> = {
    overview: {
      title: 'Admin Action Center',
      subtitle:
        'Live pending approvals, shared treasury health, and direct 1-click access to every platform control.',
    },
    subscriptions: {
      title: 'Subscription Management',
      subtitle:
        'Control role-wise ON/OFF subscription enforcement for Workers, Shop Owners, Contractors, Employees & Freelancers, plus themes & pricing.',
    },
    kyc: {
      title: 'KYC Document Vault',
      subtitle:
        'Inspect all member identity documents (Aadhaar, PAN, GST, Drive KYC files) and verify independently in the background.',
    },
    wallets: {
      title: 'User Wallets & Payout Requests',
      subtitle:
        'Process member UPI withdrawal requests, inspect every member wallet balance, and issue direct UPI payouts.',
    },
    payments: {
      title: 'Incoming UPI Payments',
      subtitle:
        'Verify Pro subscription and wallet top-up receipts — credits Shared Admin Treasury and 3-level referral tree automatically.',
    },
    qualifications: {
      title: 'Qualification Approvals',
      subtitle: 'Inspect uploaded marksheets and trade certificates before publishing to employers.',
    },
    referrals: {
      title: 'Referral Commission Payouts',
      subtitle: 'Review earned referral commissions and record UPI transfer references.',
    },
    instant_referrals: {
      title: 'Instant Background Referrals',
      subtitle:
        'Live automated 3-level referral settlement monitor, retry queue, anti-abuse audit, and editable bonus rules.',
    },
    users: {
      title: 'Members Directory',
      subtitle:
        'Click any member to open their 360° Slide-Over Inspector Drawer for KYC, Wallet, Plan, and Account governance.',
    },
    jobs: {
      title: 'Jobs Moderation',
      subtitle: 'Pause, reopen, or remove active marketplace job postings.',
    },
    disputes: {
      title: 'Escrow Disputes',
      subtitle: 'Resolve disputed shifts by releasing escrow to the worker or refunding the employer.',
    },
    config: {
      title: 'API Keys & Live App Config',
      subtitle: 'Manage Google Maps API key rotation, live announcements, and support channels.',
    },
  };

  const activeHeading = sectionHeadingMeta[tab] || sectionHeadingMeta.overview;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Executive Console Header Row (Mobile-First Compact) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
            {activeHeading.title}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
            {activeHeading.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {activeBackgroundCount > 0 && (
            <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/70 dark:bg-indigo-950/30 text-xs font-semibold text-indigo-800 dark:text-indigo-300 whitespace-nowrap">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span className="font-mono tabular-nums">
                Syncing {activeBackgroundCount}
              </span>
            </div>
          )}
          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              className="flex-1 sm:flex-initial min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-2 whitespace-nowrap"
              title="Quick Jump & Member Search (Ctrl+K)"
            >
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <span>Quick Jump</span>
              <span className="hidden sm:inline font-mono text-[10px] text-slate-400">⌘K</span>
            </button>
          )}
          {tab !== 'overview' && (
            <button
              type="button"
              onClick={() => setTab('overview')}
              className="flex-1 sm:flex-initial min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              Action Center
            </button>
          )}
        </div>
      </div>

      {/* One-Time Cloud Session Notice when Prime Admin is on Local Fallback with a Live Google Sheet */}
      {localFallbackWithRemote && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
              <Shield className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              One-Time Apps Script Update Required for Live Cloud Admin Session
            </div>
            <p className="text-xs text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
              Your Google Sheet is connected, but the live Apps Script rejected Prime Super Admin sign-in (older <code className="font-mono">Code.gs</code> deployed). Public members are shown below — deploy <strong>Universal Engine v2 Code.gs</strong> once in Server &amp; Storage, then <strong>Sign Out &amp; Sign In again</strong> to unlock private member emails, phones, KYC vault documents, and live cloud saves.
            </p>
          </div>
          {onNavigateAdminTarget && (
            <button
              type="button"
              onClick={() =>
                onNavigateAdminTarget({
                  view: 'settings',
                  settingsSection: 'google_storage',
                })
              }
              className="w-full sm:w-auto min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Database className="w-3.5 h-3.5" />
              Open Server &amp; Code.gs
            </button>
          )}
        </div>
      )}

      {/* Touch-Friendly Mobile/Tablet Section Strip (Desktop uses Grouped Executive Sidebar) */}
      <div className="md:hidden overflow-x-auto pb-1 -mx-1 px-1 snap-x">
        <div className="inline-flex gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/90">
          {(
            [
              { key: 'overview', label: 'Home' },
              { key: 'subscriptions', label: 'Subscriptions' },
              { key: 'kyc', label: `KYC (${pendingKycUsers.length})` },
              { key: 'wallets', label: `Payouts (${pendingWithdrawalRequests.length})` },
              { key: 'payments', label: `UPI In (${pendingIncomingPayments.length})` },
              { key: 'qualifications', label: `Quals (${pendingQualsCount})` },
              { key: 'users', label: `Members (${effectiveUsers.length})` },
              { key: 'referrals', label: `Ref Pay (${pendingCommissions.length})` },
              {
                key: 'instant_referrals',
                label: `Instant Ref (${instantReferralTransfers.length})`,
              },
              { key: 'jobs', label: `Jobs (${effectiveJobs.length})` },
              { key: 'disputes', label: `Disputes (${disputedJobs.length})` },
              { key: 'config', label: 'API Keys' },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`snap-start min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === item.key
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* =====================================================================
       * TAB 0: EXECUTIVE SLATE ACTION CENTER (DEFAULT HOME — MOBILE OPTIMIZED)
       * ===================================================================== */}
      {tab === 'overview' && (
        <div className="space-y-4 sm:space-y-6">
          {/* Executive KPI Strip — Tight 2x2 Grid on Mobile, 4 Columns on Desktop */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
            <button
              type="button"
              onClick={() => onNavigateAdminTarget?.({ view: 'wallet' })}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4 text-left hover:border-slate-300 dark:hover:border-slate-700 active:scale-[0.99] transition-all group"
            >
              <div className="flex items-center justify-between gap-1.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                <span className="truncate">Treasury Net</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
              </div>
              <div
                className={`font-mono text-lg sm:text-2xl font-bold tabular-nums mt-1 sm:mt-1.5 truncate ${
                  treasury.netTreasuryBalance >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {formatINR(treasury.netTreasuryBalance)}
              </div>
              <div className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1 truncate">
                In {formatINR(treasury.grossAppRevenue)} · Out {formatINR(treasury.totalPayoutsDisbursed)}
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setTab(
                  pendingKycUsers.length > 0
                    ? 'kyc'
                    : pendingIncomingPayments.length > 0
                    ? 'payments'
                    : pendingQualsCount > 0
                    ? 'qualifications'
                    : 'kyc'
                )
              }
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4 text-left hover:border-slate-300 dark:hover:border-slate-700 active:scale-[0.99] transition-all group"
            >
              <div className="flex items-center justify-between gap-1.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                <span className="truncate">Pending Tasks</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
              </div>
              <div
                className={`font-mono text-lg sm:text-2xl font-bold tabular-nums mt-1 sm:mt-1.5 ${
                  totalPendingApprovals > 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {totalPendingApprovals}
              </div>
              <div className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1 truncate">
                KYC {pendingKycUsers.length} · UPI {pendingIncomingPayments.length} · Quals {pendingQualsCount}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTab('wallets')}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4 text-left hover:border-slate-300 dark:hover:border-slate-700 active:scale-[0.99] transition-all group"
            >
              <div className="flex items-center justify-between gap-1.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                <span className="truncate">User Payouts</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
              </div>
              <div className="font-mono text-lg sm:text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400 mt-1 sm:mt-1.5 truncate">
                {formatINR(treasury.pendingWithdrawalTotal)}
              </div>
              <div className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1 truncate">
                {pendingWithdrawalRequests.length}{' '}
                {pendingWithdrawalRequests.length === 1 ? 'request' : 'requests'} waiting
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTab('users')}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4 text-left hover:border-slate-300 dark:hover:border-slate-700 active:scale-[0.99] transition-all group"
            >
              <div className="flex items-center justify-between gap-1.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                <span className="truncate">Members</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
              </div>
              <div className="font-mono text-lg sm:text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1 sm:mt-1.5">
                {nonAdminUsers.length}
              </div>
              <div className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1 truncate">
                {activeProCount} Pro · {verifiedKycUsers.length} Verified
              </div>
            </button>
          </div>

          {/* Hybrid Cloud Architecture Strip — Live Sync Overview */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                  <Database className="w-4 h-4 shrink-0" />
                  <span>Google Sheets + Drive (Apps Script)</span>
                </div>
                <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 leading-relaxed">
                  KYC details &amp; ID images · Payment requests &amp; screenshots · Referral records &amp; commissions · Full delete supported.
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-emerald-900/90 dark:text-emerald-200 pt-1">
                  <span>KYC: {nonAdminUsers.filter((u) => u.idType && u.idType !== 'none').length}</span>
                  <span>· Payments: {incomingPayments.length + withdrawalRequests.length}</span>
                  <span>· Referrals: {effectiveCommissions.length}</span>
                </div>
              </div>
              <span
                className={`px-2 py-1 rounded-lg text-[10px] font-bold shrink-0 ${
                  appsScriptConnected
                    ? 'bg-emerald-600 text-white'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                }`}
              >
                {appsScriptConnected ? 'Live' : 'Local'}
              </span>
            </div>

            <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/20 p-4 flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="text-xs font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                  <Shield className="w-4 h-4 shrink-0" />
                  <span>Firebase Firestore (Real-Time)</span>
                </div>
                <p className="text-[11px] text-indigo-800/80 dark:text-indigo-300/80 leading-relaxed">
                  Job applications · Live chats · OTP verification · Mutual reviews · Optional wallet payments.
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-indigo-900/90 dark:text-indigo-200 pt-1">
                  <span>Apps: {firestoreAppsCount}</span>
                  <span>· Reviews: {firestoreReviewsCount}</span>
                  <span>· Wallet Pay: {firestoreWalletPaymentsCount}</span>
                </div>
              </div>
              <span className="px-2 py-1 rounded-lg text-[10px] font-bold shrink-0 bg-indigo-600 text-white">
                Cloud
              </span>
            </div>
          </div>

          {/* Job Charges Switch + 3-Way Storage Breakdown + 1-Yr Inactive Cleanup & Hyper Reset */}
          <div className="space-y-3">
            {/* Quick Job Charges & Escrow Switch */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Sliders className="w-4 h-4 brand-text shrink-0" />
                    Job Charges &amp; Escrow Wallet Check
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${
                      chargesEnabled
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                    }`}
                  >
                    {chargesEnabled
                      ? `ON · ${effectiveJobFeePct}% Fee & Escrow`
                      : 'OFF · Free Mode (₹0 Allowed)'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {chargesEnabled
                    ? 'Platform deducts acceptance charges and verifies employer escrow wallet balance before hiring.'
                    : 'Free Launch Mode: Workers & employers can apply, post jobs, and confirm hiring even with ₹0 wallet balance.'}
                </p>
              </div>
              <button
                type="button"
                data-testid="admin-toggle-job-fees-btn"
                disabled={feeToggleBusy || !onSaveCommerceConfig}
                onClick={async () => {
                  if (!onSaveCommerceConfig) return;
                  setFeeToggleBusy(true);
                  try {
                    const nextEnabled = !chargesEnabled;
                    await onSaveCommerceConfig({
                      ...commerceConfig,
                      enableJobFees: nextEnabled,
                    });
                    onNotify?.(
                      nextEnabled
                        ? `Job charges turned ON (${commerceConfig.jobAcceptanceFeePercent}% fee & escrow lock).`
                        : 'Job charges turned OFF — ₹0 wallet users can now apply & approve freely.'
                    );
                  } finally {
                    setFeeToggleBusy(false);
                  }
                }}
                className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold shrink-0 inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 ${
                  chargesEnabled
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                {feeToggleBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : chargesEnabled ? (
                  <PauseCircle className="w-3.5 h-3.5" />
                ) : (
                  <PlayCircle className="w-3.5 h-3.5" />
                )}
                <span>{chargesEnabled ? 'Turn Charges OFF (₹0 Free)' : 'Turn Charges ON'}</span>
              </button>
            </div>

            {/* Separated Storage Usage Analytics (Firebase · Google Sheets · Google Drive) */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <HardDrive className="w-4 h-4 brand-text shrink-0" />
                    <span>Storage Breakdown: Firebase · Google Sheets · Google Drive</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {storageBreakdown
                      ? `Total Combined: ${formatStorageBytes(storageBreakdown.combinedBytes)} · Generated ${formatShortDate(storageBreakdown.generatedAt)}`
                      : 'Live separation of Photos/Media vs Text/Rows across all 3 cloud stores.'}
                  </p>
                </div>
                {onRefreshStorageBreakdown && (
                  <button
                    type="button"
                    disabled={storageBreakdownLoading}
                    onClick={() => void onRefreshStorageBreakdown()}
                    className="min-h-[34px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${storageBreakdownLoading ? 'animate-spin' : ''}`} />
                    <span>{storageBreakdownLoading ? 'Analyzing...' : 'Analyze Storage'}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  {
                    key: 'firebase',
                    title: 'Firebase (Firestore + RTDB)',
                    bucket: storageBreakdown?.firebase,
                    accent: 'border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20',
                    badge: 'bg-indigo-600 text-white',
                    unitLabel: 'Docs',
                  },
                  {
                    key: 'sheets',
                    title: 'Google Sheets (Ledger)',
                    bucket: storageBreakdown?.sheets,
                    accent: 'border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20',
                    badge: 'bg-emerald-600 text-white',
                    unitLabel: 'Rows',
                  },
                  {
                    key: 'drive',
                    title: 'Google Drive (Media & KYC)',
                    bucket: storageBreakdown?.drive,
                    accent: 'border-amber-200/80 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20',
                    badge: 'bg-amber-600 text-white',
                    unitLabel: 'Files',
                  },
                ].map((item) => (
                  <div key={item.key} className={`rounded-xl border p-3.5 space-y-2 ${item.accent}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                        {item.title}
                      </span>
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${item.badge}`}>
                        {item.bucket ? formatStorageBytes(item.bucket.totalBytes) : '—'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div className="rounded-lg bg-white/80 dark:bg-slate-900/70 px-2.5 py-1.5 border border-slate-200/60 dark:border-slate-800">
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Photos / Media</div>
                        <div className="font-mono font-bold text-slate-900 dark:text-white">
                          {item.bucket ? formatStorageBytes(item.bucket.mediaBytes) : '0 B'}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500">
                          {item.bucket ? `${item.bucket.mediaCount} imgs` : '0 imgs'}
                        </div>
                      </div>
                      <div className="rounded-lg bg-white/80 dark:bg-slate-900/70 px-2.5 py-1.5 border border-slate-200/60 dark:border-slate-800">
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Text &amp; {item.unitLabel}</div>
                        <div className="font-mono font-bold text-slate-900 dark:text-white">
                          {item.bucket ? formatStorageBytes(item.bucket.textBytes) : '0 B'}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500">
                          {item.bucket ? `${item.bucket.recordsCount} ${item.unitLabel.toLowerCase()}` : `0 ${item.unitLabel.toLowerCase()}`}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 1-Year Inactive Account Cleanup + Pre-Launch Hyper Reset */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20 p-4 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                      <Trash2 className="w-4 h-4 shrink-0" />
                      1-Year Inactive User Cleanup
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-200/80 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200">
                      {oneYearInactiveUsers.length} eligible
                    </span>
                  </div>
                  <p className="text-[11px] text-amber-900/80 dark:text-amber-300/80 leading-relaxed">
                    Removes non-admin users inactive for 365+ days along with their stale Drive photos &amp; Firebase profiles first to save storage. Admin accounts are always protected.
                  </p>
                  {lastCleanupResult && (
                    <div className="text-[10px] font-mono text-amber-900 dark:text-amber-200 pt-1">
                      Last run: {lastCleanupResult.deletedUsersCount} users · {lastCleanupResult.deletedDriveFilesCount} Drive files freed (~{formatStorageBytes(lastCleanupResult.freedEstimatedBytes)})
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  disabled={cleanupBusy || !onCleanupInactiveUsers || oneYearInactiveUsers.length === 0}
                  onClick={() => {
                    if (!onCleanupInactiveUsers) return;
                    askConfirm({
                      title: 'Clean 1-Year Inactive Accounts?',
                      description: `Delete ${oneYearInactiveUsers.length} non-admin account(s) inactive for 365+ days and free their Drive photos & Firebase records? Active users and all Admin accounts stay untouched.`,
                      confirmLabel: `Clean ${oneYearInactiveUsers.length} Account(s)`,
                      destructive: true,
                      onConfirm: async () => {
                        setCleanupBusy(true);
                        try {
                          const res = await onCleanupInactiveUsers();
                          if (res) setLastCleanupResult(res);
                          await onRefreshStorageBreakdown?.();
                        } finally {
                          setCleanupBusy(false);
                        }
                      },
                    });
                  }}
                  className="min-h-[38px] px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  {cleanupBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  <span>
                    {oneYearInactiveUsers.length > 0
                      ? `Purge ${oneYearInactiveUsers.length} Inactive Account(s)`
                      : 'No 1-Yr Inactive Users'}
                  </span>
                </button>
              </div>

              <div className="rounded-2xl border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 p-4 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-rose-950 dark:text-rose-200 flex items-center gap-1.5">
                      <Flame className="w-4 h-4 shrink-0" />
                      Hyper Reset (Pre-Launch Clean Wipe)
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-600 text-white">
                      Admins &amp; Keys Safe
                    </span>
                  </div>
                  <p className="text-[11px] text-rose-900/80 dark:text-rose-300/80 leading-relaxed">
                    Wipes all test users, jobs, KYC docs, payments, chats, reviews &amp; Drive files across Firebase, RTDB, Sheets &amp; Drive — preserving only Admin accounts, API keys &amp; App settings.
                  </p>
                  {lastHyperResetResult && (
                    <div className="text-[10px] font-mono text-rose-900 dark:text-rose-200 pt-1">
                      Last wipe: {lastHyperResetResult.deletedCounts.firebaseDocs} FB · {lastHyperResetResult.deletedCounts.sheetRows} Sheet rows · {lastHyperResetResult.deletedCounts.driveFiles} Drive files
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  data-testid="admin-hyper-reset-btn"
                  disabled={hyperResetBusy || !onHyperResetPlatform}
                  onClick={() => {
                    setHyperResetConfirmText('');
                    setHyperResetModalOpen(true);
                  }}
                  className="min-h-[38px] px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Open Hyper Reset Console...</span>
                </button>
              </div>
            </div>
          </div>

          {/* Mobile One-Tap Module Launcher Grid (Thumb-Ergonomic) */}
          <div className="md:hidden grid grid-cols-3 gap-2">
            {(
              [
                {
                  key: 'kyc' as const,
                  label: 'KYC Vault',
                  count: pendingKycUsers.length,
                  icon: Shield,
                  tone: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50',
                },
                {
                  key: 'wallets' as const,
                  label: 'Payouts',
                  count: pendingWithdrawalRequests.length,
                  icon: Wallet,
                  tone: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50',
                },
                {
                  key: 'payments' as const,
                  label: 'UPI In',
                  count: pendingIncomingPayments.length,
                  icon: QrCode,
                  tone: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50',
                },
                {
                  key: 'users' as const,
                  label: 'Members',
                  count: effectiveUsers.length,
                  icon: Users,
                  tone: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50',
                },
                {
                  key: 'instant_referrals' as const,
                  label: 'Instant Ref',
                  count: instantReferralTransfers.length,
                  icon: Gift,
                  tone: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50',
                },
                {
                  key: 'jobs' as const,
                  label: 'Jobs',
                  count: effectiveJobs.length,
                  icon: Compass,
                  tone: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
                },
              ]
            ).map((mod) => {
              const Icon = mod.icon;
              return (
                <button
                  key={mod.key}
                  type="button"
                  onClick={() => setTab(mod.key)}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 min-h-[74px] flex flex-col items-start justify-between gap-2 active:scale-[0.98] transition-transform text-left"
                >
                  <div className="w-full flex items-center justify-between gap-1">
                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${mod.tone}`}>
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {mod.count}
                    </span>
                  </div>
                  <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate w-full">
                    {mod.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Priority Needs-Attention Queues (2-Column Executive Grid) */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* Queue A: Pending KYC Verifications */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Shield className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                    Pending KYC Verifications
                  </h2>
                  <span className="font-mono text-xs font-bold tabular-nums text-amber-700 dark:text-amber-400">
                    ({pendingKycUsers.length})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('kyc')}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0"
                >
                  Open KYC Vault
                </button>
              </div>
              {pendingKycUsers.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  All member KYC submissions are reviewed.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pendingKycUsers.slice(0, 4).map((u) => {
                    const prof = profileByUid[u.uid];
                    const memberName = prof?.displayName || u.email;
                    const docCount = collectUserKycDocuments(u, driveFiles, getDriveImageSrc).length;
                    const rowKey = `kyc:${u.uid}`;
                    return (
                      <div
                        key={u.uid}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {memberName}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                            {(u.idType || 'ID').toUpperCase()} · {docCount} doc{docCount === 1 ? '' : 's'} · {prof?.city || 'Betul'}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => openManageUser(u, undefined, 'kyc')}
                            className="flex-1 sm:flex-initial min-h-[38px] sm:min-h-[34px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                          >
                            Inspect 360°
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busyKeys[rowKey])}
                            onClick={() =>
                              askConfirm({
                                title: `Approve KYC for ${memberName}?`,
                                description: 'Mark this member as Verified immediately (syncs in background).',
                                confirmLabel: 'Yes, Approve',
                                onConfirm: () => {
                                  setOptimisticKyc((prev) => ({ ...prev, [u.uid]: 'verified' }));
                                  runBackgroundAction(
                                    rowKey,
                                    `Verifying ${memberName}`,
                                    () => onApproveVerification(u.uid),
                                    () =>
                                      setOptimisticKyc((prev) => {
                                        const next = { ...prev };
                                        delete next[u.uid];
                                        return next;
                                      })
                                  );
                                },
                              })
                            }
                            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                          >
                            Approve
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Queue B: Pending User Withdrawal Payouts */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Wallet className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                    User Withdrawal Requests
                  </h2>
                  <span className="font-mono text-xs font-bold tabular-nums text-rose-600 dark:text-rose-400">
                    ({pendingWithdrawalRequests.length})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('wallets')}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0"
                >
                  Open Payouts Desk
                </button>
              </div>
              {pendingWithdrawalRequests.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No pending member withdrawal requests right now.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pendingWithdrawalRequests.slice(0, 4).map((req) => {
                    const reqUser = userByUid[req.uid];
                    const targetUpi = req.userUpiId || req.adminUpiId || reqUser?.upiId || '';
                    return (
                      <div
                        key={req.id}
                        className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <span className="truncate">{req.userName}</span>
                            <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400 shrink-0">
                              {formatINR(req.finalAmount)}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                            UPI: {targetUpi || 'Not set'} · {formatShortDate(req.createdAt)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {reqUser ? (
                            <button
                              type="button"
                              onClick={() => openManageUser(reqUser, undefined, 'wallet')}
                              className="min-h-[34px] px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap"
                            >
                              Pay &amp; Inspect
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setTab('wallets')}
                              className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold whitespace-nowrap"
                            >
                              Review
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Queue C: Pending Incoming UPI Payments */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <QrCode className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                    Incoming UPI Verifications
                  </h2>
                  <span className="font-mono text-xs font-bold tabular-nums text-indigo-700 dark:text-indigo-400">
                    ({pendingIncomingPayments.length})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('payments')}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0"
                >
                  Open UPI Queue
                </button>
              </div>
              {pendingIncomingPayments.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No pending incoming Pro plan or top-up receipts.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pendingIncomingPayments.slice(0, 4).map((req) => {
                    const rowKey = `pay:${req.id}`;
                    return (
                      <div
                        key={req.id}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <span className="truncate">{req.userName}</span>
                            <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                              +{formatINR(req.finalAmount)}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                            {req.planName || 'Wallet Top-Up'} · UTR {req.utrNumber || '—'}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {req.receiptImageUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                openLightbox({
                                  url: req.receiptImageUrl!,
                                  title: `${req.userName} · ${formatINR(req.finalAmount)}`,
                                  subtitle: `UTR: ${req.utrNumber || '—'}`,
                                })
                              }
                              className="flex-1 sm:flex-initial min-h-[38px] sm:min-h-[34px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                            >
                              Receipt
                            </button>
                          )}
                          {onReviewPaymentRequest && (
                            <button
                              type="button"
                              disabled={Boolean(busyKeys[rowKey])}
                              onClick={() =>
                                askConfirm({
                                  title: `Approve ${formatINR(req.finalAmount)} from ${req.userName}?`,
                                  description: `Credits Shared Admin Treasury and activates ${req.planName || 'wallet top-up'} (plus 3-level referral tree if referred).`,
                                  confirmLabel: 'Yes, Approve',
                                  onConfirm: () => {
                                    setOptimisticPayments((prev) => ({
                                      ...prev,
                                      [req.id]: 'approved',
                                    }));
                                    runBackgroundAction(
                                      rowKey,
                                      `Approving payment ${req.id}`,
                                      () => onReviewPaymentRequest(req.id, 'approved'),
                                      () =>
                                        setOptimisticPayments((prev) => {
                                          const next = { ...prev };
                                          delete next[req.id];
                                          return next;
                                        })
                                    );
                                  },
                                })
                              }
                              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                            >
                              Approve
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Queue D: Pending Qualifications & Open Disputes */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Award className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                    Qualifications &amp; Escrow Disputes
                  </h2>
                  <span className="font-mono text-xs font-bold tabular-nums text-slate-600 dark:text-slate-300">
                    ({pendingQualsCount + disputedJobs.length})
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setTab('qualifications')}
                    className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
                  >
                    Quals
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('disputes')}
                    className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline whitespace-nowrap"
                  >
                    Disputes
                  </button>
                </div>
              </div>
              {pendingQualsList.length === 0 && disputedJobs.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Zero pending qualifications or open escrow disputes.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {disputedJobs.slice(0, 2).map((job) => (
                    <div
                      key={job.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-rose-700 dark:text-rose-400 truncate">
                          Dispute: {job.title}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                          Escrow {formatINR(job.payAmount)} · {job.shopName}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('disputes')}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs font-semibold whitespace-nowrap shrink-0"
                      >
                        Resolve
                      </button>
                    </div>
                  ))}
                  {pendingQualsList.slice(0, 3).map(({ profile, qual }) => {
                    const targetU = userByUid[profile.uid];
                    return (
                      <div
                        key={`${profile.uid}:${qual.id}`}
                        className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {qual.title} · {profile.displayName}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {qual.institute || 'Certificate'}
                            {qual.passingYear ? ` · ${qual.passingYear}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            targetU
                              ? openManageUser(targetU, undefined, 'kyc')
                              : setTab('qualifications')
                          }
                          className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
                        >
                          Review
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Platform Controls Quick-Jump Strip */}
          <section className="space-y-2.5">
            <h2 className="font-display text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Platform Management &amp; Configuration
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                {
                  title: 'Subscription Management',
                  sub: 'Role-wise ON/OFF switches (Worker, Shop, Contractor), service locks & themes',
                  icon: <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
                  onClick: () => setTab('subscriptions'),
                },
                {
                  title: 'Shared Admin Treasury',
                  sub: 'Unified revenue inflows, payouts & full ledger',
                  icon: <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
                  onClick: () => onNavigateAdminTarget?.({ view: 'wallet' }),
                },
                {
                  title: 'All-Users Referral Tree',
                  sub: 'Every member network & Net Admin referral profit',
                  icon: <GitFork className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
                  onClick: () => onNavigateAdminTarget?.({ view: 'referrals' }),
                },
                {
                  title: 'Plans, Coupons & Admin UPI',
                  sub: 'Edit Pro pricing, L1/L2/L3 % & official UPI ID',
                  icon: <Crown className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
                  onClick: () =>
                    onNavigateAdminTarget?.({
                      view: 'settings',
                      settingsSection: 'controller',
                      controllerTab: 'commerce',
                    }),
                },
                {
                  title: 'API Keys & App Config',
                  sub: 'Maps key rotation, banner & support WhatsApp',
                  icon: <KeyRound className="w-4 h-4 text-orange-500" />,
                  onClick: () => setTab('config'),
                },
                {
                  title: 'Admin Team & Cloud Storage',
                  sub: 'Registered Admins, PIN security, Sheet & Drive backups',
                  icon: <Database className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
                  onClick: () =>
                    onNavigateAdminTarget?.({
                      view: 'settings',
                      settingsSection: 'controller',
                      controllerTab: 'controls',
                    }),
                },
                {
                  title: 'My Admin Profile & Photo',
                  sub: 'Update Prime/Admin details & DP saved in Google Sheet',
                  icon: <UserCircle className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
                  onClick: () =>
                    onNavigateAdminTarget?.({
                      view: 'settings',
                      settingsSection: 'profile',
                    }),
                },
              ].map((card) => (
                <button
                  key={card.title}
                  type="button"
                  onClick={card.onClick}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-left hover:border-slate-300 dark:hover:border-slate-700 transition-colors flex items-start justify-between gap-3 group"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-center shrink-0">
                      {card.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {card.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                        {card.sub}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform shrink-0 mt-1" />
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* =====================================================================
       * TAB 0B: SUBSCRIPTION MANAGEMENT (ROLE-WISE ON/OFF SWITCHES & THEMES)
       * ===================================================================== */}
      {tab === 'subscriptions' && (
        <AdminSubscriptionControlPanel
          commerceConfig={commerceConfig}
          profiles={profiles}
          users={effectiveUsers}
          paymentRequests={paymentRequests}
          onSaveCommerceConfig={async (next) => {
            if (onSaveCommerceConfig) {
              await onSaveCommerceConfig(next);
            }
          }}
          onUpdateUserMembership={onUpdateUserMembership}
          onInspectMember={(memberUid) =>
            setInspectedMember({ uid: memberUid, tab: 'membership' })
          }
          onOpenPaymentsTab={() => setTab('payments')}
          onNotify={onNotify}
        />
      )}

      {/* =====================================================================
       * TAB 1: FULL KYC DOCUMENT VAULT (ALL ADMINS SEE ALL KYC DOCS + NON-BLOCKING)
       * ===================================================================== */}
      {tab === 'kyc' && (
        <div className="space-y-3.5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={kycSearch}
                onChange={(e) => setKycSearch(e.target.value)}
                placeholder="Search member name, email, phone, or ID number..."
                className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              />
            </div>

            <div className="inline-flex flex-wrap p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
              {(
                [
                  { key: 'pending', label: `Pending (${pendingKycUsers.length})` },
                  { key: 'verified', label: `Verified (${verifiedKycUsers.length})` },
                  { key: 'rejected', label: `Rejected (${rejectedKycUsers.length})` },
                  { key: 'all', label: `All Members (${nonAdminUsers.length})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setKycFilter(f.key)}
                  className={`px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap ${
                    kycFilter === f.key
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {filteredKycUsers.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No {kycFilter === 'all' ? '' : kycFilter} KYC records match your filter.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredKycUsers.map((u) => {
                  const prof = profileByUid[u.uid];
                  const memberName = prof?.displayName || u.email;
                  const docs = collectUserKycDocuments(u, driveFiles, getDriveImageSrc);
                  const aadhaarLabel =
                    u.aadhaarMasked || (u.idLastFour ? maskAadhaarNumber(u.idLastFour) : '');
                  const rowKey = `kyc:${u.uid}`;
                  const isRowSyncing = Boolean(busyKeys[rowKey]);

                  return (
                    <div
                      key={u.uid}
                      className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4"
                    >
                      <div className="space-y-2 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => openManageUser(u, undefined, 'kyc')}
                            className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline text-left"
                          >
                            {memberName}
                          </button>
                          <span className="text-xs capitalize text-slate-500">· {u.role}</span>
                          <span
                            className={`text-xs font-semibold capitalize ${
                              u.verificationStatus === 'verified'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : u.verificationStatus === 'rejected'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            · {u.verificationStatus}
                          </span>
                          {isRowSyncing && (
                            <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              Syncing…
                            </span>
                          )}
                        </div>

                        <div className="text-xs text-slate-500 font-mono">
                          {u.email} · {u.phone || 'No phone'}
                          {prof?.city ? ` · ${prof.city}` : ''}
                        </div>

                        <div className="text-xs text-slate-700 dark:text-slate-300">
                          Primary ID:{' '}
                          <strong className="uppercase">{u.idType || 'none'}</strong>{' '}
                          <span className="font-mono font-semibold">
                            {u.idType === 'aadhaar'
                              ? aadhaarLabel || '—'
                              : u.idLastFour
                              ? `ending ${u.idLastFour}`
                              : '—'}
                          </span>
                          {u.businessRegNote ? ` — ${u.businessRegNote}` : ''}
                          {docs.length > 0 && (
                            <span className="text-slate-500 font-mono ml-2">
                              · {docs.length} {docs.length === 1 ? 'document' : 'documents'} attached
                            </span>
                          )}
                        </div>

                        {u.verificationNote && u.verificationStatus === 'rejected' && (
                          <div className="text-xs text-red-600 dark:text-red-400">
                            Rejection Note: {u.verificationNote}
                          </div>
                        )}

                        {renderKycDocGrid(docs, memberName)}
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                        <input
                          type="text"
                          value={rejectNoteByUid[u.uid] || ''}
                          onChange={(e) =>
                            setRejectNoteByUid((prev) => ({ ...prev, [u.uid]: e.target.value }))
                          }
                          placeholder="Rejection note (optional)"
                          className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                        {(u.verificationStatus !== 'verified' || hasPendingExtraKycDocs(u)) && (
                          <button
                            type="button"
                            disabled={isRowSyncing}
                            onClick={() => {
                              const extraPendingOnly =
                                u.verificationStatus === 'verified' && hasPendingExtraKycDocs(u);
                              askConfirm({
                                title: extraPendingOnly
                                  ? `Approve New Documents for ${memberName}?`
                                  : `Approve & Lock KYC for ${memberName}?`,
                                description: extraPendingOnly
                                  ? 'This approves and permanently locks the newly added supporting documents while keeping the member verified.'
                                  : 'Approving marks this member as Identity Verified immediately while syncing in the background.',
                                details: [
                                  `Member: ${memberName} (${u.role})`,
                                  `Primary ID: ${formatKycDocLabel(u.idType)} ${u.idType === 'aadhaar' ? aadhaarLabel : u.idLastFour || '—'}`,
                                  `Documents Attached: ${docs.length}`,
                                ],
                                confirmLabel: extraPendingOnly
                                  ? 'Approve & Lock New Docs'
                                  : 'Yes, Approve KYC',
                                onConfirm: () => {
                                  setOptimisticKyc((prev) => ({ ...prev, [u.uid]: 'verified' }));
                                  runBackgroundAction(
                                    rowKey,
                                    `Approving KYC for ${memberName}`,
                                    () => onApproveVerification(u.uid),
                                    () =>
                                      setOptimisticKyc((prev) => {
                                        const next = { ...prev };
                                        delete next[u.uid];
                                        return next;
                                      })
                                  );
                                },
                              });
                            }}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            {u.verificationStatus === 'verified' && hasPendingExtraKycDocs(u)
                              ? 'Approve New Docs'
                              : 'Approve & Lock'}
                          </button>
                        )}
                        {u.verificationStatus !== 'rejected' && (
                          <button
                            type="button"
                            disabled={isRowSyncing}
                            onClick={() => {
                              const reason =
                                rejectNoteByUid[u.uid]?.trim() || 'Please re-verify ID details.';
                              askConfirm({
                                title: `Reject KYC for ${memberName}?`,
                                description:
                                  'The member will be notified with your rejection note while syncing in the background.',
                                details: [`Member: ${memberName}`, `Reason: ${reason}`],
                                confirmLabel: 'Yes, Reject KYC',
                                destructive: true,
                                onConfirm: () => {
                                  setOptimisticKyc((prev) => ({ ...prev, [u.uid]: 'rejected' }));
                                  runBackgroundAction(
                                    rowKey,
                                    `Rejecting KYC for ${memberName}`,
                                    () => onRejectVerification(u.uid, reason),
                                    () =>
                                      setOptimisticKyc((prev) => {
                                        const next = { ...prev };
                                        delete next[u.uid];
                                        return next;
                                      })
                                  );
                                },
                              });
                            }}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50 text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        )}
                        {onDeleteUserKyc && (docs.length > 0 || (u.idType && u.idType !== 'none') || u.verificationStatus !== 'unverified') && (
                          <button
                            type="button"
                            disabled={isRowSyncing || Boolean(busyKeys[`kyc_del:${u.uid}`])}
                            onClick={() =>
                              askConfirm({
                                title: `Delete KYC Records for ${memberName}?`,
                                description:
                                  'Removes KYC ID details from Google Sheets and permanently trashes front/back ID images from Google Drive.',
                                details: [
                                  `Member: ${memberName}`,
                                  `Documents to remove: ${docs.length}`,
                                  'Status will reset to Unverified.',
                                ],
                                confirmLabel: 'Yes, Delete KYC & Images',
                                destructive: true,
                                onConfirm: () => {
                                  runBackgroundAction(
                                    `kyc_del:${u.uid}`,
                                    `Deleting KYC records for ${memberName}`,
                                    () => onDeleteUserKyc(u.uid)
                                  );
                                },
                              })
                            }
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-red-50 hover:text-red-700 hover:border-red-200 dark:hover:bg-red-950/30 dark:hover:text-red-400 disabled:opacity-50 text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
       * TAB 2: USER WALLETS & PAYOUT REQUESTS DESK
       * ===================================================================== */}
      {tab === 'wallets' && (
        <div className="space-y-6">
          {/* SECTION A: User Withdrawal Requests Queue */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ArrowUpRight className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  User UPI Withdrawal Requests
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Send the exact requested amount via UPI and mark paid — approving automatically deducts the user&apos;s wallet and updates the Shared Admin Treasury Wallet.
                </p>
              </div>
              <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs shrink-0">
                <button
                  type="button"
                  onClick={() => setWithdrawalFilter('pending')}
                  className={`px-3 py-1 rounded-lg font-semibold whitespace-nowrap ${
                    withdrawalFilter === 'pending'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Pending ({pendingWithdrawalRequests.length})
                </button>
                <button
                  type="button"
                  onClick={() => setWithdrawalFilter('all')}
                  className={`px-3 py-1 rounded-lg font-semibold whitespace-nowrap ${
                    withdrawalFilter === 'all'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  All History ({withdrawalRequests.length})
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              {filteredWithdrawalRequests.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No {withdrawalFilter === 'pending' ? 'pending ' : ''}user withdrawal requests right now.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredWithdrawalRequests.map((req) => {
                    const reqUser = userByUid[req.uid];
                    const targetUpi = req.userUpiId || req.adminUpiId || reqUser?.upiId || '';
                    const userMetrics = computeWalletMetrics(
                      req.uid,
                      transactions,
                      effectiveCommissions,
                      effectivePaymentRequests,
                      instantReferralTransfers
                    );
                    const rowKey = `withdraw:${req.id}`;
                    const isRowSyncing = Boolean(busyKeys[rowKey]);
                    const upiLink = targetUpi
                      ? buildUpiPayUri({
                          upiId: targetUpi,
                          payeeName: req.userName,
                          amount: req.finalAmount,
                          note: `Work Workers Withdrawal Payout (${req.id.slice(-6)})`,
                        })
                      : '';

                    return (
                      <div
                        key={req.id}
                        className="p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-slate-900 dark:text-white">
                              {req.userName}
                            </span>
                            <span className="font-mono text-base font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                              {formatINR(req.finalAmount)}
                            </span>
                            <span
                              className={`text-xs font-semibold capitalize ${
                                req.status === 'approved'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : req.status === 'rejected'
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              · {req.status === 'approved' ? 'Paid ✓' : req.status}
                            </span>
                            {isRowSyncing && (
                              <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1">
                                <Loader2 className="w-3 h-3 animate-spin" />
                                Syncing…
                              </span>
                            )}
                          </div>

                          <div className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>User Available: {formatINR(userMetrics.availableBalance)}</span>
                            <span>·</span>
                            <span>Held: {formatINR(userMetrics.pendingWithdrawalHold || 0)}</span>
                            <span>·</span>
                            <span>Requested {formatShortDate(req.createdAt)}</span>
                          </div>

                          <div className="text-xs font-mono flex items-center gap-2 flex-wrap">
                            <span className="text-slate-500">Destination UPI:</span>
                            {targetUpi ? (
                              <>
                                <strong className="text-slate-900 dark:text-white">{targetUpi}</strong>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await navigator.clipboard.writeText(targetUpi);
                                      setCopiedUpiId(req.id);
                                      onNotify?.(`Copied ${targetUpi}`);
                                      window.setTimeout(() => setCopiedUpiId(null), 1600);
                                    } catch {
                                      // ignore
                                    }
                                  }}
                                  className="text-[11px] font-sans font-semibold brand-text hover:underline inline-flex items-center gap-0.5"
                                >
                                  {copiedUpiId === req.id ? (
                                    <Check className="w-3 h-3" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                  {copiedUpiId === req.id ? 'Copied' : 'Copy'}
                                </button>
                                <a
                                  href={upiLink}
                                  className="text-[11px] font-sans font-semibold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-0.5"
                                >
                                  <Smartphone className="w-3 h-3" />
                                  Pay via UPI App ({formatINR(req.finalAmount)})
                                </a>
                              </>
                            ) : (
                              <span className="text-amber-600">No UPI ID provided</span>
                            )}
                          </div>

                          {req.utrNumber && req.status === 'approved' && (
                            <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                              Payout UTR: {req.utrNumber}
                            </div>
                          )}
                          {req.adminNote && (
                            <div className="text-xs text-slate-500">Note: {req.adminNote}</div>
                          )}
                        </div>

                        {req.status === 'pending' && onReviewPaymentRequest && (
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                            <input
                              type="text"
                              value={withdrawalRefById[req.id] || ''}
                              onChange={(e) =>
                                setWithdrawalRefById((prev) => ({
                                  ...prev,
                                  [req.id]: e.target.value.toUpperCase(),
                                }))
                              }
                              placeholder="Payout UTR / Ref ID"
                              className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 w-full sm:w-44"
                            />
                            <input
                              type="text"
                              value={withdrawalNoteById[req.id] || ''}
                              onChange={(e) =>
                                setWithdrawalNoteById((prev) => ({
                                  ...prev,
                                  [req.id]: e.target.value,
                                }))
                              }
                              placeholder="Note (optional)"
                              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 w-full sm:w-40"
                            />
                            <button
                              type="button"
                              disabled={isRowSyncing}
                              onClick={() => {
                                const payoutRef =
                                  withdrawalRefById[req.id]?.trim() ||
                                  `UPI-WD-${Date.now().toString().slice(-6)}`;
                                const note =
                                  withdrawalNoteById[req.id]?.trim() ||
                                  `Paid ${formatINR(req.finalAmount)} to ${targetUpi || 'user UPI'}`;
                                askConfirm({
                                  title: `Approve & Mark Paid ${formatINR(req.finalAmount)}?`,
                                  description: `Confirm you transferred ${formatINR(req.finalAmount)} to ${req.userName} (${targetUpi || 'UPI'}). This deducts their Wallet balance and records the payout in the Shared Admin Treasury Wallet.`,
                                  details: [
                                    `Member: ${req.userName}`,
                                    `Amount: ${formatINR(req.finalAmount)}`,
                                    `Destination UPI: ${targetUpi || '—'}`,
                                    `Payout Reference: ${payoutRef}`,
                                  ],
                                  confirmLabel: 'Yes, Mark Paid',
                                  onConfirm: () => {
                                    setOptimisticPayments((prev) => ({
                                      ...prev,
                                      [req.id]: 'approved',
                                    }));
                                    runBackgroundAction(
                                      rowKey,
                                      `Settling payout for ${req.userName}`,
                                      () =>
                                        onReviewPaymentRequest(req.id, 'approved', note, payoutRef),
                                      () =>
                                        setOptimisticPayments((prev) => {
                                          const next = { ...prev };
                                          delete next[req.id];
                                          return next;
                                        })
                                    );
                                  },
                                });
                              }}
                              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Approve &amp; Pay
                            </button>
                            <button
                              type="button"
                              disabled={isRowSyncing}
                              onClick={() => {
                                const note =
                                  withdrawalNoteById[req.id]?.trim() ||
                                  'Withdrawal request declined — funds returned to Available Balance.';
                                askConfirm({
                                  title: `Reject ${formatINR(req.finalAmount)} Withdrawal Request?`,
                                  description: `Rejecting releases the ${formatINR(req.finalAmount)} hold back to ${req.userName}'s Available Wallet balance and notifies them.`,
                                  details: [`Member: ${req.userName}`, `Reason: ${note}`],
                                  confirmLabel: 'Yes, Reject Request',
                                  destructive: true,
                                  onConfirm: () => {
                                    setOptimisticPayments((prev) => ({
                                      ...prev,
                                      [req.id]: 'rejected',
                                    }));
                                    runBackgroundAction(
                                      rowKey,
                                      `Rejecting withdrawal for ${req.userName}`,
                                      () => onReviewPaymentRequest(req.id, 'rejected', note),
                                      () =>
                                        setOptimisticPayments((prev) => {
                                          const next = { ...prev };
                                          delete next[req.id];
                                          return next;
                                        })
                                    );
                                  },
                                });
                              }}
                              className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50 text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* SECTION B: All Users' Wallets Directory (Direct Payout & Credit/Debit) */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  All Users&apos; Wallets Directory ({memberWalletRows.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Inspect any member&apos;s balance and issue direct UPI payouts or manual wallet adjustments.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:w-56">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={walletSearch}
                    onChange={(e) => setWalletSearch(e.target.value)}
                    placeholder="Search member or UPI ID..."
                    className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
                <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
                  {(
                    [
                      { key: 'all', label: 'All' },
                      { key: 'positive', label: 'Has Balance' },
                      { key: 'pending_request', label: 'Pending Payout' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setWalletDirFilter(f.key)}
                      className={`px-2.5 py-1 rounded-lg font-semibold whitespace-nowrap ${
                        walletDirFilter === f.key
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              {memberWalletRows.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No member wallets match your current filter.
                </div>
              ) : (
                <>
                  {/* Mobile Card List (No Horizontal Table Scroll) */}
                  <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                    {memberWalletRows.map(({ user, profile, metrics, pendingReqs }) => {
                      const memberName = profile?.displayName || user.email;
                      return (
                        <div key={user.uid} className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                {memberName}
                              </div>
                              <div className="text-[11px] font-mono text-slate-500 truncate">
                                {user.phone || user.email}
                              </div>
                              {user.upiId && (
                                <div className="text-[11px] font-mono text-indigo-700 dark:text-indigo-400 truncate mt-0.5">
                                  UPI: {user.upiId}
                                </div>
                              )}
                            </div>
                            {pendingReqs.length > 0 && (
                              <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
                                {pendingReqs.length} payout req
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 p-2.5 text-center">
                            <div>
                              <div className="text-[10px] text-slate-500">Available</div>
                              <div className="font-mono text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                                {formatINR(metrics.availableBalance)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-500">Escrow / Hold</div>
                              <div className="font-mono text-xs font-bold tabular-nums text-slate-800 dark:text-slate-200 mt-0.5">
                                {formatINR(metrics.escrowHeld + (metrics.pendingWithdrawalHold || 0))}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-500">Ref Earned</div>
                              <div className="font-mono text-xs font-bold tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
                                {formatINR(metrics.referralEarned)}
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                openManageUser(user, {
                                  action: 'payout',
                                  amount:
                                    metrics.availableBalance > 0
                                      ? Math.floor(metrics.availableBalance)
                                      : 100,
                                })
                              }
                              className="brand-btn min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" />
                              Pay UPI
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openManageUser(user, { action: 'credit', amount: 100 })
                              }
                              className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              Credit / Debit
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50/70 dark:bg-slate-950/40">
                        <tr>
                          <th className="px-5 py-3 font-medium">Member</th>
                          <th className="px-4 py-3 font-medium">Saved UPI ID</th>
                          <th className="px-4 py-3 font-medium text-right">Available</th>
                          <th className="px-4 py-3 font-medium text-right">Held / Escrow</th>
                          <th className="px-4 py-3 font-medium text-right">Referral Earned</th>
                          <th className="px-5 py-3 font-medium text-right">Direct Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {memberWalletRows.map(({ user, profile, metrics, pendingReqs }) => {
                          const memberName = profile?.displayName || user.email;
                          return (
                            <tr key={user.uid} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                              <td className="px-5 py-3">
                                <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                                  <span>{memberName}</span>
                                  {pendingReqs.length > 0 && (
                                    <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                                      · {pendingReqs.length} payout req
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs font-mono text-slate-500">
                                  {user.phone || user.email}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-xs font-mono text-slate-700 dark:text-slate-300">
                                {user.upiId || <span className="text-slate-400 font-sans">Not saved</span>}
                              </td>
                              <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                                {formatINR(metrics.availableBalance)}
                              </td>
                              <td className="px-4 py-3 text-right text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                {(metrics.pendingWithdrawalHold || 0) > 0 && (
                                  <div className="text-amber-700 dark:text-amber-400">
                                    Hold: {formatINR(metrics.pendingWithdrawalHold || 0)}
                                  </div>
                                )}
                                <div>Escrow: {formatINR(metrics.escrowHeld)}</div>
                              </td>
                              <td className="px-4 py-3 text-right text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                {formatINR(metrics.referralEarned)}
                              </td>
                              <td className="px-5 py-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openManageUser(user, {
                                        action: 'payout',
                                        amount:
                                          metrics.availableBalance > 0
                                            ? Math.floor(metrics.availableBalance)
                                            : 100,
                                      })
                                    }
                                    className="brand-btn min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                                  >
                                    <ArrowUpRight className="w-3.5 h-3.5" />
                                    Pay UPI
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openManageUser(user, { action: 'credit', amount: 100 })
                                    }
                                    className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                                  >
                                    Credit / Debit
                                  </button>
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
          </div>
        </div>
      )}

      {/* =====================================================================
       * TAB 3: QUALIFICATIONS & IMPORTANT DOCUMENTS QUEUE (NON-BLOCKING)
       * ===================================================================== */}
      {tab === 'qualifications' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Qualifications and marksheets remain hidden from employers until Admin reviews &amp; approves them.
            </div>
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
              {(
                [
                  { key: 'pending', label: `Pending (${pendingQualsCount})` },
                  { key: 'approved', label: 'Approved' },
                  { key: 'rejected', label: 'Rejected' },
                  { key: 'all', label: `All (${allQualifications.length})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setQualFilter(f.key)}
                  className={`px-3 py-1 rounded-lg font-semibold ${
                    qualFilter === f.key
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {filteredQuals.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No {qualFilter === 'all' ? '' : qualFilter} qualification documents found.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredQuals.map(({ profile, qual }) => {
                  const rowKey = `${profile.uid}:${qual.id}`;
                  const busyKey = `qual:${rowKey}`;
                  const isRowSyncing = Boolean(busyKeys[busyKey]);
                  const levelMeta = QUALIFICATION_LEVEL_OPTIONS.find((o) => o.value === qual.level);
                  const hasDoc =
                    Boolean(qual.marksheetUrl) &&
                    (qual.marksheetUrl!.startsWith('data:image/') || isSafeHttpUrl(qual.marksheetUrl!));
                  const status = qual.status || 'pending';

                  return (
                    <div
                      key={rowKey}
                      className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        {hasDoc && (
                          <button
                            type="button"
                            onClick={() =>
                              openLightbox({
                                url: qual.marksheetUrl!,
                                title: `${profile.displayName} · ${qual.title}`,
                                subtitle: qual.institute || levelMeta?.shortLabel,
                              })
                            }
                            className="w-20 h-20 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 shrink-0 hover:opacity-90"
                            title="Preview uploaded certificate / marksheet"
                          >
                            <img loading="lazy" decoding="async"
                              src={qual.marksheetUrl}
                              alt={qual.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                             
                            />
                          </button>
                        )}
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-slate-900 dark:text-white">
                              {profile.displayName}
                            </span>
                            <span className="text-xs text-slate-500">· {profile.city}</span>
                            <span
                              className={`text-xs font-semibold ${
                                status === 'approved'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : status === 'rejected'
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              ·{' '}
                              {status === 'approved'
                                ? 'Admin Approved ✓'
                                : status === 'rejected'
                                ? 'Rejected'
                                : 'Pending Admin Approval'}
                            </span>
                            {isRowSyncing && (
                              <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1">
                                <Loader2 className="w-3 h-3 animate-spin" />
                                Syncing…
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            {levelMeta?.shortLabel || qual.level} — {qual.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {qual.institute || 'Institution not entered'}
                            {qual.passingYear ? ` · Year ${qual.passingYear}` : ''}
                            {qual.gradeOrPercent ? ` · Score: ${qual.gradeOrPercent}` : ''}
                            {qual.rollNumber ? ` · Roll/Reg: ${qual.rollNumber}` : ''}
                          </div>
                          {qual.rejectionReason && status === 'rejected' && (
                            <div className="text-[11px] text-red-600 dark:text-red-400">
                              Rejection Note: {qual.rejectionReason}
                            </div>
                          )}
                        </div>
                      </div>

                      {onReviewQualification && (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                          <input
                            type="text"
                            value={qualRejectNoteByKey[rowKey] || ''}
                            onChange={(e) =>
                              setQualRejectNoteByKey((prev) => ({
                                ...prev,
                                [rowKey]: e.target.value,
                              }))
                            }
                            placeholder="Rejection reason (if rejecting)"
                            className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                          {status !== 'approved' && (
                            <button
                              type="button"
                              disabled={isRowSyncing}
                              onClick={() =>
                                askConfirm({
                                  title: 'Approve Qualification Document?',
                                  description: `Approving "${qual.title}" verifies this credential for ${profile.displayName} immediately while syncing in the background.`,
                                  details: [
                                    `Member: ${profile.displayName}`,
                                    `Qualification: ${levelMeta?.shortLabel || qual.level} · ${qual.title}`,
                                    qual.institute ? `Institute: ${qual.institute}` : 'Institute: —',
                                  ],
                                  confirmLabel: 'Yes, Approve Document',
                                  onConfirm: () => {
                                    setOptimisticQuals((prev) => ({
                                      ...prev,
                                      [rowKey]: 'approved',
                                    }));
                                    runBackgroundAction(
                                      busyKey,
                                      `Approving qualification for ${profile.displayName}`,
                                      () =>
                                        onReviewQualification({
                                          targetUid: profile.uid,
                                          qualificationId: qual.id,
                                          decision: 'approved',
                                        }),
                                      () =>
                                        setOptimisticQuals((prev) => {
                                          const next = { ...prev };
                                          delete next[rowKey];
                                          return next;
                                        })
                                    );
                                  },
                                })
                              }
                              className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Approve
                            </button>
                          )}
                          {status !== 'rejected' && (
                            <button
                              type="button"
                              disabled={isRowSyncing}
                              onClick={() => {
                                const reason =
                                  qualRejectNoteByKey[rowKey]?.trim() ||
                                  'Document unclear or could not be verified.';
                                askConfirm({
                                  title: 'Reject Qualification Document?',
                                  description: `Reject "${qual.title}" for ${profile.displayName}? It will remain hidden from employers.`,
                                  details: [
                                    `Member: ${profile.displayName}`,
                                    `Qualification: ${qual.title}`,
                                    `Reason: ${reason}`,
                                  ],
                                  confirmLabel: 'Yes, Reject Document',
                                  destructive: true,
                                  onConfirm: () => {
                                    setOptimisticQuals((prev) => ({
                                      ...prev,
                                      [rowKey]: 'rejected',
                                    }));
                                    runBackgroundAction(
                                      busyKey,
                                      `Rejecting qualification for ${profile.displayName}`,
                                      () =>
                                        onReviewQualification({
                                          targetUid: profile.uid,
                                          qualificationId: qual.id,
                                          decision: 'rejected',
                                          rejectionReason: reason,
                                        }),
                                      () =>
                                        setOptimisticQuals((prev) => {
                                          const next = { ...prev };
                                          delete next[rowKey];
                                          return next;
                                        })
                                    );
                                  },
                                });
                              }}
                              className="min-h-[36px] px-3.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50 text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap"
                            >
                              <XCircle className="w-3.5 h-3.5" />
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
        </div>
      )}

      {/* =====================================================================
       * TAB 4: INCOMING UPI PAYMENTS VERIFICATION QUEUE (NON-BLOCKING)
       * ===================================================================== */}
      {tab === 'payments' && (
        <div className="space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={paymentSearch}
                onChange={(e) => setPaymentSearch(e.target.value)}
                placeholder="Search UTR, member name, email, or plan..."
                className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              />
            </div>
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs shrink-0 self-start md:self-auto">
              <button
                type="button"
                onClick={() => setPaymentFilter('pending')}
                className={`px-3 py-1 rounded-lg font-semibold ${
                  paymentFilter === 'pending'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Pending ({pendingIncomingPayments.length})
              </button>
              <button
                type="button"
                onClick={() => setPaymentFilter('all')}
                className={`px-3 py-1 rounded-lg font-semibold ${
                  paymentFilter === 'all'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                All ({incomingPayments.length})
              </button>
            </div>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Stored in Google Sheets &amp; Drive via Apps Script. Delete removes both the Sheet row and the Drive receipt screenshot.
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {filteredIncomingPayments.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No {paymentFilter === 'pending' ? 'pending' : ''} incoming UPI verification requests right now.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredIncomingPayments.map((req) => {
                  const rowKey = `pay:${req.id}`;
                  const isRowSyncing = Boolean(busyKeys[rowKey]);
                  const hasReceipt =
                    req.receiptImageUrl.startsWith('data:image/') ||
                    isSafeHttpUrl(req.receiptImageUrl);
                  return (
                    <div
                      key={req.id}
                      className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        {hasReceipt && (
                          <button
                            type="button"
                            onClick={() =>
                              openLightbox({
                                url: req.receiptImageUrl,
                                title: `${req.userName} · ${formatINR(req.finalAmount)} · UTR ${req.utrNumber}`,
                                subtitle: `Paid to ${req.adminUpiId}`,
                              })
                            }
                            className="w-20 h-20 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 shrink-0 hover:opacity-90"
                            title="Inspect receipt fullscreen"
                          >
                            <img loading="lazy" decoding="async"
                              src={req.receiptImageUrl}
                              alt={`Receipt UTR ${req.utrNumber}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                             
                            />
                          </button>
                        )}
                        <div className="min-w-0 space-y-1">
                          <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                            <span>{req.userName}</span>
                            <span className="font-mono text-base brand-text tabular-nums">
                              {formatINR(req.finalAmount)}
                            </span>
                            <span
                              className={`text-xs font-semibold capitalize ${
                                req.status === 'approved'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : req.status === 'rejected'
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              · {req.status}
                            </span>
                            {isRowSyncing && (
                              <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1">
                                <Loader2 className="w-3 h-3 animate-spin" />
                                Syncing…
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-300">
                            {req.purpose === 'subscription'
                              ? `Pro Subscription: ${req.planName || 'Pro Plan'} (${req.durationDays || 30} days)`
                              : 'Escrow Wallet Top-Up'}
                            {req.discountAmount > 0 && (
                              <span className="text-emerald-700 dark:text-emerald-400">
                                {' '}
                                · Orig {formatINR(req.originalAmount)} − {formatINR(req.discountAmount)}{' '}
                                ({req.couponCodeUsed || 'Coupon'})
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-mono text-slate-500">
                            UTR: <strong className="text-slate-800 dark:text-slate-200">{req.utrNumber}</strong> · Paid to {req.adminUpiId} · {req.userEmail}
                          </div>
                          {req.adminNote && (
                            <div className="text-xs text-slate-500">Note: {req.adminNote}</div>
                          )}
                        </div>
                      </div>

                      {req.status === 'pending' && onReviewPaymentRequest && (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                          <input
                            type="text"
                            value={paymentNoteById[req.id] || ''}
                            onChange={(e) =>
                              setPaymentNoteById((prev) => ({ ...prev, [req.id]: e.target.value }))
                            }
                            placeholder="Admin note (optional)"
                            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                          <button
                            type="button"
                            disabled={isRowSyncing}
                            onClick={() =>
                              askConfirm({
                                title: 'Approve & Credit Verified UPI Payment?',
                                description: `Confirm you received ${formatINR(req.finalAmount)} (UTR: ${req.utrNumber}) from ${req.userName}. ${
                                  req.purpose === 'subscription'
                                    ? `This activates ${req.planName || 'Pro Plan'}, credits the Shared Admin Treasury Wallet, and distributes L1/L2/L3 commissions automatically.`
                                    : `This credits ${formatINR(req.finalAmount)} to ${req.userName}'s Escrow Wallet.`
                                }`,
                                details: [
                                  `Amount: ${formatINR(req.finalAmount)}`,
                                  `UTR: ${req.utrNumber}`,
                                  `Purpose: ${req.purpose === 'subscription' ? req.planName || 'Subscription' : 'Wallet Top-up'}`,
                                ],
                                confirmLabel: 'Yes, Approve & Credit',
                                onConfirm: () => {
                                  setOptimisticPayments((prev) => ({ ...prev, [req.id]: 'approved' }));
                                  runBackgroundAction(
                                    rowKey,
                                    `Approving UPI payment from ${req.userName}`,
                                    () =>
                                      onReviewPaymentRequest(
                                        req.id,
                                        'approved',
                                        paymentNoteById[req.id] || 'Verified against Admin UPI statement.'
                                      ),
                                    () =>
                                      setOptimisticPayments((prev) => {
                                        const next = { ...prev };
                                        delete next[req.id];
                                        return next;
                                      })
                                  );
                                },
                              })
                            }
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve &amp; Credit
                          </button>
                          <button
                            type="button"
                            disabled={isRowSyncing}
                            onClick={() => {
                              const note =
                                paymentNoteById[req.id]?.trim() ||
                                'UTR / receipt did not match bank statement.';
                              askConfirm({
                                title: 'Reject UPI Payment Request?',
                                description: `Reject ${formatINR(req.finalAmount)} request (UTR: ${req.utrNumber}) from ${req.userName}? No funds or subscription will be activated.`,
                                details: [`Member: ${req.userName}`, `UTR: ${req.utrNumber}`, `Reason: ${note}`],
                                confirmLabel: 'Yes, Reject Payment',
                                destructive: true,
                                onConfirm: () => {
                                  setOptimisticPayments((prev) => ({ ...prev, [req.id]: 'rejected' }));
                                  runBackgroundAction(
                                    rowKey,
                                    `Rejecting UPI payment from ${req.userName}`,
                                    () => onReviewPaymentRequest(req.id, 'rejected', note),
                                    () =>
                                      setOptimisticPayments((prev) => {
                                        const next = { ...prev };
                                        delete next[req.id];
                                        return next;
                                      })
                                  );
                                },
                              });
                            }}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50 text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </div>
                      )}
                      {onDeletePaymentRequest && (
                        <button
                          type="button"
                          disabled={isRowSyncing || Boolean(busyKeys[`pay_del:${req.id}`])}
                          onClick={() =>
                            askConfirm({
                              title: 'Delete Payment Request & Screenshot?',
                              description: `Permanently delete ${formatINR(req.finalAmount)} request (UTR: ${req.utrNumber}) from Google Sheets and trash its receipt image in Google Drive.`,
                              details: [
                                `Member: ${req.userName}`,
                                `Status: ${req.status}`,
                                hasReceipt ? 'Drive screenshot will also be deleted.' : 'No screenshot attached.',
                              ],
                              confirmLabel: 'Yes, Delete Record',
                              destructive: true,
                              onConfirm: () => {
                                runBackgroundAction(
                                  `pay_del:${req.id}`,
                                  `Deleting payment request ${req.utrNumber}`,
                                  () => onDeletePaymentRequest(req.id)
                                );
                              },
                            })
                          }
                          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-red-50 hover:text-red-700 hover:border-red-200 dark:hover:bg-red-950/30 dark:hover:text-red-400 disabled:opacity-50 text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 self-start lg:self-center"
                          title="Delete payment request & Drive image"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
       * TAB 5B: INSTANT BACKGROUND REFERRAL ENGINE & LIVE MONITOR
       * ===================================================================== */}
      {tab === 'instant_referrals' && (
        <AdminInstantReferralsPanel
          transfers={instantReferralTransfers}
          rules={instantReferralRules}
          retryQueue={instantReferralRetryQueue}
          profiles={profiles}
          loading={instantReferralsLoading}
          onSaveRules={async (nextRules, syncProToCommerce) => {
            if (onSaveInstantReferralRules) {
              await onSaveInstantReferralRules(nextRules, syncProToCommerce);
            }
          }}
          onFlushRetryQueue={async () => {
            if (onFlushInstantReferralQueue) {
              await onFlushInstantReferralQueue();
            }
          }}
          onSyncCoreLedger={async () => {
            if (onSyncInstantReferralsToCore) {
              await onSyncInstantReferralsToCore();
            }
          }}
          onReconcileMissed={async () => {
            if (onReconcileMissedReferrals) {
              await onReconcileMissedReferrals();
            }
          }}
          onRefresh={async () => {
            if (onRefreshInstantReferrals) {
              await onRefreshInstantReferrals();
            }
          }}
          onInspectMember={(targetUid) => {
            const targetUser = userByUid[targetUid];
            if (targetUser) openManageUser(targetUser, undefined, 'wallet');
          }}
        />
      )}

      {/* =====================================================================
       * TAB 5: 3-LEVEL REFERRAL COMMISSION PAYOUTS (NON-BLOCKING)
       * ===================================================================== */}
      {tab === 'referrals' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                Level 1 Direct ({commerceConfig.referralCommissionPercent}%)
              </div>
              <div className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                {formatINR(level1Total)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-400">
                Level 2 Upline ({commerceConfig.referralL2Percent}%)
              </div>
              <div className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                {formatINR(level2Total)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                Level 3 Extended ({commerceConfig.referralL3Percent}%)
              </div>
              <div className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                {formatINR(level3Total)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">
                Active Job Fee Rate
              </div>
              <div className="font-mono text-lg font-bold tabular-nums brand-text mt-0.5">
                {chargesEnabled ? `${effectiveJobFeePct}%` : 'Waived (OFF)'}
              </div>
            </div>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={referralSearch}
                onChange={(e) => setReferralSearch(e.target.value)}
                placeholder="Search referrer, subscriber, UPI ID, or UTR..."
                className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              />
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Synced with Google Sheets via Apps Script ({filteredCommissions.length} shown)
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {filteredCommissions.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No referral commission records match right now. Commissions distribute across L1/L2/L3 automatically when referred members subscribe to Pro plans.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredCommissions.map((comm) => {
                  const rowKey = `comm:${comm.id}`;
                  const isRowSyncing = Boolean(busyKeys[rowKey]);
                  const referrerUser = userByUid[comm.referrerUid];
                  const savedUpi = comm.referrerUpiId || referrerUser?.upiId || '';
                  const upiPayLink = savedUpi
                    ? buildUpiPayUri({
                        upiId: savedUpi,
                        payeeName: comm.referrerName,
                        amount: comm.commissionAmount,
                        note: `Work Workers Referral L${comm.referralLevel || 1} (${comm.subscriptionPlanName})`,
                      })
                    : '';
                  const lvl = comm.referralLevel || 1;

                  return (
                    <div
                      key={comm.id}
                      className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                          <span
                            className={`text-xs font-mono font-bold ${
                              lvl === 1
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : lvl === 2
                                ? 'text-indigo-700 dark:text-indigo-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            L{lvl}
                          </span>
                          <span>· {comm.referrerName}</span>
                          <span className="font-mono text-base text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {formatINR(comm.commissionAmount)} ({comm.commissionPercent}%)
                          </span>
                          <span
                            className={`text-xs font-semibold ${
                              comm.payoutStatus === 'upi_transferred'
                                ? 'text-indigo-700 dark:text-indigo-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            · {comm.payoutStatus === 'upi_transferred' ? 'UPI Transferred ✓' : 'In Referrer Wallet'}
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300">
                          Subscriber: <strong>{comm.referredName}</strong> · Plan: {comm.subscriptionPlanName} ({formatINR(comm.subscriptionAmount)})
                        </div>
                        <div className="text-xs font-mono flex items-center gap-2 flex-wrap">
                          <span className="text-slate-500">Referrer UPI ID:</span>
                          {savedUpi ? (
                            <>
                              <strong className="text-slate-900 dark:text-white">{savedUpi}</strong>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await navigator.clipboard.writeText(savedUpi);
                                    setCopiedUpiId(comm.id);
                                    onNotify?.(`Copied ${savedUpi}`);
                                    window.setTimeout(() => setCopiedUpiId(null), 1600);
                                  } catch {
                                    // ignore
                                  }
                                }}
                                className="text-[11px] font-sans font-semibold brand-text hover:underline inline-flex items-center gap-0.5"
                              >
                                {copiedUpiId === comm.id ? (
                                  <Check className="w-3 h-3" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                {copiedUpiId === comm.id ? 'Copied' : 'Copy'}
                              </button>
                              <a
                                href={upiPayLink}
                                className="text-[11px] font-sans font-semibold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-0.5"
                              >
                                <Smartphone className="w-3 h-3" />
                                Pay via UPI
                              </a>
                            </>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400">
                              Not saved by member yet
                            </span>
                          )}
                        </div>
                        {comm.payoutReference && (
                          <div className="text-[11px] font-mono text-indigo-700 dark:text-indigo-400">
                            Transfer Ref: {comm.payoutReference}
                          </div>
                        )}
                      </div>

                      {comm.payoutStatus !== 'upi_transferred' && onMarkCommissionPaid && (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                          <input
                            type="text"
                            value={payoutRefById[comm.id] || ''}
                            onChange={(e) =>
                              setPayoutRefById((prev) => ({
                                ...prev,
                                [comm.id]: e.target.value.toUpperCase(),
                              }))
                            }
                            placeholder="Transfer UTR / Ref ID"
                            className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                          <button
                            type="button"
                            disabled={isRowSyncing}
                            onClick={() => {
                              const refId =
                                payoutRefById[comm.id]?.trim() ||
                                `UPI-PAYOUT-${Date.now().toString().slice(-6)}`;
                              askConfirm({
                                title: 'Mark Referral Commission Transferred?',
                                description: `Confirm UPI payout of ${formatINR(comm.commissionAmount)} (Level ${lvl}) to ${comm.referrerName}${savedUpi ? ` (${savedUpi})` : ''}.`,
                                details: [
                                  `Amount: ${formatINR(comm.commissionAmount)}`,
                                  `UTR / Reference: ${refId}`,
                                ],
                                confirmLabel: 'Yes, Mark Transferred',
                                onConfirm: () => {
                                  setOptimisticComms((prev) => ({
                                    ...prev,
                                    [comm.id]: { ref: refId },
                                  }));
                                  runBackgroundAction(
                                    rowKey,
                                    `Marking commission paid for ${comm.referrerName}`,
                                    () => onMarkCommissionPaid(comm.id, refId),
                                    () =>
                                      setOptimisticComms((prev) => {
                                        const next = { ...prev };
                                        delete next[comm.id];
                                        return next;
                                      })
                                  );
                                },
                              });
                            }}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap"
                          >
                            <Receipt className="w-3.5 h-3.5" />
                            Mark Transferred to UPI
                          </button>
                        </div>
                      )}
                      {onDeleteReferralCommission && (
                        <button
                          type="button"
                          disabled={isRowSyncing || Boolean(busyKeys[`comm_del:${comm.id}`])}
                          onClick={() =>
                            askConfirm({
                              title: 'Delete Referral Commission Record?',
                              description: `Permanently delete the ${formatINR(comm.commissionAmount)} (L${lvl}) commission record for ${comm.referrerName} from Google Sheets.`,
                              details: [
                                `Referrer: ${comm.referrerName}`,
                                `Subscriber: ${comm.referredName}`,
                                `Plan: ${comm.subscriptionPlanName}`,
                              ],
                              confirmLabel: 'Yes, Delete Commission',
                              destructive: true,
                              onConfirm: () => {
                                runBackgroundAction(
                                  `comm_del:${comm.id}`,
                                  `Deleting commission record for ${comm.referrerName}`,
                                  () => onDeleteReferralCommission(comm.id)
                                );
                              },
                            })
                          }
                          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-red-50 hover:text-red-700 hover:border-red-200 dark:hover:bg-red-950/30 dark:hover:text-red-400 disabled:opacity-50 text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0"
                          title="Delete referral record"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
       * TAB 6: USER CONTROL (WITH PRIME SUPER ADMIN PROTECTION)
       * ===================================================================== */}
      {tab === 'users' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search member by name, email, phone or city..."
                className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onBulkSyncUsersToDriveAndSheet && (
                <button
                  type="button"
                  disabled={Boolean(busyKeys['bulk_sync_users'])}
                  onClick={() =>
                    runBackgroundAction(
                      'bulk_sync_users',
                      'Syncing all users to Google Sheet & Drive folders',
                      async () => {
                        await onBulkSyncUsersToDriveAndSheet();
                      }
                    )
                  }
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60 shadow-xs"
                >
                  {busyKeys['bulk_sync_users'] ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CloudUpload className="w-3.5 h-3.5" />
                  )}
                  {busyKeys['bulk_sync_users']
                    ? 'Syncing Users…'
                    : 'Sync All Users → Drive & Sheet'}
                </button>
              )}
              <div className="inline-flex flex-wrap p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
                {(
                  [
                    { key: 'all', label: `All (${effectiveUsers.length})` },
                    { key: 'pro', label: 'Pro Active' },
                    { key: 'pending_kyc', label: 'KYC Pending' },
                    { key: 'suspended', label: 'Suspended' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setUserFilter(f.key)}
                    className={`px-3 py-1 rounded-lg font-semibold ${
                      userFilter === f.key
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {/* Mobile Member Cards */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filteredUsers.map((u) => {
                const prof = profileByUid[u.uid];
                const isSuspended = u.accountStatus === 'suspended';
                const rowIsAdmin = isAccountAdmin(u);
                const rowIsPrime = isAccountPrimeAdmin(u);
                const rowProtected = rowIsPrime && !isPrimeAdmin;
                const metrics = computeWalletMetrics(
                  u.uid,
                  transactions,
                  effectiveCommissions,
                  effectivePaymentRequests,
                  instantReferralTransfers
                );
                const memberName = prof?.displayName || u.email;
                const rowCoreLock = resolveProfileCoreLockState(prof, u);
                const rowLocked =
                  typeof optimisticCoreLock[u.uid] === 'boolean'
                    ? optimisticCoreLock[u.uid]
                    : rowCoreLock.isAnyLocked;

                return (
                  <div key={u.uid} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 flex-wrap">
                          <span className="truncate">{memberName}</span>
                          {!rowIsAdmin && u.verificationStatus === 'verified' && (
                            <BadgeCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                          {u.email}
                          {u.phone ? ` · ${u.phone}` : ''}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-bold capitalize shrink-0 ${
                          isSuspended
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {rowIsPrime ? 'Prime Admin' : rowIsAdmin ? 'Admin' : u.accountStatus}
                      </span>
                    </div>

                    {!rowIsAdmin && (
                      <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 p-2.5 text-xs">
                        <div>
                          <div className="text-[10px] text-slate-500">Plan</div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                            {prof?.subscriptionStatus === 'active'
                              ? prof.subscriptionPlanName || 'Pro'
                              : 'Free'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500">Wallet</div>
                          <div className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                            {formatINR(metrics.availableBalance)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500">KYC</div>
                          <div className="font-semibold capitalize text-slate-800 dark:text-slate-200 mt-0.5">
                            {u.verificationStatus}
                          </div>
                        </div>
                      </div>
                    )}

                    {rowProtected ? (
                      <div className="text-xs text-slate-400 inline-flex items-center gap-1">
                        <Lock className="w-3.5 h-3.5" />
                        Protected Prime Admin
                      </div>
                    ) : !rowIsAdmin ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openManageUser(u, undefined, 'overview')}
                          className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                        >
                          <Sliders className="w-3.5 h-3.5" />
                          Inspect 360°
                        </button>
                        {isPrimeAdmin && onToggleCoAdmin && u.email && u.uid !== currentAdminUid && (
                          <button
                            type="button"
                            disabled={Boolean(busyKeys[`coadmin:${u.uid}`])}
                            onClick={() =>
                              askConfirm({
                                title: `Make ${memberName} a Co-Admin?`,
                                description: `${memberName} (${u.email}) will get Co-Admin privileges across KYC approvals, users, jobs, and payments in Firebase & Google Sheets.`,
                                confirmLabel: 'Yes, Make Co-Admin',
                                onConfirm: () =>
                                  runBackgroundAction(
                                    `coadmin:${u.uid}`,
                                    `Promoting ${memberName} to Co-Admin`,
                                    () =>
                                      onToggleCoAdmin(
                                        {
                                          uid: u.uid,
                                          email: u.email,
                                          displayName: memberName,
                                          phone: u.phone,
                                          city: prof?.city || u.fullAddress,
                                        },
                                        true
                                      )
                                  ),
                              })
                            }
                            className="min-h-[40px] px-3 py-2 rounded-xl border border-indigo-300 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
                          >
                            <Shield className="w-3.5 h-3.5" />
                            Co-Admin
                          </button>
                        )}
                        {onToggleProfileCoreLock && (
                          <button
                            type="button"
                            disabled={Boolean(busyKeys[`corelock:${u.uid}`])}
                            onClick={() =>
                              askConfirm({
                                title: rowLocked
                                  ? `Unlock Name, Contact & Location for ${memberName}?`
                                  : `Lock Name, Contact & Location for ${memberName}?`,
                                description: rowLocked
                                  ? `Unlocks Legal Full Name, Contact Number, and Location/Address together so ${memberName} can update them once.`
                                  : `Locks Legal Full Name, Contact Number, and Location/Address together immediately.`,
                                confirmLabel: rowLocked ? 'Yes, Unlock All 3' : 'Yes, Lock All 3',
                                onConfirm: () => {
                                  const nextLocked = !rowLocked;
                                  setOptimisticCoreLock((prev) => ({ ...prev, [u.uid]: nextLocked }));
                                  runBackgroundAction(
                                    `corelock:${u.uid}`,
                                    nextLocked
                                      ? `Locking profile fields for ${memberName}`
                                      : `Unlocking profile fields for ${memberName}`,
                                    () => onToggleProfileCoreLock(u.uid, nextLocked),
                                    () =>
                                      setOptimisticCoreLock((prev) => {
                                        const next = { ...prev };
                                        delete next[u.uid];
                                        return next;
                                      })
                                  );
                                },
                              })
                            }
                            className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50 ${
                              rowLocked
                                ? 'border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                                : 'border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {rowLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                            {rowLocked ? 'Unlock' : 'Lock'}
                          </button>
                        )}
                        {onDeleteUser && u.uid !== currentAdminUid && (
                          <button
                            type="button"
                            disabled={Boolean(busyKeys[`del:${u.uid}`])}
                            onClick={() =>
                              askConfirm({
                                title: `Permanently Delete ${memberName}?`,
                                description: `This permanently deletes ${memberName}'s Google Sheet row, Jobs, Applications, Wallet Transactions, Referral Commissions, Instant Referrals, Downline links, Reviews, Notifications, and ALL Google Drive photos & KYC documents. This cannot be undone.`,
                                confirmLabel: 'Yes, Delete Everything',
                                destructive: true,
                                onConfirm: () => {
                                  setOptimisticDeletedUids((prev) => ({ ...prev, [u.uid]: true }));
                                  runBackgroundAction(
                                    `del:${u.uid}`,
                                    `Deleting ${memberName}`,
                                    () => onDeleteUser(u.uid),
                                    () =>
                                      setOptimisticDeletedUids((prev) => {
                                        const next = { ...prev };
                                        delete next[u.uid];
                                        return next;
                                      })
                                  );
                                },
                              })
                            }
                            className="min-h-[40px] px-3 py-2 rounded-xl border border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 text-red-600 dark:text-red-400 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        )}
                      </div>
                    ) : isPrimeAdmin && u.uid !== currentAdminUid ? (
                      <div className="flex flex-wrap items-center gap-2">
                        {onToggleCoAdmin && u.email && (
                          <button
                            type="button"
                            disabled={Boolean(busyKeys[`coadmin:${u.uid}`])}
                            onClick={() =>
                              askConfirm({
                                title: `Revoke Co-Admin access for ${memberName}?`,
                                description: `${memberName} will return to regular member permissions.`,
                                confirmLabel: 'Yes, Revoke Admin',
                                destructive: true,
                                onConfirm: () =>
                                  runBackgroundAction(
                                    `coadmin:${u.uid}`,
                                    `Revoking Co-Admin for ${memberName}`,
                                    () =>
                                      onToggleCoAdmin(
                                        {
                                          uid: u.uid,
                                          email: u.email,
                                          displayName: memberName,
                                          phone: u.phone,
                                          city: prof?.city || u.fullAddress,
                                        },
                                        false
                                      )
                                  ),
                              })
                            }
                            className="min-h-[40px] px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <Shield className="w-3.5 h-3.5" />
                            Revoke Admin
                          </button>
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50/70 dark:bg-slate-950/40">
                <tr>
                  <th className="px-5 py-3 font-medium">Member</th>
                  <th className="px-4 py-3 font-medium">Role &amp; Plan</th>
                  <th className="px-4 py-3 font-medium">Wallet Available</th>
                  <th className="px-4 py-3 font-medium">KYC Vault</th>
                  <th className="px-4 py-3 font-medium">Account</th>
                  <th className="px-5 py-3 font-medium text-right">Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredUsers.map((u) => {
                  const prof = profileByUid[u.uid];
                  const isSuspended = u.accountStatus === 'suspended';
                  const rowIsAdmin = isAccountAdmin(u);
                  const rowIsPrime = isAccountPrimeAdmin(u);
                  const rowProtected = rowIsPrime && !isPrimeAdmin;
                  const metrics = computeWalletMetrics(
                    u.uid,
                    transactions,
                    effectiveCommissions,
                    effectivePaymentRequests,
                    instantReferralTransfers
                  );
                  const memberName = prof?.displayName || u.email;
                  const kycKey = `kyc:${u.uid}`;
                  const suspKey = `susp:${u.uid}`;

                  return (
                    <tr key={u.uid} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="px-5 py-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 flex-wrap">
                          <span>{memberName}</span>
                          {rowIsPrime ? (
                            <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-400">
                              · Prime Super Admin
                            </span>
                          ) : rowIsAdmin ? (
                            <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                              · Platform Admin
                            </span>
                          ) : u.verificationStatus === 'verified' ? (
                            <BadgeCheck className="w-4 h-4 text-indigo-600" />
                          ) : null}
                        </div>
                        <div className="text-xs font-mono text-slate-500">
                          {u.email}
                          {u.phone ? ` · ${u.phone}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {rowIsAdmin ? (
                          <div>
                            <div className="font-semibold text-indigo-700 dark:text-indigo-400">
                              Platform Management
                            </div>
                            <div className="text-[11px] text-slate-400">
                              No Plan / No Pass Required
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="capitalize font-medium text-slate-800 dark:text-slate-200">
                              {u.role}
                            </div>
                            <div
                              className={`text-[11px] font-semibold ${
                                prof?.subscriptionStatus === 'active'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : prof?.subscriptionStatus === 'expired'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-slate-400'
                              }`}
                            >
                              {prof?.subscriptionStatus === 'active'
                                ? `Pro · ${prof.subscriptionPlanName || 'Active'}`
                                : prof?.subscriptionStatus === 'expired'
                                ? 'Pro Expired'
                                : 'Free Plan'}
                            </div>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                        {rowIsAdmin ? (
                          <span className="text-indigo-700 dark:text-indigo-400 font-sans font-semibold">
                            Shared Admin Treasury
                          </span>
                        ) : (
                          formatINR(metrics.availableBalance)
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs capitalize">
                        {rowIsAdmin ? (
                          <span className="text-slate-400">Not Required</span>
                        ) : (
                          <>
                            <div>{u.verificationStatus}</div>
                            <div className="text-[11px] font-mono text-slate-400 uppercase flex items-center gap-1.5 flex-wrap">
                              <span>{u.idType}</span>
                              <span>·</span>
                              <span className={u.hasPin ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                                {u.hasPin ? 'PIN ✓' : 'No PIN'}
                              </span>
                            </div>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs capitalize">
                        <span
                          className={
                            isSuspended
                              ? 'text-red-600 font-semibold'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }
                        >
                          {u.accountStatus}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right">
                        {rowProtected ? (
                          <span className="text-xs font-medium text-slate-400 inline-flex items-center gap-1">
                            <Lock className="w-3.5 h-3.5" />
                            Protected
                          </span>
                        ) : rowIsAdmin ? (
                          <div className="inline-flex items-center gap-2">
                            <span className="text-xs text-slate-400">
                              {u.uid === currentAdminUid ? 'Edit in Admin Profile' : 'Co-Admin'}
                            </span>
                            {isPrimeAdmin && onToggleCoAdmin && u.email && u.uid !== currentAdminUid && (
                              <button
                                type="button"
                                disabled={Boolean(busyKeys[`coadmin:${u.uid}`])}
                                onClick={() =>
                                  askConfirm({
                                    title: `Revoke Co-Admin access for ${memberName}?`,
                                    description: `${memberName} will return to regular member permissions.`,
                                    confirmLabel: 'Yes, Revoke Admin',
                                    destructive: true,
                                    onConfirm: () =>
                                      runBackgroundAction(
                                        `coadmin:${u.uid}`,
                                        `Revoking Co-Admin for ${memberName}`,
                                        () =>
                                          onToggleCoAdmin(
                                            {
                                              uid: u.uid,
                                              email: u.email,
                                              displayName: memberName,
                                              phone: u.phone,
                                              city: prof?.city || u.fullAddress,
                                            },
                                            false
                                          )
                                      ),
                                  })
                                }
                                className="min-h-[34px] px-2.5 py-1 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-50"
                              >
                                <Shield className="w-3 h-3" />
                                Revoke Admin
                              </button>
                            )}
                            {isPrimeAdmin && onDeleteUser && u.uid !== currentAdminUid && (
                              <button
                                type="button"
                                disabled={Boolean(busyKeys[`del:${u.uid}`])}
                                onClick={() =>
                                  askConfirm({
                                    title: `Permanently Delete Admin ${memberName}?`,
                                    description: `This removes ${memberName} from Admins, Users, Sessions, all related Google Sheet rows, referrals, and every Google Drive file owned by this account. This action cannot be undone.`,
                                    confirmLabel: 'Yes, Delete Permanently',
                                    destructive: true,
                                    onConfirm: () => {
                                      setOptimisticDeletedUids((prev) => ({ ...prev, [u.uid]: true }));
                                      runBackgroundAction(
                                        `del:${u.uid}`,
                                        `Deleting ${memberName}`,
                                        () => onDeleteUser(u.uid),
                                        () =>
                                          setOptimisticDeletedUids((prev) => {
                                            const next = { ...prev };
                                            delete next[u.uid];
                                            return next;
                                          })
                                      );
                                    },
                                  })
                                }
                                className="min-h-[34px] px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 hover:bg-red-600 hover:text-white hover:border-red-600 text-red-600 dark:text-red-400 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
                              >
                                <Trash2 className="w-3 h-3" />
                                Delete
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openManageUser(u, undefined, 'overview')}
                              className="bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <Sliders className="w-3.5 h-3.5" />
                              Inspect 360°
                            </button>
                            {isPrimeAdmin && onToggleCoAdmin && u.email && u.uid !== currentAdminUid && (
                              <button
                                type="button"
                                disabled={Boolean(busyKeys[`coadmin:${u.uid}`])}
                                onClick={() =>
                                  askConfirm({
                                    title: `Make ${memberName} a Co-Admin?`,
                                    description: `${memberName} (${u.email}) will receive Co-Admin access across KYC, Users, Jobs, and Payments.`,
                                    confirmLabel: 'Yes, Make Co-Admin',
                                    onConfirm: () =>
                                      runBackgroundAction(
                                        `coadmin:${u.uid}`,
                                        `Promoting ${memberName} to Co-Admin`,
                                        () =>
                                          onToggleCoAdmin(
                                            {
                                              uid: u.uid,
                                              email: u.email,
                                              displayName: memberName,
                                              phone: u.phone,
                                              city: prof?.city || u.fullAddress,
                                            },
                                            true
                                          )
                                      ),
                                  })
                                }
                                className="min-h-[34px] px-2.5 py-1 rounded-lg border border-indigo-300 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
                              >
                                <Shield className="w-3 h-3" />
                                Make Co-Admin
                              </button>
                            )}
                            {onToggleProfileCoreLock && (() => {
                              const rowCoreLock = resolveProfileCoreLockState(prof, u);
                              const rowLocked =
                                typeof optimisticCoreLock[u.uid] === 'boolean'
                                  ? optimisticCoreLock[u.uid]
                                  : rowCoreLock.isAnyLocked;
                              const lockKey = `corelock:${u.uid}`;
                              return (
                                <button
                                  type="button"
                                  disabled={Boolean(busyKeys[lockKey])}
                                  title={
                                    rowLocked
                                      ? 'Unlock Legal Full Name, Contact & Location together'
                                      : 'Lock Legal Full Name, Contact & Location together'
                                  }
                                  onClick={() =>
                                    askConfirm({
                                      title: rowLocked
                                        ? `Unlock Name, Contact & Location for ${memberName}?`
                                        : `Lock Name, Contact & Location for ${memberName}?`,
                                      description: rowLocked
                                        ? `Unlocks Legal Full Name, Contact Number, and Location/Address together so ${memberName} can update them once.`
                                        : `Locks Legal Full Name, Contact Number, and Location/Address together immediately.`,
                                      confirmLabel: rowLocked ? 'Yes, Unlock All 3' : 'Yes, Lock All 3',
                                      onConfirm: () => {
                                        const nextLocked = !rowLocked;
                                        setOptimisticCoreLock((prev) => ({
                                          ...prev,
                                          [u.uid]: nextLocked,
                                        }));
                                        runBackgroundAction(
                                          lockKey,
                                          nextLocked
                                            ? `Locking profile fields for ${memberName}`
                                            : `Unlocking profile fields for ${memberName}`,
                                          () => onToggleProfileCoreLock(u.uid, nextLocked),
                                          () =>
                                            setOptimisticCoreLock((prev) => {
                                              const next = { ...prev };
                                              delete next[u.uid];
                                              return next;
                                            })
                                        );
                                      },
                                    })
                                  }
                                  className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50 ${
                                    rowLocked
                                      ? 'border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                                      : 'border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                                  }`}
                                >
                                  {rowLocked ? (
                                    <Unlock className="w-3 h-3" />
                                  ) : (
                                    <Lock className="w-3 h-3" />
                                  )}
                                  {rowLocked ? 'Unlock Info' : 'Lock Info'}
                                </button>
                              );
                            })()}
                            {u.verificationStatus !== 'verified' && (
                              <button
                                type="button"
                                disabled={Boolean(busyKeys[kycKey])}
                                onClick={() =>
                                  askConfirm({
                                    title: `Verify KYC for ${memberName}?`,
                                    description: `Confirm approving registration KYC for ${memberName}.`,
                                    confirmLabel: 'Yes, Verify KYC',
                                    onConfirm: () => {
                                      setOptimisticKyc((prev) => ({ ...prev, [u.uid]: 'verified' }));
                                      runBackgroundAction(
                                        kycKey,
                                        `Verifying KYC for ${memberName}`,
                                        () => onApproveVerification(u.uid),
                                        () =>
                                          setOptimisticKyc((prev) => {
                                            const next = { ...prev };
                                            delete next[u.uid];
                                            return next;
                                          })
                                      );
                                    },
                                  })
                                }
                                className="min-h-[34px] px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800 text-xs font-medium text-indigo-700 dark:text-indigo-300 disabled:opacity-50"
                              >
                                Verify
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={Boolean(busyKeys[suspKey])}
                              onClick={() =>
                                askConfirm({
                                  title: isSuspended
                                    ? `Restore Account for ${memberName}?`
                                    : `Suspend Account for ${memberName}?`,
                                  description: isSuspended
                                    ? `Restoring reactivates login and marketplace actions for ${memberName}.`
                                    : `Suspending restricts ${memberName} from posting or applying for work.`,
                                  confirmLabel: isSuspended
                                    ? 'Yes, Restore Account'
                                    : 'Yes, Suspend Account',
                                  destructive: !isSuspended,
                                  onConfirm: () => {
                                    setOptimisticSuspended((prev) => ({
                                      ...prev,
                                      [u.uid]: !isSuspended,
                                    }));
                                    runBackgroundAction(
                                      suspKey,
                                      `${isSuspended ? 'Restoring' : 'Suspending'} ${memberName}`,
                                      () => onToggleSuspend(u.uid, !isSuspended),
                                      () =>
                                        setOptimisticSuspended((prev) => {
                                          const next = { ...prev };
                                          delete next[u.uid];
                                          return next;
                                        })
                                    );
                                  },
                                })
                              }
                              className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1 disabled:opacity-50 ${
                                isSuspended
                                  ? 'border-emerald-300 text-emerald-700 dark:text-emerald-400'
                                  : 'border-red-200 dark:border-red-900 text-red-600 dark:text-red-400'
                              }`}
                            >
                              <Ban className="w-3 h-3" />
                              {isSuspended ? 'Restore' : 'Suspend'}
                            </button>
                            {onDeleteUser && u.uid !== currentAdminUid && (
                              <button
                                type="button"
                                disabled={Boolean(busyKeys[`del:${u.uid}`])}
                                onClick={() =>
                                  askConfirm({
                                    title: `Permanently Delete ${memberName}?`,
                                    description: `This permanently deletes ${memberName}'s Google Sheet row, Jobs, Applications, Wallet Transactions, Referral Commissions, Instant Referrals, Downline links, Reviews, Notifications, and ALL Google Drive photos & KYC documents. This cannot be undone.`,
                                    confirmLabel: 'Yes, Delete Everything',
                                    destructive: true,
                                    onConfirm: () => {
                                      setOptimisticDeletedUids((prev) => ({ ...prev, [u.uid]: true }));
                                      runBackgroundAction(
                                        `del:${u.uid}`,
                                        `Deleting ${memberName}`,
                                        () => onDeleteUser(u.uid),
                                        () =>
                                          setOptimisticDeletedUids((prev) => {
                                            const next = { ...prev };
                                            delete next[u.uid];
                                            return next;
                                          })
                                      );
                                    },
                                  })
                                }
                                className="min-h-[34px] px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 hover:bg-red-600 hover:text-white hover:border-red-600 text-red-600 dark:text-red-400 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
                              >
                                <Trash2 className="w-3 h-3" />
                                Delete
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
       * TAB 7: JOB MODERATION (NON-BLOCKING — MOBILE CARDS + DESKTOP TABLE)
       * ===================================================================== */}
      {tab === 'jobs' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {/* Mobile Job Cards */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {effectiveJobs.map((job) => {
              const jobKey = `job:${job.id}`;
              const isRowSyncing = Boolean(busyKeys[jobKey]);
              const st = resolveJobStatusStyle({
                jobStatus: job.status,
                escrowStatus: job.escrowStatus,
              });
              return (
                <div key={job.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {job.title}
                      </div>
                      <div className="text-xs text-slate-500 truncate mt-0.5">
                        {job.shopName} · {job.city}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatJobWage(job).full}
                      </div>
                      <div className={`text-[11px] font-semibold ${st.textClass}`}>{st.label}</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 capitalize">Escrow: {job.escrowStatus}</span>
                    <div className="flex items-center gap-2">
                      {job.status === 'paused' ? (
                        <button
                          type="button"
                          disabled={isRowSyncing}
                          onClick={() =>
                            askConfirm({
                              title: `Reopen "${job.title}"?`,
                              description: `Make "${job.title}" (${job.shopName}) public and open for applications again?`,
                              confirmLabel: 'Yes, Reopen Job',
                              onConfirm: () => {
                                setOptimisticJobs((prev) => ({ ...prev, [job.id]: 'open' }));
                                runBackgroundAction(
                                  jobKey,
                                  `Reopening ${job.title}`,
                                  () => onModerateJob(job.id, 'reopen'),
                                  () =>
                                    setOptimisticJobs((prev) => {
                                      const next = { ...prev };
                                      delete next[job.id];
                                      return next;
                                    })
                                );
                              },
                            })
                          }
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400 font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <PlayCircle className="w-3.5 h-3.5" />
                          Reopen
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isRowSyncing}
                          onClick={() =>
                            askConfirm({
                              title: `Pause "${job.title}"?`,
                              description: `Temporarily pause "${job.title}" (${job.shopName}) and hide it from public Explore?`,
                              confirmLabel: 'Yes, Pause Job',
                              onConfirm: () => {
                                setOptimisticJobs((prev) => ({ ...prev, [job.id]: 'paused' }));
                                runBackgroundAction(
                                  jobKey,
                                  `Pausing ${job.title}`,
                                  () => onModerateJob(job.id, 'pause'),
                                  () =>
                                    setOptimisticJobs((prev) => {
                                      const next = { ...prev };
                                      delete next[job.id];
                                      return next;
                                    })
                                );
                              },
                            })
                          }
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-400 font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <PauseCircle className="w-3.5 h-3.5" />
                          Pause
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isRowSyncing}
                        onClick={() =>
                          askConfirm({
                            title: `Delete "${job.title}" Permanently?`,
                            description: `Remove "${job.title}" (${job.shopName}) from the marketplace? This action cannot be undone.`,
                            confirmLabel: 'Yes, Delete Job',
                            destructive: true,
                            onConfirm: () => {
                              setOptimisticJobs((prev) => ({ ...prev, [job.id]: 'deleted' }));
                              runBackgroundAction(
                                jobKey,
                                `Deleting ${job.title}`,
                                () => onModerateJob(job.id, 'delete'),
                                () =>
                                  setOptimisticJobs((prev) => {
                                    const next = { ...prev };
                                    delete next[job.id];
                                    return next;
                                  })
                              );
                            },
                          })
                        }
                        className="min-h-[38px] px-3 py-1.5 rounded-xl border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50/70 dark:bg-slate-950/40">
              <tr>
                <th className="px-5 py-3 font-medium">Job &amp; Shop</th>
                <th className="px-4 py-3 font-medium">Location</th>
                <th className="px-4 py-3 font-medium">Pay</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {effectiveJobs.map((job) => {
                const jobKey = `job:${job.id}`;
                const isRowSyncing = Boolean(busyKeys[jobKey]);
                return (
                  <tr key={job.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="px-5 py-3">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{job.title}</div>
                      <div className="text-xs text-slate-500">{job.shopName}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">{job.city}</td>
                    <td className="px-4 py-3 text-xs font-mono font-semibold tabular-nums whitespace-nowrap">
                      {formatJobWage(job).full}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {(() => {
                        const st = resolveJobStatusStyle({
                          jobStatus: job.status,
                          escrowStatus: job.escrowStatus,
                        });
                        return (
                          <div className="space-y-0.5">
                            <div className={`font-semibold ${st.textClass}`}>{st.label}</div>
                            <div className="text-[11px] text-slate-500 capitalize">
                              Escrow: {job.escrowStatus}
                            </div>
                          </div>
                        );
                      })()}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {job.status === 'paused' ? (
                          <button
                            type="button"
                            disabled={isRowSyncing}
                            onClick={() =>
                              askConfirm({
                                title: `Reopen "${job.title}"?`,
                                description: `Make "${job.title}" (${job.shopName}) public and open for applications again?`,
                                confirmLabel: 'Yes, Reopen Job',
                                onConfirm: () => {
                                  setOptimisticJobs((prev) => ({ ...prev, [job.id]: 'open' }));
                                  runBackgroundAction(
                                    jobKey,
                                    `Reopening ${job.title}`,
                                    () => onModerateJob(job.id, 'reopen'),
                                    () =>
                                      setOptimisticJobs((prev) => {
                                        const next = { ...prev };
                                        delete next[job.id];
                                        return next;
                                      })
                                  );
                                },
                              })
                            }
                            className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 disabled:opacity-50"
                            title="Reopen Job"
                          >
                            <PlayCircle className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isRowSyncing}
                            onClick={() =>
                              askConfirm({
                                title: `Pause "${job.title}"?`,
                                description: `Temporarily pause "${job.title}" (${job.shopName}) and hide it from public Explore?`,
                                confirmLabel: 'Yes, Pause Job',
                                onConfirm: () => {
                                  setOptimisticJobs((prev) => ({ ...prev, [job.id]: 'paused' }));
                                  runBackgroundAction(
                                    jobKey,
                                    `Pausing ${job.title}`,
                                    () => onModerateJob(job.id, 'pause'),
                                    () =>
                                      setOptimisticJobs((prev) => {
                                        const next = { ...prev };
                                        delete next[job.id];
                                        return next;
                                      })
                                  );
                                },
                              })
                            }
                            className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30 disabled:opacity-50"
                            title="Pause Job"
                          >
                            <PauseCircle className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isRowSyncing}
                          onClick={() =>
                            askConfirm({
                              title: `Delete "${job.title}" Permanently?`,
                              description: `Remove "${job.title}" (${job.shopName}) from the marketplace? This action cannot be undone.`,
                              confirmLabel: 'Yes, Delete Job',
                              destructive: true,
                              onConfirm: () => {
                                setOptimisticJobs((prev) => ({ ...prev, [job.id]: 'deleted' }));
                                runBackgroundAction(
                                  jobKey,
                                  `Deleting ${job.title}`,
                                  () => onModerateJob(job.id, 'delete'),
                                  () =>
                                    setOptimisticJobs((prev) => {
                                      const next = { ...prev };
                                      delete next[job.id];
                                      return next;
                                    })
                                );
                              },
                            })
                          }
                          className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50"
                          title="Remove Job"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* =====================================================================
       * TAB 8: ESCROW & DISPUTES (NON-BLOCKING)
       * ===================================================================== */}
      {tab === 'disputes' && (
        <div className="space-y-4">
          {disputedJobs.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
              No active escrow disputes right now.
            </div>
          ) : (
            disputedJobs.map((job) => {
              const dKey = `dispute:${job.id}`;
              const isRowSyncing = Boolean(busyKeys[dKey]);
              return (
                <div
                  key={job.id}
                  className="rounded-xl border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="text-xs font-semibold text-red-600 flex items-center gap-1.5">
                      <Scale className="w-4 h-4" />
                      Escrow Dispute · {formatINR(job.payAmount)}
                    </div>
                    <div className="font-display text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {job.title} ({job.shopName})
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      Reason: {job.disputeReason || 'Dispute raised on active shift.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isRowSyncing}
                      onClick={() =>
                        askConfirm({
                          title: `Release ${formatINR(job.payAmount)} Escrow to Worker?`,
                          description: `Confirm settling dispute for "${job.title}" in favor of ${job.assignedWorkerName || 'the assigned worker'} and releasing escrow payout to their Wallet.`,
                          confirmLabel: 'Yes, Release to Worker',
                          onConfirm: () => {
                            setOptimisticDisputesResolved((prev) => ({ ...prev, [job.id]: true }));
                            runBackgroundAction(
                              dKey,
                              `Releasing escrow for ${job.title}`,
                              () => onResolveDispute(job, 'release_worker'),
                              () =>
                                setOptimisticDisputesResolved((prev) => {
                                  const next = { ...prev };
                                  delete next[job.id];
                                  return next;
                                })
                            );
                          },
                        })
                      }
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold"
                    >
                      Release to Worker
                    </button>
                    <button
                      type="button"
                      disabled={isRowSyncing}
                      onClick={() =>
                        askConfirm({
                          title: `Refund ${formatINR(job.payAmount)} Escrow to Employer?`,
                          description: `Confirm cancelling shift and refunding locked escrow for "${job.title}" back to ${job.shopName}.`,
                          confirmLabel: 'Yes, Refund Employer',
                          destructive: true,
                          onConfirm: () => {
                            setOptimisticDisputesResolved((prev) => ({ ...prev, [job.id]: true }));
                            runBackgroundAction(
                              dKey,
                              `Refunding escrow for ${job.title}`,
                              () => onResolveDispute(job, 'refund_employer'),
                              () =>
                                setOptimisticDisputesResolved((prev) => {
                                  const next = { ...prev };
                                  delete next[job.id];
                                  return next;
                                })
                            );
                          },
                        })
                      }
                      className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-50 text-xs font-semibold"
                    >
                      Refund Employer
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* =====================================================================
       * TAB 9: API KEYS & LIVE CONFIG STUDIO
       * ===================================================================== */}
      {tab === 'config' && (
        <ApiKeysConfigPanel
          isAdmin={isAdmin}
          appsScriptConnected={appsScriptConnected}
          hasEnvMapsKey={hasEnvMapsKey}
          publicConfig={publicConfig}
          onConfigUpdated={onConfigUpdated}
          onNotify={onNotify}
          activeMapsKeyIndex={activeMapsKeyIndex}
          onShiftMapsKey={onShiftMapsKey}
        />
      )}

      {/* =====================================================================
       * 360-DEGREE SLIDE-OVER MEMBER INSPECTOR DRAWER
       * ===================================================================== */}
      <AdminMemberInspectorDrawer
        user={inspectedUser}
        profile={inspectedProfile}
        referrerProfile={inspectedReferrer}
        initialTab={inspectedMember?.tab || 'overview'}
        initialWalletAction={inspectedMember?.walletAction || 'payout'}
        initialWalletAmount={inspectedMember?.walletAmount || 100}
        isPrimeAdmin={isPrimeAdmin}
        currentAdminUid={currentAdminUid}
        transactions={transactions}
        paymentRequests={effectivePaymentRequests}
        referralCommissions={effectiveCommissions}
        instantReferralTransfers={instantReferralTransfers}
        driveFiles={driveFiles}
        commerceConfig={commerceConfig}
        busyKeys={busyKeys}
        optimisticQuals={optimisticQuals}
        onClose={() => setInspectedMember(null)}
        onOpenLightbox={openLightbox}
        onAskConfirm={askConfirm}
        onRunBackground={runBackgroundAction}
        onSetOptimisticKyc={(targetUid, status) =>
          setOptimisticKyc((prev) => {
            const next = { ...prev };
            if (status === null) delete next[targetUid];
            else next[targetUid] = status;
            return next;
          })
        }
        onSetOptimisticQual={(rowKey, status) =>
          setOptimisticQuals((prev) => {
            const next = { ...prev };
            if (status === null) delete next[rowKey];
            else next[rowKey] = status;
            return next;
          })
        }
        onSetOptimisticPayment={(reqId, status) =>
          setOptimisticPayments((prev) => {
            const next = { ...prev };
            if (status === null) delete next[reqId];
            else next[reqId] = status;
            return next;
          })
        }
        onSetOptimisticSuspended={(targetUid, suspended) =>
          setOptimisticSuspended((prev) => {
            const next = { ...prev };
            if (suspended === null) delete next[targetUid];
            else next[targetUid] = suspended;
            return next;
          })
        }
        optimisticCoreLock={optimisticCoreLock}
        onSetOptimisticCoreLock={(targetUid, locked) =>
          setOptimisticCoreLock((prev) => {
            const next = { ...prev };
            if (locked === null) delete next[targetUid];
            else next[targetUid] = locked;
            return next;
          })
        }
        onApproveVerification={onApproveVerification}
        onRejectVerification={onRejectVerification}
        onReviewQualification={onReviewQualification}
        onReviewPaymentRequest={onReviewPaymentRequest}
        onAdjustUserWallet={onAdjustUserWallet}
        onUpdateUserMembership={onUpdateUserMembership}
        onToggleSuspend={onToggleSuspend}
        onToggleProfileCoreLock={onToggleProfileCoreLock}
        onDeleteUser={
          onDeleteUser
            ? async (targetUid) => {
                setOptimisticDeletedUids((prev) => ({ ...prev, [targetUid]: true }));
                try {
                  await onDeleteUser(targetUid);
                } catch (err) {
                  setOptimisticDeletedUids((prev) => {
                    const next = { ...prev };
                    delete next[targetUid];
                    return next;
                  });
                  throw err;
                }
              }
            : undefined
        }
        onNotify={onNotify}
      />

      {/* =====================================================================
       * FULL-RESOLUTION DOCUMENT & RECEIPT LIGHTBOX (ZOOM + ROTATE + OPEN)
       * ===================================================================== */}
      {receiptPreview && (
        <OverlayPortal>
          <div
            onClick={() => setReceiptPreview(null)}
            className={`fixed inset-0 ${OVERLAY_Z.lightbox} bg-slate-950/92 backdrop-blur-xs flex flex-col items-center justify-between p-4`}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl flex items-center justify-between gap-3 text-white pb-2"
            >
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold truncate">{receiptPreview.title}</div>
                {receiptPreview.subtitle && (
                  <div className="text-[11px] font-mono text-slate-300 truncate">
                    {receiptPreview.subtitle}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setLightboxZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                  className="min-w-[36px] min-h-[36px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"
                  title="Zoom out"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono tabular-nums px-1.5">
                  {Math.round(lightboxZoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setLightboxZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                  className="min-w-[36px] min-h-[36px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"
                  title="Zoom in"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxRotate((r) => (r + 90) % 360)}
                  className="min-w-[36px] min-h-[36px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"
                  title="Rotate 90 degrees"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
                {isSafeHttpUrl(receiptPreview.url) && (
                  <a
                    href={receiptPreview.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-w-[36px] min-h-[36px] px-2.5 rounded-xl bg-white/10 hover:bg-white/20 flex items-center gap-1 text-xs font-semibold"
                    title="Open original file in new tab"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Open</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setReceiptPreview(null)}
                  className="min-w-[36px] min-h-[36px] rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center"
                  aria-label="Close document preview"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div
              onClick={(e) => e.stopPropagation()}
              className="flex-1 w-full flex items-center justify-center overflow-auto"
            >
              <img loading="lazy" decoding="async"
                src={receiptPreview.url}
                alt={receiptPreview.title}
                referrerPolicy="no-referrer"
                style={{
                  transform: `scale(${lightboxZoom}) rotate(${lightboxRotate}deg)`,
                  transition: 'transform 160ms ease',
                }}
                className="max-h-[78vh] max-w-full rounded-xl object-contain shadow-2xl"
               
              />
            </div>
          </div>
        </OverlayPortal>
      )}

      {/* Hyper Reset Pre-Launch Confirmation Modal — Requires typed RESET */}
      {hyperResetModalOpen && (
        <OverlayPortal>
          <div
            className={`fixed inset-0 ${OVERLAY_Z.workspaceConfirm} bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4`}
            onClick={() => {
              if (!hyperResetBusy) setHyperResetModalOpen(false);
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
            >
              <div className="p-4 sm:p-5 border-b border-rose-100 dark:border-rose-900/50 bg-rose-50/80 dark:bg-rose-950/40 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                    <Flame className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-rose-950 dark:text-rose-100">
                      Confirm Pre-Launch Hyper Reset
                    </h3>
                    <p className="text-[11px] text-rose-800/80 dark:text-rose-300/80 mt-0.5">
                      Irreversible test-data wipe before public launch
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={hyperResetBusy}
                  onClick={() => setHyperResetModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-100 dark:hover:bg-rose-900/50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5 space-y-3 text-xs">
                <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 p-3 space-y-1 text-rose-900 dark:text-rose-200">
                  <div className="font-bold">Will Delete Everything Across Firebase, RTDB, Sheets &amp; Drive:</div>
                  <div>• All non-admin user profiles, KYC docs &amp; uploaded Drive photos</div>
                  <div>• All jobs, applications, chats, notifications, OTPs &amp; reviews</div>
                  <div>• All test transactions, UPI payment requests &amp; payouts</div>
                </div>

                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-3 space-y-1 text-emerald-900 dark:text-emerald-200">
                  <div className="font-bold">Will Keep Strictly Untouched:</div>
                  <div>• Admin &amp; Co-Admin accounts + access registry</div>
                  <div>• API Keys, Apps Script config, theme styles &amp; fee settings</div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    Type <span className="font-mono text-rose-600 dark:text-rose-400">RESET</span> to confirm:
                  </label>
                  <input
                    type="text"
                    value={hyperResetConfirmText}
                    onChange={(e) => setHyperResetConfirmText(e.target.value)}
                    placeholder="Type RESET here"
                    disabled={hyperResetBusy}
                    autoFocus
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              </div>

              <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50/60 dark:bg-slate-950/40">
                <button
                  type="button"
                  disabled={hyperResetBusy}
                  onClick={() => setHyperResetModalOpen(false)}
                  className="min-h-[38px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    hyperResetBusy ||
                    !onHyperResetPlatform ||
                    hyperResetConfirmText.trim().toUpperCase() !== 'RESET'
                  }
                  onClick={async () => {
                    if (!onHyperResetPlatform) return;
                    setHyperResetBusy(true);
                    try {
                      const res = await onHyperResetPlatform();
                      if (res) setLastHyperResetResult(res);
                      setHyperResetModalOpen(false);
                      setHyperResetConfirmText('');
                      await onRefreshStorageBreakdown?.();
                    } finally {
                      setHyperResetBusy(false);
                    }
                  }}
                  className="min-h-[38px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  {hyperResetBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Flame className="w-3.5 h-3.5" />
                  )}
                  <span>{hyperResetBusy ? 'Wiping Platform...' : 'Confirm Hyper Reset'}</span>
                </button>
              </div>
            </div>
          </div>
        </OverlayPortal>
      )}

      {/* Universal Admin Confirmation Dialog — NEVER globally locked by background actions */}
      <WorkspaceConfirmModal
        request={pendingConfirm}
        busy={false}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => {
          const fn = pendingConfirm?.onConfirm;
          setPendingConfirm(null);
          if (fn) void fn();
        }}
      />
    </div>
  );
};
