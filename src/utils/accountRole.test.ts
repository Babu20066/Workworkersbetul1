import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCOUNT_ROLES,
  coerceRegistrationRole,
  coerceSelfProfileRole,
  computeSheetRoleMigrations,
  formatAccountRoleLabel,
  normalizeAccountRole,
  resolveAdminAssignedRole,
} from './accountRole.ts';

test('ACCOUNT_ROLES strictly contains only user and admin', () => {
  assert.deepEqual([...ACCOUNT_ROLES], ['user', 'admin']);
});

test('normalizeAccountRole maps legacy worker/employer/both and unknown values to user', () => {
  assert.equal(normalizeAccountRole('worker'), 'user');
  assert.equal(normalizeAccountRole('employer'), 'user');
  assert.equal(normalizeAccountRole('both'), 'user');
  assert.equal(normalizeAccountRole(''), 'user');
  assert.equal(normalizeAccountRole(undefined), 'user');
  assert.equal(normalizeAccountRole('user'), 'user');
});

test('normalizeAccountRole respects admin flags and prime admin email securely', () => {
  assert.equal(
    normalizeAccountRole('both', { isPrimeAdmin: true }),
    'admin'
  );
  assert.equal(
    normalizeAccountRole('worker', {
      email: 'ParteBhupendra8989@gmail.com',
      primeAdminEmail: 'partebhupendra8989@gmail.com',
    }),
    'admin'
  );
  // Explicit isAdmin: false blocks spoofed raw 'admin' role strings
  assert.equal(normalizeAccountRole('admin', { isAdmin: false }), 'user');
  assert.equal(normalizeAccountRole('admin', { isAdmin: true }), 'admin');
});

test('coerceRegistrationRole always forces user role regardless of client payload', () => {
  assert.equal(coerceRegistrationRole('admin'), 'user');
  assert.equal(coerceRegistrationRole('both'), 'user');
  assert.equal(coerceRegistrationRole('employer'), 'user');
  assert.equal(coerceRegistrationRole(undefined), 'user');
});

test('coerceSelfProfileRole prevents privilege escalation on self edits', () => {
  assert.equal(coerceSelfProfileRole(false), 'user');
  assert.equal(coerceSelfProfileRole(true), 'admin');
});

test('resolveAdminAssignedRole protects prime admin and enforces prime-only admin grants', () => {
  assert.equal(
    resolveAdminAssignedRole({
      requestedRole: 'user',
      currentRole: 'admin',
      actorIsPrimeAdmin: true,
      targetIsPrimeAdmin: true,
    }),
    'admin'
  );
  assert.equal(
    resolveAdminAssignedRole({
      requestedRole: 'admin',
      currentRole: 'user',
      actorIsPrimeAdmin: false,
      targetIsPrimeAdmin: false,
    }),
    'user'
  );
  assert.equal(
    resolveAdminAssignedRole({
      requestedRole: 'admin',
      currentRole: 'user',
      actorIsPrimeAdmin: true,
      targetIsPrimeAdmin: false,
    }),
    'admin'
  );
  assert.equal(
    resolveAdminAssignedRole({
      requestedRole: 'user',
      currentRole: 'admin',
      actorIsPrimeAdmin: true,
      targetIsPrimeAdmin: false,
    }),
    'user'
  );
});

test('formatAccountRoleLabel returns clean User or Admin labels', () => {
  assert.equal(formatAccountRoleLabel('both'), 'User');
  assert.equal(formatAccountRoleLabel('user'), 'User');
  assert.equal(formatAccountRoleLabel('admin', true), 'Admin');
});

test('computeSheetRoleMigrations rewrites legacy sheet rows into admin or user', () => {
  const updates = computeSheetRoleMigrations(
    [
      { uid: 'usr_prime_admin', email: 'partebhupendra8989@gmail.com', role: 'both' },
      { uid: 'usr_sub_admin', email: 'ops@rozgarmap.in', role: 'employer' },
      { uid: 'usr_1', email: 'raju@example.com', role: 'worker' },
      { uid: 'usr_2', email: 'shop@example.com', role: 'employer' },
      { uid: 'usr_3', email: 'both@example.com', role: 'both' },
      { uid: 'usr_4', email: 'already@example.com', role: 'user' },
      { uid: 'usr_5', email: 'empty@example.com', role: '' },
    ],
    ['ops@rozgarmap.in'],
    'partebhupendra8989@gmail.com'
  );

  assert.deepEqual(updates, [
    { uid: 'usr_prime_admin', previousRole: 'both', nextRole: 'admin' },
    { uid: 'usr_sub_admin', previousRole: 'employer', nextRole: 'admin' },
    { uid: 'usr_1', previousRole: 'worker', nextRole: 'user' },
    { uid: 'usr_2', previousRole: 'employer', nextRole: 'user' },
    { uid: 'usr_3', previousRole: 'both', nextRole: 'user' },
    { uid: 'usr_5', previousRole: '', nextRole: 'user' },
  ]);
});
