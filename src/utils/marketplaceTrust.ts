import type { Application, Job, JobPhotoExpiryItem, PublicProfile, Review } from '../types';
import { formatDistance, formatJobWage, type Coordinates, haversineKm } from './geo';

export const JOB_PHOTO_RETENTION_DAYS = 7;
export const JOB_PHOTO_RETENTION_MS = JOB_PHOTO_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export type TrustTierId = 'verified_pro' | 'verified_member' | 'trusted_starter' | 'new_member';

export interface TrustTierInfo {
  id: TrustTierId;
  label: string;
  shortLabel: string;
  toneClass: string;
  isVerified: boolean;
}

export interface JobMatchBreakdown {
  isVerifiedEmployer: boolean;
  matchedSkills: string[];
  totalJobSkills: number;
  distanceKm: number | null;
  escrowFunded: boolean;
  /** Concrete human-readable highlight reasons (zero opaque/fake scores) */
  highlights: string[];
  /** Transparent fit label derived strictly from verifiable facts */
  fitLabel: 'Strong Match' | 'Good Fit' | 'Verified Listing' | null;
}

export interface QuickApplyPreset {
  id: string;
  label: string;
  eta: string;
  note: string;
}

export const QUICK_APPLY_PRESETS: QuickApplyPreset[] = [
  {
    id: 'immediate',
    label: 'Available immediately',
    eta: 'Within 15 mins',
    note: 'Available right now and can start immediately.',
  },
  {
    id: 'reach_20',
    label: 'Can reach in 20 mins',
    eta: 'Within 20 mins',
    note: 'I am nearby and can reach the work location in 20 minutes.',
  },
  {
    id: 'experienced',
    label: 'Experienced in this work',
    eta: 'Within 30 mins',
    note: 'Experienced in this type of work with reliable track record.',
  },
  {
    id: 'own_tools',
    label: 'Bringing own tools',
    eta: 'Within 30 mins',
    note: 'Ready for the shift and bringing my own basic tools/gear.',
  },
];

/**
 * Computes a transparent, verifiable Trust Tier from real KYC status,
 * completed jobs, and review history — never arbitrary hallucinated numbers.
 */
export function computeTrustTier(params: {
  verificationStatus?: string | null;
  isVerified?: boolean;
  completedJobs?: number;
  ratingAvg?: number;
  ratingCount?: number;
}): TrustTierInfo {
  const isVerified =
    params.isVerified === true || params.verificationStatus === 'verified';
  const completed = params.completedJobs ?? 0;
  const ratingAvg = params.ratingAvg ?? 0;
  const ratingCount = params.ratingCount ?? 0;

  if (isVerified && (completed >= 3 || (ratingCount >= 2 && ratingAvg >= 4.2))) {
    return {
      id: 'verified_pro',
      label: 'Verified Pro',
      shortLabel: 'Verified Pro',
      toneClass: 'text-blue-700 dark:text-blue-300',
      isVerified: true,
    };
  }
  if (isVerified) {
    return {
      id: 'verified_member',
      label: 'KYC Verified',
      shortLabel: 'Verified',
      toneClass: 'text-blue-700 dark:text-blue-400',
      isVerified: true,
    };
  }
  if (completed >= 1 || ratingCount >= 1) {
    return {
      id: 'trusted_starter',
      label: 'Active Member',
      shortLabel: 'Active',
      toneClass: 'text-slate-700 dark:text-slate-300',
      isVerified: false,
    };
  }
  return {
    id: 'new_member',
    label: 'New Member',
    shortLabel: 'New',
    toneClass: 'text-slate-500 dark:text-slate-400',
    isVerified: false,
  };
}

/**
 * Always ranks KYC-verified employers' jobs first, preserving the user's
 * selected secondary sort order (nearest / highest_pay / newest) within each tier.
 */
export function sortJobsWithVerifiedPriority<T extends { job: Job; distanceKm: number | null }>(
  items: T[],
  sortBy: 'nearest' | 'highest_pay' | 'newest'
): T[] {
  return [...items].sort((a, b) => {
    const aVer = a.job.employerVerified ? 1 : 0;
    const bVer = b.job.employerVerified ? 1 : 0;
    if (bVer !== aVer) return bVer - aVer;

    if (sortBy === 'highest_pay') {
      const bPay = b.job.wage_range?.max || b.job.payAmount;
      const aPay = a.job.wage_range?.max || a.job.payAmount;
      if (bPay !== aPay) return bPay - aPay;
    } else if (sortBy === 'newest') {
      const diff = Date.parse(b.job.createdAt || '') - Date.parse(a.job.createdAt || '');
      if (diff !== 0) return diff;
    } else if (a.distanceKm !== null && b.distanceKm !== null && a.distanceKm !== b.distanceKm) {
      return a.distanceKm - b.distanceKm;
    }

    const bPay = b.job.wage_range?.max || b.job.payAmount;
    const aPay = a.job.wage_range?.max || a.job.payAmount;
    return bPay - aPay;
  });
}

