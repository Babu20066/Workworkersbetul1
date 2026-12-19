import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Briefcase,
  Building2,
  Check,
  Code2,
  Gift,
  HardHat,
  Languages,
  Laptop,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  Store,
  Users,
  X,
} from 'lucide-react';
import { ASSETS, type LanguageCode, type NetworkIdentity } from '../types';
import type { GuestRoleChoice, WorkIntent } from '../utils/introAnd3DPrefs';
import { AnimeMascotPortrait } from './AnimeMascotCompanion';
import { OverlayPortal } from './OverlayPortal';

interface AppIntroOverlayProps {
  open: boolean;
  appName?: string;
  accentHex?: string;
  videoUrl?: string;
  manualReplay?: boolean;
  isSignedIn?: boolean;
  referralCode?: string;
  language?: LanguageCode;
  onChangeLanguage?: (lang: LanguageCode) => void;
  initialRoleChoice?: GuestRoleChoice;
  onSelectRoleAndContinue?: (choice: GuestRoleChoice) => void;
  onFinish: () => void;
}

type IntroStage = 'welcome' | 'developer_welcome' | 'role_select';

interface SubRoleOption {
  id: NetworkIdentity;
  label: string;
  subtitle: string;
  badge: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
}

export const HIRE_SUB_ROLES: SubRoleOption[] = [
  {
    id: 'shop_owner',
    label: 'Shop / Store Owner',
    subtitle: 'Shops, malls, showrooms, kirana & restaurants',
    badge: 'Hiring',
    icon: Store,
    iconBg: 'bg-emerald-500 text-white',
  },
  {
    id: 'contractor',
    label: 'Contractor / Agency',
    subtitle: 'Security agencies, site teams & trade crews',
    badge: 'Teams',
    icon: Building2,
    iconBg: 'bg-indigo-500 text-white',
  },
  {
    id: 'employee',
    label: 'Office / Company Staff',
    subtitle: 'HR, supervisors & company recruiters',
    badge: 'Office',
    icon: Briefcase,
    iconBg: 'bg-sky-500 text-white',
  },
  {
    id: 'freelancer',
    label: 'Project / Task Poster',
    subtitle: 'Post short tasks, repair & freelance work',
    badge: 'Projects',
    icon: Laptop,
    iconBg: 'bg-amber-500 text-slate-950',
  },
];

export const WORK_SUB_ROLES: SubRoleOption[] = [
  {
    id: 'worker',
    label: 'Skilled / Daily Worker',
    subtitle: 'Electrician, helper, delivery & daily shifts',
    badge: 'Shifts',
    icon: HardHat,
    iconBg: 'bg-amber-500 text-slate-950',
  },
  {
    id: 'employee',
    label: 'Employee / Student',
    subtitle: 'Part-time or full-time shop, mall & office work',
    badge: 'Jobs',
    icon: Briefcase,
    iconBg: 'bg-sky-500 text-white',
  },
  {
    id: 'freelancer',
    label: 'Independent Freelancer',
    subtitle: 'Skilled gigs, tech & flexible assignments',
    badge: 'Gigs',
    icon: Laptop,
    iconBg: 'bg-rose-500 text-white',
  },
];

export const HIRE_SUB_ROLES_HI: Record<NetworkIdentity, { label: string; subtitle: string }> = {
  shop_owner: {
    label: 'दुकान / शोरूम मालिक',
    subtitle: 'दुकान, मॉल, शोरूम, किराना और रेस्टोरेंट',
  },
  contractor: {
    label: 'कॉन्ट्रैक्टर / एजेंसी',
    subtitle: 'सिक्योरिटी एजेंसी, साइट टीम और मिस्त्री ग्रुप',
  },
  employee: {
    label: 'ऑफिस / कंपनी स्टाफ',
    subtitle: 'HR, सुपरवाइज़र और कंपनी रिक्रूटर',
  },
  freelancer: {
    label: 'प्रोजेक्ट / टास्क पोस्टर',
    subtitle: 'छोटे काम, रिपेयर और फ्रीलांस काम पोस्ट करें',
  },
  worker: {
    label: 'कुशल / दैनिक वर्कर',
    subtitle: 'इलेक्ट्रीशियन, हेल्पर, डिलीवरी और दैनिक शिफ्ट',
  },
};

export const WORK_SUB_ROLES_HI: Record<NetworkIdentity, { label: string; subtitle: string }> = {
  worker: {
    label: 'कुशल / दैनिक वर्कर',
    subtitle: 'इलेक्ट्रीशियन, हेल्पर, डिलीवरी और दैनिक शिफ्ट',
  },
  employee: {
    label: 'कर्मचारी / छात्र',
    subtitle: 'पार्ट-टाइम या फुल-टाइम दुकान, मॉल व ऑफिस काम',
  },
  freelancer: {
    label: 'स्वतंत्र फ्रीलांसर',
    subtitle: 'स्किल गिग्स, टेक और फ्लेक्सिबल असाइनमेंट',
  },
  shop_owner: {
    label: 'दुकान मालिक',
    subtitle: 'दुकान संचालन व कार्य',
  },
  contractor: {
    label: 'कॉन्ट्रैक्टर',
    subtitle: 'टीम व साइट कार्य',
  },
};

