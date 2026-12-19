import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Building2,
  Check,
  ChevronDown,
  HardHat,
  Laptop,
  Loader2,
  Plus,
  Store,
  Users,
  X,
} from 'lucide-react';
import { NETWORK_IDENTITY_OPTIONS, type LanguageCode, type NetworkIdentity } from '../types';
import type { WorkIntent } from '../utils/introAnd3DPrefs';
import { HIRE_SUB_ROLES, HIRE_SUB_ROLES_HI, WORK_SUB_ROLES, WORK_SUB_ROLES_HI } from '../constants/roleOptions';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

export interface StatusVisualConfig {
  icon: React.ComponentType<{ className?: string }>;
  headerChip: string;
  iconSolid: string;
  iconSubtle: string;
  cardActive: string;
  bannerBg: string;
  bannerBorder: string;
  text: string;
  buttonBg: string;
  canPostJobs: boolean;
  modeBadge: string;
}

export const STATUS_VISUAL_CONFIG: Record<NetworkIdentity, StatusVisualConfig> = {
  worker: {
    icon: HardHat,
    headerChip:
      'border-amber-300 dark:border-amber-700/80 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 hover:bg-amber-100/90 dark:hover:bg-amber-900/60',
    iconSolid: 'bg-amber-500 text-slate-950 shadow-xs',
    iconSubtle: 'bg-amber-100/90 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300',
    cardActive:
      'border-amber-400 dark:border-amber-600 bg-amber-50/90 dark:bg-amber-950/45 ring-1 ring-amber-500/25',
    bannerBg: 'bg-amber-50/90 dark:bg-amber-950/40',
    bannerBorder: 'border-amber-200 dark:border-amber-800/80',
    text: 'text-amber-800 dark:text-amber-300',
    buttonBg: 'bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold',
    canPostJobs: false,
    modeBadge: 'Job Seeker Mode',
  },
  employee: {
    icon: Briefcase,
    headerChip:
      'border-blue-300 dark:border-blue-700/80 bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200 hover:bg-blue-100/90 dark:hover:bg-blue-900/60',
    iconSolid: 'bg-blue-600 text-white shadow-xs',
    iconSubtle: 'bg-blue-100/90 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300',
    cardActive:
      'border-blue-400 dark:border-blue-600 bg-blue-50/90 dark:bg-blue-950/45 ring-1 ring-blue-500/25',
    bannerBg: 'bg-blue-50/90 dark:bg-blue-950/40',
    bannerBorder: 'border-blue-200 dark:border-blue-800/80',
    text: 'text-blue-800 dark:text-blue-300',
    buttonBg: 'bg-blue-600 hover:bg-blue-700 text-white',
    canPostJobs: true,
    modeBadge: 'Post Job Enabled',
  },
  shop_owner: {
    icon: Store,
    headerChip:
      'border-emerald-300 dark:border-emerald-700/80 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100/90 dark:hover:bg-emerald-900/60',
    iconSolid: 'bg-emerald-600 text-white shadow-xs',
    iconSubtle: 'bg-emerald-100/90 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300',
    cardActive:
      'border-emerald-400 dark:border-emerald-600 bg-emerald-50/90 dark:bg-emerald-950/45 ring-1 ring-emerald-500/25',
    bannerBg: 'bg-emerald-50/90 dark:bg-emerald-950/40',
    bannerBorder: 'border-emerald-200 dark:border-emerald-800/80',
    text: 'text-emerald-800 dark:text-emerald-300',
    buttonBg: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    canPostJobs: true,
    modeBadge: 'Post Job Enabled',
  },
  contractor: {
    icon: Building2,
    headerChip:
      'border-indigo-300 dark:border-indigo-700/80 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100/90 dark:hover:bg-indigo-900/60',
    iconSolid: 'bg-indigo-600 text-white shadow-xs',
    iconSubtle: 'bg-indigo-100/90 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300',
    cardActive:
      'border-indigo-400 dark:border-indigo-600 bg-indigo-50/90 dark:bg-indigo-950/45 ring-1 ring-indigo-500/25',
    bannerBg: 'bg-indigo-50/90 dark:bg-indigo-950/40',
    bannerBorder: 'border-indigo-200 dark:border-indigo-800/80',
    text: 'text-indigo-800 dark:text-indigo-300',
    buttonBg: 'bg-indigo-600 hover:bg-indigo-700 text-white',
    canPostJobs: true,
    modeBadge: 'Post Job Enabled',
  },
  freelancer: {
    icon: Laptop,
    headerChip:
      'border-rose-300 dark:border-rose-700/80 bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 hover:bg-rose-100/90 dark:hover:bg-rose-900/60',
    iconSolid: 'bg-rose-600 text-white shadow-xs',
    iconSubtle: 'bg-rose-100/90 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300',
    cardActive:
      'border-rose-400 dark:border-rose-600 bg-rose-50/90 dark:bg-rose-950/45 ring-1 ring-rose-500/25',
    bannerBg: 'bg-rose-50/90 dark:bg-rose-950/40',
    bannerBorder: 'border-rose-200 dark:border-rose-800/80',
    text: 'text-rose-800 dark:text-rose-300',
    buttonBg: 'bg-rose-600 hover:bg-rose-700 text-white',
    canPostJobs: true,
    modeBadge: 'Post Job Enabled',
  },
};