/**
 * Always ranks Employer's Pinned/Starred workers first, followed by KYC-verified workers,
 * with accepted/completed statuses surfaced cleanly and rating/completed count as tie-breakers.
 */
export function sortApplicationsWithVerifiedPriority(
  apps: Application[],
  profiles: PublicProfile[],
  reviews: Review[],
  pinnedWorkerIds?: ReadonlySet<string>
): Application[] {
  const profileMap = new Map(profiles.map((p) => [p.uid, p]));

  const getWorkerMeta = (app: Application) => {
    const prof = profileMap.get(app.workerId);
    const pinned = pinnedWorkerIds ? pinnedWorkerIds.has(app.workerId) : false;
    const verified = app.workerVerified || prof?.verificationStatus === 'verified';
    const workerRevs = reviews.filter((r) => r.targetUid === app.workerId);
    const avgRating =
      workerRevs.length > 0
        ? workerRevs.reduce((s, r) => s + r.rating, 0) / workerRevs.length
        : prof?.ratingAvg || 0;
    const completed = prof?.completedJobs || 0;
    return { pinned, verified, avgRating, completed };
  };

  const statusRank: Record<string, number> = {
    accepted: 3,
    completed: 3,
    pending: 2,
    rejected: 1,
    withdrawn: 0,
  };

  return [...apps].sort((a, b) => {
    const srDiff = (statusRank[b.status] ?? 1) - (statusRank[a.status] ?? 1);
    if (srDiff !== 0) return srDiff;

    const ma = getWorkerMeta(a);
    const mb = getWorkerMeta(b);
    if (Number(mb.pinned) !== Number(ma.pinned)) {
      return Number(mb.pinned) - Number(ma.pinned);
    }
    if (Number(mb.verified) !== Number(ma.verified)) {
      return Number(mb.verified) - Number(ma.verified);
    }
    if (mb.avgRating !== ma.avgRating) return mb.avgRating - ma.avgRating;
    if (mb.completed !== ma.completed) return mb.completed - ma.completed;
    return Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '');
  });
}

/**
 * Always ranks Employer's Pinned/Starred workers first, followed by KYC-verified members in Local Network,
 * boosting Available-for-Work members and higher-rated/experienced profiles within each tier.
 */
export function sortProfilesWithVerifiedPriority(
  profiles: PublicProfile[],
  reviews: Review[],
  jobs: Job[],
  pinnedWorkerIds?: ReadonlySet<string>
): PublicProfile[] {
  const scoreMeta = (p: PublicProfile) => {
    const isPinned = pinnedWorkerIds && pinnedWorkerIds.has(p.uid) ? 1 : 0;
    const isVerified = p.verificationStatus === 'verified' ? 1 : 0;
    const isAvailable = p.availableForWork ? 1 : 0;
    const revs = reviews.filter((r) => r.targetUid === p.uid);
    const avg =
      revs.length > 0
        ? revs.reduce((s, r) => s + r.rating, 0) / revs.length
        : p.ratingAvg || 0;
    const activity =
      jobs.filter((j) => j.assignedWorkerId === p.uid && j.status === 'completed').length +
      jobs.filter((j) => j.employerId === p.uid).length;
    return { isPinned, isVerified, isAvailable, avg, activity };
  };

  return [...profiles].sort((a, b) => {
    const ma = scoreMeta(a);
    const mb = scoreMeta(b);
    if (mb.isPinned !== ma.isPinned) return mb.isPinned - ma.isPinned;
    if (mb.isVerified !== ma.isVerified) return mb.isVerified - ma.isVerified;
    if (mb.isAvailable !== ma.isAvailable) return mb.isAvailable - ma.isAvailable;
    if (mb.avg !== ma.avg) return mb.avg - ma.avg;
    if (mb.activity !== ma.activity) return mb.activity - ma.activity;
    return a.displayName.localeCompare(b.displayName);
  });
}

