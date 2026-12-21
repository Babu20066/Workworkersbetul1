import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatKycDocumentInput,
  getKycDocumentInputMeta,
  validateKycDocumentNumber,
} from './validation';

describe('KYC Document Formatters & Strict Validators', () => {
  it('validates PAN Card strictly (5 letters + 4 digits + 1 letter)', () => {
    assert.equal(validateKycDocumentNumber('pan', 'abcde1234f').valid, true);
    assert.equal(validateKycDocumentNumber('pan', 'abcde1234f').masked, '••••••234F');
    assert.equal(validateKycDocumentNumber('pan', 'ABCDE1234').valid, false);
    assert.match(validateKycDocumentNumber('pan', 'ABCDE1234').error || '', /9\/10/);
    assert.equal(validateKycDocumentNumber('pan', '12345ABCDE').valid, false);
  });

  it('validates Voter ID / EPIC strictly (3 letters + 7 digits)', () => {
    assert.equal(validateKycDocumentNumber('voter_id', 'abc1234567').valid, true);
    assert.equal(validateKycDocumentNumber('voter_id', 'AB12345678').valid, false);
    assert.equal(validateKycDocumentNumber('voter_id', 'ABC123').valid, false);
  });

  it('formats and validates Driving License (15-16 chars)', () => {
    assert.equal(formatKycDocumentInput('driving_license', 'mp0920200012345'), 'MP09 20200012345');
    assert.equal(validateKycDocumentNumber('driving_license', 'MP09 20200012345').valid, true);
    assert.equal(validateKycDocumentNumber('driving_license', 'MP091234').valid, false);
    assert.equal(validateKycDocumentNumber('driving_license', '123420200012345').valid, false);
  });

  it('validates GSTIN including state code 01-38 and Z marker', () => {
    assert.equal(validateKycDocumentNumber('gst', '23ABCDE1234F1Z5').valid, true);
    assert.equal(validateKycDocumentNumber('gst', '99ABCDE1234F1Z5').valid, false);
    assert.match(validateKycDocumentNumber('gst', '99ABCDE1234F1Z5').error || '', /01 and 38/);
    assert.equal(validateKycDocumentNumber('gst', '23ABCDE1234F1A5').valid, false);
  });

  it('auto-prefixes and validates Udyam registration numbers', () => {
    assert.equal(formatKycDocumentInput('udyam', 'mp000012345'), 'UDYAM-MP-00-0012345');
    assert.equal(validateKycDocumentNumber('udyam', 'UDYAM-MP-00-0012345').valid, true);
    assert.equal(validateKycDocumentNumber('udyam', 'UDYAM-MP-00-123').valid, false);
  });

  it('validates Indian Passport (1 letter + 7 digits)', () => {
    assert.equal(validateKycDocumentNumber('passport', 'm4829102').valid, true);
    assert.equal(validateKycDocumentNumber('passport', '12345678').valid, false);
    assert.equal(validateKycDocumentNumber('passport', 'M4829').valid, false);
  });

  it('validates Trade License (5-20 chars with at least 2 digits)', () => {
    assert.equal(validateKycDocumentNumber('trade_license', 'tl-4829').valid, true);
    assert.equal(validateKycDocumentNumber('trade_license', 'AAAAAA').valid, false);
    assert.equal(validateKycDocumentNumber('trade_license', 'TL-1').valid, false);
  });

  it('validates Bank Account No. (9-18 digits) OR IFSC (11 chars with 0 as 5th char)', () => {
    assert.equal(validateKycDocumentNumber('bank_passbook', '123456789012').valid, true);
    assert.equal(validateKycDocumentNumber('bank_passbook', '111111111111').valid, false);
    assert.equal(validateKycDocumentNumber('bank_passbook', '12345').valid, false);
    assert.equal(validateKycDocumentNumber('bank_passbook', 'sbin0001234').valid, true);
    assert.equal(validateKycDocumentNumber('bank_passbook', 'SBIN1001234').valid, false);
  });

  it('validates Other custom document numbers (4-24 chars, digit required, no junk)', () => {
    assert.equal(validateKycDocumentNumber('other', 'RC-982341').valid, true);
    assert.equal(validateKycDocumentNumber('other', '111111').valid, false);
    assert.equal(validateKycDocumentNumber('other', 'ABCDEF').valid, false);
    assert.equal(validateKycDocumentNumber('other', 'A12').valid, false);
  });

  it('provides input metadata for every supported document type', () => {
    const types = [
      'aadhaar',
      'pan',
      'voter_id',
      'driving_license',
      'gst',
      'trade_license',
      'udyam',
      'passport',
      'bank_passbook',
      'other',
    ] as const;
    for (const t of types) {
      const meta = getKycDocumentInputMeta(t);
      assert.ok(meta.maxLength >= 8);
      assert.ok(meta.placeholder.length > 0);
    }
  });
});
