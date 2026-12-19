import assert from 'node:assert/strict';
import test from 'node:test';
import type { AppNotification } from '../types';
import {
  MAX_NOTIFICATIONS_PER_USER,
  pruneAllUsersNotifications,
  pruneNotificationsForUser,
  sortNotificationsForDisplay,
  toggleNotificationPinFlag,
  toggleNotificationSaveFlag,
} from './notifications.ts';

function makeNotif(
  idx: number,
  overrides: Partial<AppNotification> = {}
): AppNotification {
  const minute = String(idx).padStart(2, '0');
  return {
    id: `notif_${idx}`,
    recipientUid: 'worker_1',
    senderUid: 'emp_1',
    type: 'job_accepted',
    title: `Alert ${idx}`,
    message: `Message body ${idx}`,
    read: false,
    pinned: false,
    saved: false,
    createdAt: `2026-12-17T10:${minute}:00.000Z`,
    ...overrides,
  };
}

test('pruneNotificationsForUser retains newest 10 alerts per user when unpinned/unsaved', () => {
  const list = Array.from({ length: 14 }, (_, i) => makeNotif(i + 1));
  const pruned = pruneNotificationsForUser(list, 'worker_1', MAX_NOTIFICATIONS_PER_USER);

  assert.equal(pruned.length, 10);
  assert.deepEqual(
    pruned.map((n) => n.id),
    [
      'notif_14',
      'notif_13',
      'notif_12',
      'notif_11',
      'notif_10',
      'notif_9',
      'notif_8',
      'notif_7',
      'notif_6',
      'notif_5',
    ]
  );
});

test('pruneNotificationsForUser never deletes pinned or saved notifications even when new alerts exceed 10', () => {
  const list = [
    makeNotif(1, { pinned: true }),
    makeNotif(2, { saved: true }),
    makeNotif(3, { pinned: true, saved: true }),
    ...Array.from({ length: 12 }, (_, i) => makeNotif(i + 4)),
  ];

  const pruned = pruneNotificationsForUser(list, 'worker_1', 10);
  assert.equal(pruned.length, 10);

  const ids = new Set(pruned.map((n) => n.id));
  assert.equal(ids.has('notif_1'), true);
  assert.equal(ids.has('notif_2'), true);
  assert.equal(ids.has('notif_3'), true);
  // Remaining 7 slots hold the newest regular alerts (notif_9 .. notif_15)
  assert.equal(ids.has('notif_15'), true);
  assert.equal(ids.has('notif_9'), true);
  assert.equal(ids.has('notif_8'), false);
});

test('pruneNotificationsForUser preserves all protected messages even if more than 10 are saved or pinned', () => {
  const list = [
    ...Array.from({ length: 11 }, (_, i) => makeNotif(i + 1, { saved: true })),
    makeNotif(12),
    makeNotif(13),
  ];

  const pruned = pruneNotificationsForUser(list, 'worker_1', 10);
  assert.equal(pruned.length, 11);
  assert.equal(pruned.every((n) => n.saved), true);
});

test('pruneAllUsersNotifications isolates max-10 budget independently per user', () => {
  const userA = Array.from({ length: 13 }, (_, i) =>
    makeNotif(i + 1, { id: `a_${i + 1}`, recipientUid: 'user_a' })
  );
  const userB = Array.from({ length: 12 }, (_, i) =>
    makeNotif(i + 1, { id: `b_${i + 1}`, recipientUid: 'user_b' })
  );

  const pruned = pruneAllUsersNotifications([...userA, ...userB], 10);
  assert.equal(pruned.filter((n) => n.recipientUid === 'user_a').length, 10);
  assert.equal(pruned.filter((n) => n.recipientUid === 'user_b').length, 10);
});

test('sortNotificationsForDisplay places pinned alerts at the top while keeping newest-first order', () => {
  const list = [
    makeNotif(1, { pinned: false }),
    makeNotif(2, { pinned: true }),
    makeNotif(3, { saved: true }),
    makeNotif(4, { pinned: true }),
  ];

  const sorted = sortNotificationsForDisplay(list);
  assert.deepEqual(
    sorted.map((n) => n.id),
    ['notif_4', 'notif_2', 'notif_3', 'notif_1']
  );

  const toggled = toggleNotificationPinFlag(sorted, 'notif_1', true);
  assert.deepEqual(
    toggled.map((n) => n.id),
    ['notif_4', 'notif_2', 'notif_1', 'notif_3']
  );

  const savedList = toggleNotificationSaveFlag(toggled, 'notif_1', true);
  assert.equal(savedList.find((n) => n.id === 'notif_1')?.saved, true);
});
