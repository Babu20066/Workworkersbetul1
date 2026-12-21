import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Crown,
  Delete,
  Eye,
  EyeOff,
  FileCode2,
  Gift,
  KeyRound,
  Lock,
  LockOpen,
  MapPin,
  Phone,
  QrCode,
  RefreshCw,
  Rocket,
  Save,
  Search,
  Shield,
  ShieldCheck,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Type,
  UserCheck,
  UserPlus,
  UserX,
  WifiOff,
} from 'lucide-react';
import type {
  AdminStatus,
  AppAppearanceDefaults,
  DeveloperApp,
  PlatformCommerceConfig,
  RegisteredAdmin,
  SettingsSection,
} from '../types';
import {
  changeControllerPin,
  listRegisteredAdmins,
  registerAdminAccount,
  saveControllerAppDefaults,
  saveControllerCommerceConfig,
  updateRegisteredAdminStatus,
  verifyControllerPin,
} from '../services/appsScriptBackend';
import {
  ACCENT_OPTIONS,
  BOTTOM_NAV_STYLE_OPTIONS,
  BUILTIN_APP_DEFAULTS,
  CARD_STYLE_OPTIONS,
  DENSITY_OPTIONS,
  DPI_OPTIONS,
  HEADER_STYLE_OPTIONS,
  MAP_VIEW_OPTIONS,
  SIDEBAR_STYLE_OPTIONS,
  START_TAB_OPTIONS,
  TEXT_STYLE_OPTIONS,
} from '../utils/appearancePrefs';
import {
  computeValiditySummary,
  DEFAULT_COMMERCE_CONFIG,
  formatMonthsAndDays,
  validateUpiId,
} from '../utils/commerceAndProfile';
import { formatINR } from '../utils/geo';
import {
  clearFormDraft,
  loadFormDraft,
  saveFormDraft,
  useFormShieldLock,
} from '../utils/formShield';
import { DeveloperAppsManager } from './DeveloperAppsManager';

export type AppControllerTab = 'controls' | 'defaults' | 'commerce' | 'apps' | 'admins' | 'pin';

export const CONTROLLER_LOCKED_SECTIONS: ReadonlySet<SettingsSection> = new Set<SettingsSection>([
  'permissions',
  'google_storage',
]);

export interface ControllerCandidateUser {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  city?: string;
  role?: string;
  isAdmin?: boolean;
  isPrimeAdmin?: boolean;
}

interface AppControllerPanelProps {
  unlocked: boolean;
  pendingSectionLabel?: string | null;
  appsScriptConnected: boolean;
  enabledPermissionsCount: number;
  cachedJobsCount: number;
  onUnlocked: () => void;
  onLock: () => void;
  onOpenProtectedSection: (section: SettingsSection) => void;
  onDeveloperAppsChanged?: (apps: DeveloperApp[]) => void;
  onOpenAboutDeveloper?: () => void;
  currentAppDefaults?: AppAppearanceDefaults;
  onAppDefaultsSaved?: (
    publicConfig: Record<string, string>,
    defaults: AppAppearanceDefaults,
    savedToSheet: boolean
  ) => void;
  onApplyDefaultsToMyView?: (defaults: AppAppearanceDefaults) => void;
  currentCommerceConfig?: PlatformCommerceConfig;
  onCommerceConfigSaved?: (
    publicConfig: Record<string, string>,
    commerceConfig: PlatformCommerceConfig,
    savedToSheet: boolean
  ) => void;
  existingUsers?: ControllerCandidateUser[];
  isPrimeAdmin?: boolean;
  initialTab?: AppControllerTab;
  onToast?: (msg: string) => void;
}

const PROTECTED_MODULE_CARDS: Array<{
  id: SettingsSection;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'permissions',
    title: 'Permissions & Connections',
    subtitle: 'Server URL, Sign-In Check, GPS & alerts',
    icon: SlidersHorizontal,
  },
  {
    id: 'google_storage',
    title: 'Server & Cloud Storage',
    subtitle: 'Server connection, backups, cleanup & API keys',
    icon: FileCode2,
  },
  {
    id: 'offline',
    title: 'Offline Mode & Storage Cache',
    subtitle: 'Cached jobs & local draft manager',
    icon: WifiOff,
  },
  {
    id: 'privacy',
    title: 'Safety, Escrow Policy & Data',
    subtitle: 'Escrow protection rules & JSON data export',
    icon: ShieldCheck,
  },
];

