import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Briefcase,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FileText,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Instagram,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  Star,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  ASSETS,
  type Application,
  type InstantReferralRules,
  type Job,
  type PlatformCommerceConfig,
  type PublicProfile,
  type ReferralCommissionRecord,
  type Review,
} from '../types';
import { formatJobWage } from '../utils/geo';
import { computeTrustTier } from '../utils/marketplaceTrust';
import {
  buildReferralTree,
  DEFAULT_COMMERCE_CONFIG,
  getApprovedQualifications,
  getNetworkIdentityLabel,
  getPublicDisplayName,
  normalizeInstagramInput,
  normalizeWebsiteUrl,
  resolveEffectiveNetworkIdentity,
} from '../utils/commerceAndProfile';
import { formatAccountRoleLabel } from '../utils/accountRole';
import { buildPhoneActionLinks } from '../utils/mediaAndAudio';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';
import { ProfileReferralTreeSection, ProfileReferredByBanner } from './ProfileReferralTreeSection';

interface ProfileHistoryDrawerProps {
  targetUid: string | null;
  fallbackName?: string;
  authorizedPhone?: string | null;
  currentUid: string | null;
  profiles: PublicProfile[];
  jobs: Job[];
  applications: Application[];
  reviews: Review[];
  referralCommissions?: ReferralCommissionRecord[];
  commerceConfig?: PlatformCommerceConfig;
  instantReferralRules?: InstantReferralRules;
  appShareUrl?: string;
  isConnected?: boolean;
  isPinned?: boolean;
  onClose: () => void;
  onToggleConnect?: (profile: PublicProfile) => Promise<void>;
  onTogglePinWorker?: (profile: PublicProfile) => Promise<void>;
  onSelectJob?: (job: Job) => void;
  onInviteWorker?: (profile: PublicProfile) => void;
  onOpenResume?: (uid: string) => void;
  onInspectMember?: (uid: string) => void;
  onNotify?: (msg: string) => void;
}

