import type {
  DriveStoredFile,
  InstantReferralTransferRecord,
  Job,
  NetworkIdentity,
  PaymentVerificationRequest,
  PlatformCommerceConfig,
  PrivateUser,
  PublicProfile,
  QualificationLevel,
  QualificationRecord,
  ReferralCommissionRecord,
  RoleSubscriptionPolicy,
  SubscriptionControlConfig,
  SubscriptionLockTheme,
  SubscriptionPlan,
  SubscriptionServiceKey,
  Transaction,
  UserRole,
  VerificationStatus,
  WalletPaymentRecord,
} from '../types';
import { getBootstrapAdminEmail } from '../types';

const PENDING_REFERRAL_STORAGE_KEY = 'rozgarmap_pending_referral_code_v1';
const LOCAL_COMMERCE_CONFIG_KEY = 'rozgarmap_commerce_config_v1';

export const QUALIFICATION_LEVEL_OPTIONS: Array<{
  value: QualificationLevel;
  label: string;
  shortLabel: string;
  hint: string;
}> = [
  { value: '10th', label: '10th / High School (Matric)', shortLabel: '10th Pass', hint: 'Board marksheet with roll number' },
  { value: '12th', label: '12th / Higher Secondary', shortLabel: '12th Pass', hint: 'Arts, Commerce, or Science marksheet' },
  { value: 'iti', label: 'ITI / Vocational Trade', shortLabel: 'ITI / Trade', hint: 'Electrician, Fitter, Welder, COPA, etc.' },
  { value: 'diploma', label: 'Polytechnic / Diploma', shortLabel: 'Diploma', hint: 'Technical or skill diploma certificate' },
  { value: 'graduate', label: 'Graduate / Bachelor Degree', shortLabel: 'Graduate', hint: 'BA, BSc, BCom, BTech, BCA, BBA, etc.' },
  { value: 'post_graduate', label: 'Post-Graduate / Master', shortLabel: 'Post-Graduate', hint: 'MA, MSc, MCom, MBA, MCA, MTech, etc.' },
  { value: 'certification', label: 'Skill / Course Certification', shortLabel: 'Certification', hint: 'Computer, Tally, Driving, Safety, etc.' },
  { value: 'other', label: 'Other Qualification', shortLabel: 'Other', hint: 'Any additional academic or trade record' },
];

export const JOB_QUALIFICATION_PRESETS: Array<{ value: string; label: string }> = [
  { value: '10th', label: '10th Pass' },
  { value: '12th', label: '12th Pass' },
  { value: 'iti', label: 'ITI / Trade' },
  { value: 'diploma', label: 'Diploma' },
  { value: 'graduate', label: 'Graduate' },
  { value: 'post_graduate', label: 'Post-Graduate' },
  { value: 'certification', label: 'Skill Certificate' },
];

export function getPublicDisplayName(profile?: Partial<PublicProfile> | null, fallback = 'Member'): string {
  const pub = String(profile?.publicDisplayName || '').trim();
  if (pub) return pub;
  const disp = String(profile?.displayName || '').trim();
  return disp || fallback;
}

export function generatePermanentReferralCode(displayName: string, uid: string): string {
  const cleanLetters = String(displayName || 'MEMBER')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
  const prefix = (cleanLetters.slice(0, 4) || 'USER').padEnd(4, 'X');
  let hash = 2166136261;
  const seed = `${uid || 'uid'}:${cleanLetters}:rm-ref-v1`;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  let n = Math.abs(hash) || 987654;
  for (let i = 0; i < 4; i += 1) {
    suffix += alphabet[n % alphabet.length];
    n = Math.floor(n / alphabet.length) + (i + 7) * 13;
  }
  return `RM-${prefix}${suffix}`;
}

export function normalizeWebsiteUrl(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed.replace(/^\/+/, '')}`;
}

export function normalizeInstagramInput(raw: string): { handle: string; url: string } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { handle: '', url: '' };
  let cleaned = trimmed;
  if (/instagram\.com/i.test(cleaned)) {
    try {
      const parsed = new URL(/^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`);
      const seg = parsed.pathname
        .split('/')
        .map((s) => s.trim())
        .filter(Boolean)[0] || '';
      cleaned = seg;
    } catch {
      cleaned = cleaned.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').split(/[/?#]/)[0] || '';
    }
  }
  const handle = cleaned.replace(/^@+/, '').replace(/[^a-zA-Z0-9._]/g, '').slice(0, 40);
  if (!handle) return { handle: '', url: '' };
  return {
    handle: `@${handle}`,
    url: `https://instagram.com/${handle}`,
  };
}

export function validateUpiId(raw: string): boolean {
  const v = String(raw || '').trim();
  if (!v) return false;
  return /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/.test(v);
}

export function buildUpiPayUri(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  note: string;
  txnRef?: string;
}): string {
  const pa = encodeURIComponent(params.upiId.trim());
  const pn = encodeURIComponent((params.payeeName || 'RozgarMap').trim().slice(0, 50));
  const am = Math.max(1, Number(params.amount || 0)).toFixed(2);
  const tn = encodeURIComponent((params.note || 'RozgarMap Payment').trim().slice(0, 80));
  const tr = params.txnRef ? `&tr=${encodeURIComponent(params.txnRef.slice(0, 35))}` : '';
  return `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=INR&tn=${tn}${tr}`;
}

export function buildResumeDeepLink(uid: string): string {
  if (typeof window === 'undefined') return `?resume=${encodeURIComponent(uid)}`;
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('resume', uid);
  return url.toString();
}

export function buildReferralShareLink(baseUrl: string, referralCode?: string | null): string {
  const code = String(referralCode || '').trim().toUpperCase();
  const fallbackOrigin =
    typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
  const target = baseUrl || fallbackOrigin;
  if (!target) return code ? `?ref=${encodeURIComponent(code)}` : '';
  if (!code) return target;
  try {
    const parsed = new URL(target);
    if (parsed.hostname.includes('play.google.com') || parsed.hostname.includes('wa.me')) {
      return target;
    }
    parsed.searchParams.set('ref', code);
    return parsed.toString();
  } catch {
    return target;
  }
}

function extractReferralCodeFromLocation(): string {
  if (typeof window === 'undefined') return '';
  try {
    const searchParams = new URLSearchParams(window.location.search);
    const fromSearch =
      searchParams.get('ref') ||
      searchParams.get('referral') ||
      searchParams.get('code') ||
      searchParams.get('invite') ||
      searchParams.get('r') ||
      '';
    if (fromSearch.trim()) {
      return fromSearch
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '')
        .slice(0, 32);
    }

    const rawHash = window.location.hash || '';
    if (rawHash) {
      const hashQueryIdx = rawHash.indexOf('?');
      const hashQueryStr =
        hashQueryIdx >= 0 ? rawHash.slice(hashQueryIdx + 1) : rawHash.replace(/^#\/?/, '');
      if (hashQueryStr.includes('=')) {
        const hashParams = new URLSearchParams(hashQueryStr);
        const fromHash =
          hashParams.get('ref') ||
          hashParams.get('referral') ||
          hashParams.get('code') ||
          hashParams.get('invite') ||
          hashParams.get('r') ||
          '';
        if (fromHash.trim()) {
          return fromHash
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9_-]/g, '')
            .slice(0, 32);
        }
      }
    }
  } catch {
    // Ignore malformed URL params
  }
  return '';
}

export function readDirectReferralFromCurrentUrl(): string {
  return extractReferralCodeFromLocation();
}

export function captureReferralFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    // First-touch lock: if a referral code is already captured for this new visitor,
    // never overwrite it with a later link click.
    const existing = getPendingReferralCode();
    if (existing) return existing;

    const ref = extractReferralCodeFromLocation();
    if (ref) {
      try {
        window.sessionStorage.setItem(PENDING_REFERRAL_STORAGE_KEY, ref);
      } catch {
        // Ignore sessionStorage error
      }
      try {
        window.localStorage.setItem(PENDING_REFERRAL_STORAGE_KEY, ref);
      } catch {
        // Ignore localStorage error
      }
      return ref;
    }
    return null;
  } catch {
    return null;
  }
}

export function getPendingReferralCode(): string {
  if (typeof window === 'undefined') return '';
  try {
    const fromSession = (window.sessionStorage.getItem(PENDING_REFERRAL_STORAGE_KEY) || '').trim();
    if (fromSession) return fromSession.toUpperCase();
  } catch {
    // Ignore
  }
  try {
    const fromLocal = (window.localStorage.getItem(PENDING_REFERRAL_STORAGE_KEY) || '').trim();
    if (fromLocal) return fromLocal.toUpperCase();
  } catch {
    // Ignore
  }
  return '';
}

