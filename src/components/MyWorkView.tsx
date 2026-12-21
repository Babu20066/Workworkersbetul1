import React, { useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Clock,
  Columns2,
  History,
  Image as ImageIcon,
  KeyRound,
  Lock,
  MapPin,
  MessageCircle,
  MessageSquare,
  Navigation,
  PauseCircle,
  Pencil,
  Phone,
  PlayCircle,
  QrCode,
  Receipt,
  ScanLine,
  ShieldCheck,
  Star,
  Trash2,
  Undo2,
  UserCheck,
} from 'lucide-react';
import type {
  Application,
  Job,
  JobDraft,
  LanguageCode,
  PublicProfile,
  Review,
  Transaction,
  UserRole,
} from '../types';
import { formatINR, formatJobWage, getNativeDirectionsUrl, type Coordinates } from '../utils/geo';
import { isAdminProfile } from '../utils/commerceAndProfile';
import {
  filterEmployerJobs,
  getEmployerJobCounts,
  sortEmployerJobs,
  type EmployerJobsFilter,
} from '../utils/employerJobsSort';
import {
  computeTrustTier,
  resolveEmployerPayoutPin,
  resolveShiftCheckInPin,
  sortApplicationsWithVerifiedPriority,
} from '../utils/marketplaceTrust';
import { resolveJobEditPolicy } from '../utils/jobEditPolicy';
import { ThemeStageBanner } from './ThemeStageBanner';
import { buildPhoneActionLinks } from '../utils/mediaAndAudio';
import { ApplicantCompareModal } from './ApplicantCompareModal';
import { JobProgressStepper } from './JobProgressStepper';
import { JobStatusBanner, resolveJobStatusStyle } from './JobStatusBanner';
import { JobVerificationModal } from './JobVerificationModal';

interface MyWorkViewProps {
  uid: string | null;
  language?: LanguageCode;
  userCoords?: Coordinates | null;
  activeTab?: 'hiring' | 'shifts';
  onTabChange?: (tab: 'hiring' | 'shifts') => void;
  jobs: Job[];
  applications: Application[];
  transactions: Transaction[];
  reviews: Review[];
  profiles: PublicProfile[];
  availableBalance: number;
  enableJobFees?: boolean;
  offlineDrafts: JobDraft[];
  onRequireAuth: () => void;
  onConfirmHire: (job: Job, app: Application) => Promise<void>;
  onCompleteRelease: (job: Job, app?: Application) => Promise<void>;
  onRaiseDispute: (job: Job, reason: string) => Promise<void>;
  onOpenRating: (target: {
    jobId: string;
    jobTitle: string;
    targetUid: string;
    targetName: string;
  }) => void;
  onOpenProfileHistory: (uid: string, name?: string, authorizedPhone?: string | null) => void;
  onOpenPostFromDraft: (draft: JobDraft) => void;
  onDeleteDraft: (savedAt: string) => void;
  onOpenTopUp: () => void;
  onEditJob: (job: Job) => void;
  onToggleJobStatus: (job: Job, next: 'open' | 'paused') => Promise<void>;
  onDeleteJob: (job: Job) => Promise<void>;
  onWithdrawApplication: (app: Application) => Promise<void>;
  onVerifyCheckIn?: (
    job: Job,
    payload: { enteredPin?: string; scannedQr?: string }
  ) => Promise<void>;
  onVerifyEmployerPayout?: (
    job: Job,
    payload: { enteredPin?: string; scannedQr?: string }
  ) => Promise<void>;
  onNotify?: (msg: string) => void;
  pinnedWorkerIds?: ReadonlySet<string>;
  onTogglePinWorker?: (worker: {
    uid: string;
    displayName: string;
    role?: UserRole;
  }) => Promise<void>;
  onOpenReceipt?: (job: Job) => void;
  onOpenJobMessage?: (target: {
    jobId: string;
    jobTitle: string;
    recipientUid: string;
    recipientName: string;
  }) => void;
  onOpenPostJob?: () => void;
  onNavigateExplore?: () => void;
  onNavigateNetwork?: () => void;
  onRequestConfirm?: (opts: {
    title: string;
    message: string;
    confirmLabel?: string;
    tone?: 'danger' | 'brand' | 'warning';
    onConfirm: () => Promise<void> | void;
  }) => void;
}

function formatReviewDate(iso?: string): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  return new Date(ts).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

const StarStrip: React.FC<{ value: number }> = ({ value }) => (
  <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((s) => (
      <Star
        key={s}
        className={`w-3.5 h-3.5 ${
          s <= value ? 'text-amber-500 fill-amber-500' : 'text-slate-300 dark:text-slate-700'
        }`}
      />
    ))}
    <span className="ml-1 text-xs font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
      {value.toFixed(1)}
    </span>
  </span>
);