const AUTO_ADVANCE_WELCOME_MS = 4500;
const AUTO_ADVANCE_DEV_WELCOME_MS = 3000;
export const DEFAULT_INTRO_SCIFI_VIDEO_URL =
  'https://assets.mixkit.co/videos/35693/35693-720.mp4';

/**
 * 3-Stage Claymorphism + Anime Onboarding Overlay (Shown on first launch for new users):
 * - Stage 1 ('welcome'): Short sci-fi MP4 video intro & Aura mascot
 * - Stage 2 ('developer_welcome'): Welcome Page with Developer & Studio details + English/Hindi toggle
 * - Stage 3 ('role_select'): "Who are you?" onboarding with English/Hindi toggle, routing to Registration or Dashboard
 */
export const AppIntroOverlay: React.FC<AppIntroOverlayProps> = ({
  open,
  appName = 'Work Workers',
  videoUrl,
  manualReplay = false,
  isSignedIn = false,
  referralCode = '',
  language = 'en',
  onChangeLanguage,
  initialRoleChoice,
  onSelectRoleAndContinue,
  onFinish,
}) => {
  const isHi = language === 'hi';
  const [stage, setStage] = useState<IntroStage>('welcome');
  const [selectedIntent, setSelectedIntent] = useState<WorkIntent>(
    initialRoleChoice?.workIntent === 'hire' ? 'hire' : 'work'
  );
  const [selectedIdentity, setSelectedIdentity] = useState<NetworkIdentity>(
    initialRoleChoice?.identity || 'worker'
  );
  const [exiting, setExiting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [videoFailed, setVideoFailed] = useState(false);
  const [pauseDevAdvance, setPauseDevAdvance] = useState(false);

  const onFinishRef = React.useRef(onFinish);
  onFinishRef.current = onFinish;
  const onSelectRef = React.useRef(onSelectRoleAndContinue);
  onSelectRef.current = onSelectRoleAndContinue;

  const resolvedVideoUrl =
    (videoUrl || '').trim() ||
    (import.meta.env.VITE_SCIFI_VIDEO_URL || '').trim() ||
    DEFAULT_INTRO_SCIFI_VIDEO_URL;

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.dataset.reducedMotion === 'true');

  useEffect(() => {
    setVideoFailed(false);
  }, [resolvedVideoUrl]);

  const cleanReferralCode = (referralCode || '').trim().toUpperCase();
  const [devProgress, setDevProgress] = useState(0);

  // Reset to Welcome Stage 1 whenever overlay opens
  useEffect(() => {
    if (open) {
      setStage('welcome');
      setExiting(false);
      setProgress(0);
      setDevProgress(0);
      setPauseDevAdvance(false);
      const nextIntent: WorkIntent =
        initialRoleChoice?.workIntent === 'hire' ? 'hire' : 'work';
      setSelectedIntent(nextIntent);
      setSelectedIdentity(
        initialRoleChoice?.identity || (nextIntent === 'hire' ? 'shop_owner' : 'worker')
      );
    }
  }, [open, initialRoleChoice?.workIntent, initialRoleChoice?.identity]);

  // Stage 1 timer -> moves into Stage 2 (3s Developer Welcome)
  useEffect(() => {
    if (!open || stage !== 'welcome') return;

    let tickId: number | null = null;
    if (!manualReplay) {
      const startTs = performance.now();
      tickId = window.setInterval(() => {
        const pct = Math.min(100, ((performance.now() - startTs) / AUTO_ADVANCE_WELCOME_MS) * 100);
        setProgress(pct);
        if (pct >= 100) {
          if (tickId !== null) window.clearInterval(tickId);
          setStage('developer_welcome');
        }
      }, 60);
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        if (tickId !== null) window.clearInterval(tickId);
        setStage('developer_welcome');
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      if (tickId !== null) window.clearInterval(tickId);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, stage, manualReplay]);

  // Stage 2 (3-second Developer Welcome) timer -> moves into Stage 3 (Role Selection)
  useEffect(() => {
    if (!open || stage !== 'developer_welcome') return;
    let tickId: number | null = null;
    if (!pauseDevAdvance) {
      setDevProgress(0);
      const startTs = performance.now();
      tickId = window.setInterval(() => {
        const pct = Math.min(100, ((performance.now() - startTs) / AUTO_ADVANCE_DEV_WELCOME_MS) * 100);
        setDevProgress(pct);
        if (pct >= 100) {
          if (tickId !== null) window.clearInterval(tickId);
          setStage('role_select');
        }
      }, 50);
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        if (tickId !== null) window.clearInterval(tickId);
        setStage('role_select');
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      if (tickId !== null) window.clearInterval(tickId);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, stage, pauseDevAdvance]);

  if (!open) return null;

  const handleChooseIntent = (intent: WorkIntent) => {
    setSelectedIntent(intent);
    const allowedIds =
      intent === 'hire' ? HIRE_SUB_ROLES.map((r) => r.id) : WORK_SUB_ROLES.map((r) => r.id);
    if (!allowedIds.includes(selectedIdentity)) {
      setSelectedIdentity(intent === 'hire' ? 'shop_owner' : 'worker');
    }
  };

  const confirmChoiceAndProceed = (identityOverride?: NetworkIdentity) => {
    if (exiting) return;
    setExiting(true);
    const choice: GuestRoleChoice = {
      identity: identityOverride || selectedIdentity,
      workIntent: selectedIntent,
    };
    window.setTimeout(() => {
      if (onSelectRef.current) {
        onSelectRef.current(choice);
      } else {
        onFinishRef.current();
      }
    }, 200);
  };

  const handleConfirmContinue = () => {
    confirmChoiceAndProceed();
  };

  const handleCategorySelect = (identity: NetworkIdentity) => {
    setSelectedIdentity(identity);
    if (!isSignedIn) {
      confirmChoiceAndProceed(identity);
    }
  };

  const handleQuickDismiss = () => {
    if (exiting) return;
    setExiting(true);
    window.setTimeout(() => onFinishRef.current(), 200);
  };

  const activeSubRoles = selectedIntent === 'hire' ? HIRE_SUB_ROLES : WORK_SUB_ROLES;

  const handleToggleIntroLanguage = (nextLang: LanguageCode) => {
    if (stage === 'developer_welcome') {
      setPauseDevAdvance(true);
    }
    onChangeLanguage?.(nextLang);
  };

  const renderLanguageToggle = (tone: 'dark' | 'light') => (
    <div
      data-testid="intro-language-toggle"
      role="group"
      aria-label={isHi ? 'भाषा चुनें' : 'Select app language'}
      className={`inline-flex items-center rounded-2xl p-1 border shrink-0 ${
        tone === 'dark'
          ? 'border-white/25 bg-slate-900/80 text-white'
          : 'border-indigo-200 dark:border-slate-700 bg-white/90 dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-xs'
      }`}
    >
      <span className="px-2 inline-flex items-center gap-1 text-[11px] font-semibold opacity-75">
        <Languages className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">{isHi ? 'भाषा' : 'Lang'}</span>
      </span>
      <button
        type="button"
        data-testid="intro-lang-en"
        onClick={() => handleToggleIntroLanguage('en')}
        className={`min-h-[32px] px-2.5 py-1 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
          !isHi
            ? tone === 'dark'
              ? 'bg-amber-400 text-slate-950 shadow-xs'
              : 'bg-indigo-600 text-white shadow-xs'
            : tone === 'dark'
            ? 'text-indigo-100 hover:bg-white/10'
            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        English
      </button>
      <button
        type="button"
        data-testid="intro-lang-hi"
        onClick={() => handleToggleIntroLanguage('hi')}
        className={`min-h-[32px] px-2.5 py-1 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
          isHi
            ? tone === 'dark'
              ? 'bg-amber-400 text-slate-950 shadow-xs'
              : 'bg-indigo-600 text-white shadow-xs'
            : tone === 'dark'
            ? 'text-indigo-100 hover:bg-white/10'
            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        हिन्दी
      </button>
    </div>
  );

  return (
    <OverlayPortal lockScroll countsAsOverlay>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={
          stage === 'welcome'
            ? `${appName} welcome intro`
            : stage === 'developer_welcome'
            ? `Welcome to ${appName} by Circuit Developer Studio`
            : `Choose how you will use ${appName}`
        }
        data-testid="app-pro-intro"
        className={`fixed inset-0 z-[140] overflow-y-auto overflow-x-hidden transition-opacity duration-300 ${
          stage === 'welcome'
            ? 'bg-[#070d26] text-white'
            : stage === 'developer_welcome'
            ? 'bg-gradient-to-br from-[#0b1332] via-[#131e4d] to-[#0a1b2e] text-white'
            : 'bg-gradient-to-br from-[#eef3ff] via-[#f7f9ff] to-[#eef9f5] dark:from-[#0b1126] dark:via-[#111938] dark:to-[#0d1c2e] text-slate-900 dark:text-white'
        } ${exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
      >
        {stage === 'welcome' ? (
          <div className="relative min-h-full flex flex-col">
            {/* Lightweight Short Sci-Fi Video Stage (No WebGL / Zero 3D Lag) */}
            {!videoFailed && !prefersReducedMotion && resolvedVideoUrl ? (
              <video
                key={resolvedVideoUrl}
                src={resolvedVideoUrl}
                poster={ASSETS.heroBanner}
                autoPlay
                loop
                muted
                playsInline
                preload="metadata"
                onError={() => setVideoFailed(true)}
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 w-full h-full object-cover opacity-70"
              />
            ) : (
              <div aria-hidden="true" className="pointer-events-none fixed inset-0">
                <img
                  src={ASSETS.heroBanner}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover opacity-35"
                />
                <div className="absolute inset-0 bg-gradient-to-br from-[#141d4f]/90 via-[#1f296e]/85 to-[#0b102b]/95" />
              </div>
            )}

            {/* Measured Atmospheric Scrim */}
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 75% 60% at 50% 34%, rgba(7, 16, 38, 0.2) 0%, rgba(5, 11, 28, 0.78) 66%, rgba(3, 7, 18, 0.94) 100%)',
              }}
            />

            {/* Top Bar */}
            <div className="relative z-10 max-w-5xl mx-auto w-full px-5 sm:px-8 pt-5 sm:pt-7 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl overflow-hidden border border-white/25 bg-slate-900 shadow-lg shrink-0">
                  <img
                    src="/pwa-192x192.png"
                    alt={appName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="font-display text-sm sm:text-base font-bold tracking-tight text-white whitespace-nowrap">
                  {appName}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {cleanReferralCode && (
                  <span
                    data-testid="intro-referral-badge"
                    className="px-2.5 py-1 rounded-xl border border-emerald-300/50 bg-emerald-500/20 text-[11px] font-mono font-bold text-emerald-200 whitespace-nowrap"
                  >
                    Ref: {cleanReferralCode}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setStage('developer_welcome')}
                  aria-label="Continue to welcome page"
                  data-testid="intro-skip-to-role"
                  className="min-h-[40px] px-3.5 py-2 rounded-2xl bg-slate-900/90 hover:bg-slate-800 border border-white/25 text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-[inset_2px_2px_5px_rgba(255,255,255,0.12)]"
                >
                  <span>{isHi ? 'आगे बढ़ें' : 'Next'}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            </div>

            {/* Center Stage Content */}
            <div className="relative z-10 flex-1 max-w-5xl mx-auto w-full px-5 sm:px-8 py-6 sm:pb-10 flex flex-col justify-end">
              <div className="max-w-2xl mx-auto w-full text-center space-y-4 sm:space-y-5">
                <div className="space-y-2.5">
                  <div className="flex justify-center">
                    <AnimeMascotPortrait
                      src={ASSETS.mascotAvatar}
                      alt={`${appName} Aura anime mascot`}
                      sizeClass="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl"
                      float
                    />
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-amber-200 tracking-wide">
                    {isHi
                      ? 'बैतूल, मध्य प्रदेश · स्थानीय काम और वर्कर मार्केटप्लेस'
                      : 'Betul, Madhya Pradesh · Anime Clay Local Marketplace'}
                  </p>
                  <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.08]">
                    {isHi ? (
                      <>
                        सत्यापित काम पाएं। <span className="text-sky-300">आसपास के वर्कर चुनें।</span>
                      </>
                    ) : (
                      <>
                        Find Verified Work.{' '}
                        <span className="text-sky-300">Hire Nearby Talent.</span>
                      </>
                    )}
                  </h1>
                  <p className="text-xs sm:text-base text-indigo-100/95 max-w-xl mx-auto leading-relaxed">
                    {isHi
                      ? 'लाइव मैप पर स्थानीय शिफ्ट पिन करें, सत्यापित दुकानदारों व वर्कर से जुड़ें और सुरक्षित एस्क्रो पेमेंट के साथ काम पूरा करें।'
                      : 'Pin local shifts on live maps, connect with verified shops and workers, and complete every job with protected escrow payments.'}
                  </p>
                </div>

                {/* 3 Claymorphism Feature Tiles */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 text-left">
                  <div className="rounded-3xl p-4 border border-white/25 bg-[#1b2556]/92 shadow-[inset_4px_4px_10px_rgba(255,255,255,0.14),inset_-4px_-4px_10px_rgba(5,8,28,0.68),0_14px_28px_-10px_rgba(2,5,18,0.82)]">
                    <div className="flex items-center gap-2 text-sky-300 text-xs font-bold">
                      <MapPin className="w-4 h-4 shrink-0" />
                      <span>{isHi ? 'लाइव मैप पिनिंग' : 'Live Map Pinning'}</span>
                    </div>
                    <p className="text-xs text-indigo-100/90 mt-1 leading-snug">
                      {isHi
                        ? 'सटीक दुकान लोकेशन, दूरी और एक-टैप रास्ता देखें।'
                        : 'Exact shop pins, live distance, and one-tap directions.'}
                    </p>
                  </div>

                  <div className="rounded-3xl p-4 border border-white/25 bg-[#1b2556]/92 shadow-[inset_4px_4px_10px_rgba(255,255,255,0.14),inset_-4px_-4px_10px_rgba(5,8,28,0.68),0_14px_28px_-10px_rgba(2,5,18,0.82)]">
                    <div className="flex items-center gap-2 text-amber-300 text-xs font-bold">
                      <BadgeCheck className="w-4 h-4 shrink-0" />
                      <span>{isHi ? 'सत्यापित सदस्य' : 'Verified Members'}</span>
                    </div>
                    <p className="text-xs text-indigo-100/90 mt-1 leading-snug">
                      {isHi
                        ? 'आधार KYC सत्यापित वर्कर, दुकानें और आपसी रेटिंग।'
                        : 'Verified shops, skilled trades, and mutual job ratings.'}
                    </p>
                  </div>

                  <div className="rounded-3xl p-4 border border-white/25 bg-[#1b2556]/92 shadow-[inset_4px_4px_10px_rgba(255,255,255,0.14),inset_-4px_-4px_10px_rgba(5,8,28,0.68),0_14px_28px_-10px_rgba(2,5,18,0.82)]">
                    <div className="flex items-center gap-2 text-emerald-300 text-xs font-bold">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>{isHi ? 'एस्क्रो वॉलेट' : 'Escrow Wallet'}</span>
                    </div>
                    <p className="text-xs text-indigo-100/90 mt-1 leading-snug">
                      {isHi
                        ? 'सुरक्षित शिफ्ट पेमेंट, तुरंत रेफरल और UPI इतिहास।'
                        : 'Protected shift payouts, instant referrals, and UPI history.'}
                    </p>
                  </div>
                </div>

                {/* Primary Clay CTA */}
                <div className="flex flex-col items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setStage('developer_welcome')}
                    data-testid="intro-enter-btn"
                    className="min-h-[48px] px-8 py-3 rounded-2xl border-2 border-amber-200/70 bg-gradient-to-br from-amber-400 via-amber-500 to-orange-500 hover:brightness-105 text-slate-950 text-sm font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer shadow-[inset_4px_4px_9px_rgba(255,255,255,0.52),inset_-4px_-4px_9px_rgba(146,64,14,0.35),0_16px_30px_-8px_rgba(245,158,11,0.6)] active:scale-[0.97] transition-all"
                  >
                    <span>{isHi ? 'शुरू करें' : 'Get Started'}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>

                  {!manualReplay ? (
                    <div className="w-full max-w-xs space-y-1.5">
                      <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-blue-400 via-sky-300 to-amber-300 transition-[width] duration-75 ease-linear"
                          style={{ width: `${progress.toFixed(1)}%` }}
                        />
                      </div>
                      <p className="text-[11px] font-mono tabular-nums text-slate-300">
                        {isHi ? 'चरण 1 / 3 · स्वागत परिचय' : 'Step 1 of 3 · Welcome intro'}
                      </p>
                    </div>
                  ) : (
                    <p className="text-[11px] font-mono text-slate-300">
                      {isHi
                        ? 'आगे बढ़ने के लिए Enter दबाएँ या शुरू करें पर क्लिक करें'
                        : 'Press Enter or click Get Started to continue'}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : stage === 'developer_welcome' ? (
          /* ================================================================
           * STAGE 2: 3-Second Welcome Page with Developer & Studio Details
           * ================================================================ */
          <div
            data-testid="intro-developer-welcome"
            className="min-h-full max-w-3xl mx-auto w-full px-4 sm:px-6 py-5 sm:py-8 flex flex-col justify-between gap-5"
          >
            {/* Top Bar */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setStage('welcome')}
                className="min-h-[40px] px-3.5 py-2 rounded-2xl border border-white/20 bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{isHi ? 'वापस' : 'Back'}</span>
              </button>

              <span className="text-xs font-semibold text-sky-200 tabular-nums">
                {isHi ? 'चरण 2 / 3 · डेवलपर परिचय' : 'Step 2 of 3 · Developer Welcome'}
              </span>

              <div className="flex items-center gap-2">
                {cleanReferralCode && (
                  <span className="px-2.5 py-1 rounded-xl border border-emerald-400/50 bg-emerald-500/20 text-[11px] font-mono font-bold text-emerald-200 whitespace-nowrap">
                    Ref: {cleanReferralCode}
                  </span>
                )}
                {renderLanguageToggle('dark')}
              </div>
            </div>

            {/* Friendly Clay + Sci-Fi Developer Welcome Card */}
            <div className="rounded-[2rem] border border-white/20 bg-gradient-to-br from-[#192659]/95 via-[#1f2e6e]/95 to-[#121e44]/95 p-5 sm:p-8 shadow-[inset_4px_4px_12px_rgba(255,255,255,0.14),inset_-6px_-6px_16px_rgba(4,7,26,0.7),0_26px_54px_-16px_rgba(2,6,23,0.85)] space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-300">
                    <Code2 className="w-4 h-4 shrink-0" />
                    <span>Circuit Developer Studio</span>
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight">
                    {isHi ? `${appName} में आपका स्वागत है` : `Welcome to ${appName}`}
                  </h1>
                  <p className="text-xs sm:text-sm text-indigo-100/90 leading-relaxed max-w-xl">
                    {isHi
                      ? 'आसान और सुरक्षित स्थानीय काम व हायरिंग के लिए बनाया गया। आगे चुनें कि आपको वर्कर चाहिए या काम चाहिए।'
                      : 'Built for easy, safe local hiring and shift work. Simply pick whether you need workers or want work next — new users can explore freely anytime.'}
                  </p>
                </div>

                <AnimeMascotPortrait
                  src={ASSETS.mascotAvatar}
                  alt="Circuit Developer Studio guide"
                  sizeClass="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl shrink-0"
                  float
                />
              </div>

              {/* Developer Profile Summary */}
              <div className="rounded-3xl border border-white/15 bg-slate-950/55 p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
                  <div>
                    <div className="text-[11px] font-semibold text-sky-300">
                      {isHi ? 'निर्माता और डेवलपर' : 'Crafted & Maintained By'}
                    </div>
                    <div className="font-display text-lg font-extrabold text-white">
                      Bhupendra Parte
                    </div>
                  </div>
                  <span className="text-xs font-bold text-emerald-300 inline-flex items-center gap-1">
                    <BadgeCheck className="w-4 h-4 shrink-0" />
                    {isHi ? 'सत्यापित संस्थापक · बैतूल' : 'Verified Founder · Betul'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1.35fr] gap-3 text-xs">
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-3 space-y-1">
                    <div className="text-[11px] text-indigo-200/80 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                      <span>{isHi ? 'स्थान' : 'Location'}</span>
                    </div>
                    <div className="font-semibold text-white leading-snug">
                      Badora, Betul, MP, India
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-white/5 p-3 space-y-1">
                    <div className="text-[11px] text-indigo-200/80 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span>{isHi ? 'व्हाट्सऐप सहायता' : 'WhatsApp Support'}</span>
                    </div>
                    <div className="font-mono font-bold text-white tabular-nums">
                      +91 76976 65369
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-white/5 p-3 space-y-1">
                    <div className="text-[11px] text-indigo-200/80 flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>{isHi ? 'डेवलपर ईमेल' : 'Developer Email'}</span>
                    </div>
                    <div className="font-semibold text-white text-[11px] sm:text-xs break-all leading-snug">
                      circuitdeveloperstodio@gmail.com
                    </div>
                  </div>
                </div>
              </div>

              {/* 3-Second Progress Bar + Instant Skip CTA */}
              <div className="space-y-3 pt-1">
                {!pauseDevAdvance && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono text-sky-200 tabular-nums">
                      <span>
                        {isHi
                          ? 'रोल चयन पेज अपने आप खुल रहा है...'
                          : 'Opening Role Selection automatically...'}
                      </span>
                      <span>{Math.max(0, Math.ceil(((100 - devProgress) / 100) * 3))}s</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-white/15 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-400 via-cyan-300 to-amber-300 transition-[width] duration-75 ease-linear"
                        style={{ width: `${devProgress.toFixed(1)}%` }}
                      />
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  data-testid="intro-dev-next-btn"
                  onClick={() => setStage('role_select')}
                  className="w-full min-h-[48px] px-6 py-3 rounded-2xl border-2 border-amber-300/80 bg-gradient-to-br from-[#fbbf24] via-[#f59e0b] to-[#eab308] hover:brightness-105 text-slate-950 text-sm font-extrabold flex items-center justify-center gap-2 shadow-[inset_3px_3px_8px_rgba(255,255,255,0.6),0_14px_26px_-10px_rgba(245,158,11,0.55)] active:scale-[0.985] transition-all cursor-pointer"
                >
                  <span>{isHi ? 'आगे बढ़ें · अपनी श्रेणी चुनें' : 'Choose Your Status Now'}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </div>

            <div className="text-center text-[11px] text-indigo-200/70">
              {appName} · Circuit Developer Studio (@circuit.babu)
            </div>
          </div>
        ) : (
          /* ================================================================
           * STAGE 3: "Who are you?" Intent & Role Selector (with English/Hindi Toggle)
           * ================================================================ */
          <div
            data-testid="intro-role-stage"
            className="min-h-full max-w-3xl mx-auto w-full px-4 sm:px-6 py-5 sm:py-8 flex flex-col justify-between gap-5"
          >
            {/* Top Bar */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setStage('developer_welcome')}
                className="min-h-[40px] px-3.5 py-2 rounded-2xl border border-white/90 dark:border-white/15 bg-white/85 dark:bg-slate-900/85 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 shadow-[inset_2px_2px_5px_rgba(255,255,255,0.8),0_8px_18px_-8px_rgba(37,56,142,0.22)] hover:brightness-105 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{isHi ? 'वापस' : 'Back'}</span>
              </button>

              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl overflow-hidden border border-indigo-200 dark:border-indigo-700 shadow-xs">
                  <img
                    src="/pwa-192x192.png"
                    alt={appName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                  {appName}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {renderLanguageToggle('light')}
                {manualReplay && (
                  <button
                    type="button"
                    onClick={handleQuickDismiss}
                    aria-label="Close"
                    className="w-9 h-9 rounded-2xl border border-white/90 dark:border-white/15 bg-white/85 dark:bg-slate-900/85 text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Main Role Choice Card */}
            <div className="rounded-[2rem] border-2 border-white/95 dark:border-white/15 bg-white/92 dark:bg-slate-900/95 p-5 sm:p-7 shadow-[inset_6px_6px_14px_rgba(255,255,255,0.9),inset_-6px_-6px_14px_rgba(165,180,252,0.22),0_26px_54px_-18px_rgba(30,41,99,0.28)] dark:shadow-[inset_4px_4px_12px_rgba(255,255,255,0.06),inset_-5px_-5px_14px_rgba(2,6,23,0.75),0_26px_54px_-18px_rgba(2,6,23,0.85)] space-y-5">
              {/* Heading Row with Compact Top-Right Referral Badge (when invited) & Aura Mascot */}
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-sky-300">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>
                      {isHi ? 'चरण 3 · आसान वर्कस्पेस सेटअप' : 'Step 3 · Easy Workspace Setup'}
                    </span>
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                    {isHi ? 'आप कौन हैं?' : 'Who are you?'}
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    {isHi
                      ? `चुनें कि आप ${appName} का उपयोग कैसे करेंगे — आगे पूरा ऐप आपकी चुनी भाषा में दिखेगा।`
                      : `Choose how you will use ${appName} — simple & free to explore anytime.`}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {cleanReferralCode && (
                    <div
                      data-testid="role-stage-referral-box"
                      className="rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1.5 text-right"
                    >
                      <div className="text-[9px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center justify-end gap-1">
                        <Gift className="w-3 h-3" />
                        {isHi ? 'रेफरल लागू' : 'Referral Applied'}
                      </div>
                      <div className="text-xs font-mono font-extrabold text-slate-900 dark:text-white">
                        {cleanReferralCode}
                      </div>
                    </div>
                  )}
                  <AnimeMascotPortrait
                    src={ASSETS.mascotAvatar}
                    alt="Aura helper"
                    sizeClass="w-12 h-12 sm:w-16 sm:h-16 rounded-3xl"
                    float
                  />
                </div>
              </div>

              {/* Primary 2 Cards: "I need workers" vs "I want work" */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Option 1: I need workers */}
                <button
                  type="button"
                  data-testid="intent-card-hire"
                  onClick={() => handleChooseIntent('hire')}
                  className={`text-left rounded-3xl p-4 sm:p-5 border-2 transition-all cursor-pointer active:scale-[0.985] flex items-start justify-between gap-3 ${
                    selectedIntent === 'hire'
                      ? 'border-emerald-500 bg-gradient-to-br from-emerald-50/95 via-white to-teal-50/80 dark:from-emerald-950/60 dark:via-slate-900 dark:to-teal-950/40 shadow-[inset_4px_4px_10px_rgba(255,255,255,0.8),0_14px_26px_-12px_rgba(16,185,129,0.45)]'
                      : 'border-slate-200/90 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${
                          selectedIntent === 'hire'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        <Users className="w-4 h-4" />
                      </span>
                      <span className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                        {isHi ? 'मुझे वर्कर चाहिए' : 'I need workers'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug pt-1">
                      {isHi
                        ? 'दुकानें, मॉल, सुरक्षा एजेंसी, ऑफिस · काम देने वाले'
                        : 'Shops, malls, security agencies, offices · Sab kaam dene wale'}
                    </p>
                  </div>
                  <span
                    className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 mt-1 ${
                      selectedIntent === 'hire'
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-300 dark:border-slate-600 text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                </button>

                {/* Option 2: I want work */}
                <button
                  type="button"
                  data-testid="intent-card-work"
                  onClick={() => handleChooseIntent('work')}
                  className={`text-left rounded-3xl p-4 sm:p-5 border-2 transition-all cursor-pointer active:scale-[0.985] flex items-start justify-between gap-3 ${
                    selectedIntent === 'work'
                      ? 'border-amber-500 bg-gradient-to-br from-amber-50/95 via-white to-orange-50/80 dark:from-amber-950/50 dark:via-slate-900 dark:to-orange-950/35 shadow-[inset_4px_4px_10px_rgba(255,255,255,0.8),0_14px_26px_-12px_rgba(245,158,11,0.45)]'
                      : 'border-slate-200/90 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${
                          selectedIntent === 'work'
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        <HardHat className="w-4 h-4" />
                      </span>
                      <span className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                        {isHi ? 'मुझे काम चाहिए' : 'I want work'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug pt-1">
                      {isHi
                        ? 'वर्कर, छात्र और काम खोजने वाले · पार्ट-टाइम या फुल-टाइम'
                        : 'Workers, students & job seekers · Part-time or full-time'}
                    </p>
                  </div>
                  <span
                    className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 mt-1 ${
                      selectedIntent === 'work'
                        ? 'border-amber-500 bg-amber-500 text-slate-950'
                        : 'border-slate-300 dark:border-slate-600 text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                </button>
              </div>

              {/* Dynamic Sub-Role Selection Based on "I need workers" vs "I want work" */}
              <div
                data-testid="role-sublist"
                className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/85 dark:bg-slate-950/65 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                    {selectedIntent === 'hire'
                      ? isHi
                        ? 'हायरिंग श्रेणी चुनें (काम देने वाले)'
                        : 'Select Hiring Category (Kaam Dene Wale)'
                      : isHi
                      ? 'काम श्रेणी चुनें (काम करने वाले)'
                      : 'Select Work Category (Kaam Karne Wale)'}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {activeSubRoles.length} {isHi ? 'विकल्प · तुरंत डैशबोर्ड खुलेगा' : 'roles · Opens tailored dashboard'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {activeSubRoles.map((role) => {
                    const Icon = role.icon;
                    const active = selectedIdentity === role.id;
                    const hiRole =
                      selectedIntent === 'hire'
                        ? HIRE_SUB_ROLES_HI[role.id]
                        : WORK_SUB_ROLES_HI[role.id];
                    const roleLabel = isHi && hiRole ? hiRole.label : role.label;
                    const roleSubtitle = isHi && hiRole ? hiRole.subtitle : role.subtitle;
                    return (
                      <button
                        key={`${selectedIntent}-${role.id}`}
                        type="button"
                        data-testid={`subrole-${selectedIntent}-${role.id}`}
                        onClick={() => handleCategorySelect(role.id)}
                        className={`text-left rounded-2xl border-2 p-3 transition-all flex items-center gap-3 cursor-pointer active:scale-[0.985] ${
                          active
                            ? selectedIntent === 'hire'
                              ? 'border-emerald-500 bg-white dark:bg-slate-900 shadow-[0_10px_20px_-10px_rgba(16,185,129,0.45)]'
                              : 'border-amber-500 bg-white dark:bg-slate-900 shadow-[0_10px_20px_-10px_rgba(245,158,11,0.45)]'
                            : 'border-white dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <span
                          className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${role.iconBg}`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                              {roleLabel}
                            </span>
                            {active && (
                              <Check
                                className={`w-4 h-4 shrink-0 ${
                                  selectedIntent === 'hire'
                                    ? 'text-emerald-600'
                                    : 'text-amber-500'
                                }`}
                              />
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5 line-clamp-2">
                            {roleSubtitle}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Continue CTA matching reference Figma golden button */}
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  data-testid="intro-continue-role-btn"
                  onClick={handleConfirmContinue}
                  className="w-full min-h-[50px] px-6 py-3 rounded-2xl border-2 border-amber-300/80 bg-gradient-to-br from-[#fbbf24] via-[#f59e0b] to-[#eab308] hover:brightness-105 text-slate-950 text-sm sm:text-base font-extrabold flex items-center justify-center gap-2 shadow-[inset_3px_3px_8px_rgba(255,255,255,0.6),inset_-3px_-3px_8px_rgba(180,83,9,0.28),0_14px_26px_-10px_rgba(245,158,11,0.55)] active:scale-[0.985] transition-all cursor-pointer"
                >
                  <span>
                    {isSignedIn
                      ? isHi
                        ? 'डैशबोर्ड पर आगे बढ़ें'
                        : 'Continue to Dashboard'
                      : isHi
                      ? 'रजिस्ट्रेशन फॉर्म पर आगे बढ़ें'
                      : 'Continue to Registration'}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
                <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
                  {cleanReferralCode
                    ? isHi
                      ? `रेफरल कोड ${cleanReferralCode} लागू है · किसी भी श्रेणी पर टैप करके रजिस्ट्रेशन खोलें`
                      : `Referral ${cleanReferralCode} active · Select any category to open Registration with your invite code`
                    : isSignedIn
                    ? isHi
                      ? 'आपका वर्कस्पेस मोड अपडेट करके डैशबोर्ड पर ले जाएगा'
                      : 'Updates your workspace mode and returns to your dashboard'
                    : isHi
                    ? 'सीधे पूरा रजिस्ट्रेशन फॉर्म खोलने के लिए ऊपर किसी भी श्रेणी पर टैप करें'
                    : 'Tap any category above to automatically open the full Registration form'}
                </p>
              </div>
            </div>

            <div className="text-center text-[11px] text-slate-400 dark:text-slate-500">
              {appName} · {isHi ? 'सत्यापित स्थानीय काम और शिफ्ट मार्केटप्लेस' : 'Verified Local Hiring & Shift Marketplace'}
            </div>
          </div>
        )}
      </div>
    </OverlayPortal>
  );
};
