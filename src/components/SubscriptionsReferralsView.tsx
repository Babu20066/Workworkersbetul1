import React, { useMemo, useState } from 'react';
import {
  Award,
  BadgeCheck,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  Gift,
  GitFork,
  MessageCircle,
  QrCode,
  Receipt,
  Share2,
  ShieldCheck,
  Sparkles,
  Tag,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import type {
  PaymentVerificationRequest,
  PlatformCommerceConfig,
  PrivateUser,
  PublicProfile,
  ReferralCommissionRecord,
  SubscriptionPlan,
} from '../types';
import {
  buildReferralShareLink,
  buildReferralTree,
  computeValiditySummary,
  formatMonthsAndDays,
  generatePermanentReferralCode,
  isBuyerReferralReward,
  validateControllerCoupon,
  type ReferralTreeNode,
} from '../utils/commerceAndProfile';
import { formatINR } from '../utils/geo';
import { buildAppSharePayload } from '../utils/marketplaceTrust';
import { UpiPaymentModal } from './UpiPaymentModal';
import { ThemeStageBanner } from './ThemeStageBanner';
import { Tilt4DCard } from './Tilt4DCard';

interface SubscriptionsReferralsViewProps {
  uid: string | null;
  profile: PublicProfile | null;
  privateUser: PrivateUser | null;
  publicProfiles?: PublicProfile[];
  commerceConfig: PlatformCommerceConfig;
  appShareUrl?: string;
  paymentRequests: PaymentVerificationRequest[];
  referralCommissions: ReferralCommissionRecord[];
  onRequireAuth: () => void;
  onOpenProfileSettings: () => void;
  onOpenWallet: () => void;
  onOpenReferrals?: () => void;
  onSubmitSubscriptionPayment: (payload: {
    plan: SubscriptionPlan;
    originalAmount: number;
    discountAmount: number;
    finalAmount: number;
    couponCodeUsed?: string;
    referralCodeUsed?: string;
    utrNumber: string;
    receiptImageUrl: string;
  }) => Promise<void>;
  walletBalance?: number;
  onPaySubscriptionWithWallet?: (payload: {
    plan: SubscriptionPlan;
    originalAmount: number;
    discountAmount: number;
    finalAmount: number;
    couponCodeUsed?: string;
    referralCodeUsed?: string;
  }) => Promise<void>;
  onNotify?: (msg: string) => void;
}

export const SubscriptionsReferralsView: React.FC<SubscriptionsReferralsViewProps> = ({
  uid,
  profile,
  privateUser,
  publicProfiles = [],
  commerceConfig,
  appShareUrl,
  paymentRequests,
  referralCommissions,
  onRequireAuth,
  onOpenProfileSettings,
  onOpenWallet,
  onOpenReferrals,
  onSubmitSubscriptionPayment,
  walletBalance,
  onPaySubscriptionWithWallet,
  onNotify,
}) => {
  const [couponInput, setCouponInput] = useState('');
  const [appliedCouponCode, setAppliedCouponCode] = useState('');
  const [couponFeedback, setCouponFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(null);
  const [copiedKey, setCopiedKey] = useState<'code' | 'link' | null>(null);
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({});

  const permanentReferralCode = useMemo(() => {
    if (!uid) return '';
    return (
      profile?.referralCode ||
      generatePermanentReferralCode(profile?.displayName || 'Member', uid)
    );
  }, [uid, profile?.referralCode, profile?.displayName]);

  const activePlans = useMemo(
    () => commerceConfig.subscriptionPlans.filter((p) => p.isActive !== false),
    [commerceConfig.subscriptionPlans]
  );

  const officialCouponValidity = useMemo(
    () =>
      computeValiditySummary(
        commerceConfig.controllerCoupon.validFrom,
        commerceConfig.controllerCoupon.validUntil
      ),
    [commerceConfig.controllerCoupon.validFrom, commerceConfig.controllerCoupon.validUntil]
  );

  const showOfficialBanner =
    commerceConfig.controllerCoupon.showToNewUsers &&
    Boolean(commerceConfig.controllerCoupon.code) &&
    officialCouponValidity.status === 'active';

  const appliedCouponCheck = useMemo(() => {
    if (!appliedCouponCode) return null;
    return validateControllerCoupon(appliedCouponCode, commerceConfig);
  }, [appliedCouponCode, commerceConfig]);

  const activeDiscountPercent = appliedCouponCheck?.valid ? appliedCouponCheck.discountPercent : 0;

  const activeSubscriptionValidity = useMemo(() => {
    if (!profile?.subscriptionExpiresAt) return null;
    return computeValiditySummary(
      profile.subscriptionStartsAt || profile.createdAt || privateUser?.createdAt,
      profile.subscriptionExpiresAt
    );
  }, [
    profile?.subscriptionStartsAt,
    profile?.subscriptionExpiresAt,
    profile?.createdAt,
    privateUser?.createdAt,
  ]);

  const isActivePro =
    profile?.subscriptionStatus === 'active' &&
    activeSubscriptionValidity !== null &&
    activeSubscriptionValidity.status === 'active';

  const sharePayload = useMemo(
    () =>
      buildAppSharePayload(
        appShareUrl,
        permanentReferralCode || undefined,
        commerceConfig.referralCommissionPercent
      ),
    [appShareUrl, permanentReferralCode, commerceConfig.referralCommissionPercent]
  );

  const referralLink = useMemo(
    () => buildReferralShareLink(appShareUrl || '', permanentReferralCode),
    [appShareUrl, permanentReferralCode]
  );

  const effectiveReferralCode = useMemo(
    () => (privateUser?.referredByCode || '').trim().toUpperCase(),
    [privateUser?.referredByCode]
  );

  const matchedCheckoutReferrer = useMemo(() => {
    if (!effectiveReferralCode) return null;
    if (effectiveReferralCode === permanentReferralCode.toUpperCase()) return null;
    return (
      publicProfiles.find(
        (p) =>
          p.uid !== uid &&
          (p.referralCode || '').trim().toUpperCase() === effectiveReferralCode
      ) || null
    );
  }, [effectiveReferralCode, permanentReferralCode, publicProfiles, uid]);

  const myCommissions = useMemo(
    () =>
      referralCommissions
        .filter((c) => {
          if (isBuyerReferralReward(c)) return c.referredUid === uid;
          return c.referrerUid === uid;
        })
        .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')),
    [referralCommissions, uid]
  );

  const myReferrerOnlyCommissions = useMemo(
    () => myCommissions.filter((c) => !isBuyerReferralReward(c)),
    [myCommissions]
  );

  const myPayments = useMemo(
    () =>
      paymentRequests
        .filter((r) => r.uid === uid)
        .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')),
    [paymentRequests, uid]
  );

  const referralTree = useMemo(
    () => buildReferralTree(uid || '', publicProfiles, myReferrerOnlyCommissions, 3),
    [uid, publicProfiles, myReferrerOnlyCommissions]
  );

  const commissionStats = useMemo(() => {
    let total = 0;
    let transferred = 0;
    for (const c of myCommissions) {
      total += c.commissionAmount;
      if (c.payoutStatus === 'upi_transferred') transferred += c.commissionAmount;
    }
    return { total, transferred, inWallet: Math.max(0, total - transferred) };
  }, [myCommissions]);

  const toggleNodeExpand = (nodeUid: string) => {
    setExpandedNodes((prev) => ({ ...prev, [nodeUid]: prev[nodeUid] === false }));
  };

  const renderTreeNode = (node: ReferralTreeNode) => {
    const isExpanded = expandedNodes[node.uid] !== false;
    const levelLabel =
      node.level === 1
        ? `L1 · ${commerceConfig.referralCommissionPercent}%`
        : node.level === 2
        ? `L2 · ${commerceConfig.referralL2Percent}%`
        : `L3 · ${commerceConfig.referralL3Percent}%`;
    const levelColor =
      node.level === 1
        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
        : node.level === 2
        ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
        : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800';

    return (
      <div key={node.uid} className="space-y-2">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {node.children.length > 0 ? (
              <button
                type="button"
                onClick={() => toggleNodeExpand(node.uid)}
                className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                aria-label={isExpanded ? 'Collapse downline' : 'Expand downline'}
              >
                {isExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </button>
            ) : (
              <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[11px] font-mono text-slate-400 shrink-0">
                L{node.level}
              </span>
            )}
            <span className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold shrink-0 ${levelColor}`}>
              {levelLabel}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                <span>{node.displayName}</span>
                {node.verificationStatus === 'verified' && (
                  <BadgeCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                )}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {node.city} ·{' '}
                {node.subscriptionStatus === 'active'
                  ? `Pro Active (${node.subscriptionPlanName || 'Pro'})`
                  : 'Free Plan'}
                {node.children.length > 0 ? ` · ${node.children.length} downline` : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-auto shrink-0">
            <div className="text-right">
              <div className="text-[10px] text-slate-500">Earned from node</div>
              <div className="font-mono text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                +{formatINR(node.commissionEarned)}
              </div>
            </div>
          </div>
        </div>

        {node.children.length > 0 && isExpanded && (
          <div className="ml-4 sm:ml-7 pl-3 border-l border-dashed border-slate-300 dark:border-slate-700 space-y-2">
            {node.children.map((child) => renderTreeNode(child))}
          </div>
        )}
      </div>
    );
  };

  const handleApplyCoupon = (rawCode?: string) => {
    const candidate = (rawCode ?? couponInput).trim().toUpperCase();
    setCouponInput(candidate);
    if (!candidate) {
      setAppliedCouponCode('');
      setCouponFeedback(null);
      return;
    }
    const res = validateControllerCoupon(candidate, commerceConfig);
    if (res.valid) {
      setAppliedCouponCode(candidate);
      setCouponFeedback({ type: 'ok', text: res.message });
    } else {
      setAppliedCouponCode('');
      setCouponFeedback({ type: 'err', text: res.message });
    }
  };

  const handleCopy = async (text: string, key: 'code' | 'link', toastMsg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify?.(toastMsg);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      onNotify?.('Unable to copy automatically.');
    }
  };

  const computePlanPricing = (plan: SubscriptionPlan) => {
    const raw = Number(plan.priceInr);
    const original = Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;
    const discount =
      activeDiscountPercent > 0 ? Math.round((original * activeDiscountPercent) / 100) : 0;
    const final = Math.max(0, original - discount);
    return { original, discount, final };
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <ThemeStageBanner
        variant="subscriptions"
        icon={<Crown className="w-4 h-4 text-amber-300 shrink-0" />}
        title="Pro Subscriptions & Referral Hub"
        subtitle={`Upgrade to Pro with UPI verification, apply official discount coupons, and earn across a 3-level tree (L1 ${commerceConfig.referralCommissionPercent}% · L2 ${commerceConfig.referralL2Percent}% · L3 ${commerceConfig.referralL3Percent}%) whenever your network subscribes.`}
        metrics={
          <>
            <span className="font-mono text-amber-300 font-semibold">
              {activePlans.length} Pro Plans
            </span>
            <span aria-hidden="true">·</span>
            <span>{isActivePro ? 'Pro Active' : 'Instant UPI Activation'}</span>
          </>
        }
        actions={
          <button
            type="button"
            onClick={onOpenWallet}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Wallet className="w-4 h-4 text-amber-300" />
            Open Escrow Wallet
          </button>
        }
      />

      {/* SET 1: ACTIVE MEMBERSHIP & VALIDITY */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 brand-text" />
            <h2 className="font-display text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Set 1 · Membership Status &amp; Validity
            </h2>
          </div>
          <span
            className={`text-xs font-bold ${
              isActivePro
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {isActivePro ? 'Active Pro Member' : 'Free Standard Plan'}
          </span>
        </div>

        {!uid ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Continue with Google to unlock your permanent unique referral code, activate Pro plans, and track commission payouts in your Wallet.
            </p>
            <button
              type="button"
              onClick={onRequireAuth}
              className="brand-btn min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Continue with Google
            </button>
          </div>
        ) : isActivePro && activeSubscriptionValidity ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/60 dark:bg-emerald-950/25 p-3.5">
              <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                Active Plan
              </div>
              <div className="font-display text-lg font-bold text-slate-900 dark:text-white mt-0.5 flex items-center gap-1.5">
                <BadgeCheck className="w-4 h-4 text-emerald-600" />
                {profile?.subscriptionPlanName || 'Pro Membership'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Total validity: {activeSubscriptionValidity.totalLabel}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5">
              <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                Validity Period
              </div>
              <div className="font-mono text-sm font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {activeSubscriptionValidity.startFormatted} → {activeSubscriptionValidity.endFormatted}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Auto-tracked in Google Sheets &amp; Resume badge
              </div>
            </div>
            <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/25 p-3.5">
              <div className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                Remaining Validity
              </div>
              <div className="font-mono text-lg font-extrabold text-indigo-700 dark:text-indigo-300 mt-0.5 tabular-nums">
                {activeSubscriptionValidity.remainingLabel}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Renew anytime to extend seamlessly
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                You are currently on the Free Standard Plan
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Upgrade below to unlock the Pro verified badge on your Public Resume, priority Explore ranking, and priority Admin verification.
              </p>
            </div>
            {privateUser?.referredByCode && (
              <div className="text-xs font-mono text-indigo-700 dark:text-indigo-300 shrink-0">
                Referred by: <strong>{privateUser.referredByCode}</strong>
              </div>
            )}
          </div>
        )}
      </section>

      {/* SET 2: PRO PLANS & OFFICIAL COUPON ENGINE */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 brand-text" />
            <h2 className="font-display text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Set 2 · Pro Subscription Plans &amp; Coupon Discount
            </h2>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
            Official UPI: <strong className="text-slate-800 dark:text-slate-200">{commerceConfig.adminUpiId}</strong>
          </div>
        </div>

        {/* Official App Controller Coupon Callout (when toggled visible for new users) */}
        {showOfficialBanner && (
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/80 dark:bg-emerald-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5 flex-wrap">
                <Tag className="w-4 h-4 shrink-0" />
                <span>
                  Official Offer: Use Code{' '}
                  <span className="font-mono text-sm underline decoration-dotted">
                    {commerceConfig.controllerCoupon.code}
                  </span>{' '}
                  for {commerceConfig.controllerCoupon.discountPercent}% OFF
                </span>
              </div>
              <div className="text-xs text-emerald-700/90 dark:text-emerald-400/90">
                {commerceConfig.controllerCoupon.description ||
                  'Instant percentage discount on all Pro subscription plans.'}{' '}
                · Valid {officialCouponValidity.startFormatted} – {officialCouponValidity.endFormatted} (
                <strong>{officialCouponValidity.remainingLabel}</strong> · Total{' '}
                {officialCouponValidity.totalLabel})
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleApplyCoupon(commerceConfig.controllerCoupon.code)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              {appliedCouponCode === commerceConfig.controllerCoupon.code
                ? 'Coupon Applied ✓'
                : `Apply ${commerceConfig.controllerCoupon.code}`}
            </button>
          </div>
        )}

        {/* Manual Coupon Code Box */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Tag className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              maxLength={32}
              value={couponInput}
              onChange={(e) =>
                setCouponInput(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))
              }
              placeholder="Have an official App Controller coupon code? Enter here..."
              className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm font-mono uppercase rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleApplyCoupon()}
              className="brand-btn min-h-[44px] px-5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap"
            >
              Apply Coupon
            </button>
            {appliedCouponCode && (
              <button
                type="button"
                onClick={() => {
                  setCouponInput('');
                  setAppliedCouponCode('');
                  setCouponFeedback(null);
                }}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                Remove
              </button>
            )}
          </div>
        </div>

        {couponFeedback && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-center gap-2 ${
              couponFeedback.type === 'ok'
                ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                : 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
            }`}
          >
            {couponFeedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{couponFeedback.text}</span>
          </div>
        )}

        {/* Two-Party Referral Code Box (Guaranteed Wallet Reward for Both Parties) */}
        <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-900/70 bg-indigo-50/50 dark:bg-indigo-950/25 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Gift className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Two-Party Referral Wallet Reward</span>
            </div>
            <span className="text-[11px] font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
              You get {commerceConfig.referredUserBonusPercent}% · Referrer gets {commerceConfig.referralCommissionPercent}%
            </span>
          </div>

          {privateUser?.referredByCode ? (
            <div className="text-xs text-slate-700 dark:text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25 px-3 py-2.5">
              <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                Permanently Locked Referrer:
              </span>
              <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">
                {privateUser.referredByCode}
              </span>
              {matchedCheckoutReferrer && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Referrer:{' '}
                    <strong>
                      {matchedCheckoutReferrer.publicDisplayName ||
                        matchedCheckoutReferrer.displayName}
                    </strong>
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                3-Level Tree Active (L1 {commerceConfig.referralCommissionPercent}% · L2{' '}
                {commerceConfig.referralL2Percent}% · L3 {commerceConfig.referralL3Percent}%)
              </span>
            </div>
          ) : (
            <div className="text-xs text-slate-600 dark:text-slate-400 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 px-3 py-2.5">
              Referral codes are locked at <strong>new account signup</strong> only. Existing accounts cannot add or change a referrer later — share your own link below to build your 3-level team (L1/L2/L3).
            </div>
          )}
        </div>

        {/* Plan Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {activePlans.map((plan) => {
            const pricing = computePlanPricing(plan);
            const isPopular = /popular|best/i.test(plan.badge || '');
            return (
              <Tilt4DCard
                key={plan.id}
                shine
                maxTilt={5}
                glowColor={
                  isPopular ? 'rgba(245, 158, 11, 0.24)' : 'rgba(56, 189, 248, 0.2)'
                }
                className={`texture-brushed-lux rounded-2xl border p-5 transition-colors ${
                  isPopular
                    ? 'brand-border bg-slate-50/85 dark:bg-slate-950/80 shadow-md'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/50'
                }`}
              >
                <div className="flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                          {plan.name}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {plan.tagline || `${formatMonthsAndDays(plan.durationDays)} validity`}
                        </p>
                      </div>
                      {plan.badge && (
                        <span className="text-[11px] font-bold brand-text shrink-0">
                          {plan.badge}
                        </span>
                      )}
                    </div>

                    <div className="pt-1">
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {formatINR(pricing.final)}
                        </span>
                        {pricing.discount > 0 && (
                          <span className="font-mono text-sm text-slate-400 line-through tabular-nums">
                            {formatINR(pricing.original)}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                        Validity: {formatMonthsAndDays(plan.durationDays)} ({plan.durationDays} days)
                      </div>
                      {pricing.discount > 0 && (
                        <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                          You save {formatINR(pricing.discount)} with {appliedCouponCode}
                        </div>
                      )}
                      {effectiveReferralCode &&
                        effectiveReferralCode !== permanentReferralCode.toUpperCase() && (
                          <div className="mt-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/60 px-2.5 py-1.5 text-[11px] font-mono tabular-nums text-emerald-800 dark:text-emerald-300">
                            You get +{formatINR(Math.round((pricing.final * commerceConfig.referredUserBonusPercent) / 100))} ({commerceConfig.referredUserBonusPercent}%) · Referrer gets +{formatINR(Math.round((pricing.final * commerceConfig.referralCommissionPercent) / 100))} ({commerceConfig.referralCommissionPercent}%)
                          </div>
                        )}
                    </div>

                    <ul className="space-y-2 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                      {plan.features.map((feat, idx) => (
                        <li
                          key={idx}
                          className="text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (!uid) {
                        onRequireAuth();
                        return;
                      }
                      if (pricing.final <= 0) {
                        const refClean =
                          effectiveReferralCode &&
                          effectiveReferralCode !== permanentReferralCode.toUpperCase()
                            ? effectiveReferralCode
                            : undefined;
                        void onSubmitSubscriptionPayment({
                          plan,
                          originalAmount: pricing.original,
                          discountAmount: pricing.discount,
                          finalAmount: 0,
                          couponCodeUsed: appliedCouponCode || undefined,
                          referralCodeUsed: refClean,
                          utrNumber: 'FREE_PLAN_INSTANT',
                          receiptImageUrl: '',
                        });
                        return;
                      }
                      setSelectedPlan(plan);
                    }}
                    className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                      pricing.final <= 0
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-[0_8px_18px_-6px_rgba(16,185,129,0.65)]'
                        : 'btn-3d-royal btn-shine-sweep'
                    }`}
                  >
                    {pricing.final <= 0 ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        Activate Free Plan Instantly
                      </>
                    ) : (
                      <>
                        <QrCode className="w-4 h-4" />
                        Pay {formatINR(pricing.final)} via UPI &amp; Verify
                      </>
                    )}
                  </button>
                </div>
              </Tilt4DCard>
            );
          })}
        </div>
      </section>

      {/* SET 3: PERMANENT REFERRAL CODE, SHARE LINK & COMMISSION TRACKER */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gift className="w-4 h-4 brand-text" />
            <h2 className="font-display text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Set 3 · 3-Level Referral Tree &amp; Commission Rewards
            </h2>
          </div>
          <span className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
            L1: {commerceConfig.referralCommissionPercent}% · L2: {commerceConfig.referralL2Percent}% · L3: {commerceConfig.referralL3Percent}%
          </span>
        </div>

        {!uid ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 text-xs text-slate-600 dark:text-slate-400">
            Create an account to receive your permanent unique referral code and start earning {commerceConfig.referralCommissionPercent}% wallet commissions.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Permanent Code & Share Card */}
              <div className="lg:col-span-7 rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/20 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                      Permanent Unique Code (Never Changes)
                    </div>
                    <div className="font-mono text-2xl font-extrabold tracking-wider text-slate-900 dark:text-white mt-0.5">
                      {permanentReferralCode}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy(
                        permanentReferralCode,
                        'code',
                        `Copied permanent code ${permanentReferralCode}`
                      )
                    }
                    className="btn-3d-surface min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 shrink-0"
                  >
                    {copiedKey === 'code' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedKey === 'code' ? 'Copied' : 'Copy Code'}
                  </button>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Auto-Fill Invite Link (opens Registration with your code pre-filled)
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-200 truncate">
                      {referralLink}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(
                          referralLink,
                          'link',
                          'Referral invite link copied!'
                        )
                      }
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1 shrink-0"
                    >
                      {copiedKey === 'link' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5" />
                      )}
                      {copiedKey === 'link' ? 'Copied' : 'Copy Link'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href={sharePayload.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Share Referral Link on WhatsApp
                  </a>
                  {onOpenReferrals && (
                    <button
                      type="button"
                      onClick={onOpenReferrals}
                      className="min-h-[40px] px-4 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-indigo-100 dark:hover:bg-indigo-950/70"
                    >
                      <GitFork className="w-4 h-4" />
                      Open Full Visual Tree →
                    </button>
                  )}
                </div>
              </div>

              {/* Payout UPI & Commission KPIs */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 flex flex-col justify-between gap-3">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <div className="text-[11px] text-slate-500">Total Earned</div>
                    <div className="font-mono text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                      {formatINR(commissionStats.total)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">In Wallet</div>
                    <div className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {formatINR(commissionStats.inWallet)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">UPI Paid</div>
                    <div className="font-mono text-lg font-bold text-indigo-700 dark:text-indigo-400 tabular-nums mt-0.5">
                      {formatINR(commissionStats.transferred)}
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Your Payout UPI ID
                    </span>
                    <button
                      type="button"
                      onClick={onOpenProfileSettings}
                      className="text-xs font-semibold brand-text hover:underline"
                    >
                      {privateUser?.upiId ? 'Edit in Profile' : 'Add UPI ID →'}
                    </button>
                  </div>
                  <div className="text-xs font-mono text-slate-600 dark:text-slate-300">
                    {privateUser?.upiId ? (
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        {privateUser.upiId} · Ready for direct Admin commission payouts
                      </span>
                    ) : (
                      <span className="text-amber-700 dark:text-amber-400">
                        Not added yet — save your UPI ID in Profile so Admin can transfer your commission directly.
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* 3-Level Referral Network Tree */}
            <div className="space-y-3 pt-1">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <GitFork className="w-4 h-4 brand-text" />
                  3-Level Referral Tree ({referralTree.totalMembers} members in downline)
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums">
                  <span className="px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300">
                    L1 ({commerceConfig.referralCommissionPercent}%): {referralTree.level1.length}
                  </span>
                  <span className="px-2 py-0.5 rounded-md border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300">
                    L2 ({commerceConfig.referralL2Percent}%): {referralTree.level2.length}
                  </span>
                  <span className="px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300">
                    L3 ({commerceConfig.referralL3Percent}%): {referralTree.level3.length}
                  </span>
                </div>
              </div>

              {referralTree.roots.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-4 text-center text-xs text-slate-500 flex flex-col items-center gap-1.5">
                  <Users className="w-5 h-5 text-slate-400" />
                  <span>
                    Your 3-level tree is empty right now. Level 1 gives you {commerceConfig.referralCommissionPercent}%, Level 2 gives {commerceConfig.referralL2Percent}%, and Level 3 gives {commerceConfig.referralL3Percent}% when downline members activate Pro!
                  </span>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3.5 space-y-2.5">
                  {referralTree.roots.map((rootNode) => renderTreeNode(rootNode))}
                </div>
              )}
            </div>

            {/* Commission Records List */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Referral Commission Ledger ({myCommissions.length})
              </div>
              {myCommissions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-5 text-center text-xs text-slate-500">
                  No referral commissions yet. Share your link above — when your friends or their 2nd/3rd level referrals activate a Pro plan, commissions credit automatically!
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Referred Member</th>
                        <th className="px-4 py-2.5 font-medium">Level</th>
                        <th className="px-4 py-2.5 font-medium">Subscription Plan</th>
                        <th className="px-4 py-2.5 font-medium">Rate</th>
                        <th className="px-4 py-2.5 font-medium">Commission</th>
                        <th className="px-4 py-2.5 font-medium text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {myCommissions.map((c) => {
                        const isBuyer = isBuyerReferralReward(c);
                        const lvl = isBuyer ? 0 : c.referralLevel || 1;
                        return (
                          <tr key={c.id}>
                            <td className="px-4 py-2.5">
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {isBuyer ? c.referrerName || 'Referrer' : c.referredName}
                              </div>
                              {typeof c.counterpartAmount === 'number' && c.counterpartAmount > 0 && (
                                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                                  {isBuyer ? 'Referrer got' : 'Buyer got'} +{formatINR(c.counterpartAmount)} ({c.counterpartPercent || 0}%)
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[11px] font-bold">
                              <span
                                className={
                                  isBuyer
                                    ? 'text-teal-700 dark:text-teal-400'
                                    : lvl === 1
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : lvl === 2
                                    ? 'text-indigo-700 dark:text-indigo-400'
                                    : 'text-amber-700 dark:text-amber-400'
                                }
                              >
                                {isBuyer ? 'Welcome Bonus' : `L${lvl} ${lvl === 1 ? 'Direct' : 'Tree'}`}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                              {c.subscriptionPlanName} ({formatINR(c.subscriptionAmount)})
                            </td>
                            <td className="px-4 py-2.5 font-mono tabular-nums">
                              {c.commissionPercent}%
                            </td>
                            <td className="px-4 py-2.5 font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                              +{formatINR(c.commissionAmount)}
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <span
                                className={`font-semibold ${
                                  c.payoutStatus === 'upi_transferred'
                                    ? 'text-indigo-700 dark:text-indigo-400'
                                    : 'text-emerald-700 dark:text-emerald-400'
                                }`}
                              >
                                {c.payoutStatus === 'upi_transferred'
                                  ? `UPI Paid${c.payoutReference ? ` (${c.payoutReference})` : ''}`
                                  : 'Credited to Wallet'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {/* SET 4: MY UPI PAYMENT VERIFICATION HISTORY */}
      {uid && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 brand-text" />
              <h2 className="font-display text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Set 4 · My UPI Verification Requests ({myPayments.length})
              </h2>
            </div>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>

          {myPayments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-5 text-center text-xs text-slate-500">
              No UPI verification requests submitted yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
              {myPayments.map((req) => (
                <div
                  key={req.id}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                      <span>
                        {req.purpose === 'subscription'
                          ? `Subscription · ${req.planName || 'Pro Plan'}`
                          : 'Wallet Top-Up (UPI)'}
                      </span>
                      <span className="font-mono tabular-nums brand-text">
                        {formatINR(req.finalAmount)}
                      </span>
                      {req.couponCodeUsed && (
                        <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                          Coupon: {req.couponCodeUsed}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      UTR: {req.utrNumber} · Paid to {req.adminUpiId}
                    </div>
                    {req.adminNote && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        Admin Note: {req.adminNote}
                      </div>
                    )}
                  </div>
                  <div className="text-xs font-bold shrink-0">
                    {req.status === 'approved' ? (
                      <span className="text-emerald-700 dark:text-emerald-400">Approved ✓</span>
                    ) : req.status === 'rejected' ? (
                      <span className="text-red-600 dark:text-red-400">Rejected</span>
                    ) : (
                      <span className="text-amber-700 dark:text-amber-400">
                        Pending Admin Review
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* UPI Checkout Modal for Selected Plan */}
      {selectedPlan && (
        <UpiPaymentModal
          isOpen={Boolean(selectedPlan)}
          onClose={() => setSelectedPlan(null)}
          purpose="subscription"
          title={`Activate ${selectedPlan.name}`}
          subtitle={`Validity: ${formatMonthsAndDays(selectedPlan.durationDays)} · Pay via official Admin UPI & upload proof`}
          originalAmount={computePlanPricing(selectedPlan).original}
          discountAmount={computePlanPricing(selectedPlan).discount}
          finalAmount={computePlanPricing(selectedPlan).final}
          couponCodeUsed={activeDiscountPercent > 0 ? appliedCouponCode : undefined}
          planName={selectedPlan.name}
          durationDays={selectedPlan.durationDays}
          commerceConfig={commerceConfig}
          walletBalance={walletBalance}
          onPayWithWallet={
            onPaySubscriptionWithWallet
              ? async () => {
                  const pricing = computePlanPricing(selectedPlan);
                  await onPaySubscriptionWithWallet({
                    plan: selectedPlan,
                    originalAmount: pricing.original,
                    discountAmount: pricing.discount,
                    finalAmount: pricing.final,
                    couponCodeUsed: activeDiscountPercent > 0 ? appliedCouponCode : undefined,
                    referralCodeUsed:
                      effectiveReferralCode &&
                      effectiveReferralCode !== permanentReferralCode.toUpperCase()
                        ? effectiveReferralCode
                        : undefined,
                  });
                }
              : undefined
          }
          onSubmitProof={async ({ utrNumber, receiptImageUrl }) => {
            const pricing = computePlanPricing(selectedPlan);
            await onSubmitSubscriptionPayment({
              plan: selectedPlan,
              originalAmount: pricing.original,
              discountAmount: pricing.discount,
              finalAmount: pricing.final,
              couponCodeUsed: activeDiscountPercent > 0 ? appliedCouponCode : undefined,
              referralCodeUsed:
                effectiveReferralCode &&
                effectiveReferralCode !== permanentReferralCode.toUpperCase()
                  ? effectiveReferralCode
                  : undefined,
              utrNumber,
              receiptImageUrl,
            });
          }}
        />
      )}
    </div>
  );
};
