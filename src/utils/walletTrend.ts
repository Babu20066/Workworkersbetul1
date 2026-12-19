import type { Transaction } from '../types.ts';

export interface WalletTrendPoint {
  dayKey: string;
  label: string;
  shortLabel: string;
  earnings: number;
  spending: number;
  net: number;
}

export interface WalletTrendSummary {
  points: WalletTrendPoint[];
  totalEarnings: number;
  totalSpending: number;
  netChange: number;
  hasActivity: boolean;
}

function toLocalDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildEmptyLast7Days(nowMs: number): WalletTrendPoint[] {
  const base = new Date(nowMs);
  base.setHours(0, 0, 0, 0);
  const points: WalletTrendPoint[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(base.getTime() - offset * 24 * 60 * 60 * 1000);
    points.push({
      dayKey: toLocalDayKey(d),
      shortLabel: d.toLocaleDateString('en-IN', { weekday: 'short' }),
      label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
      earnings: 0,
      spending: 0,
      net: 0,
    });
  }
  return points;
}

export function isMemberCreditTx(tx: Transaction, uid: string): boolean {
  return (
    (tx.type === 'deposit' && tx.toUid === uid) ||
    (tx.type === 'referral_commission' && tx.toUid === uid) ||
    (tx.type === 'escrow_release' && tx.toUid === uid) ||
    (tx.type === 'escrow_refund' && tx.toUid === uid) ||
    (tx.type === 'admin_credit' && tx.toUid === uid) ||
    (tx.type === 'admin_payout' && tx.toUid === uid && tx.fromUid !== uid)
  );
}

function finalizeTrend(points: WalletTrendPoint[]): WalletTrendSummary {
  let totalEarnings = 0;
  let totalSpending = 0;
  for (const pt of points) {
    pt.earnings = Math.round(pt.earnings * 100) / 100;
    pt.spending = Math.round(pt.spending * 100) / 100;
    pt.net = Math.round((pt.earnings - pt.spending) * 100) / 100;
    totalEarnings += pt.earnings;
    totalSpending += pt.spending;
  }
  totalEarnings = Math.round(totalEarnings * 100) / 100;
  totalSpending = Math.round(totalSpending * 100) / 100;
  const netChange = Math.round((totalEarnings - totalSpending) * 100) / 100;
  return {
    points,
    totalEarnings,
    totalSpending,
    netChange,
    hasActivity: totalEarnings > 0 || totalSpending > 0,
  };
}

export function buildMember7DayTrend(params: {
  uid: string | null;
  transactions: Transaction[];
  nowMs?: number;
}): WalletTrendSummary {
  const nowMs = params.nowMs ?? Date.now();
  const points = buildEmptyLast7Days(nowMs);
  if (!params.uid) return finalizeTrend(points);

  const byKey = new Map<string, WalletTrendPoint>();
  for (const pt of points) byKey.set(pt.dayKey, pt);

  for (const tx of params.transactions) {
    if (!tx || tx.status === 'disputed') {
      continue;
    }
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt <= 0) continue;
    const ms = Date.parse(tx.createdAt || tx.updatedAt || '');
    if (!Number.isFinite(ms)) continue;
    const bucket = byKey.get(toLocalDayKey(new Date(ms)));
    if (!bucket) continue;

    if (isMemberCreditTx(tx, params.uid)) {
      bucket.earnings += amt;
    } else if (tx.fromUid === params.uid) {
      bucket.spending += amt;
    }
  }

  return finalizeTrend(points);
}

export function buildTreasury7DayTrend(params: {
  entries: Array<{ direction: 'inflow' | 'outflow'; amount: number; createdAt?: string }>;
  nowMs?: number;
}): WalletTrendSummary {
  const nowMs = params.nowMs ?? Date.now();
  const points = buildEmptyLast7Days(nowMs);
  const byKey = new Map<string, WalletTrendPoint>();
  for (const pt of points) byKey.set(pt.dayKey, pt);

  for (const entry of params.entries) {
    const amt = Number(entry.amount);
    if (!Number.isFinite(amt) || amt <= 0) continue;
    const ms = Date.parse(entry.createdAt || '');
    if (!Number.isFinite(ms)) continue;
    const bucket = byKey.get(toLocalDayKey(new Date(ms)));
    if (!bucket) continue;

    if (entry.direction === 'inflow') {
      bucket.earnings += amt;
    } else {
      bucket.spending += amt;
    }
  }

  return finalizeTrend(points);
}
