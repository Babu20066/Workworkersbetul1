import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Gift,
  Loader2,
  ShieldCheck,
  Tag,
  UserCheck,
  X,
} from 'lucide-react';
import {
  fetchUserFromFirestore,
  getFirebaseStatusSummary,
  saveFirebaseSessionCache,
  signInWithGoogleFirebase,
  syncUserToFirestore,
  updateRealtimeStatus,
} from '../services/firebaseService';
import {
  DEFAULT_INSTANT_REFERRAL_RULES,
  resolveReferrerPreviewByCode,
} from '../services/instantReferralEngine';
import {
  clearPendingReferralCode,
  computeValiditySummary,
  getPendingReferralCode,
} from '../utils/commerceAndProfile';
import { useFormShieldLock } from '../utils/formShield';
import type {
  AuthUser,
  ControllerCouponConfig,
  InstantReferralRules,
  LanguageCode,
  NetworkIdentity,
  PrivateUser,
  PublicProfile,
} from '../types';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

const PRIME_ADMIN_EMAIL = 'partebhupendra8989@gmail.com';

interface SimpleAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  language?: LanguageCode;
  appsScriptUrl?: string;
  onOpenAppsScriptSetup?: () => void;
  initialTab?: 'signin' | 'signup';
  initialNetworkIdentity?: NetworkIdentity;
  contextBanner?: string | null;
  initialReferralCode?: string;
  controllerCoupon?: ControllerCouponConfig;
  referralCommissionPercent?: number;
  instantReferralRules?: InstantReferralRules;
  publicProfiles?: PublicProfile[];
  onAuthenticated: (result: {
    user: AuthUser;
    publicProfile: PublicProfile;
    privateUser: PrivateUser;
    mode: 'apps_script' | 'local';
    isNewAccount: boolean;
  }) => void;
}

