import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Gift,
  Loader2,
  Lock,
  Mail,
  Phone,
  Smartphone,
  User,
  X,
} from 'lucide-react';
import {
  generatePinSalt,
  hashUserPin,
  isValidSixDigitPin,
  saveFirebaseSessionCache,
  syncUserToFirestore,
  updateRealtimeStatus,
} from '../services/firebaseService';
import {
  DEFAULT_INSTANT_REFERRAL_RULES,
  resolveReferrerPreviewByCode,
} from '../services/instantReferralEngine';
import { useFormShieldLock } from '../utils/formShield';
import type {
  AuthUser,
  InstantReferralRules,
  LanguageCode,
  NetworkIdentity,
  PrivateUser,
  PublicProfile,
} from '../types';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

export interface ProfileOnboardingSavePayload {
  publicProfile: PublicProfile;
  privateUser: PrivateUser;
  authUser: AuthUser;
}

interface ProfileOnboardingModalProps {
  isOpen: boolean;
  language?: LanguageCode;
  user: AuthUser | null;
  publicProfile: PublicProfile | null;
  privateUser: PrivateUser | null;
  initialReferralCode?: string;
  instantReferralRules?: InstantReferralRules;
  publicProfiles?: PublicProfile[];
  pendingJobTitle?: string | null;
  onSkip: () => void;
  onSaved: (payload: ProfileOnboardingSavePayload) => void;
}