/**
 * Computes 7-day post-completion retention schedule for completed jobs that still have work photos.
 */
export function computeCompletedJobPhotoExpiries(jobs: Job[], nowMs = Date.now()): JobPhotoExpiryItem[] {
  const items: JobPhotoExpiryItem[] = [];
  for (const job of jobs) {
    if (job.status !== 'completed') continue;
    const photos = job.workPhotos || [];
    if (photos.length === 0) continue;

    const completedIso = job.completedAt || job.updatedAt || job.createdAt || new Date(nowMs).toISOString();
    const completedMs = Date.parse(completedIso);
    if (Number.isNaN(completedMs)) continue;

    const expiresMs = completedMs + JOB_PHOTO_RETENTION_MS;
    const msRemaining = Math.max(0, expiresMs - nowMs);
    const isExpired = expiresMs <= nowMs;

    let countdownLabel = 'Ready for cleanup';
    if (!isExpired) {
      const totalHours = Math.ceil(msRemaining / (60 * 60 * 1000));
      const days = Math.floor(totalHours / 24);
      const hours = totalHours % 24;
      countdownLabel = days > 0 ? `Deletes in ${days}d ${hours}h` : `Deletes in ${hours}h`;
    }

    const driveFileIds = photos
      .map((p) => {
        if (p.driveFileId) return p.driveFileId;
        const m = String(p.url || '').match(/[?&]id=([a-zA-Z0-9_-]+)/);
        return m ? m[1] : '';
      })
      .filter(Boolean);

    items.push({
      jobId: job.id,
      jobTitle: job.title,
      shopName: job.shopName,
      completedAt: completedIso,
      expiresAt: new Date(expiresMs).toISOString(),
      photoCount: photos.length,
      driveFileIds,
      isExpired,
      msRemaining,
      countdownLabel,
    });
  }

  return items.sort((a, b) => a.msRemaining - b.msRemaining);
}

/**
 * Computes transparent, verifiable match details between the signed-in worker's
 * profile/location and a job listing.
 */
export function computeJobMatch(params: {
  job: Job;
  workerProfile: PublicProfile | null;
  userCoords: Coordinates | null;
}): JobMatchBreakdown {
  const { job, workerProfile, userCoords } = params;
  const jobSkills = (job.skills || []).map((s) => s.trim()).filter(Boolean);
  const workerSkills = (workerProfile?.skills || []).map((s) => s.trim().toLowerCase()).filter(Boolean);

  const matchedSkills = jobSkills.filter((js) => {
    const low = js.toLowerCase();
    return workerSkills.some((ws) => ws === low || ws.includes(low) || low.includes(ws));
  });

  const distanceKm = userCoords
    ? haversineKm(userCoords, { lat: job.lat, lng: job.lng })
    : null;

  const highlights: string[] = [];
  if (job.employerVerified) highlights.push('Verified Employer');
  if (matchedSkills.length > 0) {
    highlights.push(
      jobSkills.length > 0
        ? `${matchedSkills.length}/${jobSkills.length} skills match`
        : `${matchedSkills.length} skill match`
    );
  }
  if (distanceKm !== null && distanceKm <= 10) {
    highlights.push(`${formatDistance(distanceKm)} away`);
  }
  if (job.escrowStatus === 'funded') {
    highlights.push('Escrow funded');
  }

  let fitLabel: JobMatchBreakdown['fitLabel'] = null;
  const strongSignals =
    (job.employerVerified ? 1 : 0) +
    (matchedSkills.length > 0 ? 1 : 0) +
    (distanceKm !== null && distanceKm <= 5 ? 1 : 0) +
    (job.escrowStatus === 'funded' ? 1 : 0);

  if (strongSignals >= 3 || (matchedSkills.length >= 2 && job.employerVerified)) {
    fitLabel = 'Strong Match';
  } else if (strongSignals >= 2 || matchedSkills.length >= 1) {
    fitLabel = 'Good Fit';
  } else if (job.employerVerified) {
    fitLabel = 'Verified Listing';
  }

  return {
    isVerifiedEmployer: Boolean(job.employerVerified),
    matchedSkills,
    totalJobSkills: jobSkills.length,
    distanceKm,
    escrowFunded: job.escrowStatus === 'funded',
    highlights,
    fitLabel,
  };
}

function generateRandomDigits(len: number): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(len);
    crypto.getRandomValues(buf);
    let out = '';
    for (let i = 0; i < len; i += 1) {
      out += String(buf[i] % 10);
    }
    return out;
  }
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += String(Math.floor(Math.random() * 10));
  }
  return out;
}

