import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWageRange,
  formatINR,
  formatJobWage,
  formatPayPeriod,
  normalizePayUnit,
} from './geo';
import type { PayUnit } from '../types';

test('normalizePayUnit and formatPayPeriod handle canonical and legacy aliases safely without undefined', () => {
  assert.equal(normalizePayUnit('daily'), 'daily');
  assert.equal(normalizePayUnit('day'), 'daily');
  assert.equal(normalizePayUnit('per_day'), 'daily');
  assert.equal(normalizePayUnit('hour'), 'hourly');
  assert.equal(normalizePayUnit('month'), 'monthly');
  assert.equal(normalizePayUnit('fixed'), 'fixed');

  assert.equal(formatPayPeriod('daily'), 'Daily');
  assert.equal(formatPayPeriod('day'), 'Daily');
  assert.equal(formatPayPeriod('hour'), 'Hourly');
  assert.equal(formatPayPeriod('month'), 'Monthly');
  assert.equal(formatPayPeriod('fixed'), 'Fixed');
  assert.equal(formatPayPeriod(''), 'Shift');
  assert.equal(formatPayPeriod(undefined), 'Shift');
  assert.equal(formatPayPeriod('custom_cycle'), 'Daily');
});

test('formatJobWage never renders undefined or NaN for malformed or legacy records', () => {
  const legacyJob = {
    payAmount: 900,
    payUnit: 'day' as unknown as PayUnit,
    wage_range: undefined,
  };
  const formatted = formatJobWage(legacyJob);
  assert.equal(formatted.periodLabel, 'Daily');
  assert.equal(formatted.full.includes('undefined'), false);
  assert.equal(formatted.full.includes('900'), true);
  assert.equal(formatted.full.includes('Daily'), true);

  const corruptedRangeJob = {
    payAmount: 750,
    payUnit: 'daily' as PayUnit,
    wage_range: {
      min: 750,
      max: 900,
      period: 'day' as unknown as PayUnit,
      label: '₹750 - ₹900 / undefined',
    },
  };
  const sanitized = formatJobWage(corruptedRangeJob);
  assert.equal(sanitized.full.includes('undefined'), false);
  assert.equal(sanitized.full.includes('Daily'), true);

  const built = buildWageRange(600, 800, 'day');
  assert.equal(built.period, 'daily');
  assert.equal(built.label.includes('Daily'), true);
  assert.equal(formatINR(Number.NaN), '₹0');
});
