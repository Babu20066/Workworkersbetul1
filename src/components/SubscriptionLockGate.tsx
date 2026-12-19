import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Crown,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  PlatformCommerceConfig,
  SubscriptionLockTheme,
  SubscriptionServiceKey,
} from '../types';
import type { SubscriptionAccessEvaluation } from '../utils/commerceAndProfile';
import { formatINR } from '../utils/geo';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

export interface LockThemeVisual {
  label: string;
  description: string;
  headerBg: string;
  accentGlow: string;
  iconBox: string;
  ctaBtn: string;
  subtleCard: string;
  accentText: string;
  swatch: string;
}

export const SUBSCRIPTION_LOCK_THEMES: Record<SubscriptionLockTheme, LockThemeVisual> = {
  indigo: {
    label: 'Executive Indigo',
    description: 'Deep navy slate header with crisp indigo CTA',
    headerBg: 'bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white',
    accentGlow: 'bg-indigo-500/20',
    iconBox: 'bg-indigo-500/20 border border-indigo-400/30 text-indigo-200',
    ctaBtn: 'bg-indigo-600 hover:bg-indigo-700 text-white',
    subtleCard: 'border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/55 dark:bg-indigo-950/25',
    accentText: 'text-indigo-700 dark:text-indigo-300',
    swatch: 'from-slate-900 to-indigo-600',
  },
  emerald: {
    label: 'Emerald Trust',
    description: 'Verified forest emerald header with high-trust accents',
    headerBg: 'bg-gradient-to-br from-slate-950 via-emerald-950 to-teal-950 text-white',
    accentGlow: 'bg-emerald-500/20',
    iconBox: 'bg-emerald-500/20 border border-emerald-400/30 text-emerald-200',
    ctaBtn: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    subtleCard: 'border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/55 dark:bg-emerald-950/25',
    accentText: 'text-emerald-700 dark:text-emerald-300',
    swatch: 'from-emerald-950 to-emerald-500',
  },
  amber: {
    label: 'Royal Amber',
    description: 'Warm obsidian header with gold-amber membership accents',
    headerBg: 'bg-gradient-to-br from-stone-950 via-amber-950 to-slate-900 text-white',
    accentGlow: 'bg-amber-500/20',
    iconBox: 'bg-amber-500/20 border border-amber-400/35 text-amber-200',
    ctaBtn: 'bg-amber-600 hover:bg-amber-700 text-white',
    subtleCard: 'border-amber-200/80 dark:border-amber-900/60 bg-amber-50/55 dark:bg-amber-950/25',
    accentText: 'text-amber-800 dark:text-amber-300',
    swatch: 'from-stone-900 to-amber-500',
  },
  slate: {
    label: 'Minimal Slate',
    description: 'Monochrome graphite executive styling',
    headerBg: 'bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 text-white',
    accentGlow: 'bg-slate-400/15',
    iconBox: 'bg-white/10 border border-white/20 text-slate-100',
    ctaBtn: 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900',
    subtleCard: 'border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60',
    accentText: 'text-slate-800 dark:text-slate-200',
    swatch: 'from-slate-950 to-slate-600',
  },
};

const SERVICE_DISPLAY_LABELS: Record<SubscriptionServiceKey, string> = {
  applyJobs: 'Apply & Accept Jobs',
  postJobs: 'Post New Jobs & Shifts',
  hireAndInvite: 'Approve, Hire & Invite Workers',
  networkDirectory: 'Network Directory & Direct Contact',
  walletWithdrawals: 'Wallet UPI Payout Withdrawals',
};

interface SubscriptionLockGateProps {
  evaluation: SubscriptionAccessEvaluation;
  commerceConfig: PlatformCommerceConfig;
  variant?: 'modal' | 'inline';
  onOpenPlans: () => void;
  onClose?: () => void;
}

export const SubscriptionLockGate: React.FC<SubscriptionLockGateProps> = ({
  evaluation,
  commerceConfig,
  variant = 'modal',
  onOpenPlans,
  onClose,
}) => {
  const theme = SUBSCRIPTION_LOCK_THEMES[evaluation.theme] || SUBSCRIPTION_LOCK_THEMES.indigo;
  const activePlans = (commerceConfig.subscriptionPlans || []).filter((p) => p.isActive !== false);
  const lowestPlan = activePlans.reduce<(typeof activePlans)[number] | null>(
    (min, p) => (!min || p.priceInr < min.priceInr ? p : min),
    null
  );
  const serviceLabel = SERVICE_DISPLAY_LABELS[evaluation.service] || 'Protected Service';

  const cardBody = (
    <div
      role={variant === 'modal' ? 'dialog' : 'region'}
      aria-modal={variant === 'modal' ? 'true' : undefined}
      onClick={(e) => e.stopPropagation()}
      className={`w-full ${
        variant === 'modal' ? 'max-w-lg rounded-t-3xl sm:rounded-2xl shadow-2xl' : 'rounded-2xl'
      } border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden`}
    >
      {/* Themed Executive Header */}
      <div className={`relative px-5 sm:px-6 py-5 overflow-hidden ${theme.headerBg}`}>
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -top-12 -right-10 w-44 h-44 rounded-full blur-3xl ${theme.accentGlow}`}
        />
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${theme.iconBox}`}
            >
              <Lock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs text-white/75 font-medium flex items-center gap-1.5 flex-wrap">
                <span>{evaluation.identityLabel} Account</span>
                <span aria-hidden="true">·</span>
                <span>{serviceLabel}</span>
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-white mt-0.5 text-balance">
                {evaluation.headline}
              </h2>
            </div>
          </div>

          {variant === 'modal' && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close subscription notice"
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center shrink-0 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="p-5 sm:p-6 space-y-4">
        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          {evaluation.reason}
        </p>

        {/* Plan Starting Summary Strip */}
        <div className={`rounded-xl border p-4 space-y-2.5 ${theme.subtleCard}`}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <Crown className={`w-4 h-4 shrink-0 ${theme.accentText}`} />
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                {evaluation.membershipStatus === 'expired'
                  ? 'Subscription Expired — Instant Renewal Available'
                  : 'Pro Membership Unlocks Full Access'}
              </span>
            </div>
            {lowestPlan && (
              <span className={`font-mono text-sm font-extrabold tabular-nums ${theme.accentText}`}>
                From {formatINR(lowestPlan.priceInr)} / {lowestPlan.durationDays}d
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Unlocks {serviceLabel}</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Verified Pro Profile &amp; Priority Support</span>
            </div>
          </div>
        </div>

        {evaluation.supportNote && (
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {evaluation.supportNote}
          </p>
        )}

        {/* Action Row */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-1">
          {variant === 'modal' && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              Not Now
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onClose?.();
              onOpenPlans();
            }}
            className={`min-h-[44px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shadow-xs ${theme.ctaBtn}`}
          >
            <Crown className="w-4 h-4 shrink-0" />
            <span>
              {evaluation.membershipStatus === 'expired'
                ? 'Renew Pro Plan Now'
                : 'View Plans & Activate'}
            </span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );

  if (variant === 'inline') {
    return cardBody;
  }

  return (
    <OverlayPortal>
      <div
        onClick={onClose}
        className={`fixed inset-0 ${OVERLAY_Z.modal} flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-xs p-0 sm:p-5 overflow-hidden`}
      >
        {cardBody}
      </div>
    </OverlayPortal>
  );
};
