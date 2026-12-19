import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  UserCircle,
  Zap,
} from 'lucide-react';
import type {
  InstantReferralQueueItem,
  InstantReferralRules,
  InstantReferralTransferRecord,
  PublicProfile,
} from '../types';
import {
  DEFAULT_INSTANT_REFERRAL_RULES,
  formatGuardReasonLabel,
  sanitizeInstantReferralRules,
} from '../services/instantReferralEngine';
import { formatINR } from '../utils/geo';

interface AdminInstantReferralsPanelProps {
  transfers: InstantReferralTransferRecord[];
  rules: InstantReferralRules;
  retryQueue: InstantReferralQueueItem[];
  profiles: PublicProfile[];
  loading?: boolean;
  onSaveRules: (nextRules: InstantReferralRules, syncProToCommerce: boolean) => Promise<void>;
  onFlushRetryQueue: () => Promise<void>;
  onSyncCoreLedger: () => Promise<void>;
  onReconcileMissed: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onInspectMember?: (uid: string) => void;
}

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  return new Date(ms).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function levelLabel(rec: InstantReferralTransferRecord): string {
  if (rec.recipientRole === 'referred_buyer' || rec.referralLevel === 0) {
    return rec.triggerType === 'signup' ? 'Welcome' : 'Buyer Bonus';
  }
  return `Level ${rec.referralLevel}`;
}

