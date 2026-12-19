import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Building2,
  Check,
  Crown,
  HardHat,
  KeyRound,
  Lock,
  Palette,
  Plus,
  QrCode,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sliders,
  Store,
  Trash2,
  Unlock,
  UserCheck,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import type {
  NetworkIdentity,
  PaymentVerificationRequest,
  PlatformCommerceConfig,
  PrivateUser,
  PublicProfile,
  RoleSubscriptionPolicy,
  SubscriptionControlConfig,
  SubscriptionLockTheme,
  SubscriptionPlan,
  SubscriptionServiceKey,
  UserRole,
} from '../types';
import {
  checkHasActiveSubscription,
  getPublicDisplayName,
  mergeSubscriptionControlConfig,
  resolveEffectiveNetworkIdentity,
} from '../utils/commerceAndProfile';
import { formatINR } from '../utils/geo';
import { SUBSCRIPTION_LOCK_THEMES } from './SubscriptionLockGate';

interface AdminSubscriptionControlPanelProps {
  commerceConfig: PlatformCommerceConfig;
  profiles: PublicProfile[];
  users: PrivateUser[];
  paymentRequests: PaymentVerificationRequest[];
  onSaveCommerceConfig: (next: PlatformCommerceConfig) => Promise<void>;
  onUpdateUserMembership?: (params: {
    targetUid: string;
    subscriptionStatus: 'none' | 'active' | 'expired';
    subscriptionPlanId?: string;
    subscriptionPlanName?: string;
    subscriptionExpiresAt?: string;
    role?: UserRole;
    note?: string;
  }) => Promise<void>;
  onInspectMember?: (uid: string) => void;
  onOpenPaymentsTab?: () => void;
  onNotify?: (message: string) => void;
}

type RoleMeta = {
  id: NetworkIdentity;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  activeBorder: string;
  iconActive: string;
  iconMuted: string;
  switchOn: string;
  accentText: string;
};

const ROLE_CARDS_META: RoleMeta[] = [
  {
    id: 'worker',
    title: 'Worker',
    subtitle: 'Daily wage, skilled trade & shift workers applying for jobs',
    icon: Wrench,
    activeBorder: 'border-emerald-300 dark:border-emerald-800/80',
    iconActive: 'bg-emerald-600 text-white',
    iconMuted: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300',
    switchOn: 'bg-emerald-600',
    accentText: 'text-emerald-700 dark:text-emerald-400',
  },
  {
    id: 'shop_owner',
    title: 'Shop Owner',
    subtitle: 'Local shops, showrooms & business owners posting work & hiring',
    icon: Store,
    activeBorder: 'border-amber-300 dark:border-amber-800/80',
    iconActive: 'bg-amber-600 text-white',
    iconMuted: 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300',
    switchOn: 'bg-amber-600',
    accentText: 'text-amber-700 dark:text-amber-400',
  },
  {
    id: 'contractor',
    title: 'Contractor',
    subtitle: 'Project & site contractors hiring teams and posting shifts',
    icon: HardHat,
    activeBorder: 'border-indigo-300 dark:border-indigo-800/80',
    iconActive: 'bg-indigo-600 text-white',
    iconMuted: 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300',
    switchOn: 'bg-indigo-600',
    accentText: 'text-indigo-700 dark:text-indigo-400',
  },
  {
    id: 'employee',
    title: 'Employee',
    subtitle: 'Office staff, managers & salaried job seekers',
    icon: Building2,
    activeBorder: 'border-blue-300 dark:border-blue-800/80',
    iconActive: 'bg-blue-600 text-white',
    iconMuted: 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300',
    switchOn: 'bg-blue-600',
    accentText: 'text-blue-700 dark:text-blue-400',
  },
  {
    id: 'freelancer',
    title: 'Freelancer',
    subtitle: 'Independent technicians & service providers taking or posting gigs',
    icon: Briefcase,
    activeBorder: 'border-violet-300 dark:border-violet-800/80',
    iconActive: 'bg-violet-600 text-white',
    iconMuted: 'bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300',
    switchOn: 'bg-violet-600',
    accentText: 'text-violet-700 dark:text-violet-400',
  },
];

const SERVICE_TOGGLE_ITEMS: Array<{
  key: SubscriptionServiceKey;
  label: string;
  hint: string;
}> = [
  { key: 'applyJobs', label: 'Apply / Accept Jobs', hint: 'Blocks job applications' },
  { key: 'postJobs', label: 'Post New Jobs', hint: 'Blocks creating job listings' },
  { key: 'hireAndInvite', label: 'Hire & Invite Workers', hint: 'Blocks approvals & invites' },
  { key: 'networkDirectory', label: 'Network Contact', hint: 'Blocks directory connect/invite' },
  { key: 'walletWithdrawals', label: 'Wallet Withdrawals', hint: 'Blocks UPI payout requests' },
];

