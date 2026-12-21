import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SESSION_TTL_DAYS,
  SESSION_TTL_MS,
  computeSessionExpiryMs,
  getRemainingSessionMs,
  isSessionExpired,
  isSessionExpiredError,
  isTransientTokenVerifyError,
} from './sessionPolicy';

test('session TTL is strictly 1 week (7 days)', () => {
  assert.equal(SESSION_TTL_DAYS, 7);
  assert.equal(SESSION_TTL_MS, 7 * 24 * 60 * 60 * 1000);
});

test('computeSessionExpiryMs adds exactly 7 days', () => {
  const start = Date.UTC(2026, 11, 1, 12, 0, 0);
  assert.equal(computeSessionExpiryMs(start), start + SESSION_TTL_MS);
});

test('isSessionExpired respects 7-day boundary accurately', () => {
  const start = Date.UTC(2026, 11, 1, 0, 0, 0);
  assert.equal(isSessionExpired(start, start + SESSION_TTL_MS - 1000), false);
  assert.equal(isSessionExpired(start, start + SESSION_TTL_MS), true);
  assert.equal(isSessionExpired(new Date(start).toISOString(), start + SESSION_TTL_MS + 5000), true);
  assert.equal(isSessionExpired('invalid-date', start), true);
  assert.equal(isSessionExpired(null, start), false);
});

test('getRemainingSessionMs clamps cleanly to 0 when expired', () => {
  const start = 1_000_000;
  assert.equal(getRemainingSessionMs(start, start + 500), SESSION_TTL_MS - 500);
  assert.equal(getRemainingSessionMs(start, start + SESSION_TTL_MS + 999), 0);
});

test('isSessionExpiredError and isTransientTokenVerifyError classify backend errors properly', () => {
  assert.equal(isSessionExpiredError('Anything', 'SESSION_EXPIRED'), true);
  assert.equal(isSessionExpiredError('Google sign-in session expired. Please retry.'), true);
  assert.equal(isSessionExpiredError('Unauthorized: please sign in again.'), true);
  assert.equal(isSessionExpiredError('Insufficient wallet balance.'), false);

  assert.equal(isTransientTokenVerifyError('Unable to verify Google sign-in token right now.'), true);
  assert.equal(isTransientTokenVerifyError('Add FIREBASE_API_KEY in Apps Script'), true);
  assert.equal(isTransientTokenVerifyError('Network timeout'), false);
});
