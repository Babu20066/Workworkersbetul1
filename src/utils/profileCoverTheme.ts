import type { CoverTheme } from '../types';

export interface ProfileCoverThemeConfig {
  id: CoverTheme;
  name: string;
  tagline: string;
  /** Rich multi-stop dark-anchored executive gradient for the cover banner */
  bannerGradient: string;
  /** Subtle ambient radial glow accent for the cover banner */
  glowPrimary: string;
  glowSecondary: string;
  /** Preview swatch gradient for theme cards */
  swatchGradient: string;
  /** Themed subtle header band for every profile card */
  cardHeaderBg: string;
  /** Subtle outer border tint for profile cards */
  cardBorder: string;
  /** Solid icon container inside active states & headers */
  iconSolid: string;
  /** Soft icon container inside card section headers */
  iconSubtle: string;
  /** Active section tab surface */
  tabActive: string;
  /** Primary accent text color */
  accentText: string;
  /** Progress bar fill gradient */
  progressFill: string;
  /** Ring highlight for active swatch & avatar */
  ringAccent: string;
}

export const PROFILE_COVER_THEMES: Record<CoverTheme, ProfileCoverThemeConfig> = {
  saffron: {
    id: 'saffron',
    name: 'Sunset Heritage',
    tagline: 'Warm Amber & Slate',
    bannerGradient: 'from-slate-950 via-orange-900 to-amber-600',
    glowPrimary: 'bg-amber-400/25',
    glowSecondary: 'bg-orange-500/20',
    swatchGradient: 'from-slate-900 via-orange-700 to-amber-500',
    cardHeaderBg:
      'bg-gradient-to-r from-amber-50/90 via-orange-50/45 to-white dark:from-amber-950/35 dark:via-orange-950/20 dark:to-slate-900',
    cardBorder: 'border-amber-200/80 dark:border-amber-900/50',
    iconSolid: 'bg-orange-600 text-white shadow-xs',
    iconSubtle: 'bg-orange-100/90 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300',
    tabActive:
      'border-orange-300 dark:border-orange-700/80 bg-orange-50/90 dark:bg-orange-950/45 ring-1 ring-orange-500/20',
    accentText: 'text-orange-700 dark:text-orange-300',
    progressFill: 'bg-gradient-to-r from-orange-600 to-amber-500',
    ringAccent: 'ring-orange-500/40',
  },
  indigo: {
    id: 'indigo',
    name: 'Royal Executive',
    tagline: 'Deep Indigo & Cobalt',
    bannerGradient: 'from-slate-950 via-indigo-900 to-blue-700',
    glowPrimary: 'bg-blue-400/25',
    glowSecondary: 'bg-indigo-500/25',
    swatchGradient: 'from-slate-950 via-indigo-800 to-blue-600',
    cardHeaderBg:
      'bg-gradient-to-r from-indigo-50/90 via-blue-50/45 to-white dark:from-indigo-950/40 dark:via-blue-950/20 dark:to-slate-900',
    cardBorder: 'border-indigo-200/80 dark:border-indigo-900/50',
    iconSolid: 'bg-indigo-600 text-white shadow-xs',
    iconSubtle: 'bg-indigo-100/90 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300',
    tabActive:
      'border-indigo-300 dark:border-indigo-700/80 bg-indigo-50/90 dark:bg-indigo-950/45 ring-1 ring-indigo-500/20',
    accentText: 'text-indigo-700 dark:text-indigo-300',
    progressFill: 'bg-gradient-to-r from-indigo-600 to-blue-500',
    ringAccent: 'ring-indigo-500/40',
  },
  emerald: {
    id: 'emerald',
    name: 'Emerald Craft',
    tagline: 'Forest Jade & Teal',
    bannerGradient: 'from-slate-950 via-emerald-900 to-teal-700',
    glowPrimary: 'bg-emerald-400/25',
    glowSecondary: 'bg-teal-400/20',
    swatchGradient: 'from-slate-950 via-emerald-800 to-teal-600',
    cardHeaderBg:
      'bg-gradient-to-r from-emerald-50/90 via-teal-50/40 to-white dark:from-emerald-950/40 dark:via-teal-950/20 dark:to-slate-900',
    cardBorder: 'border-emerald-200/80 dark:border-emerald-900/50',
    iconSolid: 'bg-emerald-600 text-white shadow-xs',
    iconSubtle: 'bg-emerald-100/90 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300',
    tabActive:
      'border-emerald-300 dark:border-emerald-700/80 bg-emerald-50/90 dark:bg-emerald-950/45 ring-1 ring-emerald-500/20',
    accentText: 'text-emerald-700 dark:text-emerald-300',
    progressFill: 'bg-gradient-to-r from-emerald-600 to-teal-500',
    ringAccent: 'ring-emerald-500/40',
  },
  teal: {
    id: 'teal',
    name: 'Ocean Meridian',
    tagline: 'Deep Teal & Cyan',
    bannerGradient: 'from-slate-950 via-teal-900 to-cyan-700',
    glowPrimary: 'bg-cyan-400/25',
    glowSecondary: 'bg-teal-400/20',
    swatchGradient: 'from-slate-950 via-teal-800 to-cyan-600',
    cardHeaderBg:
      'bg-gradient-to-r from-teal-50/90 via-cyan-50/40 to-white dark:from-teal-950/40 dark:via-cyan-950/20 dark:to-slate-900',
    cardBorder: 'border-teal-200/80 dark:border-teal-900/50',
    iconSolid: 'bg-teal-600 text-white shadow-xs',
    iconSubtle: 'bg-teal-100/90 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300',
    tabActive:
      'border-teal-300 dark:border-teal-700/80 bg-teal-50/90 dark:bg-teal-950/45 ring-1 ring-teal-500/20',
    accentText: 'text-teal-700 dark:text-teal-300',
    progressFill: 'bg-gradient-to-r from-teal-600 to-cyan-500',
    ringAccent: 'ring-teal-500/40',
  },
  rose: {
    id: 'rose',
    name: 'Crimson Studio',
    tagline: 'Burgundy & Rose',
    bannerGradient: 'from-slate-950 via-rose-900 to-pink-700',
    glowPrimary: 'bg-rose-400/25',
    glowSecondary: 'bg-pink-400/20',
    swatchGradient: 'from-slate-950 via-rose-800 to-pink-600',
    cardHeaderBg:
      'bg-gradient-to-r from-rose-50/90 via-pink-50/40 to-white dark:from-rose-950/40 dark:via-pink-950/20 dark:to-slate-900',
    cardBorder: 'border-rose-200/80 dark:border-rose-900/50',
    iconSolid: 'bg-rose-600 text-white shadow-xs',
    iconSubtle: 'bg-rose-100/90 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300',
    tabActive:
      'border-rose-300 dark:border-rose-700/80 bg-rose-50/90 dark:bg-rose-950/45 ring-1 ring-rose-500/20',
    accentText: 'text-rose-700 dark:text-rose-300',
    progressFill: 'bg-gradient-to-r from-rose-600 to-pink-500',
    ringAccent: 'ring-rose-500/40',
  },
  slate: {
    id: 'slate',
    name: 'Obsidian Graphite',
    tagline: 'Carbon & Steel',
    bannerGradient: 'from-slate-950 via-slate-800 to-zinc-700',
    glowPrimary: 'bg-sky-400/20',
    glowSecondary: 'bg-slate-400/20',
    swatchGradient: 'from-slate-950 via-slate-800 to-zinc-600',
    cardHeaderBg:
      'bg-gradient-to-r from-slate-100/90 via-slate-50/60 to-white dark:from-slate-800/70 dark:via-slate-900 dark:to-slate-900',
    cardBorder: 'border-slate-300/80 dark:border-slate-700/80',
    iconSolid: 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 shadow-xs',
    iconSubtle: 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200',
    tabActive:
      'border-slate-400 dark:border-slate-600 bg-slate-100/90 dark:bg-slate-800/80 ring-1 ring-slate-500/20',
    accentText: 'text-slate-800 dark:text-slate-200',
    progressFill: 'bg-gradient-to-r from-slate-800 to-slate-600 dark:from-slate-300 dark:to-slate-400',
    ringAccent: 'ring-slate-500/40',
  },
};

export const PROFILE_COVER_THEME_LIST: ProfileCoverThemeConfig[] = [
  PROFILE_COVER_THEMES.saffron,
  PROFILE_COVER_THEMES.indigo,
  PROFILE_COVER_THEMES.emerald,
  PROFILE_COVER_THEMES.teal,
  PROFILE_COVER_THEMES.rose,
  PROFILE_COVER_THEMES.slate,
];

export function resolveProfileCoverTheme(theme?: CoverTheme | null): ProfileCoverThemeConfig {
  if (theme && PROFILE_COVER_THEMES[theme]) {
    return PROFILE_COVER_THEMES[theme];
  }
  return PROFILE_COVER_THEMES.indigo;
}
