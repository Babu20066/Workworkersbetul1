import type {
  InstantReferralQueueItem,
  InstantReferralRules,
  InstantReferralSettlementChannel,
  InstantReferralStatus,
  InstantReferralTransferRecord,
  PlatformCommerceConfig,
  PrivateUser,
  PublicProfile,
  ReferralCommissionRecord,
  Transaction,
  UniversalBatchOperation,
} from '../types';
import {
  adminAdjustUserWallet,
  deleteCollectionRecord,
  ensureCollection,
  fetchCollectionRecords,
  isLiveAppsScriptSession,
  universalExecuteBatch,
  universalKvGet,
  universalKvSet,
  universalUpsertRecord,
} from './appsScriptBackend';
import { getPublicDisplayName } from '../utils/commerceAndProfile';

export const INSTANT_REFERRAL_LEDGER_COLLECTION = 'Instant_Referral_Ledger';
export const INSTANT_REFERRAL_RULES_KV_KEY = 'FEATURE_REFERRAL_INSTANT_RULES';

const LOCAL_LEDGER_CACHE_KEY = 'workworkers_instant_referral_ledger_v1';
const LOCAL_RULES_CACHE_KEY = 'workworkers_instant_referral_rules_v1';
const LOCAL_RETRY_QUEUE_KEY = 'workworkers_instant_referral_retry_queue_v1';

export const INSTANT_REFERRAL_LEDGER_COLUMNS: string[] = [
  'eventKey',
  'triggerType',
  'sourceRefId',
  'referralCodeUsed',
  'referredUid',
  'referredName',
  'recipientUid',
  'recipientName',
  'recipientRole',
  'referralLevel',
  'amount',
  'percentApplied',
  'planName',
  'planAmount',
  'status',
  'guardReason',
  'settlementChannel',
  'coreWalletRef',
  'syncedToCoreWallet',
  'notifiedAt',
];

export const DEFAULT_INSTANT_REFERRAL_RULES: InstantReferralRules = {
  enabled: true,
  signupBonusEnabled: true,
  signupL1Inr: 10,
  signupL2Inr: 4,
  signupL3Inr: 2,
  signupWelcomeInr: 5,
  proBonusEnabled: true,
  proL1Pct: 5,
  proL2Pct: 2,
  proL3Pct: 1,
  proBuyerBonusPct: 5,
  blockSelfReferral: true,
  blockAdminAccounts: true,
  blockSuspendedAccounts: true,
  dailySignupCapPerReferrer: 25,
};

type InstantReferralListener = () => void;
const listeners = new Set<InstantReferralListener>();

export function subscribeInstantReferralUpdates(listener: InstantReferralListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emitInstantReferralUpdate(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // Ignore individual subscriber errors
    }
  });
}

function roundMoney(v: number): number {
  return Math.round((Number(v) || 0) * 100) / 100;
}

function clampAmount(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, roundMoney(n)));
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function normalizeReferralCode(raw?: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
}

function normalizeEmail(raw?: string): string {
  return String(raw || '').trim().toLowerCase();
}

function normalizePhone10(raw?: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 10) return '';
  return digits.slice(-10);
}

function toSafeEventId(eventKey: string): string {
  return `iref_${eventKey.replace(/[^a-zA-Z0-9_-]/g, '_')}`.slice(0, 76);
}

export function buildCoreWalletRef(eventKey: string): string {
  let hash = 0;
  for (let i = 0; i < eventKey.length; i++) {
    hash = (hash * 31 + eventKey.charCodeAt(i)) >>> 0;
  }
  const suffix = hash.toString(36).toUpperCase().padStart(7, '0').slice(0, 7);
  return `INST-REF-${suffix}`;
}

export function sanitizeInstantReferralRules(
  raw?: Partial<InstantReferralRules> | null,
  commerceFallback?: PlatformCommerceConfig
): InstantReferralRules {
  const base: InstantReferralRules = {
    ...DEFAULT_INSTANT_REFERRAL_RULES,
    proL1Pct:
      commerceFallback?.referralCommissionPercent !== undefined
        ? clampAmount(commerceFallback.referralCommissionPercent, 0, 50, 5)
        : DEFAULT_INSTANT_REFERRAL_RULES.proL1Pct,
    proL2Pct:
      commerceFallback?.referralL2Percent !== undefined
        ? clampAmount(commerceFallback.referralL2Percent, 0, 50, 2)
        : DEFAULT_INSTANT_REFERRAL_RULES.proL2Pct,
    proL3Pct:
      commerceFallback?.referralL3Percent !== undefined
        ? clampAmount(commerceFallback.referralL3Percent, 0, 50, 1)
        : DEFAULT_INSTANT_REFERRAL_RULES.proL3Pct,
    proBuyerBonusPct:
      commerceFallback?.referredUserBonusPercent !== undefined
        ? clampAmount(commerceFallback.referredUserBonusPercent, 0, 50, 5)
        : DEFAULT_INSTANT_REFERRAL_RULES.proBuyerBonusPct,
  };
  if (!raw || typeof raw !== 'object') return base;
  return {
    enabled: raw.enabled !== undefined ? Boolean(raw.enabled) : base.enabled,
    signupBonusEnabled:
      raw.signupBonusEnabled !== undefined ? Boolean(raw.signupBonusEnabled) : base.signupBonusEnabled,
    signupL1Inr: clampAmount(raw.signupL1Inr, 0, 5000, base.signupL1Inr),
    signupL2Inr: clampAmount(raw.signupL2Inr, 0, 2500, base.signupL2Inr),
    signupL3Inr: clampAmount(raw.signupL3Inr, 0, 1000, base.signupL3Inr),
    signupWelcomeInr: clampAmount(raw.signupWelcomeInr, 0, 5000, base.signupWelcomeInr),
    proBonusEnabled:
      raw.proBonusEnabled !== undefined ? Boolean(raw.proBonusEnabled) : base.proBonusEnabled,
    proL1Pct: clampAmount(raw.proL1Pct, 0, 50, base.proL1Pct),
    proL2Pct: clampAmount(raw.proL2Pct, 0, 50, base.proL2Pct),
    proL3Pct: clampAmount(raw.proL3Pct, 0, 50, base.proL3Pct),
    proBuyerBonusPct: clampAmount(raw.proBuyerBonusPct, 0, 50, base.proBuyerBonusPct),
    blockSelfReferral:
      raw.blockSelfReferral !== undefined ? Boolean(raw.blockSelfReferral) : base.blockSelfReferral,
    blockAdminAccounts:
      raw.blockAdminAccounts !== undefined ? Boolean(raw.blockAdminAccounts) : base.blockAdminAccounts,
    blockSuspendedAccounts:
      raw.blockSuspendedAccounts !== undefined
        ? Boolean(raw.blockSuspendedAccounts)
        : base.blockSuspendedAccounts,
    dailySignupCapPerReferrer: clampInt(
      raw.dailySignupCapPerReferrer,
      1,
      1000,
      base.dailySignupCapPerReferrer
    ),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : base.updatedBy,
  };
}

function parseBooleanCell(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  const s = String(val || '').trim().toLowerCase();
  return s === 'true' || s === '1' || s === 'yes';
}

