import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  HardHat,
  History,
  Laptop,
  Mail,
  MessageSquare,
  Search,
  Send,
  Star,
  Store,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  ASSETS,
  NETWORK_IDENTITY_OPTIONS,
  type Connection,
  type Job,
  type LanguageCode,
  type NetworkIdentity,
  type PublicProfile,
  type Review,
} from '../types';
import {
  getNetworkIdentityLabel,
  getPublicDisplayName,
  isAdminProfile,
  resolveEffectiveNetworkIdentity,
} from '../utils/commerceAndProfile';
import { computeTrustTier, sortProfilesWithVerifiedPriority } from '../utils/marketplaceTrust';
import { computeProfileCompletion, evaluateMemberActivity } from '../utils/memberActivity';
import { ThemeStageBanner } from './ThemeStageBanner';

interface NetworkCardTheme {
  icon: React.ComponentType<{ className?: string }>;
  topBar: string;
  cardBorder: string;
  avatarRing: string;
  iconSolid: string;
  iconSubtle: string;
  tabActive: string;
  bannerBg: string;
  bannerBorder: string;
  text: string;
}

const NETWORK_IDENTITY_THEME: Record<NetworkIdentity, NetworkCardTheme> = {
  worker: {
    icon: HardHat,
    topBar: 'bg-amber-500 dark:bg-amber-500',
    cardBorder: 'border-amber-200/85 dark:border-amber-900/60',
    avatarRing: 'ring-2 ring-amber-500/30 dark:ring-amber-400/35',
    iconSolid: 'bg-amber-600 text-white shadow-xs',
    iconSubtle: 'bg-amber-100/85 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300',
    tabActive:
      'border-amber-400 dark:border-amber-600 bg-amber-50/90 dark:bg-amber-950/45 text-amber-900 dark:text-amber-200 ring-1 ring-amber-500/25 shadow-xs',
    bannerBg: 'bg-amber-50/80 dark:bg-amber-950/35',
    bannerBorder: 'border-amber-200 dark:border-amber-800/80',
    text: 'text-amber-700 dark:text-amber-400',
  },
  employee: {
    icon: Briefcase,
    topBar: 'bg-blue-600 dark:bg-blue-500',
    cardBorder: 'border-blue-200/85 dark:border-blue-900/60',
    avatarRing: 'ring-2 ring-blue-500/30 dark:ring-blue-400/35',
    iconSolid: 'bg-blue-600 text-white shadow-xs',
    iconSubtle: 'bg-blue-100/85 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300',
    tabActive:
      'border-blue-400 dark:border-blue-600 bg-blue-50/90 dark:bg-blue-950/45 text-blue-900 dark:text-blue-200 ring-1 ring-blue-500/25 shadow-xs',
    bannerBg: 'bg-blue-50/80 dark:bg-blue-950/35',
    bannerBorder: 'border-blue-200 dark:border-blue-800/80',
    text: 'text-blue-700 dark:text-blue-400',
  },
  shop_owner: {
    icon: Store,
    topBar: 'bg-emerald-600 dark:bg-emerald-500',
    cardBorder: 'border-emerald-200/85 dark:border-emerald-900/60',
    avatarRing: 'ring-2 ring-emerald-500/30 dark:ring-emerald-400/35',
    iconSolid: 'bg-emerald-600 text-white shadow-xs',
    iconSubtle: 'bg-emerald-100/85 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300',
    tabActive:
      'border-emerald-400 dark:border-emerald-600 bg-emerald-50/90 dark:bg-emerald-950/45 text-emerald-900 dark:text-emerald-200 ring-1 ring-emerald-500/25 shadow-xs',
    bannerBg: 'bg-emerald-50/80 dark:bg-emerald-950/35',
    bannerBorder: 'border-emerald-200 dark:border-emerald-800/80',
    text: 'text-emerald-700 dark:text-emerald-400',
  },
  contractor: {
    icon: Building2,
    topBar: 'bg-indigo-600 dark:bg-indigo-500',
    cardBorder: 'border-indigo-200/85 dark:border-indigo-900/60',
    avatarRing: 'ring-2 ring-indigo-500/30 dark:ring-indigo-400/35',
    iconSolid: 'bg-indigo-600 text-white shadow-xs',
    iconSubtle: 'bg-indigo-100/85 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300',
    tabActive:
      'border-indigo-400 dark:border-indigo-600 bg-indigo-50/90 dark:bg-indigo-950/45 text-indigo-900 dark:text-indigo-200 ring-1 ring-indigo-500/25 shadow-xs',
    bannerBg: 'bg-indigo-50/80 dark:bg-indigo-950/35',
    bannerBorder: 'border-indigo-200 dark:border-indigo-800/80',
    text: 'text-indigo-700 dark:text-indigo-400',
  },
  freelancer: {
    icon: Laptop,
    topBar: 'bg-rose-600 dark:bg-rose-500',
    cardBorder: 'border-rose-200/85 dark:border-rose-900/60',
    avatarRing: 'ring-2 ring-rose-500/30 dark:ring-rose-400/35',
    iconSolid: 'bg-rose-600 text-white shadow-xs',
    iconSubtle: 'bg-rose-100/85 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300',
    tabActive:
      'border-rose-400 dark:border-rose-600 bg-rose-50/90 dark:bg-rose-950/45 text-rose-900 dark:text-rose-200 ring-1 ring-rose-500/25 shadow-xs',
    bannerBg: 'bg-rose-50/80 dark:bg-rose-950/35',
    bannerBorder: 'border-rose-200 dark:border-rose-800/80',
    text: 'text-rose-700 dark:text-rose-400',
  },
};