export const AdminInstantReferralsPanel: React.FC<AdminInstantReferralsPanelProps> = ({
  transfers,
  rules,
  retryQueue,
  loading = false,
  onSaveRules,
  onFlushRetryQueue,
  onSyncCoreLedger,
  onReconcileMissed,
  onRefresh,
  onInspectMember,
}) => {
  const [subView, setSubView] = useState<'monitor' | 'rules'>('monitor');
  const [search, setSearch] = useState('');
  const [triggerFilter, setTriggerFilter] = useState<'all' | 'signup' | 'pro_plan'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'credited' | 'retrying' | 'blocked'>('all');

  const [draftRules, setDraftRules] = useState<InstantReferralRules>(() =>
    sanitizeInstantReferralRules(rules)
  );
  const [syncProToCommerce, setSyncProToCommerce] = useState(true);
  const [savingRules, setSavingRules] = useState(false);
  const [busyAction, setBusyAction] = useState<'retry' | 'sync' | 'reconcile' | 'refresh' | null>(
    null
  );
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setDraftRules(sanitizeInstantReferralRules(rules));
  }, [rules]);

  const metrics = useMemo(() => {
    let totalCredited = 0;
    let signupCredited = 0;
    let proCredited = 0;
    let creditedCount = 0;
    let blockedCount = 0;
    let pendingCoreSync = 0;
    let syncedCoreCount = 0;

    for (const r of transfers) {
      if (!r) continue;
      if (r.status === 'blocked') {
        blockedCount++;
        continue;
      }
      if (r.status === 'credited') {
        creditedCount++;
        totalCredited += r.amount;
        if (r.triggerType === 'signup') signupCredited += r.amount;
        else proCredited += r.amount;
        if (r.syncedToCoreWallet || r.settlementChannel === 'server_commission') {
          syncedCoreCount++;
        } else {
          pendingCoreSync++;
        }
      }
    }

    return {
      totalCredited: Math.round(totalCredited * 100) / 100,
      signupCredited: Math.round(signupCredited * 100) / 100,
      proCredited: Math.round(proCredited * 100) / 100,
      creditedCount,
      blockedCount,
      pendingCoreSync,
      syncedCoreCount,
      queuedCount: retryQueue.length,
    };
  }, [transfers, retryQueue]);

  const filteredTransfers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transfers.filter((r) => {
      if (!r) return false;
      if (triggerFilter !== 'all' && r.triggerType !== triggerFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (q) {
        const hay = [
          r.referredName,
          r.recipientName,
          r.referralCodeUsed,
          r.coreWalletRef,
          r.eventKey,
          r.guardReason || '',
          r.planName || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transfers, search, triggerFilter, statusFilter]);

  const maxPerSignupTotal =
    (draftRules.signupBonusEnabled
      ? draftRules.signupL1Inr +
        draftRules.signupL2Inr +
        draftRules.signupL3Inr +
        draftRules.signupWelcomeInr
      : 0);

  const maxProTotalPct = draftRules.proBonusEnabled
    ? draftRules.proL1Pct +
      draftRules.proL2Pct +
      draftRules.proL3Pct +
      draftRules.proBuyerBonusPct
    : 0;

  const runAction = async (
    key: 'retry' | 'sync' | 'reconcile' | 'refresh',
    fn: () => Promise<void>,
    okMsg: string
  ) => {
    setBusyAction(key);
    setFeedback(null);
    try {
      await fn();
      setFeedback({ tone: 'success', text: okMsg });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Operation failed. Please try again.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveRulesSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRules(true);
    setFeedback(null);
    try {
      const cleaned = sanitizeInstantReferralRules(draftRules);
      await onSaveRules(cleaned, syncProToCommerce);
      setFeedback({
        tone: 'success',
        text: 'Instant referral rules saved live across all clients without Apps Script redeploy.',
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to save instant referral rules.',
      });
    } finally {
      setSavingRules(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Single-Line Command Toolbar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <h2 className="text-base sm:text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Instant Background Referral Engine
              </h2>
              <span
                className={`text-xs font-medium inline-flex items-center gap-1.5 ml-1 ${
                  rules.enabled
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    rules.enabled ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                />
                {rules.enabled ? 'Active' : 'Paused'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Automatic 3-level instant wallet settlement on referral code signup and Pro plan activation with strict anti-abuse protection.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-0.5">
              <button
                type="button"
                onClick={() => setSubView('monitor')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  subView === 'monitor'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200/80 dark:border-slate-700'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Live Transfer Monitor
              </button>
              <button
                type="button"
                onClick={() => setSubView('rules')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                  subView === 'rules'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200/80 dark:border-slate-700'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                Bonus Rules &amp; Guards
              </button>
            </div>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                void runAction(
                  'reconcile',
                  onReconcileMissed,
                  'Reconciliation sweep completed for referred members.'
                )
              }
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${busyAction === 'reconcile' ? 'animate-spin' : ''}`} />
              Reconcile Missed
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                void runAction('refresh', onRefresh, 'Instant referral ledger refreshed.')
              }
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'refresh' ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`mt-3.5 rounded-lg border px-3 py-2 text-xs flex items-center justify-between gap-2 ${
              feedback.tone === 'success'
                ? 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                : 'border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/30 text-red-700 dark:text-red-300'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              {feedback.tone === 'success' ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              )}
              {feedback.text}
            </span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-[11px] font-medium opacity-75 hover:opacity-100 whitespace-nowrap shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* Executive KPI Strip (4 Equal Hairline Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Instant Transferred
          </div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatINR(metrics.totalCredited)}
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Signup {formatINR(metrics.signupCredited)} · Pro {formatINR(metrics.proCredited)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Background Retry Queue
            </span>
            {metrics.queuedCount > 0 && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  void runAction('retry', onFlushRetryQueue, 'Background retry queue flushed.')
                }
                className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0"
              >
                Retry Now
              </button>
            )}
          </div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {metrics.queuedCount}
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            {metrics.queuedCount === 0
              ? 'All background transfers settled'
              : 'Auto-retrying with exponential backoff'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Blocked by Anti-Abuse
          </div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {metrics.blockedCount}
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            Self-referral, duplicate &amp; daily cap guards
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Core Wallet Ledger Sync
            </span>
            {metrics.pendingCoreSync > 0 && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  void runAction(
                    'sync',
                    onSyncCoreLedger,
                    'Synced pending instant referral credits to core Wallet transactions.'
                  )
                }
                className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0"
              >
                Sync Now
              </button>
            )}
          </div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {metrics.syncedCoreCount}
            <span className="text-sm font-normal text-slate-400">
              {' '}
              / {metrics.creditedCount}
            </span>
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            {metrics.pendingCoreSync === 0
              ? 'All credited payouts mirrored for withdrawal'
              : `${metrics.pendingCoreSync} awaiting background core mirror`}
          </div>
        </div>
      </div>

      {/* VIEW A: LIVE TRANSFER MONITOR */}
      {subView === 'monitor' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {/* Active Retry Queue Bar (when offline/failed items exist) */}
          {retryQueue.length > 0 && (
            <div className="border-b border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="text-xs text-amber-900 dark:text-amber-300 flex items-center gap-2">
                <Clock className="w-4 h-4 shrink-0" />
                <span>
                  <strong className="font-mono tabular-nums">{retryQueue.length}</strong> background referral batch
                  {retryQueue.length > 1 ? 'es are' : ' is'} waiting to sync
                  {retryQueue[0]?.lastError ? ` · Last error: ${retryQueue[0].lastError}` : ''}
                </span>
              </div>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  void runAction('retry', onFlushRetryQueue, 'Retry queue processed.')
                }
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {busyAction === 'retry' ? 'Retrying…' : 'Retry Queue Now'}
              </button>
            </div>
          )}

          {/* Filter & Search Toolbar */}
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center gap-3">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search member, referrer, referral code, or reference ID…"
                className="w-full h-9 pl-9 pr-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                value={triggerFilter}
                onChange={(e) =>
                  setTriggerFilter(e.target.value as 'all' | 'signup' | 'pro_plan')
                }
                className="h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Triggers</option>
                <option value="signup">Signup Bonus</option>
                <option value="pro_plan">Pro Plan Activation</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value as 'all' | 'credited' | 'retrying' | 'blocked'
                  )
                }
                className="h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Statuses</option>
                <option value="credited">Credited</option>
                <option value="retrying">Retrying</option>
                <option value="blocked">Blocked</option>
              </select>

              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums px-1">
                {filteredTransfers.length} rows
              </span>
            </div>
          </div>

          {/* Transfer Table */}
          {loading && transfers.length === 0 ? (
            <div className="p-4 space-y-2.5">
              {[0, 1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800/70 animate-pulse"
                />
              ))}
            </div>
          ) : filteredTransfers.length === 0 ? (
            <div className="p-10 text-center">
              <ShieldCheck className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto mb-2.5" />
              <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                No referral transfers match this view yet
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                Whenever any member registers or activates a Pro plan using a referral code, the 3-level instant background payout will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4 whitespace-nowrap">Time &amp; Ref</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Trigger &amp; Code</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Referred → Credited</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Level</th>
                    <th className="py-2.5 px-4 whitespace-nowrap text-right">Amount</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                    <th className="py-2.5 px-4 whitespace-nowrap text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {filteredTransfers.map((rec) => {
                    const isCredited = rec.status === 'credited';
                    const isBlocked = rec.status === 'blocked';
                    return (
                      <tr
                        key={rec.eventKey}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          <div className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                            {formatDateTime(rec.createdAt)}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                            {rec.coreWalletRef}
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          <div className="font-medium text-slate-800 dark:text-slate-200">
                            {rec.triggerType === 'signup'
                              ? 'Signup Bonus'
                              : rec.planName || 'Pro Plan'}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                            {rec.referralCodeUsed || 'DIRECT'}
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top min-w-[220px]">
                          <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                            <span className="truncate max-w-[120px] font-medium">
                              {rec.referredName}
                            </span>
                            <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate max-w-[130px] font-semibold text-slate-900 dark:text-white">
                              {rec.recipientName}
                            </span>
                          </div>
                          {isBlocked && rec.guardReason && (
                            <div className="text-[11px] text-red-600 dark:text-red-400 mt-0.5 flex items-center gap-1">
                              <ShieldAlert className="w-3 h-3 shrink-0" />
                              {formatGuardReasonLabel(rec.guardReason)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {levelLabel(rec)}
                          </span>
                          {rec.percentApplied > 0 && (
                            <span className="ml-1 text-[11px] font-mono tabular-nums text-slate-400">
                              ({rec.percentApplied}%)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top text-right whitespace-nowrap font-mono tabular-nums font-semibold">
                          <span
                            className={
                              isBlocked
                                ? 'text-slate-400 line-through'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }
                          >
                            {formatINR(rec.amount)}
                          </span>
                        </td>
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5 font-medium">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isCredited
                                  ? 'bg-emerald-500'
                                  : isBlocked
                                  ? 'bg-red-500'
                                  : 'bg-amber-500'
                              }`}
                            />
                            <span
                              className={
                                isCredited
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : isBlocked
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }
                            >
                              {isCredited ? 'Credited' : isBlocked ? 'Blocked' : 'Retrying'}
                            </span>
                          </div>
                          {isCredited && (
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              {rec.syncedToCoreWallet ||
                              rec.settlementChannel === 'server_commission'
                                ? 'Core wallet synced'
                                : 'Instant ledger active'}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                          {onInspectMember && rec.recipientUid && (
                            <button
                              type="button"
                              onClick={() => onInspectMember(rec.recipientUid)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0"
                            >
                              <UserCircle className="w-3.5 h-3.5" />
                              Inspect
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* VIEW B: EDITABLE BONUS & ANTI-ABUSE RULES */}
      {subView === 'rules' && (
        <form onSubmit={handleSaveRulesSubmit} className="space-y-4">
          {/* Master Engine Toggle */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Enable Instant Background Referral Transfers
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                When enabled, referral rewards process automatically in the background the moment a code is used.
              </p>
            </div>
            <label className="inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={draftRules.enabled}
                onChange={(e) =>
                  setDraftRules((prev) => ({ ...prev, enabled: e.target.checked }))
                }
                className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="ml-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                {draftRules.enabled ? 'Enabled' : 'Paused'}
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Signup Bonus Schedule (Flat INR) */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Signup Instant Bonus (Flat ₹)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Credited immediately when a new member signs up with a referral code.
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 shrink-0">
                  <input
                    type="checkbox"
                    checked={draftRules.signupBonusEnabled}
                    onChange={(e) =>
                      setDraftRules((prev) => ({
                        ...prev,
                        signupBonusEnabled: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 rounded border-slate-300 text-indigo-600"
                  />
                  Active
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Level 1 Direct Referrer (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={5000}
                    step="0.5"
                    value={draftRules.signupL1Inr}
                    onChange={(e) =>
                      setDraftRules((prev) => ({
                        ...prev,
                        signupL1Inr: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full h-9 px-3 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Level 2 Upline (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={2500}
                    step="0.5"
                    value={draftRules.signupL2Inr}
                    onChange={(e) =>
                      setDraftRules((prev) => ({
                        ...prev,
                        signupL2Inr: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full h-9 px-3 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Level 3 Grand-Upline (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    step="0.5"
                    value={draftRules.signupL3Inr}
                    onChange={(e) =>
                      setDraftRules((prev) => ({
                        ...prev,
                        signupL3Inr: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full h-9 px-3 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    New User Welcome Bonus (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={5000}
                    step="0.5"
                    value={draftRules.signupWelcomeInr}
                    onChange={(e) =>
                      setDraftRules((prev) => ({
                        ...prev,
                        signupWelcomeInr: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full h-9 px-3 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Max total payout per qualified signup</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {formatINR(maxPerSignupTotal)}
                </span>
              </div>
            </div>

            {/* Pro Plan Commission Schedule (%) */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Pro Plan Activation Split (%)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    3-level percentage credit plus referred buyer cashback when Pro activates.
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 shrink-0">
                  <input
                    type="checkbox"
                    checked={draftRules.proBonusEnabled}
                    onChange={(e) =>
                      setDraftRules((prev) => ({
                        ...prev,
                        proBonusEnabled: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 rounded border-slate-300 text-indigo-600"
                  />
                  Active
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Level 1 Direct (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.5"
                    value={draftRules.proL1Pct}
                    onChange={(e) =>
                      setDraftRules((prev) => ({
                        ...prev,
                        proL1Pct: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full h-9 px-3 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Level 2 Upline (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.5"
                    value={draftRules.proL2Pct}
                    onChange={(e) =>
                      setDraftRules((prev) => ({
                        ...prev,
                        proL2Pct: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full h-9 px-3 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Level 3 Grand-Upline (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.5"
                    value={draftRules.proL3Pct}
                    onChange={(e) =>
                      setDraftRules((prev) => ({
                        ...prev,
                        proL3Pct: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full h-9 px-3 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Referred Buyer Bonus (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.5"
                    value={draftRules.proBuyerBonusPct}
                    onChange={(e) =>
                      setDraftRules((prev) => ({
                        ...prev,
                        proBuyerBonusPct: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full h-9 px-3 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={syncProToCommerce}
                    onChange={(e) => setSyncProToCommerce(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-indigo-600"
                  />
                  Also sync Pro % to core Commerce Config
                </label>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {maxProTotalPct}% total
                </span>
              </div>
            </div>
          </div>

          {/* Strict Anti-Abuse & Duplicate Protection */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
            <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Strict Anti-Abuse &amp; Duplicate Guards
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                All checks execute automatically before any background credit is written to the ledger.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftRules.blockSelfReferral}
                  onChange={(e) =>
                    setDraftRules((prev) => ({ ...prev, blockSelfReferral: e.target.checked }))
                  }
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-indigo-600"
                />
                <span>
                  <span className="block font-semibold text-slate-800 dark:text-slate-200">
                    Block Self-Referral &amp; Circular Chains
                  </span>
                  <span className="block text-slate-500 dark:text-slate-400 mt-0.5">
                    Matches account ID, email address, normalized 10-digit mobile number, and upline loops.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftRules.blockAdminAccounts}
                  onChange={(e) =>
                    setDraftRules((prev) => ({ ...prev, blockAdminAccounts: e.target.checked }))
                  }
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-indigo-600"
                />
                <span>
                  <span className="block font-semibold text-slate-800 dark:text-slate-200">
                    Exclude Admin Accounts
                  </span>
                  <span className="block text-slate-500 dark:text-slate-400 mt-0.5">
                    Prevents Admin or Prime Super Admin profiles from receiving referral payouts.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftRules.blockSuspendedAccounts}
                  onChange={(e) =>
                    setDraftRules((prev) => ({
                      ...prev,
                      blockSuspendedAccounts: e.target.checked,
                    }))
                  }
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-indigo-600"
                />
                <span>
                  <span className="block font-semibold text-slate-800 dark:text-slate-200">
                    Block Suspended Accounts
                  </span>
                  <span className="block text-slate-500 dark:text-slate-400 mt-0.5">
                    Halts referral credits when either the new signup or referrer is suspended.
                  </span>
                </span>
              </label>

              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                    Daily Signup Credit Cap
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                    Max instant signup credits per referrer per day
                  </div>
                </div>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={draftRules.dailySignupCapPerReferrer}
                  onChange={(e) =>
                    setDraftRules((prev) => ({
                      ...prev,
                      dailySignupCapPerReferrer: Math.max(1, Number(e.target.value) || 1),
                    }))
                  }
                  className="w-20 h-9 px-2.5 text-sm font-mono tabular-nums text-right rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shrink-0"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                Deterministic idempotency lock is always active — retries can never double-credit.
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setDraftRules({ ...DEFAULT_INSTANT_REFERRAL_RULES })}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  Reset Defaults
                </button>
                <button
                  type="submit"
                  disabled={savingRules}
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-95 whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingRules ? 'Saving Rules…' : 'Save Rules Live'}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
