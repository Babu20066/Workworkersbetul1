import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generatePinSalt,
  hashUserPin,
  isValidSixDigitPin,
  verifyUserPin,
} from './securityPin';

test('isValidSixDigitPin accepts only exact 6 numeric digits', () => {
  assert.equal(isValidSixDigitPin('123456'), true);
  assert.equal(isValidSixDigitPin('000000'), true);
  assert.equal(isValidSixDigitPin('12345'), false);
  assert.equal(isValidSixDigitPin('1234567'), false);
  assert.equal(isValidSixDigitPin('12a456'), false);
  assert.equal(isValidSixDigitPin(''), false);
});

test('hashUserPin & verifyUserPin produce salted SHA-256 hashes and reject wrong PINs', async () => {
  const salt1 = generatePinSalt();
  const salt2 = generatePinSalt();
  assert.notEqual(salt1, salt2);
  assert.equal(salt1.length, 32);

  const hash1 = await hashUserPin('482910', salt1);
  assert.equal(hash1.length, 64);
  assert.equal(await verifyUserPin('482910', salt1, hash1), true);
  assert.equal(await verifyUserPin('482911', salt1, hash1), false);
  assert.equal(await verifyUserPin('482910', salt2, hash1), false);
});