interface NetworkViewProps {
  currentUid: string | null;
  currentProfile?: PublicProfile | null;
  language?: LanguageCode;
  profiles: PublicProfile[];
  connections: Connection[];
  reviews: Review[];
  jobs: Job[];
  pinnedWorkerIds?: ReadonlySet<string>;
  liveStatuses?: Record<
    string,
    {
      state?: 'online' | 'busy' | 'offline';
      availableForWork?: boolean;
      lastSeen?: number;
    }
  >;
  onRequireAuth: () => void;
  onToggleConnect: (target: PublicProfile) => Promise<void>;
  onTogglePinWorker?: (target: PublicProfile) => Promise<void>;
  onOpenProfileHistory: (uid: string, name?: string, authorizedPhone?: string | null) => void;
  onOpenResume?: (uid: string) => void;
  onToggleMyAvailability?: () => Promise<void>;
  onOpenInviteWorker?: (worker: PublicProfile) => void;
  onOpenDirectMessage?: (member: PublicProfile) => void;
}

export const NetworkView: React.FC<NetworkViewProps> = ({
  currentUid,
  currentProfile = null,
  language = 'en',
  profiles,
  connections,
  reviews,
  jobs,
  pinnedWorkerIds,
  liveStatuses,
  onRequireAuth,
  onToggleConnect,
  onTogglePinWorker,
  onOpenProfileHistory,
  onOpenResume,
  onToggleMyAvailability,
  onOpenInviteWorker,
  onOpenDirectMessage,
}) => {
  const isHi = language === 'hi';
  const [search, setSearch] = useState('');
  const [identityFilter, setIdentityFilter] = useState<'all' | NetworkIdentity>('all');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [rejectedOnly, setRejectedOnly] = useState(false);
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [pinningUid, setPinningUid] = useState<string | null>(null);
  const [togglingAvail, setTogglingAvail] = useState(false);

  const connectedUids = new Set(
    connections.filter((c) => c.followerUid === currentUid).map((c) => c.targetUid)
  );

  const activeProfiles = useMemo(
    () =>
      profiles.filter(
        (p) => p.accountStatus !== 'suspended' && !isAdminProfile(p)
      ),
    [profiles]
  );

  const identityCounts = useMemo(() => {
    const counts: Record<NetworkIdentity, number> = {
      worker: 0,
      employee: 0,
      shop_owner: 0,
      contractor: 0,
      freelancer: 0,
    };
    activeProfiles.forEach((p) => {
      const id = resolveEffectiveNetworkIdentity(p);
      counts[id] += 1;
    });
    return counts;
  }, [activeProfiles]);

  const sortedFiltered = useMemo(() => {
    const filtered = activeProfiles.filter((p) => {
      const effectiveIdentity = resolveEffectiveNetworkIdentity(p);
      if (identityFilter !== 'all' && effectiveIdentity !== identityFilter) return false;
      if (availableOnly && !evaluateMemberActivity(p).effectiveAvailable) return false;
      if (verifiedOnly && p.verificationStatus !== 'verified') return false;
      if (rejectedOnly && p.verificationStatus !== 'rejected') return false;
      if (pinnedOnly && !pinnedWorkerIds?.has(p.uid)) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const identityLabel = getNetworkIdentityLabel(effectiveIdentity);
        const hay = `${getPublicDisplayName(p)} ${p.displayName} ${p.email || ''} ${identityLabel} ${p.businessName || ''} ${p.city || ''} ${(p.skills || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    // Employer-pinned workers rank #1, followed by KYC-verified priority members
    return sortProfilesWithVerifiedPriority(filtered, reviews, jobs, pinnedWorkerIds);
  }, [activeProfiles, identityFilter, availableOnly, verifiedOnly, rejectedOnly, pinnedOnly, search, reviews, jobs, pinnedWorkerIds]);

  const verifiedCount = useMemo(
    () => activeProfiles.filter((p) => p.verificationStatus === 'verified').length,
    [activeProfiles]
  );
  const rejectedCount = useMemo(
    () => activeProfiles.filter((p) => p.verificationStatus === 'rejected').length,
    [activeProfiles]
  );
  const availableCount = useMemo(
    () => activeProfiles.filter((p) => evaluateMemberActivity(p).effectiveAvailable).length,
    [activeProfiles]
  );
  const pinnedCount = useMemo(
    () => activeProfiles.filter((p) => Boolean(pinnedWorkerIds?.has(p.uid))).length,
    [activeProfiles, pinnedWorkerIds]
  );

  const hasActiveFilters = Boolean(
    search.trim() || identityFilter !== 'all' || availableOnly || verifiedOnly || rejectedOnly || pinnedOnly
  );

  const resetAllFilters = () => {
    setSearch('');
    setIdentityFilter('all');
    setAvailableOnly(false);
    setVerifiedOnly(false);
    setRejectedOnly(false);
    setPinnedOnly(false);
  };

  const handleConnect = async (p: PublicProfile) => {
    if (!currentUid) {
      onRequireAuth();
      return;
    }
    setBusyUid(p.uid);
    try {
      await onToggleConnect(p);
    } finally {
      setBusyUid(null);
    }
  };

  const handleTogglePin = async (p: PublicProfile) => {
    if (!onTogglePinWorker) return;
    if (!currentUid) {
      onRequireAuth();
      return;
    }
    setPinningUid(p.uid);
    try {
      await onTogglePinWorker(p);
    } finally {
      setPinningUid(null);
    }
  };

  const handleMyAvailabilityClick = async () => {
    if (!onToggleMyAvailability) return;
    setTogglingAvail(true);
    try {
      await onToggleMyAvailability();
    } finally {
      setTogglingAvail(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <ThemeStageBanner
        variant="network"
        icon={<Users className="w-4 h-4 text-sky-300 shrink-0" />}
        title={isHi ? 'स्थानीय वर्कर और दुकानदार नेटवर्क' : 'Local Worker & Shop Network'}
        subtitle={
          isHi
            ? 'सत्यापित स्थानीय वर्कर, दुकानदार, कॉन्ट्रैक्टर और फ्रीलांसर से सीधे जुड़ें।'
            : 'Connect with verified local workers, shop owners, contractors, and freelancers ready for nearby shifts.'
        }
        metrics={
          <>
            <span className="font-mono text-sky-300 font-semibold">
              {activeProfiles.length} {isHi ? 'सदस्य' : 'Members'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{verifiedCount} {isHi ? 'सत्यापित' : 'Verified'}</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-300">
              {availableCount} {isHi ? 'अभी उपलब्ध' : 'Available Now'}
            </span>
            {pinnedCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-300">
                  {pinnedCount} {isHi ? 'पिन किए गए' : 'Pinned'}
                </span>
              </>
            )}
          </>
        }
        actions={
          currentUid && currentProfile && !isAdminProfile(currentProfile) && onToggleMyAvailability ? (
            <button
              type="button"
              disabled={togglingAvail}
              onClick={() => void handleMyAvailabilityClick()}
              className={`min-h-[42px] px-4 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                currentProfile.availableForWork
                  ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                  : 'border-white/25 bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <CheckCircle2
                className={`w-4 h-4 shrink-0 ${
                  currentProfile.availableForWork ? 'text-emerald-300' : 'text-slate-300'
                }`}
              />
              {togglingAvail
                ? isHi
                  ? 'अपडेट हो रहा है...'
                  : 'Updating Status...'
                : currentProfile.availableForWork
                ? isHi
                  ? 'मेरा स्टेटस: काम के लिए उपलब्ध'
                  : 'My Status: Available for Work'
                : isHi
                ? 'काम के लिए उपलब्ध सेट करें'
                : 'Set Available for Work'}
            </button>
          ) : undefined
        }
      />

      {/* Profile Identity Directory Tabs (Type-Wise Color Coded) */}
      <div
        role="tablist"
        aria-label="Filter network by member identity"
        className="flex items-center gap-2 overflow-x-auto pb-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={identityFilter === 'all'}
          onClick={() => setIdentityFilter('all')}
          className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors shrink-0 ${
            identityFilter === 'all'
              ? 'border-slate-900 dark:border-slate-100 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shadow-xs'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <span>{isHi ? 'सभी सदस्य' : 'All Members'}</span>
          <span className="font-mono tabular-nums text-[11px] opacity-80">
            ({activeProfiles.length})
          </span>
        </button>

        {NETWORK_IDENTITY_OPTIONS.map((opt) => {
          const active = identityFilter === opt.id;
          const theme = NETWORK_IDENTITY_THEME[opt.id];
          const Icon = theme.icon;
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setIdentityFilter(opt.id)}
              className={`min-h-[42px] pl-2 pr-3.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-all shrink-0 ${
                active
                  ? theme.tabActive
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <span
                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                  active ? theme.iconSolid : theme.iconSubtle
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </span>
              <span>{opt.label}</span>
              <span className="font-mono tabular-nums text-[11px] opacity-80">
                ({identityCounts[opt.id]})
              </span>
            </button>
          );
        })}
      </div>

      {/* Active Category Color Summary Bar */}
      {identityFilter !== 'all' && (() => {
        const activeTheme = NETWORK_IDENTITY_THEME[identityFilter];
        const ActiveIcon = activeTheme.icon;
        const activeOption =
          NETWORK_IDENTITY_OPTIONS.find((o) => o.id === identityFilter) ||
          NETWORK_IDENTITY_OPTIONS[0];
        return (
          <div
            className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${activeTheme.bannerBg} ${activeTheme.bannerBorder}`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${activeTheme.iconSolid}`}
              >
                <ActiveIcon className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`font-display text-sm font-bold ${activeTheme.text}`}>
                    {activeOption.label} Directory
                  </span>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span className="text-xs font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                    {sortedFiltered.length} shown
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                  {activeOption.description}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIdentityFilter('all')}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200/90 dark:border-slate-700 bg-white/85 dark:bg-slate-900/85 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Show All Types
            </button>
          </div>
        );
      })()}

      {/* Filter Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isHi
                ? 'नाम, वर्कर/दुकानदार, स्किल या शहर खोजें...'
                : 'Search name, Worker/Shop/Employee, skill, city...'
            }
            className="w-full min-h-[40px] pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
        </div>

        <button
          type="button"
          onClick={() => setAvailableOnly((v) => !v)}
          className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
            availableOnly
              ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300 font-semibold'
              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          {isHi ? 'अभी उपलब्ध' : 'Available Now'}
        </button>

        <button
          type="button"
          onClick={() => {
            setVerifiedOnly((v) => !v);
            setRejectedOnly(false);
          }}
          className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
            verifiedOnly
              ? 'brand-border brand-soft font-semibold'
              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <BadgeCheck className="w-3.5 h-3.5" />
          {isHi ? 'केवल सत्यापित' : 'Verified Only'}
        </button>

        <button
          type="button"
          onClick={() => {
            setRejectedOnly((v) => !v);
            setVerifiedOnly(false);
          }}
          className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
            rejectedOnly
              ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 font-semibold'
              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-red-50/60 dark:hover:bg-red-950/20'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
          {isHi ? 'अस्वीकृत KYC' : 'Rejected KYC'}
          {rejectedCount > 0 ? ` (${rejectedCount})` : ''}
        </button>

        {onTogglePinWorker && (
          <button
            type="button"
            onClick={() => setPinnedOnly((v) => !v)}
            className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              pinnedOnly
                ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-semibold'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${pinnedOnly || pinnedCount > 0 ? 'fill-amber-500 text-amber-500' : ''}`} />
            {isHi ? 'पिन किए गए' : 'Pinned Only'}
            {pinnedCount > 0 ? ` (${pinnedCount})` : ''}
          </button>
        )}
      </div>

      {sortedFiltered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
          <div className="text-sm text-slate-500 dark:text-slate-400">
            {activeProfiles.length === 0
              ? 'No community profiles synced yet. Tap Refresh or sign in to sync workers from Google Sheets.'
              : 'No community profiles match this filter yet.'}
          </div>
          {hasActiveFilters && activeProfiles.length > 0 && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="brand-btn min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold"
            >
              Reset All Filters ({activeProfiles.length} members)
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {sortedFiltered.map((member) => {
            const memberReviews = reviews.filter((r) => r.targetUid === member.uid);
            const avg =
              memberReviews.length > 0
                ? (
                    memberReviews.reduce((s, r) => s + r.rating, 0) / memberReviews.length
                  ).toFixed(1)
                : null;
            const jobsDone = Math.max(
              jobs.filter((j) => j.assignedWorkerId === member.uid && j.status === 'completed')
                .length,
              member.completedJobs || 0
            );
            const jobsGiven = jobs.filter((j) => j.employerId === member.uid).length;
            const trust = computeTrustTier({
              verificationStatus: member.verificationStatus,
              completedJobs: jobsDone + jobsGiven,
              ratingAvg: avg ? Number(avg) : member.ratingAvg,
              ratingCount: memberReviews.length,
            });
            const isConnected = connectedUids.has(member.uid);
            const isPinned = Boolean(pinnedWorkerIds?.has(member.uid));
            const isRejected = member.verificationStatus === 'rejected';
            const activity = evaluateMemberActivity(member);
            const completion = computeProfileCompletion(member);
            const isSelf = currentUid === member.uid;
            const effectiveIdentity = resolveEffectiveNetworkIdentity(member);
            const effectiveIdentityLabel = getNetworkIdentityLabel(effectiveIdentity);
            const identityTheme = NETWORK_IDENTITY_THEME[effectiveIdentity];
            const IdentityIcon = identityTheme.icon;
            const isShopOnly = effectiveIdentity === 'shop_owner';
            const canInvite = !isSelf && !isShopOnly && Boolean(onOpenInviteWorker);
            const canPin = !isSelf && !isShopOnly && Boolean(onTogglePinWorker);

            return (
              <div
                key={member.uid}
                className={`shine-card-3d texture-brushed-lux rounded-2xl border overflow-hidden flex flex-col justify-between card-elevate ${
                  isRejected
                    ? 'border-red-300 dark:border-red-800 bg-red-50/45 dark:bg-red-950/20 ring-1 ring-red-200/70 dark:ring-red-900/40'
                    : isPinned
                      ? 'bg-white dark:bg-slate-900 border-amber-300 dark:border-amber-800/80 ring-1 ring-amber-200/70 dark:ring-amber-900/40'
                      : `bg-white dark:bg-slate-900 ${identityTheme.cardBorder}`
                }`}
              >
                {/* Type-Wise Color Top Accent Strip */}
                <div
                  className={`h-1.5 w-full ${
                    isRejected ? 'bg-red-500 dark:bg-red-600' : identityTheme.topBar
                  }`}
                />

                <div className="density-pad flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  {/* Top Unboxed Priority & Availability Row */}
                  <div className="text-[11px] flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      {isPinned && (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                          <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500 shrink-0" />
                          Pinned Priority
                        </span>
                      )}
                      {isRejected ? (
                        <span className="inline-flex items-center gap-1 font-bold text-red-700 dark:text-red-300">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-red-600 dark:text-red-400" />
                          KYC Rejected
                        </span>
                      ) : (
                        <span className={`inline-flex items-center gap-1 font-semibold ${trust.toneClass}`}>
                          {trust.isVerified && <BadgeCheck className="w-3.5 h-3.5 shrink-0" />}
                          {trust.label}
                        </span>
                      )}
                    </div>
                    {(() => {
                      const rt = liveStatuses?.[member.uid];
                      const state = rt?.state;
                      const dotClass =
                        state === 'online'
                          ? 'bg-emerald-500 animate-pulse'
                          : state === 'busy'
                            ? 'bg-amber-500'
                            : activity.statusTone === 'active_green'
                              ? 'bg-emerald-500'
                              : 'bg-slate-400';
                      const textClass =
                        state === 'online'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : state === 'busy'
                            ? 'text-amber-700 dark:text-amber-400'
                            : activity.statusTone === 'active_green'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : activity.statusTone === 'inactive_slate'
                                ? 'text-slate-500 dark:text-slate-400'
                                : 'text-amber-700 dark:text-amber-400';
                      const label =
                        state === 'online'
                          ? isHi ? 'ऑनलाइन (लाइव)' : 'Online · Live'
                          : state === 'busy'
                            ? isHi ? 'व्यस्त (लाइव)' : 'Busy · Live'
                            : state === 'offline'
                              ? isHi ? 'ऑफलाइन' : 'Offline'
                              : activity.statusLabel;
                      return (
                        <span className={`inline-flex items-center gap-1.5 font-semibold ${textClass}`}>
                          <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
                          {label}
                        </span>
                      );
                    })()}
                  </div>

                  <div className="flex items-start gap-3">
                    <img loading="lazy" decoding="async"
                      src={
                        member.avatarUrl ||
                        (effectiveIdentity === 'shop_owner'
                          ? ASSETS.employerAvatar
                          : ASSETS.workerAvatar)
                      }
                      alt={getPublicDisplayName(member)}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const fallback =
                          effectiveIdentity === 'shop_owner'
                            ? ASSETS.employerAvatar
                            : ASSETS.workerAvatar;
                        if (e.currentTarget.src !== fallback) {
                          e.currentTarget.src = fallback;
                        }
                      }}
                      className={`w-12 h-12 rounded-xl object-cover bg-slate-100 shrink-0 ${identityTheme.avatarRing}`}
                    />
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenProfileHistory(member.uid, getPublicDisplayName(member), null)
                        }
                        className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 truncate hover:underline text-left w-full"
                      >
                        <span className="truncate">{getPublicDisplayName(member)}</span>
                      </button>
                      <div className="text-xs text-slate-500 truncate">
                        {member.businessName ? `${member.businessName} · ` : ''}
                        {member.city || 'Local'}
                      </div>
                      {member.email && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1 min-w-0">
                          <Mail className="w-3 h-3 shrink-0 text-slate-400" />
                          <span className="truncate">{member.email}</span>
                        </div>
                      )}
                      <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1.5 font-bold ${identityTheme.text}`}
                        >
                          <span
                            className={`w-5 h-5 rounded-md inline-flex items-center justify-center shrink-0 ${identityTheme.iconSubtle}`}
                          >
                            <IdentityIcon className="w-3 h-3" />
                          </span>
                          {effectiveIdentityLabel}
                        </span>
                        {avg && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400 inline-flex items-center gap-0.5 font-semibold">
                              <Star className="w-3 h-3 fill-current" />
                              {avg} ({memberReviews.length})
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Unboxed Work History Counts */}
                  <div className="text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums flex items-center gap-1.5 flex-wrap">
                    <span>
                      Done: <strong className="text-slate-900 dark:text-slate-100">{jobsDone}</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Given:{' '}
                      <strong className="text-slate-900 dark:text-slate-100">{jobsGiven}</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Reviews:{' '}
                      <strong className="text-slate-900 dark:text-slate-100">
                        {memberReviews.length}
                      </strong>
                    </span>
                  </div>

                  {member.bio && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {member.bio}
                    </p>
                  )}

                  {member.skills && member.skills.length > 0 && (
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {member.skills.slice(0, 4).join(' · ')}
                    </div>
                  )}

                  {/* Profile Completion Meter */}
                  <div className="space-y-1 pt-0.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">
                        Profile Status
                      </span>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          completion.percent >= 80
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : completion.percent >= 50
                              ? 'text-blue-700 dark:text-blue-400'
                              : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {completion.percent}% Complete
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          completion.percent >= 80
                            ? 'bg-emerald-500'
                            : completion.percent >= 50
                              ? 'bg-blue-500'
                              : 'bg-amber-500'
                        }`}
                        style={{ width: `${completion.percent}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenProfileHistory(member.uid, getPublicDisplayName(member), null)
                      }
                      className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap"
                    >
                      <History className="w-3.5 h-3.5 brand-text" />
                      History
                    </button>
                    {onOpenResume && (
                      <button
                        type="button"
                        onClick={() => onOpenResume(member.uid)}
                        className="min-h-[36px] px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/35 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/70 dark:hover:bg-indigo-950/60 flex items-center gap-1 whitespace-nowrap"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Resume
                      </button>
                    )}
                    {!isSelf && onOpenDirectMessage && (
                      <button
                        type="button"
                        onClick={() => onOpenDirectMessage(member)}
                        className="min-h-[36px] px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/35 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/60 flex items-center gap-1 whitespace-nowrap"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Chat
                      </button>
                    )}
                    {canPin && (
                      <button
                        type="button"
                        disabled={pinningUid === member.uid}
                        onClick={() => void handleTogglePin(member)}
                        title={
                          isPinned
                            ? 'Pinned to your priority workers — click to unpin'
                            : 'Pin / Star worker to always rank #1 for you'
                        }
                        className={`min-h-[36px] px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1 whitespace-nowrap transition-colors disabled:opacity-50 ${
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
                        {isPinned ? 'Pinned' : 'Pin'}
                      </button>
                    )}
                    {canInvite && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!currentUid) {
                            onRequireAuth();
                            return;
                          }
                          onOpenInviteWorker?.(member);
                        }}
                        className="min-h-[36px] px-2.5 py-1 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/35 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100/70 dark:hover:bg-blue-950/60 flex items-center gap-1 whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Invite
                      </button>
                    )}
                    {member.socialLinkedIn &&
                      (() => {
                        const raw = member.socialLinkedIn.trim();
                        const href = /^https?:\/\//i.test(raw)
                          ? raw
                          : `https://linkedin.com/in/${encodeURIComponent(raw.replace(/^@/, ''))}`;
                        return (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-slate-500 hover:text-blue-600 flex items-center gap-0.5 px-1"
                          >
                            LinkedIn <ExternalLink className="w-3 h-3" />
                          </a>
                        );
                      })()}
                  </div>

                  {!isSelf && (
                    <button
                      type="button"
                      disabled={busyUid === member.uid}
                      onClick={() => void handleConnect(member)}
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        isConnected
                          ? 'border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                          : 'brand-btn'
                      }`}
                    >
                      {isConnected ? (
                        <UserCheck className="w-3.5 h-3.5" />
                      ) : (
                        <UserPlus className="w-3.5 h-3.5" />
                      )}
                      {isConnected ? 'Connected' : 'Connect'}
                    </button>
                  )}
                </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
