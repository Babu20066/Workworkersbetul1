import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  GraduationCap,
  History,
  Image as ImageIcon,
  Lock,
  MapPin,
  MessageCircle,
  MessageSquare,
  Navigation,
  Pencil,
  Phone,
  Share2,
  ShieldCheck,
  Star,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { Job, PlatformCommerceConfig, PrivateUser, PublicProfile, Review } from '../types';
import { formatDistance, formatJobWage, getNativeDirectionsUrl, type Coordinates } from '../utils/geo';
import {
  buildJobSharePayload,
  computeJobMatch,
  computeTrustTier,
} from '../utils/marketplaceTrust';
import {
  checkJobApplicationEligibility,
  evaluateQualificationGate,
} from '../utils/commerceAndProfile';
import { buildPhoneActionLinks } from '../utils/mediaAndAudio';
import { JobStatusBanner } from './JobStatusBanner';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

interface JobDetailDrawerProps {
  job: Job | null;
  distanceKm: number | null;
  userCoords?: Coordinates | null;
  employerProfile?: PublicProfile | null;
  employerReviews: Review[];
  employerJobsCount?: number;
  currentProfile?: PublicProfile | null;
  currentPrivateUser?: PrivateUser | null;
  currentUserId: string | null;
  currentUserPhone?: string;
  isAdmin: boolean;
  alreadyApplied: boolean;
  hasApplicants?: boolean;
  isApprovedForJob?: boolean;
  isSaved: boolean;
  isConnectedEmployer: boolean;
  autoResumeApply?: boolean;
  onClose: () => void;
  onRequireAuth: (job?: Job) => void;
  onToggleSave: (jobId: string) => void;
  onApply: (job: Job, note: string, eta: string, workerPhone: string) => Promise<void>;
  onToggleConnect: (employerId: string, employerName: string) => Promise<void>;
  onEditJob?: (job: Job) => void;
  onOpenProfileHistory: (uid: string, name?: string, authorizedPhone?: string | null) => void;
  onOpenApplyPage?: (job: Job) => void;
  onOpenResume?: (uid: string) => void;
  onOpenKyc?: () => void;
  onOpenSubscriptions?: () => void;
  onOpenJobMessage?: (target: {
    jobId: string;
    jobTitle: string;
    recipientUid: string;
    recipientName: string;
  }) => void;
  commerceConfig?: PlatformCommerceConfig;
  appShareUrl?: string;
}