export function setPendingReferralCode(code: string, options?: { onlyIfEmpty?: boolean }): void {
  if (typeof window === 'undefined') return;
  const clean = String(code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
  if (options?.onlyIfEmpty && clean && getPendingReferralCode()) {
    return;
  }
  try {
    if (clean) {
      window.sessionStorage.setItem(PENDING_REFERRAL_STORAGE_KEY, clean);
    } else {
      window.sessionStorage.removeItem(PENDING_REFERRAL_STORAGE_KEY);
    }
  } catch {
    // Ignore
  }
  try {
    if (clean) {
      window.localStorage.setItem(PENDING_REFERRAL_STORAGE_KEY, clean);
    } else {
      window.localStorage.removeItem(PENDING_REFERRAL_STORAGE_KEY);
    }
  } catch {
    // Ignore
  }
}

export function clearPendingReferralCode(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PENDING_REFERRAL_STORAGE_KEY);
  } catch {
    // Ignore
  }
  try {
    window.localStorage.removeItem(PENDING_REFERRAL_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function formatMonthsAndDays(totalDays: number): string {
  const safeDays = Math.max(0, Math.floor(totalDays));
  const months = Math.floor(safeDays / 30);
  const days = safeDays % 30;
  if (months > 0 && days > 0) {
    return `${months} ${months === 1 ? 'month' : 'months'} ${days} ${days === 1 ? 'day' : 'days'}`;
  }
  if (months > 0) {
    return `${months} ${months === 1 ? 'month' : 'months'}`;
  }
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

export interface ValiditySummary {
  status: 'active' | 'scheduled' | 'expired';
  totalDays: number;
  totalLabel: string;
  remainingDays: number;
  remainingLabel: string;
  startFormatted: string;
  endFormatted: string;
}

function formatShortDate(isoOrDate: string): string {
  const ts = Date.parse(isoOrDate);
  if (Number.isNaN(ts)) return isoOrDate || '—';
  return new Date(ts).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function computeValiditySummary(
  startIso?: string | null,
  endIso?: string | null,
  nowMs = Date.now()
): ValiditySummary {
  const startMs = startIso ? Date.parse(startIso) : nowMs;
  const endMs = endIso ? Date.parse(endIso) : nowMs;
  const safeStart = Number.isNaN(startMs) ? nowMs : startMs;
  const safeEnd = Number.isNaN(endMs) ? safeStart : endMs;
  // Normalize date-only end inputs to end of that day
  const endAdjusted =
    endIso && /^\d{4}-\d{2}-\d{2}$/.test(endIso.trim())
      ? safeEnd + (24 * 60 * 60 * 1000 - 1000)
      : safeEnd;

  const dayMs = 24 * 60 * 60 * 1000;
  const totalDays = Math.max(1, Math.ceil((endAdjusted - safeStart) / dayMs));

  let status: ValiditySummary['status'] = 'active';
  let remainingDays = 0;

  if (nowMs < safeStart) {
    status = 'scheduled';
    remainingDays = Math.max(1, Math.ceil((safeStart - nowMs) / dayMs));
  } else if (nowMs > endAdjusted) {
    status = 'expired';
    remainingDays = 0;
  } else {
    status = 'active';
    remainingDays = Math.max(0, Math.ceil((endAdjusted - nowMs) / dayMs));
  }

  return {
    status,
    totalDays,
    totalLabel: formatMonthsAndDays(totalDays),
    remainingDays,
    remainingLabel:
      status === 'scheduled'
        ? `Starts in ${formatMonthsAndDays(remainingDays)}`
        : status === 'expired'
          ? 'Expired'
          : `${formatMonthsAndDays(remainingDays)} left`,
    startFormatted: formatShortDate(startIso || new Date(safeStart).toISOString()),
    endFormatted: formatShortDate(endIso || new Date(endAdjusted).toISOString()),
  };
}

export const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'plan_monthly_pro',
    name: 'Monthly Pro',
    tagline: 'Flexible 30-day pro membership',
    durationDays: 30,
    priceInr: 199,
    badge: 'Starter',
    features: [
      'Priority listing & top visibility on Explore',
      'Unlimited job applications & verified resume share',
      'Direct referral commission wallet eligibility',
    ],
    isActive: true,
  },
  {
    id: 'plan_quarterly_pro',
    name: 'Quarterly Pro',
    tagline: 'Save more with 3 months validity',
    durationDays: 90,
    priceInr: 499,
    badge: 'Most Popular',
    features: [
      'All Monthly Pro benefits for 3 full months',
      'Featured Pro badge on public profile & Resume',
      'Priority Admin KYC & payment verification',
    ],
    isActive: true,
  },
  {
    id: 'plan_yearly_pro',
    name: 'Yearly Pro',
    tagline: 'Maximum savings for 12 full months',
    durationDays: 365,
    priceInr: 1499,
    badge: 'Best Value',
    features: [
      'Full 12 months (365 days) uninterrupted Pro access',
      'Lowest effective monthly cost + top search boost',
      'Full commission payouts & verified Resume QR card',
    ],
    isActive: true,
  },
];

function getDefaultCouponDates(): { validFrom: string; validUntil: string } {
  const now = new Date();
  const future = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
  return {
    validFrom: now.toISOString().slice(0, 10),
    validUntil: future.toISOString().slice(0, 10),
  };
}

const defaultDates = getDefaultCouponDates();

export const DEFAULT_SUBSCRIPTION_CONTROL_CONFIG: SubscriptionControlConfig = {
  masterEnabled: true,
  requireKycWithSubscription: true,
  gracePeriodDays: 0,
  lockScreenTheme: 'indigo',
  lockHeadline: 'Pro Subscription Required to Unlock Service',
  supportWhatsAppNote:
    'Complete quick UPI payment & receive instant Admin approval to unlock all features.',
  roles: {
    worker: {
      enabled: true,
      showPlanBannerAndNav: true,
      lockedServices: {
        applyJobs: true,
        postJobs: false,
        hireAndInvite: false,
        networkDirectory: false,
        walletWithdrawals: false,
      },
      customLockMessage:
        'Workers require an active Pro Subscription to apply for jobs and unlock priority shifts.',
    },
    employee: {
      enabled: true,
      showPlanBannerAndNav: true,
      lockedServices: {
        applyJobs: true,
        postJobs: false,
        hireAndInvite: false,
        networkDirectory: false,
        walletWithdrawals: false,
      },
      customLockMessage:
        'Employees require an active Pro Subscription to apply for verified company & shop roles.',
    },
    shop_owner: {
      enabled: false,
      showPlanBannerAndNav: true,
      lockedServices: {
        applyJobs: false,
        postJobs: true,
        hireAndInvite: true,
        networkDirectory: true,
        walletWithdrawals: false,
      },
      customLockMessage:
        'Shop Owners require an active Pro Business Subscription to post jobs, invite staff, and hire workers.',
    },
    contractor: {
      enabled: false,
      showPlanBannerAndNav: true,
      lockedServices: {
        applyJobs: false,
        postJobs: true,
        hireAndInvite: true,
        networkDirectory: true,
        walletWithdrawals: false,
      },
      customLockMessage:
        'Contractors require an active Pro Subscription to post site work and hire verified workers.',
    },
    freelancer: {
      enabled: false,
      showPlanBannerAndNav: true,
      lockedServices: {
        applyJobs: true,
        postJobs: true,
        hireAndInvite: false,
        networkDirectory: false,
        walletWithdrawals: false,
      },
      customLockMessage:
        'Freelancers require an active Pro Subscription to unlock job applications and project listings.',
    },
  },
};

export function mergeSubscriptionControlConfig(
  partial?: Partial<SubscriptionControlConfig> | null
): SubscriptionControlConfig {
  const base = DEFAULT_SUBSCRIPTION_CONTROL_CONFIG;
  if (!partial) return base;

  const validThemes: SubscriptionLockTheme[] = ['indigo', 'emerald', 'amber', 'slate'];
  const theme = validThemes.includes(partial.lockScreenTheme as SubscriptionLockTheme)
    ? (partial.lockScreenTheme as SubscriptionLockTheme)
    : base.lockScreenTheme;

  const identities: NetworkIdentity[] = [
    'worker',
    'employee',
    'shop_owner',
    'contractor',
    'freelancer',
  ];

  const mergedRoles = {} as Record<NetworkIdentity, RoleSubscriptionPolicy>;
  for (const id of identities) {
    const defRole = base.roles[id];
    const incRole = partial.roles?.[id];
    mergedRoles[id] = {
      enabled: typeof incRole?.enabled === 'boolean' ? incRole.enabled : defRole.enabled,
      showPlanBannerAndNav:
        typeof incRole?.showPlanBannerAndNav === 'boolean'
          ? incRole.showPlanBannerAndNav
          : defRole.showPlanBannerAndNav,
      lockedServices: {
        applyJobs:
          typeof incRole?.lockedServices?.applyJobs === 'boolean'
            ? incRole.lockedServices.applyJobs
            : defRole.lockedServices.applyJobs,
        postJobs:
          typeof incRole?.lockedServices?.postJobs === 'boolean'
            ? incRole.lockedServices.postJobs
            : defRole.lockedServices.postJobs,
        hireAndInvite:
          typeof incRole?.lockedServices?.hireAndInvite === 'boolean'
            ? incRole.lockedServices.hireAndInvite
            : defRole.lockedServices.hireAndInvite,
        networkDirectory:
          typeof incRole?.lockedServices?.networkDirectory === 'boolean'
            ? incRole.lockedServices.networkDirectory
            : defRole.lockedServices.networkDirectory,
        walletWithdrawals:
          typeof incRole?.lockedServices?.walletWithdrawals === 'boolean'
            ? incRole.lockedServices.walletWithdrawals
            : defRole.lockedServices.walletWithdrawals,
      },
      customLockMessage:
        typeof incRole?.customLockMessage === 'string' && incRole.customLockMessage.trim()
          ? incRole.customLockMessage.trim()
          : defRole.customLockMessage,
    };
  }

  return {
    masterEnabled:
      typeof partial.masterEnabled === 'boolean' ? partial.masterEnabled : base.masterEnabled,
    requireKycWithSubscription:
      typeof partial.requireKycWithSubscription === 'boolean'
        ? partial.requireKycWithSubscription
        : base.requireKycWithSubscription,
    gracePeriodDays: Math.min(
      30,
      Math.max(0, Math.round(Number(partial.gracePeriodDays ?? base.gracePeriodDays) || 0))
    ),
    lockScreenTheme: theme,
    lockHeadline:
      typeof partial.lockHeadline === 'string' && partial.lockHeadline.trim()
        ? partial.lockHeadline.trim()
        : base.lockHeadline,
    supportWhatsAppNote:
      typeof partial.supportWhatsAppNote === 'string' && partial.supportWhatsAppNote.trim()
        ? partial.supportWhatsAppNote.trim()
        : base.supportWhatsAppNote,
    roles: mergedRoles,
  };
}

export const DEFAULT_COMMERCE_CONFIG: PlatformCommerceConfig = {
  adminUpiId: 'rozgarmap@upi',
  adminUpiPayeeName: 'Betul Rojgar Official',
  referralCommissionPercent: 5,
  referralL2Percent: 2,
  referralL3Percent: 1,
  referredUserBonusPercent: 5,
  enableJobFees: true,
  jobAcceptanceFeePercent: 2,
  controllerCoupon: {
    code: 'WELCOME20',
    discountPercent: 20,
    showToNewUsers: true,
    validFrom: defaultDates.validFrom,
    validUntil: defaultDates.validUntil,
    description: 'Official welcome coupon discount on Pro subscription plans',
  },
  subscriptionPlans: DEFAULT_SUBSCRIPTION_PLANS,
  subscriptionControl: DEFAULT_SUBSCRIPTION_CONTROL_CONFIG,
};

export function loadLocalCommerceConfig(): PlatformCommerceConfig {
  if (typeof window === 'undefined') return DEFAULT_COMMERCE_CONFIG;
  try {
    const raw = window.localStorage.getItem(LOCAL_COMMERCE_CONFIG_KEY);
    if (!raw) return DEFAULT_COMMERCE_CONFIG;
    const parsed = JSON.parse(raw) as Partial<PlatformCommerceConfig>;
    return mergeCommerceConfig(parsed);
  } catch {
    return DEFAULT_COMMERCE_CONFIG;
  }
}

export function saveLocalCommerceConfig(config: PlatformCommerceConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_COMMERCE_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function mergeCommerceConfig(partial?: Partial<PlatformCommerceConfig> | null): PlatformCommerceConfig {
  if (!partial) return DEFAULT_COMMERCE_CONFIG;
  const plans =
    Array.isArray(partial.subscriptionPlans) && partial.subscriptionPlans.length > 0
      ? partial.subscriptionPlans.map((p, idx) => ({
          id: String(p.id || `plan_${idx + 1}`),
          name: String(p.name || `Plan ${idx + 1}`),
          tagline: String(p.tagline || ''),
          durationDays: Math.max(1, Number(p.durationDays) || 30),
          priceInr: Math.max(
            0,
            p.priceInr !== undefined && p.priceInr !== null && Number.isFinite(Number(p.priceInr))
              ? Math.round(Number(p.priceInr))
              : 99
          ),
          badge: p.badge ? String(p.badge) : '',
          features: Array.isArray(p.features) ? p.features.map(String).filter(Boolean) : [],
          isActive: p.isActive !== false,
        }))
      : DEFAULT_SUBSCRIPTION_PLANS;

  return {
    adminUpiId: String(partial.adminUpiId || DEFAULT_COMMERCE_CONFIG.adminUpiId).trim(),
    adminUpiPayeeName: String(partial.adminUpiPayeeName || DEFAULT_COMMERCE_CONFIG.adminUpiPayeeName).trim(),
    referralCommissionPercent: Math.min(
      50,
      Math.max(0, Number(partial.referralCommissionPercent ?? DEFAULT_COMMERCE_CONFIG.referralCommissionPercent))
    ),
    referralL2Percent: Math.min(
      50,
      Math.max(0, Number(partial.referralL2Percent ?? DEFAULT_COMMERCE_CONFIG.referralL2Percent))
    ),
    referralL3Percent: Math.min(
      50,
      Math.max(0, Number(partial.referralL3Percent ?? DEFAULT_COMMERCE_CONFIG.referralL3Percent))
    ),
    referredUserBonusPercent: Math.min(
      50,
      Math.max(
        0,
        Number(partial.referredUserBonusPercent ?? DEFAULT_COMMERCE_CONFIG.referredUserBonusPercent)
      )
    ),
    enableJobFees: partial.enableJobFees !== false,
    jobAcceptanceFeePercent: Math.min(
      50,
      Math.max(0, Number(partial.jobAcceptanceFeePercent ?? DEFAULT_COMMERCE_CONFIG.jobAcceptanceFeePercent))
    ),
    controllerCoupon: {
      code: String(partial.controllerCoupon?.code || DEFAULT_COMMERCE_CONFIG.controllerCoupon.code)
        .trim()
        .toUpperCase(),
      discountPercent: Math.min(
        90,
        Math.max(0, Number(partial.controllerCoupon?.discountPercent ?? DEFAULT_COMMERCE_CONFIG.controllerCoupon.discountPercent))
      ),
      showToNewUsers: partial.controllerCoupon?.showToNewUsers !== false,
      validFrom: String(partial.controllerCoupon?.validFrom || DEFAULT_COMMERCE_CONFIG.controllerCoupon.validFrom),
      validUntil: String(partial.controllerCoupon?.validUntil || DEFAULT_COMMERCE_CONFIG.controllerCoupon.validUntil),
      description: String(
        partial.controllerCoupon?.description || DEFAULT_COMMERCE_CONFIG.controllerCoupon.description
      ),
    },
    subscriptionPlans: plans,
    subscriptionControl: mergeSubscriptionControlConfig(partial.subscriptionControl),
    updatedAt: partial.updatedAt,
    updatedBy: partial.updatedBy,
  };
}

export function parseCommerceConfigFromPublicConfig(
  publicConfig?: Record<string, string> | null
): PlatformCommerceConfig {
  const local = loadLocalCommerceConfig();
  if (!publicConfig) return local;

  let coupon = local.controllerCoupon;
  if (publicConfig.COMMERCE_COUPON_JSON) {
    try {
      coupon = { ...coupon, ...JSON.parse(publicConfig.COMMERCE_COUPON_JSON) };
    } catch {
      // keep fallback
    }
  }

  let plans = local.subscriptionPlans;
  if (publicConfig.COMMERCE_PLANS_JSON) {
    try {
      const parsedPlans = JSON.parse(publicConfig.COMMERCE_PLANS_JSON);
      if (Array.isArray(parsedPlans) && parsedPlans.length > 0) {
        plans = parsedPlans;
      }
    } catch {
      // keep fallback
    }
  }

  let subscriptionControl = local.subscriptionControl;
  if (publicConfig.COMMERCE_SUBSCRIPTION_CONTROL_JSON) {
    try {
      const parsedCtrl = JSON.parse(publicConfig.COMMERCE_SUBSCRIPTION_CONTROL_JSON);
      if (parsedCtrl && typeof parsedCtrl === 'object') {
        subscriptionControl = mergeSubscriptionControlConfig(parsedCtrl);
      }
    } catch {
      // keep fallback
    }
  }

  return mergeCommerceConfig({
    adminUpiId: publicConfig.COMMERCE_ADMIN_UPI || local.adminUpiId,
    adminUpiPayeeName: publicConfig.COMMERCE_UPI_NAME || local.adminUpiPayeeName,
    referralCommissionPercent:
      publicConfig.COMMERCE_REFERRAL_PCT !== undefined && publicConfig.COMMERCE_REFERRAL_PCT !== ''
        ? Number(publicConfig.COMMERCE_REFERRAL_PCT)
        : local.referralCommissionPercent,
    referralL2Percent:
      publicConfig.COMMERCE_REFERRAL_L2_PCT !== undefined && publicConfig.COMMERCE_REFERRAL_L2_PCT !== ''
        ? Number(publicConfig.COMMERCE_REFERRAL_L2_PCT)
        : local.referralL2Percent,
    referralL3Percent:
      publicConfig.COMMERCE_REFERRAL_L3_PCT !== undefined && publicConfig.COMMERCE_REFERRAL_L3_PCT !== ''
        ? Number(publicConfig.COMMERCE_REFERRAL_L3_PCT)
        : local.referralL3Percent,
    referredUserBonusPercent:
      publicConfig.COMMERCE_REFERRED_BONUS_PCT !== undefined &&
      publicConfig.COMMERCE_REFERRED_BONUS_PCT !== ''
        ? Number(publicConfig.COMMERCE_REFERRED_BONUS_PCT)
        : local.referredUserBonusPercent,
    enableJobFees:
      publicConfig.COMMERCE_ENABLE_JOB_FEES !== undefined &&
      publicConfig.COMMERCE_ENABLE_JOB_FEES !== ''
        ? String(publicConfig.COMMERCE_ENABLE_JOB_FEES).toLowerCase() !== 'false'
        : local.enableJobFees !== false,
    jobAcceptanceFeePercent:
      publicConfig.COMMERCE_JOB_FEE_PCT !== undefined && publicConfig.COMMERCE_JOB_FEE_PCT !== ''
        ? Number(publicConfig.COMMERCE_JOB_FEE_PCT)
        : local.jobAcceptanceFeePercent,
    controllerCoupon: coupon,
    subscriptionPlans: plans,
    subscriptionControl,
  });
}

export function areJobChargesEnabled(config?: PlatformCommerceConfig | null): boolean {
  return config?.enableJobFees !== false;
}

export function resolveEffectiveJobFeePercent(config?: PlatformCommerceConfig | null): number {
  if (!areJobChargesEnabled(config)) return 0;
  return Math.min(
    50,
    Math.max(0, Number(config?.jobAcceptanceFeePercent ?? DEFAULT_COMMERCE_CONFIG.jobAcceptanceFeePercent) || 0)
  );
}

export function validateControllerCoupon(
  inputCode: string,
  config: PlatformCommerceConfig
): {
  valid: boolean;
  discountPercent: number;
  message: string;
  validity: ValiditySummary;
} {
  const code = String(inputCode || '').trim().toUpperCase();
  const cfg = config.controllerCoupon;
  const validity = computeValiditySummary(cfg.validFrom, cfg.validUntil);
  if (!code) {
    return { valid: false, discountPercent: 0, message: 'Enter a coupon code.', validity };
  }
  if (code !== cfg.code.trim().toUpperCase()) {
    return { valid: false, discountPercent: 0, message: 'Coupon code not recognized.', validity };
  }
  if (validity.status === 'scheduled') {
    return {
      valid: false,
      discountPercent: 0,
      message: `Coupon activates on ${validity.startFormatted} (${validity.remainingLabel}).`,
      validity,
    };
  }
  if (validity.status === 'expired') {
    return {
      valid: false,
      discountPercent: 0,
      message: `Coupon expired on ${validity.endFormatted}.`,
      validity,
    };
  }
  return {
    valid: true,
    discountPercent: cfg.discountPercent,
    message: `${cfg.discountPercent}% discount applied! Valid for ${validity.remainingLabel}.`,
    validity,
  };
}

export function getApprovedQualifications(
  qualifications?: QualificationRecord[] | null
): QualificationRecord[] {
  if (!Array.isArray(qualifications)) return [];
  return qualifications.filter((q) => q && q.status === 'approved');
}

export function evaluateQualificationMatch(
  job: Pick<Job, 'requiredQualifications' | 'qualificationNote'>,
  qualifications?: QualificationRecord[] | null
): {
  hasRequirement: boolean;
  requiredLabels: string[];
  matchedRecords: QualificationRecord[];
  missingLabels: string[];
  isMatched: boolean;
} {
  const reqs = (job.requiredQualifications || []).map((r) => r.trim()).filter(Boolean);
  if (reqs.length === 0) {
    return {
      hasRequirement: false,
      requiredLabels: [],
      matchedRecords: [],
      missingLabels: [],
      isMatched: true,
    };
  }
  const userRecords = getApprovedQualifications(qualifications);
  const labelMap = new Map(JOB_QUALIFICATION_PRESETS.map((p) => [p.value, p.label]));
  const requiredLabels = reqs.map((r) => labelMap.get(r) || r);

  const matchedRecords: QualificationRecord[] = [];
  const missingLabels: string[] = [];

  for (const req of reqs) {
    const low = req.toLowerCase();
    const match = userRecords.find(
      (q) =>
        q.level.toLowerCase() === low ||
        q.title.toLowerCase().includes(low) ||
        (labelMap.get(req) || '').toLowerCase() === q.level.toLowerCase()
    );
    if (match) {
      if (!matchedRecords.some((m) => m.id === match.id)) matchedRecords.push(match);
    } else {
      missingLabels.push(labelMap.get(req) || req);
    }
  }

  return {
    hasRequirement: true,
    requiredLabels,
    matchedRecords,
    missingLabels,
    isMatched: matchedRecords.length > 0,
  };
}

export interface QualificationGateResult {
  hasRequirement: boolean;
  requiredKeys: string[];
  requiredLabels: string[];
  matchedRecords: QualificationRecord[];
  approvedRecords: QualificationRecord[];
  pendingRecords: QualificationRecord[];
  rejectedRecords: QualificationRecord[];
  missingLabels: string[];
  missingKeys: string[];
  suggestedLevel: QualificationRecord['level'];
  canApply: boolean;
  isApprovedMatch: boolean;
  isPendingMatch: boolean;
  reason: string;
}

const VALID_QUALIFICATION_LEVELS: ReadonlyArray<QualificationRecord['level']> = [
  '10th',
  '12th',
  'iti',
  'diploma',
  'graduate',
  'post_graduate',
  'certification',
  'other',
];

function matchQualificationRecordToReq(
  record: QualificationRecord,
  req: string,
  labelMap: Map<string, string>
): boolean {
  const low = req.toLowerCase();
  const mappedLabel = (labelMap.get(req) || '').toLowerCase();
  const recLevel = String(record.level || '').toLowerCase();
  const recTitle = String(record.title || '').toLowerCase();
  return Boolean(
    recLevel === low ||
      recTitle.includes(low) ||
      (mappedLabel && (mappedLabel === recLevel || recTitle.includes(mappedLabel)))
  );
}

/**
 * Checks if a worker has provided the job's required qualification in their profile.
 * Missing or rejected-only qualifications block applying until the worker fills & saves the form.
 * Both Admin-approved and newly submitted (`pending`) matching qualifications unlock applying.
 */
export function evaluateQualificationGate(
  job: Pick<Job, 'requiredQualifications' | 'qualificationNote'>,
  qualifications?: QualificationRecord[] | null,
  isAdmin = false
): QualificationGateResult {
  const reqs = (job.requiredQualifications || []).map((r) => r.trim()).filter(Boolean);
  if (reqs.length === 0 || isAdmin) {
    const labelMap = new Map(JOB_QUALIFICATION_PRESETS.map((p) => [p.value, p.label]));
    return {
      hasRequirement: reqs.length > 0,
      requiredKeys: reqs,
      requiredLabels: reqs.map((r) => labelMap.get(r) || r),
      matchedRecords: [],
      approvedRecords: [],
      pendingRecords: [],
      rejectedRecords: [],
      missingLabels: [],
      missingKeys: [],
      suggestedLevel: '10th',
      canApply: true,
      isApprovedMatch: reqs.length > 0,
      isPendingMatch: false,
      reason: '',
    };
  }

  const labelMap = new Map(JOB_QUALIFICATION_PRESETS.map((p) => [p.value, p.label]));
  const requiredLabels = reqs.map((r) => labelMap.get(r) || r);
  const allRecords = Array.isArray(qualifications) ? qualifications.filter(Boolean) : [];

  const approvedRecords: QualificationRecord[] = [];
  const pendingRecords: QualificationRecord[] = [];
  const rejectedRecords: QualificationRecord[] = [];
  const missingKeys: string[] = [];
  const missingLabels: string[] = [];

  for (const req of reqs) {
    const matching = allRecords.filter((q) => matchQualificationRecordToReq(q, req, labelMap));
    const approved = matching.filter((q) => q.status === 'approved');
    const pending = matching.filter((q) => !q.status || q.status === 'pending');
    const rejected = matching.filter((q) => q.status === 'rejected');

    for (const r of approved) {
      if (!approvedRecords.some((x) => x.id === r.id)) approvedRecords.push(r);
    }
    for (const r of pending) {
      if (!pendingRecords.some((x) => x.id === r.id)) pendingRecords.push(r);
    }
    for (const r of rejected) {
      if (!rejectedRecords.some((x) => x.id === r.id)) rejectedRecords.push(r);
    }

    if (approved.length === 0 && pending.length === 0) {
      missingKeys.push(req);
      missingLabels.push(labelMap.get(req) || req);
    }
  }

  const matchedRecords = [...approvedRecords, ...pendingRecords];
  const canApply = matchedRecords.length > 0;
  const firstMissingKey = (missingKeys[0] || reqs[0] || '10th').toLowerCase();
  const suggestedLevel: QualificationRecord['level'] = VALID_QUALIFICATION_LEVELS.includes(
    firstMissingKey as QualificationRecord['level']
  )
    ? (firstMissingKey as QualificationRecord['level'])
    : 'other';

  let reason = '';
  if (!canApply) {
    reason =
      rejectedRecords.length > 0
        ? `Your previous qualification for ${requiredLabels.join(' / ')} was rejected. Please update and submit your qualification details below before applying.`
        : `This job requires ${requiredLabels.join(' / ')}. Fill out your qualification details below to unlock applying for this job.`;
  }

  return {
    hasRequirement: true,
    requiredKeys: reqs,
    requiredLabels,
    matchedRecords,
    approvedRecords,
    pendingRecords,
    rejectedRecords,
    missingLabels,
    missingKeys,
    suggestedLevel,
    canApply,
    isApprovedMatch: approvedRecords.length > 0,
    isPendingMatch: approvedRecords.length === 0 && pendingRecords.length > 0,
    reason,
  };
}

export interface SubscriptionAccessEvaluation {
  allowed: boolean;
  locked: boolean;
  subscriptionRequired: boolean;
  hasActiveSubscription: boolean;
  membershipStatus: 'none' | 'active' | 'expired';
  identity: NetworkIdentity;
  identityLabel: string;
  service: SubscriptionServiceKey;
  theme: SubscriptionLockTheme;
  headline: string;
  reason: string;
  supportNote: string;
  showSubscriptionUi: boolean;
}

export function checkHasActiveSubscription(
  profile?: Partial<PublicProfile> | null,
  gracePeriodDays = 0
): { active: boolean; status: 'none' | 'active' | 'expired' } {
  const rawSubStatus = profile?.subscriptionStatus || 'none';
  let active = rawSubStatus === 'active';
  let status: 'none' | 'active' | 'expired' =
    rawSubStatus === 'active' || rawSubStatus === 'expired' ? rawSubStatus : 'none';

  if (active && profile?.subscriptionExpiresAt) {
    const expMs = Date.parse(profile.subscriptionExpiresAt);
    if (!Number.isNaN(expMs)) {
      const graceMs = Math.max(0, gracePeriodDays) * 24 * 60 * 60 * 1000;
      const effectiveEnd = /^\d{4}-\d{2}-\d{2}$/.test(profile.subscriptionExpiresAt.trim())
        ? expMs + (24 * 60 * 60 * 1000 - 1000) + graceMs
        : expMs + graceMs;
      if (Date.now() > effectiveEnd) {
        active = false;
        status = 'expired';
      }
    }
  }
  return { active, status };
}

export function shouldShowSubscriptionUiForUser(
  profile?: Partial<PublicProfile> | null,
  privateUser?: Partial<PrivateUser> | null,
  commerceConfig?: PlatformCommerceConfig | null
): boolean {
  if (
    profile?.isAdmin ||
    privateUser?.isAdmin ||
    profile?.isPrimeAdmin ||
    privateUser?.isPrimeAdmin ||
    isPrimeAdminEmail(privateUser?.email)
  ) {
    return true;
  }
  const cfg = commerceConfig || loadLocalCommerceConfig();
  const control = mergeSubscriptionControlConfig(cfg.subscriptionControl);
  if (!control.masterEnabled) return false;
  const identity = resolveEffectiveNetworkIdentity(profile);
  const rolePolicy = control.roles[identity];
  const sub = checkHasActiveSubscription(profile, control.gracePeriodDays);
  return Boolean(rolePolicy?.enabled || rolePolicy?.showPlanBannerAndNav || sub.active);
}

export function evaluateUserSubscriptionAccess(
  profile: Partial<PublicProfile> | null | undefined,
  privateUser: Partial<PrivateUser> | null | undefined,
  commerceConfig: PlatformCommerceConfig | null | undefined,
  service: SubscriptionServiceKey
): SubscriptionAccessEvaluation {
  const cfg = commerceConfig || loadLocalCommerceConfig();
  const control = mergeSubscriptionControlConfig(cfg.subscriptionControl);
  const identity = resolveEffectiveNetworkIdentity(profile);
  const identityLabel = getNetworkIdentityLabel(identity);
  const rolePolicy = control.roles[identity];
  const sub = checkHasActiveSubscription(profile, control.gracePeriodDays);

  const isAdminAccount = Boolean(
    profile?.isAdmin ||
      privateUser?.isAdmin ||
      profile?.isPrimeAdmin ||
      privateUser?.isPrimeAdmin ||
      isPrimeAdminEmail(privateUser?.email)
  );

  if (isAdminAccount) {
    return {
      allowed: true,
      locked: false,
      subscriptionRequired: false,
      hasActiveSubscription: true,
      membershipStatus: 'active',
      identity,
      identityLabel,
      service,
      theme: control.lockScreenTheme,
      headline: control.lockHeadline,
      reason: '',
      supportNote: control.supportWhatsAppNote,
      showSubscriptionUi: true,
    };
  }

  const showSubscriptionUi =
    control.masterEnabled &&
    Boolean(rolePolicy?.enabled || rolePolicy?.showPlanBannerAndNav || sub.active);

  if (!control.masterEnabled || !rolePolicy?.enabled || !rolePolicy.lockedServices[service]) {
    return {
      allowed: true,
      locked: false,
      subscriptionRequired: false,
      hasActiveSubscription: sub.active,
      membershipStatus: sub.status,
      identity,
      identityLabel,
      service,
      theme: control.lockScreenTheme,
      headline: control.lockHeadline,
      reason: '',
      supportNote: control.supportWhatsAppNote,
      showSubscriptionUi,
    };
  }

  if (sub.active) {
    return {
      allowed: true,
      locked: false,
      subscriptionRequired: true,
      hasActiveSubscription: true,
      membershipStatus: 'active',
      identity,
      identityLabel,
      service,
      theme: control.lockScreenTheme,
      headline: control.lockHeadline,
      reason: '',
      supportNote: control.supportWhatsAppNote,
      showSubscriptionUi: true,
    };
  }

  const defaultReason =
    sub.status === 'expired'
      ? `Your ${identityLabel} Pro Subscription has expired. Renew your plan to unlock this service.`
      : rolePolicy.customLockMessage ||
        `An active Pro Subscription is mandatory for ${identityLabel} accounts to use this service.`;

  return {
    allowed: false,
    locked: true,
    subscriptionRequired: true,
    hasActiveSubscription: false,
    membershipStatus: sub.status,
    identity,
    identityLabel,
    service,
    theme: control.lockScreenTheme,
    headline: control.lockHeadline,
    reason: defaultReason,
    supportNote: control.supportWhatsAppNote,
    showSubscriptionUi: true,
  };
}

export interface JobApplicationEligibilityResult {
  eligible: boolean;
  kycApproved: boolean;
  kycRequired: boolean;
  membershipActive: boolean;
  membershipRequired: boolean;
  kycStatus: VerificationStatus;
  membershipStatus: 'none' | 'active' | 'expired';
  reason: string;
}

export function isPrimeAdminEmail(email?: string | null): boolean {
  const boot = getBootstrapAdminEmail();
  const normalized = String(email || '').trim().toLowerCase();
  return Boolean(boot && normalized && normalized === boot);
}

export function isAdminProfile(
  profile?: Partial<Pick<PublicProfile, 'isAdmin' | 'isPrimeAdmin' | 'role'>> & {
    email?: string | null;
  } | null
): boolean {
  if (!profile) return false;
  return Boolean(
    profile.isAdmin ||
      profile.isPrimeAdmin ||
      profile.role === 'admin' ||
      isPrimeAdminEmail(profile.email)
  );
}

/**
 * Verifies that a worker has completed Admin-approved KYC with at least an Aadhaar document.
 * Admins bypass this check. When `privateUser` details are available, requires Aadhaar specifically.
 */
export function hasVerifiedAadhaarKyc(
  profile?: Partial<PublicProfile> | null,
  privateUser?: Partial<PrivateUser> | null
): boolean {
  if (
    profile?.isAdmin ||
    privateUser?.isAdmin ||
    profile?.isPrimeAdmin ||
    privateUser?.isPrimeAdmin ||
    isPrimeAdminEmail(privateUser?.email)
  ) {
    return true;
  }

  const kycStatus: VerificationStatus = (privateUser?.verificationStatus ||
    profile?.verificationStatus ||
    'unverified') as VerificationStatus;
  if (kycStatus !== 'verified') return false;

  if (privateUser) {
    const hasAadhaarDoc = Boolean(
      privateUser.idType === 'aadhaar' ||
        (privateUser.aadhaarMasked && privateUser.aadhaarMasked.trim().length > 0) ||
        (privateUser.aadhaarFrontUrl && privateUser.aadhaarFrontUrl.trim().length > 0) ||
        (privateUser.aadhaarFrontFileId && privateUser.aadhaarFrontFileId.trim().length > 0) ||
        (privateUser.aadhaarBackUrl && privateUser.aadhaarBackUrl.trim().length > 0) ||
        (Array.isArray(privateUser.kycDocuments) &&
          privateUser.kycDocuments.some((d) => d && d.docType === 'aadhaar'))
    );
    if (!hasAadhaarDoc) return false;
  }

  return true;
}

export interface EmployerAadhaarCheckResult {
  allowed: boolean;
  status: VerificationStatus;
  hasAadhaarDoc: boolean;
  title: string;
  description: string;
  ctaLabel: string;
}

/**
 * Strict Admin-approved Aadhaar verification check for employers posting jobs.
 * Admins bypass this gate; regular members must have `verificationStatus === 'verified'`
 * AND an Aadhaar document/number on record (unless `privateUser` has not finished loading yet).
 */
export function checkEmployerJobPostAadhaar(
  profile?: Partial<PublicProfile> | null,
  privateUser?: Partial<PrivateUser> | null
): EmployerAadhaarCheckResult {
  if (
    profile?.isAdmin ||
    privateUser?.isAdmin ||
    profile?.isPrimeAdmin ||
    privateUser?.isPrimeAdmin ||
    isPrimeAdminEmail(privateUser?.email)
  ) {
    return {
      allowed: true,
      status: 'verified',
      hasAadhaarDoc: true,
      title: '',
      description: '',
      ctaLabel: '',
    };
  }

  const status: VerificationStatus = (privateUser?.verificationStatus ||
    profile?.verificationStatus ||
    'unverified') as VerificationStatus;
  const hasAadhaarDoc = privateUser
    ? Boolean(
        privateUser.idType === 'aadhaar' ||
          (privateUser.aadhaarMasked && privateUser.aadhaarMasked.trim().length > 0) ||
          (privateUser.aadhaarFrontUrl && privateUser.aadhaarFrontUrl.trim().length > 0) ||
          (privateUser.aadhaarFrontFileId && privateUser.aadhaarFrontFileId.trim().length > 0) ||
          (privateUser.aadhaarBackUrl && privateUser.aadhaarBackUrl.trim().length > 0) ||
          (Array.isArray(privateUser.kycDocuments) &&
            privateUser.kycDocuments.some((d) => d && d.docType === 'aadhaar'))
      )
    : false;

  const allowed = Boolean(status === 'verified' && privateUser && hasAadhaarDoc);
  if (allowed) {
    return {
      allowed: true,
      status: 'verified',
      hasAadhaarDoc: true,
      title: '',
      description: '',
      ctaLabel: '',
    };
  }

  if (status === 'pending') {
    return {
      allowed: false,
      status,
      hasAadhaarDoc,
      title: 'Aadhaar Verification Pending Admin Approval',
      description:
        'Job posters must have their Aadhaar verified and approved by Admin before posting any job. Your KYC documents are currently under review.',
      ctaLabel: 'View Aadhaar Status',
    };
  }
  if (status === 'rejected') {
    return {
      allowed: false,
      status,
      hasAadhaarDoc,
      title: 'Aadhaar Re-Verification Required',
      description: `Your previous Aadhaar KYC was rejected${
        privateUser?.verificationNote ? `: "${privateUser.verificationNote}"` : ''
      }. Upload a clear Aadhaar Front photo (Back optional) and get Admin approval before posting a job.`,
      ctaLabel: 'Re-upload Aadhaar KYC',
    };
  }
  if (status === 'verified' && !hasAadhaarDoc) {
    return {
      allowed: false,
      status,
      hasAadhaarDoc: false,
      title: 'Admin-Approved Aadhaar Mandatory to Post Jobs',
      description:
        'Your account does not have an Aadhaar document verified by Admin yet. Submit your 12-digit Aadhaar (Front photo, Back optional) in KYC Vault and get Admin approval to post jobs.',
      ctaLabel: 'Add Aadhaar KYC Now',
    };
  }

  return {
    allowed: false,
    status,
    hasAadhaarDoc: false,
    title: 'Aadhaar Verification Required to Post Jobs',
    description:
      'Every job poster must have proper Aadhaar verification approved by Admin before publishing a job listing. Submit your Aadhaar in KYC Vault to get approved.',
    ctaLabel: 'Verify Aadhaar Now',
  };
}

export function checkJobApplicationEligibility(
  profile?: Partial<PublicProfile> | null,
  privateUser?: Partial<PrivateUser> | null,
  commerceConfig?: PlatformCommerceConfig | null
): JobApplicationEligibilityResult {
  if (
    profile?.isAdmin ||
    privateUser?.isAdmin ||
    profile?.isPrimeAdmin ||
    privateUser?.isPrimeAdmin ||
    isPrimeAdminEmail(privateUser?.email)
  ) {
    return {
      eligible: true,
      kycApproved: true,
      kycRequired: false,
      membershipActive: true,
      membershipRequired: false,
      kycStatus: 'verified',
      membershipStatus: 'active',
      reason: '',
    };
  }

  const cfg = commerceConfig || loadLocalCommerceConfig();
  const subEval = evaluateUserSubscriptionAccess(profile, privateUser, cfg, 'applyJobs');

  const kycStatus: VerificationStatus = (privateUser?.verificationStatus ||
    profile?.verificationStatus ||
    'unverified') as VerificationStatus;
  // Minimum Aadhaar KYC verification is ALWAYS mandatory before a worker can apply or get hired.
  const kycRequired = true;
  const kycApproved = hasVerifiedAadhaarKyc(profile, privateUser);

  const membershipRequired = subEval.subscriptionRequired;
  const membershipActive = !membershipRequired || subEval.hasActiveSubscription;

  const eligible = kycApproved && membershipActive;
  let reason = '';
  if (!kycApproved && !membershipActive) {
    reason =
      'Both Aadhaar KYC Approval and an Active Pro Subscription are required before applying for any job.';
  } else if (!kycApproved) {
    reason =
      kycStatus === 'verified'
        ? 'Minimum Aadhaar KYC verification is mandatory before applying for any job. Add your 12-digit Aadhaar in Profile -> KYC Vault and get Admin approval.'
        : kycStatus === 'pending'
          ? 'Your Aadhaar KYC verification is currently under Admin review. You can apply once Admin verifies your Aadhaar.'
          : 'Minimum Aadhaar KYC verification is mandatory before applying for any job. Submit your Aadhaar in Profile -> KYC Vault and get Admin approval.';
  } else if (!membershipActive) {
    reason = subEval.reason;
  }

  return {
    eligible,
    kycApproved,
    kycRequired,
    membershipActive,
    membershipRequired,
    kycStatus,
    membershipStatus: subEval.membershipStatus,
    reason,
  };
}

export function calculateJobAcceptanceFee(payAmount: number, feePercent: number): number {
  const amount = Math.max(0, Number(payAmount) || 0);
  const pct = Math.min(50, Math.max(0, Number(feePercent) || 0));
  if (amount <= 0 || pct <= 0) return 0;
  return Math.round(((amount * pct) / 100) * 100) / 100;
}

export interface WalletMetrics {
  availableBalance: number;
  escrowHeld: number;
  totalEarned: number;
  referralEarned: number;
  pendingWithdrawalHold?: number;
}

export function resolveEffectiveNetworkIdentity(
  profile?: Partial<Pick<PublicProfile, 'networkIdentity' | 'role'>> | null
): 'worker' | 'employee' | 'shop_owner' | 'contractor' | 'freelancer' {
  const explicit = profile?.networkIdentity;
  if (
    explicit === 'worker' ||
    explicit === 'employee' ||
    explicit === 'shop_owner' ||
    explicit === 'contractor' ||
    explicit === 'freelancer'
  ) {
    return explicit;
  }
  const legacyRole = String(profile?.role || '');
  if (legacyRole === 'employer') return 'shop_owner';
  if (legacyRole === 'both') return 'contractor';
  return 'worker';
}

export function getNetworkIdentityLabel(
  identity: 'worker' | 'employee' | 'shop_owner' | 'contractor' | 'freelancer'
): string {
  switch (identity) {
    case 'employee':
      return 'Employee';
    case 'shop_owner':
      return 'Shop Owner';
    case 'contractor':
      return 'Contractor';
    case 'freelancer':
      return 'Freelancer';
    case 'worker':
    default:
      return 'Worker';
  }
}

export function isBuyerReferralReward(comm?: ReferralCommissionRecord | null): boolean {
  if (!comm) return false;
  return comm.recipientRole === 'referred_buyer' || comm.referralLevel === 0;
}

/**
 * Merges credited instant-ledger referral transfers (signup bonuses & non-server Pro fallbacks)
 * into ReferralCommissionRecord[] for unified Referral Tree & Referrals view display with zero double-counting.
 */
export function mergeInstantTransfersIntoCommissions(
  referralCommissions: ReferralCommissionRecord[] = [],
  instantTransfers: InstantReferralTransferRecord[] = []
): ReferralCommissionRecord[] {
  const base = Array.isArray(referralCommissions) ? [...referralCommissions] : [];
  if (!Array.isArray(instantTransfers) || instantTransfers.length === 0) return base;

  const existingIds = new Set(base.map((c) => c.id));
  const extra: ReferralCommissionRecord[] = [];

  for (const item of instantTransfers) {
    if (!item || item.status !== 'credited' || item.amount <= 0) continue;
    // Server-mirrored Pro commissions already live in referralCommissions — never duplicate
    if (item.settlementChannel === 'server_commission') continue;
    const synthId = `inst_${item.id}`;
    if (existingIds.has(synthId)) continue;
    existingIds.add(synthId);

    const isWelcome = item.recipientRole === 'referred_buyer' || item.referralLevel === 0;
    extra.push({
      id: synthId,
      referrerUid: isWelcome ? item.sourceRefId : item.recipientUid,
      referrerName: isWelcome ? 'Referral Bonus' : item.recipientName,
      referredUid: item.referredUid,
      referredName: item.referredName,
      paymentRequestId: item.sourceRefId,
      subscriptionPlanName:
        item.triggerType === 'signup'
          ? 'Instant Signup Bonus'
          : item.planName || 'Pro Plan (Instant)',
      subscriptionAmount: item.triggerType === 'signup' ? 0 : Number(item.planAmount) || 0,
      referralLevel: item.referralLevel,
      recipientRole: isWelcome ? 'referred_buyer' : 'referrer',
      referralCodeUsed: item.referralCodeUsed,
      commissionPercent: item.percentApplied || 0,
      commissionAmount: item.amount,
      payoutStatus: 'credited_to_wallet',
      payoutReference: item.coreWalletRef,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt || item.createdAt,
    });
  }

  if (extra.length === 0) return base;
  return [...extra, ...base].sort(
    (a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0)
  );
}

/**
 * Reconciles `referralCommissions` and `instantTransfers` records for `uid` against `transactions`
 * so every credited referral reward (Referrer L1/L2/L3 + Welcome/Buyer Bonus) is guaranteed
 * to appear in the Wallet ledger and Available Balance with zero double-counting.
 */
export function reconcileReferralTransactions(
  uid: string,
  transactions: Transaction[],
  referralCommissions?: ReferralCommissionRecord[],
  instantTransfers?: InstantReferralTransferRecord[]
): Transaction[] {
  if (!uid) return transactions;

  const hasComms = Array.isArray(referralCommissions) && referralCommissions.length > 0;
  const hasInstant = Array.isArray(instantTransfers) && instantTransfers.length > 0;
  if (!hasComms && !hasInstant) return transactions;

  const synthesized: Transaction[] = [];

  if (hasComms) {
    const myCreditedComms = referralCommissions!.filter((c) => {
      if (!c || Number(c.commissionAmount) <= 0) return false;
      const statusOk =
        c.payoutStatus === 'credited_to_wallet' ||
        c.payoutStatus === 'upi_transferred' ||
        !c.payoutStatus;
      if (!statusOk) return false;
      if (isBuyerReferralReward(c)) {
        return c.referredUid === uid;
      }
      return c.referrerUid === uid;
    });

    const existingRefTxs = transactions.filter(
      (tx) => tx.type === 'referral_commission' && tx.toUid === uid
    );
    const usedTxIds = new Set<string>();

    for (const comm of myCreditedComms) {
      const isBuyer = isBuyerReferralReward(comm);
      const level = isBuyer
        ? 0
        : comm.referralLevel === 2 || comm.referralLevel === 3
        ? comm.referralLevel
        : 1;
      const expectedRef = isBuyer
        ? comm.paymentRequestId
          ? `REF-BUYER-${String(comm.paymentRequestId).slice(-6).toUpperCase()}`
          : `REF-BUYER-${String(comm.id).slice(-6).toUpperCase()}`
        : comm.paymentRequestId
        ? `REF-L${level}-${String(comm.paymentRequestId).slice(-6).toUpperCase()}`
        : `REF-L${level}-${String(comm.id).slice(-6).toUpperCase()}`;
      const commAmount = Math.round((Number(comm.commissionAmount) || 0) * 100) / 100;
      const commMs = comm.createdAt ? Date.parse(comm.createdAt) : NaN;

      const matched = existingRefTxs.find((tx) => {
        if (usedTxIds.has(tx.id)) return false;
        if (tx.reference && tx.reference.toUpperCase() === expectedRef.toUpperCase()) return true;
        const txAmount = Math.round((Number(tx.amount) || 0) * 100) / 100;
        if (Math.abs(txAmount - commAmount) > 0.01) return false;
        const labelLower = (tx.label || '').toLowerCase();
        const counterpartLower = (
          isBuyer ? comm.referrerName || 'referral' : comm.referredName || ''
        )
          .trim()
          .toLowerCase();
        const txMs = tx.createdAt ? Date.parse(tx.createdAt) : NaN;
        const closeInTime =
          !Number.isNaN(commMs) && !Number.isNaN(txMs) && Math.abs(txMs - commMs) <= 5 * 60 * 1000;
        if (counterpartLower && labelLower.includes(counterpartLower) && closeInTime) return true;
        return false;
      });

      if (matched) {
        usedTxIds.add(matched.id);
        continue;
      }

      synthesized.push({
        id: `tx_ref_${comm.id}`,
        fromUid: 'platform_referral',
        toUid: uid,
        participantIds: [uid],
        type: 'referral_commission',
        method: 'wallet',
        amount: commAmount,
        status: 'completed',
        reference: expectedRef,
        label: isBuyer
          ? `Referral Welcome Bonus (${comm.commissionPercent}%) on ${comm.subscriptionPlanName || 'Pro Plan'} via ${comm.referrerName || 'Referrer'}`
          : `Level ${level} (${comm.commissionPercent}%) referral commission from ${comm.referredName || 'Member'}'s ${comm.subscriptionPlanName || 'Pro Plan'}`,
        createdAt: comm.createdAt || comm.updatedAt || new Date().toISOString(),
        updatedAt: comm.updatedAt || comm.createdAt || new Date().toISOString(),
      });
    }
  }

  // Merge credited Instant Referral Ledger records (strictly skipping server_commission mirrors
  // and skipping any row already mirrored into core `Transactions` by `coreWalletRef`)
  if (hasInstant) {
    const myInstantCredits = instantTransfers!.filter(
      (r) =>
        r &&
        r.status === 'credited' &&
        r.settlementChannel === 'instant_ledger' &&
        r.recipientUid === uid &&
        Number(r.amount) > 0
    );

    const seenRefs = new Set<string>();
    for (const item of myInstantCredits) {
      const refUpper = String(item.coreWalletRef || '').trim().toUpperCase();
      if (refUpper && seenRefs.has(refUpper)) continue;
      if (refUpper) seenRefs.add(refUpper);

      const alreadyInCoreTx = transactions.some(
        (tx) =>
          tx &&
          tx.toUid === uid &&
          ((refUpper && tx.reference && tx.reference.toUpperCase() === refUpper) ||
            (refUpper && tx.label && tx.label.toUpperCase().includes(refUpper)))
      );
      if (alreadyInCoreTx) continue;

      const isWelcome = item.recipientRole === 'referred_buyer' || item.referralLevel === 0;
      const codeTag = item.referralCodeUsed ? ` · Code ${item.referralCodeUsed}` : '';
      const label =
        item.triggerType === 'signup'
          ? isWelcome
            ? `Instant Signup Welcome Bonus${codeTag}`
            : `Instant Level ${item.referralLevel} Signup Referral from ${item.referredName}${codeTag}`
          : isWelcome
          ? `Instant Pro Referral Bonus (${item.percentApplied}%) on ${item.planName || 'Pro Plan'}${codeTag}`
          : `Instant Level ${item.referralLevel} (${item.percentApplied}%) Pro Referral from ${item.referredName}${codeTag}`;

      synthesized.push({
        id: `tx_inst_${item.id}`,
        fromUid: 'platform_referral',
        toUid: uid,
        participantIds: [uid],
        type: 'referral_commission',
        method: 'wallet',
        amount: Math.round((Number(item.amount) || 0) * 100) / 100,
        status: 'completed',
        reference: item.coreWalletRef,
        label,
        createdAt: item.createdAt || item.updatedAt || new Date().toISOString(),
        updatedAt: item.updatedAt || item.createdAt || new Date().toISOString(),
      });
    }
  }

  if (synthesized.length === 0) return transactions;

  return [...synthesized, ...transactions].sort((a, b) => {
    const am = Date.parse(a.createdAt || a.updatedAt || '') || 0;
    const bm = Date.parse(b.createdAt || b.updatedAt || '') || 0;
    return bm - am;
  });
}

export function deduplicateTransactions(transactions: Transaction[]): Transaction[] {
  if (!Array.isArray(transactions) || transactions.length === 0) return [];
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  const out: Transaction[] = [];

  for (const tx of transactions) {
    if (!tx) continue;
    const id = String(tx.id || '').trim();
    if (id && seenIds.has(id)) continue;

    const ref = String(tx.reference || '').trim().toUpperCase();
    const roundedAmt = Math.round((Number(tx.amount) || 0) * 100);
    const dedupKey = ref
      ? `${tx.type}|${tx.fromUid || ''}|${tx.toUid || ''}|${roundedAmt}|${ref}`
      : '';
    if (dedupKey && seenKeys.has(dedupKey)) continue;

    if (id) seenIds.add(id);
    if (dedupKey) seenKeys.add(dedupKey);
    out.push(tx);
  }
  return out;
}

/**
 * Reconciles approved `wallet_topup` payment requests and completed `wallet_topup`
 * wallet payments into the user's ledger if the backend Sheet/Firestore `Transactions`
 * list has not synced that deposit entry yet—preventing the wallet balance from showing ₹0
 * after Admin approval.
 */
export function reconcileApprovedTopupTransactions(
  uid: string,
  transactions: Transaction[],
  paymentRequests?: PaymentVerificationRequest[],
  walletPayments?: WalletPaymentRecord[]
): Transaction[] {
  const cleanTxs = deduplicateTransactions(Array.isArray(transactions) ? transactions : []);
  if (!uid) return cleanTxs;

  const synthesized: Transaction[] = [];
  const existingDeposits = cleanTxs.filter(
    (tx) =>
      tx &&
      (tx.type === 'deposit' || tx.type === 'admin_credit') &&
      tx.toUid === uid &&
      tx.status === 'completed'
  );

  const hasMatchingDeposit = (
    amount: number,
    refCandidates: string[],
    timeIso?: string
  ): boolean => {
    const cleanRefs = refCandidates
      .map((r) => String(r || '').trim().toUpperCase())
      .filter((r) => r.length >= 4);
    const targetMs = timeIso ? Date.parse(timeIso) : NaN;

    return existingDeposits.some((tx) => {
      const txRef = String(tx.reference || '').trim().toUpperCase();
      const txLabel = String(tx.label || '').trim().toUpperCase();
      const txId = String(tx.id || '').trim().toUpperCase();
      if (
        cleanRefs.some(
          (r) =>
            (txRef && (txRef === r || txRef.includes(r) || r.includes(txRef))) ||
            (txLabel && txLabel.includes(r)) ||
            (txId && txId.includes(r))
        )
      ) {
        return true;
      }
      const txAmt = Math.round((Number(tx.amount) || 0) * 100) / 100;
      if (Math.abs(txAmt - amount) <= 0.01 && !Number.isNaN(targetMs)) {
        const txMs = Date.parse(tx.createdAt || tx.updatedAt || '');
        if (!Number.isNaN(txMs) && Math.abs(txMs - targetMs) <= 10 * 60 * 1000) {
          return true;
        }
      }
      return false;
    });
  };

  if (Array.isArray(paymentRequests)) {
    const seenReqIds = new Set<string>();
    for (const req of paymentRequests) {
      if (
        !req ||
        req.uid !== uid ||
        req.purpose !== 'wallet_topup' ||
        req.status !== 'approved'
      ) {
        continue;
      }
      if (seenReqIds.has(req.id)) continue;
      seenReqIds.add(req.id);

      const amount = Math.round((Number(req.finalAmount) || 0) * 100) / 100;
      if (amount <= 0) continue;

      const utrClean = String(req.utrNumber || '').trim();
      const utrRef = utrClean ? `UTR-${utrClean.slice(-8).toUpperCase()}` : '';
      const reqRef = `REQ-${req.id.slice(-8).toUpperCase()}`;
      const matched = hasMatchingDeposit(
        amount,
        [utrRef, utrClean, reqRef, req.id],
        req.reviewedAt || req.createdAt
      );
      if (matched) continue;

      synthesized.push({
        id: `tx_topup_${req.id}`,
        fromUid: 'upi_topup',
        toUid: uid,
        participantIds: [uid],
        type: 'deposit',
        method: 'upi',
        amount,
        status: 'completed',
        reference: utrRef || reqRef,
        label: utrClean
          ? `UPI Wallet Top-Up Approved (UTR: ${utrClean})`
          : 'UPI Wallet Top-Up Approved',
        createdAt: req.reviewedAt || req.createdAt || new Date().toISOString(),
        updatedAt: req.reviewedAt || req.createdAt || new Date().toISOString(),
      });
    }
  }

  if (Array.isArray(walletPayments)) {
    for (const wp of walletPayments) {
      if (
        !wp ||
        wp.recipientUid !== uid ||
        wp.purpose !== 'wallet_topup' ||
        wp.status !== 'completed'
      ) {
        continue;
      }
      const amount = Math.round((Number(wp.amount) || 0) * 100) / 100;
      if (amount <= 0) continue;
      const wpRef = String(wp.reference || wp.id || '').trim().toUpperCase();
      if (hasMatchingDeposit(amount, [wpRef, wp.id], wp.createdAt)) continue;
      synthesized.push({
        id: `tx_wp_${wp.id}`,
        fromUid: wp.payerUid || 'upi_topup',
        toUid: uid,
        participantIds: [uid],
        type: 'deposit',
        method: 'wallet',
        amount,
        status: 'completed',
        reference: wpRef || `WP-${wp.id.slice(-8).toUpperCase()}`,
        label: wp.note || 'Wallet Top-Up Credited',
        createdAt: wp.createdAt || new Date().toISOString(),
        updatedAt: wp.createdAt || new Date().toISOString(),
      });
    }
  }

  if (synthesized.length === 0) return cleanTxs;

  return deduplicateTransactions([...synthesized, ...cleanTxs]).sort((a, b) => {
    const am = Date.parse(a.createdAt || a.updatedAt || '') || 0;
    const bm = Date.parse(b.createdAt || b.updatedAt || '') || 0;
    return bm - am;
  });
}

export function computeWalletMetrics(
  uid: string,
  transactions: Transaction[],
  referralCommissions?: ReferralCommissionRecord[],
  paymentRequests?: PaymentVerificationRequest[],
  instantTransfers?: InstantReferralTransferRecord[],
  walletPayments?: WalletPaymentRecord[]
): WalletMetrics {
  if (!uid) {
    return {
      availableBalance: 0,
      escrowHeld: 0,
      totalEarned: 0,
      referralEarned: 0,
      pendingWithdrawalHold: 0,
    };
  }
  const topupReconciledTxs = reconcileApprovedTopupTransactions(
    uid,
    transactions,
    paymentRequests,
    walletPayments
  );
  const reconciledTxs = reconcileReferralTransactions(
    uid,
    topupReconciledTxs,
    referralCommissions,
    instantTransfers
  );
  let available = 0;
  let held = 0;
  let earned = 0;
  let referralEarned = 0;

  for (const tx of reconciledTxs) {
    const amount = Number(tx.amount) || 0;
    if (tx.type === 'deposit' && tx.toUid === uid) {
      available += amount;
    } else if (tx.type === 'withdrawal' && tx.fromUid === uid) {
      available -= amount;
    } else if (tx.type === 'escrow_lock' && tx.fromUid === uid) {
      available -= amount;
      if (tx.status === 'held' || tx.status === 'disputed') {
        held += amount;
      }
    } else if (tx.type === 'escrow_refund' && tx.toUid === uid) {
      available += amount;
    } else if (tx.type === 'escrow_release' && tx.toUid === uid) {
      available += amount;
      earned += amount;
    } else if (tx.type === 'referral_commission' && tx.toUid === uid) {
      available += amount;
      referralEarned += amount;
    } else if (tx.type === 'platform_fee' && tx.fromUid === uid) {
      available -= amount;
    } else if (tx.type === 'admin_credit' && tx.toUid === uid) {
      available += amount;
      if ((tx.label || '').toUpperCase().includes('[INST-REF-')) {
        referralEarned += amount;
      }
    } else if (tx.type === 'admin_debit' && tx.fromUid === uid) {
      available -= amount;
    } else if (tx.type === 'admin_payout') {
      if (tx.fromUid === uid && tx.toUid !== uid) {
        available -= amount;
      } else if (tx.toUid === uid && tx.fromUid !== uid) {
        earned += amount;
      }
    }
  }

  let pendingWithdrawalHold = 0;
  if (Array.isArray(paymentRequests)) {
    for (const req of paymentRequests) {
      if (
        req &&
        req.uid === uid &&
        req.purpose === 'withdrawal_request' &&
        req.status === 'pending'
      ) {
        pendingWithdrawalHold += Math.max(0, Number(req.finalAmount) || 0);
      }
    }
  }

  available -= pendingWithdrawalHold;

  return {
    availableBalance: Math.max(0, Math.round(available * 100) / 100),
    escrowHeld: Math.max(0, Math.round(held * 100) / 100),
    totalEarned: Math.max(0, Math.round(earned * 100) / 100),
    referralEarned: Math.max(0, Math.round(referralEarned * 100) / 100),
    pendingWithdrawalHold: Math.max(0, Math.round(pendingWithdrawalHold * 100) / 100),
  };
}

export interface ReferralTreeNode {
  level: 1 | 2 | 3;
  uid: string;
  displayName: string;
  city: string;
  role: UserRole;
  avatarUrl?: string;
  joinedAt?: string;
  referralCode?: string;
  referredByUid?: string;
  subscriptionStatus: 'none' | 'active' | 'expired';
  subscriptionPlanName?: string;
  verificationStatus: VerificationStatus;
  commissionEarned: number;
  branchCommissionTotal: number;
  commissions: ReferralCommissionRecord[];
  directChildrenCount: number;
  totalDescendants: number;
  children: ReferralTreeNode[];
}

export interface ReferralTreeSummary {
  roots: ReferralTreeNode[];
  level1: ReferralTreeNode[];
  level2: ReferralTreeNode[];
  level3: ReferralTreeNode[];
  totalMembers: number;
  totalCommissionEarned: number;
  level1Earned: number;
  level2Earned: number;
  level3Earned: number;
}

export function buildReferralTree(
  rootUid: string,
  profiles: PublicProfile[],
  commissions: ReferralCommissionRecord[],
  maxDepth = 3
): ReferralTreeSummary {
  if (!rootUid) {
    return {
      roots: [],
      level1: [],
      level2: [],
      level3: [],
      totalMembers: 0,
      totalCommissionEarned: 0,
      level1Earned: 0,
      level2Earned: 0,
      level3Earned: 0,
    };
  }

  const profileByUid = new Map<string, PublicProfile>();
  const uidByRefCode = new Map<string, string>();
  for (const p of profiles) {
    if (!p?.uid) continue;
    profileByUid.set(p.uid, p);
    const code = (p.referralCode || '').trim().toUpperCase();
    if (code) uidByRefCode.set(code, p.uid);
  }

  const childrenMap = new Map<string, PublicProfile[]>();
  const addChildLink = (parentUid: string, child: PublicProfile) => {
    if (!parentUid || !child?.uid || parentUid === child.uid) return;
    const arr = childrenMap.get(parentUid) || [];
    if (!arr.some((existing) => existing.uid === child.uid)) {
      arr.push(child);
      childrenMap.set(parentUid, arr);
    }
  };

  for (const p of profiles) {
    if (!p?.uid) continue;
    const parentUid =
      (p.referredByUid && p.referredByUid !== p.uid ? p.referredByUid : '') ||
      '';
    if (parentUid) {
      addChildLink(parentUid, p);
    }
  }

  const myCommissions = commissions.filter((c) => c && c.referrerUid === rootUid);
  const commissionsByReferredUid = new Map<string, ReferralCommissionRecord[]>();
  for (const c of myCommissions) {
    if (!c.referredUid) continue;
    const arr = commissionsByReferredUid.get(c.referredUid) || [];
    arr.push(c);
    commissionsByReferredUid.set(c.referredUid, arr);
  }

  // Ensure any Level-1 commission earner whose profile lost referredByUid still appears cleanly under root
  for (const c of myCommissions) {
    if (c.referredUid && c.referredUid !== rootUid && (!c.referralLevel || c.referralLevel === 1)) {
      const existingProfile = profileByUid.get(c.referredUid);
      if (existingProfile) {
        const hasAnyParent = Boolean(existingProfile.referredByUid && existingProfile.referredByUid !== existingProfile.uid);
        if (!hasAnyParent) {
          addChildLink(rootUid, existingProfile);
        }
      } else {
        addChildLink(rootUid, {
          uid: c.referredUid,
          displayName: c.referredName || 'Referred Member',
          role: 'user',
          city: 'Betul',
          referredByUid: rootUid,
          subscriptionStatus: 'active',
          subscriptionPlanName: c.subscriptionPlanName,
          verificationStatus: 'unverified',
          accountStatus: 'active',
          isPublic: true,
          ratingAvg: 0,
          ratingCount: 0,
          completedJobs: 0,
          createdAt: c.createdAt,
        });
      }
    }
  }

  // Fallback: match referral codes if any profile still lacks referredByUid
  void uidByRefCode;

  const level1: ReferralTreeNode[] = [];
  const level2: ReferralTreeNode[] = [];
  const level3: ReferralTreeNode[] = [];
  const visited = new Set<string>([rootUid]);

  const buildBranch = (parentUid: string, depth: 1 | 2 | 3): ReferralTreeNode[] => {
    if (depth > maxDepth) return [];
    const directChildren = childrenMap.get(parentUid) || [];
    const nodes: ReferralTreeNode[] = [];
    for (const child of directChildren) {
      if (!child.uid || visited.has(child.uid)) continue;
      visited.add(child.uid);
      const nextDepth = (depth + 1) as 1 | 2 | 3;
      const subNodes = depth < maxDepth ? buildBranch(child.uid, nextDepth) : [];
      const memberComms = (commissionsByReferredUid.get(child.uid) || []).slice().sort((a, b) => {
        const am = Date.parse(a.createdAt || '') || 0;
        const bm = Date.parse(b.createdAt || '') || 0;
        return bm - am;
      });
      const selfEarned =
        Math.round(
          memberComms.reduce((sum, item) => sum + (Number(item.commissionAmount) || 0), 0) * 100
        ) / 100;
      const subEarned = subNodes.reduce((sum, n) => sum + n.branchCommissionTotal, 0);
      const totalDescendants = subNodes.reduce((sum, n) => sum + 1 + n.totalDescendants, 0);

      const node: ReferralTreeNode = {
        level: depth,
        uid: child.uid,
        displayName: getPublicDisplayName(child),
        city: child.city || 'Betul',
        role: child.isAdmin || child.isPrimeAdmin || child.role === 'admin' ? 'admin' : 'user',
        avatarUrl: child.avatarUrl,
        joinedAt: child.createdAt,
        referralCode: child.referralCode,
        referredByUid: child.referredByUid,
        subscriptionStatus: child.subscriptionStatus || 'none',
        subscriptionPlanName: child.subscriptionPlanName,
        verificationStatus: child.verificationStatus || 'unverified',
        commissionEarned: selfEarned,
        branchCommissionTotal: Math.round((selfEarned + subEarned) * 100) / 100,
        commissions: memberComms,
        directChildrenCount: (childrenMap.get(child.uid) || []).length,
        totalDescendants,
        children: subNodes,
      };
      nodes.push(node);
      if (depth === 1) level1.push(node);
      else if (depth === 2) level2.push(node);
      else if (depth === 3) level3.push(node);
    }
    // Sort branches so highest earners & active subscribers appear first
    nodes.sort(
      (a, b) =>
        b.branchCommissionTotal - a.branchCommissionTotal ||
        (b.subscriptionStatus === 'active' ? 1 : 0) - (a.subscriptionStatus === 'active' ? 1 : 0) ||
        a.displayName.localeCompare(b.displayName)
    );
    return nodes;
  };

  const roots = buildBranch(rootUid, 1);

  let level1Earned = 0;
  let level2Earned = 0;
  let level3Earned = 0;
  for (const c of myCommissions) {
    const amt = Number(c.commissionAmount) || 0;
    if (c.referralLevel === 2) level2Earned += amt;
    else if (c.referralLevel === 3) level3Earned += amt;
    else level1Earned += amt;
  }

  return {
    roots,
    level1,
    level2,
    level3,
    totalMembers: level1.length + level2.length + level3.length,
    totalCommissionEarned: Math.round((level1Earned + level2Earned + level3Earned) * 100) / 100,
    level1Earned: Math.round(level1Earned * 100) / 100,
    level2Earned: Math.round(level2Earned * 100) / 100,
    level3Earned: Math.round(level3Earned * 100) / 100,
  };
}

export type AdminTreasuryEntryCategory =
  | 'subscription'
  | 'platform_fee'
  | 'user_payout'
  | 'referral_payout'
  | 'adjustment';

export interface AdminTreasuryEntry {
  id: string;
  direction: 'inflow' | 'outflow';
  category: AdminTreasuryEntryCategory;
  amount: number;
  label: string;
  reference: string;
  method: string;
  memberUid?: string;
  memberName: string;
  createdAt: string;
}

export interface SharedAdminTreasuryMetrics {
  netTreasuryBalance: number;
  grossAppRevenue: number;
  subscriptionRevenue: number;
  jobFeeRevenue: number;
  adjustmentRevenue: number;
  totalPayoutsDisbursed: number;
  userPayoutsDisbursed: number;
  referralPayoutsDisbursed: number;
  pendingWithdrawalCount: number;
  pendingWithdrawalTotal: number;
  revenueFromReferredPlans: number;
  referralCommissionsAwarded: number;
  entries: AdminTreasuryEntry[];
}

/**
 * Computes the single unified Shared Admin Treasury Wallet across all active Admins.
 * Net Balance = All App Revenue Inflows (Subscriptions, Job/Platform Fees, Recoveries)
 *               minus All Settled Outflows (User Withdrawal Payouts, Direct UPI Payouts, Referral UPI Transfers).
 */
export function computeSharedAdminTreasury(
  transactions: Transaction[],
  paymentRequests: PaymentVerificationRequest[] = [],
  referralCommissions: ReferralCommissionRecord[] = [],
  profiles: PublicProfile[] = [],
  users: PrivateUser[] = [],
  instantTransfers: InstantReferralTransferRecord[] = []
): SharedAdminTreasuryMetrics {
  const nameByUid = new Map<string, string>();
  for (const p of profiles) {
    if (p?.uid) nameByUid.set(p.uid, getPublicDisplayName(p));
  }
  for (const u of users) {
    if (u?.uid && !nameByUid.has(u.uid)) {
      nameByUid.set(u.uid, u.email || 'Member');
    }
  }

  let subscriptionRevenue = 0;
  let jobFeeRevenue = 0;
  let adjustmentRevenue = 0;
  let userPayoutsDisbursed = 0;
  let referralPayoutsDisbursed = 0;
  const entries: AdminTreasuryEntry[] = [];

  for (const tx of transactions || []) {
    if (!tx) continue;
    const amount = Math.round((Number(tx.amount) || 0) * 100) / 100;
    if (amount <= 0) continue;

    if (tx.type === 'subscription_payment') {
      subscriptionRevenue += amount;
      entries.push({
        id: tx.id,
        direction: 'inflow',
        category: 'subscription',
        amount,
        label: tx.label || 'Pro Membership Subscription Revenue',
        reference: tx.reference || 'SUB',
        method: tx.method || 'upi',
        memberUid: tx.fromUid,
        memberName: nameByUid.get(tx.fromUid) || 'Member',
        createdAt: tx.createdAt || tx.updatedAt || '',
      });
    } else if (tx.type === 'platform_fee') {
      jobFeeRevenue += amount;
      entries.push({
        id: tx.id,
        direction: 'inflow',
        category: 'platform_fee',
        amount,
        label: tx.label || 'Job Acceptance / Platform Fee',
        reference: tx.reference || 'FEE',
        method: tx.method || 'wallet',
        memberUid: tx.fromUid,
        memberName: nameByUid.get(tx.fromUid) || 'Member',
        createdAt: tx.createdAt || tx.updatedAt || '',
      });
    } else if (tx.type === 'admin_debit' && tx.toUid === 'platform_admin') {
      adjustmentRevenue += amount;
      entries.push({
        id: tx.id,
        direction: 'inflow',
        category: 'adjustment',
        amount,
        label: tx.label || 'Admin Wallet Debit / Platform Recovery',
        reference: tx.reference || 'ADM-DB',
        method: tx.method || 'wallet',
        memberUid: tx.fromUid,
        memberName: nameByUid.get(tx.fromUid) || 'Member',
        createdAt: tx.createdAt || tx.updatedAt || '',
      });
    } else if (tx.type === 'admin_payout') {
      userPayoutsDisbursed += amount;
      const memberUid =
        tx.fromUid && tx.fromUid !== 'platform_treasury' && tx.fromUid !== 'platform_admin'
          ? tx.fromUid
          : tx.toUid !== 'upi_payout'
          ? tx.toUid
          : tx.participantIds?.[0];
      entries.push({
        id: tx.id,
        direction: 'outflow',
        category: 'user_payout',
        amount,
        label: tx.label || 'Admin UPI Payout to Member',
        reference: tx.reference || 'PAYOUT',
        method: tx.method || 'upi',
        memberUid,
        memberName: (memberUid && nameByUid.get(memberUid)) || 'Member',
        createdAt: tx.createdAt || tx.updatedAt || '',
      });
    } else if (tx.type === 'withdrawal') {
      userPayoutsDisbursed += amount;
      entries.push({
        id: tx.id,
        direction: 'outflow',
        category: 'user_payout',
        amount,
        label: tx.label || 'Member UPI Withdrawal Payout',
        reference: tx.reference || 'WDR',
        method: tx.method || 'upi',
        memberUid: tx.fromUid,
        memberName: nameByUid.get(tx.fromUid) || 'Member',
        createdAt: tx.createdAt || tx.updatedAt || '',
      });
    }
  }

  // Also include approved subscription Payment_Requests that haven't yet generated a transaction row (legacy fallback)
  const existingSubRefs = new Set(
    entries
      .filter((e) => e.category === 'subscription')
      .map((e) => e.reference.toUpperCase())
  );
  for (const req of paymentRequests || []) {
    if (!req || req.purpose !== 'subscription' || req.status !== 'approved') continue;
    const expectedRef = `SUB-${String(req.utrNumber || '').slice(-8).toUpperCase()}`;
    if (existingSubRefs.has(expectedRef)) continue;
    const amt = Math.round((Number(req.finalAmount) || 0) * 100) / 100;
    if (amt <= 0) continue;
    subscriptionRevenue += amt;
    entries.push({
      id: `req_sub_${req.id}`,
      direction: 'inflow',
      category: 'subscription',
      amount: amt,
      label: `${req.planName || 'Pro Plan'} verified UPI payment`,
      reference: expectedRef,
      method: 'upi',
      memberUid: req.uid,
      memberName: req.userName || nameByUid.get(req.uid) || 'Member',
      createdAt: req.reviewedAt || req.createdAt || '',
    });
  }

  // Track referral commission UPI payouts explicitly marked as upi_transferred without a matching admin_payout tx
  const existingPayoutRefs = new Set(
    entries
      .filter((e) => e.direction === 'outflow')
      .map((e) => e.reference.toUpperCase())
  );
  let referralCommissionsAwarded = 0;
  const referredSubSeen = new Map<string, number>();

  for (const comm of referralCommissions || []) {
    if (!comm) continue;
    const cAmt = Math.round((Number(comm.commissionAmount) || 0) * 100) / 100;
    referralCommissionsAwarded += cAmt;
    if (comm.paymentRequestId && Number(comm.subscriptionAmount) > 0) {
      if (!referredSubSeen.has(comm.paymentRequestId)) {
        referredSubSeen.set(comm.paymentRequestId, Number(comm.subscriptionAmount) || 0);
      }
    }
    if (comm.payoutStatus === 'upi_transferred' && cAmt > 0) {
      const refKey = String(comm.payoutReference || `REF-PAY-${comm.id}`).toUpperCase();
      if (!existingPayoutRefs.has(refKey)) {
        referralPayoutsDisbursed += cAmt;
        entries.push({
          id: `comm_pay_${comm.id}`,
          direction: 'outflow',
          category: 'referral_payout',
          amount: cAmt,
          label: `Referral UPI payout to ${comm.referrerName || 'Member'} (${comm.subscriptionPlanName || 'Pro Plan'})`,
          reference: comm.payoutReference || 'UPI-PAID',
          method: 'upi',
          memberUid: comm.referrerUid,
          memberName: comm.referrerName || nameByUid.get(comm.referrerUid) || 'Member',
          createdAt: comm.updatedAt || comm.createdAt || '',
        });
      }
    }
  }

  for (const inst of instantTransfers || []) {
    if (!inst || inst.status !== 'credited' || inst.settlementChannel !== 'instant_ledger') continue;
    const iAmt = Math.round((Number(inst.amount) || 0) * 100) / 100;
    if (iAmt > 0) {
      referralCommissionsAwarded += iAmt;
    }
  }

  const pendingWithdrawals = (paymentRequests || []).filter(
    (r) => r && r.purpose === 'withdrawal_request' && r.status === 'pending'
  );
  const pendingWithdrawalTotal = pendingWithdrawals.reduce(
    (sum, r) => sum + Math.max(0, Number(r.finalAmount) || 0),
    0
  );

  let revenueFromReferredPlans = 0;
  for (const subAmt of referredSubSeen.values()) {
    revenueFromReferredPlans += subAmt;
  }

  entries.sort(
    (a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0)
  );

  const grossAppRevenue = Math.round((subscriptionRevenue + jobFeeRevenue + adjustmentRevenue) * 100) / 100;
  const totalPayoutsDisbursed = Math.round((userPayoutsDisbursed + referralPayoutsDisbursed) * 100) / 100;
  const netTreasuryBalance = Math.round((grossAppRevenue - totalPayoutsDisbursed) * 100) / 100;

  return {
    netTreasuryBalance,
    grossAppRevenue,
    subscriptionRevenue: Math.round(subscriptionRevenue * 100) / 100,
    jobFeeRevenue: Math.round(jobFeeRevenue * 100) / 100,
    adjustmentRevenue: Math.round(adjustmentRevenue * 100) / 100,
    totalPayoutsDisbursed,
    userPayoutsDisbursed: Math.round(userPayoutsDisbursed * 100) / 100,
    referralPayoutsDisbursed: Math.round(referralPayoutsDisbursed * 100) / 100,
    pendingWithdrawalCount: pendingWithdrawals.length,
    pendingWithdrawalTotal: Math.round(pendingWithdrawalTotal * 100) / 100,
    revenueFromReferredPlans: Math.round(revenueFromReferredPlans * 100) / 100,
    referralCommissionsAwarded: Math.round(referralCommissionsAwarded * 100) / 100,
    entries,
  };
}

export interface AdminRootReferralTree {
  rootProfile: PublicProfile;
  summary: ReferralTreeSummary;
  buyerBonusesInBranch: number;
  subscriptionRevenueInBranch: number;
  netAdminEarningsInBranch: number;
}

export interface AdminAllReferralTreesReport {
  rootTrees: AdminRootReferralTree[];
  totalReferredSubscriptionRevenue: number;
  totalCommissionsDistributed: number;
  level1Total: number;
  level2Total: number;
  level3Total: number;
  buyerBonusTotal: number;
  netPlatformEarningsFromReferrals: number;
  totalReferredMembers: number;
  activeReferredSubscribers: number;
  totalReferrerRoots: number;
}

/**
 * Builds the Admin-wide All-Users Referral Tree & Platform Referral Earnings intelligence report.
 */
export function buildAdminAllReferralTrees(
  profiles: PublicProfile[],
  referralCommissions: ReferralCommissionRecord[]
): AdminAllReferralTreesReport {
  const nonAdminProfiles = (profiles || []).filter((p) => p && !p.isAdmin && !p.isPrimeAdmin);
  const profileByUid = new Map<string, PublicProfile>();
  for (const p of nonAdminProfiles) profileByUid.set(p.uid, p);

  // Determine which users have at least 1 referred member or commission
  const referrerUidsWithChildren = new Set<string>();
  for (const p of nonAdminProfiles) {
    if (p.referredByUid && p.referredByUid !== p.uid && profileByUid.has(p.referredByUid)) {
      referrerUidsWithChildren.add(p.referredByUid);
    }
  }
  const referrerOnlyComms = (referralCommissions || []).filter((c) => c && !isBuyerReferralReward(c));
  const buyerBonusComms = (referralCommissions || []).filter((c) => c && isBuyerReferralReward(c));

  for (const c of referrerOnlyComms) {
    if (c.referrerUid && profileByUid.has(c.referrerUid)) {
      referrerUidsWithChildren.add(c.referrerUid);
    }
  }

  // Root referrers = referrers whose own referredByUid is not also a referrer root (top of each tree)
  const rootCandidateUids: string[] = [];
  for (const uid of referrerUidsWithChildren) {
    const prof = profileByUid.get(uid);
    const parentUid = prof?.referredByUid;
    if (!parentUid || !referrerUidsWithChildren.has(parentUid) || parentUid === uid) {
      rootCandidateUids.push(uid);
    }
  }
  // Fallback in case of cycles: ensure all referrerUidsWithChildren are reachable
  if (rootCandidateUids.length === 0 && referrerUidsWithChildren.size > 0) {
    rootCandidateUids.push(...Array.from(referrerUidsWithChildren));
  }

  const rootTrees: AdminRootReferralTree[] = rootCandidateUids
    .map((rootUid) => {
      const rootProfile = profileByUid.get(rootUid)!;
      const summary = buildReferralTree(rootUid, nonAdminProfiles, referrerOnlyComms, 3);
      const branchMemberUids = new Set<string>([
        rootUid,
        ...summary.level1.map((n) => n.uid),
        ...summary.level2.map((n) => n.uid),
        ...summary.level3.map((n) => n.uid),
      ]);
      const subSeen = new Map<string, number>();
      let branchCommTotal = 0;
      let buyerBonusesInBranch = 0;

      for (const c of referralCommissions || []) {
        if (!c) continue;
        if (branchMemberUids.has(c.referredUid) || branchMemberUids.has(c.referrerUid)) {
          if (branchMemberUids.has(c.referredUid)) {
            if (c.paymentRequestId && Number(c.subscriptionAmount) > 0 && !subSeen.has(c.paymentRequestId)) {
              subSeen.set(c.paymentRequestId, Number(c.subscriptionAmount) || 0);
            }
            branchCommTotal += Number(c.commissionAmount) || 0;
            if (isBuyerReferralReward(c)) {
              buyerBonusesInBranch += Number(c.commissionAmount) || 0;
            }
          }
        }
      }

      let subscriptionRevenueInBranch = 0;
      for (const amt of subSeen.values()) subscriptionRevenueInBranch += amt;
      subscriptionRevenueInBranch = Math.round(subscriptionRevenueInBranch * 100) / 100;
      buyerBonusesInBranch = Math.round(buyerBonusesInBranch * 100) / 100;
      const netAdminEarningsInBranch = Math.max(
        0,
        Math.round((subscriptionRevenueInBranch - branchCommTotal) * 100) / 100
      );

      return {
        rootProfile,
        summary,
        buyerBonusesInBranch,
        subscriptionRevenueInBranch,
        netAdminEarningsInBranch,
      };
    })
    .filter((rt) => rt.summary.totalMembers > 0 || rt.summary.totalCommissionEarned > 0)
    .sort(
      (a, b) =>
        b.subscriptionRevenueInBranch - a.subscriptionRevenueInBranch ||
        b.summary.totalMembers - a.summary.totalMembers ||
        b.summary.totalCommissionEarned - a.summary.totalCommissionEarned
    );

  // Global deduplicated totals across ALL referral activity
  const globalSubSeen = new Map<string, number>();
  let level1Total = 0;
  let level2Total = 0;
  let level3Total = 0;
  let buyerBonusTotal = 0;

  for (const c of referralCommissions || []) {
    if (!c) continue;
    const amt = Number(c.commissionAmount) || 0;
    if (c.paymentRequestId && Number(c.subscriptionAmount) > 0 && !globalSubSeen.has(c.paymentRequestId)) {
      globalSubSeen.set(c.paymentRequestId, Number(c.subscriptionAmount) || 0);
    }
    if (isBuyerReferralReward(c)) {
      buyerBonusTotal += amt;
    } else if (c.referralLevel === 2) {
      level2Total += amt;
    } else if (c.referralLevel === 3) {
      level3Total += amt;
    } else {
      level1Total += amt;
    }
  }

  let totalReferredSubscriptionRevenue = 0;
  for (const amt of globalSubSeen.values()) totalReferredSubscriptionRevenue += amt;
  totalReferredSubscriptionRevenue = Math.round(totalReferredSubscriptionRevenue * 100) / 100;
  const totalCommissionsDistributed =
    Math.round((level1Total + level2Total + level3Total + buyerBonusTotal) * 100) / 100;
  const netPlatformEarningsFromReferrals = Math.max(
    0,
    Math.round((totalReferredSubscriptionRevenue - totalCommissionsDistributed) * 100) / 100
  );

  const referredMembers = nonAdminProfiles.filter((p) => Boolean(p.referredByUid));
  const activeReferredSubscribers = referredMembers.filter(
    (p) => p.subscriptionStatus === 'active'
  ).length;

  return {
    rootTrees,
    totalReferredSubscriptionRevenue,
    totalCommissionsDistributed,
    level1Total: Math.round(level1Total * 100) / 100,
    level2Total: Math.round(level2Total * 100) / 100,
    level3Total: Math.round(level3Total * 100) / 100,
    buyerBonusTotal: Math.round(buyerBonusTotal * 100) / 100,
    netPlatformEarningsFromReferrals,
    totalReferredMembers: referredMembers.length,
    activeReferredSubscribers,
    totalReferrerRoots: rootTrees.length,
  };
}

export interface ResolvedKycDocAsset {
  id: string;
  label: string;
  side: 'Front' | 'Back' | 'Document' | 'Selfie';
  docType: string;
  maskedNumber?: string;
  url: string;
  fileId?: string;
  note?: string;
  isPrimary?: boolean;
}

/**
 * Collects every single KYC document image belonging to a user (primary Aadhaar front/back,
 * all multi-document KYC entries like PAN/GST/Trade License/Passport, and Drive KYC_Private files)
 * so Admins always see 100% of a member's uploaded verification documents.
 */
export function collectUserKycDocuments(
  user: PrivateUser,
  driveFiles: DriveStoredFile[] = [],
  resolveDriveUrl: (fileId: string) => string
): ResolvedKycDocAsset[] {
  const out: ResolvedKycDocAsset[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: ResolvedKycDocAsset) => {
    const url = String(item.url || '').trim();
    if (!url) return;
    const key = item.fileId ? `fid:${item.fileId}` : `url:${url.slice(0, 120)}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ ...item, url });
  };

  const primaryType = (user.idType && user.idType !== 'none' ? user.idType : 'aadhaar').toUpperCase();
  const primaryMasked = user.aadhaarMasked || (user.idLastFour ? `XXXX-${user.idLastFour}` : undefined);

  const primaryFront =
    user.aadhaarFrontUrl || (user.aadhaarFrontFileId ? resolveDriveUrl(user.aadhaarFrontFileId) : '');
  if (primaryFront) {
    pushUnique({
      id: `${user.uid}_primary_front`,
      label: `${primaryType} Front`,
      side: 'Front',
      docType: primaryType,
      maskedNumber: primaryMasked,
      url: primaryFront,
      fileId: user.aadhaarFrontFileId,
      isPrimary: true,
    });
  }

  const primaryBack =
    user.aadhaarBackUrl || (user.aadhaarBackFileId ? resolveDriveUrl(user.aadhaarBackFileId) : '');
  if (primaryBack) {
    pushUnique({
      id: `${user.uid}_primary_back`,
      label: `${primaryType} Back`,
      side: 'Back',
      docType: primaryType,
      maskedNumber: primaryMasked,
      url: primaryBack,
      fileId: user.aadhaarBackFileId,
      isPrimary: true,
    });
  }

  for (const doc of user.kycDocuments || []) {
    if (!doc) continue;
    const dType = doc.customLabel
      ? doc.customLabel.trim().toUpperCase()
      : String(doc.docType || 'ID').toUpperCase().replace(/_/g, ' ');
    const dFront = doc.frontUrl || (doc.frontFileId ? resolveDriveUrl(doc.frontFileId) : '');
    const dBack = doc.backUrl || (doc.backFileId ? resolveDriveUrl(doc.backFileId) : '');
    if (dFront) {
      pushUnique({
        id: `${doc.id}_front`,
        label: `${dType} Front`,
        side: 'Front',
        docType: dType,
        maskedNumber: doc.docNumberMasked || (doc.idLastFour ? `XXXX-${doc.idLastFour}` : undefined),
        url: dFront,
        fileId: doc.frontFileId,
        note: doc.note,
        isPrimary: doc.isPrimary,
      });
    }
    if (dBack) {
      pushUnique({
        id: `${doc.id}_back`,
        label: `${dType} Back`,
        side: 'Back',
        docType: dType,
        maskedNumber: doc.docNumberMasked || (doc.idLastFour ? `XXXX-${doc.idLastFour}` : undefined),
        url: dBack,
        fileId: doc.backFileId,
        note: doc.note,
        isPrimary: doc.isPrimary,
      });
    }
  }

  // Also include any Drive KYC_Private files owned by this user
  for (const f of driveFiles || []) {
    if (!f || f.category !== 'kyc_document' || f.ownerUid !== user.uid) continue;
    const fUrl = f.thumbnailLink || (f.id ? resolveDriveUrl(f.id) : '') || f.webViewLink || '';
    if (fUrl) {
      pushUnique({
        id: `drive_${f.id}`,
        label: f.name || 'KYC Document',
        side: 'Document',
        docType: 'KYC DRIVE',
        url: fUrl,
        fileId: f.id,
        note: f.description,
      });
    }
  }

  return out;
}

export interface ProfileCoreLockState {
  isAdmin: boolean;
  /** Explicit admin/system lock flag stored in user extra JSON (true = locked, false = unlocked by admin, undefined = legacy/initial) */
  explicitLock?: boolean;
  isLegalNameLocked: boolean;
  isContactLocked: boolean;
  isLocationLocked: boolean;
  /** True if any of the 3 core fields is locked */
  isAnyLocked: boolean;
  /** True if all 3 core fields are locked together */
  isFullyLocked: boolean;
  /** True when Admin explicitly unlocked the 3 core fields for editing */
  unlockedByAdmin: boolean;
  lockUpdatedAt?: string;
  lockUpdatedBy?: string;
}

/**
 * Resolves the combined lock state for a member's 3 protected identity fields:
 * 1. Legal Full Name (`displayName`)
 * 2. Contact (`phone`)
 * 3. Location (`city` + `fullAddress`)
 *
 * Rules:
 * - Platform Admins are never locked out of their own profile.
 * - Explicit `extra.profileCoreLocked === false` (Admin Unlock) unlocks all 3 fields together.
 * - Explicit `extra.profileCoreLocked === true` (after save or Admin Lock) locks all 3 fields together.
 * - Legacy/first-time (`undefined`): any field already filled is locked, blank fields can be entered once,
 *   and saving the profile automatically locks all 3 together (`profileCoreLocked: true`).
 */
export function resolveProfileCoreLockState(
  publicProfile?: Pick<PublicProfile, 'displayName' | 'city' | 'isAdmin' | 'isPrimeAdmin' | 'extra'> | null,
  privateUser?: Pick<PrivateUser, 'phone' | 'fullAddress' | 'isAdmin' | 'isPrimeAdmin' | 'extra'> | null
): ProfileCoreLockState {
  const isAdmin = Boolean(
    publicProfile?.isAdmin ||
      publicProfile?.isPrimeAdmin ||
      privateUser?.isAdmin ||
      privateUser?.isPrimeAdmin
  );
  const mergedExtra: Record<string, unknown> = {
    ...(publicProfile?.extra || {}),
    ...(privateUser?.extra || {}),
  };
  const lockUpdatedAt =
    typeof mergedExtra.profileCoreLockUpdatedAt === 'string'
      ? mergedExtra.profileCoreLockUpdatedAt
      : typeof mergedExtra.profileCoreLockedAt === 'string'
      ? mergedExtra.profileCoreLockedAt
      : undefined;
  const lockUpdatedBy =
    typeof mergedExtra.profileCoreLockUpdatedBy === 'string'
      ? mergedExtra.profileCoreLockUpdatedBy
      : undefined;

  if (isAdmin) {
    return {
      isAdmin: true,
      explicitLock: false,
      isLegalNameLocked: false,
      isContactLocked: false,
      isLocationLocked: false,
      isAnyLocked: false,
      isFullyLocked: false,
      unlockedByAdmin: false,
      lockUpdatedAt,
      lockUpdatedBy,
    };
  }

  const explicitLock =
    typeof mergedExtra.profileCoreLocked === 'boolean'
      ? mergedExtra.profileCoreLocked
      : undefined;

  if (explicitLock === false) {
    return {
      isAdmin: false,
      explicitLock: false,
      isLegalNameLocked: false,
      isContactLocked: false,
      isLocationLocked: false,
      isAnyLocked: false,
      isFullyLocked: false,
      unlockedByAdmin: true,
      lockUpdatedAt,
      lockUpdatedBy,
    };
  }

  if (explicitLock === true) {
    return {
      isAdmin: false,
      explicitLock: true,
      isLegalNameLocked: true,
      isContactLocked: true,
      isLocationLocked: true,
      isAnyLocked: true,
      isFullyLocked: true,
      unlockedByAdmin: false,
      lockUpdatedAt,
      lockUpdatedBy,
    };
  }

  // Legacy / initial state before explicit flag is written
  const hasLegalName = Boolean((publicProfile?.displayName || '').trim());
  const rawPhoneDigits = String(privateUser?.phone || '').replace(/\D/g, '');
  const hasContact = rawPhoneDigits.length >= 10;
  const hasLocation = Boolean((privateUser?.fullAddress || '').trim());

  const isLegalNameLocked = hasLegalName;
  const isContactLocked = hasContact;
  const isLocationLocked = hasLocation;

  return {
    isAdmin: false,
    explicitLock: undefined,
    isLegalNameLocked,
    isContactLocked,
    isLocationLocked,
    isAnyLocked: isLegalNameLocked || isContactLocked || isLocationLocked,
    isFullyLocked: isLegalNameLocked && isContactLocked && isLocationLocked,
    unlockedByAdmin: false,
    lockUpdatedAt,
    lockUpdatedBy,
  };
}