export function parseInstantReferralRow(
  row: Record<string, unknown>
): InstantReferralTransferRecord | null {
  if (!row || typeof row !== 'object') return null;
  const eventKey = String(row.eventKey || '').trim();
  const recipientUid = String(row.recipientUid || '').trim();
  const referredUid = String(row.referredUid || '').trim();
  if (!eventKey || !referredUid) return null;

  const rawLevel = Number(row.referralLevel);
  const referralLevel: 0 | 1 | 2 | 3 =
    rawLevel === 0 ? 0 : rawLevel === 2 ? 2 : rawLevel === 3 ? 3 : 1;
  const triggerType = row.triggerType === 'pro_plan' ? 'pro_plan' : 'signup';
  const statusRaw = String(row.status || 'credited');
  const status: InstantReferralStatus =
    statusRaw === 'blocked' ? 'blocked' : statusRaw === 'retrying' ? 'retrying' : 'credited';
  const settlementChannel: InstantReferralSettlementChannel =
    row.settlementChannel === 'server_commission' ? 'server_commission' : 'instant_ledger';
  const recipientRole =
    row.recipientRole === 'referred_buyer' || referralLevel === 0 ? 'referred_buyer' : 'referrer';

  return {
    id: String(row.id || toSafeEventId(eventKey)),
    eventKey,
    triggerType,
    sourceRefId: String(row.sourceRefId || referredUid),
    referralCodeUsed: normalizeReferralCode(String(row.referralCodeUsed || '')),
    referredUid,
    referredName: String(row.referredName || 'Member'),
    recipientUid,
    recipientName: String(row.recipientName || 'Member'),
    recipientRole,
    referralLevel,
    amount: Math.max(0, roundMoney(Number(row.amount) || 0)),
    percentApplied: Math.max(0, roundMoney(Number(row.percentApplied) || 0)),
    planName: row.planName ? String(row.planName) : undefined,
    planAmount: row.planAmount !== undefined && row.planAmount !== '' ? Number(row.planAmount) || 0 : undefined,
    status,
    guardReason: row.guardReason ? String(row.guardReason) : undefined,
    settlementChannel,
    coreWalletRef: String(row.coreWalletRef || buildCoreWalletRef(eventKey)),
    syncedToCoreWallet: parseBooleanCell(row.syncedToCoreWallet),
    notifiedAt: row.notifiedAt ? String(row.notifiedAt) : undefined,
    createdAt: String(row.createdAt || new Date().toISOString()),
    updatedAt: row.updatedAt ? String(row.updatedAt) : undefined,
  };
}

// ==================== LOCAL PERSISTENCE HELPERS ====================

export function readCachedInstantReferralRules(
  commerceFallback?: PlatformCommerceConfig
): InstantReferralRules {
  try {
    const raw = localStorage.getItem(LOCAL_RULES_CACHE_KEY);
    if (raw) {
      return sanitizeInstantReferralRules(JSON.parse(raw), commerceFallback);
    }
  } catch {
    // Ignore storage read issues
  }
  return sanitizeInstantReferralRules(null, commerceFallback);
}

function writeCachedInstantReferralRules(rules: InstantReferralRules): void {
  try {
    localStorage.setItem(LOCAL_RULES_CACHE_KEY, JSON.stringify(rules));
  } catch {
    // Ignore quota errors
  }
}

export function readCachedInstantReferralLedger(): InstantReferralTransferRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_LEDGER_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((r) => parseInstantReferralRow(r))
      .filter((r): r is InstantReferralTransferRecord => Boolean(r));
  } catch {
    return [];
  }
}

export function writeCachedInstantReferralLedger(records: InstantReferralTransferRecord[]): void {
  try {
    const dedup = mergeInstantReferralRecords([], records);
    localStorage.setItem(LOCAL_LEDGER_CACHE_KEY, JSON.stringify(dedup.slice(0, 1200)));
  } catch {
    // Ignore quota errors
  }
}

export function mergeInstantReferralRecords(
  primary: InstantReferralTransferRecord[],
  secondary: InstantReferralTransferRecord[]
): InstantReferralTransferRecord[] {
  const byKey = new Map<string, InstantReferralTransferRecord>();
  const ingest = (list: InstantReferralTransferRecord[]) => {
    for (const item of list) {
      if (!item?.eventKey) continue;
      const existing = byKey.get(item.eventKey);
      if (!existing) {
        byKey.set(item.eventKey, item);
        continue;
      }
      // Prefer credited/synced records or newer updatedAt
      const existingSynced = existing.syncedToCoreWallet ? 1 : 0;
      const incomingSynced = item.syncedToCoreWallet ? 1 : 0;
      const existingScore =
        (existing.status === 'credited' ? 10 : existing.status === 'blocked' ? 5 : 1) +
        existingSynced * 20;
      const incomingScore =
        (item.status === 'credited' ? 10 : item.status === 'blocked' ? 5 : 1) +
        incomingSynced * 20;
      if (incomingScore > existingScore) {
        byKey.set(item.eventKey, item);
      } else if (incomingScore === existingScore) {
        const eMs = Date.parse(existing.updatedAt || existing.createdAt || '') || 0;
        const iMs = Date.parse(item.updatedAt || item.createdAt || '') || 0;
        if (iMs >= eMs) {
          byKey.set(item.eventKey, item);
        }
      }
    }
  };
  ingest(secondary);
  ingest(primary);

  return Array.from(byKey.values()).sort(
    (a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0)
  );
}

export function readInstantReferralRetryQueue(): InstantReferralQueueItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_RETRY_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as InstantReferralQueueItem[]) : [];
  } catch {
    return [];
  }
}

function writeInstantReferralRetryQueue(queue: InstantReferralQueueItem[]): void {
  try {
    localStorage.setItem(LOCAL_RETRY_QUEUE_KEY, JSON.stringify(queue.slice(0, 200)));
  } catch {
    // Ignore quota issues
  }
}

function upsertQueueItem(item: InstantReferralQueueItem): void {
  const queue = readInstantReferralRetryQueue();
  const idx = queue.findIndex((q) => q.id === item.id);
  if (idx >= 0) queue[idx] = item;
  else queue.unshift(item);
  writeInstantReferralRetryQueue(queue);
  emitInstantReferralUpdate();
}

function removeQueueItem(id: string): void {
  const queue = readInstantReferralRetryQueue().filter((q) => q.id !== id);
  writeInstantReferralRetryQueue(queue);
  emitInstantReferralUpdate();
}

// ==================== REMOTE RULES & LEDGER FETCH / SAVE ====================

export async function fetchInstantReferralRules(
  commerceFallback?: PlatformCommerceConfig
): Promise<InstantReferralRules> {
  const cached = readCachedInstantReferralRules(commerceFallback);
  try {
    const entries = await universalKvGet({ key: INSTANT_REFERRAL_RULES_KV_KEY });
    const entry = entries[INSTANT_REFERRAL_RULES_KV_KEY];
    if (entry && entry.value && typeof entry.value === 'object') {
      const sanitized = sanitizeInstantReferralRules(
        entry.value as Partial<InstantReferralRules>,
        commerceFallback
      );
      writeCachedInstantReferralRules(sanitized);
      return sanitized;
    }
  } catch {
    // Fallback cleanly to cached/default rules
  }
  return cached;
}

export async function saveInstantReferralRules(
  rules: InstantReferralRules,
  updatedBy?: string
): Promise<InstantReferralRules> {
  const sanitized = sanitizeInstantReferralRules({
    ...rules,
    updatedAt: new Date().toISOString(),
    updatedBy: updatedBy || rules.updatedBy,
  });
  writeCachedInstantReferralRules(sanitized);
  if (isLiveAppsScriptSession()) {
    await universalKvSet({
      key: INSTANT_REFERRAL_RULES_KV_KEY,
      value: sanitized,
      scope: 'public',
      label: 'Instant Background Referral Transfer Rules',
      description: 'Editable instant signup & Pro referral reward rules and strict anti-abuse limits',
    });
  }
  emitInstantReferralUpdate();
  return sanitized;
}