function generateRandomNonce(len = 6): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(len);
    crypto.getRandomValues(buf);
    let out = '';
    for (let i = 0; i < len; i += 1) {
      out += alphabet[buf[i] % alphabet.length];
    }
    return out;
  }
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

function fnv1aHash(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

/**
 * Generates a fresh random 4-digit numeric PIN (1000..9999).
 */
export function generateShiftCheckInPin(excludePin?: string): string {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const raw = generateRandomDigits(4);
    const num = 1000 + (parseInt(raw, 10) % 9000);
    const pin = String(num);
    if (pin !== excludePin) return pin;
  }
  return String(1000 + Math.floor(Math.random() * 9000));
}

/**
 * Generates a brand-new, cryptographically unique pair of two-way verification passes
 * (Worker Arrival Check-In Pass + Employer Completion/Payout Pass) for a specific job hire.
 * Every job engagement gets completely distinct PINs and signed QR tokens.
 */
export function generateUniqueJobPasses(params: {
  jobId: string;
  employerId: string;
  workerId: string;
}): {
  checkInPin: string;
  checkInToken: string;
  payoutPin: string;
  payoutToken: string;
} {
  const checkInPin = generateShiftCheckInPin();
  const payoutPin = generateShiftCheckInPin(checkInPin);
  const checkInNonce = generateRandomNonce(6);
  const payoutNonce = generateRandomNonce(6);
  const checkInToken = `RM1|CHK|${params.jobId}|${params.workerId}|${checkInPin}|${checkInNonce}`;
  const payoutToken = `RM1|PAY|${params.jobId}|${params.employerId}|${payoutPin}|${payoutNonce}`;
  return { checkInPin, checkInToken, payoutPin, payoutToken };
}

/**
 * Builds a deterministic 4-digit Shift Check-In PIN for an approved job if one wasn't
 * already stored on the backend, ensuring legacy assigned jobs still have a stable unique PIN.
 */
export function resolveShiftCheckInPin(job: Pick<Job, 'id' | 'assignedWorkerId' | 'checkInPin'>): string {
  if (job.checkInPin && /^\d{4}$/.test(job.checkInPin)) {
    return job.checkInPin;
  }
  const num = 1000 + (fnv1aHash(`${job.id}:${job.assignedWorkerId || 'worker'}:rm-chk-pin`) % 9000);
  return String(num);
}

/**
 * Resolves the Employer's unique 4-digit Completion/Payout PIN for a job (guaranteed different from checkInPin).
 */
export function resolveEmployerPayoutPin(
  job: Pick<Job, 'id' | 'employerId' | 'assignedWorkerId' | 'checkInPin' | 'payoutPin'>
): string {
  if (job.payoutPin && /^\d{4}$/.test(job.payoutPin)) {
    return job.payoutPin;
  }
  const chk = resolveShiftCheckInPin(job);
  let num = 1000 + (fnv1aHash(`${job.id}:${job.employerId}:${job.assignedWorkerId || 'w'}:rm-pay-pin`) % 9000);
  if (String(num) === chk) {
    num = num >= 9999 ? 1001 : num + 1;
  }
  return String(num);
}

/**
 * Resolves full Two-Way Job Pass credentials (both Worker Arrival Pass & Employer Payout Pass).
 */
export function resolveTwoWayJobPasses(
  job: Pick<
    Job,
    'id' | 'employerId' | 'assignedWorkerId' | 'checkInPin' | 'checkInToken' | 'payoutPin' | 'payoutToken'
  >
): {
  checkInPin: string;
  checkInToken: string;
  payoutPin: string;
  payoutToken: string;
} {
  const checkInPin = resolveShiftCheckInPin(job);
  const payoutPin = resolveEmployerPayoutPin(job);
  const workerId = job.assignedWorkerId || 'worker';
  const chkNonce = fnv1aHash(`${job.id}:${workerId}:chk`).toString(36).toUpperCase().slice(0, 6).padEnd(6, 'X');
  const payNonce = fnv1aHash(`${job.id}:${job.employerId}:pay`).toString(36).toUpperCase().slice(0, 6).padEnd(6, 'Y');

  const checkInToken =
    job.checkInToken && job.checkInToken.startsWith('RM1|CHK|')
      ? job.checkInToken
      : `RM1|CHK|${job.id}|${workerId}|${checkInPin}|${chkNonce}`;

  const payoutToken =
    job.payoutToken && job.payoutToken.startsWith('RM1|PAY|')
      ? job.payoutToken
      : `RM1|PAY|${job.id}|${job.employerId}|${payoutPin}|${payNonce}`;

  return { checkInPin, checkInToken, payoutPin, payoutToken };
}

