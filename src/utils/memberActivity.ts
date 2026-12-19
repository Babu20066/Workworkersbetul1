import { ASSETS, type PrivateUser, type PublicProfile } from '../types';

export const INACTIVITY_DEMOTE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export type MemberActivityTone = 'active_green' | 'away_amber' | 'inactive_slate';

export interface MemberActivitySummary {
  effectiveAvailable: boolean;
  inactiveOverWeek: boolean;
  inactiveDays: number | null;
  lastActiveAt: string | null;
  statusTone: MemberActivityTone;
  statusLabel: string;
}

function pickLatestValidTimestamp(candidates: Array<string | undefined | null>): string | null {
  let bestIso: string | null = null;
  let bestMs = -Infinity;
  for (const raw of candidates) {
    if (!raw || typeof raw !== 'string') continue;
    const ms = Date.parse(raw);
    if (Number.isNaN(ms) || ms <= 0) continue;
    if (ms > bestMs) {
      bestMs = ms;
      bestIso = raw;
    }
  }
  return bestIso;
}

export function evaluateMemberActivity(
  profile?: Partial<PublicProfile> | null,
  nowMs = Date.now()
): MemberActivitySummary {
  const lastActiveAt = pickLatestValidTimestamp([
    profile?.lastWorkAt,
    profile?.lastLoginAt,
    profile?.updatedAt,
    profile?.createdAt,
  ]);

  let inactiveDays: number | null = null;
  if (lastActiveAt) {
    const parsed = Date.parse(lastActiveAt);
    if (!Number.isNaN(parsed)) {
      inactiveDays = Math.max(0, Math.floor((nowMs - parsed) / DAY_MS));
    }
  }

  const inactiveOverWeek = inactiveDays !== null && inactiveDays >= INACTIVITY_DEMOTE_DAYS;
  const wantsWork = Boolean(profile?.availableForWork);

  if (inactiveOverWeek && inactiveDays !== null) {
    return {
      effectiveAvailable: false,
      inactiveOverWeek: true,
      inactiveDays,
      lastActiveAt,
      statusTone: 'inactive_slate',
      statusLabel: `Last active ${inactiveDays} days ago`,
    };
  }

  if (wantsWork) {
    return {
      effectiveAvailable: true,
      inactiveOverWeek: false,
      inactiveDays,
      lastActiveAt,
      statusTone: 'active_green',
      statusLabel:
        inactiveDays === null
          ? 'Available Now'
          : inactiveDays === 0
            ? 'Available · Active today'
            : `Available · Active ${inactiveDays}d ago`,
    };
  }

  return {
    effectiveAvailable: false,
    inactiveOverWeek: false,
    inactiveDays,
    lastActiveAt,
    statusTone: 'away_amber',
    statusLabel:
      inactiveDays === null
        ? 'Unavailable'
        : inactiveDays === 0
          ? 'Not seeking · Active today'
          : `Not seeking · Active ${inactiveDays}d ago`,
  };
}

export interface ProfileCompletionSummary {
  percent: number;
  missingHints: string[];
  tierLabel: string;
}

function isCustomAvatar(avatarUrl?: string): boolean {
  const clean = String(avatarUrl || '').trim();
  if (!clean) return false;
  return (
    clean !== ASSETS.workerAvatar &&
    clean !== ASSETS.employerAvatar &&
    clean !== ASSETS.heroBanner
  );
}

export function computeProfileCompletion(
  profile?: Partial<PublicProfile> | null,
  privateUser?: Partial<PrivateUser> | null
): ProfileCompletionSummary {
  if (!profile) {
    return { percent: 0, missingHints: ['Sign in to build profile'], tierLabel: 'Starter' };
  }

  let score = 0;
  const missingHints: string[] = [];

  // 1. Custom Avatar DP (+10)
  if (isCustomAvatar(profile.avatarUrl)) {
    score += 10;
  } else {
    missingHints.push('Upload profile photo (DP)');
  }

  // 2. Public Display Name + Role/Shop Title (+10)
  const hasName = Boolean((profile.publicDisplayName || profile.displayName || '').trim().length >= 2);
  const hasRoleOrShop = Boolean(
    profile.role &&
      (profile.businessName?.trim() ||
        !profile.networkIdentity ||
        profile.networkIdentity === 'worker' ||
        profile.networkIdentity === 'employee' ||
        profile.networkIdentity === 'freelancer')
  );
  if (hasName && hasRoleOrShop) {
    score += 10;
  } else if (hasName) {
    score += 5;
    missingHints.push('Add shop or trade title');
  } else {
    missingHints.push('Add display name');
  }

  // 3. City / Base Area (+10)
  if ((profile.city || '').trim().length >= 2) {
    score += 10;
  } else {
    missingHints.push('Set city / work area');
  }

  // 4. Bio >= 15 chars (+15)
  if ((profile.bio || '').trim().length >= 15) {
    score += 15;
  } else {
    missingHints.push('Write work bio (15+ chars)');
  }

  // 5. Skills >= 1 (+15)
  if (Array.isArray(profile.skills) && profile.skills.filter((s) => s.trim()).length >= 1) {
    score += 15;
  } else {
    missingHints.push('Add skills');
  }

  // 6. Verified/Present Contact or Social handle (+10)
  const hasContact = Boolean(
    (privateUser?.phone || '').trim().length >= 10 ||
      (profile.socialWhatsApp || '').trim().length >= 7 ||
      (profile.instagramUrl || profile.websiteUrl || profile.socialLinkedIn || '').trim().length >= 4
  );
  if (hasContact) {
    score += 10;
  } else {
    missingHints.push('Add mobile or social link');
  }

  // 7. Identity KYC (+15 verified, +8 pending, +0 rejected/none)
  if (profile.verificationStatus === 'verified') {
    score += 15;
  } else if (profile.verificationStatus === 'pending') {
    score += 8;
    missingHints.push('Await Admin KYC approval');
  } else {
    missingHints.push(
      profile.verificationStatus === 'rejected' ? 'Re-submit rejected KYC' : 'Complete ID KYC'
    );
  }

  // 8. Profile Showcase Gallery >= 1 photo (+8)
  if (Array.isArray(profile.profilePhotos) && profile.profilePhotos.length >= 1) {
    score += 8;
  } else {
    missingHints.push('Add showcase photo');
  }

  // 9. Admin-approved Qualification (+7)
  const approvedQuals = Array.isArray(profile.qualifications)
    ? profile.qualifications.filter((q) => q.status === 'approved')
    : [];
  if (approvedQuals.length >= 1) {
    score += 7;
  } else {
    missingHints.push('Verify qualification / marksheet');
  }

  const percent = Math.min(100, Math.max(0, Math.round(score)));
  const tierLabel =
    percent >= 90
      ? 'All-Star Profile'
      : percent >= 70
        ? 'Strong Profile'
        : percent >= 45
          ? 'Growing Profile'
          : 'Starter Profile';

  return { percent, missingHints, tierLabel };
}