export async function fetchInstantReferralLedger(params?: {
  pageSize?: number;
}): Promise<InstantReferralTransferRecord[]> {
  const cached = readCachedInstantReferralLedger();
  const queuedRecords = readInstantReferralRetryQueue().flatMap((q) =>
    q.records.map((r) => ({ ...r, status: r.status === 'blocked' ? ('blocked' as const) : ('retrying' as const) }))
  );

  if (!isLiveAppsScriptSession()) {
    return mergeInstantReferralRecords(cached, queuedRecords);
  }

  try {
    const res = await fetchCollectionRecords({
      collection: INSTANT_REFERRAL_LEDGER_COLLECTION,
      page: 1,
      pageSize: params?.pageSize || 200,
      sortBy: 'createdAt',
      sortDir: 'desc',
    });
    const remoteRows = (res.rows || [])
      .map((r) => parseInstantReferralRow(r))
      .filter((r): r is InstantReferralTransferRecord => Boolean(r));
    const merged = mergeInstantReferralRecords(remoteRows, [...cached, ...queuedRecords]);
    writeCachedInstantReferralLedger(merged);
    return merged;
  } catch {
    return mergeInstantReferralRecords(cached, queuedRecords);
  }
}

// ==================== ANTI-ABUSE & UPLINE RESOLUTION ====================

interface IdentityIndex {
  profileByUid: Map<string, PublicProfile>;
  privateByUid: Map<string, PrivateUser>;
  profileByCode: Map<string, PublicProfile>;
}

function buildIdentityIndex(
  profiles: PublicProfile[],
  privateUsers: PrivateUser[] = []
): IdentityIndex {
  const profileByUid = new Map<string, PublicProfile>();
  const privateByUid = new Map<string, PrivateUser>();
  const profileByCode = new Map<string, PublicProfile>();

  for (const p of profiles || []) {
    if (!p?.uid) continue;
    profileByUid.set(p.uid, p);
    const code = normalizeReferralCode(p.referralCode);
    if (code) profileByCode.set(code, p);
  }
  for (const u of privateUsers || []) {
    if (!u?.uid) continue;
    privateByUid.set(u.uid, u);
  }

  return { profileByUid, privateByUid, profileByCode };
}

