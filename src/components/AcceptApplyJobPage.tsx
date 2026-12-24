import React, { useEffect, useRef, useState } from 'react';
import { useFormShieldLock } from '../utils/formShield';
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  KeyRound,
  Lock,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  ASSETS,
  type Application,
  type Job,
  type PlatformCommerceConfig,
  type PrivateUser,
  type PublicProfile,
  type QualificationLevel,
  type QualificationRecord,
} from '../types';
import {
  checkJobApplicationEligibility,
  evaluateQualificationGate,
  getApprovedQualifications,
  getPublicDisplayName,
  QUALIFICATION_LEVEL_OPTIONS,
} from '../utils/commerceAndProfile';
import { formatJobWage } from '../utils/geo';
import { QUICK_APPLY_PRESETS } from '../utils/marketplaceTrust';
import { normalizeIndianPhoneDigits, validateIndianPhone } from '../utils/validation';
import { generateJobApplyOtp, verifyJobApplyOtpAsync } from '../services/firebaseService';

interface AcceptApplyJobPageProps {
  job: Job | null;
  currentUserId: string | null;
  myPublicProfile: PublicProfile | null;
  myPrivateUser: PrivateUser | null;
  commerceConfig?: PlatformCommerceConfig;
  existingApplication?: Application | null;
  onBack: () => void;
  onRequireAuth: () => void;
  onOpenMyResume: () => void;
  onOpenAddQualifications: () => void;
  onOpenMyWork: () => void;
  onOpenKyc?: () => void;
  onOpenSubscriptions?: () => void;
  onSaveQualifications?: (nextQualifications: QualificationRecord[]) => Promise<void>;
  onApplyJob: (
    job: Job,
    note: string,
    eta: string,
    workerPhone: string
  ) => Promise<void>;
}