/**
 * Strictly validates a scanned QR payload against the exact expected job, participant, phase, and PIN.
 */
export function validateScannedJobQr(
  rawPayload: string,
  expected: { job: Job; phase: 'CHK' | 'PAY' }
): { valid: true; pin: string; nonce: string } | { valid: false; error: string } {
  const text = String(rawPayload || '').trim();
  const parts = text.split('|');
  if (parts.length !== 6 || parts[0] !== 'RM1') {
    return {
      valid: false,
      error: 'Invalid QR code. Please scan an official Work Workers Job Verification QR.',
    };
  }
  const [, phase, scannedJobId, scannedParticipantId, scannedPin, nonce] = parts;
  if (phase !== expected.phase) {
    return {
      valid: false,
      error:
        expected.phase === 'CHK'
          ? 'Wrong QR type! Please scan the Worker Arrival Check-In QR.'
          : 'Wrong QR type! Please scan the Employer Completion & Payout QR.',
    };
  }
  if (scannedJobId !== expected.job.id) {
    return {
      valid: false,
      error: 'Job mismatch! This QR belongs to a different job and cannot be reused here.',
    };
  }
  const passes = resolveTwoWayJobPasses(expected.job);
  const expectedParticipantId =
    expected.phase === 'CHK' ? expected.job.assignedWorkerId || 'worker' : expected.job.employerId;
  if (scannedParticipantId !== expectedParticipantId) {
    return {
      valid: false,
      error:
        expected.phase === 'CHK'
          ? 'Identity mismatch! This QR does not match the hired worker for this job.'
          : 'Identity mismatch! This QR does not match the employer who posted this job.',
    };
  }
  const expectedPin = expected.phase === 'CHK' ? passes.checkInPin : passes.payoutPin;
  if (scannedPin !== expectedPin) {
    return {
      valid: false,
      error: 'Security code mismatch! Ask for the latest QR pass shown inside My Work.',
    };
  }
  return { valid: true, pin: scannedPin, nonce };
}

/**
 * Resolves the active App Share URL (Admin Sheet-configured APP_SHARE_URL first, then live app origin).
 */
export function resolveEffectiveAppShareUrl(adminConfiguredUrl?: string | null): string {
  const cleaned = String(adminConfiguredUrl || '').trim();
  if (/^https?:\/\//i.test(cleaned)) {
    return cleaned;
  }
  if (typeof window !== 'undefined') {
    return `${window.location.origin}${window.location.pathname}`;
  }
  return '';
}

function buildJobDeepLink(baseUrl: string, jobId: string): string {
  if (!baseUrl) return '';
  try {
    const parsed = new URL(baseUrl);
    // For Play Store / WhatsApp / custom short links that shouldn't get query params mutated unnecessarily, keep clean URL if play.google.com
    if (parsed.hostname.includes('play.google.com') || parsed.hostname.includes('wa.me')) {
      return baseUrl;
    }
    parsed.searchParams.set('job', jobId);
    return parsed.toString();
  } catch {
    return baseUrl;
  }
}

const CATEGORY_EMOJI_LABEL: Record<string, string> = {
  shops: '🛍️ Shops & Retail',
  delivery: '🛵 Delivery & Logistics',
  cleaning: '🧹 Cleaning & Housekeeping',
  trades: '🔧 Skilled Trades',
  office: '💼 Office & Company',
};

/**
 * Builds a professional, structured Bilingual (Hinglish + English) WhatsApp job share message
 * with crisp emojis, systematic job details, and the Admin-configured App Share Link.
 */
