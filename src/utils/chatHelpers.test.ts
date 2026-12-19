import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAT_EDIT_WINDOW_MS,
  canEditChatMessage,
  formatEditCountdown,
  getMessageEditTimeLeftMs,
  getMessageReceiptState,
  mergeThreadMessages,
  truncateReplySnippet,
} from './chatHelpers.ts';
import type { JobDirectMessage } from '../types.ts';

function makeMsg(overrides: Partial<JobDirectMessage> & { id: string }): JobDirectMessage {
  const base: JobDirectMessage = {
    id: overrides.id,
    jobId: 'job_1',
    jobTitle: 'Helper',
    senderUid: 'u1',
    senderName: 'Amit',
    recipientUid: 'u2',
    recipientName: 'Raj',
    text: 'Hello',
    read: false,
    createdAt: new Date('2026-12-19T10:00:00.000Z').toISOString(),
  };
  return Object.assign(base, overrides);
}

test('5-minute edit window allows own messages before 5 min and blocks after 5 min or other senders', () => {
  const sentAt = Date.parse('2026-12-19T10:00:00.000Z');
  const msg = makeMsg({ id: 'm1', senderUid: 'u1', createdAt: new Date(sentAt).toISOString() });

  // 4m 59s later -> allowed
  assert.equal(canEditChatMessage(msg, 'u1', sentAt + CHAT_EDIT_WINDOW_MS - 1000), true);
  assert.equal(getMessageEditTimeLeftMs(msg.createdAt, sentAt + CHAT_EDIT_WINDOW_MS - 1000), 1000);
  assert.equal(formatEditCountdown(1000), '0:01');
  assert.equal(formatEditCountdown(4 * 60 * 1000 + 5000), '4:05');

  // Exact 5m later -> expired (0ms left)
  assert.equal(canEditChatMessage(msg, 'u1', sentAt + CHAT_EDIT_WINDOW_MS), false);
  // 5m 10s later -> expired
  assert.equal(canEditChatMessage(msg, 'u1', sentAt + CHAT_EDIT_WINDOW_MS + 10_000), false);
  // Other user cannot edit even within 5m
  assert.equal(canEditChatMessage(msg, 'u2', sentAt + 30_000), false);
  assert.equal(canEditChatMessage(msg, null, sentAt + 30_000), false);
});

test('getMessageReceiptState distinguishes sent, delivered, and seen cleanly', () => {
  assert.equal(getMessageReceiptState(makeMsg({ id: 'm1', read: false })), 'sent');
  assert.equal(
    getMessageReceiptState(makeMsg({ id: 'm2', read: false, deliveredAt: '2026-12-19T10:00:05.000Z' })),
    'delivered'
  );
  assert.equal(
    getMessageReceiptState(
      makeMsg({
        id: 'm3',
        read: true,
        deliveredAt: '2026-12-19T10:00:05.000Z',
        readAt: '2026-12-19T10:00:20.000Z',
      })
    ),
    'seen'
  );
  assert.equal(
    getMessageReceiptState(makeMsg({ id: 'm4', read: false, readAt: '2026-12-19T10:00:20.000Z' })),
    'seen'
  );
});

test('mergeThreadMessages preserves fresher edits, deliveredAt, readAt, and reply metadata', () => {
  const prev = [
    makeMsg({
      id: 'm1',
      text: 'Old text',
      read: true,
      deliveredAt: '2026-12-19T10:00:05.000Z',
      readAt: '2026-12-19T10:00:10.000Z',
      replyToId: 'm0',
      replyToText: 'Original',
      replyToSenderName: 'Raj',
    }),
  ];
  const incoming = [
    makeMsg({
      id: 'm1',
      text: 'Updated text',
      editedAt: '2026-12-19T10:01:00.000Z',
      editCount: 1,
      read: false,
    }),
  ];
  const merged = mergeThreadMessages(prev, incoming);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].text, 'Updated text');
  assert.equal(merged[0].editCount, 1);
  assert.equal(merged[0].read, true);
  assert.equal(merged[0].deliveredAt, '2026-12-19T10:00:05.000Z');
  assert.equal(merged[0].readAt, '2026-12-19T10:00:10.000Z');
  assert.equal(merged[0].replyToId, 'm0');
  assert.equal(truncateReplySnippet('hello   world   test', 11), 'hello worl…');
});
