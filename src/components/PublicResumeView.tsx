import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Award,
  BadgeCheck,
  Briefcase,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Eye,
  FileImage,
  FileText,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Instagram,
  MapPin,
  Pencil,
  Printer,
  QrCode,
  RotateCcw,
  Share2,
  ShieldCheck,
  Star,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ASSETS,
  type InstantReferralRules,
  type Job,
  type PlatformCommerceConfig,
  type PublicProfile,
  type QualificationRecord,
  type ReferralCommissionRecord,
  type Review,
} from '../types';
import { isSafeHttpUrl } from '../services/appsScriptBackend';
import {
  buildResumeDeepLink,
  computeValiditySummary,
  DEFAULT_COMMERCE_CONFIG,
  getApprovedQualifications,
  getNetworkIdentityLabel,
  getPublicDisplayName,
  resolveEffectiveNetworkIdentity,
} from '../utils/commerceAndProfile';
import { formatAccountRoleLabel } from '../utils/accountRole';
import { buildDownloadableResumeHtml } from '../utils/fastOptimisticActions';
import { formatJobWage } from '../utils/geo';
import { computeTrustTier } from '../utils/marketplaceTrust';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';
import { ProfileCoverBanner } from './ProfileCoverBanner';
import { ProfileReferralTreeSection } from './ProfileReferralTreeSection';
import { resolveProfileCoverTheme } from '../utils/profileCoverTheme';

interface PublicResumeViewProps {
  profile: PublicProfile | null;
  jobs: Job[];
  reviews: Review[];
  profiles?: PublicProfile[];
  referralCommissions?: ReferralCommissionRecord[];
  commerceConfig?: PlatformCommerceConfig;
  instantReferralRules?: InstantReferralRules;
  appShareUrl?: string;
  isOwnProfile: boolean;
  onBack: () => void;
  onEditProfile?: () => void;
  onSelectMember?: (uid: string) => void;
  onNotify?: (msg: string) => void;
}

type ResumeDisplayMode = 'profile' | 'a4_preview';