export const JobDetailDrawer: React.FC<JobDetailDrawerProps> = ({
  job,
  distanceKm,
  userCoords = null,
  employerProfile,
  employerReviews,
  employerJobsCount = 0,
  currentProfile = null,
  currentPrivateUser = null,
  currentUserId,
  isAdmin,
  alreadyApplied,
  hasApplicants = false,
  isApprovedForJob = false,
  isSaved,
  isConnectedEmployer,
  onClose,
  onToggleSave,
  onToggleConnect,
  onEditJob,
  onOpenProfileHistory,
  onOpenApplyPage,
  onOpenResume,
  onOpenKyc,
  onOpenSubscriptions,
  onOpenJobMessage,
  commerceConfig,
  appShareUrl,
}) => {
  const [copied, setCopied] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    setLightboxIndex(null);
  }, [job?.id]);

  const photos = job?.workPhotos || [];

  useEffect(() => {
    if (lightboxIndex === null || photos.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % photos.length));
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + photos.length) % photos.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, photos.length]);

  if (!job) return null;

  const isOwnJob = currentUserId === job.employerId;
  const canApply = job.status === 'open' && !alreadyApplied && (!isOwnJob || isAdmin);
  const isContactPublic = job.contactVisibility === 'public';
  const canViewEmployerContact =
    isContactPublic || isOwnJob || isAdmin || isApprovedForJob;

  const unlockedEmployerPhone = canViewEmployerContact
    ? job.employerContactPhone || employerProfile?.socialWhatsApp || null
    : null;
  const phoneLinks = buildPhoneActionLinks(
    unlockedEmployerPhone,
    `Hi ${job.employerName}, I saw "${job.title}" (${job.shopName}) on Work Workers.`
  );

  const avgRating =
    employerReviews.length > 0
      ? (
          employerReviews.reduce((acc, r) => acc + r.rating, 0) / employerReviews.length
        ).toFixed(1)
      : null;

  const wage = formatJobWage(job);
  const sharePayload = buildJobSharePayload(job, appShareUrl);
  const shareText = sharePayload.shareText;
  const shareUrl = sharePayload.deepLink || `${window.location.origin}/?job=${job.id}`;
  const employerTrust = computeTrustTier({
    verificationStatus: employerProfile?.verificationStatus,
    isVerified: job.employerVerified,
    completedJobs: employerJobsCount,
    ratingAvg: avgRating ? Number(avgRating) : employerProfile?.ratingAvg,
    ratingCount: employerReviews.length,
  });
  const matchInfo = computeJobMatch({
    job,
    workerProfile: currentProfile,
    userCoords: null,
  });

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: job.title, text: shareText, url: shareUrl });
        return;
      } catch {
        // Fallback to menu
      }
    }
    setShowShareMenu((v) => !v);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${shareText} — ${shareUrl}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const qualGate = evaluateQualificationGate(
    job,
    currentProfile?.qualifications,
    Boolean(currentProfile?.isAdmin || currentPrivateUser?.isAdmin)
  );
  const requiredQualLabels = qualGate.requiredLabels;
  const eligibility = checkJobApplicationEligibility(
    currentProfile,
    currentPrivateUser,
    commerceConfig
  );

  const directionsUrl = getNativeDirectionsUrl({
    lat: job.lat,
    lng: job.lng,
    label: job.shopName || job.title,
    origin: userCoords,
  });

  return (
    <>
      <OverlayPortal>
        <div
          className={`fixed inset-0 ${OVERLAY_Z.drawer} flex items-end sm:items-stretch sm:justify-end bg-slate-950/60`}
          onClick={onClose}
        >
        <div
          className="w-full sm:max-w-lg h-[92vh] sm:h-full rounded-t-3xl sm:rounded-none bg-white dark:bg-slate-900 sm:border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 sm:hidden shrink-0" />
          <div className="flex items-start justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <div className="min-w-0">
              <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                <span className="capitalize font-medium text-slate-700 dark:text-slate-300">
                  {job.category === 'other'
                    ? (job.customCategory ||
                        (typeof job.extra?.customCategory === 'string'
                          ? job.extra.customCategory
                          : '')
                      ).trim() || 'Other'
                    : job.category}
                </span>
                <span aria-hidden="true">·</span>
                <span>{job.city}</span>
                {distanceKm !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatDistance(distanceKm)}</span>
                  </>
                )}
              </div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">
                {job.title}
              </h2>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onToggleSave(job.id)}
                className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center transition-colors ${
                  isSaved
                    ? 'brand-soft'
                    : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                aria-label={isSaved ? 'Remove bookmark' : 'Save job'}
                title={isSaved ? 'Saved' : 'Save job'}
              >
                <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close job details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Prominent Current Job Status Highlight Strip */}
          <JobStatusBanner
            jobStatus={job.status}
            escrowStatus={job.escrowStatus}
            applicationStatus={
              isApprovedForJob
                ? job.status === 'completed'
                  ? 'completed'
                  : 'accepted'
                : alreadyApplied
                ? 'pending'
                : undefined
            }
            assignedWorkerName={job.assignedWorkerName}
            compact
          />

          <div className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5 space-y-6">
            {/* Pay & Escrow Summary Strip */}
            <div className="grid grid-cols-3 gap-3 pb-5 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Compensation</div>
                <div className="font-mono text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {wage.primary}
                </div>
                <div className="text-[11px] text-slate-500">/ {wage.periodLabel}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Payment Safety</div>
                <div className="text-xs font-semibold mt-1 flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  {job.escrowStatus === 'funded'
                    ? 'Escrow Funded'
                    : job.escrowStatus === 'released'
                    ? 'Paid & Released'
                    : 'Locked on Hire'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Openings &amp; Shift</div>
                <div className="text-xs font-medium text-slate-800 dark:text-slate-200 mt-1 flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-slate-400" />
                  {(() => {
                    const extraIds = Array.isArray(job.extra?.assignedWorkerIds)
                      ? job.extra.assignedWorkerIds.filter(Boolean).length
                      : 0;
                    const hired = Math.max(extraIds, job.assignedWorkerId ? 1 : 0);
                    const left = Math.max(0, (job.workersNeeded || 1) - hired);
                    return hired > 0 && left > 0
                      ? `${left}/${job.workersNeeded} spots left`
                      : `${job.workersNeeded} needed`;
                  })()}
                </div>
                <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                  <Clock className="w-3 h-3" />
                  {job.shiftTime}
                </div>
              </div>
            </div>

            {/* Transparent Trust & Match Summary */}
            {(matchInfo.highlights.length > 0 || distanceKm !== null) && (
              <div className="rounded-xl border border-blue-200/80 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/25 px-4 py-3 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
                    <BadgeCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    {matchInfo.fitLabel || employerTrust.label}
                  </span>
                  <span className={`text-[11px] font-semibold ${employerTrust.toneClass}`}>
                    {employerTrust.label}
                  </span>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5 flex-wrap">
                  {[
                    ...(job.employerVerified ? ['KYC Verified Employer'] : []),
                    ...(matchInfo.matchedSkills.length > 0
                      ? [`${matchInfo.matchedSkills.length}/${matchInfo.totalJobSkills} skills match`]
                      : []),
                    ...(distanceKm !== null ? [`${formatDistance(distanceKm)} away`] : []),
                    ...(job.escrowStatus === 'funded' ? ['Escrow Funded'] : []),
                  ].map((item, idx) => (
                    <React.Fragment key={item}>
                      {idx > 0 && <span aria-hidden="true">·</span>}
                      <span>{item}</span>
                    </React.Fragment>
                  ))}
                </div>
              </div>
            )}

            {/* Worksite / Job Photos Gallery */}
            {photos.length > 0 && (
              <div className="space-y-2.5 pb-5 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 brand-text" />
                    Work &amp; Site Photos ({photos.length})
                  </h3>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Tap to preview fullscreen
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {photos.map((photo, idx) => (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => setLightboxIndex(idx)}
                      className="group relative aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 text-left focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <img loading="lazy" decoding="async"
                        src={photo.url}
                        alt={photo.caption || `Work photo ${idx + 1}`}
                        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                       
                      />
                      {photo.caption && (
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent px-2.5 py-1.5">
                          <span className="text-[11px] text-white font-medium line-clamp-1">
                            {photo.caption}
                          </span>
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Employer Card with Full History Trigger */}
            <div className="space-y-3 pb-5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 flex-wrap">
                    <span className="truncate">{job.shopName}</span>
                    {job.employerVerified && (
                      <span className="inline-flex items-center gap-0.5 text-xs font-medium text-indigo-700 dark:text-indigo-400">
                        <BadgeCheck className="w-4 h-4" />
                        Verified
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                    <span>Posted by {job.employerName}</span>
                    {avgRating && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums text-amber-600 dark:text-amber-400 font-semibold">
                          <Star className="w-3.5 h-3.5 fill-current" />
                          {avgRating} ({employerReviews.length})
                        </span>
                      </>
                    )}
                    {employerJobsCount > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {employerJobsCount} {employerJobsCount === 1 ? 'job' : 'jobs'} posted
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {currentUserId && currentUserId !== job.employerId && (
                  <button
                    type="button"
                    onClick={() => void onToggleConnect(job.employerId, job.shopName)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      isConnectedEmployer
                        ? 'border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    {isConnectedEmployer ? 'Connected' : 'Connect'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onOpenProfileHistory(
                      job.employerId,
                      job.shopName || job.employerName,
                      unlockedEmployerPhone
                    )
                  }
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-between gap-2 transition-colors"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <History className="w-4 h-4 brand-text shrink-0" />
                    <span className="truncate">Work History &amp; Reviews</span>
                  </span>
                  <span className="brand-text shrink-0">→</span>
                </button>
                {onOpenResume && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenResume(job.employerId);
                    }}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <FileText className="w-4 h-4 brand-text shrink-0" />
                      <span className="truncate">View Public Resume</span>
                    </span>
                    <span className="brand-text shrink-0">→</span>
                  </button>
                )}
              </div>
              {!isOwnJob && onOpenJobMessage && (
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
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  <MessageSquare className="w-4 h-4 shrink-0" />
                  Message Employer (Instant Mobile Push)
                </button>
              )}
            </div>

            {/* Employer Contact Privacy & One-Tap Call / WhatsApp Panel */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  {phoneLinks ? (
                    <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  )}
                  Employer Contact
                </div>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {isOwnJob
                    ? isContactPublic
                      ? 'Visible to all'
                      : 'Hidden until approval'
                    : isContactPublic
                    ? 'Public contact'
                    : isApprovedForJob
                    ? 'Unlocked after approval'
                    : 'Locked until approval'}
                </span>
              </div>

              {phoneLinks ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {phoneLinks.display}
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={phoneLinks.telHref}
                      className="min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1.5 hover:opacity-90"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      Call
                    </a>
                    <a
                      href={phoneLinks.whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {canViewEmployerContact
                    ? 'Employer has not added a phone number for this listing yet.'
                    : 'Employer’s mobile number stays private until they review your profile & approve your application. When you apply, your mobile number is shared with this employer.'}
                </p>
              )}
            </div>

            {/* Work Description & Skills */}
            <div className="space-y-2.5">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Work Details
              </h3>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {job.description}
              </p>
              {job.skills && job.skills.length > 0 && (
                <div className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Skills: </span>
                  {job.skills.join(' · ')}
                </div>
              )}
              {(requiredQualLabels.length > 0 || job.qualificationNote) && (
                <div className="mt-2 rounded-xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/25 p-3 space-y-1">
                  <div className="text-xs font-semibold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                    <GraduationCap className="w-4 h-4 shrink-0" />
                    Required Qualification / Marksheet
                  </div>
                  {requiredQualLabels.length > 0 && (
                    <div className="text-xs text-slate-700 dark:text-slate-300">
                      {requiredQualLabels.join(' · ')}
                    </div>
                  )}
                  {job.qualificationNote && (
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      {job.qualificationNote}
                    </div>
                  )}
                  {currentUserId && requiredQualLabels.length > 0 && (
                    <div
                      className={`text-[11px] font-semibold pt-0.5 ${
                        qualGate.isApprovedMatch
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : qualGate.isPendingMatch
                            ? 'text-blue-700 dark:text-blue-400'
                            : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {qualGate.isApprovedMatch
                        ? 'Your verified profile qualification matches this job.'
                        : qualGate.isPendingMatch
                          ? 'Qualification added (Pending Admin Review) — ready to apply.'
                          : 'Required: Fill this qualification form on the next step before applying.'}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Exact Location & Directions */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 brand-text mt-0.5 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {job.address}
                    </div>
                    {job.landmark && (
                      <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        Landmark: {job.landmark}
                      </div>
                    )}
                    <div className="text-[11px] font-mono text-slate-400 mt-1 tabular-nums">
                      {job.lat.toFixed(5)}, {job.lng.toFixed(5)}
                    </div>
                  </div>
                </div>

                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  Directions
                </a>
              </div>
            </div>

            {/* Social Share Row */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Share this job with your network
                </span>
                <button
                  type="button"
                  onClick={() => void handleNativeShare()}
                  className="text-xs font-medium brand-text flex items-center gap-1 hover:underline"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share
                </button>
              </div>
              <div className={`flex flex-wrap gap-2 ${showShareMenu ? '' : ''}`}>
                <a
                  href={sharePayload.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Share on WhatsApp <ExternalLink className="w-3 h-3 opacity-80" />
                </a>
                <a
                  href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
                >
                  LinkedIn <ExternalLink className="w-3 h-3 opacity-60" />
                </a>
                <a
                  href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
                >
                  X / Twitter <ExternalLink className="w-3 h-3 opacity-60" />
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copied ? 'Copied' : 'Copy Link'}
                </button>
              </div>
            </div>

            {/* Dedicated Accept / Apply Page Launch Card */}
            {canApply ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3 bg-slate-50/80 dark:bg-slate-950/70">
                <div className="space-y-1">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Accept &amp; Apply for this Job
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {!currentUserId
                      ? 'Continue with Google and add your basic profile to apply for this job.'
                      : eligibility.eligible
                        ? 'You are eligible to apply for this job. Open the application page to confirm ETA & submit.'
                        : eligibility.reason}
                  </p>
                </div>

                {currentUserId && !eligibility.eligible && (
                  <div className="flex flex-wrap gap-2">
                    {eligibility.kycRequired && !eligibility.kycApproved && onOpenKyc && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenKyc();
                        }}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-xs font-semibold text-amber-800 dark:text-amber-300"
                      >
                        Verify Aadhaar KYC ({eligibility.kycStatus})
                      </button>
                    )}
                    {eligibility.membershipRequired && !eligibility.membershipActive && onOpenSubscriptions && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenSubscriptions();
                        }}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl border border-indigo-300 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-xs font-semibold text-indigo-800 dark:text-indigo-300"
                      >
                        Activate Pro Subscription ({eligibility.membershipStatus})
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    if (onOpenApplyPage) {
                      onOpenApplyPage(job);
                    }
                  }}
                  disabled={Boolean(currentUserId && !eligibility.eligible)}
                  className="brand-btn w-full min-h-[46px] px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  <span>
                    {!currentUserId
                      ? 'Continue to Accept & Apply (Registration Required)'
                      : eligibility.eligible
                        ? 'Accept & Apply for this Job'
                        : !eligibility.kycApproved && !eligibility.membershipActive
                          ? 'Aadhaar KYC + Pro Subscription Required'
                          : !eligibility.membershipActive
                            ? 'Pro Subscription Required to Apply'
                            : 'Aadhaar KYC Verification Required to Apply'}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            ) : alreadyApplied ? (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 p-3.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                {isApprovedForJob
                  ? 'You are approved for this job! Track your shift progress and payment under My Work & Hiring.'
                  : 'You have applied for this job. Your number was shared with the employer—track approval under My Work & Hiring.'}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-xs text-slate-600 dark:text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <span>
                  {isOwnJob
                    ? hasApplicants
                      ? 'Application request received — full editing is locked. Manage applicants or update location/contact details under My Work.'
                      : 'This is your job listing. Manage applicants under My Work & Hiring.'
                    : `Current job status: ${job.status}.`}
                </span>
                {isOwnJob &&
                  onEditJob &&
                  !hasApplicants &&
                  job.status !== 'completed' &&
                  job.status !== 'cancelled' &&
                  job.status !== 'in_progress' && (
                    <button
                      type="button"
                      data-testid="drawer-edit-job-btn"
                      onClick={() => {
                        onClose();
                        onEditJob(job);
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 shrink-0 self-start sm:self-auto"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit Job
                    </button>
                  )}
              </div>
            )}
          </div>
        </div>
      </div>
      </OverlayPortal>

      {/* Fullscreen Photo Lightbox */}
      {lightboxIndex !== null && photos[lightboxIndex] && (
        <OverlayPortal>
          <div
            className={`fixed inset-0 ${OVERLAY_Z.lightbox} bg-slate-950/90 backdrop-blur-xs flex flex-col items-center justify-center p-4`}
            onClick={() => setLightboxIndex(null)}
          >
          <div
            className="w-full max-w-4xl flex items-center justify-between text-white pb-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-xs font-mono tabular-nums text-slate-300">
              Photo {lightboxIndex + 1} / {photos.length}
              {photos[lightboxIndex].caption ? ` · ${photos[lightboxIndex].caption}` : ''}
            </div>
            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              className="min-w-[40px] min-h-[40px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
              aria-label="Close fullscreen preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            className="relative w-full max-w-4xl flex-1 flex items-center justify-center min-h-0"
            onClick={(e) => e.stopPropagation()}
          >
            {photos.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex((prev) =>
                    prev === null ? 0 : (prev - 1 + photos.length) % photos.length
                  )
                }
                className="absolute left-2 z-10 min-w-[44px] min-h-[44px] rounded-full bg-slate-900/80 hover:bg-slate-900 text-white flex items-center justify-center border border-white/15"
                aria-label="Previous photo"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            <img loading="lazy" decoding="async"
              src={photos[lightboxIndex].url}
              alt={photos[lightboxIndex].caption || `Work photo ${lightboxIndex + 1}`}
              className="max-h-[75vh] max-w-full rounded-xl object-contain shadow-2xl"
             
            />

            {photos.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex((prev) =>
                    prev === null ? 0 : (prev + 1) % photos.length
                  )
                }
                className="absolute right-2 z-10 min-w-[44px] min-h-[44px] rounded-full bg-slate-900/80 hover:bg-slate-900 text-white flex items-center justify-center border border-white/15"
                aria-label="Next photo"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>

          {photos.length > 1 && (
            <div
              className="flex items-center gap-2 pt-3 overflow-x-auto max-w-full"
              onClick={(e) => e.stopPropagation()}
            >
              {photos.map((photo, idx) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setLightboxIndex(idx)}
                  className={`w-14 h-11 rounded-lg overflow-hidden border-2 shrink-0 transition-opacity ${
                    idx === lightboxIndex
                      ? 'border-orange-500 opacity-100'
                      : 'border-transparent opacity-60 hover:opacity-90'
                  }`}
                >
                  <img loading="lazy" decoding="async"
                    src={photo.url}
                    alt={photo.caption || `Thumbnail ${idx + 1}`}
                    className="w-full h-full object-cover"
                   
                  />
                </button>
              ))}
            </div>
          )}
          </div>
        </OverlayPortal>
      )}
    </>
  );
};
