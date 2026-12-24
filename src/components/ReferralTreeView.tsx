import React, { useMemo, useState } from 'react';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import {
  ArrowUpRight,
  BadgeCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Crown,
  Gift,
  GitFork,
  MessageCircle,
  Search,
  Share2,
  Shield,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  PlatformCommerceConfig,
  PublicProfile,
  ReferralCommissionRecord,
} from '../types';
import {
  buildAdminAllReferralTrees,
  buildReferralShareLink,
  buildReferralTree,
  generatePermanentReferralCode,
  getPublicDisplayName,
  isBuyerReferralReward,
  type AdminRootReferralTree,
  type ReferralTreeNode,
} from '../utils/commerceAndProfile';
import { formatINR } from '../utils/geo';
import { ThemeStageBanner } from './ThemeStageBanner';

interface ReferralTreeViewProps {
  uid: string | null;
  profile: PublicProfile | null;
  publicProfiles: PublicProfile[];
  commerceConfig: PlatformCommerceConfig;
  referralCommissions: ReferralCommissionRecord[];
  availableWalletBalance: number;
  appShareUrl?: string;
  isAdmin?: boolean;
  allAdminReferralCommissions?: ReferralCommissionRecord[];
  onRequireAuth: () => void;
  onOpenWallet: () => void;
  onOpenSubscriptions: () => void;
  onOpenAdminWallets?: () => void;
  onNotify?: (msg: string) => void;
}

type LevelFilter = 'all' | '1' | '2' | '3';
type StatusFilter = 'all' | 'earned' | 'pending_plan';
type ViewTab = 'tree' | 'ledger';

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

function getLevelMeta(level: 1 | 2 | 3, cfg: PlatformCommerceConfig) {
  if (level === 1) {
    return {
      short: 'L1',
      label: 'Level 1 · Direct',
      pct: cfg.referralCommissionPercent,
      accentText: 'text-emerald-700 dark:text-emerald-400',
      dotBg: 'bg-emerald-600 dark:bg-emerald-400',
      ringBorder: 'border-emerald-200 dark:border-emerald-900/70',
    };
  }
  if (level === 2) {
    return {
      short: 'L2',
      label: 'Level 2 · Network',
      pct: cfg.referralL2Percent,
      accentText: 'text-indigo-700 dark:text-indigo-400',
      dotBg: 'bg-indigo-600 dark:bg-indigo-400',
      ringBorder: 'border-indigo-200 dark:border-indigo-900/70',
    };
  }
  return {
    short: 'L3',
    label: 'Level 3 · Extended',
    pct: cfg.referralL3Percent,
    accentText: 'text-amber-700 dark:text-amber-400',
    dotBg: 'bg-amber-600 dark:bg-amber-400',
    ringBorder: 'border-amber-200 dark:border-amber-900/70',
  };
}

function filterTreeBranch(
  nodes: ReferralTreeNode[],
  query: string,
  levelFilter: LevelFilter,
  statusFilter: StatusFilter
): ReferralTreeNode[] {
  const q = query.trim().toLowerCase();
  const out: ReferralTreeNode[] = [];
  for (const node of nodes) {
    const filteredChildren = filterTreeBranch(node.children, query, levelFilter, statusFilter);
    const matchesQuery =
      !q ||
      node.displayName.toLowerCase().includes(q) ||
      node.city.toLowerCase().includes(q) ||
      (node.referralCode || '').toLowerCase().includes(q) ||
      (node.subscriptionPlanName || '').toLowerCase().includes(q);
    const matchesLevel = levelFilter === 'all' || String(node.level) === levelFilter;
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'earned' && node.commissionEarned > 0) ||
      (statusFilter === 'pending_plan' && node.commissionEarned <= 0);

    const selfMatches = matchesQuery && matchesLevel && matchesStatus;
    if (selfMatches || filteredChildren.length > 0) {
      out.push({
        ...node,
        children: filteredChildren,
      });
    }
  }
  return out;
}

