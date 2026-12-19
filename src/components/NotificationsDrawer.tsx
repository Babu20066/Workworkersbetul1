import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Bookmark,
  Briefcase,
  CheckCheck,
  MapPin,
  MessageSquare,
  Pin,
  Send,
  Settings2,
  ShieldCheck,
  Star,
  UserCheck,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import type { AppNotification, NotificationType } from '../types';
import { formatRelativeTime } from '../utils/mediaAndAudio';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

type NotifCategoryFilter =
  | 'all'
  | 'unread'
  | 'saved_pinned'
  | 'jobs'
  | 'messages'
  | 'payments'
  | 'reviews'
  | 'system';

interface NotificationsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: AppNotification[];
  pushStatus: NotificationPermission | 'unsupported';
  pushSubscribed?: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onEnablePush: () => Promise<void>;
  onOpenPushSettings?: () => void;
  onMarkRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onTogglePin?: (id: string) => Promise<void>;
  onToggleSave?: (id: string) => Promise<void>;
  onNavigate: (target: string, jobId?: string, notif?: AppNotification) => void;
}

function getNotificationMeta(type: NotificationType | string) {
  switch (type) {
    case 'job_accepted':
      return {
        category: 'jobs' as const,
        Icon: Briefcase,
        tone: 'text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40',
      };
    case 'job_invite':
      return {
        category: 'jobs' as const,
        Icon: Send,
        tone: 'text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40',
      };
    case 'hire_confirmed':
      return {
        category: 'jobs' as const,
        Icon: UserCheck,
        tone: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40',
      };
    case 'job_message':
    case 'message':
      return {
        category: 'messages' as const,
        Icon: MessageSquare,
        tone: 'text-violet-700 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/40',
      };
    case 'nearby_job':
      return {
        category: 'jobs' as const,
        Icon: MapPin,
        tone: 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40',
      };
    case 'payment_released':
      return {
        category: 'payments' as const,
        Icon: Wallet,
        tone: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40',
      };
    case 'new_review':
      return {
        category: 'reviews' as const,
        Icon: Star,
        tone: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40',
      };
    case 'verification_update':
      return {
        category: 'system' as const,
        Icon: ShieldCheck,
        tone: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40',
      };
    case 'dispute':
      return {
        category: 'system' as const,
        Icon: AlertTriangle,
        tone: 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40',
      };
    default:
      return {
        category: 'system' as const,
        Icon: Bell,
        tone: 'text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800',
      };
  }
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  isOpen,
  onClose,
  notifications,
  pushStatus,
  pushSubscribed,
  soundEnabled,
  onToggleSound,
  onEnablePush,
  onOpenPushSettings,
  onMarkRead,
  onMarkAllRead,
  onTogglePin,
  onToggleSave,
  onNavigate,
}) => {
  const [filter, setFilter] = useState<NotifCategoryFilter>('all');

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const pinnedSavedCount = useMemo(
    () => notifications.filter((n) => Boolean(n.pinned || n.saved)).length,
    [notifications]
  );

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (filter === 'all') return true;
      if (filter === 'unread') return !n.read;
      if (filter === 'saved_pinned') return Boolean(n.pinned || n.saved);
      return getNotificationMeta(n.type).category === filter;
    });
  }, [notifications, filter]);

  if (!isOpen) return null;

  const tabs: Array<{ id: NotifCategoryFilter; label: string }> = [
    { id: 'all', label: `All (${notifications.length})` },
    { id: 'saved_pinned', label: `Pinned & Saved (${pinnedSavedCount})` },
    { id: 'unread', label: `Unread (${unreadCount})` },
    { id: 'jobs', label: 'Jobs & Hires' },
    { id: 'messages', label: 'Messages' },
    { id: 'payments', label: 'Payments' },
    { id: 'reviews', label: 'Reviews' },
    { id: 'system', label: 'System' },
  ];

  return (
    <OverlayPortal>
      <div
        className={`fixed inset-0 ${OVERLAY_Z.drawer} flex items-end sm:items-stretch sm:justify-end bg-slate-950/45 backdrop-blur-xs`}
        onClick={onClose}
      >
      <div
        data-testid="notifications-drawer"
        className="w-full sm:max-w-md h-[90vh] sm:h-full rounded-t-3xl sm:rounded-none bg-white dark:bg-slate-900 sm:border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 sm:hidden shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Go back"
              title="Go back"
              className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <Bell className="w-4 h-4 brand-text shrink-0" />
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                  Notification Center
                </h2>
                {unreadCount > 0 && (
                  <span className="font-mono text-xs font-bold brand-text tabular-nums">
                    ({unreadCount})
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                Max 10 recent kept · Pin or Save to protect forever
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onToggleSound}
              title={soundEnabled ? 'Mute notification chime' : 'Enable notification chime'}
              aria-label={soundEnabled ? 'Mute notification chime' : 'Enable notification chime'}
              className={`min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center transition-colors ${
                soundEnabled
                  ? 'brand-soft'
                  : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void onMarkAllRead()}
                className="min-h-[36px] px-2.5 rounded-xl text-xs font-semibold brand-text hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Background Mobile Push Status Strip */}
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-2">
          <span className="text-xs text-slate-600 dark:text-slate-300">
            {pushSubscribed
              ? 'Background mobile push connected — alerts arrive even when closed.'
              : pushStatus === 'denied'
              ? 'Mobile alerts blocked in browser settings.'
              : 'Enable background push for closed-app job & message alerts.'}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {!pushSubscribed && pushStatus !== 'denied' && pushStatus !== 'unsupported' && (
              <button
                type="button"
                onClick={() => void onEnablePush()}
                className="brand-btn min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap"
              >
                Enable Push
              </button>
            )}
            {onOpenPushSettings && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPushSettings();
                }}
                className="min-h-[34px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Settings2 className="w-3.5 h-3.5" />
                Setup &amp; Test
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
          <div className="inline-flex items-center gap-1">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  filter === item.id
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Notification List */}
        <div className="flex-1 overflow-y-auto overscroll-contain divide-y divide-slate-100 dark:divide-slate-800">
          {filtered.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Bell className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-700" />
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {filter === 'unread'
                  ? 'No unread alerts'
                  : filter === 'saved_pinned'
                  ? 'No pinned or saved notifications yet'
                  : 'All caught up'}
              </div>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                {filter === 'saved_pinned'
                  ? 'Tap Pin or Save on any important alert so it stays protected even after 10+ new alerts arrive.'
                  : 'Real-time alerts for new worker applications, hire approvals, escrow releases, and reviews will show here.'}
              </p>
            </div>
          ) : (
            filtered.map((n) => {
              const { Icon, tone } = getNotificationMeta(n.type);
              const timeAgo = formatRelativeTime(n.createdAt);
              const isPinned = Boolean(n.pinned);
              const isSaved = Boolean(n.saved);

              return (
                <div
                  key={n.id}
                  data-testid={`notif-item-${n.id}`}
                  className={`px-5 py-3.5 transition-colors flex items-start gap-3 ${
                    isPinned
                      ? 'border-l-2 border-l-amber-500 bg-amber-50/45 dark:bg-amber-950/15'
                      : !n.read
                      ? 'bg-orange-50/40 dark:bg-orange-950/15'
                      : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/35'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${tone}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (!n.read) void onMarkRead(n.id);
                        onNavigate(n.targetView || (n.type === 'job_message' || (n.type as string) === 'message' ? 'chat' : n.jobId ? 'job' : 'work'), n.jobId, n);
                        onClose();
                      }}
                      className="w-full text-left space-y-0.5 group"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug group-hover:underline">
                          {n.title}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0 whitespace-nowrap">
                          {timeAgo}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {n.message}
                      </p>
                      <span className="inline-flex items-center gap-1 pt-0.5 text-[11px] font-semibold text-indigo-600 dark:text-sky-400">
                        {n.type === 'job_message' || (n.type as string) === 'message' || n.targetView === 'chat' || n.targetView === 'messages'
                          ? 'Open Chat →'
                          : n.jobId && n.jobId !== 'direct'
                          ? 'View Job Details →'
                          : n.targetView === 'wallet'
                          ? 'Open Wallet →'
                          : n.targetView === 'verification'
                          ? 'Open Verification →'
                          : n.targetView === 'subscriptions'
                          ? 'View Membership →'
                          : 'Open Details →'}
                      </span>
                    </button>

                    <div className="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {!n.read && (
                          <span className="text-[11px] font-semibold brand-text">
                            Unread
                          </span>
                        )}
                        {isPinned && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            <Pin className="w-2.5 h-2.5" />
                            Pinned
                          </span>
                        )}
                        {isSaved && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                            <Bookmark className="w-2.5 h-2.5" />
                            Saved
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 ml-auto">
                        {onTogglePin && (
                          <button
                            type="button"
                            data-testid={`notif-pin-${n.id}`}
                            aria-pressed={isPinned}
                            onClick={(e) => {
                              e.stopPropagation();
                              void onTogglePin(n.id);
                            }}
                            className={`min-h-[28px] px-2 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border transition-colors ${
                              isPinned
                                ? 'border-amber-300 dark:border-amber-700 bg-amber-100/80 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <Pin className="w-3 h-3" />
                            {isPinned ? 'Unpin' : 'Pin'}
                          </button>
                        )}
                        {onToggleSave && (
                          <button
                            type="button"
                            data-testid={`notif-save-${n.id}`}
                            aria-pressed={isSaved}
                            onClick={(e) => {
                              e.stopPropagation();
                              void onToggleSave(n.id);
                            }}
                            className={`min-h-[28px] px-2 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border transition-colors ${
                              isSaved
                                ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-100/80 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <Bookmark className="w-3 h-3" />
                            {isSaved ? 'Saved' : 'Save'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
      </div>
    </OverlayPortal>
  );
};