interface HeaderStatusSwitcherProps {
  isAuthenticated: boolean;
  currentIdentity: NetworkIdentity;
  currentWorkIntent?: WorkIntent;
  language?: LanguageCode;
  isGradientHeader?: boolean;
  onConfirmSwitchIdentity: (
    nextIdentity: NetworkIdentity,
    nextWorkIntent: WorkIntent
  ) => Promise<void>;
}

export const HeaderStatusSwitcher: React.FC<HeaderStatusSwitcherProps> = ({
  isAuthenticated,
  currentIdentity,
  currentWorkIntent = currentIdentity === 'worker' ? 'work' : 'hire',
  language = 'en',
  isGradientHeader = false,
  onConfirmSwitchIdentity,
}) => {
  const isHi = language === 'hi';
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerIntent, setPickerIntent] = useState<WorkIntent>(currentWorkIntent);
  const [pendingTarget, setPendingTarget] = useState<{
    identity: NetworkIdentity;
    workIntent: WorkIntent;
  } | null>(null);
  const [switching, setSwitching] = useState(false);
  const [switchError, setSwitchError] = useState<string | null>(null);

  useEffect(() => {
    if (pickerOpen) {
      setPickerIntent(currentWorkIntent);
    }
  }, [pickerOpen, currentWorkIntent]);

  const activeConfig = STATUS_VISUAL_CONFIG[currentIdentity] || STATUS_VISUAL_CONFIG.worker;
  const ActiveIcon = activeConfig.icon;
  const activeOption =
    NETWORK_IDENTITY_OPTIONS.find((opt) => opt.id === currentIdentity) ||
    NETWORK_IDENTITY_OPTIONS[0];

  const handleOpenSwitcher = () => {
    // Allowed WITHOUT registration so anyone can switch hiring/working status freely
    setSwitchError(null);
    setPickerIntent(currentWorkIntent);
    setPickerOpen(true);
  };

  const handleSelectOption = (target: NetworkIdentity, intent: WorkIntent) => {
    if (target === currentIdentity && intent === currentWorkIntent) {
      setPickerOpen(false);
      return;
    }
    setSwitchError(null);
    setPickerOpen(false);
    setPendingTarget({ identity: target, workIntent: intent });
  };

  const handleConfirm = async () => {
    if (!pendingTarget || switching) return;
    setSwitching(true);
    setSwitchError(null);
    try {
      await onConfirmSwitchIdentity(pendingTarget.identity, pendingTarget.workIntent);
      setPendingTarget(null);
    } catch (err) {
      setSwitchError(
        err instanceof Error ? err.message : 'Unable to switch current status right now.'
      );
    } finally {
      setSwitching(false);
    }
  };

  const visibleSubRoles = pickerIntent === 'hire' ? HIRE_SUB_ROLES : WORK_SUB_ROLES;

  return (
    <>
      <button
        type="button"
        data-testid="header-status-switcher"
        onClick={handleOpenSwitcher}
        className={`min-h-[38px] px-2 sm:px-3 py-1.5 rounded-2xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition active:scale-[0.98] cursor-pointer shadow-[inset_2px_2px_5px_rgba(255,255,255,0.45)] ${
          isGradientHeader
            ? 'bg-white/18 hover:bg-white/28 text-white border-white/30'
            : activeConfig.headerChip
        }`}
        aria-label={`Current status: ${activeOption.label}. Tap to switch status`}
        title={`Current Status: ${activeOption.label} (${
          currentWorkIntent === 'hire' ? 'Hiring Mode' : 'Find Work Mode'
        }) — Tap to switch without sign in`}
      >
        <span
          className={`w-5 h-5 rounded-lg flex items-center justify-center shrink-0 ${
            isGradientHeader ? 'bg-white/25 text-white' : activeConfig.iconSolid
          }`}
        >
          <ActiveIcon className="w-3 h-3" />
        </span>
        <span className="max-w-[70px] sm:max-w-[125px] truncate font-bold">
          {isHi
            ? (currentWorkIntent === 'hire'
                ? HIRE_SUB_ROLES_HI[currentIdentity]?.label
                : WORK_SUB_ROLES_HI[currentIdentity]?.label) || activeOption.shortLabel
            : activeOption.shortLabel}
        </span>
        <ChevronDown className="w-3.5 h-3.5 opacity-80 shrink-0" />
      </button>

      {/* Status Selection Sheet / Modal (Claymorphism) */}
      {pickerOpen && (
        <OverlayPortal>
          <div
            onClick={() => setPickerOpen(false)}
            className={`fixed inset-0 ${OVERLAY_Z.modal} bg-slate-950/65 p-3 sm:p-4 flex items-end sm:items-center justify-center`}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="header-status-picker-title"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl border-2 border-white/90 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            >
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3
                    id="header-status-picker-title"
                    className="font-display text-base font-extrabold text-slate-900 dark:text-slate-100"
                  >
                    {isHi ? 'भूमिका और डैशबोर्ड बदलें' : 'Switch Role & Dashboard'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {isHi
                      ? isAuthenticated
                        ? 'काम देने और काम खोजने के मोड कभी भी बदलें।'
                        : 'साइन-इन की जरूरत नहीं — अभी कोई भी मोड चुनें।'
                      : isAuthenticated
                      ? 'Switch between hiring workers and finding shifts anytime.'
                      : 'No sign-in needed — explore any mode freely right now.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  className="w-9 h-9 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center shrink-0"
                  aria-label="Close status switcher"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Intent Tabs: "I need workers" vs "I want work" */}
              <div className="px-4 pt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="switcher-tab-hire"
                  onClick={() => setPickerIntent('hire')}
                  className={`min-h-[42px] px-3 py-2 rounded-2xl border-2 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    pickerIntent === 'hire'
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 shadow-xs'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span>{isHi ? 'मुझे कामगार चाहिए' : 'I need workers'}</span>
                </button>
                <button
                  type="button"
                  data-testid="switcher-tab-work"
                  onClick={() => setPickerIntent('work')}
                  className={`min-h-[42px] px-3 py-2 rounded-2xl border-2 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    pickerIntent === 'work'
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 shadow-xs'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <HardHat className="w-3.5 h-3.5 shrink-0" />
                  <span>{isHi ? 'मुझे काम चाहिए' : 'I want work'}</span>
                </button>
              </div>

              <div className="p-4 space-y-2 max-h-[65vh] overflow-y-auto">
                {visibleSubRoles.map((opt) => {
                  const cfg = STATUS_VISUAL_CONFIG[opt.id];
                  const Icon = opt.icon;
                  const isCurrent =
                    opt.id === currentIdentity && pickerIntent === currentWorkIntent;
                  const hiOpt =
                    pickerIntent === 'hire'
                      ? HIRE_SUB_ROLES_HI[opt.id]
                      : WORK_SUB_ROLES_HI[opt.id];
                  return (
                    <button
                      key={`${pickerIntent}-${opt.id}`}
                      type="button"
                      data-testid={`switcher-role-${pickerIntent}-${opt.id}`}
                      onClick={() => handleSelectOption(opt.id, pickerIntent)}
                      className={`w-full text-left rounded-2xl border-2 p-3.5 transition-all flex items-center gap-3 active:scale-[0.99] cursor-pointer ${
                        isCurrent
                          ? cfg.cardActive
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <span
                        className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${opt.iconBg}`}
                      >
                        <Icon className="w-5 h-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-sm font-extrabold ${
                              isCurrent ? cfg.text : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {isHi && hiOpt ? hiOpt.label : opt.label}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border ${
                              pickerIntent === 'hire'
                                ? 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                : 'border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {isHi
                              ? pickerIntent === 'hire'
                                ? 'हायरिंग मोड'
                                : 'कामगार मोड'
                              : pickerIntent === 'hire'
                              ? 'Hiring Mode'
                              : 'Worker Mode'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                          {isHi && hiOpt ? hiOpt.subtitle : opt.subtitle}
                        </p>
                      </div>
                      {isCurrent && (
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${cfg.iconSolid}`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </OverlayPortal>
      )}

      {/* Confirmation Dialog before switching status */}
      {pendingTarget &&
        (() => {
          const targetCfg = STATUS_VISUAL_CONFIG[pendingTarget.identity];
          const TargetIcon = targetCfg.icon;
          const targetOpt =
            NETWORK_IDENTITY_OPTIONS.find((opt) => opt.id === pendingTarget.identity) ||
            NETWORK_IDENTITY_OPTIONS[0];
          const willHire = pendingTarget.workIntent === 'hire';
          const targetHiOpt = willHire
            ? HIRE_SUB_ROLES_HI[targetOpt.id]
            : WORK_SUB_ROLES_HI[targetOpt.id];
          const currentHiOpt =
            currentWorkIntent === 'hire'
              ? HIRE_SUB_ROLES_HI[currentIdentity]
              : WORK_SUB_ROLES_HI[currentIdentity];

          return (
            <OverlayPortal>
              <div
                onClick={() => {
                  if (!switching) setPendingTarget(null);
                }}
                className={`fixed inset-0 ${OVERLAY_Z.workspaceConfirm} bg-slate-950/70 p-4 flex items-center justify-center`}
              >
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="header-status-confirm-title"
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-md rounded-3xl border-2 border-white/90 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
                >
                  <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div>
                      <h3
                        id="header-status-confirm-title"
                        className="font-display text-base font-extrabold text-slate-900 dark:text-slate-100"
                      >
                        {isHi ? 'भूमिका बदलने की पुष्टि करें' : 'Confirm Status Switch'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {isHi
                          ? willHire
                            ? 'डैशबोर्ड को काम देने (Hiring) मोड में बदलें?'
                            : 'डैशबोर्ड को काम खोजने (Work) मोड में बदलें?'
                          : `Switch dashboard mode to ${willHire ? 'Hiring Workers' : 'Finding Work'}?`}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={switching}
                      onClick={() => setPendingTarget(null)}
                      className="w-9 h-9 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center shrink-0 disabled:opacity-50"
                      aria-label="Close confirmation dialog"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-5 space-y-4">
                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5">
                      <div
                        className={`rounded-2xl border p-3 space-y-1.5 ${activeConfig.bannerBg} ${activeConfig.bannerBorder}`}
                      >
                        <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          {isHi ? 'वर्तमान स्थिति' : 'Current Status'}
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${activeConfig.iconSolid}`}
                          >
                            <ActiveIcon className="w-3.5 h-3.5" />
                          </span>
                          <span className={`text-xs font-bold leading-tight ${activeConfig.text}`}>
                            {isHi && currentHiOpt ? currentHiOpt.label : activeOption.label}
                          </span>
                        </div>
                      </div>

                      <div className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 flex items-center justify-center shrink-0">
                        <ArrowRight className="w-3.5 h-3.5" />
                      </div>

                      <div
                        className={`rounded-2xl border p-3 space-y-1.5 ${targetCfg.bannerBg} ${targetCfg.bannerBorder}`}
                      >
                        <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          {isHi ? 'नई स्थिति' : 'New Status'}
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${targetCfg.iconSolid}`}
                          >
                            <TargetIcon className="w-3.5 h-3.5" />
                          </span>
                          <span className={`text-xs font-bold leading-tight ${targetCfg.text}`}>
                            {isHi && targetHiOpt ? targetHiOpt.label : targetOpt.label}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-3.5 space-y-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      <p>
                        {isHi ? 'आपका सक्रिय मोड तुरंत ' : 'Your active mode switches immediately to '}
                        <strong className={targetCfg.text}>
                          {isHi && targetHiOpt ? targetHiOpt.label : targetOpt.label} (
                          {isHi
                            ? willHire
                              ? 'मुझे कामगार चाहिए'
                              : 'मुझे काम चाहिए'
                            : willHire
                            ? 'I need workers'
                            : 'I want work'}
                          )
                        </strong>
                        {isHi
                          ? ' में बदल जाएगा।'
                          : !isAuthenticated
                          ? ' without signing in.'
                          : '.'}
                      </p>
                      {willHire ? (
                        <p className="flex items-start gap-1.5 text-emerald-700 dark:text-emerald-300 font-medium">
                          <Plus className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                          <span>
                            {isHi
                              ? 'हायरिंग डैशबोर्ड और जॉब पोस्ट बटन चालू हो गया है। Google साइन-इन केवल नया काम पोस्ट करते समय पूछा जाएगा।'
                              : 'Hiring dashboard & Post Job button are enabled. Google Sign-In is only asked when you submit a job post.'}
                          </span>
                        </p>
                      ) : (
                        <p className="text-amber-700 dark:text-amber-300 font-medium">
                          {isHi
                            ? 'काम खोजने वाला डैशबोर्ड खुल गया है। Google साइन-इन केवल किसी काम के लिए आवेदन करते समय पूछा जाएगा।'
                            : 'Worker Find-Shifts dashboard opens directly. Google Sign-In is only asked when you accept or apply for a job.'}
                        </p>
                      )}
                    </div>

                    {switchError && (
                      <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                        {switchError}
                      </div>
                    )}
                  </div>

                  <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-end gap-2.5">
                    <button
                      type="button"
                      disabled={switching}
                      onClick={() => setPendingTarget(null)}
                      className="min-h-[40px] px-4 py-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                    >
                      {isHi ? 'रद्द करें' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      data-testid="confirm-status-switch-btn"
                      disabled={switching}
                      onClick={() => void handleConfirm()}
                      className={`min-h-[40px] px-4 py-2 rounded-2xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shadow-sm disabled:opacity-60 transition cursor-pointer ${targetCfg.buttonBg}`}
                    >
                      {switching ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          {isHi ? 'बदल रहा है...' : 'Switching...'}
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          {isHi
                            ? `${targetHiOpt?.label || targetOpt.shortLabel} चुनें`
                            : `Switch to ${targetOpt.shortLabel}`}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </OverlayPortal>
          );
        })()}
    </>
  );
};