type SubManagerViewTab = 'switches' | 'theme_rules' | 'plans' | 'members';

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  activeTrackClass?: string;
  label: string;
  disabled?: boolean;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  activeTrackClass = 'bg-emerald-600',
  label,
  disabled = false,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 disabled:opacity-45 cursor-pointer ${
      checked ? activeTrackClass : 'bg-slate-300 dark:bg-slate-700'
    }`}
  >
    <span
      className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
        checked ? 'translate-x-6' : 'translate-x-1'
      }`}
    />
  </button>
);

export const AdminSubscriptionControlPanel: React.FC<AdminSubscriptionControlPanelProps> = ({
  commerceConfig,
  profiles,
  users,
  paymentRequests,
  onSaveCommerceConfig,
  onUpdateUserMembership,
  onInspectMember,
  onOpenPaymentsTab,
  onNotify,
}) => {
  const [sectionTab, setSectionTab] = useState<SubManagerViewTab>('switches');
  const [control, setControl] = useState<SubscriptionControlConfig>(() =>
    mergeSubscriptionControlConfig(commerceConfig.subscriptionControl)
  );
  const [plans, setPlans] = useState<SubscriptionPlan[]>(() =>
    (commerceConfig.subscriptionPlans || []).map((p) => ({ ...p, features: [...(p.features || [])] }))
  );
  const [adminUpiId, setAdminUpiId] = useState(commerceConfig.adminUpiId || '');
  const [adminUpiPayeeName, setAdminUpiPayeeName] = useState(
    commerceConfig.adminUpiPayeeName || ''
  );
  const [saving, setSaving] = useState(false);

  // Members tab filters
  const [memberSearch, setMemberSearch] = useState('');
  const [memberRoleFilter, setMemberRoleFilter] = useState<'all' | NetworkIdentity>('all');
  const [memberStatusFilter, setMemberStatusFilter] = useState<'all' | 'active' | 'unsubscribed'>(
    'all'
  );
  const [memberActionUid, setMemberActionUid] = useState<string | null>(null);

  // Sync local draft when commerceConfig updates externally
  useEffect(() => {
    setControl(mergeSubscriptionControlConfig(commerceConfig.subscriptionControl));
    setPlans(
      (commerceConfig.subscriptionPlans || []).map((p) => ({
        ...p,
        features: [...(p.features || [])],
      }))
    );
    setAdminUpiId(commerceConfig.adminUpiId || '');
    setAdminUpiPayeeName(commerceConfig.adminUpiPayeeName || '');
  }, [commerceConfig]);

  const baselineSignature = useMemo(
    () =>
      JSON.stringify({
        control: mergeSubscriptionControlConfig(commerceConfig.subscriptionControl),
        plans: commerceConfig.subscriptionPlans || [],
        adminUpiId: commerceConfig.adminUpiId || '',
        adminUpiPayeeName: commerceConfig.adminUpiPayeeName || '',
      }),
    [commerceConfig]
  );

  const currentSignature = useMemo(
    () =>
      JSON.stringify({
        control,
        plans,
        adminUpiId,
        adminUpiPayeeName,
      }),
    [control, plans, adminUpiId, adminUpiPayeeName]
  );

  const hasUnsavedChanges = baselineSignature !== currentSignature;

  // Live role-wise member & subscriber stats
  const roleStats = useMemo(() => {
    const counts: Record<NetworkIdentity, { total: number; subscribed: number; locked: number }> = {
      worker: { total: 0, subscribed: 0, locked: 0 },
      shop_owner: { total: 0, subscribed: 0, locked: 0 },
      contractor: { total: 0, subscribed: 0, locked: 0 },
      employee: { total: 0, subscribed: 0, locked: 0 },
      freelancer: { total: 0, subscribed: 0, locked: 0 },
    };

    for (const p of profiles) {
      if (p.isAdmin || p.isPrimeAdmin) continue;
      const id = resolveEffectiveNetworkIdentity(p);
      const sub = checkHasActiveSubscription(p, control.gracePeriodDays);
      counts[id].total += 1;
      if (sub.active) {
        counts[id].subscribed += 1;
      } else if (control.masterEnabled && control.roles[id]?.enabled) {
        counts[id].locked += 1;
      }
    }
    return counts;
  }, [profiles, control]);

  const kpiSummary = useMemo(() => {
    const allIds: NetworkIdentity[] = [
      'worker',
      'shop_owner',
      'contractor',
      'employee',
      'freelancer',
    ];
    let totalSubscribed = 0;
    let totalLocked = 0;
    let enforcedRolesCount = 0;

    for (const id of allIds) {
      totalSubscribed += roleStats[id].subscribed;
      totalLocked += roleStats[id].locked;
      if (control.masterEnabled && control.roles[id]?.enabled) {
        enforcedRolesCount += 1;
      }
    }

    const pendingSubPayments = paymentRequests.filter(
      (r) => r.purpose === 'subscription' && r.status === 'pending'
    ).length;

    const activePlansCount = plans.filter((p) => p.isActive !== false).length;

    return {
      totalSubscribed,
      totalLocked,
      enforcedRolesCount,
      pendingSubPayments,
      activePlansCount,
    };
  }, [roleStats, control, paymentRequests, plans]);

  const updateRolePolicy = (
    roleId: NetworkIdentity,
    updater: (prev: RoleSubscriptionPolicy) => RoleSubscriptionPolicy
  ) => {
    setControl((prev) => ({
      ...prev,
      roles: {
        ...prev.roles,
        [roleId]: updater(prev.roles[roleId]),
      },
    }));
  };

  const applyPreset = (
    preset: 'workers_only' | 'shops_contractors' | 'all_mandatory' | 'all_free'
  ) => {
    setControl((prev) => {
      if (preset === 'all_free') {
        return {
          ...prev,
          masterEnabled: false,
          requireKycWithSubscription: false,
          roles: {
            worker: { ...prev.roles.worker, enabled: false, showPlanBannerAndNav: false },
            employee: { ...prev.roles.employee, enabled: false, showPlanBannerAndNav: false },
            shop_owner: { ...prev.roles.shop_owner, enabled: false, showPlanBannerAndNav: false },
            contractor: { ...prev.roles.contractor, enabled: false, showPlanBannerAndNav: false },
            freelancer: { ...prev.roles.freelancer, enabled: false, showPlanBannerAndNav: false },
          },
        };
      }
      if (preset === 'workers_only') {
        return {
          ...prev,
          masterEnabled: true,
          roles: {
            worker: { ...prev.roles.worker, enabled: true, showPlanBannerAndNav: true },
            employee: { ...prev.roles.employee, enabled: true, showPlanBannerAndNav: true },
            shop_owner: { ...prev.roles.shop_owner, enabled: false, showPlanBannerAndNav: false },
            contractor: { ...prev.roles.contractor, enabled: false, showPlanBannerAndNav: false },
            freelancer: { ...prev.roles.freelancer, enabled: false, showPlanBannerAndNav: false },
          },
        };
      }
      if (preset === 'shops_contractors') {
        return {
          ...prev,
          masterEnabled: true,
          roles: {
            worker: { ...prev.roles.worker, enabled: false, showPlanBannerAndNav: false },
            employee: { ...prev.roles.employee, enabled: false, showPlanBannerAndNav: false },
            shop_owner: { ...prev.roles.shop_owner, enabled: true, showPlanBannerAndNav: true },
            contractor: { ...prev.roles.contractor, enabled: true, showPlanBannerAndNav: true },
            freelancer: { ...prev.roles.freelancer, enabled: false, showPlanBannerAndNav: false },
          },
        };
      }
      // all_mandatory
      return {
        ...prev,
        masterEnabled: true,
        roles: {
          worker: { ...prev.roles.worker, enabled: true, showPlanBannerAndNav: true },
          employee: { ...prev.roles.employee, enabled: true, showPlanBannerAndNav: true },
          shop_owner: { ...prev.roles.shop_owner, enabled: true, showPlanBannerAndNav: true },
          contractor: { ...prev.roles.contractor, enabled: true, showPlanBannerAndNav: true },
          freelancer: { ...prev.roles.freelancer, enabled: true, showPlanBannerAndNav: true },
        },
      };
    });
  };

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      const nextConfig: PlatformCommerceConfig = {
        ...commerceConfig,
        adminUpiId: adminUpiId.trim() || commerceConfig.adminUpiId,
        adminUpiPayeeName: adminUpiPayeeName.trim() || commerceConfig.adminUpiPayeeName,
        subscriptionPlans: plans.map((p, i) => ({
          ...p,
          id: p.id || `plan_${Date.now()}_${i}`,
          name: p.name.trim() || `Plan ${i + 1}`,
          priceInr: Math.max(
            0,
            Number.isFinite(Number(p.priceInr)) ? Math.round(Number(p.priceInr)) : 99
          ),
          durationDays: Math.max(1, Math.round(Number(p.durationDays) || 30)),
        })),
        subscriptionControl: control,
      };
      await onSaveCommerceConfig(nextConfig);
    } finally {
      setSaving(false);
    }
  };

  const handleResetChanges = () => {
    setControl(mergeSubscriptionControlConfig(commerceConfig.subscriptionControl));
    setPlans(
      (commerceConfig.subscriptionPlans || []).map((p) => ({
        ...p,
        features: [...(p.features || [])],
      }))
    );
    setAdminUpiId(commerceConfig.adminUpiId || '');
    setAdminUpiPayeeName(commerceConfig.adminUpiPayeeName || '');
  };

  const filteredMembers = useMemo(() => {
    const userByUid = new Map<string, PrivateUser>();
    for (const u of users) userByUid.set(u.uid, u);

    return profiles
      .filter((p) => !p.isAdmin && !p.isPrimeAdmin)
      .map((p) => {
        const priv = userByUid.get(p.uid);
        const identity = resolveEffectiveNetworkIdentity(p);
        const sub = checkHasActiveSubscription(p, control.gracePeriodDays);
        const isLockedNow =
          control.masterEnabled && Boolean(control.roles[identity]?.enabled) && !sub.active;
        return { profile: p, priv, identity, sub, isLockedNow };
      })
      .filter((row) => {
        if (memberRoleFilter !== 'all' && row.identity !== memberRoleFilter) return false;
        if (memberStatusFilter === 'active' && !row.sub.active) return false;
        if (memberStatusFilter === 'unsubscribed' && row.sub.active) return false;
        if (memberSearch.trim()) {
          const q = memberSearch.toLowerCase();
          const hay = `${getPublicDisplayName(row.profile)} ${row.priv?.email || ''} ${row.priv?.phone || ''} ${row.profile.city || ''} ${row.profile.subscriptionPlanName || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => Number(b.sub.active) - Number(a.sub.active));
  }, [profiles, users, control, memberRoleFilter, memberStatusFilter, memberSearch]);

  const handleQuickMemberGrant = async (
    targetUid: string,
    action: 'grant_30' | 'revoke'
  ) => {
    if (!onUpdateUserMembership) return;
    setMemberActionUid(targetUid);
    try {
      const defaultPlan = plans.find((p) => p.isActive !== false) || plans[0];
      if (action === 'grant_30') {
        const days = defaultPlan?.durationDays || 30;
        const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
        await onUpdateUserMembership({
          targetUid,
          subscriptionStatus: 'active',
          subscriptionPlanId: defaultPlan?.id || 'plan_monthly_pro',
          subscriptionPlanName: defaultPlan?.name || 'Monthly Pro',
          subscriptionExpiresAt: expiresAt,
          note: 'Activated via Admin Subscription Manager',
        });
        onNotify?.(`Pro Subscription activated (${days} days).`);
      } else {
        await onUpdateUserMembership({
          targetUid,
          subscriptionStatus: 'none',
          subscriptionPlanId: '',
          subscriptionPlanName: '',
          subscriptionExpiresAt: '',
          note: 'Revoked via Admin Subscription Manager',
        });
        onNotify?.('Member subscription revoked.');
      }
    } finally {
      setMemberActionUid(null);
    }
  };

  const activeThemeVisual =
    SUBSCRIPTION_LOCK_THEMES[control.lockScreenTheme] || SUBSCRIPTION_LOCK_THEMES.indigo;

  return (
    <div className="space-y-5">
      {/* Executive Master Enforcement Banner + Global Kill Switch */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div
          className={`relative px-5 sm:px-6 py-5 overflow-hidden ${activeThemeVisual.headerBg}`}
        >
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -top-16 -right-12 w-56 h-56 rounded-full blur-3xl ${activeThemeVisual.accentGlow}`}
          />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 text-xs text-white/75 font-medium">
                <Crown className="w-4 h-4 text-amber-300 shrink-0" />
                <span>Platform Subscription Governance</span>
                <span aria-hidden="true">·</span>
                <span>{control.masterEnabled ? 'Policy Active' : 'Open Free Access'}</span>
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white tracking-tight">
                {control.masterEnabled
                  ? 'Subscription Enforcement is Active for Selected Roles'
                  : 'All Services Unlocked — Free Access Mode (No Subscription Required)'}
              </h2>
              <p className="text-xs text-white/75 max-w-2xl leading-relaxed">
                {control.masterEnabled
                  ? 'Turn individual Worker, Shop Owner, Contractor, Employee, or Freelancer switches ON or OFF below. Locked services require an active plan; OFF roles use every service freely.'
                  : 'Global switch is OFF. Workers, Shop Owners, Contractors, and all other members can apply, post jobs, hire, and access every feature without a subscription.'}
              </p>
            </div>

            {/* Global Master Switch Card */}
            <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 px-4 py-3.5 flex items-center justify-between gap-4 shrink-0 min-w-[240px]">
              <div className="min-w-0">
                <div className="text-xs font-bold text-white flex items-center gap-1.5">
                  {control.masterEnabled ? (
                    <Lock className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  ) : (
                    <Unlock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  )}
                  <span>Master Switch</span>
                </div>
                <div className="text-[11px] text-white/80 mt-0.5 font-medium">
                  {control.masterEnabled ? 'ON · Role Rules Active' : 'OFF · Everyone Free'}
                </div>
              </div>
              <ToggleSwitch
                checked={control.masterEnabled}
                onChange={(next) => setControl((prev) => ({ ...prev, masterEnabled: next }))}
                activeTrackClass="bg-emerald-500"
                label="Toggle master subscription enforcement"
              />
            </div>
          </div>
        </div>

        {/* 4-Column Tabular KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
          <div className="p-4">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Enforced Roles
            </div>
            <div className="font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
              {kpiSummary.enforcedRolesCount} / 5
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {control.masterEnabled ? 'Mandatory subscription' : 'Paused by Master OFF'}
            </div>
          </div>

          <div className="p-4">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Active Subscribers
            </div>
            <div className="font-mono text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
              {kpiSummary.totalSubscribed}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Verified active Pro plans
            </div>
          </div>

          <div className="p-4">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Currently Gated Users
            </div>
            <div className="font-mono text-xl font-bold tabular-nums text-amber-700 dark:text-amber-400 mt-1">
              {kpiSummary.totalLocked}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Need plan to unlock locked services
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenPaymentsTab?.()}
            className="p-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
          >
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
              <span>Pending Plan UPI</span>
              <QrCode className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
            </div>
            <div className="font-mono text-xl font-bold tabular-nums text-indigo-700 dark:text-indigo-400 mt-1">
              {kpiSummary.pendingSubPayments}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {kpiSummary.activePlansCount} active pricing plans
            </div>
          </button>
        </div>
      </section>

      {/* Sub-Navigation Bar + Save Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 overflow-x-auto max-w-full">
          {(
            [
              { id: 'switches', label: 'Role Switches', icon: Sliders },
              { id: 'theme_rules', label: 'Theme & Rules', icon: Palette },
              { id: 'plans', label: `Plans (${plans.length})`, icon: Crown },
              { id: 'members', label: `Members (${profiles.length})`, icon: Users },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = sectionTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSectionTab(item.id)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {hasUnsavedChanges && (
            <button
              type="button"
              disabled={saving}
              onClick={handleResetChanges}
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
          <button
            type="button"
            disabled={saving || !hasUnsavedChanges}
            onClick={() => void handleSaveAll()}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-all ${
              hasUnsavedChanges
                ? 'brand-btn shadow-xs'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              {saving
                ? 'Saving Policy...'
                : hasUnsavedChanges
                ? 'Save & Apply Live'
                : 'All Changes Saved'}
            </span>
          </button>
        </div>
      </div>

      {/* =====================================================================
       * SUB-TAB 1: ROLE-WISE SUBSCRIPTION SWITCHBOARD (WORKER, SHOP, ETC.)
       * ===================================================================== */}
      {sectionTab === 'switches' && (
        <div className="space-y-4">
          {/* Quick Presets Strip */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Quick Role Enforcement Presets
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Apply a preset in 1 click, or customize each role card independently below.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => applyPreset('workers_only')}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/50 whitespace-nowrap"
              >
                Workers Only ON
              </button>
              <button
                type="button"
                onClick={() => applyPreset('shops_contractors')}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/30 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100/70 dark:hover:bg-amber-950/50 whitespace-nowrap"
              >
                Shops &amp; Contractors ON
              </button>
              <button
                type="button"
                onClick={() => applyPreset('all_mandatory')}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/70 dark:bg-indigo-950/30 text-xs font-semibold text-indigo-800 dark:text-indigo-300 hover:bg-indigo-100/70 dark:hover:bg-indigo-950/50 whitespace-nowrap"
              >
                All Roles ON
              </button>
              <button
                type="button"
                onClick={() => applyPreset('all_free')}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
              >
                Unlock All Free
              </button>
            </div>
          </div>

          {/* Per-Role Switchboard Cards (Worker & Shop Owner first!) */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {ROLE_CARDS_META.map((roleMeta) => {
              const Icon = roleMeta.icon;
              const policy = control.roles[roleMeta.id];
              const stats = roleStats[roleMeta.id];
              const isEffectivelyEnforced = control.masterEnabled && policy.enabled;

              return (
                <section
                  key={roleMeta.id}
                  className={`rounded-2xl border bg-white dark:bg-slate-900 overflow-hidden transition-colors ${
                    isEffectivelyEnforced
                      ? roleMeta.activeBorder
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {/* Card Header with Role Identity + Primary Mandatory Switch */}
                  <div className="px-4 sm:px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                          isEffectivelyEnforced ? roleMeta.iconActive : roleMeta.iconMuted
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                            {roleMeta.title}
                          </h3>
                          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {stats.total} members · {stats.subscribed} Pro
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                          {roleMeta.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <ToggleSwitch
                        checked={policy.enabled}
                        disabled={!control.masterEnabled}
                        activeTrackClass={roleMeta.switchOn}
                        label={`Mandatory subscription for ${roleMeta.title}`}
                        onChange={(next) =>
                          updateRolePolicy(roleMeta.id, (prev) => ({
                            ...prev,
                            enabled: next,
                            showPlanBannerAndNav: next ? true : prev.showPlanBannerAndNav,
                          }))
                        }
                      />
                      <span
                        className={`text-[11px] font-bold whitespace-nowrap ${
                          isEffectivelyEnforced
                            ? roleMeta.accentText
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {!control.masterEnabled
                          ? 'Master OFF (Free)'
                          : policy.enabled
                          ? 'ON · Mandatory'
                          : 'OFF · Free Access'}
                      </span>
                    </div>
                  </div>

                  {/* Body Controls */}
                  <div className="p-4 sm:p-5 space-y-4">
                    {/* Show/Hide Subscription Menu Toggle */}
                    <div className="flex items-center justify-between gap-3 py-1">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Show Subscription Menu &amp; Plans to {roleMeta.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {policy.enabled
                            ? 'Always visible while mandatory subscription is ON.'
                            : 'Turn OFF to hide Pro Plans menu completely for this role.'}
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={policy.enabled ? true : policy.showPlanBannerAndNav}
                        disabled={!control.masterEnabled || policy.enabled}
                        activeTrackClass="bg-indigo-600"
                        label={`Show subscription menu for ${roleMeta.title}`}
                        onChange={(next) =>
                          updateRolePolicy(roleMeta.id, (prev) => ({
                            ...prev,
                            showPlanBannerAndNav: next,
                          }))
                        }
                      />
                    </div>

                    {/* Granular Locked Services Selector */}
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          Services Locked Without Subscription
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {isEffectivelyEnforced
                            ? `${Object.values(policy.lockedServices).filter(Boolean).length} locked`
                            : 'All unlocked right now'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {SERVICE_TOGGLE_ITEMS.map((svc) => {
                          const locked = Boolean(policy.lockedServices[svc.key]);
                          return (
                            <button
                              key={svc.key}
                              type="button"
                              disabled={!control.masterEnabled || !policy.enabled}
                              onClick={() =>
                                updateRolePolicy(roleMeta.id, (prev) => ({
                                  ...prev,
                                  lockedServices: {
                                    ...prev.lockedServices,
                                    [svc.key]: !prev.lockedServices[svc.key],
                                  },
                                }))
                              }
                              className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 disabled:opacity-50 ${
                                locked && isEffectivelyEnforced
                                  ? 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70'
                                  : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/40 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                                  {svc.label}
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                  {svc.hint}
                                </div>
                              </div>
                              <span
                                className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                                  locked && isEffectivelyEnforced
                                    ? `${roleMeta.switchOn} border-transparent text-white`
                                    : 'border-slate-300 dark:border-slate-600 text-transparent'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Custom Lock Notice per Role */}
                    {isEffectivelyEnforced && (
                      <div className="pt-2">
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                          Custom Lock Message for {roleMeta.title}
                        </label>
                        <input
                          type="text"
                          maxLength={180}
                          value={policy.customLockMessage || ''}
                          onChange={(e) =>
                            updateRolePolicy(roleMeta.id, (prev) => ({
                              ...prev,
                              customLockMessage: e.target.value,
                            }))
                          }
                          placeholder={`Message shown when ${roleMeta.title} accesses a locked service...`}
                          className="w-full min-h-[40px] px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                        />
                      </div>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* =====================================================================
       * SUB-TAB 2: THEME STUDIO, GRACE PERIOD & ENFORCEMENT RULES
       * ===================================================================== */}
      {sectionTab === 'theme_rules' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Theme Picker & Rules */}
          <div className="lg:col-span-7 space-y-4">
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  Lock Screen &amp; Governance Theme
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Choose the visual theme shown on service lock dialogs and subscription prompts.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(Object.keys(SUBSCRIPTION_LOCK_THEMES) as SubscriptionLockTheme[]).map((themeKey) => {
                  const tMeta = SUBSCRIPTION_LOCK_THEMES[themeKey];
                  const selected = control.lockScreenTheme === themeKey;
                  return (
                    <button
                      key={themeKey}
                      type="button"
                      onClick={() =>
                        setControl((prev) => ({ ...prev, lockScreenTheme: themeKey }))
                      }
                      className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-3 ${
                        selected
                          ? 'border-indigo-500 dark:border-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/25 ring-1 ring-indigo-500/20'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <span
                        className={`w-10 h-10 rounded-lg bg-gradient-to-br shrink-0 ${tMeta.swatch}`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center justify-between gap-2">
                          <span>{tMeta.label}</span>
                          {selected && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                          {tMeta.description}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Enforcement Rules &amp; Messaging
              </h3>

              {/* KYC Gate Toggle */}
              <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Require Registration KYC Approval to Apply for Jobs
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Turn OFF to allow members to apply without waiting for KYC verification.
                  </div>
                </div>
                <ToggleSwitch
                  checked={control.requireKycWithSubscription}
                  onChange={(next) =>
                    setControl((prev) => ({ ...prev, requireKycWithSubscription: next }))
                  }
                  activeTrackClass="bg-indigo-600"
                  label="Require KYC approval to apply for jobs"
                />
              </div>

              {/* Grace Period */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Expiry Grace Period (Extra Days Before Locking)
                  </label>
                  <span className="font-mono text-xs font-bold tabular-nums text-indigo-700 dark:text-indigo-400">
                    {control.gracePeriodDays} {control.gracePeriodDays === 1 ? 'day' : 'days'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[0, 3, 7, 15].map((days) => {
                    const active = control.gracePeriodDays === days;
                    return (
                      <button
                        key={days}
                        type="button"
                        onClick={() =>
                          setControl((prev) => ({ ...prev, gracePeriodDays: days }))
                        }
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-mono font-semibold tabular-nums transition-colors ${
                          active
                            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {days === 0 ? '0 days (Strict)' : `+${days} days`}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Lock Headline & Support Note */}
              <div className="space-y-3 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Service Lock Screen Headline
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={control.lockHeadline}
                    onChange={(e) =>
                      setControl((prev) => ({ ...prev, lockHeadline: e.target.value }))
                    }
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Activation Help &amp; Support Note
                  </label>
                  <textarea
                    rows={2}
                    maxLength={220}
                    value={control.supportWhatsAppNote}
                    onChange={(e) =>
                      setControl((prev) => ({ ...prev, supportWhatsAppNote: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Right: Live Lock Gate Preview */}
          <div className="lg:col-span-5 space-y-2.5">
            <div className="text-xs font-bold text-slate-600 dark:text-slate-400">
              Live User Lock Screen Preview
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className={`px-5 py-4 ${activeThemeVisual.headerBg}`}>
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${activeThemeVisual.iconBox}`}
                  >
                    <Lock className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-white/75">
                      Shop Owner Account · Post New Jobs
                    </div>
                    <div className="font-display text-base font-bold text-white mt-0.5">
                      {control.lockHeadline || 'Pro Subscription Required'}
                    </div>
                  </div>
                </div>
              </div>
              <div className="p-5 space-y-3">
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {control.roles.shop_owner.customLockMessage ||
                    'Shop Owners require an active Pro Subscription to post jobs and hire workers.'}
                </p>
                <div className={`rounded-xl border p-3 ${activeThemeVisual.subtleCard}`}>
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-900 dark:text-slate-100">Pro Membership</span>
                    <span className={`font-mono tabular-nums ${activeThemeVisual.accentText}`}>
                      From {formatINR(plans[0]?.priceInr ?? 199)} / {plans[0]?.durationDays || 30}d
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {control.supportWhatsAppNote}
                </p>
                <div
                  className={`w-full min-h-[40px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 ${activeThemeVisual.ctaBtn}`}
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>View Plans &amp; Activate</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
       * SUB-TAB 3: PRICING PLANS & ADMIN UPI QUICK EDITOR
       * ===================================================================== */}
      {sectionTab === 'plans' && (
        <div className="space-y-4">
          {/* Official UPI Receiver Settings */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5">
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Official Subscription Payment UPI
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Admin UPI ID
                </label>
                <input
                  type="text"
                  value={adminUpiId}
                  onChange={(e) => setAdminUpiId(e.target.value)}
                  placeholder="business@upi"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Payee Display Name
                </label>
                <input
                  type="text"
                  value={adminUpiPayeeName}
                  onChange={(e) => setAdminUpiPayeeName(e.target.value)}
                  placeholder="Platform Official"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </section>

          {/* Plans List */}
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Subscription Plans &amp; Validity
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Toggle individual plans active/inactive or adjust prices &amp; duration days.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setPlans((prev) => [
                  ...prev,
                  {
                    id: `plan_custom_${Date.now().toString(36)}`,
                    name: 'Custom Pro Plan',
                    tagline: 'Full platform access for verified members',
                    durationDays: 60,
                    priceInr: 299,
                    badge: 'New',
                    features: ['Full unlocked access across assigned services'],
                    isActive: true,
                  },
                ])
              }
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Plan</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {plans.map((plan, idx) => (
              <section
                key={plan.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <Crown className="w-4 h-4 text-amber-500 shrink-0" />
                    <span className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {plan.name || `Plan ${idx + 1}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {plan.isActive !== false ? 'Active' : 'Hidden'}
                    </span>
                    <ToggleSwitch
                      checked={plan.isActive !== false}
                      onChange={(next) =>
                        setPlans((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, isActive: next } : item))
                        )
                      }
                      activeTrackClass="bg-emerald-600"
                      label={`Toggle ${plan.name} active`}
                    />
                    {plans.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setPlans((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`Remove ${plan.name}`}
                        className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:border-rose-300 flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Plan Name
                    </label>
                    <input
                      type="text"
                      value={plan.name}
                      onChange={(e) =>
                        setPlans((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                        )
                      }
                      className="w-full min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Price (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      value={plan.priceInr}
                      onChange={(e) =>
                        setPlans((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, priceInr: Number(e.target.value) } : item
                          )
                        )
                      }
                      className="w-full min-h-[40px] px-3 py-1.5 text-xs font-mono font-bold tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Validity (Days)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      value={plan.durationDays}
                      onChange={(e) =>
                        setPlans((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, durationDays: Number(e.target.value) } : item
                          )
                        )
                      }
                      className="w-full min-h-[40px] px-3 py-1.5 text-xs font-mono font-bold tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Short Tagline
                  </label>
                  <input
                    type="text"
                    value={plan.tagline}
                    onChange={(e) =>
                      setPlans((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, tagline: e.target.value } : item))
                      )
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </section>
            ))}
          </div>
        </div>
      )}

      {/* =====================================================================
       * SUB-TAB 4: MEMBER SUBSCRIPTION STATUS & 1-CLICK GRANT / REVOKE
       * ===================================================================== */}
      {sectionTab === 'members' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search member by name, city, phone, or plan..."
                  className="w-full min-h-[40px] pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <select
                  value={memberRoleFilter}
                  onChange={(e) =>
                    setMemberRoleFilter(e.target.value as 'all' | NetworkIdentity)
                  }
                  className="min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
                >
                  <option value="all">All Roles</option>
                  <option value="worker">Workers</option>
                  <option value="shop_owner">Shop Owners</option>
                  <option value="contractor">Contractors</option>
                  <option value="employee">Employees</option>
                  <option value="freelancer">Freelancers</option>
                </select>

                <select
                  value={memberStatusFilter}
                  onChange={(e) =>
                    setMemberStatusFilter(e.target.value as 'all' | 'active' | 'unsubscribed')
                  }
                  className="min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
                >
                  <option value="all">All Status</option>
                  <option value="active">Active Pro</option>
                  <option value="unsubscribed">No Active Plan</option>
                </select>
              </div>
            </div>
          </div>

          {filteredMembers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No members match the selected filter.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredMembers.slice(0, 60).map(({ profile, priv, identity, sub, isLockedNow }) => {
                const roleInfo = ROLE_CARDS_META.find((r) => r.id === identity);
                const busy = memberActionUid === profile.uid;
                return (
                  <div
                    key={profile.uid}
                    className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {getPublicDisplayName(profile)}
                        </span>
                        <span className={`text-xs font-semibold ${roleInfo?.accentText || ''}`}>
                          {roleInfo?.title || identity}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                        <span>{profile.city || 'No city'}</span>
                        {priv?.phone && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{priv.phone}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${
                            sub.active
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : isLockedNow
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {sub.active
                            ? `Active (${profile.subscriptionPlanName || 'Pro'})`
                            : isLockedNow
                            ? 'Locked (Plan Required)'
                            : 'Free Access'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {onUpdateUserMembership && (
                        sub.active ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleQuickMemberGrant(profile.uid, 'revoke')}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900/70 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50 whitespace-nowrap"
                          >
                            {busy ? 'Updating...' : 'Revoke Plan'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleQuickMemberGrant(profile.uid, 'grant_30')}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>{busy ? 'Activating...' : 'Grant Pro'}</span>
                          </button>
                        )
                      )}
                      {onInspectMember && (
                        <button
                          type="button"
                          onClick={() => onInspectMember(profile.uid)}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Inspect</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
