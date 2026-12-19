import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BellRing,
  Check,
  CheckCheck,
  Clock,
  CornerUpLeft,
  Loader2,
  LogIn,
  MessageSquare,
  Pencil,
  Send,
  X,
} from 'lucide-react';
import type { JobDirectMessage } from '../types';
import { dispatchServerPush } from '../services/pushNotificationClient';
import {
  editFirebaseChatMessage,
  markFirebaseChatMessageDelivered,
  markFirebaseChatMessageRead,
  sendFirebaseChatMessage,
  sendFirebaseNotification,
  subscribeToJobChat,
} from '../services/firebaseService';
import {
  formatChatClockTime,
  formatEditCountdown,
  getMessageCreatedMs,
  getMessageEditTimeLeftMs,
  getMessageReceiptState,
  mergeThreadMessages,
  toIsoTimestamp,
  truncateReplySnippet,
} from '../utils/chatHelpers';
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
  backLabel?: string | null;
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

function normalizeFirebaseMessage(
  m: Record<string, unknown>,
  fallbackTarget: ActiveJobMessageTarget
): JobDirectMessage {
  return {
    id: String(m.id || ''),
    jobId: String(m.jobId || fallbackTarget.jobId || 'direct'),
    jobTitle: String(m.jobTitle || fallbackTarget.jobTitle || 'Direct Chat'),
    senderUid: String(m.senderUid || ''),
    senderName: String(m.senderName || 'Member'),
    recipientUid: String(m.recipientUid || ''),
    recipientName: String(m.recipientName || fallbackTarget.recipientName || 'Member'),
    text: String(m.text || ''),
    read: Boolean(m.read),
    deliveredAt: toIsoTimestamp(m.deliveredAt),
    readAt: toIsoTimestamp(m.readAt),
    editedAt: toIsoTimestamp(m.editedAt),
    editCount: typeof m.editCount === 'number' && m.editCount > 0 ? m.editCount : undefined,
    replyToId: typeof m.replyToId === 'string' && m.replyToId ? m.replyToId : undefined,
    replyToText: typeof m.replyToText === 'string' && m.replyToText ? m.replyToText : undefined,
    replyToSenderUid:
      typeof m.replyToSenderUid === 'string' && m.replyToSenderUid
        ? m.replyToSenderUid
        : undefined,
    replyToSenderName:
      typeof m.replyToSenderName === 'string' && m.replyToSenderName
        ? m.replyToSenderName
        : undefined,
    createdAt: toIsoTimestamp(m.createdAt) || new Date().toISOString(),
  };
}

interface ChatMessageBubbleProps {
  message: JobDirectMessage;
  isMine: boolean;
  isLatestMine: boolean;
  isHighlighted: boolean;
  isEditingThis: boolean;
  editTimeLeftMs: number;
  currentUid: string;
  recipientName: string;
  onReply: (msg: JobDirectMessage) => void;
  onStartEdit: (msg: JobDirectMessage) => void;
  onJumpToMessage: (messageId: string) => void;
}