export function buildJobSharePayload(
  job: Job,
  adminAppShareUrl?: string | null
): {
  shareText: string;
  deepLink: string;
  whatsappUrl: string;
} {
  const baseAppUrl = resolveEffectiveAppShareUrl(adminAppShareUrl);
  const deepLink = buildJobDeepLink(baseAppUrl, job.id);
  const wage = formatJobWage(job).full;
  const verifiedLine = job.employerVerified ? '✅ *Verified Employer (Priority Job)*' : '📌 *Local Job Opening*';
  const catLabel = CATEGORY_EMOJI_LABEL[job.category] || '💼 Local Work';
  const locationParts = [job.address, job.landmark ? `Near ${job.landmark}` : '', job.city]
    .map((s) => (s || '').trim())
    .filter(Boolean);
  const skillsLine =
    job.skills && job.skills.length > 0 ? `🛠️ *Skills:* ${job.skills.slice(0, 5).join(', ')}` : '';
  const paymentSafety =
    job.escrowStatus === 'funded'
      ? '🛡️ *Payment Safety:* Escrow Funded (Surakshit Bhugtan ✅)'
      : '💵 *Payment Mode:* Direct Employer Payment';

  const lines = [
    '🏢 *WORK WORKERS (BETUL) — NEW JOB ALERT* 🇮🇳',
    '━━━━━━━━━━━━━━━━━━━━',
    verifiedLine,
    '',
    `💼 *Kaam / Role:* ${job.title}`,
    `🏪 *Shop / Company:* ${job.shopName}`,
    `📂 *Category:* ${catLabel}`,
    `💰 *Vetán / Pay:* ${wage}`,
    `🕒 *Shift Time:* ${job.shiftTime}`,
    `👥 *Vacancy:* ${job.workersNeeded} ${job.workersNeeded === 1 ? 'Worker' : 'Workers'} Needed`,
    `📍 *Location:* ${locationParts.join(', ')}`,
    skillsLine,
    paymentSafety,
    '',
    '━━━━━━━━━━━━━━━━━━━━',
    deepLink
      ? `📲 *Apply Karne Ke Liye Link Kholen / Tap to Apply:*\n👉 ${deepLink}`
      : '📲 *Work Workers App kholen aur turant apply karein!*',
    '',
    '✨ _Work Workers (Betul, MP) — Bharosemand Kaam, Seedha Aapke Paas_',
  ].filter((line) => line !== undefined && line !== null);

  // Remove consecutive empty lines caused by optional omitted fields
  const cleanLines = lines.filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''));
  const shareText = cleanLines.join('\n').trim();
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  return { shareText, deepLink, whatsappUrl };
}

/**
 * Builds a structured Bilingual (Hinglish + English) WhatsApp message to share the Betul Rojgar App itself.
 */
export function buildAppSharePayload(
  adminAppShareUrl?: string | null,
  referralCode?: string | null,
  commissionPercent?: number
): {
  shareText: string;
  appUrl: string;
  whatsappUrl: string;
} {
  const baseUrl = resolveEffectiveAppShareUrl(adminAppShareUrl);
  const cleanCode = String(referralCode || '').trim().toUpperCase();
  let appUrl = baseUrl;
  if (baseUrl && cleanCode) {
    try {
      const parsed = new URL(baseUrl);
      if (!parsed.hostname.includes('play.google.com') && !parsed.hostname.includes('wa.me')) {
        parsed.searchParams.set('ref', cleanCode);
        appUrl = parsed.toString();
      }
    } catch {
      appUrl = baseUrl;
    }
  }
  const referralLine = cleanCode
    ? `🎁 *My Referral Code:* \`${cleanCode}\` _(Registration mein auto-fill ho jayega${commissionPercent ? ` · ${commissionPercent}% Referral Program` : ''})_`
    : '';
  const lines = [
    '🇮🇳 *WORK WORKERS — Betul Jobs & Skilled Workers* 💼',
    '━━━━━━━━━━━━━━━━━━━━',
    '🔍 *Betul, Madhya Pradesh* mein *Verified Jobs & Skilled Workers* dhundhein — seedha mobile par!',
    '',
    '✅ *KYC Verified* Workers & Shop Owners priority par',
    '📍 *Live Map & Near Me* se Betul ke najdeeki kaam dekhein',
    '📄 *Digital Resume & Verified Marksheets* ek tap mein share karein',
    '🛡️ *Escrow Wallet* ke saath surakshit bhugtan',
    referralLine,
    '',
    '━━━━━━━━━━━━━━━━━━━━',
    appUrl
      ? `📲 *App Kholen / Join Karein (Tap to Open):*\n👉 ${appUrl}`
      : '📲 *Aaj hi Work Workers par apna free account banayein!*',
    '',
    '✨ _Work Workers · Developed by Circuit Developer Studio (Bhupendra Parte)_',
  ].filter((line, idx, arr) => line !== '' || arr[idx - 1] !== '');
  const shareText = lines.join('\n').trim();
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  return { shareText, appUrl, whatsappUrl };
}
