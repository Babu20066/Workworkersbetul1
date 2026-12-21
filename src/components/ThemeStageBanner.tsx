import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import {
  generateSprinkleStarCoords,
  getPageStageThemeConfig,
  type PageStageVariant,
  type SprinkleTone,
} from '../utils/introAnd3DPrefs';
import { resolveStageBannerCollapse } from '../utils/stageBannerScroll';
import { AnimeStageIllustration } from './AnimeMascotCompanion';

interface SprinkleOverlayProps {
  count?: number;
  seed?: number;
  className?: string;
}

const TONE_COLOR: Record<SprinkleTone, string> = {
  gold: '#fde68a',
  white: '#ffffff',
  sky: '#bae6fd',
  emerald: '#6ee7b7',
};

/**
 * Lightweight 4-point diamond sprinkle/sparkle particle overlay using compositor-only
 * transforms & opacity. Automatically hidden when Reduced Motion or Flat card mode is active.
 */
export const SprinkleOverlay: React.FC<SprinkleOverlayProps> = ({
  count = 14,
  seed = 17,
  className = '',
}) => {
  const stars = useMemo(() => generateSprinkleStarCoords(count, seed), [count, seed]);

  return (
    <div
      aria-hidden="true"
      data-testid="sprinkle-vfx-layer"
      className={`pointer-events-none absolute inset-0 overflow-hidden z-[2] ${className}`}
    >
      {stars.map((s) => (
        <svg
          key={s.id}
          viewBox="0 0 24 24"
          className="sprinkle-star"
          style={{
            left: `${s.xPct}%`,
            top: `${s.yPct}%`,
            width: `${s.sizePx}px`,
            height: `${s.sizePx}px`,
            opacity: s.baseOpacity,
            animationDelay: `${s.delaySec}s`,
            animationDuration: `${s.durationSec}s`,
            color: TONE_COLOR[s.tone],
            filter: `drop-shadow(0 0 4px ${TONE_COLOR[s.tone]}99)`,
          }}
        >
          <path
            fill="currentColor"
            d="M12 1.5L14.4 9.6L22.5 12L14.4 14.4L12 22.5L9.6 14.4L1.5 12L9.6 9.6Z"
          />
        </svg>
      ))}
    </div>
  );
};

interface StageMotifArtProps {
  motif: ReturnType<typeof getPageStageThemeConfig>['motif'];
}

