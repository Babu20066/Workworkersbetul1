import React, { useState } from 'react';
import { Check, Palette, X } from 'lucide-react';
import type { CoverTheme } from '../types';
import {
  PROFILE_COVER_THEME_LIST,
  resolveProfileCoverTheme,
} from '../utils/profileCoverTheme';

interface ProfileCoverBannerProps {
  theme: CoverTheme;
  /** Optional business / trade subtitle shown cleanly in the banner */
  eyebrowText?: string;
  /** Optional right-side secondary meta (e.g., city or verified tier) */
  metaText?: string;
  /** Height variant */
  size?: 'profile' | 'resume';
  /** Allow instant one-click theme switching right from the cover banner */
  editable?: boolean;
  onChangeTheme?: (next: CoverTheme) => void;
}

export const ProfileCoverBanner: React.FC<ProfileCoverBannerProps> = ({
  theme,
  eyebrowText,
  metaText,
  size = 'profile',
  editable = false,
  onChangeTheme,
}) => {
  const [quickPickerOpen, setQuickPickerOpen] = useState(false);
  const cfg = resolveProfileCoverTheme(theme);

  const heightClass =
    size === 'resume' ? 'h-32 sm:h-40' : 'h-36 sm:h-44';

  return (
    <div
      className={`relative ${heightClass} w-full overflow-hidden bg-gradient-to-br ${cfg.bannerGradient}`}
    >
      {/* Subtle architectural geometric grid overlay */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.14]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id={`cover-grid-${cfg.id}-${size}`}
            width="28"
            height="28"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 28 0 L 0 0 0 28"
              fill="none"
              stroke="rgba(255,255,255,0.65)"
              strokeWidth="0.75"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#cover-grid-${cfg.id}-${size})`} />
      </svg>

      {/* Sculpted diagonal architectural bands & studio lighting glows */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-16 -right-10 w-64 h-64 rounded-full blur-3xl ${cfg.glowPrimary}`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -bottom-20 left-1/4 w-72 h-56 rounded-full blur-3xl ${cfg.glowSecondary}`}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-1/2 opacity-20 bg-gradient-to-l from-white/30 via-white/5 to-transparent"
      />

      {/* Measured contrast scrim at bottom & top edge for crisp readability */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/65 via-slate-950/15 to-slate-950/20"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-white/20"
      />

      {/* Top Row: Clean unboxed brand/trade caption & Cover Theme Quick Picker */}
      <div className="relative z-10 h-full px-4 sm:px-6 pt-3.5 pb-4 flex flex-col justify-between">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {(eyebrowText || metaText) && (
              <div className="flex items-center gap-2 flex-wrap text-xs text-white/90 font-medium drop-shadow-xs">
                {eyebrowText && (
                  <span className="font-display font-semibold tracking-tight truncate max-w-[240px] sm:max-w-md">
                    {eyebrowText}
                  </span>
                )}
                {eyebrowText && metaText && (
                  <span aria-hidden="true" className="text-white/45">
                    ·
                  </span>
                )}
                {metaText && (
                  <span className="text-white/75 truncate">{metaText}</span>
                )}
              </div>
            )}
          </div>

          {editable && onChangeTheme && (
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setQuickPickerOpen((prev) => !prev)}
                className="no-print min-h-[34px] px-3 py-1.5 rounded-xl bg-slate-950/45 hover:bg-slate-950/65 text-white border border-white/25 backdrop-blur-md text-xs font-semibold inline-flex items-center gap-1.5 transition active:scale-[0.98] whitespace-nowrap"
                aria-expanded={quickPickerOpen}
                aria-label="Change profile cover banner theme"
              >
                {quickPickerOpen ? (
                  <>
                    <X className="w-3.5 h-3.5" />
                    Close
                  </>
                ) : (
                  <>
                    <Palette className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{cfg.name}</span>
                    <span className="sm:hidden">Cover</span>
                  </>
                )}
              </button>

              {quickPickerOpen && (
                <div className="no-print absolute right-0 mt-2 w-60 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-2.5 z-30">
                  <div className="px-1.5 pb-2 text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                    <span>Cover &amp; Card Theme</span>
                    <span className="text-[10px] font-normal text-slate-400">Live Preview</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PROFILE_COVER_THEME_LIST.map((item) => {
                      const active = item.id === theme;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            onChangeTheme(item.id);
                            setQuickPickerOpen(false);
                          }}
                          className={`text-left rounded-xl border p-1.5 transition-all ${
                            active
                              ? 'border-slate-900 dark:border-white bg-slate-50 dark:bg-slate-800 shadow-xs'
                              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          <div
                            className={`h-7 w-full rounded-lg bg-gradient-to-r ${item.swatchGradient} relative overflow-hidden flex items-center justify-end px-1.5`}
                          >
                            {active && (
                              <span className="w-4 h-4 rounded-full bg-white text-slate-900 flex items-center justify-center shadow-xs">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                            )}
                          </div>
                          <div className="mt-1 px-0.5 text-[11px] font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {item.name}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom-right subtle theme signature label on desktop */}
        <div className="hidden sm:flex items-center justify-end">
          <span className="text-[11px] font-medium text-white/75 tracking-wide">
            {cfg.name}
          </span>
        </div>
      </div>
    </div>
  );
};