export const AppControllerPanel: React.FC<AppControllerPanelProps> = ({
  unlocked,
  pendingSectionLabel,
  appsScriptConnected,
  enabledPermissionsCount,
  cachedJobsCount,
  onUnlocked,
  onLock,
  onOpenProtectedSection,
  onDeveloperAppsChanged,
  onOpenAboutDeveloper,
  currentAppDefaults,
  onAppDefaultsSaved,
  onApplyDefaultsToMyView,
  currentCommerceConfig,
  onCommerceConfigSaved,
  existingUsers = [],
  isPrimeAdmin = false,
  initialTab = 'controls',
  onToast,
}) => {
  // PIN Gate state
  const [pinInput, setPinInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [unlockedViaLocalFallback, setUnlockedViaLocalFallback] = useState(false);

  // Unlocked console state
  const [activeTab, setActiveTab] = useState<AppControllerTab>(initialTab);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Global App Defaults state (saved to Firebase Firestore app_settings/default_appearance for all users)
  const [defaultsDraft, setDefaultsDraftRaw] = useState<AppAppearanceDefaults>(
    () => currentAppDefaults || BUILTIN_APP_DEFAULTS
  );
  const [defaultsDirty, setDefaultsDirty] = useState(false);
  const setDefaultsDraft: React.Dispatch<React.SetStateAction<AppAppearanceDefaults>> = useCallback(
    (next) => {
      setDefaultsDirty(true);
      setDefaultsDraftRaw(next);
    },
    []
  );
  const [savingDefaults, setSavingDefaults] = useState(false);
  const [defaultsMsg, setDefaultsMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [applyToOwnPreview, setApplyToOwnPreview] = useState(true);

  // Plans, UPI, Referral Commission & Controller Coupon state
  const [commerceDraft, setCommerceDraftRaw] = useState<PlatformCommerceConfig>(() => {
    const saved = loadFormDraft<PlatformCommerceConfig>('controller', 'commerce_config');
    return saved?.data || currentCommerceConfig || DEFAULT_COMMERCE_CONFIG;
  });
  const [commerceDirty, setCommerceDirty] = useState(() =>
    Boolean(loadFormDraft<PlatformCommerceConfig>('controller', 'commerce_config'))
  );
  const setCommerceDraft: React.Dispatch<React.SetStateAction<PlatformCommerceConfig>> = useCallback(
    (next) => {
      setCommerceDirty(true);
      setCommerceDraftRaw(next);
    },
    []
  );
  const [savingCommerce, setSavingCommerce] = useState(false);
  const [commerceMsg, setCommerceMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (currentAppDefaults && !defaultsDirty) {
      setDefaultsDraftRaw(currentAppDefaults);
    }
  }, [currentAppDefaults, defaultsDirty]);

  useEffect(() => {
    if (currentCommerceConfig && !commerceDirty) {
      setCommerceDraftRaw(currentCommerceConfig);
    }
  }, [currentCommerceConfig, commerceDirty]);

  // Auto-save unsaved Plans / Coupons / UPI draft locally so switching apps never loses edits
  useEffect(() => {
    if (!unlocked || !commerceDirty || savingCommerce) return;
    const timer = window.setTimeout(() => {
      saveFormDraft('controller', 'commerce_config', commerceDraft);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [unlocked, commerceDirty, savingCommerce, commerceDraft]);

  const couponValidityPreview = useMemo(
    () =>
      computeValiditySummary(
        commerceDraft.controllerCoupon.validFrom,
        commerceDraft.controllerCoupon.validUntil
      ),
    [commerceDraft.controllerCoupon.validFrom, commerceDraft.controllerCoupon.validUntil]
  );

  // Admin Registration & Registry state
  const [admins, setAdmins] = useState<RegisteredAdmin[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [adminsError, setAdminsError] = useState<string | null>(null);
  const [busyAdminId, setBusyAdminId] = useState<string | null>(null);

  const [adminRegMode, setAdminRegMode] = useState<'email' | 'select_user'>('select_user');
  const [candidateSearch, setCandidateSearch] = useState('');
  const [selectedUserUid, setSelectedUserUid] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [designation, setDesignation] = useState('District Operations Co-Admin');
  const [city, setCity] = useState('Betul, Madhya Pradesh');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [registering, setRegistering] = useState(false);
  const [registerFeedback, setRegisterFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const candidateUsers = useMemo(() => {
    const activeAdminEmails = new Set(
      admins.filter((a) => a.status === 'active').map((a) => a.email.trim().toLowerCase())
    );
    const q = candidateSearch.trim().toLowerCase();
    return existingUsers
      .filter((u) => {
        if (!u.email) return false;
        const em = u.email.trim().toLowerCase();
        if (u.isPrimeAdmin || activeAdminEmails.has(em)) return false;
        if (!q) return true;
        return (
          u.displayName.toLowerCase().includes(q) ||
          em.includes(q) ||
          (u.phone || '').toLowerCase().includes(q) ||
          (u.city || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 30);
  }, [existingUsers, admins, candidateSearch]);

  // Change PIN state
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [changingPin, setChangingPin] = useState(false);
  const [changePinMsg, setChangePinMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Pause background fetches whenever controller forms are open/dirty
  useFormShieldLock(
    'app_controller',
    Boolean(
      unlocked &&
        (defaultsDirty ||
          commerceDirty ||
          savingDefaults ||
          savingCommerce ||
          registering ||
          changingPin ||
          displayName.trim() ||
          email.trim() ||
          activeTab === 'commerce' ||
          activeTab === 'defaults' ||
          activeTab === 'admins')
    )
  );

  const loadAdmins = useCallback(async () => {
    setLoadingAdmins(true);
    setAdminsError(null);
    try {
      const list = await listRegisteredAdmins();
      setAdmins(list);
    } catch (err) {
      setAdminsError(err instanceof Error ? err.message : 'Unable to load registered admins.');
    } finally {
      setLoadingAdmins(false);
    }
  }, []);

  useEffect(() => {
    if (unlocked) {
      void loadAdmins();
    }
  }, [unlocked, loadAdmins]);

  const handleVerifyPin = useCallback(
    async (rawPin: string) => {
      const clean = rawPin.replace(/\D/g, '').slice(0, 6);
      if (clean.length !== 6) {
        setPinError('Enter all 6 digits of your App Controller PIN.');
        return;
      }
      setVerifying(true);
      setPinError(null);
      try {
        const res = await verifyControllerPin(clean);
        setUnlockedViaLocalFallback(Boolean(res.usedLocalFallback));
        setPinInput('');
        onUnlocked();
        onToast?.(
          res.usedLocalFallback
            ? 'App Controller unlocked for this session (local PIN fallback).'
            : 'App Controller unlocked for this session.'
        );
      } catch (err) {
        setPinError(err instanceof Error ? err.message : 'Invalid PIN.');
        setPinInput('');
      } finally {
        setVerifying(false);
      }
    },
    [onUnlocked, onToast]
  );

  // Allow keyboard numeric entry on the PIN gate
  useEffect(() => {
    if (unlocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (verifying) return;
      if (/^\d$/.test(e.key)) {
        setPinError(null);
        setPinInput((prev) => {
          if (prev.length >= 6) return prev;
          const next = (prev + e.key).slice(0, 6);
          if (next.length === 6) {
            void handleVerifyPin(next);
          }
          return next;
        });
      } else if (e.key === 'Backspace') {
        setPinInput((prev) => prev.slice(0, -1));
      } else if (e.key === 'Enter' && pinInput.length === 6) {
        void handleVerifyPin(pinInput);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [unlocked, verifying, pinInput, handleVerifyPin]);

  const handlePadDigit = (digit: string) => {
    if (verifying) return;
    setPinError(null);
    setPinInput((prev) => {
      if (prev.length >= 6) return prev;
      const next = (prev + digit).slice(0, 6);
      if (next.length === 6) {
        void handleVerifyPin(next);
      }
      return next;
    });
  };

  const handlePickExistingUser = (candidate: ControllerCandidateUser) => {
    setSelectedUserUid(candidate.uid);
    setDisplayName(candidate.displayName || candidate.email.split('@')[0] || '');
    setEmail(candidate.email);
    setPhone(candidate.phone || '');
    if (candidate.city) setCity(candidate.city);
    setRegisterFeedback(null);
  };

  const handleRegisterAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegisterFeedback(null);
    setRegistering(true);
    try {
      const created = await registerAdminAccount({
        uid: selectedUserUid || undefined,
        displayName: displayName.trim() || email.trim().split('@')[0] || 'Co-Admin',
        email,
        phone,
        designation,
        city,
        address,
        notes,
      });
      setAdmins((prev) => {
        const exists = prev.some((a) => a.id === created.id || a.email === created.email);
        return exists
          ? prev.map((a) => (a.id === created.id || a.email === created.email ? created : a))
          : [created, ...prev];
      });
      setSelectedUserUid('');
      setDisplayName('');
      setEmail('');
      setPhone('');
      setAddress('');
      setNotes('');
      setRegisterFeedback({
        type: 'ok',
        text: `${created.displayName} (${created.email}) registered as Active Co-Admin in Firebase & Google Sheets. They get Admin Desk access on Google Sign-In.`,
      });
      onToast?.(`Co-Admin registered: ${created.displayName}`);
    } catch (err) {
      setRegisterFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to register admin.',
      });
    } finally {
      setRegistering(false);
    }
  };

  const handleAdminStatusChange = async (admin: RegisteredAdmin, status: AdminStatus) => {
    setBusyAdminId(admin.id);
    setAdminsError(null);
    try {
      const updated = await updateRegisteredAdminStatus(admin.id, status, {
        uid: admin.uid,
        email: admin.email,
      });
      if (updated) {
        setAdmins((prev) =>
          prev.map((a) =>
            a.id === admin.id || a.email.toLowerCase() === admin.email.toLowerCase()
              ? { ...a, status: updated.status, updatedAt: updated.updatedAt }
              : a
          )
        );
      }
      onToast?.(`${admin.displayName} status set to ${status}.`);
    } catch (err) {
      setAdminsError(err instanceof Error ? err.message : 'Unable to update admin status.');
    } finally {
      setBusyAdminId(null);
    }
  };

  const handleChangePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangePinMsg(null);
    if (!/^\d{6}$/.test(currentPin) || !/^\d{6}$/.test(newPin)) {
      setChangePinMsg({ type: 'err', text: 'Current PIN and new PIN must each be 6 numeric digits.' });
      return;
    }
    if (newPin !== confirmNewPin) {
      setChangePinMsg({ type: 'err', text: 'New PIN and confirmation PIN do not match.' });
      return;
    }
    setChangingPin(true);
    try {
      await changeControllerPin({ currentPin, newPin });
      setCurrentPin('');
      setNewPin('');
      setConfirmNewPin('');
      setChangePinMsg({
        type: 'ok',
        text: 'App Controller PIN updated and stored securely (salted SHA-256 hash) in Google Sheets.',
      });
      onToast?.('App Controller PIN updated.');
    } catch (err) {
      setChangePinMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update PIN.',
      });
    } finally {
      setChangingPin(false);
    }
  };

  const handleSaveGlobalDefaults = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDefaults(true);
    setDefaultsMsg(null);
    try {
      const res = await saveControllerAppDefaults(defaultsDraft);
      setDefaultsDraftRaw(res.defaults);
      setDefaultsDirty(false);
      onAppDefaultsSaved?.(res.publicConfig, res.defaults, res.savedToSheet);
      if (applyToOwnPreview) {
        onApplyDefaultsToMyView?.(res.defaults);
      }
      setDefaultsMsg({
        type: 'ok',
        text: res.savedToSheet
          ? `Global defaults (${res.defaults.dpiScale} DPI, ${res.defaults.textStyle} text, ${res.defaults.accentTheme} theme) saved to Firebase Database — live for all users.`
          : `Global defaults (${res.defaults.dpiScale} DPI) saved locally. Connect Firebase to sync live for all visitors.`,
      });
      onToast?.(`Global App Defaults saved (${res.defaults.dpiScale} DPI).`);
    } catch (err) {
      setDefaultsMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save global app defaults.',
      });
    } finally {
      setSavingDefaults(false);
    }
  };

  const handleSaveCommerceConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setCommerceMsg(null);
    if (!validateUpiId(commerceDraft.adminUpiId)) {
      setCommerceMsg({
        type: 'err',
        text: 'Enter a valid Admin UPI ID (example: yourname@okicici or business@upi).',
      });
      return;
    }
    if (!commerceDraft.controllerCoupon.code.trim()) {
      setCommerceMsg({
        type: 'err',
        text: 'Enter a Controller Reference / Coupon Code.',
      });
      return;
    }
    setSavingCommerce(true);
    try {
      const res = await saveControllerCommerceConfig(commerceDraft);
      setCommerceDraftRaw(res.config);
      setCommerceDirty(false);
      clearFormDraft('controller', 'commerce_config');
      onCommerceConfigSaved?.(res.publicConfig, res.config, res.savedToSheet);
      setCommerceMsg({
        type: 'ok',
        text: res.savedToSheet
          ? `Plans, UPI (${res.config.adminUpiId}), 3-level commission (${res.config.referralCommissionPercent}%/${res.config.referralL2Percent}%/${res.config.referralL3Percent}%), ${res.config.jobAcceptanceFeePercent}% job fee & coupon (${res.config.controllerCoupon.code}) saved to Google Sheets.`
          : `Saved locally (${res.config.adminUpiId}). Deploy updated Code.gs to sync live to Google Sheets.`,
      });
      onToast?.('Plans, UPI, Referral Tree & Fee Rates saved!');
    } catch (err) {
      setCommerceMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save commerce settings.',
      });
    } finally {
      setSavingCommerce(false);
    }
  };

  // ==================== LOCKED STATE: 6-DIGIT PIN GATE ====================
  if (!unlocked) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 max-w-md mx-auto space-y-5 shadow-sm">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white mx-auto flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              App Controller Locked
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {pendingSectionLabel ? (
                <>
                  Enter the 6-digit App Controller PIN to unlock{' '}
                  <strong className="text-slate-800 dark:text-slate-200">{pendingSectionLabel}</strong>{' '}
                  and system controls for this session.
                </>
              ) : (
                'Enter the 6-digit App Controller PIN to unlock protected settings, change PIN, and register admins.'
              )}
            </p>
          </div>

          {pinError && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 text-center">
              {pinError}
            </div>
          )}

          {/* 6-Digit PIN Dots */}
          <div className="flex items-center justify-center gap-2.5 py-1" aria-label="PIN entry progress">
            {[0, 1, 2, 3, 4, 5].map((idx) => {
              const filled = idx < pinInput.length;
              return (
                <div
                  key={idx}
                  className={`w-10 h-11 rounded-xl border-2 flex items-center justify-center font-mono text-lg font-bold transition-colors ${
                    filled
                      ? 'border-orange-600 bg-orange-50/70 dark:bg-orange-950/30 text-orange-600'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-400'
                  }`}
                >
                  {filled ? '•' : ''}
                </div>
              );
            })}
          </div>

          {/* Direct Keyboard / Paste PIN Input */}
          <div className="max-w-[260px] mx-auto">
            <input
              type="password"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              disabled={verifying}
              value={pinInput}
              onChange={(e) => {
                setPinError(null);
                const next = e.target.value.replace(/\D/g, '').slice(0, 6);
                setPinInput(next);
                if (next.length === 6) {
                  void handleVerifyPin(next);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && pinInput.length === 6) {
                  e.preventDefault();
                  void handleVerifyPin(pinInput);
                }
              }}
              placeholder="Enter 6-digit PIN"
              aria-label="Enter 6-digit App Controller PIN"
              className="w-full min-h-[42px] px-3 py-2 text-center font-mono tracking-[0.25em] text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/40"
            />
          </div>

          {/* Numeric Keypad */}
          <div className="grid grid-cols-3 gap-2.5 max-w-[260px] mx-auto">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                disabled={verifying}
                onClick={() => handlePadDigit(digit)}
                className="min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 font-mono text-base font-bold text-slate-900 dark:text-white active:scale-95 transition-transform disabled:opacity-50"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              disabled={verifying}
              onClick={() => {
                setPinInput('');
                setPinError(null);
              }}
              className="min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              Clear
            </button>
            <button
              type="button"
              disabled={verifying}
              onClick={() => handlePadDigit('0')}
              className="min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 font-mono text-base font-bold text-slate-900 dark:text-white active:scale-95 transition-transform disabled:opacity-50"
            >
              0
            </button>
            <button
              type="button"
              disabled={verifying}
              onClick={() => setPinInput((p) => p.slice(0, -1))}
              aria-label="Backspace"
              className="min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300"
            >
              <Delete className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            disabled={verifying || pinInput.length !== 6}
            onClick={() => void handleVerifyPin(pinInput)}
            className="brand-btn w-full min-h-[44px] rounded-xl text-sm font-semibold disabled:opacity-50"
          >
            {verifying ? 'Verifying PIN...' : 'Unlock App Controller'}
          </button>

          {/* Locked Panels Preview */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Locked Under App Controller
            </div>
            <div className="grid grid-cols-1 gap-1.5 text-xs text-slate-600 dark:text-slate-400">
              {PROTECTED_MODULE_CARDS.map((item) => (
                <div key={item.id} className="flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{item.title}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== UNLOCKED STATE: CONTROLLER CONSOLE ====================
  return (
    <div className="space-y-4">
      {/* Unlocked Header Strip */}
      <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <LockOpen className="w-5 h-5" />
          </div>
          <div>
            <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
              App Controller Unlocked (Active Session)
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              All 4 protected Settings modules, Admin Registration, and PIN rotation are unlocked until you lock or close this tab.
            </p>
            {unlockedViaLocalFallback && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300 font-medium mt-1">
                Unlocked using local PIN fallback. Open &ldquo;Server &amp; Cloud Storage&rdquo; below to update your server deployment for cloud PIN sync.
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setUnlockedViaLocalFallback(false);
            onLock();
            onToast?.('App Controller locked.');
          }}
          className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Lock className="w-3.5 h-3.5" />
          Lock Now
        </button>
      </div>

      {/* Console Sub-Tabs */}
      <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 flex-wrap">
        <button
          type="button"
          onClick={() => setActiveTab('controls')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'controls'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Shield className="w-3.5 h-3.5" />
          Protected Modules (4)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('defaults')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'defaults'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          App Defaults ({defaultsDraft.dpiScale} DPI)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('commerce')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'commerce'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Crown className="w-3.5 h-3.5 text-amber-500" />
          Plans, UPI &amp; Coupons
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('apps')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'apps'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Rocket className="w-3.5 h-3.5" />
          Other Apps
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('admins')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'admins'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <UserPlus className="w-3.5 h-3.5" />
          Admin Registration ({admins.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('pin')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'pin'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <KeyRound className="w-3.5 h-3.5" />
          Change PIN
        </button>
      </div>

      {/* TAB 1: PROTECTED MODULES */}
      {activeTab === 'controls' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {PROTECTED_MODULE_CARDS.map((card) => {
            const Icon = card.icon;
            const meta =
              card.id === 'permissions'
                ? `${enabledPermissionsCount}/4 on`
                : card.id === 'google_storage'
                ? appsScriptConnected
                  ? 'Live'
                  : 'Local'
                : card.id === 'offline'
                ? `${cachedJobsCount} cached`
                : 'Active';
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onOpenProtectedSection(card.id)}
                className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-orange-500/60 p-4 flex items-start justify-between gap-3 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {card.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {card.subtitle}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                  {meta} →
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* TAB 1B: GLOBAL APP DEFAULTS (SAVED IN FIREBASE FIRESTORE app_settings/default_appearance) */}
      {activeTab === 'defaults' && (
        <form onSubmit={handleSaveGlobalDefaults} className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 brand-text" />
                  Global App Defaults (Visible to All Users)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
                  Set the default DPI, theme, text style, card style, and startup preferences saved live in Firebase Database{' '}
                  <code className="font-mono">app_settings/default_appearance</code>. Everyone sees these defaults automatically unless they choose their own personal overrides in Settings.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDefaultsDraft(BUILTIN_APP_DEFAULTS)}
                className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                Reset to 450 Baseline
              </button>
            </div>

            {defaultsMsg && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                  defaultsMsg.type === 'ok'
                    ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                    : 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                }`}
              >
                {defaultsMsg.text}
              </div>
            )}

            {/* Global Default DPI */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Default Display DPI (Android Scale)
                </span>
                <span className="text-[11px] font-mono text-slate-500">
                  Selected: {defaultsDraft.dpiScale} DPI
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {DPI_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setDefaultsDraft((prev) => ({ ...prev, dpiScale: opt.key }))}
                    className={`min-h-[68px] p-3 rounded-xl border text-left transition-colors ${
                      defaultsDraft.dpiScale === opt.key
                        ? 'brand-border brand-soft'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-sm font-bold">{opt.label}</span>
                      <span className="text-[10px] font-semibold opacity-80">{opt.badge}</span>
                    </div>
                    <div className="text-[11px] opacity-75 mt-1 leading-snug">
                      {opt.scalePct} · {opt.key === '400' ? 'Larger UI' : opt.key === '450' ? 'Standard' : opt.key === '500' ? 'Compact' : 'Max fit'}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Color Mode + Layout Density + Card Style */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-900 dark:text-white">
                  Default Color Mode
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['light', 'dark', 'system'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDefaultsDraft((prev) => ({ ...prev, themeMode: m }))}
                      className={`min-h-[40px] px-2 py-1.5 rounded-xl border text-xs font-semibold capitalize ${
                        defaultsDraft.themeMode === m
                          ? 'brand-border brand-soft'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-900 dark:text-white">
                  Default Card Surface Style
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {CARD_STYLE_OPTIONS.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => setDefaultsDraft((prev) => ({ ...prev, cardStyle: c.key }))}
                      className={`min-h-[40px] px-2 py-1.5 rounded-xl border text-xs font-semibold ${
                        defaultsDraft.cardStyle === c.key
                          ? 'brand-border brand-soft'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {c.key === 'glass3d' ? '3D Glass' : c.key === 'flat' ? 'Flat' : 'Contrast'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-900 dark:text-white">
                  Default Spacing Density
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {DENSITY_OPTIONS.map((d) => (
                    <button
                      key={d.key}
                      type="button"
                      onClick={() => setDefaultsDraft((prev) => ({ ...prev, layoutDensity: d.key }))}
                      className={`min-h-[40px] px-2 py-1.5 rounded-xl border text-xs font-semibold ${
                        defaultsDraft.layoutDensity === d.key
                          ? 'brand-border brand-soft'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Global Default Text Style */}
            <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                <Type className="w-3.5 h-3.5 brand-text" />
                Default Text Style (Across All Pages)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {TEXT_STYLE_OPTIONS.map((ts) => (
                  <button
                    key={ts.key}
                    type="button"
                    onClick={() => setDefaultsDraft((prev) => ({ ...prev, textStyle: ts.key }))}
                    className={`min-h-[68px] p-3 rounded-xl border text-left transition-colors ${
                      defaultsDraft.textStyle === ts.key
                        ? 'brand-border brand-soft'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="text-xs font-bold" style={{ fontFamily: ts.fontPreviewCss }}>
                      {ts.label}
                    </div>
                    <div className="text-[11px] opacity-75 mt-0.5">{ts.subtitle}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Global Default Accent Palette */}
            <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Default Color Accent Theme
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ACCENT_OPTIONS.map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => setDefaultsDraft((prev) => ({ ...prev, accentTheme: preset.key }))}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
                      defaultsDraft.accentTheme === preset.key
                        ? 'brand-border brand-soft'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span className="truncate">{preset.label}</span>
                    <span className="flex items-center gap-1 shrink-0">
                      <span className="w-3 h-3 rounded-full" style={{ backgroundColor: preset.primary }} />
                      <span className="w-3 h-3 rounded-full" style={{ backgroundColor: preset.secondary }} />
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Global Default 3D Bottom Navigation Style (6 Styles) */}
            <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Default Mobile Bottom Navigation (6 3D Styles)
                </span>
                <span className="text-[11px] font-mono text-slate-500">
                  {BOTTOM_NAV_STYLE_OPTIONS.find((o) => o.key === defaultsDraft.bottomNavStyle)?.label}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {BOTTOM_NAV_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setDefaultsDraft((prev) => ({ ...prev, bottomNavStyle: opt.key }))}
                    className={`min-h-[64px] p-3 rounded-xl border text-left transition-colors ${
                      defaultsDraft.bottomNavStyle === opt.key
                        ? 'brand-border brand-soft'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold truncate">{opt.label}</span>
                      <span className="text-[10px] font-mono opacity-80 shrink-0">{opt.badge}</span>
                    </div>
                    <div className="text-[11px] opacity-75 mt-0.5 leading-snug">{opt.subtitle}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Global Default 3D Header Bar Style (5 Styles) */}
            <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Default Top Header Bar Style (5 3D Styles)
                </span>
                <span className="text-[11px] font-mono text-slate-500">
                  {HEADER_STYLE_OPTIONS.find((o) => o.key === defaultsDraft.headerStyle)?.label}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {HEADER_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setDefaultsDraft((prev) => ({ ...prev, headerStyle: opt.key }))}
                    className={`min-h-[64px] p-3 rounded-xl border text-left transition-colors ${
                      defaultsDraft.headerStyle === opt.key
                        ? 'brand-border brand-soft'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold truncate">{opt.label}</span>
                      <span className="text-[10px] font-mono opacity-80 shrink-0">{opt.badge}</span>
                    </div>
                    <div className="text-[11px] opacity-75 mt-0.5 leading-snug">{opt.subtitle}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Global Default 3D Slide / Sidebar Menu Style (5 Styles) */}
            <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Default Slide Menu &amp; Sidebar Style (5 3D Styles)
                </span>
                <span className="text-[11px] font-mono text-slate-500">
                  {SIDEBAR_STYLE_OPTIONS.find((o) => o.key === defaultsDraft.sidebarStyle)?.label}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {SIDEBAR_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setDefaultsDraft((prev) => ({ ...prev, sidebarStyle: opt.key }))}
                    className={`min-h-[64px] p-3 rounded-xl border text-left transition-colors ${
                      defaultsDraft.sidebarStyle === opt.key
                        ? 'brand-border brand-soft'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold truncate">{opt.label}</span>
                      <span className="text-[10px] font-mono opacity-80 shrink-0">{opt.badge}</span>
                    </div>
                    <div className="text-[11px] opacity-75 mt-0.5 leading-snug">{opt.subtitle}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Default Startup Page & Explore Map View */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label className="block text-xs font-bold text-slate-900 dark:text-white mb-1.5">
                  Default Startup Screen
                </label>
                <select
                  value={defaultsDraft.defaultStartTab}
                  onChange={(e) =>
                    setDefaultsDraft((prev) => ({
                      ...prev,
                      defaultStartTab: e.target.value as AppAppearanceDefaults['defaultStartTab'],
                    }))
                  }
                  className="w-full min-h-[42px] px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {START_TAB_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label} — {opt.subtitle}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-900 dark:text-white mb-1.5">
                  Default Explore Map View
                </label>
                <select
                  value={defaultsDraft.defaultMapView}
                  onChange={(e) =>
                    setDefaultsDraft((prev) => ({
                      ...prev,
                      defaultMapView: e.target.value as AppAppearanceDefaults['defaultMapView'],
                    }))
                  }
                  className="w-full min-h-[42px] px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {MAP_VIEW_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label} — {opt.subtitle}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Default Motion, Tactile & Sound */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <label className="min-h-[46px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer">
                <span>Reduced Motion Default</span>
                <input
                  type="checkbox"
                  checked={defaultsDraft.reducedMotion}
                  onChange={(e) =>
                    setDefaultsDraft((prev) => ({ ...prev, reducedMotion: e.target.checked }))
                  }
                />
              </label>
              <label className="min-h-[46px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer">
                <span>Tactile Press Feedback</span>
                <input
                  type="checkbox"
                  checked={defaultsDraft.tactileFeedback}
                  onChange={(e) =>
                    setDefaultsDraft((prev) => ({ ...prev, tactileFeedback: e.target.checked }))
                  }
                />
              </label>
              <label className="min-h-[46px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer">
                <span>Alert Sound Chime Default</span>
                <input
                  type="checkbox"
                  checked={defaultsDraft.notifSoundEnabled}
                  onChange={(e) =>
                    setDefaultsDraft((prev) => ({ ...prev, notifSoundEnabled: e.target.checked }))
                  }
                />
              </label>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyToOwnPreview}
                  onChange={(e) => setApplyToOwnPreview(e.target.checked)}
                />
                Apply these defaults to my current view right away
              </label>

              <button
                type="submit"
                disabled={savingDefaults}
                className="brand-btn min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {savingDefaults ? 'Saving to Firebase...' : 'Save Global Defaults to Firebase'}
              </button>
            </div>

            {currentAppDefaults?.updatedAt && (
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Last Firebase update: {new Date(currentAppDefaults.updatedAt).toLocaleString()}
                {currentAppDefaults.updatedBy ? ` · by ${currentAppDefaults.updatedBy}` : ''}
              </div>
            )}
          </div>
        </form>
      )}

      {/* TAB 1C: PLANS, ADMIN UPI, REFERRAL COMMISSION & CONTROLLER COUPON STUDIO */}
      {activeTab === 'commerce' && (
        <form onSubmit={handleSaveCommerceConfig} className="space-y-4">
          {commerceMsg && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                commerceMsg.type === 'ok'
                  ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                  : 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
              }`}
            >
              {commerceMsg.text}
            </div>
          )}

          {/* SET 1: OFFICIAL ADMIN UPI RECEIVING DETAILS */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <QrCode className="w-4 h-4 brand-text" />
                  Set 1 · Official Admin Receiving UPI ID (Wallet Top-Up &amp; Subscriptions)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  All Wallet Add-Money and Pro Subscription payments open directly to this UPI ID with exact amount &amp; QR.
                </p>
              </div>
              <span
                className={`text-[11px] font-semibold shrink-0 ${
                  validateUpiId(commerceDraft.adminUpiId)
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {validateUpiId(commerceDraft.adminUpiId) ? 'Valid UPI ✓' : 'Check Format'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Admin Receiving UPI ID *
                </label>
                <input
                  type="text"
                  required
                  value={commerceDraft.adminUpiId}
                  onChange={(e) =>
                    setCommerceDraft((prev) => ({ ...prev, adminUpiId: e.target.value.trim() }))
                  }
                  placeholder="yourname@okaxis"
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Payee Display Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={commerceDraft.adminUpiPayeeName}
                  onChange={(e) =>
                    setCommerceDraft((prev) => ({ ...prev, adminUpiPayeeName: e.target.value }))
                  }
                  placeholder="Work Workers Official"
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* SET 2: 3-LEVEL REFERRAL TREE RATES & JOB ACCEPTANCE FEE % */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Gift className="w-4 h-4 text-amber-500" />
                  Set 2 · Two-Party Referral Tree Rates &amp; Job Acceptance Fee (%)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Configure 3-level referrer commissions AND the referred buyer welcome bonus auto-credited to both Wallets on Pro plan purchases.
                </p>
              </div>
              <span className="font-mono text-xs font-bold brand-text tabular-nums">
                Tree: {commerceDraft.referralCommissionPercent}% / {commerceDraft.referralL2Percent}% / {commerceDraft.referralL3Percent}% · Buyer: {commerceDraft.referredUserBonusPercent}% · Fee: {commerceDraft.jobAcceptanceFeePercent}%
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 space-y-1.5">
                <label className="block text-xs font-bold text-slate-900 dark:text-white">
                  Level 1 Direct (%)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    value={commerceDraft.referralCommissionPercent}
                    onChange={(e) =>
                      setCommerceDraft((prev) => ({
                        ...prev,
                        referralCommissionPercent: Math.min(50, Math.max(0, Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                  <span className="text-xs font-semibold text-slate-500">%</span>
                </div>
                <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                  ₹499 plan → {formatINR(Math.round((499 * commerceDraft.referralCommissionPercent) / 100))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 space-y-1.5">
                <label className="block text-xs font-bold text-slate-900 dark:text-white">
                  Level 2 Upline (%)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    value={commerceDraft.referralL2Percent}
                    onChange={(e) =>
                      setCommerceDraft((prev) => ({
                        ...prev,
                        referralL2Percent: Math.min(50, Math.max(0, Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                  <span className="text-xs font-semibold text-slate-500">%</span>
                </div>
                <div className="text-[11px] font-mono text-indigo-700 dark:text-indigo-400">
                  ₹499 plan → {formatINR(Math.round((499 * commerceDraft.referralL2Percent) / 100))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 space-y-1.5">
                <label className="block text-xs font-bold text-slate-900 dark:text-white">
                  Level 3 Top Upline (%)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    value={commerceDraft.referralL3Percent}
                    onChange={(e) =>
                      setCommerceDraft((prev) => ({
                        ...prev,
                        referralL3Percent: Math.min(50, Math.max(0, Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                  <span className="text-xs font-semibold text-slate-500">%</span>
                </div>
                <div className="text-[11px] font-mono text-amber-700 dark:text-amber-400">
                  ₹499 plan → {formatINR(Math.round((499 * commerceDraft.referralL3Percent) / 100))}
                </div>
              </div>

              <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/70 bg-emerald-50/60 dark:bg-emerald-950/25 p-3 space-y-1.5">
                <label className="block text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  New User Bonus (%)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    value={commerceDraft.referredUserBonusPercent}
                    onChange={(e) =>
                      setCommerceDraft((prev) => ({
                        ...prev,
                        referredUserBonusPercent: Math.min(50, Math.max(0, Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono font-bold rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">%</span>
                </div>
                <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                  ₹499 plan → {formatINR(Math.round((499 * commerceDraft.referredUserBonusPercent) / 100))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 space-y-1.5">
                <label className="block text-xs font-bold text-slate-900 dark:text-white">
                  Worker Job Fee (%)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    disabled={commerceDraft.enableJobFees === false}
                    value={commerceDraft.jobAcceptanceFeePercent}
                    onChange={(e) =>
                      setCommerceDraft((prev) => ({
                        ...prev,
                        jobAcceptanceFeePercent: Math.min(50, Math.max(0, Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white disabled:opacity-50"
                  />
                  <span className="text-xs font-semibold text-slate-500">%</span>
                </div>
                <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                  {commerceDraft.enableJobFees === false
                    ? 'Charges OFF → ₹0 fee & no wallet check'
                    : `On ₹100 job → ${formatINR(Math.round((100 * commerceDraft.jobAcceptanceFeePercent) / 100 * 100) / 100)} fee`}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>Charge Fees &amp; Escrow on Job Apply / Approve</span>
                  <span
                    className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md ${
                      commerceDraft.enableJobFees !== false
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    }`}
                  >
                    {commerceDraft.enableJobFees !== false ? 'CHARGES ON' : 'FREE / ₹0 ALLOWED'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  When OFF, both workers and employers with ₹0 wallet balance can apply, post, and confirm jobs freely with zero acceptance fee deduction or escrow lock block.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={commerceDraft.enableJobFees !== false}
                onClick={() =>
                  setCommerceDraft((prev) => ({
                    ...prev,
                    enableJobFees: prev.enableJobFees === false,
                  }))
                }
                className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-bold transition-colors shrink-0 ${
                  commerceDraft.enableJobFees !== false
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'bg-emerald-600 text-white hover:bg-emerald-700'
                }`}
              >
                {commerceDraft.enableJobFees !== false ? 'Fees Active (Tap to Turn OFF)' : 'Free Mode ON (Tap to Enable Fees)'}
              </button>
            </div>
          </div>

          {/* SET 3: APP CONTROLLER REFERENCE / COUPON CODE & VALIDITY */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Tag className="w-4 h-4 text-emerald-600" />
                  Set 3 · App Controller Reference / Coupon Code &amp; Validity
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Configure your official editable coupon code, discount %, visibility to new users, and start/end dates.
                </p>
              </div>
              <span
                className={`text-xs font-bold capitalize ${
                  couponValidityPreview.status === 'active'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : couponValidityPreview.status === 'scheduled'
                    ? 'text-indigo-700 dark:text-indigo-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                Status: {couponValidityPreview.status} · {couponValidityPreview.remainingLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Controller Coupon / Ref Code *
                </label>
                <input
                  type="text"
                  required
                  maxLength={24}
                  value={commerceDraft.controllerCoupon.code}
                  onChange={(e) =>
                    setCommerceDraft((prev) => ({
                      ...prev,
                      controllerCoupon: {
                        ...prev.controllerCoupon,
                        code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
                      },
                    }))
                  }
                  placeholder="WELCOME20"
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-mono font-bold uppercase rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Subscription Discount (%) *
                </label>
                <input
                  type="number"
                  min={0}
                  max={90}
                  required
                  value={commerceDraft.controllerCoupon.discountPercent}
                  onChange={(e) =>
                    setCommerceDraft((prev) => ({
                      ...prev,
                      controllerCoupon: {
                        ...prev.controllerCoupon,
                        discountPercent: Math.min(90, Math.max(0, Number(e.target.value) || 0)),
                      },
                    }))
                  }
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-mono font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-end">
                <label className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                  <span>Show to New Users</span>
                  <input
                    type="checkbox"
                    checked={commerceDraft.controllerCoupon.showToNewUsers}
                    onChange={(e) =>
                      setCommerceDraft((prev) => ({
                        ...prev,
                        controllerCoupon: {
                          ...prev.controllerCoupon,
                          showToNewUsers: e.target.checked,
                        },
                      }))
                    }
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  Valid From (Start Date) *
                </label>
                <input
                  type="date"
                  required
                  value={commerceDraft.controllerCoupon.validFrom}
                  onChange={(e) =>
                    setCommerceDraft((prev) => ({
                      ...prev,
                      controllerCoupon: {
                        ...prev.controllerCoupon,
                        validFrom: e.target.value,
                      },
                    }))
                  }
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  Valid Until (End Date) *
                </label>
                <input
                  type="date"
                  required
                  value={commerceDraft.controllerCoupon.validUntil}
                  onChange={(e) =>
                    setCommerceDraft((prev) => ({
                      ...prev,
                      controllerCoupon: {
                        ...prev.controllerCoupon,
                        validUntil: e.target.value,
                      },
                    }))
                  }
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="rounded-xl border border-indigo-200/70 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/20 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
              <span>
                Validity Window: <strong>{couponValidityPreview.startFormatted}</strong> →{' '}
                <strong>{couponValidityPreview.endFormatted}</strong>
              </span>
              <span className="font-mono font-semibold text-indigo-700 dark:text-indigo-300">
                Total: {couponValidityPreview.totalLabel} ({couponValidityPreview.totalDays} days) ·{' '}
                {couponValidityPreview.remainingLabel}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Coupon Banner Note (Optional)
              </label>
              <input
                type="text"
                maxLength={140}
                value={commerceDraft.controllerCoupon.description || ''}
                onChange={(e) =>
                  setCommerceDraft((prev) => ({
                    ...prev,
                    controllerCoupon: {
                      ...prev.controllerCoupon,
                      description: e.target.value,
                    },
                  }))
                }
                placeholder="Official welcome discount on Pro subscription plans"
                className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* SET 4: SUBSCRIPTION PLANS EDITOR (MONTHLY, QUARTERLY, YEARLY) */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Crown className="w-4 h-4 text-amber-500" />
                  Set 4 · Subscription Plans (Monthly, Quarterly, Yearly Pro)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Customize plan pricing (₹), duration in days (shown in Months &amp; Days to members), badge labels, and visibility.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setCommerceDraft((prev) => ({
                    ...prev,
                    subscriptionPlans: DEFAULT_COMMERCE_CONFIG.subscriptionPlans,
                  }))
                }
                className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:underline whitespace-nowrap"
              >
                Reset Default Plans
              </button>
            </div>

            <div className="space-y-3">
              {commerceDraft.subscriptionPlans.map((plan, index) => (
                <div
                  key={plan.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Plan #{index + 1} · {formatMonthsAndDays(plan.durationDays)} ({plan.durationDays} days)
                    </div>
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={plan.isActive !== false}
                        onChange={(e) => {
                          const nextPlans = commerceDraft.subscriptionPlans.map((p, i) =>
                            i === index ? { ...p, isActive: e.target.checked } : p
                          );
                          setCommerceDraft((prev) => ({ ...prev, subscriptionPlans: nextPlans }));
                        }}
                      />
                      Active
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Plan Name
                      </label>
                      <input
                        type="text"
                        required
                        value={plan.name}
                        onChange={(e) => {
                          const nextPlans = commerceDraft.subscriptionPlans.map((p, i) =>
                            i === index ? { ...p, name: e.target.value } : p
                          );
                          setCommerceDraft((prev) => ({ ...prev, subscriptionPlans: nextPlans }));
                        }}
                        className="w-full min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Price (INR ₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={plan.priceInr}
                        onChange={(e) => {
                          const parsed = Number(e.target.value);
                          const nextPlans = commerceDraft.subscriptionPlans.map((p, i) =>
                            i === index
                              ? { ...p, priceInr: Math.max(0, Number.isFinite(parsed) ? Math.round(parsed) : 0) }
                              : p
                          );
                          setCommerceDraft((prev) => ({ ...prev, subscriptionPlans: nextPlans }));
                        }}
                        className="w-full min-h-[40px] px-3 py-1.5 text-xs font-mono font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Validity (Days)
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={plan.durationDays}
                        onChange={(e) => {
                          const nextPlans = commerceDraft.subscriptionPlans.map((p, i) =>
                            i === index
                              ? { ...p, durationDays: Math.max(1, Number(e.target.value) || 30) }
                              : p
                          );
                          setCommerceDraft((prev) => ({ ...prev, subscriptionPlans: nextPlans }));
                        }}
                        className="w-full min-h-[40px] px-3 py-1.5 text-xs font-mono font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Highlight Label
                      </label>
                      <input
                        type="text"
                        value={plan.badge || ''}
                        onChange={(e) => {
                          const nextPlans = commerceDraft.subscriptionPlans.map((p, i) =>
                            i === index ? { ...p, badge: e.target.value } : p
                          );
                          setCommerceDraft((prev) => ({ ...prev, subscriptionPlans: nextPlans }));
                        }}
                        placeholder="Most Popular"
                        className="w-full min-h-[40px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={savingCommerce}
                className="brand-btn min-h-[44px] px-6 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {savingCommerce
                  ? 'Saving Plans, UPI & Coupons...'
                  : 'Save Plans, UPI & Coupons to Sheet'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* TAB 2: DEVELOPER OTHER APPS MANAGER (DEDICATED SHEET) */}
      {activeTab === 'apps' && (
        <DeveloperAppsManager
          onAppsChanged={onDeveloperAppsChanged}
          onOpenAboutDeveloper={onOpenAboutDeveloper}
          onToast={onToast}
        />
      )}

      {/* TAB 3: MULTI-ADMIN REGISTRATION & REGISTRY */}
      {activeTab === 'admins' && (
        <div className="space-y-5">
          {/* Registration Form */}
          <form
            onSubmit={handleRegisterAdmin}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <UserPlus className="w-4 h-4 brand-text" />
                  Register Co-Admin (Select User or Enter Email)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  No password needed — synced to Firebase <code className="font-mono">/admins</code> &amp; Google Sheets <code className="font-mono">Admins</code>. Co-Admin logs in via Google Auth.
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs shrink-0">
                <button
                  type="button"
                  onClick={() => setAdminRegMode('select_user')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                    adminRegMode === 'select_user'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Select Existing User
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdminRegMode('email');
                    setSelectedUserUid('');
                  }}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                    adminRegMode === 'email'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Add by Email
                </button>
              </div>
            </div>

            {registerFeedback && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                  registerFeedback.type === 'ok'
                    ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                    : 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                }`}
              >
                {registerFeedback.text}
              </div>
            )}

            {adminRegMode === 'select_user' && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Pick a Signed-Up Member ({candidateUsers.length} eligible)
                  </span>
                  {selectedUserUid && (
                    <button
                      type="button"
                      onClick={() => setSelectedUserUid('')}
                      className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      Clear selection
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={candidateSearch}
                    onChange={(e) => setCandidateSearch(e.target.value)}
                    placeholder="Search user by name, email, phone or city..."
                    className="w-full min-h-[38px] pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
                {candidateUsers.length === 0 ? (
                  <p className="text-[11px] text-slate-500 py-2">
                    No matching non-admin users found. Switch to &ldquo;Add by Email&rdquo; above to pre-authorize any Gmail/Google account directly.
                  </p>
                ) : (
                  <div className="max-h-44 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    {candidateUsers.map((candidate) => {
                      const picked = selectedUserUid === candidate.uid;
                      return (
                        <button
                          key={candidate.uid}
                          type="button"
                          onClick={() => handlePickExistingUser(candidate)}
                          className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors ${
                            picked
                              ? 'bg-indigo-50 dark:bg-indigo-950/40'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {candidate.displayName}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 truncate">
                              {candidate.email}
                              {candidate.phone ? ` · ${candidate.phone}` : ''}
                            </div>
                          </div>
                          <span
                            className={`text-[11px] font-semibold px-2 py-1 rounded-md shrink-0 ${
                              picked
                                ? 'bg-indigo-600 text-white'
                                : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {picked ? 'Selected ✓' : 'Select'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g., Bhupendra Parte"
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Google Sign-In Email *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (selectedUserUid) setSelectedUserUid('');
                  }}
                  placeholder="coadmin@gmail.com"
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Phone / WhatsApp (Optional)
                </label>
                <input
                  type="tel"
                  maxLength={24}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Designation / Role Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="District Coordinator / Operations Co-Admin"
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  City / Branch
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Betul, Madhya Pradesh"
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-end">
                <div className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/20 text-[11px] text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Passwordless Google Sign-In enabled automatically</span>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Office / Branch Address
              </label>
              <input
                type="text"
                maxLength={240}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Shop/Office number, Street, Ganj / Kothi Bazar, Betul"
                className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Responsibilities / Notes
              </label>
              <textarea
                rows={2}
                maxLength={300}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Handles KYC approvals, Betul zone disputes, and employer onboarding"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={registering}
              className="brand-btn min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
            >
              <UserCheck className="w-4 h-4" />
              {registering
                ? 'Saving Co-Admin...'
                : selectedUserUid
                  ? 'Promote Selected User to Co-Admin'
                  : 'Register Co-Admin (Firebase & Sheet)'}
            </button>
          </form>

          {/* Registered Admins Directory */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Registered Admins Directory ({admins.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Active admins can sign in and access Admin Desk, KYC approvals, and API Keys Config.
                </p>
              </div>
              <button
                type="button"
                disabled={loadingAdmins}
                onClick={() => void loadAdmins()}
                className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingAdmins ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            {adminsError && (
              <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {adminsError}
              </div>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {admins.map((admin) => (
                <div
                  key={admin.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-slate-900 dark:text-white">
                        {admin.displayName}
                      </span>
                      <span className="text-xs text-slate-500">· {admin.designation}</span>
                      <span
                        className={`text-[11px] font-semibold capitalize ${
                          admin.status === 'active'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : admin.status === 'suspended'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        · {admin.status}
                      </span>
                      {admin.isBootstrap && (
                        <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400">
                          · Primary
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-mono">{admin.email}</span>
                      {admin.phone && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Phone className="w-3 h-3" />
                          {admin.phone}
                        </span>
                      )}
                      {admin.city && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          {admin.city}
                        </span>
                      )}
                    </div>

                    {admin.address && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Address: {admin.address}
                      </div>
                    )}
                    {admin.notes && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Notes: {admin.notes}
                      </div>
                    )}
                  </div>

                  {!admin.isBootstrap && (
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      {admin.status !== 'active' ? (
                        <button
                          type="button"
                          disabled={busyAdminId === admin.id}
                          onClick={() => void handleAdminStatusChange(admin, 'active')}
                          className="min-h-[34px] px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Activate
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyAdminId === admin.id}
                          onClick={() => void handleAdminStatusChange(admin, 'suspended')}
                          className="min-h-[34px] px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          Suspend
                        </button>
                      )}
                      {admin.status !== 'revoked' && (
                        <button
                          type="button"
                          disabled={busyAdminId === admin.id}
                          onClick={() => void handleAdminStatusChange(admin, 'revoked')}
                          className="min-h-[34px] px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <UserX className="w-3.5 h-3.5" />
                          Revoke
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CHANGE CONTROLLER PIN */}
      {activeTab === 'pin' && (
        <form
          onSubmit={handleChangePinSubmit}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 max-w-md space-y-4"
        >
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 brand-text" />
              Change App Controller PIN
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Your new 6-digit PIN is hashed with a unique cryptographic salt and saved privately in Google Sheets <code className="font-mono">App_Config</code>.
            </p>
          </div>

          {changePinMsg && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                changePinMsg.type === 'ok'
                  ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                  : 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
              }`}
            >
              {changePinMsg.text}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Current 6-Digit PIN *
            </label>
            <input
              type="password"
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              required
              value={currentPin}
              onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••••"
              className="w-full min-h-[44px] px-3 py-2 font-mono tracking-widest text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              New 6-Digit PIN *
            </label>
            <input
              type="password"
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              required
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••••"
              className="w-full min-h-[44px] px-3 py-2 font-mono tracking-widest text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Confirm New 6-Digit PIN *
            </label>
            <input
              type="password"
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              required
              value={confirmNewPin}
              onChange={(e) => setConfirmNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••••"
              className="w-full min-h-[44px] px-3 py-2 font-mono tracking-widest text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={changingPin}
            className="brand-btn w-full min-h-[44px] py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50"
          >
            {changingPin ? 'Updating PIN in Sheets...' : 'Save New Controller PIN'}
          </button>
        </form>
      )}
    </div>
  );
};
