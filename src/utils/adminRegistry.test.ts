import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PRIME_ADMIN_EMAIL,
  emailToAdminInviteDocId,
  getEffectivePrimeAdminEmail,
  isPrimeAdminAddress,
  normalizeAdminEmail,
  resolveEffectiveAdminFlags,
} from './adminRegistry';

test('default prime admin email is partebhupendra8989@gmail.com', () => {
  assert.equal(DEFAULT_PRIME_ADMIN_EMAIL, 'partebhupendra8989@gmail.com');
  assert.equal(getEffectivePrimeAdminEmail(), 'partebhupendra8989@gmail.com');
  assert.equal(isPrimeAdminAddress('  PARTEBHUPENDRA8989@GMAIL.COM '), true);
  assert.equal(isPrimeAdminAddress('someoneelse@gmail.com'), false);
});

test('normalizeAdminEmail trims and lowercases input safely', () => {
  assert.equal(normalizeAdminEmail('  CoAdmin.Team+1@Example.COM '), 'coadmin.team+1@example.com');
  assert.equal(normalizeAdminEmail(null), '');
  assert.equal(normalizeAdminEmail(undefined), '');
});

test('emailToAdminInviteDocId produces Firestore-safe invite doc keys matching rules', () => {
  const key = emailToAdminInviteDocId('Partebhupendra.8989+test@Gmail.com');
  assert.equal(key, 'em_partebhupendra_8989_test_gmail_com');
  assert.match(key, /^em_[a-z0-9_]+$/);
  assert.equal(emailToAdminInviteDocId(''), '');
});

test('resolveEffectiveAdminFlags grants Prime Admin full privileges automatically', () => {
  const primeFlags = resolveEffectiveAdminFlags({
    email: 'Partebhupendra8989@gmail.com',
  });
  assert.deepEqual(primeFlags, {
    isAdmin: true,
    isPrimeAdmin: true,
  });
});

test('resolveEffectiveAdminFlags respects Firestore Co-Admin registry or invite status', () => {
  const activeByUid = resolveEffectiveAdminFlags({
    email: 'helper@gmail.com',
    firestoreAdminActive: true,
  });
  assert.deepEqual(activeByUid, {
    isAdmin: true,
    isPrimeAdmin: false,
  });

  const activeByInvite = resolveEffectiveAdminFlags({
    email: 'helper@gmail.com',
    firestoreInviteActive: true,
  });
  assert.deepEqual(activeByInvite, {
    isAdmin: true,
    isPrimeAdmin: false,
  });

  const regularUser = resolveEffectiveAdminFlags({
    email: 'worker@gmail.com',
    sheetOrProfileAdmin: false,
  });
  assert.deepEqual(regularUser, {
    isAdmin: false,
    isPrimeAdmin: false,
  });
});
