import { getBootstrapAdminEmail } from '../types';

export const DEFAULT_PRIME_ADMIN_EMAIL = 'partebhupendra8989@gmail.com';

export function normalizeAdminEmail(email?: string | null): string {
  return String(email || '').trim().toLowerCase();
}

export function getEffectivePrimeAdminEmail(): string {
  return normalizeAdminEmail(getBootstrapAdminEmail()) || DEFAULT_PRIME_ADMIN_EMAIL;
}

/**
 * Deterministic Firestore-safe doc ID for `/admin_emails/{emailKey}` that matches
 * `firestore.rules` `adminEmailKey()` (`'em_' + email.lower().replace('[^a-z0-9]', '_')`)
 * and satisfies `isValidId` (`^[a-zA-Z0-9_\-]+$`).
 */
export function emailToAdminInviteDocId(email?: string | null): string {
  const norm = normalizeAdminEmail(email);
  if (!norm) return '';
  return `em_${norm.replace(/[^a-z0-9]/g, '_')}`.slice(0, 128);
}

export function isPrimeAdminAddress(email?: string | null): boolean {
  const norm = normalizeAdminEmail(email);
  if (!norm) return false;
  return norm === getEffectivePrimeAdminEmail() || norm === DEFAULT_PRIME_ADMIN_EMAIL;
}

export function resolveEffectiveAdminFlags(params: {
  email?: string | null;
  firestoreAdminActive?: boolean;
  firestoreInviteActive?: boolean;
  sheetOrProfileAdmin?: boolean;
  sheetOrProfilePrime?: boolean;
}): { isAdmin: boolean; isPrimeAdmin: boolean } {
  const isPrimeAdmin = isPrimeAdminAddress(params.email) || Boolean(params.sheetOrProfilePrime);
  const isAdmin = Boolean(
    isPrimeAdmin ||
      params.firestoreAdminActive ||
      params.firestoreInviteActive ||
      params.sheetOrProfileAdmin
  );
  return { isAdmin, isPrimeAdmin };
}