const ChatMessageBubble = React.memo<ChatMessageBubbleProps>(
  ({
    message,
    isMine,
    isLatestMine,
    isHighlighted,
    isEditingThis,
    editTimeLeftMs,
    currentUid,
    recipientName,
    onReply,
    onStartEdit,
    onJumpToMessage,
  }) => {
    const canEdit = isMine && editTimeLeftMs > 0;
    const receiptState = isMine ? getMessageReceiptState(message) : null;
    const clockTime = formatChatClockTime(message.createdAt);
    const deliveredClock = formatChatClockTime(message.deliveredAt);
    const readClock = formatChatClockTime(message.readAt);
    const editedClock = formatChatClockTime(message.editedAt);

    const receiptTitle =
      receiptState === 'seen'
        ? `Seen${readClock ? ` at ${readClock}` : ''}`
        : receiptState === 'delivered'
          ? `Delivered${deliveredClock ? ` at ${deliveredClock}` : ''}`
          : `Sent${clockTime ? ` at ${clockTime}` : ''}`;

    const replyAuthorLabel =
      message.replyToSenderUid === currentUid
        ? 'You'
        : message.replyToSenderName || recipientName;

    return (
      <div
        id={`chat-msg-${message.id}`}
        data-testid={`chat-msg-${message.id}`}
        className={`group flex flex-col transition-all duration-300 ${
          isMine ? 'items-end' : 'items-start'
        }`}
      >
        <div
          className={`flex max-w-[90%] items-end gap-1.5 ${
            isMine ? 'flex-row' : 'flex-row-reverse'
          }`}
        >
          {/* Floating quick action buttons (Reply + 5m Edit) */}
          <div
            className={`mb-1 flex shrink-0 items-center gap-1 transition-opacity duration-150 ${
              isEditingThis
                ? 'opacity-100'
                : 'opacity-85 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100'
            }`}
          >
            <button
              type="button"
              onClick={() => onReply(message)}
              data-testid={`chat-reply-btn-${message.id}`}
              aria-label={`Reply to message from ${isMine ? 'yourself' : message.senderName}`}
              title="Reply / Tag message"
              className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200/90 bg-white/95 text-slate-600 shadow-xs transition hover:scale-105 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 active:scale-95 dark:border-slate-700 dark:bg-slate-800/95 dark:text-slate-300 dark:hover:border-sky-500/60 dark:hover:bg-slate-700 dark:hover:text-sky-300"
            >
              <CornerUpLeft className="h-3.5 w-3.5" />
            </button>

            {canEdit && (
              <button
                type="button"
                onClick={() => onStartEdit(message)}
                data-testid={`chat-edit-btn-${message.id}`}
                aria-label={`Edit message (${formatEditCountdown(editTimeLeftMs)} left)`}
                title={`Edit message (${formatEditCountdown(editTimeLeftMs)} left)`}
                className={`flex h-7 items-center gap-1 rounded-full border px-2 text-[10px] font-bold shadow-xs transition hover:scale-105 active:scale-95 ${
                  isEditingThis
                    ? 'border-amber-400 bg-amber-100 text-amber-900 dark:border-amber-500 dark:bg-amber-950/70 dark:text-amber-200'
                    : 'border-slate-200/90 bg-white/95 text-slate-600 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 dark:border-slate-700 dark:bg-slate-800/95 dark:text-slate-300 dark:hover:border-amber-500/50 dark:hover:bg-slate-700 dark:hover:text-amber-300'
                }`}
              >
                <Pencil className="h-3 w-3" />
                <span className="font-mono tabular-nums">
                  {formatEditCountdown(editTimeLeftMs)}
                </span>
              </button>
            )}
          </div>

          {/* Bubble */}
          <div
            className={`min-w-[80px] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm transition-all duration-300 ${
              isMine
                ? 'rounded-br-md bg-gradient-to-br from-indigo-600 via-indigo-600 to-blue-600 text-white shadow-[0_8px_18px_-10px_rgba(79,70,229,0.75)]'
                : 'rounded-bl-md border border-slate-200/80 bg-white text-slate-900 shadow-[0_6px_16px_-12px_rgba(15,23,42,0.22)] dark:border-slate-700/80 dark:bg-slate-800 dark:text-slate-100'
            } ${
              isHighlighted
                ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-[#F7F9FF] dark:ring-sky-400 dark:ring-offset-slate-900 scale-[1.015]'
                : ''
            } ${isEditingThis ? 'ring-2 ring-amber-400/90' : ''}`}
          >
            {/* Tagged / Quoted Reply Preview */}
            {message.replyToText && (
              <button
                type="button"
                onClick={() => message.replyToId && onJumpToMessage(message.replyToId)}
                data-testid={`chat-quote-${message.id}`}
                className={`mb-2 block w-full rounded-xl border-l-[3px] px-2.5 py-1.5 text-left transition ${
                  isMine
                    ? 'border-amber-300 bg-white/15 text-indigo-50 hover:bg-white/25'
                    : 'border-indigo-500 bg-indigo-50/85 text-slate-700 hover:bg-indigo-100/80 dark:border-sky-400 dark:bg-slate-900/75 dark:text-slate-200 dark:hover:bg-slate-900'
                }`}
              >
                <span
                  className={`block text-[10px] font-extrabold tracking-wide ${
                    isMine
                      ? 'text-amber-200'
                      : 'text-indigo-700 dark:text-sky-300'
                  }`}
                >
                  {replyAuthorLabel}
                </span>
                <span className="line-clamp-2 block text-[11px] opacity-90">
                  {message.replyToText}
                </span>
              </button>
            )}

            <p className="whitespace-pre-wrap break-words">{message.text}</p>

            {/* Edited pill inside bubble */}
            {(message.editedAt || (message.editCount && message.editCount > 0)) && (
              <span
                title={editedClock ? `Edited at ${editedClock}` : 'Edited'}
                data-testid={`chat-edited-${message.id}`}
                className={`mt-1 inline-block text-[10px] italic ${
                  isMine ? 'text-indigo-100/80' : 'text-slate-400 dark:text-slate-400'
                }`}
              >
                (edited)
              </span>
            )}
          </div>
        </div>

        {/* Footer Meta + Delivery/Seen Receipt */}
        <span className="mt-1 inline-flex items-center gap-1.5 px-1 text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
          <span>
            {isMine ? 'You' : message.senderName} · {clockTime || formatRelativeTime(message.createdAt)}
          </span>
          {isMine && receiptState && (
            <span
              title={receiptTitle}
              aria-label={receiptTitle}
              data-testid={`chat-receipt-${message.id}`}
              data-receipt-state={receiptState}
              className="inline-flex items-center gap-0.5 font-sans font-semibold"
            >
              {receiptState === 'seen' ? (
                <>
                  <CheckCheck className="h-3.5 w-3.5 text-sky-500" />
                  {isLatestMine && (
                    <span className="text-[10px] text-sky-600 dark:text-sky-400">
                      Seen{readClock ? ` ${readClock}` : ''}
                    </span>
                  )}
                </>
              ) : receiptState === 'delivered' ? (
                <>
                  <CheckCheck className="h-3.5 w-3.5 text-slate-400 dark:text-slate-400" />
                  {isLatestMine && (
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      Delivered
                    </span>
                  )}
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                  {isLatestMine && (
                    <span className="text-[10px] text-slate-400 dark:text-slate-500">Sent</span>
                  )}
                </>
              )}
            </span>
          )}
        </span>
      </div>
    );
  }
);
ChatMessageBubble.displayName = 'ChatMessageBubble';