const StageMotifArt: React.FC<StageMotifArtProps> = ({ motif }) => {
  if (motif === 'vault_coins') {
    return (
      <svg viewBox="0 0 240 140" className="w-full h-full opacity-35" fill="none">
        <circle cx="176" cy="64" r="52" stroke="url(#goldRim)" strokeWidth="1.5" strokeDasharray="4 4" />
        <circle cx="176" cy="64" r="34" stroke="rgba(255,255,255,0.4)" strokeWidth="1.2" />
        <path d="M176 28V100M140 64H212" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
        <polygon points="176,40 198,64 176,88 154,64" stroke="#fcd34d" strokeWidth="1.6" fill="rgba(251,191,36,0.08)" />
        <defs>
          <linearGradient id="goldRim" x1="124" y1="12" x2="228" y2="116" gradientUnits="userSpaceOnUse">
            <stop stopColor="#fde68a" />
            <stop offset="1" stopColor="#38bdf8" stopOpacity="0.2" />
          </linearGradient>
        </defs>
      </svg>
    );
  }
  if (motif === 'network_nodes') {
    return (
      <svg viewBox="0 0 240 140" className="w-full h-full opacity-35" fill="none">
        <path d="M122 98 L164 46 L208 82 M164 46 L186 112" stroke="#6ee7b7" strokeWidth="1.4" strokeOpacity="0.65" />
        <circle cx="164" cy="46" r="14" stroke="#6ee7b7" strokeWidth="1.5" fill="rgba(16,185,129,0.14)" />
        <circle cx="122" cy="98" r="9" stroke="#bae6fd" strokeWidth="1.3" fill="rgba(56,189,248,0.14)" />
        <circle cx="208" cy="82" r="10" stroke="#fde68a" strokeWidth="1.3" fill="rgba(245,158,11,0.14)" />
        <circle cx="186" cy="112" r="7" stroke="#ffffff" strokeWidth="1.2" fill="rgba(255,255,255,0.12)" />
      </svg>
    );
  }
  if (motif === 'crown_prism') {
    return (
      <svg viewBox="0 0 240 140" className="w-full h-full opacity-35" fill="none">
        <polygon points="176,18 218,58 176,118 134,58" stroke="#fde68a" strokeWidth="1.6" fill="rgba(251,191,36,0.1)" />
        <polygon points="176,34 202,60 176,98 150,60" stroke="#bae6fd" strokeWidth="1.2" />
        <line x1="134" y1="58" x2="218" y2="58" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
      </svg>
    );
  }
  if (motif === 'compass_links') {
    return (
      <svg viewBox="0 0 240 140" className="w-full h-full opacity-35" fill="none">
        <circle cx="178" cy="70" r="46" stroke="rgba(147,197,253,0.45)" strokeWidth="1.2" />
        <circle cx="178" cy="70" r="24" stroke="#38bdf8" strokeWidth="1.4" strokeDasharray="3 3" />
        <polygon points="178,24 186,70 178,116 170,70" stroke="#fde68a" strokeWidth="1.2" fill="rgba(250,204,21,0.1)" />
      </svg>
    );
  }
  if (motif === 'studio_layers') {
    return (
      <svg viewBox="0 0 240 140" className="w-full h-full opacity-35" fill="none">
        <polygon points="176,22 222,46 176,70 130,46" stroke="#a5b4fc" strokeWidth="1.4" fill="rgba(99,102,241,0.14)" />
        <polyline points="130,68 176,92 222,68" stroke="#7dd3fc" strokeWidth="1.4" />
        <polyline points="130,88 176,112 222,88" stroke="#fde68a" strokeWidth="1.4" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 240 140" className="w-full h-full opacity-35" fill="none">
      <rect x="132" y="24" width="84" height="84" rx="18" transform="rotate(12 174 66)" stroke="#7dd3fc" strokeWidth="1.4" fill="rgba(56,189,248,0.08)" />
      <rect x="148" y="40" width="52" height="52" rx="12" transform="rotate(-8 174 66)" stroke="#fde68a" strokeWidth="1.4" />
    </svg>
  );
};

interface ThemeStageBannerProps {
  variant: PageStageVariant;
  badgeLabel?: React.ReactNode;
  title: React.ReactNode;
  subtitle: React.ReactNode;
  icon?: React.ReactNode;
  metrics?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Cohesive themed 3D graphic stage header that collapses into a sleek 1-line
 * compact utility bar on scroll-up, while guarding against accidental center-screen
 * press-and-hold wobbles.
 */
export const ThemeStageBanner: React.FC<ThemeStageBannerProps> = ({
  variant,
  badgeLabel,
  title,
  subtitle,
  icon,
  metrics,
  actions,
  className = '',
}) => {
  const theme = getPageStageThemeConfig(variant);
  const sectionRef = useRef<HTMLElement | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const collapsedRef = useRef(false);
  const lastHeightRef = useRef<number>(220);
  const prevScrollYRef = useRef<number>(0);
  const collapseCooldownUntilRef = useRef<number>(0);
  const touchStartYRef = useRef<number | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const touchStartTimeRef = useRef<number>(0);
  const touchLongPressHoldRef = useRef<boolean>(false);
  const wheelUpAccumRef = useRef<number>(0);
  const wheelUpResetTimerRef = useRef<number>(0);
  const expandClearTimerRef = useRef<number>(0);

  const applyCollapsedState = useCallback((nextCollapsed: boolean) => {
    if (nextCollapsed === collapsedRef.current) return;
    collapsedRef.current = nextCollapsed;
    const el = sectionRef.current;

    if (expandClearTimerRef.current) {
      window.clearTimeout(expandClearTimerRef.current);
      expandClearTimerRef.current = 0;
    }

    if (nextCollapsed) {
      collapseCooldownUntilRef.current = Date.now() + 450;
      wheelUpAccumRef.current = 0;
      if (el) {
        const measured = el.scrollHeight || lastHeightRef.current || 220;
        if (measured > 0) lastHeightRef.current = measured;
        el.style.maxHeight = `${lastHeightRef.current}px`;
        window.requestAnimationFrame(() => {
          if (collapsedRef.current && sectionRef.current) {
            sectionRef.current.style.maxHeight = '0px';
          }
        });
      }
    } else if (el) {
      const target = Math.max(el.scrollHeight || 0, lastHeightRef.current || 220);
      el.style.maxHeight = `${target}px`;
      expandClearTimerRef.current = window.setTimeout(() => {
        expandClearTimerRef.current = 0;
        if (!collapsedRef.current && sectionRef.current) {
          sectionRef.current.style.maxHeight = 'none';
        }
      }, 320);
    }

    setCollapsed(nextCollapsed);
  }, []);

  useEffect(() => {
    collapsedRef.current = false;
    setCollapsed(false);
    if (sectionRef.current) {
      sectionRef.current.style.maxHeight = 'none';
    }
    prevScrollYRef.current = typeof window !== 'undefined' ? window.scrollY || 0 : 0;
  }, [variant]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const shouldSkipEvent = (target: EventTarget | null) => {
      const node = target as HTMLElement | null;
      if (!node || typeof node.closest !== 'function') return false;
      if (
        node.closest(
          '[role="dialog"], [role="listbox"], button, a, input, textarea, select, [role="button"], [role="tab"]'
        )
      ) {
        return true;
      }
      return false;
    };

    const onWheel = (e: WheelEvent) => {
      if (shouldSkipEvent(e.target)) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const scrollY = window.scrollY || document.documentElement.scrollTop || 0;

      if (collapsedRef.current) {
        if (e.deltaY < 0 && scrollY <= 4) {
          wheelUpAccumRef.current += e.deltaY;
          if (wheelUpResetTimerRef.current) {
            window.clearTimeout(wheelUpResetTimerRef.current);
          }
          wheelUpResetTimerRef.current = window.setTimeout(() => {
            wheelUpAccumRef.current = 0;
          }, 240);

          const next = resolveStageBannerCollapse({
            currentlyCollapsed: true,
            source: 'wheel',
            scrollY,
            prevScrollY: prevScrollYRef.current,
            deltaY: wheelUpAccumRef.current,
            inCollapseCooldown: Date.now() < collapseCooldownUntilRef.current,
          });
          if (!next) {
            wheelUpAccumRef.current = 0;
            applyCollapsedState(false);
          }
        } else if (e.deltaY > 0) {
          wheelUpAccumRef.current = 0;
        }
        return;
      }

      const next = resolveStageBannerCollapse({
        currentlyCollapsed: false,
        source: 'wheel',
        scrollY,
        prevScrollY: prevScrollYRef.current,
        deltaY: e.deltaY,
        inCollapseCooldown: Date.now() < collapseCooldownUntilRef.current,
      });
      if (next) {
        applyCollapsedState(true);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || shouldSkipEvent(e.target)) {
        touchStartYRef.current = null;
        touchStartXRef.current = null;
        return;
      }
      touchStartYRef.current = e.touches[0].clientY;
      touchStartXRef.current = e.touches[0].clientX;
      touchStartTimeRef.current = Date.now();
      touchLongPressHoldRef.current = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (
        touchStartYRef.current === null ||
        touchStartXRef.current === null ||
        e.touches.length !== 1
      ) {
        return;
      }
      const curY = e.touches[0].clientY;
      const curX = e.touches[0].clientX;
      // Positive cumY means finger swiped upward (scroll down content); negative means pulled down
      const cumY = touchStartYRef.current - curY;
      const cumX = touchStartXRef.current - curX;
      const elapsed = Date.now() - touchStartTimeRef.current;

      // Press-and-hold guard: holding still for > 300ms marks gesture as a hold, never a swipe
      if (elapsed > 300 && Math.abs(cumY) < 18) {
        touchLongPressHoldRef.current = true;
      }
      if (touchLongPressHoldRef.current) return;
      if (Math.abs(cumX) > Math.abs(cumY) * 0.85) return;

      const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      const next = resolveStageBannerCollapse({
        currentlyCollapsed: collapsedRef.current,
        source: 'touch',
        scrollY,
        prevScrollY: prevScrollYRef.current,
        deltaY: cumY,
        inCollapseCooldown: Date.now() < collapseCooldownUntilRef.current,
        isLongPressHold: touchLongPressHoldRef.current,
      });
      if (next !== collapsedRef.current) {
        applyCollapsedState(next);
      }
    };

    const onTouchEnd = () => {
      touchStartYRef.current = null;
      touchStartXRef.current = null;
      touchLongPressHoldRef.current = false;
    };

    const onScroll = () => {
      const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      const prevScrollY = prevScrollYRef.current;
      prevScrollYRef.current = scrollY;
      const next = resolveStageBannerCollapse({
        currentlyCollapsed: collapsedRef.current,
        source: 'scroll',
        scrollY,
        prevScrollY,
        deltaY: 0,
        inCollapseCooldown: Date.now() < collapseCooldownUntilRef.current,
      });
      if (next !== collapsedRef.current) {
        applyCollapsedState(next);
      }
    };

    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('scroll', onScroll);
      if (expandClearTimerRef.current) {
        window.clearTimeout(expandClearTimerRef.current);
      }
      if (wheelUpResetTimerRef.current) {
        window.clearTimeout(wheelUpResetTimerRef.current);
      }
    };
  }, [applyCollapsedState]);

  return (
    <>
      <section
        ref={sectionRef}
        data-testid={`theme-stage-${variant}`}
        data-stage-collapsed={collapsed ? 'true' : 'false'}
        aria-hidden={collapsed || undefined}
        className={`relative rounded-3xl overflow-hidden bg-[#1e2e6e] bg-gradient-to-br ${theme.gradientClass} text-white transition-[max-height,opacity,transform,border-width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[max-height,opacity,transform] ${
          collapsed
            ? 'opacity-0 -translate-y-2 border-0 pointer-events-none shadow-none'
            : 'opacity-100 translate-y-0 border-2 border-white/35 dark:border-white/15 shadow-[inset_5px_5px_14px_rgba(255,255,255,0.26),inset_-6px_-6px_16px_rgba(10,16,52,0.48),0_20px_38px_-14px_rgba(30,41,98,0.42)]'
        } ${className}`}
      >
        {/* Soft Pastel Clay Glow Overlay */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 texture-brushed-lux opacity-90"
        />
        {/* Polka Clay Texture Layer */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 texture-crystalline-grid opacity-45"
        />
        {/* Directional Theme Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(circle at 86% 24%, ${theme.accentGlowCss}, transparent 58%)`,
          }}
        />
        {/* Geometric Vector Backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-56 sm:w-72"
        >
          <StageMotifArt motif={theme.motif} />
        </div>

        {/* Diamond Sprinkle Particles */}
        <SprinkleOverlay count={theme.sprinkleCount} seed={theme.seed} />

        {/* Content Row */}
        <div className="relative z-10 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0 space-y-1.5 flex-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-200 tracking-wide min-w-0">
                {icon}
                <span className="truncate">{badgeLabel ?? theme.badgeText}</span>
              </div>
              <button
                type="button"
                data-testid="theme-stage-collapse-btn"
                onClick={() => applyCollapsedState(true)}
                aria-label="Minimize page banner"
                title="Minimize banner"
                className="lg:hidden min-w-[30px] min-h-[30px] px-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 shrink-0 transition-colors"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-white leading-tight">
              {title}
            </h1>
            <p className="text-xs sm:text-sm text-indigo-100/95 max-w-2xl leading-relaxed">
              {subtitle}
            </p>
            {metrics && (
              <div className="pt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-indigo-50 font-semibold tabular-nums">
                {metrics}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
            <AnimeStageIllustration variant={variant} />
            <button
              type="button"
              data-testid="theme-stage-collapse-desktop-btn"
              onClick={() => applyCollapsedState(true)}
              aria-label="Minimize page banner"
              title="Minimize banner"
              className="hidden lg:inline-flex min-w-[34px] min-h-[34px] rounded-xl bg-white/14 hover:bg-white/25 border border-white/20 text-white items-center justify-center shrink-0 transition-colors self-start"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {collapsed && (
        <div
          data-stage-compact-bar="true"
          data-testid={`theme-stage-compact-${variant}`}
          className={`rounded-2xl border border-white/30 dark:border-white/15 bg-[#1e2e6e] bg-gradient-to-r ${theme.gradientClass} text-white px-3 py-2 flex flex-wrap items-center justify-between gap-2 shadow-md`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="shrink-0">{icon}</span>
            <span className="font-display text-xs sm:text-sm font-bold text-white truncate">
              {title}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 ml-auto">
            {actions}
            <button
              type="button"
              data-testid="theme-stage-expand-btn"
              onClick={() => applyCollapsedState(false)}
              aria-label="Expand page banner"
              title="Show full banner"
              className="min-h-[34px] px-2.5 py-1 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors"
            >
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Banner</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};