export const ReferralTreeView: React.FC<ReferralTreeViewProps> = ({
  uid,
  profile,
  publicProfiles,
  commerceConfig,
  referralCommissions,
  availableWalletBalance,
  appShareUrl,
  isAdmin = false,
  allAdminReferralCommissions,
  onRequireAuth,
  onOpenWallet,
  onOpenSubscriptions,
  onOpenAdminWallets,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 300);
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [activeTab, setActiveTab] = useState<ViewTab>('tree');
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});
  const [collapsedRoots, setCollapsedRoots] = useState<Record<string, boolean>>({});
  const [selectedNodeUid, setSelectedNodeUid] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'code' | 'link' | null>(null);

  const adminCommissionsSource = useMemo(() => {
    const list = allAdminReferralCommissions || referralCommissions;
    return list.slice().sort((a, b) => {
      const am = Date.parse(a.createdAt || '') || 0;
      const bm = Date.parse(b.createdAt || '') || 0;
      return bm - am;
    });
  }, [allAdminReferralCommissions, referralCommissions]);

  const adminAllReport = useMemo(() => {
    if (!isAdmin) return null;
    return buildAdminAllReferralTrees(publicProfiles, adminCommissionsSource);
  }, [isAdmin, publicProfiles, adminCommissionsSource]);

  const filteredAdminRoots = useMemo(() => {
    if (!adminAllReport) return [];
    const q = debouncedSearchQuery.trim().toLowerCase();
    const out: Array<{ rootTree: AdminRootReferralTree; filteredNodes: ReferralTreeNode[] }> = [];

    for (const rootTree of adminAllReport.rootTrees) {
      const rootName = getPublicDisplayName(rootTree.rootProfile);
      const rootCity = rootTree.rootProfile.city || 'Betul';
      const rootRefCode = rootTree.rootProfile.referralCode || '';
      const rootMatchesQuery =
        !q ||
        rootName.toLowerCase().includes(q) ||
        rootCity.toLowerCase().includes(q) ||
        rootRefCode.toLowerCase().includes(q);

      const filteredNodes = filterTreeBranch(
        rootTree.summary.roots,
        rootMatchesQuery ? '' : debouncedSearchQuery,
        levelFilter,
        statusFilter
      );

      if (
        filteredNodes.length > 0 ||
        (rootMatchesQuery && levelFilter === 'all' && statusFilter === 'all')
      ) {
        out.push({ rootTree, filteredNodes });
      }
    }
    return out;
  }, [adminAllReport, debouncedSearchQuery, levelFilter, statusFilter]);

  const filteredAdminLedger = useMemo(() => {
    if (!isAdmin) return [];
    const q = debouncedSearchQuery.trim().toLowerCase();
    if (!q) return adminCommissionsSource;
    return adminCommissionsSource.filter((c) => {
      const hay = `${c.referrerName || ''} ${c.referredName || ''} ${c.referralCodeUsed || ''} ${c.subscriptionPlanName || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [isAdmin, adminCommissionsSource, debouncedSearchQuery]);

  // Member-only computations
  const permanentReferralCode = useMemo(() => {
    if (!uid || isAdmin) return '';
    return (
      profile?.referralCode ||
      generatePermanentReferralCode(profile?.displayName || 'Member', uid)
    );
  }, [uid, isAdmin, profile?.referralCode, profile?.displayName]);

  const referralLink = useMemo(() => {
    if (!permanentReferralCode || isAdmin) return '';
    return buildReferralShareLink(permanentReferralCode, appShareUrl);
  }, [permanentReferralCode, isAdmin, appShareUrl]);

  const myEarnedCommissions = useMemo(
    () =>
      referralCommissions
        .filter((c) => (isBuyerReferralReward(c) ? c.referredUid === uid : c.referrerUid === uid))
        .slice()
        .sort((a, b) => {
          const am = Date.parse(a.createdAt || '') || 0;
          const bm = Date.parse(b.createdAt || '') || 0;
          return bm - am;
        }),
    [referralCommissions, uid]
  );

  const myReferrerOnlyCommissions = useMemo(
    () => myEarnedCommissions.filter((c) => !isBuyerReferralReward(c)),
    [myEarnedCommissions]
  );

  const myBuyerWelcomeBonuses = useMemo(
    () => myEarnedCommissions.filter((c) => isBuyerReferralReward(c)),
    [myEarnedCommissions]
  );

  const buyerWelcomeBonusTotal = useMemo(
    () => myBuyerWelcomeBonuses.reduce((sum, c) => sum + (Number(c.commissionAmount) || 0), 0),
    [myBuyerWelcomeBonuses]
  );

  const tree = useMemo(
    () => buildReferralTree(uid || '', publicProfiles, myReferrerOnlyCommissions, 3),
    [uid, publicProfiles, myReferrerOnlyCommissions]
  );

  const totalCombinedReferralEarned = tree.totalCommissionEarned + buyerWelcomeBonusTotal;

  const filteredRoots = useMemo(
    () => filterTreeBranch(tree.roots, searchQuery, levelFilter, statusFilter),
    [tree.roots, searchQuery, levelFilter, statusFilter]
  );

  const allNodesFlat = useMemo(
    () => [...tree.level1, ...tree.level2, ...tree.level3],
    [tree.level1, tree.level2, tree.level3]
  );

  const activeSubscribersCount = useMemo(
    () => allNodesFlat.filter((n) => n.subscriptionStatus === 'active').length,
    [allNodesFlat]
  );

  const selectedNode = useMemo(
    () => (selectedNodeUid ? allNodesFlat.find((n) => n.uid === selectedNodeUid) || null : null),
    [allNodesFlat, selectedNodeUid]
  );

  const handleCopy = async (kind: 'code' | 'link', value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(kind);
      onNotify?.(kind === 'code' ? 'Referral code copied!' : 'Referral invite link copied!');
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      onNotify?.('Copy failed — please copy manually.');
    }
  };

  const handleShareWhatsApp = () => {
    const shareText = `Join Work Workers (Betul, MP) with my referral code ${permanentReferralCode} to find verified local jobs & skilled workers: ${referralLink}`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const handleNativeShare = async () => {
    const text = `Join Work Workers (Betul, MP) with my referral code ${permanentReferralCode} and activate Pro Membership: ${referralLink}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'Work Workers Referral Invite',
          text,
          url: referralLink,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopy('link', referralLink);
  };

  const toggleCollapse = (nodeKey: string) => {
    setCollapsedMap((prev) => ({ ...prev, [nodeKey]: !prev[nodeKey] }));
  };

  const toggleRootCollapse = (rootUid: string) => {
    setCollapsedRoots((prev) => ({ ...prev, [rootUid]: !prev[rootUid] }));
  };

  const expandAll = () => {
    setCollapsedMap({});
    setCollapsedRoots({});
  };

  const collapseAll = () => {
    if (isAdmin && adminAllReport) {
      const nextRoots: Record<string, boolean> = {};
      for (const rt of adminAllReport.rootTrees) {
        nextRoots[rt.rootProfile.uid] = true;
      }
      setCollapsedRoots(nextRoots);
      return;
    }
    const next: Record<string, boolean> = {};
    for (const n of allNodesFlat) {
      if (n.children.length > 0) next[n.uid] = true;
    }
    setCollapsedMap(next);
  };

  if (!uid) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
        <GitFork className="w-8 h-8 mx-auto text-slate-400" />
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
          3-Level Referral Network &amp; Wallet Earnings
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Continue with Google to view your interactive referral tree, invite friends with your permanent code, and track every rupee credited straight into your Wallet.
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

  const renderTreeBranch = (
    nodes: ReferralTreeNode[],
    depth: number,
    scopePrefix = ''
  ): React.ReactNode => {
    return (
      <div className="space-y-2.5">
        {nodes.map((node, idx) => {
          const isLast = idx === nodes.length - 1;
          const hasChildren = node.children.length > 0;
          const nodeKey = scopePrefix ? `${scopePrefix}:${node.uid}` : node.uid;
          const isCollapsed = Boolean(collapsedMap[nodeKey]);
          const isSelected = selectedNodeUid === nodeKey;
          const lvl = getLevelMeta(node.level, commerceConfig);
          const initials = (node.displayName || 'M').slice(0, 2).toUpperCase();

          return (
            <div key={nodeKey} className="relative pl-5 sm:pl-7">
              {/* Vertical trunk line */}
              <span
                aria-hidden="true"
                className={`absolute left-2 sm:left-3 top-0 w-px bg-slate-300 dark:bg-slate-700 ${
                  isLast ? 'h-7' : 'bottom-0'
                }`}
              />
              {/* Horizontal elbow connector */}
              <span
                aria-hidden="true"
                className="absolute left-2 sm:left-3 top-7 w-3 sm:w-4 h-px bg-slate-300 dark:bg-slate-700"
              />

              {/* Node Card */}
              <div
                className={`rounded-xl border transition-colors ${
                  isSelected
                    ? 'border-indigo-500 dark:border-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/25'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="p-3 sm:p-3.5 flex items-start gap-3">
                  {/* Expand/Collapse button or branch bullet */}
                  {hasChildren ? (
                    <button
                      type="button"
                      onClick={() => toggleCollapse(nodeKey)}
                      aria-label={isCollapsed ? 'Expand sub-branch' : 'Collapse sub-branch'}
                      className="mt-0.5 w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  ) : (
                    <div className="mt-2.5 w-7 flex items-center justify-center shrink-0">
                      <span className={`w-2 h-2 rounded-full ${lvl.dotBg}`} />
                    </div>
                  )}

                  {/* Member Avatar */}
                  <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                    {node.avatarUrl ? (
                      <img loading="lazy" decoding="async"
                        src={node.avatarUrl}
                        alt={node.displayName}
                        className="w-full h-full object-cover"
                       
                      />
                    ) : (
                      <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                        {initials}
                      </span>
                    )}
                  </div>

                  {/* Member Primary Info */}
                  <button
                    type="button"
                    onClick={() => setSelectedNodeUid(isSelected ? null : nodeKey)}
                    className="flex-1 min-w-0 text-left"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {node.displayName}
                        </span>
                        {node.verificationStatus === 'verified' && (
                          <BadgeCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        <div
                          className={`font-mono text-sm font-bold tabular-nums ${
                            node.commissionEarned > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {node.commissionEarned > 0 ? `+${formatINR(node.commissionEarned)}` : '₹0'}
                        </div>
                        {node.branchCommissionTotal > node.commissionEarned && (
                          <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            Branch: {formatINR(node.branchCommissionTotal)}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Metadata Line — zero pills, clean dot-separated typography */}
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className={`font-semibold ${lvl.accentText}`}>
                        {lvl.short} ({lvl.pct}%)
                      </span>
                      <span>·</span>
                      <span className="capitalize">{node.role}</span>
                      <span>·</span>
                      <span>{node.city}</span>
                      <span>·</span>
                      <span
                        className={
                          node.subscriptionStatus === 'active'
                            ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }
                      >
                        {node.subscriptionStatus === 'active'
                          ? node.subscriptionPlanName || 'Active Pro'
                          : 'No Active Plan'}
                      </span>
                      {node.totalDescendants > 0 && (
                        <>
                          <span>·</span>
                          <span className="font-mono tabular-nums">
                            {node.totalDescendants}{' '}
                            {node.totalDescendants === 1 ? 'sub-member' : 'sub-members'}
                          </span>
                        </>
                      )}
                    </div>
                  </button>
                </div>

                {/* Inline Expanded Member Commission Breakdown */}
                {isSelected && (
                  <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 px-4 py-3 space-y-2.5 rounded-b-xl">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {isAdmin
                          ? `Commissions Triggered by ${node.displayName}`
                          : `Wallet Commission Breakdown from ${node.displayName}`}
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedNodeUid(null)}
                        className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        aria-label="Close breakdown"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {node.commissions.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {isAdmin
                          ? `${node.displayName} has not activated a paid Pro Membership yet.`
                          : `No commission earned from ${node.displayName} yet. When they activate a paid Pro Membership (via UPI or Admin activation), your ${lvl.short} (${lvl.pct}%) commission credits automatically to your Wallet.`}
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-200/80 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                        {node.commissions.map((c) => (
                          <div
                            key={c.id}
                            className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {c.subscriptionPlanName} ({formatINR(c.subscriptionAmount)} plan)
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {isAdmin && c.referrerName ? `Paid to ${c.referrerName} · ` : ''}
                                Level {c.referralLevel || node.level} · {c.commissionPercent}% share ·{' '}
                                {formatShortDate(c.createdAt)}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                +{formatINR(c.commissionAmount)}
                              </div>
                              <div className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center justify-end gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                {c.payoutStatus === 'upi_transferred' ? 'UPI Paid' : 'In Wallet'}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Recursive Children */}
              {hasChildren && !isCollapsed && depth < 3 && (
                <div className="mt-2.5">{renderTreeBranch(node.children, depth + 1, scopePrefix)}</div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  /* =========================================================================
   * ADMIN ALL-USERS REFERRAL TREE & PLATFORM EARNINGS INTELLIGENCE VIEW
   * (Admins have NO personal referral code — unified platform-wide view)
   * ========================================================================= */
  if (isAdmin && adminAllReport) {
    return (
      <div className="space-y-6">
        {/* Header Row */}
        <ThemeStageBanner
          variant="referrals"
          icon={<Shield className="w-4 h-4 text-emerald-300 shrink-0" />}
          title="All-Users Referral Tree & Admin Earnings"
          subtitle={`Unified view of every member's 3-level referral network (${commerceConfig.referralCommissionPercent}% L1 · ${commerceConfig.referralL2Percent}% L2 · ${commerceConfig.referralL3Percent}% L3 · ${commerceConfig.referredUserBonusPercent}% Buyer Bonus) with net platform earnings.`}
          actions={
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenWallet}
                className="btn-3d-royal btn-shine-sweep min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Wallet className="w-4 h-4" />
                Admin Wallet ({formatINR(availableWalletBalance)})
              </button>
              {onOpenAdminWallets && (
                <button
                  type="button"
                  onClick={onOpenAdminWallets}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Users className="w-4 h-4 text-emerald-300" />
                  User Wallets &amp; Payouts
                </button>
              )}
            </div>
          }
        />

        {/* Top Admin Referral Earnings KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Net Admin Earnings via Referrals
            </div>
            <div
              className={`font-mono text-2xl font-bold tabular-nums mt-1 ${
                adminAllReport.netPlatformEarningsFromReferrals >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {formatINR(adminAllReport.netPlatformEarningsFromReferrals)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
              Gross {formatINR(adminAllReport.totalReferredSubscriptionRevenue)} − Comm{' '}
              {formatINR(adminAllReport.totalCommissionsDistributed)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Crown className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              Total Revenue via Referrals
            </div>
            <div className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
              {formatINR(adminAllReport.totalReferredSubscriptionRevenue)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
              {adminAllReport.activeReferredSubscribers} active Pro via referrals
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Gift className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              Commissions Distributed
            </div>
            <div className="font-mono text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-1">
              {formatINR(adminAllReport.totalCommissionsDistributed)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
              L1 {formatINR(adminAllReport.level1Total)} · L2 {formatINR(adminAllReport.level2Total)} · L3{' '}
              {formatINR(adminAllReport.level3Total)}
              {adminAllReport.buyerBonusTotal > 0
                ? ` · Bonus ${formatINR(adminAllReport.buyerBonusTotal)}`
                : ''}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <GitFork className="w-3.5 h-3.5 text-slate-500" />
              All Network Trees
            </div>
            <div className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
              {adminAllReport.totalReferredMembers}
            </div>
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              {adminAllReport.totalReferrerRoots} root networks · {adminCommissionsSource.length} credits
            </div>
          </div>
        </div>

        {/* Mode Switch + Search / Filters */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 w-full md:w-auto">
            <button
              type="button"
              onClick={() => setActiveTab('tree')}
              className={`flex-1 md:flex-none min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                activeTab === 'tree'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <GitFork className="w-3.5 h-3.5" />
              All Member Trees ({adminAllReport.totalReferrerRoots})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ledger')}
              className={`flex-1 md:flex-none min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                activeTab === 'ledger'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Gift className="w-3.5 h-3.5" />
              Full Commission Ledger ({adminCommissionsSource.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-none sm:w-60">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search referrer, member, code..."
                className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            {activeTab === 'tree' && (
              <>
                <select
                  value={levelFilter}
                  onChange={(e) => setLevelFilter(e.target.value as LevelFilter)}
                  aria-label="Filter by level"
                  className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-800 dark:text-slate-100"
                >
                  <option value="all">All Levels</option>
                  <option value="1">Level 1 Only</option>
                  <option value="2">Level 2 Only</option>
                  <option value="3">Level 3 Only</option>
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                  aria-label="Filter by earnings status"
                  className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-800 dark:text-slate-100"
                >
                  <option value="all">All Members</option>
                  <option value="earned">Commission Earned</option>
                  <option value="pending_plan">Not Yet Subscribed</option>
                </select>

                {adminAllReport.rootTrees.length > 0 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={expandAll}
                      className="min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      Expand All
                    </button>
                    <button
                      type="button"
                      onClick={collapseAll}
                      className="min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      Collapse
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Admin Main Content */}
        {activeTab === 'tree' ? (
          filteredAdminRoots.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
              <GitFork className="w-8 h-8 mx-auto text-slate-400" />
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {adminAllReport.rootTrees.length === 0
                  ? 'No member referral trees exist yet'
                  : 'No referral networks match your current search or filters'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                As members share their personal referral codes and invite others, every multi-level network and its exact revenue vs. commission breakdown will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredAdminRoots.map(({ rootTree, filteredNodes }) => {
                const rootUid = rootTree.rootProfile.uid;
                const rootName = getPublicDisplayName(rootTree.rootProfile);
                const rootCity = rootTree.rootProfile.city || 'Betul';
                const rootRefCode = rootTree.rootProfile.referralCode || '';
                const rootAvatarUrl = rootTree.rootProfile.avatarUrl;
                const rootVerified = rootTree.rootProfile.verificationStatus === 'verified';
                const branchSummary = rootTree.summary;
                const activeProCount = [
                  ...branchSummary.level1,
                  ...branchSummary.level2,
                  ...branchSummary.level3,
                ].filter((n) => n.subscriptionStatus === 'active').length;
                const branchCommissionsTotal =
                  Math.round(
                    (branchSummary.totalCommissionEarned + rootTree.buyerBonusesInBranch) * 100
                  ) / 100;
                const isRootCollapsed = Boolean(collapsedRoots[rootUid]);
                const initials = (rootName || 'M').slice(0, 2).toUpperCase();

                return (
                  <div
                    key={rootUid}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                  >
                    {/* Root Referrer Summary Header */}
                    <div className="p-4 sm:p-5 bg-slate-50/80 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => toggleRootCollapse(rootUid)}
                          aria-label={isRootCollapsed ? 'Expand network tree' : 'Collapse network tree'}
                          className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                        >
                          {isRootCollapsed ? (
                            <ChevronRight className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </button>

                        <div className="w-11 h-11 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 overflow-hidden flex items-center justify-center font-bold text-xs shrink-0">
                          {rootAvatarUrl ? (
                            <img loading="lazy" decoding="async"
                              src={rootAvatarUrl}
                              alt={rootName}
                              className="w-full h-full object-cover"
                             
                            />
                          ) : (
                            initials
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                            <span className="truncate">{rootName}</span>
                            {rootVerified && (
                              <BadgeCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            )}
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-400">
                              · Root Referrer
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono tabular-nums">
                            {rootRefCode && (
                              <>
                                <span className="font-semibold text-slate-700 dark:text-slate-300">
                                  {rootRefCode}
                                </span>
                                <span>·</span>
                              </>
                            )}
                            <span className="font-sans">{rootCity}</span>
                            <span>·</span>
                            <span>
                              Team {branchSummary.totalMembers} (L1: {branchSummary.level1.length} · L2:{' '}
                              {branchSummary.level2.length} · L3: {branchSummary.level3.length})
                            </span>
                            <span>·</span>
                            <span>{activeProCount} active Pro</span>
                          </div>
                        </div>
                      </div>

                      {/* Financial Accounting Metrics for This Root Network */}
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-right shrink-0 pl-11 lg:pl-0">
                        <div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Branch Plan Revenue
                          </div>
                          <div className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                            {formatINR(rootTree.subscriptionRevenueInBranch)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Commissions Paid
                          </div>
                          <div className="font-mono text-sm font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                            {formatINR(branchCommissionsTotal)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Net Admin Earnings
                          </div>
                          <div
                            className={`font-mono text-sm font-bold tabular-nums ${
                              rootTree.netAdminEarningsInBranch >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {formatINR(rootTree.netAdminEarningsInBranch)}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Tree Branches */}
                    {!isRootCollapsed && (
                      <div className="p-4 sm:p-5">
                        {filteredNodes.length === 0 ? (
                          <div className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
                            No sub-members in this tree match your active filters.
                          </div>
                        ) : (
                          renderTreeBranch(filteredNodes, 1, rootUid)
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : (
          /* Full Platform Referral Commission Ledger */
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                All Platform Referral Commission Entries
              </h2>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {filteredAdminLedger.length} entries
              </span>
            </div>

            {filteredAdminLedger.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No referral commission records found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                    <tr>
                      <th className="px-5 py-3 font-medium">Recipient (Referrer / Buyer)</th>
                      <th className="px-4 py-3 font-medium">Subscriber</th>
                      <th className="px-4 py-3 font-medium">Tier &amp; Share</th>
                      <th className="px-4 py-3 font-medium">Plan Paid</th>
                      <th className="px-4 py-3 font-medium">Date</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium text-right">Commission</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredAdminLedger.map((comm) => {
                      const isBuyer = isBuyerReferralReward(comm);
                      const level =
                        comm.referralLevel === 2 || comm.referralLevel === 3
                          ? comm.referralLevel
                          : 1;
                      const lvlMeta = getLevelMeta(level, commerceConfig);
                      return (
                        <tr
                          key={comm.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="px-5 py-3">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {isBuyer
                                ? comm.referredName || 'Referred Buyer'
                                : comm.referrerName || 'Referrer'}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                              {comm.referralCodeUsed || '—'}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                            {comm.referredName || 'Member'}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <span
                              className={`font-semibold ${
                                isBuyer ? 'text-teal-700 dark:text-teal-400' : lvlMeta.accentText
                              }`}
                            >
                              {isBuyer ? 'Buyer Bonus' : lvlMeta.short}
                            </span>{' '}
                            <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                              {comm.commissionPercent}%
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                            {comm.subscriptionPlanName}{' '}
                            <span className="font-mono text-slate-500 tabular-nums">
                              ({formatINR(comm.subscriptionAmount)})
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs font-mono text-slate-500">
                            {formatShortDate(comm.createdAt)}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            {comm.payoutStatus === 'upi_transferred'
                              ? `UPI Paid${comm.payoutReference ? ` · ${comm.payoutReference}` : ''}`
                              : 'Credited to Wallet'}
                          </td>
                          <td className="px-5 py-3 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            +{formatINR(comm.commissionAmount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  /* =========================================================================
   * MEMBER PERSONAL 3-LEVEL REFERRAL TREE VIEW
   * ========================================================================= */
  return (
    <div className="space-y-6">
      {/* Header Row */}
      <ThemeStageBanner
        variant="referrals"
        icon={<GitFork className="w-4 h-4 text-emerald-300 shrink-0" />}
        title="Referral Tree & Wallet Commissions"
        subtitle={`Track every member in your 3-level network (${commerceConfig.referralCommissionPercent}% L1 · ${commerceConfig.referralL2Percent}% L2 · ${commerceConfig.referralL3Percent}% L3) and see exact earnings credited to your Wallet.`}
        metrics={
          <>
            <span className="font-mono text-emerald-300 font-semibold">
              {tree.totalMembers} Members
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{formatINR(totalCombinedReferralEarned)} Earned</span>
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenWallet}
              className="btn-3d-royal btn-shine-sweep min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Wallet className="w-4 h-4" />
              Wallet ({formatINR(availableWalletBalance)})
            </button>
            <button
              type="button"
              onClick={onOpenSubscriptions}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
            >
              <Crown className="w-4 h-4 text-amber-300" />
              Pro Plans
            </button>
          </div>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="shine-card-3d texture-brushed-lux rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Gift className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Total Referral Earned
          </div>
          <div className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1">
            {formatINR(totalCombinedReferralEarned)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            Tree {formatINR(tree.totalCommissionEarned)} · Bonus {formatINR(buyerWelcomeBonusTotal)}
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenWallet}
          className="shine-card-3d texture-brushed-lux text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300 dark:hover:border-indigo-700 p-4 transition-colors"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              Wallet Available
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
            {formatINR(availableWalletBalance)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Includes all referral credits
          </div>
        </button>

        <div className="shine-card-3d texture-brushed-lux rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-slate-500" />
            Total Tree Members
          </div>
          <div className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
            {tree.totalMembers}
          </div>
          <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            L1: {tree.level1.length} · L2: {tree.level2.length} · L3: {tree.level3.length}
          </div>
        </div>

        <div className="shine-card-3d texture-brushed-lux rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Crown className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            Active Pro Referrals
          </div>
          <div className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
            {activeSubscribersCount}
          </div>
          <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            L1 {formatINR(tree.level1Earned)} · L2 {formatINR(tree.level2Earned)} · L3{' '}
            {formatINR(tree.level3Earned)}
          </div>
        </div>
      </div>

      {/* Invite & Share Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Your Permanent Referral Code
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <span className="font-mono text-xl font-bold tracking-wider text-slate-900 dark:text-white select-all">
              {permanentReferralCode}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xs sm:max-w-md font-mono">
              {referralLink}
            </span>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-1 font-mono tabular-nums">
            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
              Both Parties Paid in Wallet:
            </span>
            <span>
              Referrer L1 {commerceConfig.referralCommissionPercent}% · L2 {commerceConfig.referralL2Percent}% · L3 {commerceConfig.referralL3Percent}%
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-teal-700 dark:text-teal-400 font-semibold">
              New User Bonus {commerceConfig.referredUserBonusPercent}%
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleCopy('code', permanentReferralCode)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
          >
            {copiedKey === 'code' ? (
              <Check className="w-4 h-4 text-emerald-600" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            {copiedKey === 'code' ? 'Copied' : 'Copy Code'}
          </button>
          <button
            type="button"
            onClick={() => handleCopy('link', referralLink)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
          >
            {copiedKey === 'link' ? (
              <Check className="w-4 h-4 text-emerald-600" />
            ) : (
              <Share2 className="w-4 h-4" />
            )}
            {copiedKey === 'link' ? 'Link Copied' : 'Copy Link'}
          </button>
          <button
            type="button"
            onClick={handleShareWhatsApp}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <MessageCircle className="w-4 h-4" />
            Share on WhatsApp
          </button>
          <button
            type="button"
            onClick={handleNativeShare}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
          >
            <UserPlus className="w-4 h-4" />
            Invite
          </button>
        </div>
      </div>

      {/* Mode Switch + Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 w-full md:w-auto">
          <button
            type="button"
            onClick={() => setActiveTab('tree')}
            className={`flex-1 md:flex-none min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
              activeTab === 'tree'
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <GitFork className="w-3.5 h-3.5" />
            Visual Referral Tree ({tree.totalMembers})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ledger')}
            className={`flex-1 md:flex-none min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
              activeTab === 'ledger'
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Gift className="w-3.5 h-3.5" />
            Who Paid What ({myEarnedCommissions.length})
          </button>
        </div>

        {activeTab === 'tree' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-none sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search member or city..."
                className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value as LevelFilter)}
              aria-label="Filter by level"
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-800 dark:text-slate-100"
            >
              <option value="all">All Levels</option>
              <option value="1">Level 1 ({tree.level1.length})</option>
              <option value="2">Level 2 ({tree.level2.length})</option>
              <option value="3">Level 3 ({tree.level3.length})</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              aria-label="Filter by earnings status"
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-800 dark:text-slate-100"
            >
              <option value="all">All Members</option>
              <option value="earned">Commission Earned</option>
              <option value="pending_plan">Not Yet Subscribed</option>
            </select>

            {tree.totalMembers > 0 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={expandAll}
                  className="min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Expand All
                </button>
                <button
                  type="button"
                  onClick={collapseAll}
                  className="min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Collapse
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Content Area */}
      {activeTab === 'tree' ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-5">
          {/* Root Node ("YOU") */}
          <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/80 p-4 flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 overflow-hidden flex items-center justify-center font-bold text-sm shrink-0">
                {profile?.avatarUrl ? (
                  <img loading="lazy" decoding="async"
                    src={profile.avatarUrl}
                    alt={profile.displayName}
                    className="w-full h-full object-cover"
                   
                  />
                ) : (
                  (getPublicDisplayName(profile) || 'YO').slice(0, 2).toUpperCase()
                )}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="truncate">{getPublicDisplayName(profile) || 'You'}</span>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-400">
                    Root · You
                  </span>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2">
                  <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                    {permanentReferralCode}
                  </span>
                  <span>·</span>
                  <span>
                    {tree.level1.length} direct · {tree.level2.length} L2 · {tree.level3.length} L3
                  </span>
                </div>
              </div>
            </div>

            <div className="text-right">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Total Earned From Tree
              </div>
              <div className="font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatINR(tree.totalCommissionEarned)}
              </div>
            </div>
          </div>

          {/* Tree Branches */}
          {tree.totalMembers === 0 ? (
            <div className="py-10 text-center space-y-3 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              <GitFork className="w-8 h-8 mx-auto text-slate-400" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Your referral tree is ready to grow
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Share your referral code <strong className="font-mono">{permanentReferralCode}</strong> with friends and workers. Every time someone in your Level 1, 2, or 3 activates a Pro plan, your commission is automatically credited into your Wallet.
                </p>
              </div>
              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="brand-btn min-h-[44px] px-5 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                Invite First Member on WhatsApp
              </button>
            </div>
          ) : filteredRoots.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No referral members match your current search or filter.
            </div>
          ) : (
            <div className="space-y-2">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Tap any member card to inspect every plan commission received from them.
              </div>
              {renderTreeBranch(filteredRoots, 1)}
            </div>
          )}

          {/* Selected Node Summary Banner */}
          {selectedNode && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>
                Inspecting <strong className="text-slate-900 dark:text-slate-100">{selectedNode.displayName}</strong> (Level {selectedNode.level})
              </span>
              <button
                type="button"
                onClick={onOpenWallet}
                className="font-semibold text-indigo-700 dark:text-indigo-400 hover:underline flex items-center gap-1"
              >
                Verify in Wallet Ledger
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      ) : (
        /* Who Paid What Chronological Ledger */
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Referral Commission History (Credited to Wallet)
            </h2>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {myEarnedCommissions.length} payouts
            </span>
          </div>

          {myEarnedCommissions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No referral commissions credited yet. Once an invited member activates any paid Pro plan, the commission appears here and in your Wallet instantly.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                  <tr>
                    <th className="px-5 py-3 font-medium">Member &amp; Role</th>
                    <th className="px-4 py-3 font-medium">Your Share</th>
                    <th className="px-4 py-3 font-medium">Other Party Share</th>
                    <th className="px-4 py-3 font-medium">Plan Paid</th>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Wallet Status</th>
                    <th className="px-5 py-3 font-medium text-right">Credited</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {myEarnedCommissions.map((comm) => {
                    const isBuyer = isBuyerReferralReward(comm);
                    const level = comm.referralLevel === 2 || comm.referralLevel === 3 ? comm.referralLevel : 1;
                    const lvlMeta = getLevelMeta(level, commerceConfig);
                    const otherAmt = Number(comm.counterpartAmount || 0);
                    const otherPct = Number(comm.counterpartPercent || 0);
                    return (
                      <tr
                        key={comm.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="px-5 py-3">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {isBuyer
                              ? comm.referrerName || 'Your Referrer'
                              : comm.referredName || 'Referred Member'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {isBuyer ? 'You joined via referral' : 'Invited in your network'}
                            {comm.referralCodeUsed ? ` · ${comm.referralCodeUsed}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span
                            className={`font-semibold ${
                              isBuyer ? 'text-teal-700 dark:text-teal-400' : lvlMeta.accentText
                            }`}
                          >
                            {isBuyer ? 'Buyer Bonus' : lvlMeta.short}
                          </span>{' '}
                          <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                            {comm.commissionPercent}%
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {otherAmt > 0 ? (
                            <span>
                              {isBuyer ? 'Referrer' : 'Buyer'}: +{formatINR(otherAmt)} ({otherPct}%)
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                          {comm.subscriptionPlanName}{' '}
                          <span className="font-mono text-slate-500 tabular-nums">
                            ({formatINR(comm.subscriptionAmount)})
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs font-mono text-slate-500">
                          {formatShortDate(comm.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          {comm.payoutStatus === 'upi_transferred'
                            ? `UPI Paid${comm.payoutReference ? ` · ${comm.payoutReference}` : ''}`
                            : 'Credited to Wallet'}
                        </td>
                        <td className="px-5 py-3 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          +{formatINR(comm.commissionAmount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
