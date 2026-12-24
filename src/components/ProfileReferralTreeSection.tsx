import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  GitBranch,
  GitFork,
  List,
  MessageCircle,
  Network,
  Search,
  Share2,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  ASSETS,
  type InstantReferralRules,
  type PlatformCommerceConfig,
  type PrivateUser,
  type PublicProfile,
  type ReferralCommissionRecord,
} from '../types';
import {
  buildReferralShareLink,
  buildReferralTree,
  generatePermanentReferralCode,
  getPublicDisplayName,
  type ReferralTreeNode,
} from '../utils/commerceAndProfile';
import { formatINR } from '../utils/geo';

export type ProfileReferralViewMode = 'tree' | 'visual' | 'list';
type LevelFilter = 'all' | '1' | '2' | '3';

export interface ResolvedUplineMember {
  level: 1 | 2 | 3;
  uid: string;
  displayName: string;
  city: string;
  avatarUrl?: string;
  role: PublicProfile['role'];
  referralCode?: string;
  isVerified: boolean;
  profile: PublicProfile | null;
}

function formatShortDate(iso?: string): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '—';
  return new Date(ts).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Resolves up to 3 levels of upline referrers (L1 Direct -> L2 Grand-Referrer -> L3 Top-Referrer)
 * using both referredByUid and fallback matching via referredByCode.
 */
export function resolveUplineChain(
  targetProfile: PublicProfile | null,
  profiles: PublicProfile[],
  fallbackReferredByCode?: string
): ResolvedUplineMember[] {
  if (!targetProfile?.uid) return [];
  const byUid = new Map<string, PublicProfile>();
  const byCode = new Map<string, PublicProfile>();
  for (const p of profiles) {
    if (!p?.uid) continue;
    byUid.set(p.uid, p);
    const code = (p.referralCode || '').trim().toUpperCase();
    if (code) byCode.set(code, p);
  }

  const chain: ResolvedUplineMember[] = [];
  const visited = new Set<string>([targetProfile.uid]);
  let cursor: PublicProfile | null = targetProfile;
  const initialCode = String(fallbackReferredByCode || '').trim().toUpperCase();

  for (const level of [1, 2, 3] as const) {
    if (!cursor) break;
    const nextUid = String(cursor.referredByUid || '').trim();
    let upline: PublicProfile | undefined = nextUid ? byUid.get(nextUid) : undefined;
    if (!upline && level === 1 && initialCode) {
      upline = byCode.get(initialCode);
    }
    if (!upline) {
      // If we have a raw referredByUid or code even without profile hydration, show a clean L1 placeholder once
      if (level === 1 && (nextUid || initialCode) && nextUid !== targetProfile.uid) {
        chain.push({
          level: 1,
          uid: nextUid || '',
          displayName: initialCode ? `Member (${initialCode})` : 'Registered Referrer',
          city: '',
          role: 'user',
          referralCode: initialCode || undefined,
          isVerified: false,
          profile: null,
        });
      }
      break;
    }
    if (visited.has(upline.uid)) break;
    visited.add(upline.uid);

    chain.push({
      level,
      uid: upline.uid,
      displayName: getPublicDisplayName(upline, 'Work Workers Member'),
      city: upline.city || '',
      avatarUrl: upline.avatarUrl,
      role: upline.role,
      referralCode:
        upline.referralCode ||
        generatePermanentReferralCode(getPublicDisplayName(upline), upline.uid),
      isVerified: upline.verificationStatus === 'verified',
      profile: upline,
    });
    cursor = upline;
  }

  return chain;
}

function getLevelMeta(level: 1 | 2 | 3) {
  if (level === 1) {
    return {
      short: 'L1',
      label: 'Direct',
      textClass: 'text-emerald-700 dark:text-emerald-400',
      lineClass: 'border-emerald-300/80 dark:border-emerald-800/80',
    };
  }
  if (level === 2) {
    return {
      short: 'L2',
      label: 'Level 2',
      textClass: 'text-indigo-700 dark:text-indigo-400',
      lineClass: 'border-indigo-300/80 dark:border-indigo-800/80',
    };
  }
  return {
    short: 'L3',
    label: 'Level 3',
    textClass: 'text-amber-700 dark:text-amber-400',
    lineClass: 'border-amber-300/80 dark:border-amber-800/80',
  };
}

