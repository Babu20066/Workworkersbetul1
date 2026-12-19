import React, { useEffect, useRef, useState } from 'react';
import { BellRing, Check, CheckCheck, Loader2, LogIn, MessageSquare, Send, X } from 'lucide-react';
import type { JobDirectMessage } from '../types';
import { dispatchServerPush } from '../services/pushNotificationClient';
import {
  markFirebaseChatMessageRead,
  sendFirebaseChatMessage,
  sendFirebaseNotification,
  subscribeToJobChat,
} from '../services/firebaseService';
import { formatRelativeTime } from '../utils/mediaAndAudio';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

export interface ActiveJobMessageTarget {
  jobId: string;
  jobTitle: string;
  recipientUid: string;
  recipientName: string;
}

interface JobMessageDrawerProps {
  open: boolean;
  target: ActiveJobMessageTarget | null;
  currentUid: string | null;
  currentName: string;
  incomingMessages: JobDirectMessage[];
  onClose: () => void;
  onRequireAuth?: () => void;
  onMessageSent?: (msg: JobDirectMessage, pushDelivered: number) => void;
}

const QUICK_REPLIES = [
  'On my way — reaching in 15 mins',
  'Please call when you arrive at the shop',
  'Shift confirmed for today',
  'Work completed — please review & release pay',
];

function matchesTargetThread(
  m: JobDirectMessage,
  currentUid: string,
  target: ActiveJobMessageTarget
): boolean {
  const isPair =
    (m.senderUid === currentUid && m.recipientUid === target.recipientUid) ||
    (m.senderUid === target.recipientUid && m.recipientUid === currentUid);
  if (!isPair) return false;
  if (!target.jobId || target.jobId === 'direct') return true;
  return m.jobId === target.jobId || m.jobId === 'direct';
}