function isSameDayLocal(isoA?: string, isoB?: string): boolean {
  if (!isoA || !isoB) return false;
  const a = new Date(isoA);
  const b = new Date(isoB);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return false;
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function checkSelfReferralGuard(params: {
  referredUid: string;
  referredEmail?: string;
  referredPhone?: string;
  candidateUid: string;
  candidateEmail?: string;
  candidatePhone?: string;
}): string | null {
  if (params.referredUid && params.candidateUid && params.referredUid === params.candidateUid) {
    return 'self_referral_uid';
  }
  const refEmail = normalizeEmail(params.referredEmail);
  const candEmail = normalizeEmail(params.candidateEmail);
  if (refEmail && candEmail && refEmail === candEmail) {
    return 'self_referral_email';
  }
  const refPhone = normalizePhone10(params.referredPhone);
  const candPhone = normalizePhone10(params.candidatePhone);
  if (refPhone && candPhone && refPhone === candPhone) {
    return 'self_referral_phone';
  }
  return null;
}

export function resolveReferrerPreviewByCode(
  referralCode: string,
  profiles: PublicProfile[],
  rules: InstantReferralRules
): {
  valid: boolean;
  referrerName?: string;
  referrerUid?: string;
  welcomeBonusInr: number;
  l1SignupInr: number;
  reason?: string;
} {
  const cleanCode = normalizeReferralCode(referralCode);
  if (!cleanCode) {
    return { valid: false, welcomeBonusInr: 0, l1SignupInr: 0 };
  }
  const match = (profiles || []).find(
    (p) => p && normalizeReferralCode(p.referralCode) === cleanCode
  );
  if (!match) {
    return {
      valid: false,
      welcomeBonusInr: 0,
      l1SignupInr: 0,
      reason: 'Referral code not matched yet — will still verify on signup.',
    };
  }
  if (rules.blockAdminAccounts && (match.isAdmin || match.isPrimeAdmin)) {
    return {
      valid: false,
      welcomeBonusInr: 0,
      l1SignupInr: 0,
      reason: 'Admin referral codes are excluded by anti-abuse policy.',
    };
  }
  if (rules.blockSuspendedAccounts && match.accountStatus === 'suspended') {
    return {
      valid: false,
      welcomeBonusInr: 0,
      l1SignupInr: 0,
      reason: 'This referrer account is currently suspended.',
    };
  }
  return {
    valid: true,
    referrerUid: match.uid,
    referrerName: getPublicDisplayName(match),
    welcomeBonusInr: rules.enabled && rules.signupBonusEnabled ? rules.signupWelcomeInr : 0,
    l1SignupInr: rules.enabled && rules.signupBonusEnabled ? rules.signupL1Inr : 0,
  };
}

// ==================== ATOMIC BATCH DISPATCH & RETRY ENGINE ====================

function toSheetPayload(
  rec: InstantReferralTransferRecord
): Record<string, string | number | boolean> {
  return {
    eventKey: rec.eventKey,
    triggerType: rec.triggerType,
    sourceRefId: rec.sourceRefId,
    referralCodeUsed: rec.referralCodeUsed,
    referredUid: rec.referredUid,
    referredName: rec.referredName,
    recipientUid: rec.recipientUid,
    recipientName: rec.recipientName,
    recipientRole: rec.recipientRole,
    referralLevel: rec.referralLevel,
    amount: rec.amount,
    percentApplied: rec.percentApplied,
    planName: rec.planName || '',
    planAmount: rec.planAmount ?? 0,
    status: rec.status,
    guardReason: rec.guardReason || '',
    settlementChannel: rec.settlementChannel,
    coreWalletRef: rec.coreWalletRef,
    syncedToCoreWallet: rec.syncedToCoreWallet,
    notifiedAt: rec.notifiedAt || '',
  };
}

async function dispatchBatchToUniversalEngine(
  records: InstantReferralTransferRecord[],
  notifications: InstantReferralQueueItem['notifications']
): Promise<{ ok: boolean; error?: string }> {
  if (records.length === 0) return { ok: true };

  // Local-only mode: already persisted in local cache
  if (!isLiveAppsScriptSession()) {
    return { ok: true };
  }

  const operations: UniversalBatchOperation[] = [
    {
      op: 'ensure_collection',
      payload: {
        collection: INSTANT_REFERRAL_LEDGER_COLLECTION,
        columns: INSTANT_REFERRAL_LEDGER_COLUMNS,
        policy: 'auth_read_owner_write',
        description:
          'Automated Instant Background Referral Transfer Ledger (Signup + Pro 3-level wallet credits & anti-abuse audit)',
      },
    },
  ];

  for (const rec of records) {
    operations.push({
      op: 'collection_upsert',
      payload: {
        collection: INSTANT_REFERRAL_LEDGER_COLLECTION,
        matchField: 'eventKey',
        matchValue: rec.eventKey,
        id: rec.id,
        policy: 'auth_read_owner_write',
        record: toSheetPayload(rec),
      },
    });
  }

  for (const notif of notifications) {
    if (!notif.recipientUid || !notif.title || !notif.message) continue;
    operations.push({
      op: 'notify_create',
      payload: {
        recipientUid: notif.recipientUid,
        type: 'payment_released',
        title: notif.title,
        message: notif.message,
        targetView: notif.targetView || 'referrals',
      },
    });
  }

  try {
    // Respect Universal Engine v2 max 15 ops per batch
    for (let i = 0; i < operations.length; i += 14) {
      const chunk = operations.slice(i, i + 14);
      const res = await universalExecuteBatch(chunk);
      if (!res.ok) {
        const firstErr = res.results.find((r) => !r.ok)?.error || 'Batch referral write failed.';
        return { ok: false, error: firstErr };
      }
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error during instant referral transfer.',
    };
  }
}

// ==================== TRIGGER 1: INSTANT SIGNUP REFERRAL PROCESSOR ====================

export interface ProcessSignupReferralInput {
  referredProfile: PublicProfile;
  referredPrivate?: PrivateUser;
  referralCodeUsed?: string;
  profiles: PublicProfile[];
  privateUsers?: PrivateUser[];
  existingLedger?: InstantReferralTransferRecord[];
  rulesOverride?: InstantReferralRules;
  commerceConfig?: PlatformCommerceConfig;
}

export interface ProcessReferralResult {
  settledCount: number;
  blockedCount: number;
  queuedForRetry: boolean;
  totalAmountCredited: number;
  records: InstantReferralTransferRecord[];
}

export async function processSignupInstantReferral(
  input: ProcessSignupReferralInput
): Promise<ProcessReferralResult> {
  const rules =
    input.rulesOverride || (await fetchInstantReferralRules(input.commerceConfig));
  if (!rules.enabled || !rules.signupBonusEnabled) {
    return {
      settledCount: 0,
      blockedCount: 0,
      queuedForRetry: false,
      totalAmountCredited: 0,
      records: [],
    };
  }

  const referred = input.referredProfile;
  const referredPriv = input.referredPrivate;
  const cleanCode = normalizeReferralCode(
    input.referralCodeUsed || referredPriv?.referredByCode || ''
  );
  const directRefUid = String(referred.referredByUid || referredPriv?.referredByUid || '').trim();

  if (!referred?.uid || (!cleanCode && !directRefUid)) {
    return {
      settledCount: 0,
      blockedCount: 0,
      queuedForRetry: false,
      totalAmountCredited: 0,
      records: [],
    };
  }

  const allProfiles = [...(input.profiles || [])];
  if (!allProfiles.some((p) => p.uid === referred.uid)) {
    allProfiles.push(referred);
  }
  const allPrivates = [...(input.privateUsers || [])];
  if (referredPriv && !allPrivates.some((u) => u.uid === referredPriv.uid)) {
    allPrivates.push(referredPriv);
  }
  const index = buildIdentityIndex(allProfiles, allPrivates);

  // Resolve existing ledger rows (remote + cache) for strict duplicate & daily cap checks
  const cachedLedger = readCachedInstantReferralLedger();
  const knownLedger = mergeInstantReferralRecords(input.existingLedger || [], cachedLedger);
  const existingEventKeys = new Set(knownLedger.map((r) => r.eventKey));

  const now = new Date().toISOString();
  const referredName = getPublicDisplayName(referred);
  const referredEmail = referredPriv?.email;
  const referredPhone = referredPriv?.phone;

  const builtRecords: InstantReferralTransferRecord[] = [];
  const notifications: InstantReferralQueueItem['notifications'] = [];

  // Guard: suspended or admin new user
  if (rules.blockAdminAccounts && (referred.isAdmin || referred.isPrimeAdmin)) {
    return {
      settledCount: 0,
      blockedCount: 0,
      queuedForRetry: false,
      totalAmountCredited: 0,
      records: [],
    };
  }

  const pushBlocked = (opts: {
    eventKey: string;
    recipientUid: string;
    recipientName: string;
    recipientRole: 'referrer' | 'referred_buyer';
    level: 0 | 1 | 2 | 3;
    amount: number;
    codeUsed: string;
    reason: string;
  }) => {
    if (existingEventKeys.has(opts.eventKey)) return;
    existingEventKeys.add(opts.eventKey);
    builtRecords.push({
      id: toSafeEventId(opts.eventKey),
      eventKey: opts.eventKey,
      triggerType: 'signup',
      sourceRefId: referred.uid,
      referralCodeUsed: opts.codeUsed,
      referredUid: referred.uid,
      referredName,
      recipientUid: opts.recipientUid,
      recipientName: opts.recipientName,
      recipientRole: opts.recipientRole,
      referralLevel: opts.level,
      amount: opts.amount,
      percentApplied: 0,
      status: 'blocked',
      guardReason: opts.reason,
      settlementChannel: 'instant_ledger',
      coreWalletRef: buildCoreWalletRef(opts.eventKey),
      syncedToCoreWallet: false,
      createdAt: now,
      updatedAt: now,
    });
  };

  if (rules.blockSuspendedAccounts && referred.accountStatus === 'suspended') {
    const l1Candidate =
      (directRefUid ? index.profileByUid.get(directRefUid) : undefined) ||
      (cleanCode ? index.profileByCode.get(cleanCode) : undefined);
    if (l1Candidate) {
      pushBlocked({
        eventKey: `signup_${referred.uid}_L1`,
        recipientUid: l1Candidate.uid,
        recipientName: getPublicDisplayName(l1Candidate),
        recipientRole: 'referrer',
        level: 1,
        amount: rules.signupL1Inr,
        codeUsed: cleanCode || normalizeReferralCode(l1Candidate.referralCode),
        reason: 'account_suspended',
      });
    }
  } else {
    // Walk L1 -> L2 -> L3 upline chain with strict anti-abuse guards
    const levelSteps: Array<{ level: 1 | 2 | 3; amount: number }> = [
      { level: 1, amount: rules.signupL1Inr },
      { level: 2, amount: rules.signupL2Inr },
      { level: 3, amount: rules.signupL3Inr },
    ];

    const visited = new Set<string>([referred.uid]);
    let currentMember: PublicProfile = referred;
    let currentPrivate: PrivateUser | undefined = referredPriv;
    let directReferrer: PublicProfile | null = null;
    let appliedCode = cleanCode;

    for (const step of levelSteps) {
      const targetUid = String(currentMember.referredByUid || currentPrivate?.referredByUid || '').trim();
      const targetCode =
        step.level === 1
          ? appliedCode || normalizeReferralCode(currentPrivate?.referredByCode)
          : normalizeReferralCode(currentPrivate?.referredByCode);

      let upline: PublicProfile | undefined = targetUid
        ? index.profileByUid.get(targetUid)
        : undefined;
      if (!upline && targetCode) {
        upline = index.profileByCode.get(targetCode);
      }

      if (!upline) break;

      const uplinePriv = index.privateByUid.get(upline.uid);
      const uplineName = getPublicDisplayName(upline);
      const effectiveCode =
        appliedCode || normalizeReferralCode(upline.referralCode) || targetCode || 'REFERRAL';
      if (step.level === 1) {
        appliedCode = effectiveCode;
      }

      const eventKey = `signup_${referred.uid}_L${step.level}`;

      // Guard 1: Circular chain / already visited
      if (visited.has(upline.uid)) {
        pushBlocked({
          eventKey,
          recipientUid: upline.uid,
          recipientName: uplineName,
          recipientRole: 'referrer',
          level: step.level,
          amount: step.amount,
          codeUsed: effectiveCode,
          reason: upline.uid === referred.uid ? 'self_referral_uid' : 'circular_chain',
        });
        break;
      }

      // Guard 2: Self-referral check (UID, Email, Phone)
      if (rules.blockSelfReferral) {
        const selfReason = checkSelfReferralGuard({
          referredUid: referred.uid,
          referredEmail,
          referredPhone,
          candidateUid: upline.uid,
          candidateEmail: uplinePriv?.email,
          candidatePhone: uplinePriv?.phone,
        });
        if (selfReason) {
          pushBlocked({
            eventKey,
            recipientUid: upline.uid,
            recipientName: uplineName,
            recipientRole: 'referrer',
            level: step.level,
            amount: step.amount,
            codeUsed: effectiveCode,
            reason: selfReason,
          });
          break;
        }
      }

      visited.add(upline.uid);

      // Guard 3: Admin account exclusion
      if (rules.blockAdminAccounts && (upline.isAdmin || upline.isPrimeAdmin)) {
        pushBlocked({
          eventKey,
          recipientUid: upline.uid,
          recipientName: uplineName,
          recipientRole: 'referrer',
          level: step.level,
          amount: step.amount,
          codeUsed: effectiveCode,
          reason: 'admin_account_excluded',
        });
        currentMember = upline;
        currentPrivate = uplinePriv;
        continue;
      }

      // Guard 4: Suspended account exclusion
      if (rules.blockSuspendedAccounts && upline.accountStatus === 'suspended') {
        pushBlocked({
          eventKey,
          recipientUid: upline.uid,
          recipientName: uplineName,
          recipientRole: 'referrer',
          level: step.level,
          amount: step.amount,
          codeUsed: effectiveCode,
          reason: 'account_suspended',
        });
        currentMember = upline;
        currentPrivate = uplinePriv;
        continue;
      }

      if (step.level === 1) {
        directReferrer = upline;
      }

      // Guard 5: Duplicate event lock
      if (existingEventKeys.has(eventKey)) {
        currentMember = upline;
        currentPrivate = uplinePriv;
        continue;
      }

      // Guard 6: Daily signup cap per referrer
      const todaysCreditsCount = knownLedger.filter(
        (r) =>
          r.triggerType === 'signup' &&
          r.status === 'credited' &&
          r.recipientUid === upline!.uid &&
          r.recipientRole === 'referrer' &&
          isSameDayLocal(r.createdAt, now)
      ).length;

      if (todaysCreditsCount >= rules.dailySignupCapPerReferrer) {
        pushBlocked({
          eventKey,
          recipientUid: upline.uid,
          recipientName: uplineName,
          recipientRole: 'referrer',
          level: step.level,
          amount: step.amount,
          codeUsed: effectiveCode,
          reason: 'daily_cap_exceeded',
        });
        currentMember = upline;
        currentPrivate = uplinePriv;
        continue;
      }

      if (step.amount > 0) {
        existingEventKeys.add(eventKey);
        const rec: InstantReferralTransferRecord = {
          id: toSafeEventId(eventKey),
          eventKey,
          triggerType: 'signup',
          sourceRefId: referred.uid,
          referralCodeUsed: effectiveCode,
          referredUid: referred.uid,
          referredName,
          recipientUid: upline.uid,
          recipientName: uplineName,
          recipientRole: 'referrer',
          referralLevel: step.level,
          amount: roundMoney(step.amount),
          percentApplied: 0,
          status: 'credited',
          settlementChannel: 'instant_ledger',
          coreWalletRef: buildCoreWalletRef(eventKey),
          syncedToCoreWallet: false,
          notifiedAt: now,
          createdAt: now,
          updatedAt: now,
        };
        builtRecords.push(rec);
        notifications.push({
          recipientUid: upline.uid,
          title: `₹${rec.amount} Instant L${step.level} Referral Credit!`,
          message: `${referredName} joined using referral code ${effectiveCode}. ₹${rec.amount} (Level ${step.level} instant signup bonus) has been credited to your Wallet.`,
          targetView: 'wallet',
        });
      }

      currentMember = upline;
      currentPrivate = uplinePriv;
    }

    // Optional Welcome Bonus for the newly referred user (only if direct L1 referrer passed guards)
    if (directReferrer && rules.signupWelcomeInr > 0) {
      const welcomeEventKey = `signup_${referred.uid}_WELCOME`;
      if (!existingEventKeys.has(welcomeEventKey)) {
        existingEventKeys.add(welcomeEventKey);
        const directName = getPublicDisplayName(directReferrer);
        const welcomeRec: InstantReferralTransferRecord = {
          id: toSafeEventId(welcomeEventKey),
          eventKey: welcomeEventKey,
          triggerType: 'signup',
          sourceRefId: referred.uid,
          referralCodeUsed: appliedCode || normalizeReferralCode(directReferrer.referralCode),
          referredUid: referred.uid,
          referredName,
          recipientUid: referred.uid,
          recipientName: referredName,
          recipientRole: 'referred_buyer',
          referralLevel: 0,
          amount: roundMoney(rules.signupWelcomeInr),
          percentApplied: 0,
          status: 'credited',
          settlementChannel: 'instant_ledger',
          coreWalletRef: buildCoreWalletRef(welcomeEventKey),
          syncedToCoreWallet: false,
          notifiedAt: now,
          createdAt: now,
          updatedAt: now,
        };
        builtRecords.push(welcomeRec);
        notifications.push({
          recipientUid: referred.uid,
          title: `₹${welcomeRec.amount} Welcome Referral Bonus Credited!`,
          message: `You signed up with ${directName}'s code (${welcomeRec.referralCodeUsed}). ₹${welcomeRec.amount} has been credited instantly to your Wallet.`,
          targetView: 'wallet',
        });
      }
    }
  }

  if (builtRecords.length === 0) {
    return {
      settledCount: 0,
      blockedCount: 0,
      queuedForRetry: false,
      totalAmountCredited: 0,
      records: [],
    };
  }

  // Optimistically save into local ledger cache immediately so Wallet/Tree/Admin show T+0s updates
  const mergedCache = mergeInstantReferralRecords(builtRecords, knownLedger);
  writeCachedInstantReferralLedger(mergedCache);
  emitInstantReferralUpdate();

  // Background single atomic batch commit via Universal Engine v2
  const dispatchRes = await dispatchBatchToUniversalEngine(builtRecords, notifications);
  let queuedForRetry = false;

  if (!dispatchRes.ok) {
    queuedForRetry = true;
    const retryRecords = builtRecords.map((r) =>
      r.status === 'blocked' ? r : { ...r, status: 'retrying' as const }
    );
    upsertQueueItem({
      id: `q_signup_${referred.uid}`,
      triggerType: 'signup',
      sourceRefId: referred.uid,
      referralCodeUsed: cleanCode,
      referredUid: referred.uid,
      referredName,
      records: builtRecords,
      notifications,
      attempts: 1,
      nextAttemptAt: Date.now() + 8000,
      lastError: dispatchRes.error,
      createdAt: now,
      updatedAt: now,
    });
    writeCachedInstantReferralLedger(mergeInstantReferralRecords(retryRecords, knownLedger));
    emitInstantReferralUpdate();
  }

  const creditedList = builtRecords.filter((r) => r.status === 'credited');
  const blockedList = builtRecords.filter((r) => r.status === 'blocked');

  return {
    settledCount: creditedList.length,
    blockedCount: blockedList.length,
    queuedForRetry,
    totalAmountCredited: roundMoney(creditedList.reduce((sum, r) => sum + r.amount, 0)),
    records: builtRecords,
  };
}

// ==================== TRIGGER 2: PRO PLAN ACTIVATION MIRROR / SETTLEMENT ====================

export interface ProcessProPlanReferralInput {
  payerProfile: PublicProfile;
  payerPrivate?: PrivateUser;
  planName: string;
  planAmount: number;
  sourceRefId: string;
  referralCodeUsed?: string;
  serverCommissionsCreated?: ReferralCommissionRecord[];
  alreadySettledOnCoreServer?: boolean;
  profiles: PublicProfile[];
  privateUsers?: PrivateUser[];
  existingLedger?: InstantReferralTransferRecord[];
  rulesOverride?: InstantReferralRules;
  commerceConfig?: PlatformCommerceConfig;
}

export async function processProPlanInstantReferral(
  input: ProcessProPlanReferralInput
): Promise<ProcessReferralResult> {
  const rules =
    input.rulesOverride || (await fetchInstantReferralRules(input.commerceConfig));
  if (!rules.enabled || !rules.proBonusEnabled) {
    return {
      settledCount: 0,
      blockedCount: 0,
      queuedForRetry: false,
      totalAmountCredited: 0,
      records: [],
    };
  }

  const payer = input.payerProfile;
  const planAmount = roundMoney(input.planAmount);
  if (!payer?.uid || planAmount <= 0 || !input.sourceRefId) {
    return {
      settledCount: 0,
      blockedCount: 0,
      queuedForRetry: false,
      totalAmountCredited: 0,
      records: [],
    };
  }

  const now = new Date().toISOString();
  const cachedLedger = readCachedInstantReferralLedger();
  const knownLedger = mergeInstantReferralRecords(input.existingLedger || [], cachedLedger);
  const existingEventKeys = new Set(knownLedger.map((r) => r.eventKey));

  const builtRecords: InstantReferralTransferRecord[] = [];
  const notifications: InstantReferralQueueItem['notifications'] = [];

  // Path A: Core server approval already credited Referral_Commissions + Transactions.
  // Mirror those exact records into Instant_Referral_Ledger with settlementChannel = 'server_commission'
  // and syncedToCoreWallet = true so Admin Live Monitor shows them with ZERO double-credit!
  const serverComms = (input.serverCommissionsCreated || []).filter(Boolean);
  if (serverComms.length > 0) {
    for (const c of serverComms) {
      const isBuyer = c.recipientRole === 'referred_buyer' || c.referralLevel === 0;
      const lvl: 0 | 1 | 2 | 3 = isBuyer
        ? 0
        : c.referralLevel === 2
        ? 2
        : c.referralLevel === 3
        ? 3
        : 1;
      const eventKey = isBuyer
        ? `pro_${input.sourceRefId}_BUYER`
        : `pro_${input.sourceRefId}_L${lvl}`;
      if (existingEventKeys.has(eventKey)) continue;
      existingEventKeys.add(eventKey);

      builtRecords.push({
        id: toSafeEventId(eventKey),
        eventKey,
        triggerType: 'pro_plan',
        sourceRefId: input.sourceRefId,
        referralCodeUsed: normalizeReferralCode(c.referralCodeUsed || input.referralCodeUsed || ''),
        referredUid: c.referredUid || payer.uid,
        referredName: c.referredName || getPublicDisplayName(payer),
        recipientUid: isBuyer ? c.referredUid || payer.uid : c.referrerUid,
        recipientName: isBuyer
          ? c.referredName || getPublicDisplayName(payer)
          : c.referrerName || 'Referrer',
        recipientRole: isBuyer ? 'referred_buyer' : 'referrer',
        referralLevel: lvl,
        amount: roundMoney(c.commissionAmount),
        percentApplied: roundMoney(c.commissionPercent),
        planName: c.subscriptionPlanName || input.planName,
        planAmount: roundMoney(c.subscriptionAmount || planAmount),
        status: 'credited',
        settlementChannel: 'server_commission',
        coreWalletRef: isBuyer
          ? `REF-BUYER-${input.sourceRefId.slice(-6).toUpperCase()}`
          : `REF-L${lvl}-${input.sourceRefId.slice(-6).toUpperCase()}`,
        syncedToCoreWallet: true,
        notifiedAt: c.createdAt || now,
        createdAt: c.createdAt || now,
        updatedAt: now,
      });
    }
  } else {
    // Path B: No core server commissions yet (e.g., local mode or direct activation fallback) ->
    // settle via instant ledger with full 3-level split + strict guards!
    const allProfiles = [...(input.profiles || [])];
    if (!allProfiles.some((p) => p.uid === payer.uid)) allProfiles.push(payer);
    const allPrivates = [...(input.privateUsers || [])];
    if (input.payerPrivate && !allPrivates.some((u) => u.uid === input.payerPrivate!.uid)) {
      allPrivates.push(input.payerPrivate);
    }
    const index = buildIdentityIndex(allProfiles, allPrivates);
    const cleanCode = normalizeReferralCode(
      input.referralCodeUsed || input.payerPrivate?.referredByCode || ''
    );
    const payerName = getPublicDisplayName(payer);
    const visited = new Set<string>([payer.uid]);
    let currentMember: PublicProfile = payer;
    let currentPrivate: PrivateUser | undefined = input.payerPrivate;
    let directReferrer: PublicProfile | null = null;
    let appliedCode = cleanCode;

    const proLevels: Array<{ level: 1 | 2 | 3; pct: number }> = [
      { level: 1, pct: rules.proL1Pct },
      { level: 2, pct: rules.proL2Pct },
      { level: 3, pct: rules.proL3Pct },
    ];

    for (const step of proLevels) {
      const targetUid = String(currentMember.referredByUid || currentPrivate?.referredByUid || '').trim();
      const targetCode =
        step.level === 1
          ? appliedCode || normalizeReferralCode(currentPrivate?.referredByCode)
          : normalizeReferralCode(currentPrivate?.referredByCode);

      let upline = targetUid ? index.profileByUid.get(targetUid) : undefined;
      if (!upline && targetCode) upline = index.profileByCode.get(targetCode);
      if (!upline) break;

      const uplinePriv = index.privateByUid.get(upline.uid);
      const uplineName = getPublicDisplayName(upline);
      const effectiveCode =
        appliedCode || normalizeReferralCode(upline.referralCode) || targetCode || 'REFERRAL';
      if (step.level === 1) appliedCode = effectiveCode;

      const eventKey = `pro_${input.sourceRefId}_L${step.level}`;
      if (visited.has(upline.uid)) break;

      if (rules.blockSelfReferral) {
        const selfReason = checkSelfReferralGuard({
          referredUid: payer.uid,
          referredEmail: input.payerPrivate?.email,
          referredPhone: input.payerPrivate?.phone,
          candidateUid: upline.uid,
          candidateEmail: uplinePriv?.email,
          candidatePhone: uplinePriv?.phone,
        });
        if (selfReason) {
          if (!existingEventKeys.has(eventKey)) {
            existingEventKeys.add(eventKey);
            builtRecords.push({
              id: toSafeEventId(eventKey),
              eventKey,
              triggerType: 'pro_plan',
              sourceRefId: input.sourceRefId,
              referralCodeUsed: effectiveCode,
              referredUid: payer.uid,
              referredName: payerName,
              recipientUid: upline.uid,
              recipientName: uplineName,
              recipientRole: 'referrer',
              referralLevel: step.level,
              amount: roundMoney((planAmount * step.pct) / 100),
              percentApplied: step.pct,
              planName: input.planName,
              planAmount,
              status: 'blocked',
              guardReason: selfReason,
              settlementChannel: 'instant_ledger',
              coreWalletRef: buildCoreWalletRef(eventKey),
              syncedToCoreWallet: false,
              createdAt: now,
              updatedAt: now,
            });
          }
          break;
        }
      }

      visited.add(upline.uid);
      if (step.level === 1) directReferrer = upline;

      if (
        (rules.blockAdminAccounts && (upline.isAdmin || upline.isPrimeAdmin)) ||
        (rules.blockSuspendedAccounts && upline.accountStatus === 'suspended')
      ) {
        currentMember = upline;
        currentPrivate = uplinePriv;
        continue;
      }

      const commAmt = roundMoney((planAmount * step.pct) / 100);
      if (commAmt > 0 && !existingEventKeys.has(eventKey)) {
        existingEventKeys.add(eventKey);
        const mirroredCore = Boolean(input.alreadySettledOnCoreServer);
        builtRecords.push({
          id: toSafeEventId(eventKey),
          eventKey,
          triggerType: 'pro_plan',
          sourceRefId: input.sourceRefId,
          referralCodeUsed: effectiveCode,
          referredUid: payer.uid,
          referredName: payerName,
          recipientUid: upline.uid,
          recipientName: uplineName,
          recipientRole: 'referrer',
          referralLevel: step.level,
          amount: commAmt,
          percentApplied: step.pct,
          planName: input.planName,
          planAmount,
          status: 'credited',
          settlementChannel: mirroredCore ? 'server_commission' : 'instant_ledger',
          coreWalletRef: mirroredCore
            ? `REF-L${step.level}-${input.sourceRefId.slice(-6).toUpperCase()}`
            : buildCoreWalletRef(eventKey),
          syncedToCoreWallet: mirroredCore,
          notifiedAt: now,
          createdAt: now,
          updatedAt: now,
        });
        if (!mirroredCore) {
          notifications.push({
            recipientUid: upline.uid,
            title: `₹${commAmt} (${step.pct}%) Instant Pro Referral Credited!`,
            message: `${payerName} activated ${input.planName} (₹${planAmount}). ₹${commAmt} (L${step.level}) was transferred instantly to your Wallet.`,
            targetView: 'wallet',
          });
        }
      }

      currentMember = upline;
      currentPrivate = uplinePriv;
    }

    if (directReferrer && rules.proBuyerBonusPct > 0) {
      const buyerKey = `pro_${input.sourceRefId}_BUYER`;
      const buyerAmt = roundMoney((planAmount * rules.proBuyerBonusPct) / 100);
      if (buyerAmt > 0 && !existingEventKeys.has(buyerKey)) {
        existingEventKeys.add(buyerKey);
        const mirroredCore = Boolean(input.alreadySettledOnCoreServer);
        builtRecords.push({
          id: toSafeEventId(buyerKey),
          eventKey: buyerKey,
          triggerType: 'pro_plan',
          sourceRefId: input.sourceRefId,
          referralCodeUsed: appliedCode || normalizeReferralCode(directReferrer.referralCode),
          referredUid: payer.uid,
          referredName: payerName,
          recipientUid: payer.uid,
          recipientName: payerName,
          recipientRole: 'referred_buyer',
          referralLevel: 0,
          amount: buyerAmt,
          percentApplied: rules.proBuyerBonusPct,
          planName: input.planName,
          planAmount,
          status: 'credited',
          settlementChannel: mirroredCore ? 'server_commission' : 'instant_ledger',
          coreWalletRef: mirroredCore
            ? `REF-BUYER-${input.sourceRefId.slice(-6).toUpperCase()}`
            : buildCoreWalletRef(buyerKey),
          syncedToCoreWallet: mirroredCore,
          notifiedAt: now,
          createdAt: now,
          updatedAt: now,
        });
        if (!mirroredCore) {
          notifications.push({
            recipientUid: payer.uid,
            title: `₹${buyerAmt} (${rules.proBuyerBonusPct}%) Pro Referral Bonus!`,
            message: `Your referral bonus of ₹${buyerAmt} on ${input.planName} has been credited instantly to your Wallet.`,
            targetView: 'wallet',
          });
        }
      }
    }
  }

  if (builtRecords.length === 0) {
    return {
      settledCount: 0,
      blockedCount: 0,
      queuedForRetry: false,
      totalAmountCredited: 0,
      records: [],
    };
  }

  writeCachedInstantReferralLedger(mergeInstantReferralRecords(builtRecords, knownLedger));
  emitInstantReferralUpdate();

  const dispatchRes = await dispatchBatchToUniversalEngine(builtRecords, notifications);
  let queuedForRetry = false;

  if (!dispatchRes.ok) {
    queuedForRetry = true;
    upsertQueueItem({
      id: `q_pro_${input.sourceRefId}`,
      triggerType: 'pro_plan',
      sourceRefId: input.sourceRefId,
      referralCodeUsed: normalizeReferralCode(input.referralCodeUsed || ''),
      referredUid: payer.uid,
      referredName: getPublicDisplayName(payer),
      records: builtRecords,
      notifications,
      attempts: 1,
      nextAttemptAt: Date.now() + 8000,
      lastError: dispatchRes.error,
      createdAt: now,
      updatedAt: now,
    });
  }

  const credited = builtRecords.filter((r) => r.status === 'credited');
  return {
    settledCount: credited.length,
    blockedCount: builtRecords.filter((r) => r.status === 'blocked').length,
    queuedForRetry,
    totalAmountCredited: roundMoney(credited.reduce((s, r) => s + r.amount, 0)),
    records: builtRecords,
  };
}

// ==================== BACKGROUND RETRY QUEUE PROCESSOR ====================

let flushingQueue = false;

export async function flushInstantReferralRetryQueue(forceNow = false): Promise<{
  processed: number;
  remaining: number;
  errors: string[];
}> {
  if (flushingQueue) {
    return { processed: 0, remaining: readInstantReferralRetryQueue().length, errors: [] };
  }
  const queue = readInstantReferralRetryQueue();
  if (queue.length === 0) return { processed: 0, remaining: 0, errors: [] };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { processed: 0, remaining: queue.length, errors: ['Device is offline'] };
  }

  flushingQueue = true;
  let processed = 0;
  const errors: string[] = [];

  try {
    const nowMs = Date.now();
    for (const item of queue) {
      if (!forceNow && item.nextAttemptAt > nowMs) continue;
      const res = await dispatchBatchToUniversalEngine(item.records, item.notifications);
      if (res.ok) {
        removeQueueItem(item.id);
        const existing = readCachedInstantReferralLedger();
        const settled = item.records.map((r) =>
          r.status === 'blocked' ? r : { ...r, status: 'credited' as const, updatedAt: new Date().toISOString() }
        );
        writeCachedInstantReferralLedger(mergeInstantReferralRecords(settled, existing));
        processed++;
      } else {
        const nextAttempts = item.attempts + 1;
        const backoffMs = Math.min(300000, 5000 * Math.pow(2, Math.min(nextAttempts, 6)));
        upsertQueueItem({
          ...item,
          attempts: nextAttempts,
          nextAttemptAt: Date.now() + backoffMs,
          lastError: res.error,
          updatedAt: new Date().toISOString(),
        });
        if (res.error) errors.push(res.error);
      }
    }
  } finally {
    flushingQueue = false;
    emitInstantReferralUpdate();
  }

  return {
    processed,
    remaining: readInstantReferralRetryQueue().length,
    errors,
  };
}

