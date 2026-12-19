import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMember7DayTrend, buildTreasury7DayTrend } from './walletTrend.ts';
import type { Transaction } from '../types.ts';

function makeTx(overrides: Partial<Transaction> & { id: string }): Transaction {
  const base: Transaction = {
    id: overrides.id,
    fromUid: 'other',
    toUid: 'u1',
    participantIds: ['u1', 'other'],
    type: 'deposit',
    method: 'upi',
    amount: 100,
    status: 'completed',
    reference: 'REF',
    label: 'Demo',
    createdAt: '2026-12-19T08:00:00.000Z',
    updatedAt: '2026-12-19T08:00:00.000Z',
  };
  return Object.assign(base, overrides);
}

test('buildMember7DayTrend aggregates earnings/spending across 7 days and ignores old or failed transactions', () => {
  const now = new Date('2026-12-19T12:00:00.000Z').getTime();
  const res = buildMember7DayTrend({
    uid: 'u1',
    nowMs: now,
    transactions: [
      makeTx({ id: 't1', type: 'escrow_release', toUid: 'u1', amount: 800, createdAt: '2026-12-19T09:00:00.000Z' }),
      makeTx({ id: 't2', type: 'referral_commission', toUid: 'u1', amount: 200, createdAt: '2026-12-19T10:00:00.000Z' }),
      makeTx({ id: 't3', type: 'withdrawal', fromUid: 'u1', toUid: 'bank', amount: 350, createdAt: '2026-12-18T11:00:00.000Z' }),
      makeTx({ id: 't4', type: 'deposit', toUid: 'u1', amount: 500, status: 'disputed', createdAt: '2026-12-19T10:30:00.000Z' }),
      makeTx({ id: 't5', type: 'deposit', toUid: 'u1', amount: 999, createdAt: '2026-12-01T10:30:00.000Z' }),
    ],
  });

  assert.equal(res.points.length, 7);
  assert.equal(res.totalEarnings, 1000);
  assert.equal(res.totalSpending, 350);
  assert.equal(res.netChange, 650);
  assert.equal(res.hasActivity, true);
});

test('buildTreasury7DayTrend summarizes inflows and outflows cleanly', () => {
  const now = new Date('2026-12-19T12:00:00.000Z').getTime();
  const res = buildTreasury7DayTrend({
    nowMs: now,
    entries: [
      { direction: 'inflow', amount: 1200, createdAt: '2026-12-19T06:00:00.000Z' },
      { direction: 'outflow', amount: 450, createdAt: '2026-12-17T06:00:00.000Z' },
    ],
  });
  assert.equal(res.points.length, 7);
  assert.equal(res.totalEarnings, 1200);
  assert.equal(res.totalSpending, 450);
  assert.equal(res.netChange, 750);
});