const MutualReviewSummaryCard: React.FC<{
  job: Job;
  myReview?: Review;
  partnerReview?: Review;
  partnerLabel: string;
  partnerName: string;
  onOpenPartnerHistory?: () => void;
}> = ({ job, myReview, partnerReview, partnerLabel, partnerName, onOpenPartnerHistory }) => (
  <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
    {/* Completed Shift Details */}
    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Completed Shift Details
        </span>
        {onOpenPartnerHistory && (
          <button
            type="button"
            onClick={onOpenPartnerHistory}
            className="text-[11px] font-semibold brand-text hover:underline inline-flex items-center gap-1"
          >
            <History className="w-3 h-3" />
            Full {partnerLabel} History
          </button>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1.5 text-xs text-slate-700 dark:text-slate-300">
        <div className="flex items-center gap-1.5 min-w-0">
          <Briefcase className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate">
            Shop: <strong className="text-slate-900 dark:text-slate-100">{job.shopName}</strong>
          </span>
        </div>
        <div className="flex items-center gap-1.5 min-w-0">
          <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate">
            {partnerLabel}:{' '}
            <strong className="text-slate-900 dark:text-slate-100">{partnerName}</strong>
          </span>
        </div>
        <div className="flex items-center gap-1.5 min-w-0">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span className="font-mono tabular-nums truncate">
            Paid:{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {typeof job.finalTotalPaid === 'number'
                ? formatINR(job.finalTotalPaid)
                : formatJobWage(job).full}
            </strong>
            {job.finalAdjustmentAmount
              ? ` (${job.finalAdjustmentAmount > 0 ? '+' : '-'}${formatINR(Math.abs(job.finalAdjustmentAmount))} adj)`
              : ''}{' '}
            · {job.escrowStatus}
          </span>
        </div>
        <div className="flex items-center gap-1.5 min-w-0">
          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate">Shift: {job.shiftTime || 'Standard Shift'}</span>
        </div>
        <div className="flex items-center gap-1.5 min-w-0 sm:col-span-2">
          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate">
            {job.address}
            {job.landmark ? ` (${job.landmark})` : ''}, {job.city}
          </span>
        </div>
      </div>
    </div>

    {/* Mutual Side-by-Side Reviews */}
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-3 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Your Review for {partnerName}
          </span>
          {myReview ? (
            <StarStrip value={myReview.rating} />
          ) : (
            <span className="text-[11px] text-slate-400">Not submitted yet</span>
          )}
        </div>
        {myReview ? (
          <>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
              {myReview.comment}
            </p>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 pt-0.5">
              {myReview.tags && myReview.tags.length > 0 && (
                <span>{myReview.tags.join(' · ')}</span>
              )}
              {myReview.createdAt && (
                <>
                  {myReview.tags && myReview.tags.length > 0 && <span aria-hidden="true">·</span>}
                  <span>{formatReviewDate(myReview.createdAt)}</span>
                </>
              )}
            </div>
          </>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Submit your one-time rating and description using the Rate button above.
          </p>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-3 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            {partnerName}&apos;s Review of You
          </span>
          {partnerReview ? (
            <StarStrip value={partnerReview.rating} />
          ) : (
            <span className="text-[11px] text-slate-400">Pending</span>
          )}
        </div>
        {partnerReview ? (
          <>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
              {partnerReview.comment}
            </p>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 pt-0.5">
              <span>By {partnerReview.reviewerName}</span>
              {partnerReview.tags && partnerReview.tags.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{partnerReview.tags.join(' · ')}</span>
                </>
              )}
              {partnerReview.createdAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatReviewDate(partnerReview.createdAt)}</span>
                </>
              )}
            </div>
          </>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Waiting for {partnerName} to submit their rating and feedback.
          </p>
        )}
      </div>
    </div>
  </div>
);

export const MyWorkView: React.FC<MyWorkViewProps> = ({
  uid,
  language = 'en',
  userCoords = null,
  activeTab,
  onTabChange,
  jobs,
  applications,
  reviews,
  profiles,
  availableBalance,
  enableJobFees = true,
  offlineDrafts,
  onRequireAuth,
  onConfirmHire,
  onCompleteRelease,
  onRaiseDispute,
  onOpenRating,
  onOpenProfileHistory,
  onOpenPostFromDraft,
  onDeleteDraft,
  onOpenTopUp,
  onEditJob,
  onToggleJobStatus,
  onDeleteJob,
  onWithdrawApplication,
  onVerifyCheckIn,
  onVerifyEmployerPayout,
  onNotify,
  pinnedWorkerIds,
  onTogglePinWorker,
  onOpenReceipt,
  onOpenJobMessage,
  onOpenPostJob,
  onNavigateExplore,
  onNavigateNetwork,
  onRequestConfirm,
}) => {
  const isHi = language === 'hi';
  const [internalTab, setInternalTab] = useState<'hiring' | 'shifts'>('hiring');
  const tab = activeTab ?? internalTab;
  const setTab = (next: 'hiring' | 'shifts') => {
    setInternalTab(next);
    onTabChange?.(next);
  };
  const [busyId, setBusyId] = useState<string | null>(null);
  const [hiringFilter, setHiringFilter] = useState<EmployerJobsFilter>('all');
  const [disputeJobId, setDisputeJobId] = useState<string | null>(null);
  const [disputeText, setDisputeText] = useState('');
  const [compareJobId, setCompareJobId] = useState<string | null>(null);
  const [pinInputs, setPinInputs] = useState<Record<string, string>>({});
  const [pinErrors, setPinErrors] = useState<Record<string, string>>({});
  const [verifyModal, setVerifyModal] = useState<{
    job: Job;
    mode: 'show_pass' | 'verify_scan';
    phase: 'CHK' | 'PAY';
  } | null>(null);

  if (!uid) {
    const isHiringMode = tab === 'hiring';
    const openWorkerCount = profiles.filter(
      (p) => !isAdminProfile(p) && p.accountStatus !== 'suspended'
    ).length;
    const liveOpenJobsCount = jobs.filter((j) => j.status === 'open').length;

    return (
      <div className="space-y-5">
        <ThemeStageBanner
          variant="my_work"
          icon={<Briefcase className="w-4 h-4 text-sky-300 shrink-0" />}
          title={isHiringMode ? 'Employer Hiring Dashboard' : 'Worker Shifts Dashboard'}
          subtitle={
            isHiringMode
              ? 'Post shifts for shops, contractors, and offices, browse verified workers, and release escrow only after completion.'
              : 'Explore live nearby shifts, save preferred work, and continue with Google only when you accept or apply for a job.'
          }
          metrics={
            <>
              <span className="font-mono text-amber-300 font-semibold">
                {isHiringMode ? `${openWorkerCount} Members` : `${liveOpenJobsCount} Open Shifts`}
              </span>
              <span aria-hidden="true">·</span>
              <span>{isHiringMode ? 'Hiring Mode Active' : 'Work-Seeker Mode Active'}</span>
            </>
          }
        />

        {/* Guest Switchable Tabs */}
        <div className="inline-flex rounded-[20px] border border-white/80 dark:border-white/10 bg-white/85 dark:bg-slate-900/90 p-1.5 shadow-[inset_2px_2px_5px_rgba(255,255,255,0.85),0_10px_24px_-12px_rgba(30,41,59,0.22)] dark:shadow-[0_10px_24px_-12px_rgba(2,6,23,0.75)]">
          <button
            type="button"
            onClick={() => setTab('hiring')}
            className={`min-h-[40px] px-4 py-1.5 rounded-[15px] text-xs font-bold transition-all ${
              isHiringMode
                ? 'bg-amber-400 text-slate-950 shadow-[0_6px_14px_-6px_rgba(245,158,11,0.75)]'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Hiring &amp; Posted Jobs
          </button>
          <button
            type="button"
            onClick={() => setTab('shifts')}
            className={`min-h-[40px] px-4 py-1.5 rounded-[15px] text-xs font-bold transition-all ${
              !isHiringMode
                ? 'bg-indigo-600 text-white shadow-[0_6px_14px_-6px_rgba(79,70,229,0.7)]'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            My Work Shifts
          </button>
        </div>

        <div className="rounded-[28px] border-2 border-white/90 dark:border-white/10 bg-gradient-to-br from-white via-[#F6F8FF] to-[#EEF2FF] dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/60 p-6 sm:p-8 shadow-[inset_3px_3px_8px_rgba(255,255,255,0.95),0_20px_44px_-18px_rgba(30,41,59,0.28)] dark:shadow-[inset_1px_1px_4px_rgba(255,255,255,0.08),0_20px_44px_-18px_rgba(2,6,23,0.85)] space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-indigo-700 dark:text-sky-300">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                {isHiringMode
                  ? 'Shop, Contractor & Office Hiring Ready'
                  : 'Verified Worker Shift Hub'}
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                {isHiringMode
                  ? 'Post a job or review nearby workers'
                  : 'Browse live shifts & manage your applications'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                {isHiringMode
                  ? 'Switch your role or browse the network anytime for free. Registration is only required when you publish a new job post or confirm a hire.'
                  : 'Explore nearby map jobs, check wages, and update your status without an account. Registration is only required when you accept or apply for a job.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {isHiringMode ? (
                <>
                  <button
                    type="button"
                    onClick={() => (onOpenPostJob ? onOpenPostJob() : onRequireAuth())}
                    className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-extrabold shadow-[0_8px_18px_-6px_rgba(245,158,11,0.75)] transition-all active:scale-[0.98]"
                  >
                    + Post a Job / Shift
                  </button>
                  {onNavigateNetwork && (
                    <button
                      type="button"
                      onClick={onNavigateNetwork}
                      className="btn-3d-surface min-h-[44px] px-4 py-2.5 rounded-2xl text-xs font-bold text-slate-800 dark:text-slate-100"
                    >
                      Find Workers ({openWorkerCount})
                    </button>
                  )}
                </>
              ) : (
                <>
                  {onNavigateExplore && (
                    <button
                      type="button"
                      onClick={onNavigateExplore}
                      className="btn-3d-royal min-h-[44px] px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold"
                    >
                      Find Nearby Shifts ({liveOpenJobsCount})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="btn-3d-surface min-h-[44px] px-4 py-2.5 rounded-2xl text-xs font-bold text-slate-800 dark:text-slate-100"
                  >
                    Continue with Google
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div className="rounded-2xl border border-white/80 dark:border-white/10 bg-white/80 dark:bg-slate-950/60 p-4 shadow-sm">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                1 · Status Flexible
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                Switch Roles Anytime
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Change between Hiring and Work modes in the top bar without logging in.
              </p>
            </div>
            <div className="rounded-2xl border border-white/80 dark:border-white/10 bg-white/80 dark:bg-slate-950/60 p-4 shadow-sm">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                2 · Verified Safety
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                {isHiringMode ? 'Passport & Escrow Ready' : 'Protected Shift Pay'}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                {isHiringMode
                  ? 'Sign in only when posting a job so workers know every employer is verified.'
                  : 'Quick registration only when accepting or applying for an open shift.'}
              </p>
            </div>
            <div className="rounded-2xl border border-white/80 dark:border-white/10 bg-white/80 dark:bg-slate-950/60 p-4 shadow-sm">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                3 · Direct Chat
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                Instant Push Updates
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Message workers or shop owners directly from any job card or network profile.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const myPostedJobs = jobs.filter((j) => j.employerId === uid);
  const myApplications = applications.filter((a) => a.workerId === uid);

  const sortedPostedJobs = sortEmployerJobs(myPostedJobs, applications);
  const pendingRequestJobs = filterEmployerJobs(sortedPostedJobs, applications, 'pending_requests');
  const openPostedJobs = filterEmployerJobs(sortedPostedJobs, applications, 'open');
  const activeShiftJobs = filterEmployerJobs(sortedPostedJobs, applications, 'active');
  const completedJobs = filterEmployerJobs(sortedPostedJobs, applications, 'completed');
  const openNoRequestJobs = openPostedJobs.filter(
    (j) => getEmployerJobCounts(j.id, applications).pendingCount === 0
  );
  const pausedCancelledJobs = sortedPostedJobs.filter(
    (j) => j.status === 'paused' || j.status === 'cancelled'
  );

  const handleHireClick = async (job: Job, app: Application) => {
    if (enableJobFees && job.escrowStatus !== 'funded' && availableBalance < job.payAmount) {
      onOpenTopUp();
      return;
    }
    setBusyId(app.id);
    try {
      await onConfirmHire(job, app);
    } finally {
      setBusyId(null);
    }
  };

  const handleCompleteClick = async (job: Job) => {
    const app = applications.find(
      (a) => a.jobId === job.id && a.workerId === job.assignedWorkerId
    );
    setBusyId(job.id);
    try {
      await onCompleteRelease(job, app);
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitDispute = async (job: Job) => {
    if (!disputeText.trim()) return;
    setBusyId(job.id);
    try {
      await onRaiseDispute(job, disputeText.trim());
      setDisputeJobId(null);
      setDisputeText('');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <ThemeStageBanner
        variant="my_work"
        icon={<Briefcase className="w-4 h-4 text-sky-300 shrink-0" />}
        title={isHi ? 'मेरा काम और हायरिंग' : 'My Work & Hiring'}
        subtitle={
          isHi
            ? 'आवेदक देखें, वर्कर का इतिहास जांचें, मंज़ूरी पर नंबर अनलॉक करें और सुरक्षित एस्क्रो पेमेंट रिलीज़ करें।'
            : 'Track applicants, review worker histories, unlock contacts on approval, and complete escrow payouts.'
        }
        metrics={
          <>
            <span className="font-mono">
              {myPostedJobs.length} {isHi ? 'हायरिंग पोस्ट' : 'Hiring Posts'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-sky-300 font-semibold">
              {activeShiftJobs.length} {isHi ? 'सक्रिय शिफ्ट' : 'Active Shifts'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-300">
              {myApplications.length} {isHi ? 'मेरे आवेदन' : 'My Applications'}
            </span>
          </>
        }
        actions={
          <div className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex p-1 rounded-xl bg-white/10 border border-white/20">
            <button
              type="button"
              onClick={() => setTab('hiring')}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'hiring'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              {isHi ? 'हायरिंग' : 'Hiring'} ({myPostedJobs.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('shifts')}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'shifts'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              {isHi ? 'मेरी शिफ्ट्स' : 'My Shifts'} ({myApplications.length})
            </button>
          </div>
        }
      />

      {/* Offline Drafts Queue */}
      {offlineDrafts.length > 0 && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20 p-4 space-y-2.5">
          <div className="text-xs font-semibold text-amber-900 dark:text-amber-300">
            Saved Offline Job Drafts ({offlineDrafts.length})
          </div>
          {offlineDrafts.map((draft) => (
            <div
              key={draft.savedAt}
              className="flex items-center justify-between gap-3 py-2 border-t border-amber-200/70 dark:border-amber-900/60"
            >
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {draft.title}
                </div>
                <div className="text-xs text-slate-500">
                  {draft.shopName} · {draft.city} · {formatJobWage(draft).full}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenPostFromDraft(draft)}
                  className="brand-btn px-3 py-1.5 rounded-lg text-xs font-semibold"
                >
                  Publish Now
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (onRequestConfirm) {
                      onRequestConfirm({
                        title: 'Delete Offline Draft?',
                        message: `Remove saved draft "${draft.title}"? This cannot be undone.`,
                        confirmLabel: 'Delete Draft',
                        tone: 'danger',
                        onConfirm: () => onDeleteDraft(draft.savedAt),
                      });
                    } else {
                      onDeleteDraft(draft.savedAt);
                    }
                  }}
                  className="p-1.5 text-slate-500 hover:text-red-600"
                  aria-label="Delete draft"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'hiring' ? (
        myPostedJobs.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
            You haven&apos;t posted any shop or company jobs yet. Use the &ldquo;Post a Job&rdquo; button above to list work with an exact map pin.
          </div>
        ) : (
          <div className="space-y-5">
            {/* Employer Sequence Filter Bar */}
            <div
              data-testid="employer-hiring-filters"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5"
            >
              <div className="inline-flex flex-wrap gap-1.5">
                {[
                  {
                    key: 'all',
                    label: isHi
                      ? `सभी (${myPostedJobs.length})`
                      : `All (${myPostedJobs.length})`,
                  },
                  {
                    key: 'pending_requests',
                    label: isHi
                      ? `पेंडिंग रिक्वेस्ट (${pendingRequestJobs.length})`
                      : `Pending Requests (${pendingRequestJobs.length})`,
                  },
                  {
                    key: 'open',
                    label: isHi
                      ? `खुले काम (${openPostedJobs.length})`
                      : `Open (${openPostedJobs.length})`,
                  },
                  {
                    key: 'active',
                    label: isHi
                      ? `मंज़ूर / सक्रिय (${activeShiftJobs.length})`
                      : `Approved & Active (${activeShiftJobs.length})`,
                  },
                  {
                    key: 'completed',
                    label: isHi
                      ? `पूरे हुए (${completedJobs.length})`
                      : `Completed (${completedJobs.length})`,
                  },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    data-testid={`hiring-filter-${opt.key}`}
                    onClick={() => setHiringFilter(opt.key as EmployerJobsFilter)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      hiringFilter === opt.key
                        ? 'brand-btn'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 px-1.5">
                {isHi
                  ? 'क्रम: पेंडिंग रिक्वेस्ट सबसे ऊपर → खुले व सक्रिय → पूरे हुए सबसे नीचे'
                  : 'Order: Pending Requests First → Open & Active → Completed Last'}
              </span>
            </div>

            {(() => {
              const renderEmployerJobCard = (job: Job) => {
              const jobApps = sortApplicationsWithVerifiedPriority(
                applications.filter((a) => a.jobId === job.id),
                profiles,
                reviews,
                pinnedWorkerIds
              );
              const myReview = job.assignedWorkerId
                ? reviews.find(
                    (r) =>
                      r.jobId === job.id &&
                      r.reviewerId === uid &&
                      r.targetUid === job.assignedWorkerId
                  )
                : undefined;
              const partnerReview = job.assignedWorkerId
                ? reviews.find(
                    (r) =>
                      r.jobId === job.id &&
                      r.reviewerId === job.assignedWorkerId &&
                      r.targetUid === uid
                  )
                : undefined;
              const assignedApp = job.assignedWorkerId
                ? jobApps.find((a) => a.workerId === job.assignedWorkerId)
                : undefined;

              const editPolicy = resolveJobEditPolicy(job, jobApps);
              const statusStyle = resolveJobStatusStyle({
                jobStatus: job.status,
                escrowStatus: job.escrowStatus,
                applicantsCount: jobApps.length,
                assignedWorkerName: job.assignedWorkerName,
                isRatedByMe: Boolean(myReview),
              });

              return (
                <div
                  key={job.id}
                  className={`rounded-2xl border ${statusStyle.cardRingClass} bg-white dark:bg-slate-900 overflow-hidden animate-in fade-in slide-in-from-bottom-3 duration-500 hover:-translate-y-1.5 hover:shadow-xl transition-all duration-300`}
                >
                  <JobStatusBanner
                    jobStatus={job.status}
                    escrowStatus={job.escrowStatus}
                    applicantsCount={jobApps.length}
                    assignedWorkerName={job.assignedWorkerName}
                    isRatedByMe={Boolean(myReview)}
                  />
                  <div className="density-pad space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatJobWage(job).full}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Escrow: {job.escrowStatus}</span>
                        {job.workersNeeded > 1 && (() => {
                          const { acceptedCount } = getEmployerJobCounts(job.id, applications);
                          const hiredCount = Math.max(acceptedCount, job.assignedWorkerId ? 1 : 0);
                          return (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums font-semibold text-indigo-700 dark:text-sky-300">
                                {hiredCount}/{job.workersNeeded} {isHi ? 'वर्कर हायर' : 'hired'}
                              </span>
                            </>
                          );
                        })()}
                        <span aria-hidden="true">·</span>
                        <span>
                          {job.contactVisibility === 'public'
                            ? isHi
                              ? 'संपर्क सार्वजनिक'
                              : 'Contact public'
                            : isHi
                            ? 'मंज़ूरी के बाद संपर्क'
                            : 'Contact after approval'}
                        </span>
                        {job.workPhotos && job.workPhotos.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <ImageIcon className="w-3 h-3" />
                              {job.workPhotos.length} photos
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 mt-1">
                        {job.title}
                      </h3>
                      <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3.5 h-3.5" />
                        {job.address}, {job.city}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {editPolicy.mode === 'full' ? (
                        <button
                          type="button"
                          data-testid={`job-full-edit-${job.id}`}
                          onClick={() => onEditJob(job)}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                      ) : editPolicy.mode === 'restricted_after_request' ? (
                        <button
                          type="button"
                          data-testid={`job-restricted-edit-${job.id}`}
                          onClick={() => onEditJob(job)}
                          title={editPolicy.reason}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100/70 dark:hover:bg-amber-900/40 flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          Update Details / Location
                        </button>
                      ) : null}

                      {(job.status === 'open' || job.status === 'paused') && (
                        <button
                          type="button"
                          disabled={busyId === job.id}
                          onClick={() => {
                            const next = job.status === 'open' ? 'paused' : 'open';
                            const run = async () => {
                              setBusyId(job.id);
                              try {
                                await onToggleJobStatus(job, next);
                              } finally {
                                setBusyId(null);
                              }
                            };
                            if (onRequestConfirm) {
                              onRequestConfirm({
                                title:
                                  next === 'paused'
                                    ? 'Pause Job Listing?'
                                    : 'Reopen Job Listing?',
                                message:
                                  next === 'paused'
                                    ? `Hide "${job.title}" from new worker applications right now?`
                                    : `Publish "${job.title}" live again so workers can apply?`,
                                confirmLabel: next === 'paused' ? 'Yes, Pause Job' : 'Yes, Reopen Job',
                                tone: next === 'paused' ? 'warning' : 'brand',
                                onConfirm: run,
                              });
                            } else {
                              void run();
                            }
                          }}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 disabled:opacity-50"
                        >
                          {job.status === 'open' ? (
                            <>
                              <PauseCircle className="w-3.5 h-3.5" />
                              Pause
                            </>
                          ) : (
                            <>
                              <PlayCircle className="w-3.5 h-3.5 text-emerald-600" />
                              Reopen
                            </>
                          )}
                        </button>
                      )}

                      {job.status !== 'assigned' &&
                        job.status !== 'in_progress' &&
                        job.escrowStatus !== 'disputed' && (
                          <button
                            type="button"
                            disabled={busyId === job.id}
                            onClick={() => {
                              if (onRequestConfirm) {
                                onRequestConfirm({
                                  title: 'Delete Posted Job?',
                                  message: `Permanently delete "${job.title}"? Existing applicants will no longer be able to view it.`,
                                  confirmLabel: 'Delete Job',
                                  tone: 'danger',
                                  onConfirm: () => onDeleteJob(job),
                                });
                              } else {
                                void onDeleteJob(job);
                              }
                            }}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-1.5 disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        )}

                      {(job.status === 'assigned' || job.status === 'in_progress') && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === job.id}
                            onClick={() => void handleCompleteClick(job)}
                            className="brand-btn min-h-[36px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Complete &amp; Release Pay
                          </button>
                          <button
                            type="button"
                            onClick={() => setDisputeJobId(job.id)}
                            className="min-h-[36px] px-3 py-2 rounded-lg border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            Report Issue
                          </button>
                        </>
                      )}

                      {job.status === 'completed' && onOpenReceipt && (
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(job)}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/35 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/60 inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          Receipt
                        </button>
                      )}

                      {job.status === 'completed' &&
                        job.assignedWorkerId &&
                        (myReview ? (
                          <span className="min-h-[36px] px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1.5 whitespace-nowrap">
                            <Lock className="w-3.5 h-3.5" />
                            Rated · {myReview.rating.toFixed(1)} ★
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenRating({
                                jobId: job.id,
                                jobTitle: job.title,
                                targetUid: job.assignedWorkerId!,
                                targetName: job.assignedWorkerName || 'Worker',
                              })
                            }
                            className="min-h-[36px] px-3.5 py-2 rounded-lg border border-amber-300 dark:border-amber-800 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Star className="w-3.5 h-3.5" />
                            Rate Worker
                          </button>
                        ))}

                      {job.status === 'completed' &&
                        job.assignedWorkerId &&
                        onTogglePinWorker && (() => {
                          const assignedPinned = Boolean(
                            pinnedWorkerIds?.has(job.assignedWorkerId!)
                          );
                          const pinBusyKey = `pin-worker-${job.assignedWorkerId}`;
                          return (
                            <button
                              type="button"
                              disabled={busyId === pinBusyKey}
                              onClick={async () => {
                                setBusyId(pinBusyKey);
                                try {
                                  await onTogglePinWorker({
                                    uid: job.assignedWorkerId!,
                                    displayName: job.assignedWorkerName || 'Worker',
                                    role: 'user',
                                  });
                                } finally {
                                  setBusyId(null);
                                }
                              }}
                              title={
                                assignedPinned
                                  ? 'Pinned in your top priority workers — click to unpin'
                                  : 'Star & pin this worker to always rank #1 for your future jobs'
                              }
                              className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-50 ${
                                assignedPinned
                                  ? 'border-amber-400 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-amber-50/70 dark:hover:bg-amber-950/20'
                              }`}
                            >
                              <Star
                                className={`w-3.5 h-3.5 ${
                                  assignedPinned ? 'fill-amber-500 text-amber-500' : 'text-amber-500'
                                }`}
                              />
                              {assignedPinned ? 'Pinned Priority' : 'Pin Worker'}
                            </button>
                          );
                        })()}
                    </div>
                  </div>

                  {/* 5-Stage Job Progress Stepper */}
                  <JobProgressStepper
                    jobStatus={job.status}
                    escrowStatus={job.escrowStatus}
                    hasApplicants={jobApps.length > 0}
                    isRatedByMe={Boolean(myReview)}
                  />

                  {/* Employer Shift Arrival QR / PIN Verification */}
                  {(job.status === 'assigned' || (job.status === 'open' && Boolean(job.assignedWorkerId))) &&
                    job.assignedWorkerId &&
                    onVerifyCheckIn && (
                    <div className="rounded-xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/60 dark:bg-blue-950/25 p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div>
                          <div className="text-xs font-semibold text-blue-950 dark:text-blue-200 flex items-center gap-1.5">
                            <ScanLine className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                            Verify Worker Identity (Scan QR or 4-Digit PIN)
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                            Scan {job.assignedWorkerName || 'your hired worker'}&apos;s unique Arrival QR or enter their 4-digit PIN to prove identity &amp; start the shift.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setVerifyModal({ job, mode: 'verify_scan', phase: 'CHK' })
                          }
                          className="btn-3d-royal min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5"
                        >
                          <ScanLine className="w-3.5 h-3.5" />
                          Scan Worker QR
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={4}
                          value={pinInputs[job.id] || ''}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D+/g, '').slice(0, 4);
                            setPinInputs((prev) => ({ ...prev, [job.id]: digits }));
                            if (pinErrors[job.id]) {
                              setPinErrors((prev) => ({ ...prev, [job.id]: '' }));
                            }
                          }}
                          placeholder="4-digit PIN"
                          className="w-36 min-h-[38px] px-3 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-900 text-sm font-mono font-bold tracking-[0.22em] text-center tabular-nums text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          disabled={busyId === `pin-${job.id}` || (pinInputs[job.id] || '').length !== 4}
                          onClick={async () => {
                            setBusyId(`pin-${job.id}`);
                            setPinErrors((prev) => ({ ...prev, [job.id]: '' }));
                            try {
                              await onVerifyCheckIn(job, { enteredPin: pinInputs[job.id] || '' });
                              setPinInputs((prev) => ({ ...prev, [job.id]: '' }));
                            } catch (err) {
                              setPinErrors((prev) => ({
                                ...prev,
                                [job.id]:
                                  err instanceof Error
                                    ? err.message
                                    : 'Invalid Check-In PIN. Please try again.',
                              }));
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="brand-btn min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                        >
                          {busyId === `pin-${job.id}` ? 'Verifying...' : 'Verify PIN & Start'}
                        </button>
                      </div>
                      {busyId === `pin-${job.id}` && (
                        <div
                          data-testid="inline-otp-verifying-skeleton"
                          className="rounded-xl border border-blue-200/80 dark:border-blue-800/60 bg-white/80 dark:bg-slate-900/80 p-3 space-y-2"
                        >
                          <div className="h-3 w-44 rounded-full bg-blue-100 dark:bg-blue-950 animate-pulse" />
                          <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 animate-pulse" />
                        </div>
                      )}
                      {pinErrors[job.id] && (
                        <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
                          {pinErrors[job.id]}
                        </p>
                      )}
                    </div>
                  )}

                  {job.status === 'in_progress' && job.assignedWorkerId && (
                    <div className="space-y-2.5">
                      <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          Worker Arrival Verified — Shift In Progress
                        </span>
                        {job.checkedInAt && (
                          <span className="font-mono text-[11px] tabular-nums opacity-85">
                            Checked in {formatReviewDate(job.checkedInAt)}
                          </span>
                        )}
                      </div>

                      {/* Step 2 of Two-Way Verification: Employer Payout QR & PIN Pass */}
                      <div className="rounded-xl border border-blue-200/90 dark:border-blue-900/70 bg-blue-50/60 dark:bg-blue-950/25 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="text-xs space-y-0.5 min-w-0">
                          <div className="font-semibold text-blue-950 dark:text-blue-200 flex items-center gap-1.5 flex-wrap">
                            <QrCode className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                            <span>
                              {job.payoutVerifiedAt
                                ? 'Employer Payout Pass Verified by Worker'
                                : 'Your Unique Employer Payout Pass'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400">
                            {job.payoutVerifiedAt
                              ? `${job.assignedWorkerName || 'Worker'} verified your Employer QR/PIN — safe to release payout.`
                              : `Show this unique QR or 4-digit PIN to ${job.assignedWorkerName || 'your worker'} on completion to prove employer identity.`}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 flex-wrap">
                          <span className="font-mono text-base font-extrabold tracking-[0.24em] tabular-nums px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 text-slate-900 dark:text-white">
                            {resolveEmployerPayoutPin(job)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setVerifyModal({ job, mode: 'show_pass', phase: 'PAY' })
                            }
                            className="btn-3d-royal min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            Show Payout QR
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {disputeJobId === job.id && (
                    <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50/50 dark:bg-red-950/30 p-3 space-y-2">
                      <div className="text-xs font-semibold text-red-800 dark:text-red-300">
                        Raise Escrow Dispute (Admin Review)
                      </div>
                      <input
                        type="text"
                        value={disputeText}
                        onChange={(e) => setDisputeText(e.target.value)}
                        placeholder="Describe what went wrong..."
                        className="w-full px-3 py-1.5 text-xs rounded-lg border border-red-200 dark:border-red-800 bg-white dark:bg-slate-900"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleSubmitDispute(job)}
                          className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold"
                        >
                          Submit Dispute
                        </button>
                        <button
                          type="button"
                          onClick={() => setDisputeJobId(null)}
                          className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Mutual Reviews & Shift Summary for Completed Jobs */}
                  {job.status === 'completed' && job.assignedWorkerId && (
                    <MutualReviewSummaryCard
                      job={job}
                      myReview={myReview}
                      partnerReview={partnerReview}
                      partnerLabel="Worker"
                      partnerName={job.assignedWorkerName || 'Assigned Worker'}
                      onOpenPartnerHistory={() =>
                        onOpenProfileHistory(
                          job.assignedWorkerId!,
                          job.assignedWorkerName || 'Worker',
                          assignedApp?.workerPhone || null
                        )
                      }
                    />
                  )}

                  {/* Applicants list with worker phone + full history (Verified always first) */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                        Applicants ({jobApps.length}) · Pinned &amp; Verified first
                      </span>
                      <div className="flex items-center gap-2">
                        {jobApps.length >= 2 && (
                          <button
                            type="button"
                            onClick={() => setCompareJobId(job.id)}
                            className="min-h-[34px] px-3 py-1 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/35 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100/70 dark:hover:bg-blue-950/60 inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Columns2 className="w-3.5 h-3.5" />
                            Compare Applicants ({jobApps.length})
                          </button>
                        )}
                        {jobApps.length > 0 && jobApps.length < 2 && (
                          <span className="text-[11px] text-slate-400">
                            Review worker history &amp; call before approving
                          </span>
                        )}
                      </div>
                    </div>
                    {jobApps.length === 0 ? (
                      <div className="text-xs text-slate-400">
                        Waiting for nearby workers to accept this job.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {jobApps.map((app) => {
                          const workerReviews = reviews.filter(
                            (r) => r.targetUid === app.workerId
                          );
                          const workerAvg =
                            workerReviews.length > 0
                              ? (
                                  workerReviews.reduce((sum, r) => sum + r.rating, 0) /
                                  workerReviews.length
                                ).toFixed(1)
                              : null;
                          const workerDoneCount = jobs.filter(
                            (j) =>
                              j.assignedWorkerId === app.workerId && j.status === 'completed'
                          ).length;
                          const workerProf = profiles.find((p) => p.uid === app.workerId);
                          const workerTrust = computeTrustTier({
                            verificationStatus: workerProf?.verificationStatus,
                            isVerified: app.workerVerified,
                            completedJobs: Math.max(workerDoneCount, workerProf?.completedJobs || 0),
                            ratingAvg: workerAvg ? Number(workerAvg) : workerProf?.ratingAvg,
                            ratingCount: workerReviews.length,
                          });
                          const workerMobile =
                            app.workerPhone || workerProf?.socialWhatsApp || null;
                          const workerLinks = buildPhoneActionLinks(
                            workerMobile,
                            `Hi ${app.workerName}, regarding your application for "${job.title}" (${job.shopName}) on Work Workers.`
                          );
                          const isPinnedWorker = Boolean(pinnedWorkerIds?.has(app.workerId));
                          const appPinBusyKey = `pin-app-${app.workerId}`;

                          return (
                            <div
                              key={app.id}
                              className="py-3 flex flex-col gap-2.5"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                                <div className="min-w-0 space-y-1">
                                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 flex-wrap">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenProfileHistory(
                                          app.workerId,
                                          app.workerName,
                                          workerMobile
                                        )
                                      }
                                      className="hover:underline text-left"
                                    >
                                      {app.workerName}
                                    </button>
                                    {isPinnedWorker && (
                                      <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                                        <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500 shrink-0" />
                                        Pinned Priority
                                      </span>
                                    )}
                                    {workerTrust.isVerified && (
                                      <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-blue-700 dark:text-blue-400">
                                        <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
                                        {workerTrust.shortLabel} Priority
                                      </span>
                                    )}
                                    <span className="text-xs font-normal text-slate-500">
                                      · ETA {app.eta} ·{' '}
                                      <span
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold capitalize ${
                                          app.status === 'accepted' || app.status === 'completed'
                                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                                            : app.status === 'pending'
                                            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                        }`}
                                      >
                                        {(app.status === 'accepted' || app.status === 'completed') && (
                                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                                        )}
                                        {app.status === 'accepted'
                                          ? isHi ? 'मंज़ूर' : 'Approved'
                                          : app.status === 'completed'
                                          ? isHi ? 'पूरा हुआ' : 'Completed'
                                          : app.status === 'pending'
                                          ? isHi ? 'पेंडिंग' : 'Pending'
                                          : app.status}
                                      </span>
                                    </span>
                                  </div>

                                  <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                                    {workerAvg ? (
                                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-amber-600 dark:text-amber-400 font-semibold">
                                        <Star className="w-3 h-3 fill-current" />
                                        {workerAvg} ({workerReviews.length})
                                      </span>
                                    ) : (
                                      <span>New worker</span>
                                    )}
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono tabular-nums">
                                      {workerDoneCount} shifts completed
                                    </span>
                                    {workerLinks && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                                          {workerLinks.display}
                                        </span>
                                      </>
                                    )}
                                  </div>

                                  <p className="text-xs text-slate-600 dark:text-slate-400">
                                    {app.note}
                                  </p>
                                </div>

                                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                                  {onTogglePinWorker && (
                                    <button
                                      type="button"
                                      disabled={busyId === appPinBusyKey}
                                      onClick={async () => {
                                        setBusyId(appPinBusyKey);
                                        try {
                                          await onTogglePinWorker({
                                            uid: app.workerId,
                                            displayName: app.workerName,
                                            role: workerProf?.role || 'user',
                                          });
                                        } finally {
                                          setBusyId(null);
                                        }
                                      }}
                                      title={
                                        isPinnedWorker
                                          ? 'Pinned to your priority workers — click to unpin'
                                          : 'Star / Pin worker to top priority'
                                      }
                                      className={`min-h-[36px] px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 whitespace-nowrap transition-colors disabled:opacity-50 ${
                                        isPinnedWorker
                                          ? 'border-amber-400 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-amber-50/70 dark:hover:bg-amber-950/20'
                                      }`}
                                    >
                                      <Star
                                        className={`w-3.5 h-3.5 ${
                                          isPinnedWorker
                                            ? 'fill-amber-500 text-amber-500'
                                            : 'text-amber-500'
                                        }`}
                                      />
                                      {isPinnedWorker ? 'Pinned' : 'Pin'}
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenProfileHistory(
                                        app.workerId,
                                        app.workerName,
                                        workerMobile
                                      )
                                    }
                                    className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap"
                                  >
                                    <History className="w-3.5 h-3.5" />
                                    History &amp; Ratings
                                  </button>

                                  {onOpenJobMessage && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenJobMessage({
                                          jobId: job.id,
                                          jobTitle: job.title,
                                          recipientUid: app.workerId,
                                          recipientName: app.workerName,
                                        })
                                      }
                                      className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-900 dark:border-slate-200 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold flex items-center gap-1 whitespace-nowrap hover:opacity-90"
                                    >
                                      <MessageSquare className="w-3.5 h-3.5" />
                                      Message
                                    </button>
                                  )}

                                  {workerLinks && (
                                    <>
                                      <a
                                        href={workerLinks.telHref}
                                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1 whitespace-nowrap hover:opacity-90"
                                      >
                                        <Phone className="w-3.5 h-3.5" />
                                        Call
                                      </a>
                                      <a
                                        href={workerLinks.whatsappHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                                      >
                                        <MessageCircle className="w-3.5 h-3.5" />
                                        WhatsApp
                                      </a>
                                    </>
                                  )}

                                  {job.status === 'open' && app.status === 'pending' && (() => {
                                    const workerKycEligible = Boolean(
                                      workerProf?.isAdmin ||
                                        workerProf?.verificationStatus === 'verified' ||
                                        app.workerVerified
                                    );
                                    return workerKycEligible ? (
                                      <button
                                        type="button"
                                        disabled={busyId === app.id}
                                        onClick={() => void handleHireClick(job, app)}
                                        className="brand-btn min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                                      >
                                        <ShieldCheck className="w-3.5 h-3.5" />
                                        {busyId === app.id ? 'Approving...' : 'Approve & Hire'}
                                      </button>
                                    ) : (
                                      <span
                                        data-testid={`applicant-kyc-blocked-${app.workerId}`}
                                        className="min-h-[36px] px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-[11px] font-semibold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1 whitespace-nowrap"
                                        title="Worker must complete Aadhaar KYC verification before getting hired"
                                      >
                                        <Lock className="w-3.5 h-3.5 shrink-0" />
                                        Aadhaar KYC Pending
                                      </span>
                                    );
                                  })()}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  </div>
                </div>
              );
            };

              const sections: Array<{
                key: string;
                title: string;
                subtitle: string;
                badgeTone: string;
                list: Job[];
              }> = [];

              if (hiringFilter === 'all') {
                sections.push(
                  {
                    key: 'pending_requests',
                    title: isHi
                      ? `1 · पेंडिंग आवेदन रिक्वेस्ट (${pendingRequestJobs.length})`
                      : `1 · Pending Applicant Requests (${pendingRequestJobs.length})`,
                    subtitle: isHi
                      ? 'जिन कामों पर वर्कर ने आवेदन किया है — सबसे पहले ऊपर दिखते हैं।'
                      : 'Jobs where workers sent requests — prioritized at the top for fast review.',
                    badgeTone: 'text-amber-700 dark:text-amber-400',
                    list: pendingRequestJobs,
                  },
                  {
                    key: 'open_no_requests',
                    title: isHi
                      ? `2 · खुले काम — आवेदन की प्रतीक्षा (${openNoRequestJobs.length})`
                      : `2 · Open Listings Awaiting Requests (${openNoRequestJobs.length})`,
                    subtitle: isHi
                      ? 'मैप पर लाइव काम जो नए आवेदनों के लिए खुले हैं।'
                      : 'Live listings on the map waiting for workers to apply.',
                    badgeTone: 'text-sky-700 dark:text-sky-400',
                    list: openNoRequestJobs,
                  },
                  {
                    key: 'active_shifts',
                    title: isHi
                      ? `3 · मंज़ूर व सक्रिय शिफ्ट (${activeShiftJobs.filter((j) => j.status === 'assigned' || j.status === 'in_progress').length})`
                      : `3 · Approved & Active Shifts (${activeShiftJobs.filter((j) => j.status === 'assigned' || j.status === 'in_progress').length})`,
                    subtitle: isHi
                      ? 'मंज़ूर किए गए वर्कर की चल रही और चेक-इन शिफ्ट।'
                      : 'Approved & hired shifts in progress or awaiting arrival check-in.',
                    badgeTone: 'text-emerald-700 dark:text-emerald-400',
                    list: activeShiftJobs.filter(
                      (j) =>
                        j.status === 'assigned' ||
                        j.status === 'in_progress'
                    ),
                  },
                  {
                    key: 'paused_cancelled',
                    title: isHi
                      ? `4 · रोके गए काम (${pausedCancelledJobs.length})`
                      : `4 · Paused / Cancelled (${pausedCancelledJobs.length})`,
                    subtitle: isHi
                      ? 'अस्थायी रूप से रोके गए या रद्द किए गए काम।'
                      : 'Temporarily paused or cancelled posts.',
                    badgeTone: 'text-slate-600 dark:text-slate-400',
                    list: pausedCancelledJobs,
                  },
                  {
                    key: 'completed',
                    title: isHi
                      ? `5 · पूरे हो चुके काम (${completedJobs.length})`
                      : `5 · Completed Jobs (${completedJobs.length})`,
                    subtitle: isHi
                      ? 'सभी पूरे हुए काम, रसीद और रेटिंग हमेशा सबसे नीचे।'
                      : 'Finished shifts with receipts and mutual ratings — always kept last.',
                    badgeTone: 'text-emerald-700 dark:text-emerald-400',
                    list: completedJobs,
                  }
                );
              } else {
                const filteredList = filterEmployerJobs(sortedPostedJobs, applications, hiringFilter);
                const metaMap: Record<
                  Exclude<EmployerJobsFilter, 'all'>,
                  { title: string; subtitle: string; badgeTone: string }
                > = {
                  pending_requests: {
                    title: isHi
                      ? `पेंडिंग आवेदन रिक्वेस्ट (${filteredList.length})`
                      : `Pending Applicant Requests (${filteredList.length})`,
                    subtitle: isHi
                      ? 'जिन कामों में वर्कर की रिक्वेस्ट आई है।'
                      : 'Jobs with incoming worker requests waiting for your approval.',
                    badgeTone: 'text-amber-700 dark:text-amber-400',
                  },
                  open: {
                    title: isHi
                      ? `खुले काम (${filteredList.length})`
                      : `Open Listings (${filteredList.length})`,
                    subtitle: isHi
                      ? 'मैप पर लाइव काम जिनमें अभी वर्कर जुड़ सकते हैं।'
                      : 'Jobs currently open on the map for worker applications.',
                    badgeTone: 'text-sky-700 dark:text-sky-400',
                  },
                  active: {
                    title: isHi
                      ? `सक्रिय शिफ्ट (${filteredList.length})`
                      : `Active & Hired Shifts (${filteredList.length})`,
                    subtitle: isHi
                      ? 'असाइन, इन-प्रोग्रेस या आंशिक रूप से हायर की गई शिफ्ट।'
                      : 'Assigned shifts or multi-worker posts with hired crew.',
                    badgeTone: 'text-indigo-700 dark:text-indigo-400',
                  },
                  completed: {
                    title: isHi
                      ? `पूरे हो चुके काम (${filteredList.length})`
                      : `Completed Jobs (${filteredList.length})`,
                    subtitle: isHi
                      ? 'पेमेंट रिलीज़, रसीद और रेटिंग सहित पूरे काम।'
                      : 'Finished shifts with escrow release, receipts, and ratings.',
                    badgeTone: 'text-emerald-700 dark:text-emerald-400',
                  },
                };
                const m = metaMap[hiringFilter];
                sections.push({
                  key: hiringFilter,
                  title: m.title,
                  subtitle: m.subtitle,
                  badgeTone: m.badgeTone,
                  list: filteredList,
                });
              }

              const visibleSections =
                hiringFilter === 'all'
                  ? sections.filter((s) => s.list.length > 0)
                  : sections;

              return (
                <div data-testid="employer-hiring-sections" className="space-y-6">
                  {visibleSections.map((sec) => (
                    <div key={sec.key} data-testid={`hiring-section-${sec.key}`} className="space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 px-1">
                        <h2 className={`font-display text-sm font-bold uppercase tracking-wider ${sec.badgeTone}`}>
                          {sec.title}
                        </h2>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {sec.subtitle}
                        </span>
                      </div>
                      {sec.list.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center text-xs text-slate-500">
                          {isHi ? 'इस श्रेणी में अभी कोई काम नहीं है।' : 'No jobs in this category yet.'}
                        </div>
                      ) : (
                        <div className="space-y-4">{sec.list.map((j) => renderEmployerJobCard(j))}</div>
                      )}
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        )
      ) : myApplications.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
          You haven&apos;t applied to any jobs yet. Explore the live map to accept nearby work.
        </div>
      ) : (
        <div className="space-y-3">
          {myApplications.map((app) => {
            const job = jobs.find((j) => j.id === app.jobId);
            const myReview = job
              ? reviews.find(
                  (r) =>
                    r.jobId === job.id &&
                    r.reviewerId === uid &&
                    r.targetUid === job.employerId
                )
              : undefined;
            const partnerReview = job
              ? reviews.find(
                  (r) =>
                    r.jobId === job.id &&
                    r.reviewerId === job.employerId &&
                    r.targetUid === uid
                )
              : undefined;

            const isApproved =
              app.status === 'accepted' ||
              app.status === 'completed' ||
              job?.assignedWorkerId === uid;
            const employerProf = job
              ? profiles.find((p) => p.uid === job.employerId)
              : undefined;
            const canSeeEmployerPhone = Boolean(
              job && (job.contactVisibility === 'public' || isApproved)
            );
            const unlockedEmployerPhone = canSeeEmployerPhone
              ? job?.employerContactPhone || employerProf?.socialWhatsApp || null
              : null;
            const employerPhoneLinks = buildPhoneActionLinks(
              unlockedEmployerPhone,
              job
                ? `Hi ${job.employerName}, I am ${app.workerName} regarding "${job.title}" on Work Workers.`
                : undefined
            );

            const shiftStatusStyle = job
              ? resolveJobStatusStyle({
                  jobStatus: job.status,
                  escrowStatus: job.escrowStatus,
                  applicationStatus: app.status,
                  assignedWorkerName: job.assignedWorkerName,
                  isRatedByMe: Boolean(myReview),
                })
              : null;

            return (
              <div
                key={app.id}
                className={`rounded-2xl border ${
                  shiftStatusStyle?.cardRingClass || 'border-slate-200 dark:border-slate-800'
                } bg-white dark:bg-slate-900 overflow-hidden animate-in fade-in slide-in-from-bottom-3 duration-500 hover:-translate-y-1.5 hover:shadow-xl transition-all duration-300`}
              >
                {job && (
                  <JobStatusBanner
                    jobStatus={job.status}
                    escrowStatus={job.escrowStatus}
                    applicationStatus={app.status}
                    assignedWorkerName={job.assignedWorkerName}
                    isRatedByMe={Boolean(myReview)}
                  />
                )}
                <div className="density-pad space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
                      {job && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenProfileHistory(
                                job.employerId,
                                job.shopName || job.employerName,
                                unlockedEmployerPhone
                              )
                            }
                            className="hover:underline font-medium text-slate-700 dark:text-slate-300"
                          >
                            {job.shopName}
                          </button>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                            {formatJobWage(job).full}
                          </span>
                        </>
                      )}
                    </div>
                    <div className="font-display text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {app.jobTitle}
                    </div>
                    {job && (
                      <div className="text-xs text-slate-500 mt-0.5">
                        {job.address}, {job.city} · Escrow: {job.escrowStatus}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {job && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenProfileHistory(
                            job.employerId,
                            job.shopName || job.employerName,
                            unlockedEmployerPhone
                          )
                        }
                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1"
                      >
                        <History className="w-3.5 h-3.5" />
                        Employer History
                      </button>
                    )}

                    {job && onOpenJobMessage && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenJobMessage({
                            jobId: job.id,
                            jobTitle: job.title,
                            recipientUid: job.employerId,
                            recipientName: job.shopName || job.employerName,
                          })
                        }
                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-900 dark:border-slate-200 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold flex items-center gap-1 whitespace-nowrap hover:opacity-90"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Message
                      </button>
                    )}

                    {app.status === 'pending' && (
                      <button
                        type="button"
                        disabled={busyId === app.id}
                        onClick={async () => {
                          setBusyId(app.id);
                          try {
                            await onWithdrawApplication(app);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                        {busyId === app.id ? 'Withdrawing...' : 'Withdraw'}
                      </button>
                    )}

                    {job && (job.status === 'assigned' || job.status === 'in_progress') && (
                      <>
                        <a
                          href={getNativeDirectionsUrl({
                            lat: job.lat,
                            lng: job.lng,
                            label: job.shopName || job.title,
                            origin: userCoords,
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                        >
                          <Navigation className="w-3.5 h-3.5 brand-text" />
                          Directions
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            void onRaiseDispute(job, 'Worker requested admin escrow review.')
                          }
                          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-xs font-medium text-red-600 dark:text-red-400 flex items-center gap-1"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Report Issue
                        </button>
                      </>
                    )}

                    {job && job.status === 'completed' && onOpenReceipt && (
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(job)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/35 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/60 inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        Receipt
                      </button>
                    )}

                    {job &&
                      job.status === 'completed' &&
                      (myReview ? (
                        <span className="min-h-[36px] px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1.5 whitespace-nowrap">
                          <Lock className="w-3.5 h-3.5" />
                          Rated · {myReview.rating.toFixed(1)} ★
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenRating({
                              jobId: job.id,
                              jobTitle: job.title,
                              targetUid: job.employerId,
                              targetName: job.shopName,
                            })
                          }
                          className="min-h-[36px] px-3.5 py-2 rounded-lg border border-amber-300 dark:border-amber-800 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Star className="w-3.5 h-3.5" />
                          Rate Employer
                        </button>
                      ))}
                  </div>
                </div>

                {/* Progress Stepper */}
                {job && (
                  <JobProgressStepper
                    jobStatus={job.status}
                    escrowStatus={job.escrowStatus}
                    applicationStatus={app.status}
                    isRatedByMe={Boolean(myReview)}
                  />
                )}

                {/* Two-Way Verification Passes on Worker Shift Card */}
                {job && isApproved && (job.status === 'assigned' || job.status === 'in_progress') && (
                  <div className="space-y-2.5">
                    <div
                      className={`rounded-xl border px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                        job.status === 'in_progress'
                          ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25'
                          : 'border-blue-200 dark:border-blue-900/70 bg-blue-50/60 dark:bg-blue-950/25'
                      }`}
                    >
                      <div className="text-xs space-y-0.5 min-w-0">
                        <div
                          className={`font-semibold flex items-center gap-1.5 ${
                            job.status === 'in_progress'
                              ? 'text-emerald-800 dark:text-emerald-300'
                              : 'text-blue-950 dark:text-blue-200'
                          }`}
                        >
                          <KeyRound className="w-3.5 h-3.5 shrink-0" />
                          {job.status === 'in_progress'
                            ? 'Arrival Pass Verified — Shift In Progress'
                            : 'Your Unique Arrival QR & PIN'}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                          {job.status === 'in_progress'
                            ? `${job.shopName} verified your arrival QR/PIN on site.`
                            : `Show your unique Arrival QR or 4-digit PIN to ${job.shopName} upon arrival to prove identity & start work.`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <div className="font-mono text-lg font-extrabold tracking-[0.26em] tabular-nums px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white">
                          {resolveShiftCheckInPin(job)}
                        </div>
                        {job.status === 'assigned' && (
                          <button
                            type="button"
                            onClick={() =>
                              setVerifyModal({ job, mode: 'show_pass', phase: 'CHK' })
                            }
                            className="btn-3d-royal min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            Show Arrival QR
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Worker verifies Employer Payout QR/PIN once shift is in progress */}
                    {job.status === 'in_progress' && onVerifyEmployerPayout && (
                      <div
                        className={`rounded-xl border px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                          job.payoutVerifiedAt
                            ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25'
                            : 'border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25'
                        }`}
                      >
                        <div className="text-xs space-y-0.5 min-w-0">
                          <div
                            className={`font-semibold flex items-center gap-1.5 ${
                              job.payoutVerifiedAt
                                ? 'text-emerald-800 dark:text-emerald-300'
                                : 'text-amber-950 dark:text-amber-200'
                            }`}
                          >
                            {job.payoutVerifiedAt ? (
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                            ) : (
                              <ScanLine className="w-3.5 h-3.5 shrink-0" />
                            )}
                            {job.payoutVerifiedAt
                              ? 'Employer Identity & Payout Pass Verified'
                              : 'Verify Employer Before Payout (Scan QR / PIN)'}
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400">
                            {job.payoutVerifiedAt
                              ? `You confirmed ${job.shopName}'s unique Payout Pass on ${formatReviewDate(job.payoutVerifiedAt)}.`
                              : `Scan ${job.shopName}'s unique Employer Payout QR or enter their 4-digit PIN when finishing work.`}
                          </p>
                        </div>
                        {!job.payoutVerifiedAt && (
                          <button
                            type="button"
                            onClick={() =>
                              setVerifyModal({ job, mode: 'verify_scan', phase: 'PAY' })
                            }
                            className="btn-3d-royal min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0"
                          >
                            <ScanLine className="w-3.5 h-3.5" />
                            Scan Employer QR / PIN
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Employer Contact Status for Worker */}
                {job && (
                  <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    {employerPhoneLinks ? (
                      <>
                        <div className="text-xs text-slate-700 dark:text-slate-300 flex items-center gap-2 flex-wrap">
                          <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>Employer Contact:</span>
                          <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                            {employerPhoneLinks.display}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            · {isApproved ? 'Unlocked by approval' : 'Public contact'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <a
                            href={employerPhoneLinks.telHref}
                            className="min-h-[34px] px-3 py-1 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            Call
                          </a>
                          <a
                            href={employerPhoneLinks.whatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            WhatsApp
                          </a>
                        </div>
                      </>
                    ) : (
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {canSeeEmployerPhone
                            ? 'Employer has not listed a contact phone number yet.'
                            : 'Employer mobile number is private and unlocks automatically once they approve your application.'}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Mutual Reviews & Shift Summary for Completed Shifts */}
                {job && job.status === 'completed' && (
                  <MutualReviewSummaryCard
                    job={job}
                    myReview={myReview}
                    partnerReview={partnerReview}
                    partnerLabel="Employer"
                    partnerName={job.shopName || job.employerName}
                    onOpenPartnerHistory={() =>
                      onOpenProfileHistory(
                        job.employerId,
                        job.shopName || job.employerName,
                        unlockedEmployerPhone
                      )
                    }
                  />
                )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Side-by-Side Applicant Comparison Modal */}
      {(() => {
        const compareJob = compareJobId ? myPostedJobs.find((j) => j.id === compareJobId) || null : null;
        const compareApps = compareJob
          ? sortApplicationsWithVerifiedPriority(
              applications.filter((a) => a.jobId === compareJob.id),
              profiles,
              reviews
            )
          : [];
        return (
          <ApplicantCompareModal
            job={compareJob}
            applicants={compareApps}
            profiles={profiles}
            reviews={reviews}
            jobs={jobs}
            busyId={busyId}
            onClose={() => setCompareJobId(null)}
            onApproveHire={(job, app) => void handleHireClick(job, app)}
            onOpenProfileHistory={onOpenProfileHistory}
          />
        );
      })()}

      {/* Two-Way Unique Job QR/PIN Pass & Live Camera Scanner Modal */}
      <JobVerificationModal
        isOpen={Boolean(verifyModal)}
        onClose={() => setVerifyModal(null)}
        job={verifyModal?.job || null}
        mode={verifyModal?.mode || 'show_pass'}
        phase={verifyModal?.phase || 'CHK'}
        onNotify={onNotify}
        onVerify={async (payload) => {
          if (!verifyModal) return;
          if (verifyModal.phase === 'CHK' && onVerifyCheckIn) {
            await onVerifyCheckIn(verifyModal.job, payload);
          } else if (verifyModal.phase === 'PAY' && onVerifyEmployerPayout) {
            await onVerifyEmployerPayout(verifyModal.job, payload);
          }
        }}
      />
    </div>
  );
};