export const PublicResumeView: React.FC<PublicResumeViewProps> = ({
  profile,
  jobs,
  reviews,
  profiles = [],
  referralCommissions = [],
  commerceConfig = DEFAULT_COMMERCE_CONFIG,
  instantReferralRules,
  appShareUrl,
  isOwnProfile,
  onBack,
  onEditProfile,
  onSelectMember,
  onNotify,
}) => {
  const [displayMode, setDisplayMode] = useState<ResumeDisplayMode>('profile');
  const [lightboxQual, setLightboxQual] = useState<QualificationRecord | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<{ url: string; caption?: string } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [shareOpen, setShareOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const resumeUrl = profile ? buildResumeDeepLink(profile.uid) : '';

  useEffect(() => {
    if (!shareOpen && displayMode !== 'a4_preview') return;
    if (!resumeUrl) return;
    let cancelled = false;
    QRCode.toDataURL(resumeUrl, {
      width: 220,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [shareOpen, displayMode, resumeUrl]);

  useEffect(() => {
    if (!lightboxQual && !lightboxPhoto && !shareOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxQual(null);
        setLightboxPhoto(null);
        setShareOpen(false);
        setZoom(1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxQual, lightboxPhoto, shareOpen]);

  if (!profile) {
    return (
      <div className="max-w-3xl mx-auto px-3 sm:px-5 py-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-3">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            Resume Profile Not Found
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            This member profile may be private or unavailable right now.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="brand-btn min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            Go Back
          </button>
        </div>
      </div>
    );
  }

  const displayName = getPublicDisplayName(profile);
  const coverThemeCfg = resolveProfileCoverTheme(profile.coverTheme);
  const memberReviews = reviews.filter((r) => r.targetUid === profile.uid);
  const avgRating =
    memberReviews.length > 0
      ? memberReviews.reduce((s, r) => s + r.rating, 0) / memberReviews.length
      : profile.ratingAvg || 0;

  const completedAsWorker = jobs.filter(
    (j) => j.assignedWorkerId === profile.uid && j.status === 'completed'
  );
  const postedByMember = jobs.filter((j) => j.employerId === profile.uid);
  const completedCount = Math.max(profile.completedJobs || 0, completedAsWorker.length);

  const trustTier = computeTrustTier({
    verificationStatus: profile.verificationStatus,
    completedJobs: completedCount,
    ratingAvg: avgRating,
    ratingCount: memberReviews.length || profile.ratingCount || 0,
  });

  const subValidity =
    profile.subscriptionStatus === 'active' && profile.subscriptionExpiresAt
      ? computeValiditySummary(profile.subscriptionStartsAt, profile.subscriptionExpiresAt)
      : null;
  const hasActivePro = Boolean(subValidity && subValidity.status === 'active');

  const allQualifications = Array.isArray(profile.qualifications) ? profile.qualifications : [];
  const qualifications = getApprovedQualifications(allQualifications);
  const unapprovedQualifications = allQualifications.filter((q) => q.status !== 'approved');
  const galleryPhotos = Array.isArray(profile.profilePhotos) ? profile.profilePhotos : [];
  const websiteHref = profile.websiteUrl && isSafeHttpUrl(profile.websiteUrl) ? profile.websiteUrl : '';
  const instagramHref =
    profile.instagramUrl && isSafeHttpUrl(profile.instagramUrl)
      ? profile.instagramUrl
      : profile.instagramHandle
      ? `https://instagram.com/${profile.instagramHandle.replace(/^@+/, '')}`
      : profile.socialInstagram
      ? `https://instagram.com/${profile.socialInstagram.replace(/^@+/, '')}`
      : '';
  const instagramLabel =
    profile.instagramHandle ||
    (profile.socialInstagram
      ? profile.socialInstagram.startsWith('@')
        ? profile.socialInstagram
        : `@${profile.socialInstagram}`
      : '');

  const roleLine =
    profile.isAdmin || profile.role === 'admin'
      ? 'Platform Admin'
      : `${formatAccountRoleLabel(profile.role)} · ${getNetworkIdentityLabel(resolveEffectiveNetworkIdentity(profile))}`;

  const bioSummary =
    profile.bio ||
    `Verified local ${resolveEffectiveNetworkIdentity(profile) === 'shop_owner' ? 'employer' : 'professional'} based in ${profile.city || 'India'}.`;

  const handleCopyResumeLink = async () => {
    try {
      await navigator.clipboard.writeText(resumeUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
      onNotify?.('Resume link copied.');
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadResumeHtml = () => {
    try {
      const html = buildDownloadableResumeHtml({
        displayName,
        roleLabel: roleLine,
        city: profile.city || 'India',
        bio: bioSummary,
        businessName: profile.businessName,
        skills: profile.skills || [],
        avgRating,
        reviewCount: memberReviews.length,
        completedCount,
        qualifications,
        completedJobs: completedAsWorker,
        reviews: memberReviews,
        resumeUrl,
        verifiedLabel: trustTier.isVerified ? trustTier.label : undefined,
        commerceConfig,
        profile,
      });
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      const slug = displayName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'member';
      anchor.href = url;
      anchor.download = `${slug}-verified-resume.html`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      onNotify?.('Resume downloaded (.html). Open or print to save as PDF anytime.');
    } catch {
      onNotify?.('Could not generate resume download. Try Print / PDF.');
    }
  };

  const isA4 = displayMode === 'a4_preview';

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-5 pt-2.5 sm:pt-4 pb-24 md:pb-6 space-y-3">
      {/* Compact Top Toolbar (Single Row on Desktop, Clean 2-Row Grid on Mobile, Hidden in Print) */}
      <div
        data-testid="resume-toolbar"
        className="no-print shadow-none flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 sm:px-3 sm:py-2"
      >
        <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Back</span>
          </button>

          {/* Segmented View Switcher: Profile View vs A4 Print Preview */}
          <div
            role="tablist"
            aria-label="Resume view mode"
            className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/90 dark:bg-slate-800/80 p-0.5 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={displayMode === 'profile'}
              data-testid="resume-mode-profile"
              onClick={() => setDisplayMode('profile')}
              className={`min-h-[32px] px-2.5 sm:px-3 rounded-[10px] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                displayMode === 'profile'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>Profile View</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={displayMode === 'a4_preview'}
              data-testid="resume-mode-a4"
              onClick={() => setDisplayMode('a4_preview')}
              className={`min-h-[32px] px-2.5 sm:px-3 rounded-[10px] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                displayMode === 'a4_preview'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>A4 Print Preview</span>
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-1.5 overflow-x-auto max-w-full">
          {isOwnProfile && onEditProfile && (
            <button
              type="button"
              onClick={onEditProfile}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Pencil className="w-3.5 h-3.5 shrink-0" />
              <span>Edit Profile</span>
            </button>
          )}
          <button
            type="button"
            data-testid="resume-share-btn"
            onClick={() => setShareOpen(true)}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <QrCode className="w-3.5 h-3.5 brand-text shrink-0" />
            <span>Share &amp; QR</span>
          </button>
          <button
            type="button"
            data-testid="resume-download-btn"
            onClick={handleDownloadResumeHtml}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Download</span>
          </button>
          <button
            type="button"
            data-testid="resume-print-btn"
            onClick={() => window.print()}
            className="brand-btn min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {/* Main Printable Resume Sheet (Adapts cleanly between Profile View & Professional A4 Print Preview) */}
      <article
        data-testid="resume-sheet"
        className={`resume-print-sheet overflow-hidden transition-colors ${
          isA4
            ? 'mx-auto max-w-[794px] rounded-xl border border-slate-300 bg-white text-slate-900 shadow-lg'
            : `rounded-2xl border ${coverThemeCfg.cardBorder} bg-white dark:bg-slate-900 shadow-xs`
        }`}
      >
        {/* Cover Banner (Profile View only, never printed on A4 paper) */}
        {!isA4 && (
          <div className="no-print">
            <ProfileCoverBanner
              theme={profile.coverTheme || 'indigo'}
              eyebrowText={
                profile.businessName ||
                (profile.isAdmin || profile.role === 'admin'
                  ? 'Admin'
                  : getNetworkIdentityLabel(resolveEffectiveNetworkIdentity(profile)))
              }
              metaText={profile.city || 'India'}
              size="resume"
            />
          </div>
        )}

        {/* Executive A4 Document Header vs Profile Header (Zero negative-margin overlap bug!) */}
        {isA4 ? (
          <header
            data-testid="resume-a4-header"
            className="px-6 sm:px-8 pt-6 pb-5 border-b-2 border-slate-900 bg-white text-slate-900"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <img loading="lazy" decoding="async"
                  src={profile.avatarUrl || ASSETS.workerAvatar}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    if (e.currentTarget.src !== ASSETS.workerAvatar) {
                      e.currentTarget.src = ASSETS.workerAvatar;
                    }
                  }}
                  className="w-18 h-18 rounded-xl object-cover border border-slate-300 bg-slate-100 shrink-0"
                />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-2xl font-extrabold text-slate-900 tracking-tight leading-tight">
                      {displayName}
                    </h1>
                    {trustTier.isVerified && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-800 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                        <BadgeCheck className="w-3.5 h-3.5" />
                        {trustTier.label}
                      </span>
                    )}
                    {hasActivePro && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                        <Crown className="w-3.5 h-3.5" />
                        {profile.subscriptionPlanName || 'Pro'}
                      </span>
                    )}
                  </div>
                  {profile.businessName && (
                    <div className="text-xs font-bold uppercase tracking-wide text-slate-700">
                      {profile.businessName}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                    <span className="capitalize">{roleLine}</span>
                    <span aria-hidden="true">·</span>
                    <span>{profile.city || 'India'}</span>
                    {websiteHref && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[11px] text-slate-700">
                          {websiteHref.replace(/^https?:\/\//i, '')}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Executive Verification Box + Tabular KPIs */}
              <div className="flex items-center gap-3 shrink-0 border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50">
                <div className="text-right space-y-0.5 font-mono tabular-nums text-xs">
                  <div className="text-slate-600">
                    Rating:{' '}
                    <strong className="text-slate-900">
                      {avgRating > 0 ? `${avgRating.toFixed(1)}/5` : 'New'}
                    </strong>{' '}
                    ({memberReviews.length})
                  </div>
                  <div className="text-slate-600">
                    Shifts: <strong className="text-emerald-700">{completedCount} completed</strong>
                  </div>
                  <div className="text-[10px] text-slate-500 uppercase tracking-wider">
                    ID: {profile.uid.slice(0, 8)}
                  </div>
                </div>
                {qrDataUrl && (
                  <img loading="lazy" decoding="async"
                    src={qrDataUrl}
                    alt="Verification QR"
                    className="w-12 h-12 rounded border border-slate-200 bg-white p-0.5 shrink-0"
                   
                  />
                )}
              </div>
            </div>
          </header>
        ) : (
          <div
            className={`px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 ${coverThemeCfg.cardHeaderBg}`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <img loading="lazy" decoding="async"
                src={profile.avatarUrl || ASSETS.workerAvatar}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  if (e.currentTarget.src !== ASSETS.workerAvatar) {
                    e.currentTarget.src = ASSETS.workerAvatar;
                  }
                }}
                className={`w-20 h-20 sm:w-22 sm:h-22 rounded-2xl object-cover border-4 border-white dark:border-slate-900 shadow-md ring-2 ${coverThemeCfg.ringAccent} bg-slate-100 shrink-0 -mt-10 sm:-mt-12 print:mt-0 relative z-10`}
              />
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                    {displayName}
                  </h1>
                  {trustTier.isVerified && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 dark:text-blue-400">
                      <BadgeCheck className="w-4 h-4" />
                      {trustTier.label}
                    </span>
                  )}
                  {hasActivePro && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-400">
                      <Crown className="w-4 h-4" />
                      {profile.subscriptionPlanName || 'Pro Member'}
                    </span>
                  )}
                </div>

                {profile.businessName && (
                  <div className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">
                    {profile.businessName}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1 capitalize">
                    <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                    {roleLine}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    {profile.city || 'India'}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums text-amber-600 dark:text-amber-400 font-semibold">
                    <Star className="w-3.5 h-3.5 fill-current" />
                    {avgRating > 0 ? avgRating.toFixed(1) : 'New'} ({memberReviews.length} reviews)
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {completedCount} completed shift{completedCount === 1 ? '' : 's'}
                  </span>
                </div>

                {(websiteHref || instagramHref) && (
                  <div className="flex flex-wrap items-center gap-3 pt-0.5">
                    {websiteHref && (
                      <a
                        href={websiteHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                      >
                        <Globe className="w-3.5 h-3.5" />
                        {websiteHref.replace(/^https?:\/\//i, '')}
                        <ExternalLink className="w-3 h-3 opacity-60" />
                      </a>
                    )}
                    {instagramHref && (
                      <a
                        href={instagramHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:underline"
                      >
                        <Instagram className="w-3.5 h-3.5" />
                        {instagramLabel || 'Instagram Profile'}
                        <ExternalLink className="w-3 h-3 opacity-60" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Resume Body (Tight, balanced spacing across web, A4 preview & print) */}
        <div className={isA4 ? 'p-6 sm:p-8 space-y-5 bg-white text-slate-900' : 'p-4 sm:p-6 space-y-5'}>
          {/* Summary & Core Skills */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 resume-print-avoid-break">
            <div className="md:col-span-2 space-y-1.5">
              <h2
                className={`font-display text-[11px] font-extrabold uppercase tracking-wider ${
                  isA4
                    ? 'text-slate-800 border-b border-slate-200 pb-1'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Professional Summary
              </h2>
              <p
                className={`text-xs sm:text-sm leading-relaxed ${
                  isA4 ? 'text-slate-700' : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {bioSummary}
              </p>
            </div>
            <div className="space-y-1.5">
              <h2
                className={`font-display text-[11px] font-extrabold uppercase tracking-wider ${
                  isA4
                    ? 'text-slate-800 border-b border-slate-200 pb-1'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Core Skills
              </h2>
              {profile.skills && profile.skills.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {profile.skills.map((skill) => (
                    <span
                      key={skill}
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                        isA4
                          ? 'border-slate-300 bg-slate-50 text-slate-800'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">General local work &amp; services</p>
              )}
            </div>
          </div>

          {/* Qualifications & Marksheets */}
          <section className="space-y-2.5 resume-print-avoid-break">
            <div
              className={`flex items-center justify-between gap-2 pb-1.5 border-b ${
                isA4 ? 'border-slate-300' : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <h2
                className={`font-display text-xs sm:text-sm font-bold flex items-center gap-1.5 ${
                  isA4 ? 'text-slate-900 uppercase tracking-wide' : 'text-slate-900 dark:text-white'
                }`}
              >
                <GraduationCap className="w-4 h-4 brand-text shrink-0" />
                Verified Qualifications &amp; Marksheets ({qualifications.length})
              </h2>
              {!isA4 && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400 no-print hidden sm:inline">
                  Click View Marksheet to inspect &amp; zoom
                </span>
              )}
            </div>

            {!isA4 && isOwnProfile && unapprovedQualifications.length > 0 && (
              <div className="no-print rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                {unapprovedQualifications.length} submitted qualification
                {unapprovedQualifications.length === 1 ? ' is' : 's are'} awaiting Admin approval and remain hidden from employers until approved.
              </div>
            )}

            {qualifications.length === 0 ? (
              <p className="text-xs text-slate-500">
                No Admin-approved educational marksheets or diplomas yet.
              </p>
            ) : isA4 ? (
              <div className="overflow-x-auto rounded-lg border border-slate-300">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-bold">
                    <tr>
                      <th className="px-3 py-2 border-b border-slate-300">Qualification</th>
                      <th className="px-3 py-2 border-b border-slate-300">Institute</th>
                      <th className="px-3 py-2 border-b border-slate-300">Roll No</th>
                      <th className="px-3 py-2 border-b border-slate-300">Year</th>
                      <th className="px-3 py-2 border-b border-slate-300 text-right">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-slate-800">
                    {qualifications.map((q) => (
                      <tr key={q.id}>
                        <td className="px-3 py-2 font-semibold">
                          {q.title}{' '}
                          <span className="font-mono text-[10px] uppercase text-slate-500">
                            ({q.level})
                          </span>
                        </td>
                        <td className="px-3 py-2">{q.institute}</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{q.rollNumber}</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{q.passingYear}</td>
                        <td className="px-3 py-2 font-mono tabular-nums text-right font-semibold text-emerald-700">
                          {q.gradeOrPercent || 'Verified'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                {qualifications.map((q) => (
                  <div
                    key={q.id}
                    className="px-3.5 py-3 bg-white dark:bg-slate-900/80 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Award className="w-4 h-4 brand-text shrink-0" />
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {q.title}
                        </span>
                        <span className="text-[11px] font-mono uppercase text-slate-500">
                          ({q.level})
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300">{q.institute}</div>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        <span>
                          Roll: <strong className="text-slate-900 dark:text-slate-100">{q.rollNumber}</strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Year: <strong className="text-slate-900 dark:text-slate-100">{q.passingYear}</strong>
                        </span>
                        {q.gradeOrPercent && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              Result:{' '}
                              <strong className="text-emerald-700 dark:text-emerald-400">
                                {q.gradeOrPercent}
                              </strong>
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 no-print">
                      {q.marksheetUrl ? (
                        <button
                          type="button"
                          onClick={() => {
                            setZoom(1);
                            setLightboxQual(q);
                          }}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <FileImage className="w-3.5 h-3.5" />
                          View Marksheet
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">No scan</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Completed Work History & Verified Reviews */}
          <section className="space-y-2.5 resume-print-avoid-break">
            <h2
              className={`font-display text-xs sm:text-sm font-bold flex items-center gap-1.5 pb-1.5 border-b ${
                isA4
                  ? 'border-slate-300 text-slate-900 uppercase tracking-wide'
                  : 'border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              Verified Work History &amp; Ratings
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* Completed Shifts */}
              <div
                className={`rounded-xl border p-3.5 space-y-2 ${
                  isA4 ? 'border-slate-300 bg-white !shadow-none' : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div
                  className={`text-[11px] font-bold uppercase tracking-wider ${
                    isA4 ? 'text-slate-600' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Completed Shifts ({completedAsWorker.length}) · Posted ({postedByMember.length})
                </div>
                {completedAsWorker.length === 0 && postedByMember.length === 0 ? (
                  <p className="text-xs text-slate-500">No platform shifts recorded yet.</p>
                ) : (
                  <div className={`divide-y ${isA4 ? 'divide-slate-200' : 'divide-slate-100 dark:divide-slate-800'}`}>
                    {completedAsWorker.slice(0, 5).map((j) => (
                      <div key={j.id} className="py-1.5 first:pt-0 last:pb-0">
                        <div className={`text-xs font-semibold ${isA4 ? 'text-slate-900' : 'text-slate-900 dark:text-slate-100'}`}>
                          {j.title}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center justify-between gap-2">
                          <span>
                            {j.shopName} · {j.city}
                          </span>
                          <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                            {formatJobWage(j).full}
                          </span>
                        </div>
                      </div>
                    ))}
                    {completedAsWorker.length === 0 &&
                      postedByMember.slice(0, 4).map((j) => (
                        <div key={j.id} className="py-1.5 first:pt-0 last:pb-0">
                          <div className={`text-xs font-semibold ${isA4 ? 'text-slate-900' : 'text-slate-900 dark:text-slate-100'}`}>
                            Employer: {j.title}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {j.shopName} · {j.city}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* Verified Reviews */}
              <div
                className={`rounded-xl border p-3.5 space-y-2 ${
                  isA4 ? 'border-slate-300 bg-white !shadow-none' : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div
                  className={`text-[11px] font-bold uppercase tracking-wider ${
                    isA4 ? 'text-slate-600' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Verified Reviews ({memberReviews.length})
                </div>
                {memberReviews.length === 0 ? (
                  <p className="text-xs text-slate-500">No reviews received yet.</p>
                ) : (
                  <div className={`divide-y ${isA4 ? 'divide-slate-200' : 'divide-slate-100 dark:divide-slate-800'}`}>
                    {memberReviews.slice(0, 4).map((rev) => (
                      <div key={rev.id} className="py-1.5 first:pt-0 last:pb-0 space-y-0.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className={`font-semibold ${isA4 ? 'text-slate-900' : 'text-slate-900 dark:text-slate-100'}`}>
                            {rev.reviewerName}
                          </span>
                          <span className="font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400">
                            {rev.rating}.0 ★
                          </span>
                        </div>
                        <p className={`text-[11px] leading-relaxed ${isA4 ? 'text-slate-700' : 'text-slate-600 dark:text-slate-300'}`}>
                          {rev.comment}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Optional Profile Showcase Photos (Profile mode only) */}
          {!isA4 && galleryPhotos.length > 0 && (
            <section className="space-y-2.5 resume-print-avoid-break">
              <h2 className="font-display text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5 pb-1.5 border-b border-slate-200 dark:border-slate-800">
                <ImageIcon className="w-4 h-4 brand-text" />
                Work &amp; Profile Showcase Photos ({galleryPhotos.length})
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {galleryPhotos.map((photo, idx) => (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => {
                      setZoom(1);
                      setLightboxPhoto({ url: photo.url, caption: photo.caption });
                    }}
                    className="group text-left rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                  >
                    <img loading="lazy" decoding="async"
                      src={photo.url}
                      alt={photo.caption || `Showcase photo ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-24 object-cover group-hover:scale-105 transition-transform"
                     
                    />
                    {photo.caption && (
                      <div className="px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300 truncate">
                        {photo.caption}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Referral Lineage & Network Tree (Profile mode only, never in print/A4 sheet) */}
          {!isA4 && !profile.isAdmin && !profile.isPrimeAdmin && (
            <section className="no-print space-y-2">
              <ProfileReferralTreeSection
                targetUid={profile.uid}
                targetProfile={profile}
                profiles={profiles}
                referralCommissions={referralCommissions}
                commerceConfig={commerceConfig}
                instantReferralRules={instantReferralRules}
                isOwnProfile={isOwnProfile}
                appShareUrl={appShareUrl}
                onSelectMember={onSelectMember}
                onNotify={onNotify}
              />
            </section>
          )}

          {/* Official Verification Footer (shown in A4 Preview & Print) */}
          <footer
            className={`pt-3 border-t text-[11px] flex flex-wrap items-center justify-between gap-2 ${
              isA4
                ? 'border-slate-300 text-slate-600 flex'
                : 'hidden print:flex border-slate-300 text-slate-600'
            }`}
          >
            <span>Verified Digital Resume · Work Workers Platform</span>
            <span className="font-mono break-all">{resumeUrl}</span>
          </footer>
        </div>
      </article>

      {/* Zoomable Marksheet / Photo Lightbox */}
      {(lightboxQual || lightboxPhoto) && (
        <OverlayPortal>
          <div
            onClick={() => {
              setLightboxQual(null);
              setLightboxPhoto(null);
              setZoom(1);
            }}
            className={`no-print fixed inset-0 ${OVERLAY_Z.lightbox} bg-slate-950/90 backdrop-blur-xs p-4 flex items-center justify-center`}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl rounded-2xl border border-slate-700 bg-slate-900 overflow-hidden shadow-2xl flex flex-col max-h-[92vh]"
            >
              <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-white">
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">
                    {lightboxQual ? `${lightboxQual.title} — Marksheet` : lightboxPhoto?.caption || 'Profile Photo'}
                  </div>
                  {lightboxQual && (
                    <div className="text-[11px] font-mono tabular-nums text-slate-300">
                      {lightboxQual.institute} · Roll No: {lightboxQual.rollNumber} · Passing Year: {lightboxQual.passingYear}
                      {lightboxQual.gradeOrPercent ? ` · ${lightboxQual.gradeOrPercent}` : ''}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                    className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center"
                    aria-label="Zoom out"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-mono tabular-nums px-2 text-slate-200">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
                    className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center"
                    aria-label="Zoom in"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom(1)}
                    className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center"
                    aria-label="Reset zoom"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLightboxQual(null);
                      setLightboxPhoto(null);
                      setZoom(1);
                    }}
                    className="w-9 h-9 rounded-lg bg-red-600/80 hover:bg-red-600 text-white flex items-center justify-center"
                    aria-label="Close lightbox"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto p-4 bg-slate-950 flex items-center justify-center">
                <img loading="lazy" decoding="async"
                  src={lightboxQual?.marksheetUrl || lightboxPhoto?.url || ''}
                  alt={lightboxQual?.title || 'Document preview'}
                  style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                  className="max-w-full max-h-[74vh] object-contain transition-transform duration-150 rounded-lg"
                 
                />
              </div>
            </div>
          </div>
        </OverlayPortal>
      )}

      {/* Share Resume Link & QR Modal */}
      {shareOpen && (
        <OverlayPortal>
          <div
            onClick={() => setShareOpen(false)}
            className={`no-print fixed inset-0 ${OVERLAY_Z.modal} bg-slate-950/70 backdrop-blur-xs p-4 flex items-center justify-center`}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Share Digital Resume &amp; QR
                </div>
                <button
                  type="button"
                  onClick={() => setShareOpen(false)}
                  className="w-9 h-9 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {qrDataUrl && (
                <div className="flex flex-col items-center p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                  <img loading="lazy" decoding="async" src={qrDataUrl} alt="Resume QR Code" className="w-48 h-48 rounded-lg bg-white p-2" />
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mt-2">
                    Scan to view {displayName}&apos;s Verified Resume
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-700 dark:text-slate-300 break-all">
                {resumeUrl}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyResumeLink()}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  {copiedLink ? 'Link Copied' : 'Copy Resume Link'}
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `📄 View ${displayName}'s Verified Digital Resume & Qualifications:\n${resumeUrl}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="brand-btn min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Share2 className="w-4 h-4" />
                  WhatsApp Share
                </a>
              </div>
            </div>
          </div>
        </OverlayPortal>
      )}
    </div>
  );
};