export const JobMessageDrawer: React.FC<JobMessageDrawerProps> = ({
  open,
  target,
  currentUid,
  currentName,
  incomingMessages,
  onClose,
  backLabel,
  onRequireAuth,
  onMessageSent,
}) => {
  const [messages, setMessages] = useState<JobDirectMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [statusTone, setStatusTone] = useState<'ok' | 'warn'>('ok');
  const [replyingTo, setReplyingTo] = useState<JobDirectMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<JobDirectMessage | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const prevMsgCountRef = useRef<number>(0);

  // Clear ephemeral composer state when closing or switching threads
  useEffect(() => {
    setReplyingTo(null);
    setEditingMsg(null);
    setDraft('');
    setStatusNote('');
    setHighlightedId(null);
    prevMsgCountRef.current = 0;
  }, [open, target?.jobId, target?.recipientUid]);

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

    const unsub = subscribeToJobChat(target.jobId || 'direct', (list) => {
      if (!active) return;
      const normalized = list
        .map((m) => normalizeFirebaseMessage(m, target))
        .filter((m) => Boolean(m.id) && matchesTargetThread(m, currentUid, target));

      setMessages((prev) => mergeThreadMessages(prev, normalized));
      for (const msg of normalized) {
        if (msg.recipientUid === currentUid) {
          if (!msg.read) {
            void markFirebaseChatMessageRead(msg.id, Boolean(msg.deliveredAt));
          } else if (!msg.deliveredAt) {
            void markFirebaseChatMessageDelivered(msg.id);
          }
        }
      }
      setLoading(false);
    });

    return () => {
      active = false;
      unsub();
    };
  }, [open, target?.jobId, target?.recipientUid, target?.jobTitle, target?.recipientName, currentUid]);

  // Merge globally received Firebase messages for this active thread
  useEffect(() => {
    if (!open || !target || !currentUid || incomingMessages.length === 0) return;
    const relevant = incomingMessages.filter((m) =>
      matchesTargetThread(m, currentUid, target)
    );
    if (relevant.length === 0) return;

    setMessages((prev) => mergeThreadMessages(prev, relevant));
    for (const msg of relevant) {
      if (msg.recipientUid === currentUid && !msg.read) {
        void markFirebaseChatMessageRead(msg.id, Boolean(msg.deliveredAt));
      }
    }
  }, [incomingMessages, open, target, currentUid]);

  // Conditional 1-second timer: ONLY runs when drawer is open and user still has an editable message (<5m old)
  const hasEditableMessage = useMemo(() => {
    if (!open || !currentUid) return false;
    return messages.some(
      (m) => m.senderUid === currentUid && getMessageEditTimeLeftMs(m.createdAt, nowMs) > 0
    );
  }, [open, currentUid, messages, nowMs]);

  useEffect(() => {
    if (!hasEditableMessage) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [hasEditableMessage]);

  // Auto-cancel edit mode if 5-minute window expires while typing
  useEffect(() => {
    if (!editingMsg) return;
    const left = getMessageEditTimeLeftMs(editingMsg.createdAt, nowMs);
    if (left <= 0) {
      setEditingMsg(null);
      setStatusTone('warn');
      setStatusNote('5-minute edit window expired for that message.');
    }
  }, [editingMsg, nowMs]);

  // Clean up highlight timeout on unmount
  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  // Smooth auto-scroll ONLY when drawer opens or new messages arrive (never jumps on edits/receipt updates)
  useEffect(() => {
    if (!open) return;
    if (messages.length > prevMsgCountRef.current) {
      endRef.current?.scrollIntoView({ behavior: prevMsgCountRef.current === 0 ? 'auto' : 'smooth' });
    }
    prevMsgCountRef.current = messages.length;
  }, [messages.length, open]);

  const latestMineId = useMemo(() => {
    if (!currentUid) return null;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].senderUid === currentUid) return messages[i].id;
    }
    return null;
  }, [messages, currentUid]);

  const handleReply = useCallback((msg: JobDirectMessage) => {
    setEditingMsg(null);
    setReplyingTo(msg);
    setStatusNote('');
    requestAnimationFrame(() => inputRef.current?.focus());
  }, []);

  const handleStartEdit = useCallback(
    (msg: JobDirectMessage) => {
      const left = getMessageEditTimeLeftMs(msg.createdAt, Date.now());
      if (left <= 0) {
        setStatusTone('warn');
        setStatusNote('Messages can only be edited within 5 minutes of sending.');
        return;
      }
      setReplyingTo(null);
      setEditingMsg(msg);
      setDraft(msg.text);
      setStatusNote('');
      requestAnimationFrame(() => inputRef.current?.focus());
    },
    []
  );

  const handleJumpToMessage = useCallback((messageId: string) => {
    const el = document.getElementById(`chat-msg-${messageId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedId(messageId);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedId(null);
      highlightTimerRef.current = null;
    }, 1500);
  }, []);

  const cancelComposerMode = useCallback(() => {
    setReplyingTo(null);
    if (editingMsg) {
      setEditingMsg(null);
      setDraft('');
    }
  }, [editingMsg]);

  if (!open || !target) return null;

  const isSelfRecipient = Boolean(currentUid && currentUid === target.recipientUid);
  const editingTimeLeftMs = editingMsg ? getMessageEditTimeLeftMs(editingMsg.createdAt, nowMs) : 0;

  const handleSubmit = async (textToSend?: string) => {
    const clean = (textToSend ?? draft).trim();
    if (!clean || sending) return;
    if (!currentUid) {
      onRequireAuth?.();
      return;
    }
    if (isSelfRecipient) {
      setStatusTone('warn');
      setStatusNote('You cannot send a direct message to your own account.');
      return;
    }

    // Branch 1: Save edited message (strict 5-minute window)
    if (editingMsg && !textToSend) {
      const createdAtMs = getMessageCreatedMs(editingMsg);
      if (Date.now() - createdAtMs > 5 * 60 * 1000) {
        setEditingMsg(null);
        setStatusTone('warn');
        setStatusNote('Edit window expired (5-minute limit reached).');
        return;
      }
      if (clean === editingMsg.text.trim()) {
        setEditingMsg(null);
        setDraft('');
        return;
      }
      setSending(true);
      setStatusNote('');
      try {
        const res = await editFirebaseChatMessage({
          chatId: editingMsg.id,
          newText: clean,
          createdAtMs,
          currentEditCount: editingMsg.editCount,
        });
        if (!res.ok) {
          setStatusTone('warn');
          setStatusNote(res.error || 'Could not edit message.');
          return;
        }
        const editedIso = res.editedAt || new Date().toISOString();
        setMessages((prev) =>
          prev.map((m) =>
            m.id === editingMsg.id
              ? { ...m, text: clean, editedAt: editedIso, editCount: res.editCount || (m.editCount || 0) + 1 }
              : m
          )
        );
        setEditingMsg(null);
        setDraft('');
        setStatusTone('ok');
        setStatusNote('Message edited');
      } finally {
        setSending(false);
      }
      return;
    }

    // Branch 2: Send new message (optionally tagged/replying to another message)
    setSending(true);
    setStatusNote('');
    const replySnapshot = !textToSend && replyingTo ? replyingTo : null;

    try {
      const fbRes = await sendFirebaseChatMessage({
        jobId: target.jobId || 'direct',
        jobTitle: target.jobTitle || 'Direct Chat',
        senderUid: currentUid,
        senderName: currentName || 'Work Workers Member',
        recipientUid: target.recipientUid,
        recipientName: target.recipientName,
        text: clean,
        ...(replySnapshot
          ? {
              replyToId: replySnapshot.id,
              replyToText: truncateReplySnippet(replySnapshot.text, 200),
              replyToSenderUid: replySnapshot.senderUid,
              replyToSenderName: replySnapshot.senderName,
            }
          : {}),
      });

      if (!fbRes.ok || !fbRes.id) {
        setStatusTone('warn');
        setStatusNote(
          fbRes.error || 'Message could not be sent via Firebase. Please continue with Google.'
        );
        return;
      }

      const chatJobId = target.jobId || 'direct';
      const chatJobTitle = target.jobTitle || 'Direct Chat';
      const senderLabel = currentName || 'Work Workers Member';
      const chatDeepLink = `/?view=chat&job=${encodeURIComponent(chatJobId)}&peer=${encodeURIComponent(
        currentUid
      )}&peerName=${encodeURIComponent(senderLabel)}&jobTitle=${encodeURIComponent(chatJobTitle)}`;

      void sendFirebaseNotification({
        userId: target.recipientUid,
        senderUid: currentUid,
        senderName: senderLabel,
        title: `New message from ${senderLabel}`,
        message: clean.slice(0, 200),
        type: 'job_message',
        read: false,
        jobId: chatJobId,
        jobTitle: chatJobTitle,
        targetView: 'chat',
      }).catch(() => {});

      void dispatchServerPush({
        callerUid: currentUid,
        recipientUid: target.recipientUid,
        category: 'messages',
        type: 'job_message',
        senderUid: currentUid,
        senderName: senderLabel,
        jobTitle: chatJobTitle,
        targetView: 'chat',
        title: `${senderLabel} · ${chatJobTitle}`,
        message: clean,
        url: chatDeepLink,
        jobId: chatJobId,
        urgent: true,
        actions: [
          { action: 'open', title: 'Reply Now' },
          { action: 'dismiss', title: 'Dismiss' },
        ],
      }).catch(() => {});

      const savedMsg: JobDirectMessage = {
        id: fbRes.id,
        jobId: chatJobId,
        jobTitle: chatJobTitle,
        senderUid: currentUid,
        senderName: senderLabel,
        recipientUid: target.recipientUid,
        recipientName: target.recipientName,
        text: clean,
        read: false,
        createdAt: fbRes.createdAt || new Date().toISOString(),
        ...(replySnapshot
          ? {
              replyToId: replySnapshot.id,
              replyToText: truncateReplySnippet(replySnapshot.text, 200),
              replyToSenderUid: replySnapshot.senderUid,
              replyToSenderName: replySnapshot.senderName,
            }
          : {}),
      };

      setNowMs(Date.now());
      setDraft('');
      setReplyingTo(null);
      setMessages((prev) => mergeThreadMessages(prev, [savedMsg]));
      setStatusTone('ok');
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
          className="flex h-[88dvh] w-full flex-col overflow-hidden rounded-t-[28px] border border-white/80 bg-[#F4F7FF] shadow-2xl dark:border-white/10 dark:bg-slate-900 sm:h-full sm:max-w-md sm:rounded-none sm:border-l"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-slate-300 dark:bg-slate-700 sm:hidden" />

          {/* Header */}
          <div className="flex items-center justify-between gap-2.5 border-b border-slate-200/80 bg-white/90 px-4 py-3.5 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-950/70">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                aria-label={backLabel ? `Back to ${backLabel}` : 'Go back'}
                title={backLabel ? `Back to ${backLabel}` : 'Go back'}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-600 shadow-xs transition hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <ArrowLeft className="h-4.5 w-4.5" />
              </button>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white shadow-[0_6px_14px_-6px_rgba(79,70,229,0.75)]">
                <MessageSquare className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                  {target.recipientName}
                </h2>
                <p className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
                  {backLabel ? `Back to ${backLabel} · ${target.jobTitle}` : target.jobTitle}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close direct chat"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-500 shadow-xs transition hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Info Strip */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 bg-gradient-to-r from-indigo-50/90 via-sky-50/70 to-amber-50/80 px-4 py-2 text-[11px] font-medium text-slate-700 dark:border-slate-800 dark:from-indigo-950/40 dark:via-slate-900 dark:to-amber-950/30 dark:text-slate-300">
            <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
              <BellRing className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-sky-400" />
              <span className="truncate">Live receipts · Reply/Tag · 5m Edit</span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
              <Check className="h-3 w-3" />
              <CheckCheck className="h-3 w-3 text-sky-500" />
              <span>4d auto-clean</span>
            </span>
          </div>

          {/* Body */}
          {!currentUid ? (
            <div className="flex flex-1 flex-col items-center justify-center space-y-4 p-6 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-[24px] border-2 border-white bg-white shadow-[0_14px_28px_-12px_rgba(79,70,229,0.45)] dark:border-white/10 dark:bg-slate-800">
                <MessageSquare className="h-7 w-7 text-indigo-600 dark:text-sky-400" />
              </div>
              <div className="max-w-xs space-y-1.5">
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  Continue with Google to Chat with {target.recipientName}
                </h3>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Connect your Google account to send messages, see delivered/seen receipts, tag replies, and receive instant mobile alerts.
                </p>
              </div>
              {onRequireAuth && (
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="btn-3d-royal inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-6 py-2.5 text-xs font-extrabold"
                >
                  <LogIn className="h-4 w-4" />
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
                  <div className="rounded-[24px] border-2 border-dashed border-slate-200 bg-white/85 p-6 text-center dark:border-slate-800 dark:bg-slate-950/40">
                    <MessageSquare className="mx-auto h-6 w-6 text-indigo-400 dark:text-indigo-500" />
                    <p className="mt-2 text-sm font-bold text-slate-800 dark:text-slate-200">
                      Start a direct conversation
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Tap a quick reply below or message {target.recipientName}. You can tag any message to reply and edit sent messages for 5 minutes.
                    </p>
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMine = m.senderUid === currentUid;
                    return (
                      <ChatMessageBubble
                        key={m.id}
                        message={m}
                        isMine={isMine}
                        isLatestMine={m.id === latestMineId}
                        isHighlighted={highlightedId === m.id}
                        isEditingThis={editingMsg?.id === m.id}
                        editTimeLeftMs={isMine ? getMessageEditTimeLeftMs(m.createdAt, nowMs) : 0}
                        currentUid={currentUid}
                        recipientName={target.recipientName}
                        onReply={handleReply}
                        onStartEdit={handleStartEdit}
                        onJumpToMessage={handleJumpToMessage}
                      />
                    );
                  })
                )}
                <div ref={endRef} />
              </div>

              {/* Quick Replies (hidden during active edit mode to keep focus crisp) */}
              {!editingMsg && (
                <div className="border-t border-slate-200/70 bg-white/75 px-4 py-2 dark:border-slate-800 dark:bg-slate-900/90">
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {QUICK_REPLIES.map((qr) => (
                      <button
                        key={qr}
                        type="button"
                        disabled={sending || isSelfRecipient}
                        onClick={() => void handleSubmit(qr)}
                        className="min-h-[34px] shrink-0 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-indigo-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        {qr}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Active Reply / Edit Context Banner */}
              {(replyingTo || editingMsg) && (
                <div
                  data-testid={editingMsg ? 'chat-editing-banner' : 'chat-replying-banner'}
                  className={`flex items-center justify-between gap-2.5 border-t px-4 py-2 ${
                    editingMsg
                      ? 'border-amber-200 bg-amber-50/95 text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-100'
                      : 'border-indigo-200/80 bg-indigo-50/95 text-indigo-950 dark:border-indigo-800/60 dark:bg-indigo-950/45 dark:text-indigo-100'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <div
                      className={`h-8 w-1 shrink-0 rounded-full ${
                        editingMsg ? 'bg-amber-500' : 'bg-indigo-600 dark:bg-sky-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-[11px] font-extrabold">
                        {editingMsg ? (
                          <>
                            <Pencil className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                            <span>Editing message</span>
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-200/80 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-amber-900 dark:bg-amber-900/70 dark:text-amber-200">
                              <Clock className="h-2.5 w-2.5" />
                              {formatEditCountdown(editingTimeLeftMs)}
                            </span>
                          </>
                        ) : (
                          <>
                            <CornerUpLeft className="h-3 w-3 text-indigo-600 dark:text-sky-400" />
                            <span>
                              Replying to{' '}
                              {replyingTo?.senderUid === currentUid
                                ? 'You'
                                : replyingTo?.senderName || target.recipientName}
                            </span>
                          </>
                        )}
                      </p>
                      <p className="truncate text-[11px] opacity-80">
                        {truncateReplySnippet((editingMsg || replyingTo)?.text || '', 90)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={cancelComposerMode}
                    aria-label={editingMsg ? 'Cancel editing' : 'Cancel reply'}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {statusNote && (
                <div
                  className={`border-t border-slate-200/60 px-4 py-1 text-[11px] font-semibold dark:border-slate-800 ${
                    statusTone === 'warn'
                      ? 'bg-amber-50/70 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300'
                      : 'bg-white/80 text-emerald-700 dark:bg-slate-900 dark:text-emerald-400'
                  }`}
                >
                  {statusNote}
                </div>
              )}

              {/* Composer */}
              <form
                data-no-submit-dock="true"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSubmit();
                }}
                className="flex items-center gap-2 border-t border-slate-200 bg-white px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] dark:border-slate-800 dark:bg-slate-900"
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && (editingMsg || replyingTo)) {
                      e.stopPropagation();
                      cancelComposerMode();
                    }
                  }}
                  disabled={isSelfRecipient}
                  maxLength={1000}
                  placeholder={
                    isSelfRecipient
                      ? 'This is your own profile'
                      : editingMsg
                        ? 'Edit your message...'
                        : replyingTo
                          ? `Reply to ${replyingTo.senderUid === currentUid ? 'yourself' : replyingTo.senderName}...`
                          : `Message ${target.recipientName}...`
                  }
                  className={`min-h-[44px] flex-1 rounded-2xl border bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:bg-slate-800 dark:text-white ${
                    editingMsg
                      ? 'border-amber-400 focus:border-amber-500'
                      : 'border-slate-200 focus:border-indigo-400 dark:border-slate-700'
                  }`}
                />
                <button
                  type="submit"
                  disabled={sending || isSelfRecipient || !draft.trim()}
                  aria-label={editingMsg ? 'Save edited message' : 'Send message'}
                  className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-sm transition disabled:opacity-40 ${
                    editingMsg
                      ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                      : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                  }`}
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : editingMsg ? (
                    <Check className="h-4.5 w-4.5" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </OverlayPortal>
  );
};