let schedulerStarted = false;

export function startInstantReferralBackgroundScheduler(): () => void {
  if (schedulerStarted || typeof window === 'undefined') {
    return () => {};
  }
  schedulerStarted = true;

  const onOnline = () => {
    void flushInstantReferralRetryQueue(true);
  };
  const onFocus = () => {
    if (readInstantReferralRetryQueue().length > 0) {
      void flushInstantReferralRetryQueue(false);
    }
  };
  const timer = window.setInterval(() => {
    if (readInstantReferralRetryQueue().length > 0) {
      void flushInstantReferralRetryQueue(false);
    }
  }, 20000);

  window.addEventListener('online', onOnline);
  window.addEventListener('focus', onFocus);

  return () => {
    schedulerStarted = false;
    window.removeEventListener('online', onOnline);
    window.removeEventListener('focus', onFocus);
    window.clearInterval(timer);
  };
}

// ==================== ADMIN SILENT CORE-WALLET MIRROR & RECONCILIATION ====================

let coreSyncRunning = false;

/**
 * When an Admin session is active, silently mirrors credited instant ledger rows
 * into the core `Transactions` sheet so server-side withdrawal validation immediately
 * recognizes those instant referral credits—with 100% deterministic deduplication by `coreWalletRef`.
 */
export async function syncInstantTransfersToCoreWallet(params: {
  records: InstantReferralTransferRecord[];
  existingTransactions: Transaction[];
  maxPerPass?: number;
}): Promise<{ syncedCount: number; alreadySyncedCount: number }> {
  if (coreSyncRunning || !isLiveAppsScriptSession()) {
    return { syncedCount: 0, alreadySyncedCount: 0 };
  }

  const pending = (params.records || []).filter(
    (r) =>
      r &&
      r.status === 'credited' &&
      r.settlementChannel === 'instant_ledger' &&
      !r.syncedToCoreWallet &&
      r.amount > 0 &&
      Boolean(r.recipientUid)
  );
  if (pending.length === 0) return { syncedCount: 0, alreadySyncedCount: 0 };

  coreSyncRunning = true;
  let syncedCount = 0;
  let alreadySyncedCount = 0;
  const maxPerPass = Math.max(1, Math.min(20, params.maxPerPass || 8));

  try {
    await ensureCollection(INSTANT_REFERRAL_LEDGER_COLLECTION, INSTANT_REFERRAL_LEDGER_COLUMNS, {
      policy: 'auth_read_owner_write',
    }).catch(() => {});

    const cached = readCachedInstantReferralLedger();
    const updatedList: InstantReferralTransferRecord[] = [];

    for (const rec of pending.slice(0, maxPerPass)) {
      const refMarker = rec.coreWalletRef;
      const alreadyInCore = (params.existingTransactions || []).some(
        (tx) =>
          tx &&
          tx.toUid === rec.recipientUid &&
          ((tx.reference && tx.reference.toUpperCase() === refMarker.toUpperCase()) ||
            (tx.label && tx.label.includes(refMarker)))
      );

      if (alreadyInCore) {
        alreadySyncedCount++;
      } else {
        const levelText =
          rec.recipientRole === 'referred_buyer'
            ? 'Welcome Bonus'
            : `Level ${rec.referralLevel} Signup Referral`;
        const triggerLabel = rec.triggerType === 'pro_plan' ? 'Pro Plan Referral' : levelText;
        await adminAdjustUserWallet({
          targetUid: rec.recipientUid,
          actionType: 'credit',
          amount: rec.amount,
          note: `Instant ${triggerLabel} (${rec.referralCodeUsed || 'REF'}) from ${rec.referredName} [${refMarker}]`,
        });
        syncedCount++;
      }

      const marked: InstantReferralTransferRecord = {
        ...rec,
        syncedToCoreWallet: true,
        updatedAt: new Date().toISOString(),
      };
      await universalUpsertRecord({
        collection: INSTANT_REFERRAL_LEDGER_COLLECTION,
        matchField: 'eventKey',
        matchValue: rec.eventKey,
        id: rec.id,
        policy: 'auth_read_owner_write',
        record: toSheetPayload(marked),
      }).catch(() => {});
      updatedList.push(marked);
    }

    if (updatedList.length > 0) {
      writeCachedInstantReferralLedger(mergeInstantReferralRecords(updatedList, cached));
      emitInstantReferralUpdate();
    }
  } finally {
    coreSyncRunning = false;
  }

  return { syncedCount, alreadySyncedCount };
}