function filterNodes(
  nodes: ReferralTreeNode[],
  query: string,
  levelFilter: LevelFilter
): ReferralTreeNode[] {
  const q = query.trim().toLowerCase();
  const out: ReferralTreeNode[] = [];
  for (const node of nodes) {
    const filteredChildren = filterNodes(node.children, query, levelFilter);
    const matchesQuery =
      !q ||
      node.displayName.toLowerCase().includes(q) ||
      (node.city || '').toLowerCase().includes(q) ||
      (node.referralCode || '').toLowerCase().includes(q);
    const matchesLevel = levelFilter === 'all' || String(node.level) === levelFilter;
    if ((matchesQuery && matchesLevel) || filteredChildren.length > 0) {
      out.push({ ...node, children: filteredChildren });
    }
  }
  return out;
}

/**
 * Compact header strip showing who referred a member (used in Profile header & Profile drawer).
 */
export const ProfileReferredByBanner: React.FC<{
  targetProfile: PublicProfile | null;
  profiles: PublicProfile[];
  fallbackReferredByCode?: string;
  directReferralCount?: number;
  totalNetworkCount?: number;
  onSelectMember?: (uid: string) => void;
  onOpenReferralTree?: () => void;
}> = ({
  targetProfile,
  profiles,
  fallbackReferredByCode,
  directReferralCount = 0,
  totalNetworkCount = 0,
  onSelectMember,
  onOpenReferralTree,
}) => {
  const uplineChain = useMemo(
    () => resolveUplineChain(targetProfile, profiles, fallbackReferredByCode),
    [targetProfile, profiles, fallbackReferredByCode]
  );

  if (!targetProfile || targetProfile.isAdmin || targetProfile.isPrimeAdmin) return null;

  const directReferrer = uplineChain[0] || null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 mt-2.5 border-t border-slate-100 dark:border-slate-800 text-xs">
      <div className="flex items-center gap-2 min-w-0">
        {directReferrer ? (
          <>
            <img loading="lazy" decoding="async"
              src={directReferrer.avatarUrl || ASSETS.workerAvatar}
              alt={directReferrer.displayName}
              referrerPolicy="no-referrer"
              onError={(e) => {
                if (e.currentTarget.src !== ASSETS.workerAvatar) e.currentTarget.src = ASSETS.workerAvatar;
              }}
              className="w-6 h-6 rounded-full object-cover bg-slate-100 dark:bg-slate-800 shrink-0"
            />
            <div className="min-w-0 truncate text-slate-600 dark:text-slate-300">
              <span>Referred by </span>
              {directReferrer.uid && onSelectMember ? (
                <button
                  type="button"
                  onClick={() => onSelectMember(directReferrer.uid)}
                  className="font-semibold text-slate-900 dark:text-white hover:underline underline-offset-2 inline-flex items-center gap-1"
                >
                  <span>{directReferrer.displayName}</span>
                  {directReferrer.isVerified && (
                    <BadgeCheck className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  )}
                </button>
              ) : (
                <span className="font-semibold text-slate-900 dark:text-white">
                  {directReferrer.displayName}
                </span>
              )}
              {directReferrer.referralCode && (
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 ml-1.5">
                  ({directReferrer.referralCode})
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 shrink-0 text-slate-400" />
            <span>Direct Registration · No Referrer</span>
          </div>
        )}
      </div>

      {onOpenReferralTree && (
        <button
          type="button"
          onClick={onOpenReferralTree}
          className="text-xs font-semibold text-indigo-700 dark:text-indigo-400 hover:underline underline-offset-2 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <GitFork className="w-3.5 h-3.5" />
          <span className="font-mono tabular-nums">
            {totalNetworkCount > 0
              ? `${directReferralCount} Direct · ${totalNetworkCount} Tree`
              : 'Referral Tree'}
          </span>
        </button>
      )}
    </div>
  );
};

interface ProfileReferralTreeSectionProps {
  targetUid: string;
  targetProfile: PublicProfile | null;
  targetPrivateUser?: PrivateUser | null;
  profiles: PublicProfile[];
  referralCommissions: ReferralCommissionRecord[];
  commerceConfig: PlatformCommerceConfig;
  instantReferralRules?: InstantReferralRules;
  isOwnProfile?: boolean;
  appShareUrl?: string;
  compact?: boolean;
  onSelectMember?: (uid: string) => void;
  onOpenFullReferralsPage?: () => void;
  onNotify?: (msg: string) => void;
}

export const ProfileReferralTreeSection: React.FC<ProfileReferralTreeSectionProps> = ({
  targetUid,
  targetProfile,
  targetPrivateUser,
  profiles,
  referralCommissions,
  commerceConfig,
  instantReferralRules,
  isOwnProfile = false,
  appShareUrl,
  compact = false,
  onSelectMember,
  onOpenFullReferralsPage,
  onNotify,
}) => {
  const [viewMode, setViewMode] = useState<ProfileReferralViewMode>('tree');
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<'code' | 'link' | null>(null);

  const memberName = getPublicDisplayName(targetProfile, 'Work Workers Member');
  const isAdminAccount = Boolean(targetProfile?.isAdmin || targetProfile?.isPrimeAdmin);

  const permanentCode = useMemo(() => {
    if (!targetUid || isAdminAccount) return '';
    return (
      targetProfile?.referralCode ||
      generatePermanentReferralCode(memberName, targetUid)
    );
  }, [targetUid, isAdminAccount, targetProfile?.referralCode, memberName]);

  const referralLink = useMemo(
    () => (permanentCode ? buildReferralShareLink(appShareUrl || '', permanentCode) : ''),
    [appShareUrl, permanentCode]
  );

  const uplineChain = useMemo(
    () =>
      resolveUplineChain(
        targetProfile,
        profiles,
        targetPrivateUser?.referredByCode
      ),
    [targetProfile, profiles, targetPrivateUser?.referredByCode]
  );

  const tree = useMemo(
    () => buildReferralTree(targetUid, profiles, referralCommissions, 3),
    [targetUid, profiles, referralCommissions]
  );

  const filteredRoots = useMemo(
    () => filterNodes(tree.roots, searchQuery, levelFilter),
    [tree.roots, searchQuery, levelFilter]
  );

  const flatAllNodes = useMemo(() => {
    const all = [...tree.level1, ...tree.level2, ...tree.level3];
    const q = searchQuery.trim().toLowerCase();
    return all
      .filter((n) => {
        if (levelFilter !== 'all' && String(n.level) !== levelFilter) return false;
        if (!q) return true;
        return (
          n.displayName.toLowerCase().includes(q) ||
          (n.city || '').toLowerCase().includes(q) ||
          (n.referralCode || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.level !== b.level) return a.level - b.level;
        return (Date.parse(b.joinedAt || '') || 0) - (Date.parse(a.joinedAt || '') || 0);
      });
  }, [tree.level1, tree.level2, tree.level3, searchQuery, levelFilter]);

  const handleCopy = async (kind: 'code' | 'link', text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(kind);
      onNotify?.(
        kind === 'code'
          ? `Referral code ${text} copied!`
          : 'Auto-fill referral link copied! Share it so code fills automatically.'
      );
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      onNotify?.('Copy failed — please select and copy manually.');
    }
  };

  const whatsappShareHref = useMemo(() => {
    if (!referralLink || !permanentCode) return '';
    const text = `Join Work Workers with my referral link (code ${permanentCode} auto-fills on signup): ${referralLink}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }, [referralLink, permanentCode]);

  const handleExpandAll = () => setCollapsedMap({});
  const handleCollapseAll = () => {
    const next: Record<string, boolean> = {};
    for (const n of [...tree.level1, ...tree.level2]) {
      if (n.children.length > 0) next[n.uid] = true;
    }
    setCollapsedMap(next);
  };

  const renderTreeBranch = (node: ReferralTreeNode, isLast: boolean) => {
    const meta = getLevelMeta(node.level);
    const hasChildren = node.children.length > 0;
    const isCollapsed = Boolean(collapsedMap[node.uid]);
    const fallbackAvatar = ASSETS.workerAvatar;

    return (
      <div key={`${node.level}-${node.uid}`} className="relative pl-6 sm:pl-7">
        {/* Vertical trunk connector */}
        <span
          aria-hidden="true"
          className={`absolute left-2.5 top-0 w-px bg-slate-200 dark:bg-slate-800 ${
            isLast ? 'h-6' : 'bottom-0'
          }`}
        />
        {/* Horizontal branch elbow */}
        <span
          aria-hidden="true"
          className="absolute left-2.5 top-6 w-3.5 sm:w-4 h-px bg-slate-200 dark:bg-slate-800"
        />

        <div className="py-1.5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 transition-colors px-3 py-2.5 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {hasChildren ? (
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedMap((prev) => ({ ...prev, [node.uid]: !prev[node.uid] }))
                  }
                  aria-label={isCollapsed ? 'Expand sub-referrals' : 'Collapse sub-referrals'}
                  className="w-6 h-6 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 flex items-center justify-center shrink-0"
                >
                  {isCollapsed ? (
                    <ChevronRight className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
              ) : (
                <span className="w-6 h-6 flex items-center justify-center shrink-0 text-slate-300 dark:text-slate-700">
                  <ArrowDownRight className="w-3.5 h-3.5" />
                </span>
              )}

              <img loading="lazy" decoding="async"
                src={node.avatarUrl || fallbackAvatar}
                alt={node.displayName}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  if (e.currentTarget.src !== fallbackAvatar) e.currentTarget.src = fallbackAvatar;
                }}
                className="w-9 h-9 rounded-full object-cover bg-slate-100 dark:bg-slate-800 shrink-0"
              />

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {onSelectMember ? (
                    <button
                      type="button"
                      onClick={() => onSelectMember(node.uid)}
                      className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white hover:text-indigo-700 dark:hover:text-indigo-400 hover:underline underline-offset-2 truncate text-left"
                    >
                      {node.displayName}
                    </button>
                  ) : (
                    <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {node.displayName}
                    </span>
                  )}
                  {node.verificationStatus === 'verified' && (
                    <BadgeCheck className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  )}
                  <span className={`text-[11px] font-mono font-semibold ${meta.textClass}`}>
                    {meta.short} · {meta.label}
                  </span>
                </div>

                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap mt-0.5">
                  <span>{node.city || 'Betul'}</span>
                  <span aria-hidden="true">·</span>
                  <span>Joined {formatShortDate(node.joinedAt)}</span>
                  {node.subscriptionStatus === 'active' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                        {node.subscriptionPlanName || 'Pro Active'}
                      </span>
                    </>
                  )}
                  {hasChildren && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {node.children.length} sub-ref{node.children.length === 1 ? '' : 's'}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="text-right">
                <div
                  className={`font-mono text-xs font-bold tabular-nums ${
                    node.commissionEarned > 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-400'
                  }`}
                >
                  {node.commissionEarned > 0 ? `+${formatINR(node.commissionEarned)}` : '₹0'}
                </div>
                <div className="text-[10px] text-slate-400">
                  {node.commissionEarned > 0 ? 'Wallet credited' : 'Joined'}
                </div>
              </div>

              {onSelectMember && (
                <button
                  type="button"
                  onClick={() => onSelectMember(node.uid)}
                  title={`Open ${node.displayName}'s profile`}
                  className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {hasChildren && !isCollapsed && (
            <div className="mt-1">
              {node.children.map((child, idx) =>
                renderTreeBranch(child, idx === node.children.length - 1)
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  if (isAdminAccount) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-xs text-slate-600 dark:text-slate-300 space-y-2">
        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <GitFork className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          Platform Admin Account
        </div>
        <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
          Admin accounts oversee all member referral trees platform-wide and do not participate in personal referral commissions.
        </p>
        {onOpenFullReferralsPage && (
          <button
            type="button"
            onClick={onOpenFullReferralsPage}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            Open Platform Referral Trees
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  }

  const directReferrer = uplineChain[0] || null;
  const rootFallbackAvatar = ASSETS.workerAvatar;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      {/* SECTION 1: UPLINE / REFERRED BY LINEAGE */}
      <div className={`${compact ? 'p-4' : 'p-5'} border-b border-slate-100 dark:border-slate-800 space-y-3`}>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Referral Lineage &amp; Network Tree
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Shows who referred {isOwnProfile ? 'you' : memberName} and every member invited in this 3-level tree.
            </p>
          </div>
          {onOpenFullReferralsPage && isOwnProfile && (
            <button
              type="button"
              onClick={onOpenFullReferralsPage}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              Full Referrals Hub
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Direct Referrer + Full Upline Chain */}
        <div className="rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-2.5">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Joined Via (Referred By)
          </div>
          {directReferrer ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-3 min-w-0">
                  <img loading="lazy" decoding="async"
                    src={directReferrer.avatarUrl || ASSETS.workerAvatar}
                    alt={directReferrer.displayName}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      if (e.currentTarget.src !== ASSETS.workerAvatar) {
                        e.currentTarget.src = ASSETS.workerAvatar;
                      }
                    }}
                    className="w-10 h-10 rounded-full object-cover bg-slate-200 dark:bg-slate-800 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {directReferrer.displayName}
                      </span>
                      {directReferrer.isVerified && (
                        <BadgeCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      )}
                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        · Direct Referrer (L1)
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap mt-0.5">
                      {directReferrer.city && <span>{directReferrer.city}</span>}
                      {directReferrer.city && directReferrer.referralCode && (
                        <span aria-hidden="true">·</span>
                      )}
                      {directReferrer.referralCode && (
                        <span className="font-mono">{directReferrer.referralCode}</span>
                      )}
                    </div>
                  </div>
                </div>

                {directReferrer.uid && onSelectMember && (
                  <button
                    type="button"
                    onClick={() => onSelectMember(directReferrer.uid)}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    View Referrer Profile
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Multi-level Upline Trail (if L2 or L3 exists) */}
              {uplineChain.length > 1 && (
                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center gap-1.5 flex-wrap text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-slate-600 dark:text-slate-300">Upline Path:</span>
                  {uplineChain
                    .slice()
                    .reverse()
                    .map((u) => (
                      <React.Fragment key={`${u.level}-${u.uid}`}>
                        {u.uid && onSelectMember ? (
                          <button
                            type="button"
                            onClick={() => onSelectMember(u.uid)}
                            className="font-medium text-slate-800 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline underline-offset-2"
                          >
                            {u.displayName} (L{u.level})
                          </button>
                        ) : (
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {u.displayName} (L{u.level})
                          </span>
                        )}
                        <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                      </React.Fragment>
                    ))}
                  <span className="font-semibold text-indigo-700 dark:text-indigo-400">
                    {memberName}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span>
                {isOwnProfile ? 'You joined directly' : `${memberName} joined directly`} without a referral code.
              </span>
              <span className="font-mono text-[11px] text-slate-400">Root Member</span>
            </div>
          )}
        </div>

        {/* Own Profile Quick Invite & Auto-Credit Link Bar */}
        {isOwnProfile && permanentCode && (
          <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-3.5 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                  <span>Your Auto-Fill Referral Code:</span>
                  <span className="font-mono text-indigo-700 dark:text-indigo-400 tracking-wide">
                    {permanentCode}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                  Anyone opening your link gets this code auto-filled in registration — your commission{' '}
                  {instantReferralRules?.enabled && instantReferralRules.signupBonusEnabled && instantReferralRules.signupL1Inr > 0
                    ? `(₹${instantReferralRules.signupL1Inr} signup + ${commerceConfig.referralCommissionPercent}% Pro)`
                    : `(${commerceConfig.referralCommissionPercent}% L1 · ${commerceConfig.referralL2Percent}% L2 · ${commerceConfig.referralL3Percent}% L3)`}{' '}
                  credits automatically to your Wallet in the background with no approval needed.
                </div>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopy('code', permanentCode)}
                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'code' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === 'code' ? 'Copied' : 'Code'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy('link', referralLink)}
                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'link' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600" />
                  ) : (
                    <Share2 className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === 'link' ? 'Link Copied' : 'Copy Link'}
                </button>
                {whatsappShareHref && (
                  <a
                    href={whatsappShareHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp
                  </a>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* SECTION 2: METRIC STRIP (TABULAR NUMERALS) */}
      <div
        className={`grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800 border-b border-slate-100 dark:border-slate-800`}
      >
        <div className="px-4 py-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Direct Referrals (L1)</div>
          <div className="font-mono text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
            {tree.level1.length}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Level 2 Network</div>
          <div className="font-mono text-lg font-bold tabular-nums text-indigo-700 dark:text-indigo-400 mt-0.5">
            {tree.level2.length}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Level 3 Extended</div>
          <div className="font-mono text-lg font-bold tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
            {tree.level3.length}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Wallet className="w-3 h-3" />
            <span>Wallet Commission</span>
          </div>
          <div className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {formatINR(tree.totalCommissionEarned)}
          </div>
        </div>
      </div>

      {/* SECTION 3: VIEW SWITCHER, SEARCH & LEVEL FILTER */}
      <div className={`${compact ? 'p-4' : 'p-5'} space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {/* Interactive View Mode Segmented Control */}
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start">
            {[
              { id: 'tree' as const, label: 'Tree View', icon: GitBranch },
              { id: 'visual' as const, label: 'Visual Map', icon: Network },
              { id: 'list' as const, label: `List (${tree.totalMembers})`, icon: List },
            ].map((item) => {
              const Icon = item.icon;
              const active = viewMode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setViewMode(item.id)}
                  className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Search & Tree Expand/Collapse Controls */}
          <div className="flex items-center gap-2 flex-wrap">
            {tree.totalMembers > 0 && (
              <div className="relative flex-1 sm:w-48">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search member or city..."
                  className="w-full min-h-[36px] pl-8 pr-7 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {viewMode === 'tree' && tree.totalMembers > 0 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleExpandAll}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  Expand All
                </button>
                <button
                  type="button"
                  onClick={handleCollapseAll}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  Collapse
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Level Filter Bar (for Tree & List) */}
        {tree.totalMembers > 0 && viewMode !== 'visual' && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: 'all', label: `All Levels (${tree.totalMembers})` },
                { id: '1', label: `L1 Direct (${tree.level1.length})` },
                { id: '2', label: `L2 Network (${tree.level2.length})` },
                { id: '3', label: `L3 Extended (${tree.level3.length})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setLevelFilter(f.id)}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  levelFilter === f.id
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}

        {/* EMPTY STATE */}
        {tree.totalMembers === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-8 px-4 text-center space-y-2">
            <Users className="w-7 h-7 mx-auto text-slate-400" />
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {isOwnProfile
                ? 'Your referral tree is ready to grow'
                : `${memberName} has no referred members yet`}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              {isOwnProfile
                ? `Share your referral link (${permanentCode}). When someone signs up via your link, your code auto-fills and your commission credits automatically to your Wallet in the background.`
                : 'Members who register using this profile’s referral link will automatically appear here in a 3-level tree.'}
            </p>
            {isOwnProfile && referralLink && (
              <div className="pt-1 flex justify-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => void handleCopy('link', referralLink)}
                  className="brand-btn min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Copy Auto-Fill Invite Link
                </button>
              </div>
            )}
          </div>
        ) : viewMode === 'tree' ? (
          /* ================= VIEW 1: INTERACTIVE COLLAPSIBLE TREE ================= */
          <div className="space-y-1">
            {/* Root Node (Profile Owner) */}
            <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/40 dark:bg-indigo-950/20 px-3.5 py-2.5 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <img loading="lazy" decoding="async"
                  src={targetProfile?.avatarUrl || rootFallbackAvatar}
                  alt={memberName}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    if (e.currentTarget.src !== rootFallbackAvatar) {
                      e.currentTarget.src = rootFallbackAvatar;
                    }
                  }}
                  className="w-9 h-9 rounded-full object-cover bg-slate-100 dark:bg-slate-800 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                    {memberName} {isOwnProfile ? '(You · Root)' : '(Tree Root)'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                    {permanentCode && <span className="font-mono">{permanentCode}</span>}
                    {permanentCode && <span aria-hidden="true">·</span>}
                    <span className="font-mono tabular-nums">
                      {tree.totalMembers} member{tree.totalMembers === 1 ? '' : 's'} in tree
                    </span>
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {formatINR(tree.totalCommissionEarned)}
                </div>
                <div className="text-[10px] text-slate-500">Total Earned</div>
              </div>
            </div>

            {filteredRoots.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                No referral members match your current search or level filter.
              </div>
            ) : (
              <div className="pt-0.5">
                {filteredRoots.map((node, idx) =>
                  renderTreeBranch(node, idx === filteredRoots.length - 1)
                )}
              </div>
            )}
          </div>
        ) : viewMode === 'visual' ? (
          /* ================= VIEW 2: VISUAL LINEAGE MAP (UPLINE -> ROOT -> L1 -> L2/L3) ================= */
          <div className="overflow-x-auto pb-2">
            <div className="min-w-[540px] space-y-4">
              {/* Tier 0: Upline Referrer (if any) */}
              {directReferrer && (
                <div className="flex flex-col items-center">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                    Referred By (Upline)
                  </div>
                  <button
                    type="button"
                    disabled={!directReferrer.uid || !onSelectMember}
                    onClick={() => directReferrer.uid && onSelectMember?.(directReferrer.uid)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 flex items-center gap-2.5 hover:border-indigo-400 transition-colors disabled:cursor-default"
                  >
                    <img loading="lazy" decoding="async"
                      src={directReferrer.avatarUrl || ASSETS.workerAvatar}
                      alt={directReferrer.displayName}
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-full object-cover shrink-0"
                     
                    />
                    <div className="text-left">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {directReferrer.displayName}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500">
                        {directReferrer.referralCode || 'Upline'}
                      </div>
                    </div>
                  </button>
                  <div className="w-px h-5 bg-slate-300 dark:bg-slate-700" aria-hidden="true" />
                </div>
              )}

              {/* Tier 1: Profile Owner Center Root */}
              <div className="flex flex-col items-center">
                <div className="rounded-xl border-2 border-indigo-600 dark:border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/35 px-4 py-2.5 flex items-center gap-3">
                  <img loading="lazy" decoding="async"
                    src={targetProfile?.avatarUrl || rootFallbackAvatar}
                    alt={memberName}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover shrink-0"
                   
                  />
                  <div className="text-left">
                    <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      {memberName}
                    </div>
                    <div className="text-[11px] font-mono text-indigo-700 dark:text-indigo-400 tabular-nums">
                      {permanentCode || 'Member'} · {tree.totalMembers} Tree
                    </div>
                  </div>
                </div>
                <div className="w-px h-5 bg-slate-300 dark:bg-slate-700" aria-hidden="true" />
              </div>

              {/* Tier 2+: L1 Columns with Nested L2 & L3 Nodes */}
              <div className="border-t border-slate-200 dark:border-slate-800 pt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {tree.roots.map((l1) => {
                  const fb = ASSETS.workerAvatar;
                  return (
                    <div
                      key={l1.uid}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 p-3 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectMember?.(l1.uid)}
                          className="flex items-center gap-2 min-w-0 text-left hover:underline"
                        >
                          <img loading="lazy" decoding="async"
                            src={l1.avatarUrl || fb}
                            alt={l1.displayName}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover shrink-0"
                           
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {l1.displayName}
                            </div>
                            <div className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">
                              L1 Direct · +{formatINR(l1.commissionEarned)}
                            </div>
                          </div>
                        </button>
                      </div>

                      {l1.children.length > 0 && (
                        <div className="pl-3 border-l border-slate-200 dark:border-slate-700 space-y-1.5">
                          {l1.children.map((l2) => (
                            <div key={l2.uid} className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <button
                                  type="button"
                                  onClick={() => onSelectMember?.(l2.uid)}
                                  className="font-semibold text-slate-800 dark:text-slate-200 hover:text-indigo-600 truncate text-left"
                                >
                                  {l2.displayName}
                                </button>
                                <span className="font-mono text-[10px] text-indigo-700 dark:text-indigo-400 shrink-0 tabular-nums">
                                  L2 · +{formatINR(l2.commissionEarned)}
                                </span>
                              </div>
                              {l2.children.length > 0 && (
                                <div className="pl-3 border-l border-slate-200 dark:border-slate-800 space-y-1">
                                  {l2.children.map((l3) => (
                                    <div
                                      key={l3.uid}
                                      className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400"
                                    >
                                      <button
                                        type="button"
                                        onClick={() => onSelectMember?.(l3.uid)}
                                        className="hover:text-amber-600 truncate text-left"
                                      >
                                        {l3.displayName}
                                      </button>
                                      <span className="font-mono text-[10px] text-amber-700 dark:text-amber-400 shrink-0 tabular-nums">
                                        L3 · +{formatINR(l3.commissionEarned)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* ================= VIEW 3: CLEAN DIRECTORY LIST ================= */
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
            {flatAllNodes.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                No referred members match your current filter.
              </div>
            ) : (
              flatAllNodes.map((node) => {
                const meta = getLevelMeta(node.level);
                const fb = ASSETS.workerAvatar;
                return (
                  <div
                    key={`list-${node.level}-${node.uid}`}
                    className="py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 px-1.5 rounded-lg transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img loading="lazy" decoding="async"
                        src={node.avatarUrl || fb}
                        alt={node.displayName}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          if (e.currentTarget.src !== fb) e.currentTarget.src = fb;
                        }}
                        className="w-8 h-8 rounded-full object-cover bg-slate-100 dark:bg-slate-800 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {onSelectMember ? (
                            <button
                              type="button"
                              onClick={() => onSelectMember(node.uid)}
                              className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white hover:underline truncate text-left"
                            >
                              {node.displayName}
                            </button>
                          ) : (
                            <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {node.displayName}
                            </span>
                          )}
                          <span className={`text-[11px] font-mono font-semibold ${meta.textClass}`}>
                            {meta.short}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                          <span>{node.city || 'Betul'}</span>
                          <span aria-hidden="true">·</span>
                          <span>Joined {formatShortDate(node.joinedAt)}</span>
                          {node.subscriptionStatus === 'active' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-700 dark:text-emerald-400">
                                {node.subscriptionPlanName || 'Pro'}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-mono text-xs font-bold tabular-nums ${
                          node.commissionEarned > 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {node.commissionEarned > 0 ? `+${formatINR(node.commissionEarned)}` : '₹0'}
                      </span>
                      {onSelectMember && (
                        <button
                          type="button"
                          onClick={() => onSelectMember(node.uid)}
                          className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center"
                          title={`View ${node.displayName}`}
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};
