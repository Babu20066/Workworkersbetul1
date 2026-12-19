import React, { useState } from 'react';
import { ArrowUpRight, Sparkles } from 'lucide-react';
import { ASSETS, type NetworkIdentity } from '../types';
import type { PageStageVariant } from '../utils/introAnd3DPrefs';

interface AnimeMascotPortraitProps {
  src?: string;
  alt?: string;
  sizeClass?: string;
  float?: boolean;
  className?: string;
}

/**
 * Chunky Claymorphism frame around anime mascot or character artwork
 * with clean SVG avatar fallback on image load failure.
 */
export const AnimeMascotPortrait: React.FC<AnimeMascotPortraitProps> = ({
  src = ASSETS.mascotAvatar,
  alt = 'Work Workers anime mascot companion',
  sizeClass = 'w-14 h-14',
  float = false,
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`clay-avatar-frame relative overflow-hidden bg-gradient-to-br from-indigo-100 via-sky-100 to-amber-100 dark:from-indigo-900/70 dark:via-slate-800 dark:to-purple-900/70 shrink-0 ${sizeClass} ${
        float ? 'anime-float' : ''
      } ${className}`}
    >
      {!failed ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover object-center"
        />
      ) : (
        <svg viewBox="0 0 80 80" className="w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id="animeFallbackBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6366f1" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
          </defs>
          <rect width="80" height="80" fill="url(#animeFallbackBg)" />
          <circle cx="40" cy="36" r="18" fill="#fde68a" />
          <path d="M22 33c2-13 13-19 18-19s16 6 18 19c-4-6-10-8-18-8s-14 2-18 8z" fill="#312e81" />
          <circle cx="33" cy="37" r="2.6" fill="#1e1b4b" />
          <circle cx="47" cy="37" r="2.6" fill="#1e1b4b" />
          <path d="M35 44c3 3 7 3 10 0" stroke="#be123c" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          <path d="M20 74c2-12 10-18 20-18s18 6 20 18" fill="#f59e0b" />
        </svg>
      )}
    </div>
  );
};

interface AnimeSidebarBuddyProps {
  identity: NetworkIdentity;
  isAuthenticated: boolean;
  isDeepSlateSidebar?: boolean;
  onAction: () => void;
}