/**
 * Admin-triggered reconciliation sweep: scans all members who have a referrer link
 * and settles any missed instant signup referral credits cleanly with full anti-abuse guards.
 */
export async function reconcileMissedInstantReferrals(params: {
  profiles: PublicProfile[];
  privateUsers: PrivateUser[];
  existingLedger: InstantReferralTransferRecord[];
  rules: InstantReferralRules;
  commerceConfig?: PlatformCommerceConfig;
}): Promise<{
  membersScanned: number;
  transfersSettled: number;
  blockedCount: number;
  totalAmount: number;
}> {
  const privByUid = new Map<string, PrivateUser>();
  for (const u of params.privateUsers || []) {
    if (u?.uid) privByUid.set(u.uid, u);
  }

  const referredMembers = (params.profiles || []).filter((p) => {
    if (!p?.uid) return false;
    const priv = privByUid.get(p.uid);
    return Boolean(p.referredByUid || priv?.referredByUid || priv?.referredByCode);
  });

  let transfersSettled = 0;
  let blockedCount = 0;
  let totalAmount = 0;
  let rollingLedger = [...(params.existingLedger || [])];

  for (const member of referredMembers) {
    const priv = privByUid.get(member.uid);
    const l1Key = `signup_${member.uid}_L1`;
    if (rollingLedger.some((r) => r.eventKey === l1Key)) continue;

    const res = await processSignupInstantReferral({
      referredProfile: member,
      referredPrivate: priv,
      referralCodeUsed: priv?.referredByCode,
      profiles: params.profiles,
      privateUsers: params.privateUsers,
      existingLedger: rollingLedger,
      rulesOverride: params.rules,
      commerceConfig: params.commerceConfig,
    });
    transfersSettled += res.settledCount;
    blockedCount += res.blockedCount;
    totalAmount = roundMoney(totalAmount + res.totalAmountCredited);
    if (res.records.length > 0) {
      rollingLedger = mergeInstantReferralRecords(res.records, rollingLedger);
    }
  }

  return {
    membersScanned: referredMembers.length,
    transfersSettled,
    blockedCount,
    totalAmount,
  };
}

