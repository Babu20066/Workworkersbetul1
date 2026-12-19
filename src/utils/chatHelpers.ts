import type { JobDirectMessage } from '../types.ts';

/** Maximum time allowed to edit a sent message (5 minutes). */
export const CHAT_EDIT_WINDOW_MS = 5 * 60 * 1000;

export type ChatReceiptState = 'sent' | 'delivered' | 'seen';

export function toIsoTimestamp(raw: unknown): string | undefined {
  if (!raw) return undefined;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    return Number.isFinite(Date.parse(trimmed)) ? trimmed : undefined;
  }
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? new Date(raw).toISOString() : undefined;
  }
  if (typeof raw === 'object' && typeof (raw as { toDate?: () => Date }).toDate === 'function') {
    try {
      return (raw as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return undefined;
    }
  }
  if (typeof raw === 'object' && typeof (raw as { toMillis?: () => number }).toMillis === 'function') {
    try {
      const ms = (raw as { toMillis: () => number }).toMillis();
      return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function getMessageCreatedMs(msg: Pick<JobDirectMessage, 'createdAt'>): number {
  const parsed = Date.parse(msg.createdAt || '');
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Returns remaining milliseconds inside the 5-minute edit window (0 if expired or invalid).
 */
export function getMessageEditTimeLeftMs(
  createdAt: string,
  nowMs: number = Date.now()
): number {
  const createdMs = Date.parse(createdAt || '');
  if (!Number.isFinite(createdMs) || createdMs <= 0) return 0;
  const elapsed = nowMs - createdMs;
  if (elapsed < 0) return CHAT_EDIT_WINDOW_MS;
  return Math.max(0, CHAT_EDIT_WINDOW_MS - elapsed);
}

/**
 * True only when the message belongs to `currentUid` and is within 5 minutes of sending.
 */
export function canEditChatMessage(
  msg: Pick<JobDirectMessage, 'senderUid' | 'createdAt'>,
  currentUid: string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!currentUid || msg.senderUid !== currentUid) return false;
  return getMessageEditTimeLeftMs(msg.createdAt, nowMs) > 0;
}

export function formatEditCountdown(msLeft: number): string {
  const totalSec = Math.max(0, Math.ceil(msLeft / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function getMessageReceiptState(
  msg: Pick<JobDirectMessage, 'read' | 'readAt' | 'deliveredAt'>
): ChatReceiptState {
  if (msg.read || Boolean(msg.readAt)) return 'seen';
  if (Boolean(msg.deliveredAt)) return 'delivered';
  return 'sent';
}

export function formatChatClockTime(iso?: string): string {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function truncateReplySnippet(text: string, maxLen = 90): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

/**
 * Merges two snapshots of messages for a thread, preserving the freshest delivery,
 * read, edit, and reply metadata without dropping optimistic messages.
 */
export function mergeThreadMessages(
  existing: JobDirectMessage[],
  incoming: JobDirectMessage[]
): JobDirectMessage[] {
  const byId = new Map<string, JobDirectMessage>();

  const combine = (prev: JobDirectMessage, next: JobDirectMessage): JobDirectMessage => {
    const prevEditMs = prev.editedAt ? Date.parse(prev.editedAt) || 0 : 0;
    const nextEditMs = next.editedAt ? Date.parse(next.editedAt) || 0 : 0;
    const useNextText =
      nextEditMs > prevEditMs ||
      (next.editCount || 0) > (prev.editCount || 0) ||
      (nextEditMs === prevEditMs && Boolean(next.text));

    return {
      ...prev,
      ...next,
      text: useNextText ? next.text : prev.text,
      editedAt: nextEditMs >= prevEditMs ? next.editedAt || prev.editedAt : prev.editedAt,
      editCount: Math.max(prev.editCount || 0, next.editCount || 0) || undefined,
      read: Boolean(prev.read || next.read),
      readAt: next.readAt || prev.readAt,
      deliveredAt: next.deliveredAt || prev.deliveredAt,
      replyToId: next.replyToId || prev.replyToId,
      replyToText: next.replyToText || prev.replyToText,
      replyToSenderUid: next.replyToSenderUid || prev.replyToSenderUid,
      replyToSenderName: next.replyToSenderName || prev.replyToSenderName,
      createdAt: prev.createdAt || next.createdAt,
    };
  };

  for (const m of existing) {
    if (m?.id) byId.set(m.id, m);
  }
  for (const m of incoming) {
    if (!m?.id) continue;
    const prev = byId.get(m.id);
    if (prev) {
      byId.set(m.id, combine(prev, m));
      continue;
    }
    const incomingTime = Date.parse(m.createdAt || '') || Date.now();
    const isContentDup = Array.from(byId.values()).some((ex) => {
      if (ex.senderUid !== m.senderUid || ex.text.trim() !== m.text.trim()) return false;
      const exTime = Date.parse(ex.createdAt || '') || 0;
      return Math.abs(incomingTime - exTime) < 15000 && ex.id.startsWith('tmp_');
    });
    if (!isContentDup) {
      byId.set(m.id, m);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => (Date.parse(a.createdAt || '') || 0) - (Date.parse(b.createdAt || '') || 0)
  );
}