export const AnimeSidebarBuddy: React.FC<AnimeSidebarBuddyProps> = ({
  identity,
  isAuthenticated,
  isDeepSlateSidebar = false,
  onAction,
}) => {
  const isHiring = isAuthenticated && identity !== 'worker';
  const portraitSrc = isHiring ? ASSETS.employerAvatar : ASSETS.mascotAvatar;
  const title = !isAuthenticated
    ? 'Hey there, Explorer!'
    : isHiring
    ? 'Shop Helper Ready'
    : 'Aura Buddy Online';
  const caption = !isAuthenticated
    ? 'Pin local shifts & earn safe escrow payouts.'
    : isHiring
    ? 'Post verified shifts & hire local pros fast.'
    : 'Check nearby verified gigs & referral perks.';
  const ctaLabel = !isAuthenticated ? 'Continue' : isHiring ? 'My Hires' : 'Wallet';

  return (
    <div
      className={`mt-3 p-3 rounded-2xl border transition-all ${
        isDeepSlateSidebar
          ? 'bg-slate-800/80 border-slate-700/80 text-white'
          : 'bg-gradient-to-br from-indigo-50/90 via-white to-amber-50/80 dark:from-[#242c54] dark:via-[#1d2445] dark:to-[#27224a] border-white/90 dark:border-white/10 shadow-[inset_3px_3px_8px_rgba(255,255,255,0.9),inset_-3px_-3px_8px_rgba(164,179,219,0.25),0_10px_22px_-10px_rgba(68,84,146,0.22)] dark:shadow-[inset_3px_3px_7px_rgba(255,255,255,0.06),inset_-3px_-3px_8px_rgba(4,7,20,0.65),0_12px_24px_-10px_rgba(2,5,18,0.75)]'
      }`}
    >
      <div className="flex items-center gap-2.5">
        <AnimeMascotPortrait
          src={portraitSrc}
          alt={title}
          sizeClass="w-11 h-11 rounded-2xl"
        />
        <div className="min-w-0 flex-1">
          <div
            className={`text-xs font-extrabold truncate flex items-center gap-1 ${
              isDeepSlateSidebar ? 'text-white' : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
            <span className="truncate">{title}</span>
          </div>
          <p
            className={`text-[11px] leading-snug line-clamp-2 mt-0.5 ${
              isDeepSlateSidebar ? 'text-slate-300' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {caption}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onAction}
        className={`mt-2.5 w-full min-h-[34px] px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-between gap-1.5 transition-transform active:scale-[0.98] ${
          isDeepSlateSidebar
            ? 'bg-indigo-500 hover:bg-indigo-400 text-white'
            : 'btn-3d-surface text-indigo-700 dark:text-sky-300'
        }`}
      >
        <span>{ctaLabel}</span>
        <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
      </button>
    </div>
  );
};

interface AnimeEmptyStateCardProps {
  title: string;
  description: string;
  children?: React.ReactNode;
}

export const AnimeEmptyStateCard: React.FC<AnimeEmptyStateCardProps> = ({
  title,
  description,
  children,
}) => (
  <div className="clay-card p-7 sm:p-9 text-center space-y-4">
    <div className="flex justify-center">
      <AnimeMascotPortrait
        src={ASSETS.mascotAvatar}
        alt="Friendly anime guide"
        sizeClass="w-20 h-20 rounded-3xl"
        float
      />
    </div>
    <div className="space-y-1.5 max-w-md mx-auto">
      <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-slate-100">
        {title}
      </h3>
      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        {description}
      </p>
    </div>
    {children && (
      <div className="flex items-center justify-center gap-2.5 pt-1 flex-wrap">{children}</div>
    )}
  </div>
);

interface AnimeStageArtProps {
  variant: PageStageVariant;
}

/**
 * Custom cel-shaded anime chibi cartoon SVG accents paired with Claymorphism stage banners.
 */
export const AnimeStageIllustration: React.FC<AnimeStageArtProps> = ({ variant }) => {
  const accentColor =
    variant === 'wallet' || variant === 'admin_command' || variant === 'subscriptions'
      ? '#fde047'
      : variant === 'referrals' || variant === 'employer_studio'
      ? '#6ee7b7'
      : '#7dd3fc';

  const avatarSrc =
    variant === 'employer_studio'
      ? ASSETS.employerAvatar
      : variant === 'network' || variant === 'my_work' || variant === 'worker_radar'
      ? ASSETS.workerAvatar
      : ASSETS.mascotAvatar;

  return (
    <div className="relative flex items-center justify-end gap-3 h-full pr-2">
      {/* Decorative cel-shaded anime speech sparkle & soft clouds */}
      <svg
        viewBox="0 0 180 120"
        className="w-36 sm:w-44 h-24 sm:h-28 opacity-85 pointer-events-none"
        fill="none"
        aria-hidden="true"
      >
        <ellipse cx="95" cy="96" rx="54" ry="12" fill="rgba(255,255,255,0.12)" />
        <path
          d="M28 72c0-10 9-17 19-16 4-11 17-16 29-11 9-6 23-2 27 8 10 1 17 9 16 19-1 9-9 15-19 15H45c-10 0-17-6-17-15Z"
          fill="rgba(255,255,255,0.16)"
          stroke="rgba(255,255,255,0.34)"
          strokeWidth="2"
        />
        <path
          d="M142 22l3.8 11.2 11.2 3.8-11.2 3.8-3.8 11.2-3.8-11.2-11.2-3.8 11.2-3.8L142 22Z"
          fill={accentColor}
        />
        <circle cx="38" cy="28" r="7" fill={accentColor} fillOpacity="0.85" />
        <circle cx="156" cy="76" r="5" fill="#ffffff" fillOpacity="0.7" />
      </svg>

      <AnimeMascotPortrait
        src={avatarSrc}
        alt="Anime character badge"
        sizeClass="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl"
        float
        className="hidden sm:block"
      />
    </div>
  );
};