export function formatGuardReasonLabel(reason?: string): string {
  switch (reason) {
    case 'self_referral_uid':
      return 'Self-referral blocked (same account)';
    case 'self_referral_email':
      return 'Self-referral blocked (matching email)';
    case 'self_referral_phone':
      return 'Self-referral blocked (matching phone)';
    case 'circular_chain':
      return 'Circular upline loop blocked';
    case 'account_suspended':
      return 'Suspended account excluded';
    case 'admin_account_excluded':
      return 'Admin account excluded';
    case 'daily_cap_exceeded':
      return 'Daily referrer credit cap reached';
    case 'duplicate_event':
      return 'Duplicate event prevented';
    default:
      return reason ? reason.replace(/_/g, ' ') : 'Policy guard triggered';
  }
}

/**
 * Removes all instant referral ledger rows and queued retries associated with a deleted member.
 * When `deleteRemoteRows` is true, also deletes matching rows from the remote `Instant_Referral_Ledger`
 * sheet via Universal Engine `collection_delete` (useful if core `admin_delete_user` is not yet deployed).
 */
export async function purgeMemberInstantReferrals(
  targetUid: string,
  options?: { deleteRemoteRows?: boolean }
): Promise<number> {
  if (!targetUid) return 0;

  const cached = readCachedInstantReferralLedger();
  const matchingCached = cached.filter(
    (r) => r.referredUid === targetUid || r.recipientUid === targetUid
  );
  const remainingCached = cached.filter(
    (r) => r.referredUid !== targetUid && r.recipientUid !== targetUid
  );
  writeCachedInstantReferralLedger(remainingCached);

  const remainingQueue = readInstantReferralRetryQueue().filter(
    (q) =>
      q.referredUid !== targetUid &&
      !q.records.some((r) => r.referredUid === targetUid || r.recipientUid === targetUid)
  );
  writeInstantReferralRetryQueue(remainingQueue);
  emitInstantReferralUpdate();

  let deletedRemote = 0;
  if (options?.deleteRemoteRows && isLiveAppsScriptSession()) {
    try {
      const remoteRes = await fetchCollectionRecords({
        collection: INSTANT_REFERRAL_LEDGER_COLLECTION,
        page: 1,
        pageSize: 200,
      });
      const remoteMatches = (remoteRes.rows || [])
        .map((row) => parseInstantReferralRow(row))
        .filter(
          (r): r is InstantReferralTransferRecord =>
            r !== null && (r.referredUid === targetUid || r.recipientUid === targetUid)
        );
      for (const rec of remoteMatches) {
        try {
          await deleteCollectionRecord(INSTANT_REFERRAL_LEDGER_COLLECTION, rec.id);
          deletedRemote++;
        } catch {
          // Non-fatal per-row cleanup
        }
      }
    } catch {
      // Sheet may not exist yet
    }
  }

  return Math.max(matchingCached.length, deletedRemote);
}

