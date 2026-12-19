import type { UserRole } from '../types';

export const ACCOUNT_ROLES: readonly UserRole[] = ['user', 'admin'] as const;

export interface NormalizeRoleOptions {
  isAdmin?: boolean;
  isPrimeAdmin?: boolean;
  email?: string;
  primeAdminEmail?: string;
}

/**
 * Normalizes any legacy or raw role value ('worker' | 'employer' | 'both' | '' | 'admin' | 'user')
 * strictly into the two-role model: 'admin' or 'user'.
 */
export function normalizeAccountRole(
  rawRole: unknown,
  opts?: NormalizeRoleOptions
): UserRole {
  const cleanEmail = String(opts?.email || '').trim().toLowerCase();
  const cleanPrime = String(opts?.primeAdminEmail || '').trim().toLowerCase();

  if (opts?.isPrimeAdmin) return 'admin';
  if (cleanEmail && cleanPrime && cleanEmail === cleanPrime) return 'admin';
  if (opts?.isAdmin === true) return 'admin';
  if (opts?.isAdmin === false) return 'user';

  const normalized = typeof rawRole === 'string' ? rawRole.trim().toLowerCase() : '';
  if (normalized === 'admin') return 'admin';
  return 'user';
}

/**
 * Registration MUST always assign the standard 'user' role.
 * Any client-supplied 'admin' or legacy role string is ignored.
 */
export function coerceRegistrationRole(_requestedRole?: unknown): 'user' {
  return 'user';
}

/**
 * Self-profile edits cannot escalate privileges or invent legacy roles.
 */
export function coerceSelfProfileRole(existingIsAdmin: boolean): UserRole {
  return existingIsAdmin ? 'admin' : 'user';
}

/**
 * Resolves role assignments performed by an Admin in Member Inspector / Admin controls.
 * Prime Super Admin can never be demoted, and only Prime Super Admin may grant or revoke 'admin'.
 */
export function resolveAdminAssignedRole(params: {
  requestedRole: unknown;
  currentRole: unknown;
  actorIsPrimeAdmin: boolean;
  targetIsPrimeAdmin: boolean;
}): UserRole {
  if (params.targetIsPrimeAdmin) return 'admin';

  const safeCurrent = normalizeAccountRole(params.currentRole);
  const req = typeof params.requestedRole === 'string' ? params.requestedRole.trim().toLowerCase() : '';

  if (req === 'admin') {
    return params.actorIsPrimeAdmin ? 'admin' : safeCurrent;
  }
  if (req === 'user') {
    if (safeCurrent === 'admin' && !params.actorIsPrimeAdmin) {
      return 'admin';
    }
    return 'user';
  }
  return safeCurrent;
}

export function formatAccountRoleLabel(role: unknown, isAdmin?: boolean): string {
  return normalizeAccountRole(role, { isAdmin }) === 'admin' ? 'Admin' : 'User';
}

export interface SheetRoleMigrationInput {
  uid: string;
  email?: string;
  role?: unknown;
}

export interface SheetRoleMigrationUpdate {
  uid: string;
  previousRole: string;
  nextRole: UserRole;
}

/**
 * Computes deterministic role cell updates for migrating Google Sheet / local DB rows
 * from legacy roles ('worker' | 'employer' | 'both') to strictly 'admin' or 'user'.
 */
export function computeSheetRoleMigrations(
  rows: SheetRoleMigrationInput[],
  adminEmails: Iterable<string>,
  primeAdminEmail: string
): SheetRoleMigrationUpdate[] {
  const adminSet = new Set<string>();
  const cleanPrime = String(primeAdminEmail || '').trim().toLowerCase();
  if (cleanPrime) adminSet.add(cleanPrime);
  for (const e of adminEmails) {
    const clean = String(e || '').trim().toLowerCase();
    if (clean) adminSet.add(clean);
  }

  const updates: SheetRoleMigrationUpdate[] = [];
  for (const row of rows) {
    if (!row || !row.uid) continue;
    const email = String(row.email || '').trim().toLowerCase();
    const isAdmin = Boolean(email && adminSet.has(email));
    const nextRole: UserRole = isAdmin ? 'admin' : 'user';
    const rawPrev = typeof row.role === 'string' ? row.role.trim() : String(row.role ?? '').trim();
    if (rawPrev !== nextRole) {
      updates.push({
        uid: row.uid,
        previousRole: rawPrev,
        nextRole,
      });
    }
  }
  return updates;
}
