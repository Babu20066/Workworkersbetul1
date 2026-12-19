import type { AppNotification } from '../types';

export const MAX_NOTIFICATIONS_PER_USER = 10;

function parseNotifTimeMs(value?: string): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function sortNotificationsByRecency(list: AppNotification[]): AppNotification[] {
  return list
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => {
      const diff = parseNotifTimeMs(b.item.createdAt) - parseNotifTimeMs(a.item.createdAt);
      if (diff !== 0) return diff;
      return a.idx - b.idx;
    })
    .map((entry) => entry.item);
}

export function sortNotificationsForDisplay(list: AppNotification[]): AppNotification[] {
  return list
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => {
      const aPinned = a.item.pinned ? 1 : 0;
      const bPinned = b.item.pinned ? 1 : 0;
      if (bPinned !== aPinned) return bPinned - aPinned;
      const diff = parseNotifTimeMs(b.item.createdAt) - parseNotifTimeMs(a.item.createdAt);
      if (diff !== 0) return diff;
      return a.idx - b.idx;
    })
    .map((entry) => entry.item);
}

/**
 * Keeps at most `maxPerUser` notifications for a single user while NEVER
 * deleting notifications that the user has pinned or saved.
 */
export function pruneNotificationsForUser(
  allNotifications: AppNotification[],
  recipientUid: string,
  maxPerUser = MAX_NOTIFICATIONS_PER_USER
): AppNotification[] {
  const cap = Math.max(1, Math.floor(maxPerUser));
  const userItems = sortNotificationsByRecency(
    allNotifications.filter((n) => n.recipientUid === recipientUid)
  );
  const protectedItems = userItems.filter((n) => Boolean(n.pinned || n.saved));
  const regularItems = userItems.filter((n) => !n.pinned && !n.saved);
  const regularLimit = Math.max(0, cap - protectedItems.length);
  const keptRegular = regularItems.slice(0, regularLimit);
  return sortNotificationsByRecency([...protectedItems, ...keptRegular]);
}

/**
 * Enforces the per-user retention policy across every recipient in a full
 * notifications collection.
 */
export function pruneAllUsersNotifications(
  allNotifications: AppNotification[],
  maxPerUser = MAX_NOTIFICATIONS_PER_USER
): AppNotification[] {
  const uids = new Set<string>();
  for (const n of allNotifications) {
    if (n && n.recipientUid) {
      uids.add(n.recipientUid);
    }
  }
  const retained: AppNotification[] = [];
  for (const uid of uids) {
    retained.push(...pruneNotificationsForUser(allNotifications, uid, maxPerUser));
  }
  return sortNotificationsByRecency(retained);
}

export function toggleNotificationPinFlag(
  list: AppNotification[],
  notifId: string,
  nextPinned?: boolean
): AppNotification[] {
  const updated = list.map((n) => {
    if (n.id !== notifId) return n;
    const pinned = nextPinned !== undefined ? nextPinned : !n.pinned;
    return { ...n, pinned };
  });
  return sortNotificationsForDisplay(updated);
}

export function toggleNotificationSaveFlag(
  list: AppNotification[],
  notifId: string,
  nextSaved?: boolean
): AppNotification[] {
  const updated = list.map((n) => {
    if (n.id !== notifId) return n;
    const saved = nextSaved !== undefined ? nextSaved : !n.saved;
    return { ...n, saved };
  });
  return sortNotificationsForDisplay(updated);
}