function normalizeTenDigitIndianMobile(raw: string): string {
  const digits = String(raw || '').replace(/\D+/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits.slice(-10);
}

export const ProfileOnboardingModal: React.FC<ProfileOnboardingModalProps> = ({
  isOpen,
  language = 'en',
  user,
  publicProfile,
  privateUser,
  initialReferralCode = '',
  instantReferralRules = DEFAULT_INSTANT_REFERRAL_RULES,
  publicProfiles = [],
  pendingJobTitle = null,
  onSkip,
  onSaved,
}) => {
  const isHi = language === 'hi';
  const [referredByCode, setReferredByCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supportsContactPicker, setSupportsContactPicker] = useState(false);

  useFormShieldLock('profile_onboarding_modal', isOpen);

  useEffect(() => {
    if (typeof navigator === 'undefined') return;
    const nav = navigator as Navigator & {
      contacts?: { select?: (props: string[], opts?: { multiple?: boolean }) => Promise<Array<{ tel?: string[]; name?: string[] }>> };
    };
    setSupportsContactPicker(Boolean(nav.contacts && typeof nav.contacts.select === 'function'));
  }, []);

  useEffect(() => {
    if (!isOpen || !user) return;
    setError(null);
    setDisplayName((publicProfile?.displayName || user.displayName || '').trim());
    setPhone(normalizeTenDigitIndianMobile(privateUser?.phone || ''));
    setPin('');
    setConfirmPin('');
    setShowPin(false);
    setReferredByCode(
      (privateUser?.referredByCode || initialReferralCode || '').trim().toUpperCase()
    );
  }, [isOpen, user, publicProfile, privateUser, initialReferralCode]);

  const referralPreview = useMemo(
    () => resolveReferrerPreviewByCode(referredByCode, publicProfiles, instantReferralRules),
    [referredByCode, publicProfiles, instantReferralRules]
  );

  if (!isOpen || !user) return null;

  const isLockedReferrer = Boolean(
    (privateUser?.referredByCode || initialReferralCode || '').trim()
  );

  const handlePickSimOrContactPhone = async () => {
    try {
      const nav = navigator as Navigator & {
        contacts?: { select?: (props: string[], opts?: { multiple?: boolean }) => Promise<Array<{ tel?: string[]; name?: string[] }>> };
      };
      if (!nav.contacts?.select) return;
      const picked = await nav.contacts.select(['tel', 'name'], { multiple: false });
      const firstTel = picked?.[0]?.tel?.[0];
      if (firstTel) {
        const cleaned = normalizeTenDigitIndianMobile(firstTel);
        if (cleaned) setPhone(cleaned);
      }
      if (!displayName.trim() && picked?.[0]?.name?.[0]) {
        setDisplayName(picked[0].name[0].trim());
      }
    } catch {
      // User canceled picker — silent
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);

    const cleanName = displayName.trim();
    const cleanPhone = normalizeTenDigitIndianMobile(phone);
    const cleanRef = referredByCode.trim().toUpperCase();

    if (cleanName.length < 2) {
      setError(
        isHi ? 'कृपया अपना सही नाम दर्ज करें।' : 'Please enter your full name (at least 2 characters).'
      );
      return;
    }
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setError(
        isHi
          ? 'कृपया 10 अंकों का सही मोबाइल नंबर दर्ज करें।'
          : 'Please enter a valid 10-digit Indian mobile number.'
      );
      return;
    }
    const cleanPin = pin.replace(/\D+/g, '').slice(0, 6);
    const cleanConfirmPin = confirmPin.replace(/\D+/g, '').slice(0, 6);
    const mustSetPin = !privateUser?.hasPin || cleanPin.length > 0 || cleanConfirmPin.length > 0;
    if (mustSetPin) {
      if (!isValidSixDigitPin(cleanPin)) {
        setError(
          isHi
            ? 'कृपया ठीक 6 अंकों का सिक्योरिटी PIN बनाएं।'
            : 'Please create a valid 6-digit numeric PIN (replaces password).'
        );
        return;
      }
      if (cleanPin !== cleanConfirmPin) {
        setError(
          isHi
            ? 'दोनों 6-अंकों के PIN मेल नहीं खा रहे।'
            : 'Both 6-digit PIN entries must match.'
        );
        return;
      }
    }

    setSaving(true);
    try {
      const uid = user.uid;
      const nowIso = new Date().toISOString();
      const preservedIdentity: NetworkIdentity =
        publicProfile?.networkIdentity || privateUser?.networkIdentity || 'worker';
      const preservedCity = (publicProfile?.city || '').trim() || 'Betul';
      const preservedSkills = Array.isArray(publicProfile?.skills) ? publicProfile!.skills : [];
      const isHiringRole =
        preservedIdentity === 'shop_owner' || preservedIdentity === 'contractor';

      const nextAuthUser: AuthUser = {
        ...user,
        displayName: cleanName,
      };
      const nextPublicProfile: PublicProfile = {
        ...(publicProfile || {
          uid,
          role: user.isAdmin ? 'admin' : 'user',
          availableForWork: true,
          verificationStatus: 'unverified',
          accountStatus: 'active',
          isPublic: true,
          ratingAvg: 0,
          ratingCount: 0,
          completedJobs: 0,
          createdAt: nowIso,
        }),
        uid,
        displayName: cleanName,
        email: (user.email || publicProfile?.email || '').trim().toLowerCase(),
        networkIdentity: preservedIdentity,
        city: preservedCity,
        skills: preservedSkills,
        avatarUrl: publicProfile?.avatarUrl || user.photoURL || '',
        isPublic: true,
        isAdmin: Boolean(user.isAdmin || publicProfile?.isAdmin),
        isPrimeAdmin: Boolean(user.isPrimeAdmin || publicProfile?.isPrimeAdmin),
        updatedAt: nowIso,
      };
      let pinFields: Pick<PrivateUser, 'pinHash' | 'pinSalt' | 'hasPin' | 'pinSetAt'> = {};
      if (isValidSixDigitPin(cleanPin)) {
        const pinSalt = generatePinSalt();
        const pinHash = await hashUserPin(cleanPin, pinSalt);
        pinFields = { pinHash, pinSalt, hasPin: true, pinSetAt: nowIso };
      } else if (privateUser?.hasPin) {
        pinFields = {
          pinHash: privateUser.pinHash,
          pinSalt: privateUser.pinSalt,
          hasPin: true,
          pinSetAt: privateUser.pinSetAt,
        };
      }

      const nextPrivateUser: PrivateUser = {
        ...(privateUser || {
          uid,
          email: user.email,
          role: user.isAdmin ? 'admin' : 'user',
          verificationStatus: 'unverified',
          accountStatus: 'active',
          createdAt: nowIso,
        }),
        uid,
        email: (user.email || privateUser?.email || '').trim().toLowerCase(),
        networkIdentity: preservedIdentity,
        phone: cleanPhone,
        referredByCode: privateUser?.referredByCode || cleanRef || undefined,
        ...pinFields,
        isAdmin: Boolean(user.isAdmin || privateUser?.isAdmin),
        isPrimeAdmin: Boolean(user.isPrimeAdmin || privateUser?.isPrimeAdmin),
        lastLoginAt: nowIso,
        updatedAt: nowIso,
      };

      await Promise.all([
        syncUserToFirestore({
          uid,
          email: user.email,
          displayName: cleanName,
          photoURL: nextPublicProfile.avatarUrl,
          publicProfile: nextPublicProfile,
          privateUser: nextPrivateUser,
        }),
        updateRealtimeStatus(uid, {
          state: nextPublicProfile.availableForWork ? 'online' : 'busy',
          availableForWork: Boolean(nextPublicProfile.availableForWork),
          networkIdentity: preservedIdentity,
          workIntent: isHiringRole ? 'hire' : 'work',
          displayName: cleanName,
          avatarUrl: nextPublicProfile.avatarUrl || '',
        }),
      ]);

      saveFirebaseSessionCache({
        user: nextAuthUser,
        publicProfile: nextPublicProfile,
        privateUser: nextPrivateUser,
      });

      onSaved({
        authUser: nextAuthUser,
        publicProfile: nextPublicProfile,
        privateUser: nextPrivateUser,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isHi
            ? 'प्रोफ़ाइल सेव करने में दिक्कत आई। कृपया दोबारा कोशिश करें।'
            : 'Unable to save your profile right now. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const avatarSrc = publicProfile?.avatarUrl || user.photoURL || '';

  return (
    <OverlayPortal>
      <div
        className={`fixed inset-0 ${OVERLAY_Z.modal} flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 overflow-y-auto overscroll-contain`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-onboarding-title"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-3xl border-2 border-white/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden my-auto"
        >
          {/* Header with Google Account Badge */}
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-gradient-to-r from-blue-50/80 via-white to-emerald-50/70 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900">
            <div className="flex items-center gap-3 min-w-0">
              {avatarSrc ? (
                <img loading="lazy" decoding="async"
                  src={avatarSrc}
                  alt={user.displayName}
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-2xl object-cover border-2 border-white shadow-sm shrink-0"
                 
                />
              ) : (
                <div className="w-11 h-11 rounded-2xl bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
                  <User className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{isHi ? 'Google कनेक्टेड · स्टेप 2/2' : 'Google Connected · Step 2/2'}</span>
                </div>
                <h2
                  id="profile-onboarding-title"
                  className="font-display text-lg font-bold text-slate-900 dark:text-white truncate"
                >
                  {isHi ? 'प्रोफ़ाइल पूरी करें' : 'Complete Your Profile'}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {user.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={onSkip}
              aria-label={isHi ? 'अभी छोड़ें' : 'Skip for now'}
              className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form
            onSubmit={(e) => void handleSubmit(e)}
            autoComplete="on"
            className="p-5 space-y-4"
          >
            {/* VERY TOP: Referral Code & Referrer Name */}
            <div className="rounded-2xl border-2 border-indigo-200 dark:border-indigo-900/80 bg-gradient-to-br from-indigo-50 via-white to-amber-50/70 dark:from-indigo-950/45 dark:via-slate-900 dark:to-amber-950/20 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="onboarding-referral-code"
                  className="flex items-center gap-1.5 text-xs font-extrabold text-indigo-800 dark:text-indigo-300"
                >
                  <Gift className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>{isHi ? 'रेफरल कोड' : 'Referral Code'}</span>
                </label>
                {referredByCode && (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300">
                    {isLockedReferrer
                      ? isHi ? 'लॉक · स्थायी' : 'Locked'
                      : isHi ? 'वैकल्पिक' : 'Optional'}
                  </span>
                )}
              </div>

              <input
                id="onboarding-referral-code"
                name="referralCode"
                type="text"
                maxLength={24}
                readOnly={isLockedReferrer}
                value={referredByCode}
                onChange={(e) => {
                  if (isLockedReferrer) return;
                  setReferredByCode(
                    e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '')
                  );
                }}
                placeholder={isHi ? 'रेफरल कोड डालें (वैकल्पिक)' : 'Enter referral code (optional)'}
                className={`w-full min-h-[42px] px-3 py-2 rounded-xl border text-sm font-mono font-extrabold tracking-wider uppercase focus:outline-none ${
                  isLockedReferrer
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 cursor-not-allowed'
                    : 'border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-white placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-indigo-500'
                }`}
              />

              {referredByCode ? (
                referralPreview?.valid ? (
                  <div className="flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="truncate">
                      {isHi ? 'रेफर किया है:' : 'Referred by:'}{' '}
                      <strong className="font-extrabold">{referralPreview.referrerName}</strong>
                    </span>
                  </div>
                ) : (
                  <div className="text-[11px] font-medium text-indigo-700/80 dark:text-indigo-300/80 px-1">
                    {isHi
                      ? `कोड ${referredByCode} दर्ज है — सेव करते ही वेरिफाई हो जाएगा।`
                      : `Code ${referredByCode} entered — referrer name will verify on save.`}
                  </div>
                )
              ) : (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 px-1">
                  {isHi
                    ? 'अगर किसी दोस्त ने इनवाइट किया हो तो उसका रेफरल कोड डालें।'
                    : 'Enter a friend’s referral code if you were invited.'}
                </div>
              )}
            </div>

            {pendingJobTitle && (
              <div className="rounded-xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/80 dark:bg-blue-950/35 px-3.5 py-2.5 text-xs text-blue-800 dark:text-blue-200 font-medium">
                {isHi
                  ? `"${pendingJobTitle}" पर आवेदन के लिए बस नाम और मोबाइल नंबर भरें।`
                  : `Add your name & mobile number once to continue applying for "${pendingJobTitle}".`}
              </div>
            )}

            {/* Field 1: Full Name */}
            <div className="space-y-1.5">
              <label
                htmlFor="onboarding-full-name"
                className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                <User className="w-3.5 h-3.5 text-blue-600" />
                {isHi ? 'पूरा नाम' : 'Full Name'} *
              </label>
              <input
                id="onboarding-full-name"
                name="name"
                type="text"
                autoComplete="name"
                required
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={isHi ? 'अपना पूरा नाम लिखें' : 'Enter your full name'}
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            {/* Field 2: Mobile Number with native SIM/Phone autofill trigger */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="onboarding-mobile-number"
                  className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  <Phone className="w-3.5 h-3.5 text-emerald-600" />
                  {isHi ? 'मोबाइल नंबर' : 'Mobile Number'} *
                </label>
                {supportsContactPicker && (
                  <button
                    type="button"
                    onClick={() => void handlePickSimOrContactPhone()}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>{isHi ? 'सिम / कॉन्टैक्ट से चुनें' : 'Pick from Phone'}</span>
                  </button>
                )}
              </div>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono font-bold text-slate-400 select-none">
                  +91
                </span>
                <input
                  id="onboarding-mobile-number"
                  name="tel"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  enterKeyHint="done"
                  pattern="[6-9][0-9]{9}"
                  required
                  maxLength={14}
                  value={phone}
                  onChange={(e) => {
                    const raw = e.target.value;
                    // Allow autofill values like "+91 98765 43210" to normalize cleanly
                    const cleaned = normalizeTenDigitIndianMobile(raw);
                    setPhone(cleaned);
                  }}
                  placeholder={isHi ? 'सिम का 10 अंकों का नंबर' : '9876543210'}
                  className="w-full min-h-[48px] pl-12 pr-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-base font-mono font-bold tracking-wide text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 px-0.5">
                <Smartphone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>
                  {isHi
                    ? 'बॉक्स पर टैप करने पर आपके फ़ोन/सिम नंबर का सुझाव अपने आप दिखेगा।'
                    : 'Tap the box to pick your SIM / saved phone number automatically.'}
                </span>
              </p>
            </div>

            {/* Field 3: Auto-filled Google Email (read-only) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="onboarding-email"
                  className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  <Mail className="w-3.5 h-3.5 text-indigo-600" />
                  {isHi ? 'Google ईमेल (अपने आप भरा)' : 'Google Email (Auto-filled)'}
                </label>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                  {isHi ? 'वेरिफाइड' : 'Verified'}
                </span>
              </div>
              <input
                id="onboarding-email"
                name="email"
                type="email"
                readOnly
                value={(user.email || privateUser?.email || '').trim().toLowerCase()}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/60 dark:bg-emerald-950/25 text-sm font-semibold text-slate-800 dark:text-emerald-100 cursor-not-allowed focus:outline-none"
              />
            </div>

            {/* Field 4: 6-Digit Security PIN (replaces password) */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-950/50 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-100">
                  <Lock className="w-3.5 h-3.5 text-blue-600" />
                  <span>
                    {privateUser?.hasPin
                      ? isHi ? '6-अंकों का PIN बदलें (वैकल्पिक)' : 'Change 6-Digit PIN (Optional)'
                      : isHi ? '6-अंकों का सिक्योरिटी PIN बनाएं *' : 'Create 6-Digit PIN *'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPin((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  {showPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showPin ? (isHi ? 'छुपाएं' : 'Hide') : (isHi ? 'दिखाएं' : 'Show')}</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  id="onboarding-pin"
                  name="newPin"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="new-password"
                  maxLength={6}
                  required={!privateUser?.hasPin}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D+/g, '').slice(0, 6))}
                  placeholder={isHi ? '6 अंकों का PIN' : '6-digit PIN'}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-center font-mono text-base font-extrabold tracking-[0.28em] text-slate-900 dark:text-white placeholder:font-sans placeholder:text-xs placeholder:font-normal placeholder:tracking-normal focus:outline-none focus:border-blue-500"
                />
                <input
                  id="onboarding-confirm-pin"
                  name="confirmPin"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="new-password"
                  maxLength={6}
                  required={!privateUser?.hasPin}
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value.replace(/\D+/g, '').slice(0, 6))}
                  placeholder={isHi ? 'PIN दोबारा' : 'Confirm PIN'}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-center font-mono text-base font-extrabold tracking-[0.28em] text-slate-900 dark:text-white placeholder:font-sans placeholder:text-xs placeholder:font-normal placeholder:tracking-normal focus:outline-none focus:border-blue-500"
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isHi
                  ? 'अब पासवर्ड की जगह यही 6-अंकों का PIN सुरक्षित (SHA-256 एन्क्रिप्टेड) Firebase में सेव होगा।'
                  : 'Replaces password — stored securely as a salted SHA-256 hash in Firebase.'}
              </p>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2">
              <button
                type="submit"
                data-testid="save-profile-onboarding-btn"
                disabled={saving}
                className="brand-btn w-full sm:flex-1 min-h-[48px] px-5 py-2.5 rounded-2xl text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm disabled:opacity-60 cursor-pointer"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{isHi ? 'सेव हो रहा है...' : 'Saving...'}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isHi ? 'सेव करें और आगे बढ़ें' : 'Save & Continue'}</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={onSkip}
                className="w-full sm:w-auto min-h-[48px] px-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                {isHi ? 'अभी छोड़ें' : 'Skip'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </OverlayPortal>
  );
};
