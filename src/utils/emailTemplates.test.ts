import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildJobApplicationApprovedEmail,
  buildJobApplicationReceivedEmail,
  buildWalletTransactionEmail,
  escapeHtml,
  isValidEmailAddress,
  sanitizeEmailSubject,
} from './emailTemplates';

test('escapeHtml and sanitizeEmailSubject prevent HTML and header injection', () => {
  assert.equal(
    escapeHtml(`<script>alert("xss")</script>'&`),
    '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;&#39;&amp;'
  );
  assert.equal(sanitizeEmailSubject('Hello\r\nBcc: evil@test.com'), 'Hello Bcc: evil@test.com');
  assert.equal(isValidEmailAddress('partebhupendra8989@gmail.com'), true);
  assert.equal(isValidEmailAddress('bad-email'), false);
});

test('job application received email escapes untrusted input and includes key details', () => {
  const email = buildJobApplicationReceivedEmail({
    employerName: 'Rajesh',
    workerName: 'Amit <b>Test</b>',
    jobTitle: 'Shop Helper',
    shopName: 'Sai Mart',
    eta: '20 mins',
    note: 'I have experience',
  });
  assert.equal(email.eventType, 'job_application_received');
  assert.match(email.subject, /Shop Helper/);
  assert.ok(!email.html.includes('<b>Test</b>'));
  assert.ok(email.html.includes('&lt;b&gt;Test&lt;/b&gt;'));
  assert.match(email.text, /Sai Mart/);
});

test('job application approved email formats pay, escrow, and acceptance fee cleanly', () => {
  const email = buildJobApplicationApprovedEmail({
    workerName: 'Suresh',
    shopName: 'Navkar Traders',
    jobTitle: 'Delivery Rider',
    payAmount: 850,
    payUnit: 'daily',
    shiftTime: '9 AM - 5 PM',
    city: 'Betul',
    escrowStatus: 'funded',
    feeDeducted: 25,
  });
  assert.equal(email.eventType, 'job_application_approved');
  assert.match(email.subject, /Approved!/);
  assert.match(email.html, /₹850/);
  assert.match(email.html, /Funded &amp; Protected/);
  assert.match(email.html, /₹25/);
});

test('wallet transaction email tailors subject and copy for each wallet event', () => {
  const topup = buildWalletTransactionEmail({
    txId: 'tx_1',
    txType: 'deposit',
    amount: 1500,
    method: 'upi',
    status: 'completed',
    reference: 'UTR-123456',
    isIncoming: true,
  });
  assert.match(topup.subject, /Wallet Credited ₹1,500/);
  assert.match(topup.html, /UTR-123456/);

  const escrowOut = buildWalletTransactionEmail({
    txId: 'tx_2',
    txType: 'escrow_lock',
    amount: 800,
    isIncoming: false,
    status: 'held',
  });
  assert.match(escrowOut.html, /reserved from your wallet into escrow/);

  const refBonus = buildWalletTransactionEmail({
    txId: 'tx_3',
    txType: 'referral_commission',
    amount: 120,
    isIncoming: true,
  });
  assert.match(refBonus.subject, /Referral Bonus Credited ₹120/);

  const adminDebit = buildWalletTransactionEmail({
    txId: 'tx_4',
    txType: 'admin_debit',
    amount: 200,
    isIncoming: false,
  });
  assert.match(adminDebit.subject, /Wallet Debited ₹200/);
});