function toIsoTimestamp(raw: unknown): string {
  if (!raw) return new Date().toISOString();
  if (typeof raw === 'string') return raw;
  if (typeof raw === 'number') return new Date(raw).toISOString();
  if (typeof raw === 'object' && typeof (raw as { toDate?: () => Date }).toDate === 'function') {
    try {
      return (raw as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  return new Date().toISOString();
}

function mergeThreadMessages(
  existing: JobDirectMessage[],
  incoming: JobDirectMessage[]
): JobDirectMessage[] {
  const byId = new Map<string, JobDirectMessage>();
  for (const m of existing) {
    if (m?.id) byId.set(m.id, m);
  }
  for (const m of incoming) {
    if (!m?.id) continue;
    if (byId.has(m.id)) {
      byId.set(m.id, { ...byId.get(m.id)!, ...m });
      continue;
    }
    const incomingTime = Date.parse(m.createdAt || '') || Date.now();
    const isContentDup = Array.from(byId.values()).some((ex) => {
      if (ex.senderUid !== m.senderUid || ex.text.trim() !== m.text.trim()) return false;
      const exTime = Date.parse(ex.createdAt || '') || 0;
      return Math.abs(incomingTime - exTime) < 15000;
    });
    if (!isContentDup) {
      byId.set(m.id, m);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => (Date.parse(a.createdAt || '') || 0) - (Date.parse(b.createdAt || '') || 0)
  );
}

export const JobMessageDrawer: React.FC<JobMessageDrawerProps> = ({
  open,
  target,
  currentUid,
  currentName,
  incomingMessages,
  onClose,
  onRequireAuth,
  onMessageSent,
}) => {
  const [messages, setMessages] = useState<JobDirectMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open || !target || !currentUid) {
      setMessages([]);
      setLoading(false);
      return;
    }
    let active = true;
    setMessages([]);
    setLoading(true);
    setStatusNote('');

    // Pure real-time Firebase Firestore chat subscription (auto-filtered to last 4 days)
    const unsub = subscribeToJobChat(target.jobId || 'direct', (list) => {
      if (!active) return;
      const normalized: JobDirectMessage[] = list
        .map((m) => ({
          id: String(m.id || ''),
          jobId: String(m.jobId || target.jobId || 'direct'),
          jobTitle: String(m.jobTitle || target.jobTitle || 'Direct Chat'),
          senderUid: String(m.senderUid || ''),
          senderName: String(m.senderName || 'Member'),
          recipientUid: String(m.recipientUid || ''),
          recipientName: String(m.recipientName || target.recipientName || 'Member'),
          text: String(m.text || ''),
          read: Boolean(m.read),
          createdAt: toIsoTimestamp(m.createdAt),
        }))
        .filter((m) => Boolean(m.id) && matchesTargetThread(m, currentUid, target));

      setMessages((prev) => mergeThreadMessages(prev, normalized));
      for (const msg of normalized) {
        if (msg.recipientUid === currentUid && !msg.read) {
          void markFirebaseChatMessageRead(msg.id);
        }
      }
      setLoading(false);
    });

    return () => {
      active = false;
      unsub();
    };
  }, [open, target?.jobId, target?.recipientUid, target?.jobTitle, target?.recipientName, currentUid]);

  // Merge any globally received Firebase messages for this active thread
  useEffect(() => {
    if (!open || !target || !currentUid || incomingMessages.length === 0) return;
    const relevant = incomingMessages.filter((m) =>
      matchesTargetThread(m, currentUid, target)
    );
    if (relevant.length === 0) return;

    setMessages((prev) => mergeThreadMessages(prev, relevant));
    for (const msg of relevant) {
      if (msg.recipientUid === currentUid && !msg.read) {
        void markFirebaseChatMessageRead(msg.id);
      }
    }
  }, [incomingMessages, open, target, currentUid]);

  useEffect(() => {
    if (!open) return;
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, open]);

  if (!open || !target) return null;

  const isSelfRecipient = Boolean(currentUid && currentUid === target.recipientUid);

  const handleSend = async (textToSend?: string) => {
    const clean = (textToSend ?? draft).trim();
    if (!clean || sending) return;
    if (!currentUid) {
      onRequireAuth?.();
      return;
    }
    if (isSelfRecipient) {
      setStatusNote('You cannot send a direct message to your own account.');
      return;
    }
    setSending(true);
    setStatusNote('');
    try {
      const fbRes = await sendFirebaseChatMessage({
        jobId: target.jobId || 'direct',
        jobTitle: target.jobTitle || 'Direct Chat',
        senderUid: currentUid,
        senderName: currentName || 'Work Workers Member',
        recipientUid: target.recipientUid,
        recipientName: target.recipientName,
        text: clean,
      });

      if (!fbRes.ok || !fbRes.id) {
        setStatusNote(fbRes.error || 'Message could not be sent via Firebase. Please continue with Google.');
        return;
      }

      // Send real-time Firestore notification (auto-deletes after 4 days)
      void sendFirebaseNotification({
        userId: target.recipientUid,
        senderUid: currentUid,
        title: `New message from ${currentName || 'Work Workers Member'}`,
        message: clean.slice(0, 200),
        type: 'message',
        read: false,
        jobId: target.jobId || 'direct',
        targetView: 'messages',
      }).catch(() => {});

      // Trigger closed-app mobile Web Push ONLY (no duplicate message stored on server)
      void dispatchServerPush({
        callerUid: currentUid,
        recipientUid: target.recipientUid,
        category: 'messages',
        title: `${currentName || 'Work Workers Member'} · ${target.jobTitle || 'Direct Chat'}`,
        message: clean,
        url: `/?view=my_work&job=${encodeURIComponent(target.jobId || 'direct')}`,
        jobId: target.jobId || 'direct',
        urgent: true,
        actions: [
          { action: 'open', title: 'Reply Now' },
          { action: 'dismiss', title: 'Dismiss' },
        ],
      }).catch(() => {});

      const savedMsg: JobDirectMessage = {
        id: fbRes.id,
        jobId: target.jobId || 'direct',
        jobTitle: target.jobTitle || 'Direct Chat',
        senderUid: currentUid,
        senderName: currentName || 'Work Workers Member',
        recipientUid: target.recipientUid,
        recipientName: target.recipientName,
        text: clean,
        read: false,
        createdAt: fbRes.createdAt || new Date().toISOString(),
      };

      setDraft('');
      setMessages((prev) => mergeThreadMessages(prev, [savedMsg]));
      setStatusNote('Sent · Live Firebase chat');
      onMessageSent?.(savedMsg, 0);
    } finally {
      setSending(false);
    }
  };

  return (
    <OverlayPortal>
      <div
        className={`fixed inset-0 ${OVERLAY_Z.modal} flex items-end justify-center bg-slate-950/55 backdrop-blur-xs sm:items-stretch sm:justify-end`}
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label="Direct Job Messages"
      >
        <div
          className="flex h-[88dvh] w-full flex-col overflow-hidden rounded-t-[28px] border border-white/80 bg-[#F7F9FF] shadow-2xl dark:border-white/10 dark:bg-slate-900 sm:h-full sm:max-w-md sm:rounded-none sm:border-l"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-slate-300 dark:bg-slate-700 sm:hidden" />

          {/* Clay Header */}
          <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 bg-white/85 px-5 py-4 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-[0_6px_14px_-6px_rgba(79,70,229,0.75)]">
                <MessageSquare className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                  {target.recipientName}
                </h2>
                <p className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
                  {target.jobTitle}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close direct chat"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-500 shadow-xs transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Mobile Push & Retention Notice */}
          <div className="flex items-center gap-2 border-b border-slate-200/70 bg-amber-50/80 px-5 py-2.5 text-[11px] font-medium text-amber-900 dark:border-slate-800 dark:bg-amber-950/35 dark:text-amber-200">
            <BellRing className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>Live Firebase chat · Messages auto-delete after 4 days · Push alerts on.</span>
          </div>

          {/* Body */}
          {!currentUid ? (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center space-y-4">
              <div className="w-16 h-16 rounded-[24px] bg-white dark:bg-slate-800 border-2 border-white dark:border-white/10 shadow-[0_14px_28px_-12px_rgba(79,70,229,0.45)] flex items-center justify-center">
                <MessageSquare className="w-7 h-7 text-indigo-600 dark:text-sky-400" />
              </div>
              <div className="space-y-1.5 max-w-xs">
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  Continue with Google to Chat with {target.recipientName}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Connect your Google account to send messages, coordinate shift timings, and receive instant mobile alerts.
                </p>
              </div>
              {onRequireAuth && (
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="btn-3d-royal min-h-[44px] px-6 py-2.5 rounded-2xl text-xs font-extrabold inline-flex items-center gap-2"
                >
                  <LogIn className="w-4 h-4" />
                  Continue with Google to Message
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Messages Thread */}
              <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
                {loading ? (
                  <div className="flex items-center justify-center py-12 text-xs text-slate-500">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Loading messages...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="rounded-[24px] border-2 border-dashed border-slate-200 bg-white/80 p-6 text-center dark:border-slate-800 dark:bg-slate-950/40">
                    <MessageSquare className="mx-auto h-6 w-6 text-indigo-400 dark:text-indigo-500" />
                    <p className="mt-2 text-sm font-bold text-slate-800 dark:text-slate-200">
                      Start a direct conversation
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Tap a quick reply below or type a message for {target.recipientName}.
                    </p>
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMine = m.senderUid === currentUid;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm ${
                            isMine
                              ? 'rounded-br-md bg-indigo-600 text-white'
                              : 'rounded-bl-md border border-white bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-100'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{m.text}</p>
                        </div>
                        <span className="mt-1 inline-flex items-center gap-1 px-1 text-[10px] font-mono tabular-nums text-slate-400">
                          {isMine ? 'You' : m.senderName} · {formatRelativeTime(m.createdAt)}
                          {isMine &&
                            (m.read ? (
                              <CheckCheck className="h-3 w-3 text-sky-500" aria-label="Read" />
                            ) : (
                              <Check className="h-3 w-3 text-slate-400" aria-label="Sent" />
                            ))}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={endRef} />
              </div>

              {/* Quick Replies */}
              <div className="border-t border-slate-200/70 bg-white/75 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/90">
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {QUICK_REPLIES.map((qr) => (
                    <button
                      key={qr}
                      type="button"
                      disabled={sending || isSelfRecipient}
                      onClick={() => void handleSend(qr)}
                      className="min-h-[36px] shrink-0 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-indigo-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      {qr}
                    </button>
                  ))}
                </div>
                {statusNote && (
                  <p className="mt-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    {statusNote}
                  </p>
                )}
              </div>

              {/* Composer */}
              <form
                data-no-submit-dock="true"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSend();
                }}
                className="flex items-center gap-2 border-t border-slate-200 bg-white px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] dark:border-slate-800 dark:bg-slate-900"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  disabled={isSelfRecipient}
                  maxLength={500}
                  placeholder={
                    isSelfRecipient
                      ? 'This is your own profile'
                      : `Message ${target.recipientName}...`
                  }
                  className="min-h-[44px] flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={sending || isSelfRecipient || !draft.trim()}
                  aria-label="Send message"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-400 text-slate-950 shadow-sm transition hover:bg-amber-300 disabled:opacity-40"
                >
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </OverlayPortal>
  );
};