function formatShortDate(iso?: string): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  return new Date(ts).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const ProfileHistoryDrawer: React.FC<ProfileHistoryDrawerProps> = ({
  targetUid,
  fallbackName,
  authorizedPhone,
  currentUid,
  profiles,
  jobs,
  applications,
  reviews,
  referralCommissions = [],
  commerceConfig = DEFAULT_COMMERCE_CONFIG,
  instantReferralRules,
  appShareUrl,
  isConnected = false,
  isPinned = false,
  onClose,
  onToggleConnect,
  onTogglePinWorker,
  onSelectJob,
  onInviteWorker,
  onOpenResume,
  onInspectMember,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'reviews' | 'given' | 'worked' | 'referrals'>('reviews');
  const [reviewRoleFilter, setReviewRoleFilter] = useState<'all' | 'worker' | 'employer'>('all');
  const [connecting, setConnecting] = useState(false);
  const [pinning, setPinning] = useState(false);

  useEffect(() => {
    setActiveTab('reviews');
    setReviewRoleFilter('all');
  }, [targetUid]);

  useEffect(() => {
    if (!targetUid) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [targetUid, onClose]);

  const profile = useMemo(
    () => (targetUid ? profiles.find((p) => p.uid === targetUid) || null : null),
    [profiles, targetUid]
  );

  const jobsGiven = useMemo(
    () => (targetUid ? jobs.filter((j) => j.employerId === targetUid) : []),
    [jobs, targetUid]
  );

  const jobsWorked = useMemo(() => {
    if (!targetUid) return [];
    const byAssigned = jobs.filter((j) => j.assignedWorkerId === targetUid);
    const seen = new Set(byAssigned.map((j) => j.id));
    const fromApps = applications
      .filter(
        (a) =>
          a.workerId === targetUid &&
          (a.status === 'accepted' || a.status === 'completed') &&
          !seen.has(a.jobId)
      )
      .map((a) => jobs.find((j) => j.id === a.jobId))
      .filter((j): j is Job => Boolean(j));
    return [...byAssigned, ...fromApps];
  }, [jobs, applications, targetUid]);

  const receivedReviews = useMemo(
    () =>
      targetUid
        ? reviews
            .filter((r) => r.targetUid === targetUid)
            .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''))
        : [],
    [reviews, targetUid]
  );

  const reviewWithRole = useMemo(() => {
    const givenIds = new Set(jobsGiven.map((j) => j.id));
    return receivedReviews.map((r) => ({
      review: r,
      asRole: givenIds.has(r.jobId) ? ('employer' as const) : ('worker' as const),
    }));
  }, [receivedReviews, jobsGiven]);

  const filteredReviews = useMemo(() => {
    if (reviewRoleFilter === 'all') return reviewWithRole;
    return reviewWithRole.filter((item) => item.asRole === reviewRoleFilter);
  }, [reviewWithRole, reviewRoleFilter]);

  const ratingStats = useMemo(() => {
    const counts: Record<1 | 2 | 3 | 4 | 5, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    let sum = 0;
    for (const r of receivedReviews) {
      const clamped = Math.max(1, Math.min(5, Math.round(r.rating))) as 1 | 2 | 3 | 4 | 5;
      counts[clamped] += 1;
      sum += r.rating;
    }
    const avg = receivedReviews.length > 0 ? sum / receivedReviews.length : profile?.ratingAvg || 0;
    const workerRevs = reviewWithRole.filter((x) => x.asRole === 'worker');
    const empRevs = reviewWithRole.filter((x) => x.asRole === 'employer');
    const workerAvg =
      workerRevs.length > 0
        ? workerRevs.reduce((acc, x) => acc + x.review.rating, 0) / workerRevs.length
        : 0;
    const employerAvg =
      empRevs.length > 0
        ? empRevs.reduce((acc, x) => acc + x.review.rating, 0) / empRevs.length
        : 0;
    return { counts, avg, total: receivedReviews.length, workerAvg, workerCount: workerRevs.length, employerAvg, employerCount: empRevs.length };
  }, [receivedReviews, reviewWithRole, profile?.ratingAvg]);

  const memberReferralTree = useMemo(
    () => buildReferralTree(targetUid || '', profiles, referralCommissions, 3),
    [targetUid, profiles, referralCommissions]
  );

  if (!targetUid) return null;

  const displayName = getPublicDisplayName(profile, fallbackName || 'Work Workers Member');
  const websiteHref = normalizeWebsiteUrl(profile?.websiteUrl || '');
  const igInfo = normalizeInstagramInput(
    profile?.instagramUrl || profile?.instagramHandle || profile?.socialInstagram || ''
  );
  const profilePhotos = profile?.profilePhotos || [];
  const qualifications = getApprovedQualifications(profile?.qualifications);
  const completedWorkedCount = Math.max(
    jobsWorked.filter((j) => j.status === 'completed').length,
    profile?.completedJobs || 0
  );
  const completedGivenCount = jobsGiven.filter((j) => j.status === 'completed').length;
  const trustTier = computeTrustTier({
    verificationStatus: profile?.verificationStatus,
    completedJobs: completedWorkedCount + completedGivenCount,
    ratingAvg: ratingStats.avg,
    ratingCount: ratingStats.total,
  });
  const phoneLinks = buildPhoneActionLinks(authorizedPhone);

  return (
    <OverlayPortal>
      <div
        className={`fixed inset-0 ${OVERLAY_Z.modal} flex items-end sm:items-stretch sm:justify-end bg-slate-950/60 backdrop-blur-xs`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-history-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl h-[92vh] sm:h-full rounded-t-3xl sm:rounded-none bg-white dark:bg-slate-900 sm:border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 sm:hidden shrink-0" />

        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <img loading="lazy" decoding="async"
              src={
                profile?.avatarUrl ||
                (resolveEffectiveNetworkIdentity(profile) === 'shop_owner'
                  ? ASSETS.employerAvatar
                  : ASSETS.workerAvatar)
              }
              alt={displayName}
              referrerPolicy="no-referrer"
              onError={(e) => {
                const fallback =
                  resolveEffectiveNetworkIdentity(profile) === 'shop_owner'
                    ? ASSETS.employerAvatar
                    : ASSETS.workerAvatar;
                if (e.currentTarget.src !== fallback) {
                  e.currentTarget.src = fallback;
                }
              }}
              className="w-12 h-12 rounded-xl object-cover bg-slate-100 dark:bg-slate-800 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2
                  id="profile-history-title"
                  className="font-display text-lg font-bold text-slate-900 dark:text-white truncate"
                >
                  {displayName}
                </h2>
                <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${trustTier.toneClass}`}>
                  {trustTier.isVerified && <BadgeCheck className="w-4 h-4" />}
                  {trustTier.label}
                </span>
                {isPinned && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    Pinned Priority
                  </span>
                )}
                {profile?.availableForWork && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Available Now
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap mt-0.5">
                {profile?.businessName && <span>{profile.businessName}</span>}
                {profile?.businessName && <span aria-hidden="true">·</span>}
                <span className="capitalize">
                  {profile?.isAdmin || profile?.role === 'admin'
                    ? 'Admin'
                    : `${formatAccountRoleLabel(profile?.role)} · ${getNetworkIdentityLabel(resolveEffectiveNetworkIdentity(profile))}`}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-0.5">
                  <MapPin className="w-3 h-3" />
                  {profile?.city || 'Betul, Madhya Pradesh'}
                </span>
                {profile?.createdAt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-0.5">
                      <Calendar className="w-3 h-3" />
                      Joined {formatShortDate(profile.createdAt)}
                    </span>
                  </>
                )}
              </div>
              {profile && currentUid && currentUid !== profile.uid && !profile.isAdmin && resolveEffectiveNetworkIdentity(profile) !== 'shop_owner' && (onInviteWorker || onTogglePinWorker) && (
                <div className="pt-2 flex flex-wrap items-center gap-2">
                  {onInviteWorker && (
                    <button
                      type="button"
                      onClick={() => onInviteWorker(profile)}
                      className="brand-btn min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Invite to Open Job
                    </button>
                  )}
                  {onTogglePinWorker && (
                    <button
                      type="button"
                      disabled={pinning}
                      onClick={async () => {
                        setPinning(true);
                        try {
                          await onTogglePinWorker(profile);
                        } finally {
                          setPinning(false);
                        }
                      }}
                      className={`min-h-[34px] px-3 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
                        isPinned
                          ? 'border-amber-400 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-amber-50/70 dark:hover:bg-amber-950/20'
                      }`}
                    >
                      <Star
                        className={`w-3.5 h-3.5 ${
                          isPinned ? 'fill-amber-500 text-amber-500' : 'text-amber-500'
                        }`}
                      />
                      {pinning ? 'Updating...' : isPinned ? 'Pinned Priority' : 'Pin Priority'}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            aria-label="Close profile history"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5 space-y-5">
          {/* Dedicated Full Public Resume & Marksheets CTA */}
          {onOpenResume && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenResume(targetUid);
              }}
              className="w-full min-h-[46px] px-4 py-3 rounded-xl border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/80 dark:bg-indigo-950/35 hover:bg-indigo-100/80 dark:hover:bg-indigo-950/55 text-left flex items-center justify-between gap-3 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg brand-bg text-white flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    View Full Resume &amp; Marksheets
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                    {qualifications.length > 0
                      ? `${qualifications.length} qualification${qualifications.length === 1 ? '' : 's'} with verifiable marksheet view · Printable PDF`
                      : 'Printable PDF resume, QR share, verified ratings & photo gallery'}
                  </div>
                </div>
              </div>
              <span className="text-xs font-bold brand-text shrink-0">Open →</span>
            </button>
          )}

          {/* Website & Instagram Links */}
          {(websiteHref || igInfo.url) && (
            <div className="flex flex-wrap items-center gap-2">
              {websiteHref && (
                <a
                  href={websiteHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5"
                >
                  <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span className="truncate max-w-[180px]">
                    {websiteHref.replace(/^https?:\/\//i, '')}
                  </span>
                  <ExternalLink className="w-3 h-3 opacity-60" />
                </a>
              )}
              {igInfo.url && (
                <a
                  href={igInfo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5"
                >
                  <Instagram className="w-3.5 h-3.5 text-pink-600 dark:text-pink-400" />
                  <span>{igInfo.handle || 'Instagram'}</span>
                  <ExternalLink className="w-3 h-3 opacity-60" />
                </a>
              )}
            </div>
          )}

          {/* Optional Profile Photos & Qualifications Quick Strip */}
          {(profilePhotos.length > 0 || qualifications.length > 0) && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                  {profilePhotos.length > 0 ? (
                    <ImageIcon className="w-3.5 h-3.5 brand-text" />
                  ) : (
                    <GraduationCap className="w-3.5 h-3.5 brand-text" />
                  )}
                  Portfolio &amp; Credentials
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {profilePhotos.length} photos · {qualifications.length} marksheets
                </span>
              </div>
              {profilePhotos.length > 0 && (
                <div className="grid grid-cols-4 gap-2">
                  {profilePhotos.slice(0, 4).map((photo) => (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => {
                        if (onOpenResume) {
                          onClose();
                          onOpenResume(targetUid);
                        }
                      }}
                      className="aspect-square rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900"
                    >
                      <img loading="lazy" decoding="async"
                        src={photo.url}
                        alt={photo.caption || displayName}
                        className="w-full h-full object-cover"
                       
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Authorized Direct Contact Strip */}
          {phoneLinks && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  Unlocked Contact Number
                </div>
                <div className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {phoneLinks.display}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={phoneLinks.telHref}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Phone className="w-3.5 h-3.5" />
                  Call Now
                </a>
                <a
                  href={phoneLinks.whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp
                </a>
              </div>
            </div>
          )}

          {/* Bio & Skills */}
          {(profile?.bio || (profile?.skills && profile.skills.length > 0)) && (
            <div className="space-y-2 pb-4 border-b border-slate-200 dark:border-slate-800">
              {profile.bio && (
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {profile.bio}
                </p>
              )}
              {profile.skills && profile.skills.length > 0 && (
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">Skills: </span>
                  {profile.skills.join(' · ')}
                </div>
              )}
              {profile && onToggleConnect && currentUid && currentUid !== profile.uid && (
                <div className="pt-1">
                  <button
                    type="button"
                    disabled={connecting}
                    onClick={async () => {
                      setConnecting(true);
                      try {
                        await onToggleConnect(profile);
                      } finally {
                        setConnecting(false);
                      }
                    }}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border ${
                      isConnected
                        ? 'border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {isConnected ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                    {isConnected ? 'Connected' : 'Connect'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Referred By Upline Lineage Strip */}
          {profile && !profile.isAdmin && !profile.isPrimeAdmin && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3.5 pb-3">
              <ProfileReferredByBanner
                targetProfile={profile}
                profiles={profiles}
                directReferralCount={memberReferralTree.level1.length}
                totalNetworkCount={memberReferralTree.totalMembers}
                onSelectMember={onInspectMember}
                onOpenReferralTree={() => setActiveTab('referrals')}
              />
            </div>
          )}

          {/* 4-Column Track Record Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Work Completed</div>
              <div className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {completedWorkedCount}
              </div>
              <div className="text-[11px] text-slate-400">As worker</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Jobs Given</div>
              <div className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {jobsGiven.length}
              </div>
              <div className="text-[11px] text-slate-400">{completedGivenCount} completed</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Average Rating</div>
              <div className="font-mono text-xl font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5 flex items-center gap-1">
                {ratingStats.total > 0 ? ratingStats.avg.toFixed(1) : '—'}
                {ratingStats.total > 0 && <Star className="w-4 h-4 fill-current" />}
              </div>
              <div className="text-[11px] text-slate-400">{ratingStats.total} reviews</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Availability</div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white mt-1.5">
                {profile?.availableForWork ? 'Available' : 'Standard'}
              </div>
              <div className="text-[11px] text-slate-400">
                {jobsGiven.filter((j) => j.status === 'open').length} open jobs
              </div>
            </div>
          </div>

          {/* 5-Star Rating Breakdown & Role Averages */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 pb-4 border-b border-slate-200 dark:border-slate-800 items-center">
            <div className="sm:col-span-5 space-y-1.5">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Rating Summary
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {ratingStats.total > 0 ? ratingStats.avg.toFixed(1) : 'New'}
                </span>
                {ratingStats.total > 0 && (
                  <span className="text-xs text-slate-500">out of 5.0</span>
                )}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 space-y-0.5">
                {ratingStats.workerCount > 0 && (
                  <div>
                    As Worker: <strong className="font-mono text-slate-800 dark:text-slate-200">{ratingStats.workerAvg.toFixed(1)} ★</strong> ({ratingStats.workerCount})
                  </div>
                )}
                {ratingStats.employerCount > 0 && (
                  <div>
                    As Employer: <strong className="font-mono text-slate-800 dark:text-slate-200">{ratingStats.employerAvg.toFixed(1)} ★</strong> ({ratingStats.employerCount})
                  </div>
                )}
                {ratingStats.total === 0 && (
                  <div>No completed shift ratings submitted yet.</div>
                )}
              </div>
            </div>

            <div className="sm:col-span-7 space-y-1.5">
              {([5, 4, 3, 2, 1] as const).map((star) => {
                const count = ratingStats.counts[star];
                const pct = ratingStats.total > 0 ? Math.round((count / ratingStats.total) * 100) : 0;
                return (
                  <div key={star} className="flex items-center gap-2 text-xs">
                    <span className="w-7 font-mono text-slate-600 dark:text-slate-400 tabular-nums shrink-0">
                      {star} ★
                    </span>
                    <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-500 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-8 text-right font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Segmented Section Tabs */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('reviews')}
              className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                activeTab === 'reviews'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Reviews ({receivedReviews.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('given')}
              className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                activeTab === 'given'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Jobs Given ({jobsGiven.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('worked')}
              className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                activeTab === 'worked'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Jobs Done ({jobsWorked.length})
            </button>
            {!profile?.isAdmin && !profile?.isPrimeAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('referrals')}
                className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  activeTab === 'referrals'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Referrals ({memberReferralTree.totalMembers})
              </button>
            )}
          </div>

          {/* TAB: INDIVIDUAL REVIEWS */}
          {activeTab === 'reviews' && (
            <div className="space-y-3">
              {receivedReviews.length > 0 && (
                <div className="flex items-center gap-1.5 text-xs">
                  {(['all', 'worker', 'employer'] as const).map((roleKey) => (
                    <button
                      key={roleKey}
                      type="button"
                      onClick={() => setReviewRoleFilter(roleKey)}
                      className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                        reviewRoleFilter === roleKey
                          ? 'brand-soft'
                          : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {roleKey === 'all'
                        ? 'All Reviews'
                        : roleKey === 'worker'
                        ? 'As Worker'
                        : 'As Employer'}
                    </button>
                  ))}
                </div>
              )}

              {filteredReviews.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  No individual reviews in this category yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredReviews.map(({ review, asRole }) => (
                    <div key={review.id} className="py-3.5 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {review.reviewerName}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                            <span>{review.jobTitle}</span>
                            <span aria-hidden="true">·</span>
                            <span>{asRole === 'employer' ? 'Rated as Employer' : 'Rated as Worker'}</span>
                            {review.createdAt && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{formatShortDate(review.createdAt)}</span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="inline-flex items-center gap-1 font-mono text-xs font-bold text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                          <Star className="w-3.5 h-3.5 fill-current" />
                          {review.rating.toFixed(1)}
                        </div>
                      </div>
                      {review.comment && (
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                          {review.comment}
                        </p>
                      )}
                      {review.tags && review.tags.length > 0 && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {review.tags.join(' · ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB: JOBS GIVEN (EMPLOYER HISTORY) */}
          {activeTab === 'given' && (
            jobsGiven.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No jobs posted by this member yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {jobsGiven.map((job) => (
                  <div key={job.id} className="py-3.5 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {job.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                        <span>{job.shopName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                          {formatJobWage(job).full}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{job.status.replace('_', ' ')}</span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {job.city} {job.createdAt ? `· ${formatShortDate(job.createdAt)}` : ''}
                      </div>
                    </div>
                    {onSelectJob && job.isPublic && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectJob(job);
                        }}
                        className="text-xs font-semibold brand-text hover:underline shrink-0"
                      >
                        View →
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )
          )}

          {/* TAB: JOBS DONE (WORKER HISTORY) */}
          {activeTab === 'worked' && (
            jobsWorked.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No completed or assigned shifts recorded for this member yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {jobsWorked.map((job) => (
                  <div key={job.id} className="py-3.5 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Briefcase className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{job.title}</span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                        <span>{job.shopName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                          {formatJobWage(job).full}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 capitalize text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3 h-3" />
                          {job.status.replace('_', ' ')}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}
          {/* TAB: REFERRAL LINEAGE & TREE */}
          {activeTab === 'referrals' && targetUid && (
            <ProfileReferralTreeSection
              targetUid={targetUid}
              targetProfile={profile}
              profiles={profiles}
              referralCommissions={referralCommissions}
              commerceConfig={commerceConfig}
              instantReferralRules={instantReferralRules}
              isOwnProfile={Boolean(currentUid && currentUid === targetUid)}
              appShareUrl={appShareUrl}
              compact
              onSelectMember={onInspectMember}
              onNotify={onNotify}
            />
          )}
        </div>
      </div>
      </div>
    </OverlayPortal>
  );
};