export const SimpleAuthModal: React.FC<SimpleAuthModalProps> = ({
  isOpen,
  onClose,
  language = 'en',
  initialNetworkIdentity = 'worker',
  contextBanner = null,
  initialReferralCode = '',
  controllerCoupon,
  instantReferralRules = DEFAULT_INSTANT_REFERRAL_RULES,
  publicProfiles = [],
  onAuthenticated,
}) => {
  const isHi = language === 'hi';
  const [referredByCode, setReferredByCode] = useState(() =>
    (initialReferralCode || getPendingReferralCode() || '').trim().toUpperCase()
  );
  const [showReferralInput, setShowReferralInput] = useState(() =>
    Boolean((initialReferralCode || getPendingReferralCode() || '').trim())
  );
  const [busy, setBusy] = useState(false);
  const [stageText, setStageText] = useState('Opening Google...');
  const [error, setError] = useState<string | null>(null);

  useFormShieldLock('auth_modal', isOpen);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    const pending = (initialReferralCode || getPendingReferralCode() || '').trim().toUpperCase();
    if (pending) {
      setReferredByCode(pending);
      setShowReferralInput(true);
    }
  }, [isOpen, initialReferralCode]);

  const firebaseStatus = useMemo(() => {
    if (!isOpen) {
      return {
        configured: false,
        firestoreReady: false,
        realtimeDbReady: false,
        projectId: null,
        databaseURL: null,
        error: null,
      };
    }
    return getFirebaseStatusSummary();
  }, [isOpen]);

  const referralPreview = useMemo(
    () => resolveReferrerPreviewByCode(referredByCode, publicProfiles, instantReferralRules),
    [referredByCode, publicProfiles, instantReferralRules]
  );

  const activeCouponInfo = useMemo(() => {
    if (!controllerCoupon || !controllerCoupon.showToNewUsers || !controllerCoupon.code) {
      return null;
    }
    const validity = computeValiditySummary(controllerCoupon.validFrom, controllerCoupon.validUntil);
    if (validity.status !== 'active') return null;
    return { coupon: controllerCoupon, validity };
  }, [controllerCoupon]);

  if (!isOpen) return null;

  const handleGoogleAuth = async () => {
    if (busy) return;
    setError(null);

    const status = getFirebaseStatusSummary();
    if (!status.configured) {
      setError(
        isHi
          ? 'Firebase अभी कनेक्ट नहीं है। कृपया अपनी Firebase Web Config जोड़ें।'
          : 'Firebase Auth is not connected yet. Add your Firebase Web App config to enable Continue with Google.'
      );
      return;
    }

    setBusy(true);
    setStageText(isHi ? 'Google अकाउंट खुल रहा है...' : 'Connecting Google account...');
    try {
      const googleUser = await signInWithGoogleFirebase();
      const uid = googleUser.uid;
      const email = (googleUser.email || '').trim().toLowerCase();
      const displayName = (googleUser.displayName || email.split('@')[0] || 'Work Workers Member').trim();
      const photoURL = googleUser.photoURL || '';
      const isPrime = email === PRIME_ADMIN_EMAIL;

      setStageText(isHi ? 'आपकी प्रोफ़ाइल लोड हो रही है...' : 'Loading your profile...');
      const existing = await fetchUserFromFirestore(uid);
      const isExistingComplete = Boolean(
        existing.privateUser &&
          existing.publicProfile &&
          (existing.privateUser.phone || '').replace(/\D+/g, '').length >= 10 &&
          (existing.publicProfile.city || '').trim().length > 0
      );

      const resolvedIdentity: NetworkIdentity =
        existing.publicProfile?.networkIdentity ||
        existing.privateUser?.networkIdentity ||
        initialNetworkIdentity ||
        'worker';

      const cleanRefCode = referredByCode.trim().toUpperCase();

      const authUser: AuthUser = {
        uid,
        email,
        displayName: existing.publicProfile?.displayName || displayName,
        photoURL: existing.publicProfile?.avatarUrl || photoURL || null,
        isAdmin: isPrime || Boolean(existing.publicProfile?.isAdmin),
        isPrimeAdmin: isPrime || Boolean(existing.publicProfile?.isPrimeAdmin),
      };

      const pubProfile: PublicProfile = {
        ...(existing.publicProfile || {}),
        uid,
        displayName: authUser.displayName,
        role: authUser.isAdmin ? 'admin' : existing.publicProfile?.role || 'user',
        networkIdentity: resolvedIdentity,
        city: existing.publicProfile?.city || '',
        skills: existing.publicProfile?.skills || [],
        avatarUrl: existing.publicProfile?.avatarUrl || photoURL,
        availableForWork: existing.publicProfile?.availableForWork ?? true,
        isAdmin: authUser.isAdmin,
        isPrimeAdmin: authUser.isPrimeAdmin,
        verificationStatus: existing.publicProfile?.verificationStatus || 'unverified',
        accountStatus: existing.publicProfile?.accountStatus || 'active',
        isPublic: existing.publicProfile?.isPublic ?? true,
        ratingAvg: Number(existing.publicProfile?.ratingAvg ?? 0),
        ratingCount: Number(existing.publicProfile?.ratingCount ?? 0),
        completedJobs: Number(existing.publicProfile?.completedJobs ?? 0),
        createdAt: existing.publicProfile?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const privUser: PrivateUser = {
        ...(existing.privateUser || {}),
        uid,
        email,
        role: authUser.isAdmin ? 'admin' : existing.privateUser?.role || 'user',
        networkIdentity: resolvedIdentity,
        isAdmin: authUser.isAdmin,
        isPrimeAdmin: authUser.isPrimeAdmin,
        phone: existing.privateUser?.phone || googleUser.phoneNumber || '',
        fullAddress: existing.privateUser?.fullAddress || '',
        referredByCode: existing.privateUser?.referredByCode || cleanRefCode || undefined,
        verificationStatus: existing.privateUser?.verificationStatus || 'unverified',
        accountStatus: existing.privateUser?.accountStatus || 'active',
        lastLoginAt: new Date().toISOString(),
        createdAt: existing.privateUser?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await Promise.all([
        syncUserToFirestore({
          uid,
          email,
          displayName: authUser.displayName,
          photoURL: pubProfile.avatarUrl,
          publicProfile: pubProfile,
          privateUser: privUser,
        }),
        updateRealtimeStatus(uid, {
          state: pubProfile.availableForWork ? 'online' : 'busy',
          availableForWork: Boolean(pubProfile.availableForWork),
          networkIdentity: resolvedIdentity,
          workIntent: resolvedIdentity === 'worker' ? 'work' : 'hire',
          displayName: authUser.displayName,
          avatarUrl: pubProfile.avatarUrl || '',
        }),
      ]);

      saveFirebaseSessionCache({
        user: authUser,
        publicProfile: pubProfile,
        privateUser: privUser,
      });

      if (!existing.privateUser && cleanRefCode) {
        clearPendingReferralCode();
      }

      onAuthenticated({
        user: authUser,
        publicProfile: pubProfile,
        privateUser: privUser,
        mode: 'local',
        isNewAccount: !isExistingComplete,
      });
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to continue with Google.';
      if (msg.includes('popup-closed-by-user')) {
        setError(
          isHi
            ? 'Google विंडो बंद कर दी गई। कृपया दोबारा कोशिश करें।'
            : 'Google window was closed before finishing. Please try again.'
        );
      } else if (msg.includes('auth/api-key-not-valid')) {
        setError(
          'Firebase API key is invalid. Please update your Firebase Web App config or reconnect Firebase.'
        );
      } else if (msg.includes('auth/unauthorized-domain')) {
        setError(
          'This domain is not authorized in Firebase Console → Authentication → Settings → Authorized domains.'
        );
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <OverlayPortal>
      <div
        onClick={() => {
          if (!busy) onClose();
        }}
        className={`fixed inset-0 ${OVERLAY_Z.modal} flex items-center justify-center bg-slate-950/70 p-4 overflow-y-auto overscroll-contain`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="google-auth-title"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-3xl border-2 border-white/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/pwa-192x192.png"
                alt="Work Workers"
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-xl shadow-sm shrink-0 object-cover"
              />
              <div className="min-w-0">
                <h2
                  id="google-auth-title"
                  className="font-display text-lg font-bold text-slate-900 dark:text-white"
                >
                  {isHi ? 'Google से जुड़ें' : 'Continue with Google'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {isHi
                    ? 'कोई फॉर्म या पासवर्ड नहीं — बस Google चुनें और प्रोफ़ाइल भरें।'
                    : 'No password or form — just tap Google & add your profile.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              aria-label="Close"
              className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 space-y-4">
            {contextBanner && (
              <div className="rounded-xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/80 dark:bg-blue-950/35 px-3.5 py-2.5 text-xs text-blue-800 dark:text-blue-200 font-medium">
                {contextBanner}
              </div>
            )}

            {/* Simple 2-Step Visual Flow */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl border-2 border-blue-500/40 bg-blue-50/60 dark:bg-blue-950/30 p-3 space-y-1">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                  {isHi ? 'स्टेप 1' : 'Step 1'}
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  {isHi ? 'Google अकाउंट' : 'Google Account'}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  {isHi ? 'एक टैप में कनेक्ट करें' : 'One-tap verified login'}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 p-3 space-y-1">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  {isHi ? 'स्टेप 2' : 'Step 2'}
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{isHi ? 'अपनी प्रोफ़ाइल' : 'Add Profile'}</span>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  {isHi ? 'मोबाइल, शहर और काम' : 'Mobile, city & skills'}
                </div>
              </div>
            </div>

            {activeCouponInfo && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/35 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
                <Tag className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isHi ? 'वेलकम कूपन:' : 'Welcome Coupon:'}{' '}
                  <strong className="font-mono">{activeCouponInfo.coupon.code}</strong> (
                  {activeCouponInfo.coupon.discountPercent}% OFF)
                </span>
              </div>
            )}

            {/* Firebase Configuration Status Warning */}
            {!firebaseStatus.configured && (
              <div
                data-testid="firebase-config-warning"
                className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>
                  Firebase Web config is not connected yet. Add{' '}
                  <code className="font-mono text-[11px]">VITE_FIREBASE_*</code> keys in environment settings.
                </span>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Primary Google Authentication Button */}
            <button
              type="button"
              data-testid="google-signin-primary-btn"
              disabled={busy}
              onClick={() => void handleGoogleAuth()}
              className="w-full min-h-[50px] px-5 py-3 rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-750 text-slate-900 dark:text-white font-display font-bold text-sm inline-flex items-center justify-center gap-3 shadow-md hover:shadow-lg transition active:scale-[0.99] disabled:opacity-60 cursor-pointer"
            >
              {busy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                  <span>{stageText}</span>
                </>
              ) : (
                <>
                  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>{isHi ? 'Google से जारी रखें' : 'Continue with Google'}</span>
                </>
              )}
            </button>

            {/* Optional Referral Code (collapsed unless present or toggled) */}
            {showReferralInput ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <Gift className="w-3.5 h-3.5 text-indigo-500" />
                  {isHi ? 'रेफरल कोड (वैकल्पिक)' : 'Referral Code (Optional)'}
                </label>
                <input
                  type="text"
                  maxLength={24}
                  disabled={busy}
                  value={referredByCode}
                  onChange={(e) =>
                    setReferredByCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))
                  }
                  placeholder={isHi ? 'इनवाइट कोड डालें' : 'Enter referral code if invited'}
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold uppercase text-slate-900 dark:text-white placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                />
                {referralPreview?.valid && (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    {isHi ? 'इनवाइट किया:' : 'Invited by'}{' '}
                    <strong>{referralPreview.referrerName}</strong>
                  </p>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 px-1">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  {isHi ? 'Firebase द्वारा सुरक्षित' : 'Secured by Firebase'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowReferralInput(true)}
                  className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
                >
                  {isHi ? 'रेफरल कोड है?' : 'Have a referral code?'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
};