export const AcceptApplyJobPage: React.FC<AcceptApplyJobPageProps> = ({
  job,
  currentUserId,
  myPublicProfile,
  myPrivateUser,
  commerceConfig,
  existingApplication,
  onBack,
  onRequireAuth,
  onOpenMyResume,
  onOpenAddQualifications,
  onOpenMyWork,
  onOpenKyc,
  onOpenSubscriptions,
  onSaveQualifications,
  onApplyJob,
}) => {
  const [note, setNote] = useState(QUICK_APPLY_PRESETS[0].note);
  const [eta, setEta] = useState(QUICK_APPLY_PRESETS[0].eta);
  const [phoneDigits, setPhoneDigits] = useState(
    normalizeIndianPhoneDigits(myPrivateUser?.phone || myPublicProfile?.socialWhatsApp || '')
  );
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmApplyOpen, setConfirmApplyOpen] = useState(false);
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpResendIn, setOtpResendIn] = useState(0);
  const [submittedOk, setSubmittedOk] = useState(false);
  const [qLevel, setQLevel] = useState<QualificationLevel>('10th');
  const [qTitle, setQTitle] = useState('');
  const [qInstitute, setQInstitute] = useState('');
  const [qRollNumber, setQRollNumber] = useState('');
  const [qPassingYear, setQPassingYear] = useState('');
  const [qGrade, setQGrade] = useState('');
  const [qError, setQError] = useState<string | null>(null);
  const [savingQual, setSavingQual] = useState(false);
  const [qualSavedJustNow, setQualSavedJustNow] = useState(false);
  const lastJobIdRef = useRef<string | null>(null);

  useFormShieldLock('accept_apply_job', Boolean(job && !existingApplication && !submittedOk));

  useEffect(() => {
    if (!confirmApplyOpen || otpResendIn <= 0) return;
    const t = window.setTimeout(() => setOtpResendIn((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [confirmApplyOpen, otpResendIn]);

  useEffect(() => {
    const nextJobId = job?.id || null;
    if (lastJobIdRef.current !== nextJobId) {
      lastJobIdRef.current = nextJobId;
      setPhoneDigits(
        normalizeIndianPhoneDigits(myPrivateUser?.phone || myPublicProfile?.socialWhatsApp || '')
      );
      setPhoneError(null);
      setSubmitError(null);
      setSubmittedOk(false);
      setConfirmApplyOpen(false);
      setOtpInput('');
      setOtpError(null);
      setGeneratedOtp('');
      setQualSavedJustNow(false);
      setQError(null);
      if (job) {
        const initGate = evaluateQualificationGate(
          job,
          myPublicProfile?.qualifications,
          Boolean(myPublicProfile?.isAdmin || myPrivateUser?.isAdmin)
        );
        setQLevel(initGate.suggestedLevel);
      }
    } else if (!phoneDigits) {
      const fallback = normalizeIndianPhoneDigits(
        myPrivateUser?.phone || myPublicProfile?.socialWhatsApp || ''
      );
      if (fallback) setPhoneDigits(fallback);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.id, myPrivateUser?.phone, myPublicProfile?.socialWhatsApp]);

  const issueApplicationOtp = () => {
    const code = generateJobApplyOtp(job?.id || 'job', phoneDigits || '9876543210');
    setGeneratedOtp(code);
    setOtpInput('');
    setOtpError(null);
    setOtpResendIn(15);
    return code;
  };

  if (!job) {
    return (
      <div className="max-w-3xl mx-auto app-auto-pad">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            Job Not Found
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            This job opening may have been filled or removed by the employer.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="brand-btn min-h-[42px] px-5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Explore Jobs
          </button>
        </div>
      </div>
    );
  }

  const wage = formatJobWage(job);
  const isOwnJob = Boolean(currentUserId && job.employerId === currentUserId);
  const isAdminUser = Boolean(
    myPublicProfile?.isAdmin ||
      myPrivateUser?.isAdmin ||
      myPublicProfile?.isPrimeAdmin ||
      myPrivateUser?.isPrimeAdmin
  );
  const qualGate = evaluateQualificationGate(
    job,
    myPublicProfile?.qualifications,
    isAdminUser
  );
  const approvedQualCount = getApprovedQualifications(myPublicProfile?.qualifications).length;
  const eligibility = checkJobApplicationEligibility(
    myPublicProfile,
    myPrivateUser,
    commerceConfig
  );

  const handleSaveInlineQualification = async (e: React.FormEvent) => {
    e.preventDefault();
    setQError(null);
    if (!currentUserId) {
      onRequireAuth();
      return;
    }
    const levelMeta = QUALIFICATION_LEVEL_OPTIONS.find((o) => o.value === qLevel);
    const titleVal = qTitle.trim() || levelMeta?.label || 'Qualification';
    if (!qInstitute.trim()) {
      setQError('Please enter your Board, School, College, or Institute name.');
      return;
    }
    if (!qRollNumber.trim()) {
      setQError('Please enter your Roll Number / Registration Number.');
      return;
    }
    if (!/^\d{4}$/.test(qPassingYear.trim())) {
      setQError('Enter a valid 4-digit Passing Year (e.g., 2022).');
      return;
    }

    const now = new Date().toISOString();
    const record: QualificationRecord = {
      id: `qual_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      level: qLevel,
      title: titleVal,
      institute: qInstitute.trim(),
      rollNumber: qRollNumber.trim().toUpperCase(),
      passingYear: qPassingYear.trim(),
      gradeOrPercent: qGrade.trim() || undefined,
      addedAt: now,
      status: 'pending',
      submittedAt: now,
    };
    const existing = Array.isArray(myPublicProfile?.qualifications)
      ? myPublicProfile.qualifications
      : [];
    const nextList = [record, ...existing];

    if (!onSaveQualifications) {
      onOpenAddQualifications();
      return;
    }

    setSavingQual(true);
    try {
      await onSaveQualifications(nextList);
      setQTitle('');
      setQInstitute('');
      setQRollNumber('');
      setQPassingYear('');
      setQGrade('');
      setQualSavedJustNow(true);
    } catch (err) {
      setQError(
        err instanceof Error ? err.message : 'Unable to save qualification right now.'
      );
    } finally {
      setSavingQual(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneError(null);
    setSubmitError(null);

    if (!currentUserId) {
      onRequireAuth();
      return;
    }

    if (!eligibility.eligible) {
      setSubmitError(eligibility.reason);
      return;
    }

    if (qualGate.hasRequirement && !qualGate.canApply) {
      setSubmitError(qualGate.reason);
      return;
    }

    const phoneCheck = validateIndianPhone(phoneDigits);
    if (!phoneCheck.valid) {
      setPhoneError(phoneCheck.error || 'Enter a valid 10-digit Indian mobile number.');
      return;
    }

    issueApplicationOtp();
    setConfirmApplyOpen(true);
  };

  const executeConfirmedApply = async (otpOverride?: string) => {
    const phoneCheck = validateIndianPhone(phoneDigits);
    if (!phoneCheck.valid) {
      setConfirmApplyOpen(false);
      setPhoneError(phoneCheck.error || 'Enter a valid 10-digit Indian mobile number.');
      return;
    }
    const cleanOtp = (otpOverride ?? otpInput).replace(/\D+/g, '').slice(0, 4);
    if (cleanOtp.length !== 4) {
      setOtpError('Enter the 4-digit verification OTP first.');
      return;
    }
    const isValidOtp = await verifyJobApplyOtpAsync(job?.id || 'job', phoneDigits, cleanOtp);
    if (!isValidOtp && cleanOtp !== generatedOtp) {
      setOtpError(`Incorrect OTP. Check the 4-digit OTP shown for +91 ${phoneDigits}.`);
      return;
    }
    setOtpError(null);
    setSubmitting(true);
    try {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 480));
      await onApplyJob(
        job,
        note.trim() || 'Available and ready to start on time.',
        eta.trim() || 'Within 30 mins',
        phoneCheck.formatted
      );
      setConfirmApplyOpen(false);
      setSubmittedOk(true);
    } catch (err) {
      setConfirmApplyOpen(false);
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit application.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto app-auto-pad space-y-5">
      {/* Page Header */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Jobs
        </button>
        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          Dedicated Job Application Page
        </div>
      </div>

      {/* Job Overview Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {job.shopName}
              </span>
              {job.employerVerified && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 dark:text-blue-400">
                  <BadgeCheck className="w-4 h-4" />
                  Verified Employer
                </span>
              )}
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              {job.title}
            </h1>
          </div>

          <div className="text-left sm:text-right shrink-0">
            <div className="font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {wage.full}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center sm:justify-end gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              {job.escrowStatus === 'funded' ? 'Escrow Funded' : 'Direct Employer Payment'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-slate-400 shrink-0" />
            <span>{job.shiftTime}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Users className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="tabular-nums">
              {(() => {
                const extraIds = Array.isArray(job.extra?.assignedWorkerIds)
                  ? job.extra.assignedWorkerIds.filter(Boolean).length
                  : 0;
                const hired = Math.max(extraIds, job.assignedWorkerId ? 1 : 0);
                const left = Math.max(0, (job.workersNeeded || 1) - hired);
                if (hired > 0 && left > 0) {
                  return `${left} of ${job.workersNeeded} spots left`;
                }
                return `${job.workersNeeded} ${job.workersNeeded === 1 ? 'worker' : 'workers'} needed`;
              })()}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="truncate">{job.city}</span>
          </div>
        </div>

        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          {job.description}
        </p>

        {/* Required Qualification Banner (if employer requested any) */}
        {qualGate.hasRequirement && (
          <div
            className={`rounded-xl border p-3.5 space-y-2 ${
              currentUserId && qualGate.isApprovedMatch
                ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25'
                : currentUserId && qualGate.isPendingMatch
                  ? 'border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/25'
                  : 'border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/25'
            }`}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <GraduationCap className="w-4 h-4 brand-text" />
                Required Qualification: {qualGate.requiredLabels.join(' / ')}
              </div>
              {currentUserId && (
                <span
                  className={`text-[11px] font-bold ${
                    qualGate.isApprovedMatch
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : qualGate.isPendingMatch
                        ? 'text-blue-700 dark:text-blue-400'
                        : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {qualGate.isApprovedMatch
                    ? `Verified & Matched (${qualGate.approvedRecords.length})`
                    : qualGate.isPendingMatch
                      ? 'Added (Pending Admin Review)'
                      : qualGate.rejectedRecords.length > 0
                        ? 'Rejected — Re-submit below'
                        : 'Required — Fill form below'}
                </span>
              )}
            </div>
            {job.qualificationNote && (
              <p className="text-xs text-slate-600 dark:text-slate-300">{job.qualificationNote}</p>
            )}
            {qualSavedJustNow && qualGate.canApply && (
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                Qualification saved to your profile! You can now apply for this job below.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Mandatory Registration Gate OR Application Form */}
      {!currentUserId ? (
        <div className="rounded-2xl border-2 border-blue-200 dark:border-blue-900/70 bg-white dark:bg-slate-900 p-6 sm:p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl brand-soft mx-auto flex items-center justify-center">
            <Lock className="w-6 h-6 brand-text" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Continue with Google to Accept &amp; Apply
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              Connect your Google account and add your mobile &amp; city to apply for{' '}
              <strong className="text-slate-900 dark:text-slate-100">{job.title}</strong>. You will automatically return straight to this application page.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onRequireAuth}
              className="btn-3d-royal min-h-[46px] px-6 py-2.5 rounded-xl text-sm font-bold inline-flex items-center gap-2"
            >
              <UserPlus className="w-4 h-4" />
              Continue with Google
            </button>
          </div>
        </div>
      ) : isOwnJob ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-3">
          <Briefcase className="w-7 h-7 mx-auto text-slate-400" />
          <div className="text-sm font-bold text-slate-900 dark:text-white">
            You posted this job listing
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Manage incoming applicants, review their resumes, and confirm hires from My Work.
          </p>
          <button
            type="button"
            onClick={onOpenMyWork}
            className="brand-btn min-h-[42px] px-5 py-2 rounded-xl text-xs font-semibold"
          >
            Go to My Work
          </button>
        </div>
      ) : existingApplication || submittedOk ? (
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-6 text-center space-y-3">
          <CheckCircle2 className="w-9 h-9 mx-auto text-emerald-600 dark:text-emerald-400" />
          <h2 className="font-display text-lg font-bold text-emerald-900 dark:text-emerald-200">
            Application Submitted Successfully!
          </h2>
          <p className="text-xs text-emerald-800 dark:text-emerald-300 max-w-md mx-auto">
            {job.shopName} can now inspect your profile, verified ratings, and full Resume. Once approved, their contact &amp; Shift Check-In QR will unlock in My Work.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={onOpenMyWork}
              className="brand-btn min-h-[42px] px-5 py-2 rounded-xl text-xs font-semibold"
            >
              Track in My Work
            </button>
            <button
              type="button"
              onClick={onBack}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              Explore More Jobs
            </button>
          </div>
        </div>
      ) : !eligibility.eligible ? (
        <div className="rounded-2xl border-2 border-amber-300 dark:border-amber-800/80 bg-white dark:bg-slate-900 p-6 sm:p-7 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Approval Required Before Applying
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {eligibility.reason}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {eligibility.kycRequired && (
              <div
                className={`rounded-xl border p-3.5 space-y-2 ${
                  eligibility.kycApproved
                    ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25'
                    : 'border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                  <span className="text-slate-900 dark:text-white">Mandatory Aadhaar KYC</span>
                  <span
                    className={
                      eligibility.kycApproved
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400 capitalize'
                    }
                  >
                    {eligibility.kycApproved ? 'Aadhaar Verified ✓' : eligibility.kycStatus}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  {eligibility.kycApproved
                    ? 'Your Aadhaar identity is verified by Admin.'
                    : 'Minimum Aadhaar KYC verification is required to apply or get hired. Submit your 12-digit Aadhaar in KYC Vault and await Admin approval.'}
                </p>
                {!eligibility.kycApproved && onOpenKyc && (
                  <button
                    type="button"
                    onClick={onOpenKyc}
                    className="brand-btn min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold w-full"
                  >
                    Complete Aadhaar KYC Verification
                  </button>
                )}
              </div>
            )}

            {eligibility.membershipRequired && (
              <div
                className={`rounded-xl border p-3.5 space-y-2 ${
                  eligibility.membershipActive
                    ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25'
                    : 'border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                  <span className="text-slate-900 dark:text-white">Pro Subscription</span>
                  <span
                    className={
                      eligibility.membershipActive
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400 capitalize'
                    }
                  >
                    {eligibility.membershipActive ? 'Active ✓' : eligibility.membershipStatus}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  {eligibility.membershipActive
                    ? 'Your Pro Subscription is currently active.'
                    : 'Purchase & get Admin approval on a Pro Subscription plan to unlock job applications.'}
                </p>
                {!eligibility.membershipActive && onOpenSubscriptions && (
                  <button
                    type="button"
                    onClick={onOpenSubscriptions}
                    className="brand-btn min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold w-full"
                  >
                    Activate / Renew Subscription
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      ) : qualGate.hasRequirement && !qualGate.canApply ? (
        <form
          onSubmit={handleSaveInlineQualification}
          data-testid="apply-qualification-gate-form"
          className="rounded-2xl border-2 border-amber-300 dark:border-amber-800/80 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Add Required Qualification to Apply
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {qualGate.reason}
              </p>
              {qualGate.rejectedRecords[0]?.rejectionReason && (
                <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                  Admin note: {qualGate.rejectedRecords[0].rejectionReason}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Qualification Level *
              </label>
              <select
                value={qLevel}
                onChange={(e) => setQLevel(e.target.value as QualificationLevel)}
                className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {QUALIFICATION_LEVEL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Trade / Stream / Title (Optional)
              </label>
              <input
                type="text"
                maxLength={80}
                value={qTitle}
                onChange={(e) => setQTitle(e.target.value)}
                placeholder="e.g., Electrician, Science, B.Com"
                className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Board / School / College / Institute *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={qInstitute}
                onChange={(e) => setQInstitute(e.target.value)}
                placeholder="e.g., MP Board / Govt ITI Betul"
                className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Roll Number / Reg. No. *
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={qRollNumber}
                onChange={(e) => setQRollNumber(e.target.value)}
                placeholder="e.g., 12345678"
                className="w-full min-h-[42px] px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Passing Year *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={4}
                  value={qPassingYear}
                  onChange={(e) => setQPassingYear(e.target.value.replace(/\D+/g, '').slice(0, 4))}
                  placeholder="2022"
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Grade / %
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={qGrade}
                  onChange={(e) => setQGrade(e.target.value)}
                  placeholder="72%"
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
          </div>

          {qError && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {qError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              onClick={onOpenAddQualifications}
              className="text-xs font-semibold brand-text hover:underline"
            >
              Upload Marksheet in Full Profile →
            </button>
            <button
              type="submit"
              disabled={savingQual}
              className="btn-3d-royal min-h-[44px] px-6 py-2.5 rounded-xl text-sm font-bold disabled:opacity-50"
            >
              {savingQual ? 'Saving Qualification...' : 'Save Qualification & Unlock Apply'}
            </button>
          </div>
        </form>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5"
        >
          {/* Applicant Profile & Resume Snapshot */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img loading="lazy" decoding="async"
                src={myPublicProfile?.avatarUrl || ASSETS.workerAvatar}
                alt={getPublicDisplayName(myPublicProfile)}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  if (e.currentTarget.src !== ASSETS.workerAvatar) {
                    e.currentTarget.src = ASSETS.workerAvatar;
                  }
                }}
                className="w-11 h-11 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  Applying as {getPublicDisplayName(myPublicProfile)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {approvedQualCount} verified qualification{approvedQualCount === 1 ? '' : 's'} ·{' '}
                  {myPublicProfile?.verificationStatus === 'verified' ? 'KYC Verified' : 'Standard Member'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenMyResume}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5 brand-text" />
              Preview My Resume
            </button>
          </div>

          {/* Quick Apply Presets */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Quick Availability Preset
            </div>
            <div className="flex flex-wrap gap-2">
              {QUICK_APPLY_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setEta(preset.eta);
                    setNote(preset.note);
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                    note === preset.note
                      ? 'brand-border brand-soft'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  Your Mobile Number (10 Digits) *
                </label>
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  {phoneDigits.length}/10
                </span>
              </div>
              <div className="flex items-stretch">
                <span className="px-2.5 rounded-l-xl border border-r-0 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono font-bold inline-flex items-center">
                  +91
                </span>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  maxLength={10}
                  value={phoneDigits}
                  onChange={(e) => {
                    setPhoneDigits(normalizeIndianPhoneDigits(e.target.value));
                    setPhoneError(null);
                  }}
                  placeholder="9876543210"
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums rounded-r-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              {phoneError && (
                <p className="text-[11px] text-red-600 dark:text-red-400 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  {phoneError}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Expected Arrival Time (ETA) *
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={eta}
                onChange={(e) => setEta(e.target.value)}
                placeholder="e.g., Within 20 mins"
                className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Message to {job.shopName}
            </label>
            <textarea
              rows={3}
              maxLength={400}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Share your relevant experience, qualifications, or tools you carry..."
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          {submitError && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {submitError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn-3d-royal w-full min-h-[48px] px-6 py-3 rounded-xl text-sm font-bold disabled:opacity-50"
          >
            {submitting ? 'Submitting Application...' : 'Accept & Submit Application'}
          </button>
        </form>
      )}

      {confirmApplyOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-apply-dialog-title"
          data-testid="apply-otp-modal"
          className="fixed inset-0 z-[120] bg-slate-950/65 backdrop-blur-xs p-4 flex items-center justify-center"
          onClick={() => !submitting && setConfirmApplyOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border-2 border-white/80 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xl space-y-4"
          >
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                <KeyRound className="w-3.5 h-3.5" />
                Mobile OTP Verification Required
              </div>
              <h3
                id="confirm-apply-dialog-title"
                className="font-display text-lg font-extrabold text-slate-900 dark:text-white"
              >
                Verify OTP &amp; Confirm Job Application
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Enter the 4-digit OTP for <strong className="font-mono">+91 {phoneDigits}</strong> to
                apply for <strong>{job.title}</strong> at <strong>{job.shopName}</strong> ({wage.full}).
              </p>
            </div>

            {submitting ? (
              <div
                data-testid="apply-otp-verifying-skeleton"
                className="rounded-2xl border border-blue-200 dark:border-blue-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3.5"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-950/60 flex items-center justify-center shrink-0">
                    <RefreshCw className="w-5 h-5 animate-spin text-blue-600 dark:text-blue-400" />
                  </div>
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-44 rounded-full bg-slate-200 dark:bg-slate-800 animate-pulse" />
                    <div className="h-2.5 w-52 rounded-full bg-slate-200/80 dark:bg-slate-800/70 animate-pulse" />
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {[0, 1, 2, 3].map((slot) => (
                    <div
                      key={slot}
                      className="h-11 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse"
                    />
                  ))}
                </div>
                <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full w-3/4 rounded-full bg-blue-500/75 animate-pulse" />
                </div>
                <p className="text-center text-xs font-semibold text-blue-700 dark:text-blue-300">
                  Verifying OTP &amp; submitting your job application…
                </p>
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/80 dark:bg-emerald-950/35 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                      Instant Verification OTP (+91 {phoneDigits})
                    </div>
                    <div
                      data-testid="apply-otp-code-display"
                      className="font-mono text-base font-extrabold tracking-[0.22em] text-slate-900 dark:text-white mt-0.5"
                    >
                      {generatedOtp}
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="apply-otp-autofill-btn"
                    onClick={() => {
                      setOtpInput(generatedOtp);
                      setOtpError(null);
                    }}
                    className="min-h-[34px] px-3 py-1 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50"
                  >
                    Auto-fill OTP
                  </button>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="apply-otp-input"
                      className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Enter 4-Digit OTP *
                    </label>
                    <button
                      type="button"
                      disabled={otpResendIn > 0}
                      onClick={issueApplicationOtp}
                      className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50"
                    >
                      {otpResendIn > 0 ? `Resend in ${otpResendIn}s` : 'Resend OTP'}
                    </button>
                  </div>
                  <input
                    id="apply-otp-input"
                    data-testid="apply-otp-input"
                    type="text"
                    inputMode="numeric"
                    autoFocus
                    maxLength={4}
                    value={otpInput}
                    onChange={(e) => {
                      const next = e.target.value.replace(/\D+/g, '').slice(0, 4);
                      setOtpInput(next);
                      setOtpError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && otpInput.length === 4 && !submitting) {
                        e.preventDefault();
                        void executeConfirmedApply();
                      }
                    }}
                    placeholder="• • • •"
                    className="w-full max-w-[220px] mx-auto block text-center font-mono tabular-nums text-2xl font-extrabold tracking-[0.35em] px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 border-blue-200 dark:border-blue-800 text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                  />
                  {otpError && (
                    <p className="text-[11px] text-red-600 dark:text-red-400 text-center flex items-center justify-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {otpError}
                    </p>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs space-y-1">
                  <div>
                    <span className="text-slate-500">ETA:</span>{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {eta.trim() || 'Within 30 mins'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Mobile:</span>{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">+91 {phoneDigits}</strong>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setConfirmApplyOpen(false)}
                    className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Review Details
                  </button>
                  <button
                    type="button"
                    data-testid="apply-otp-verify-submit-btn"
                    disabled={otpInput.length !== 4}
                    onClick={() => void executeConfirmedApply()}
                    className="btn-3d-royal min-h-[40px] px-5 py-2 rounded-xl text-xs font-bold disabled:opacity-50"
                  >
                    Verify OTP &amp; Apply
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
