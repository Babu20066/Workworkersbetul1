export type StageBannerScrollSource = 'wheel' | 'touch' | 'scroll';

export interface StageBannerScrollInput {
  currentlyCollapsed: boolean;
  source: StageBannerScrollSource;
  scrollY: number;
  prevScrollY: number;
  /** Positive = scrolling/swiping content upward (scroll down page); negative = pulling down */
  deltaY: number;
  inCollapseCooldown: boolean;
  /** True when touch started with a long press (>300ms hold before moving) */
  isLongPressHold?: boolean;
}

export const STAGE_BANNER_SCROLL_COLLAPSE_Y = 24;
export const STAGE_BANNER_TOP_EXPAND_Y = 4;
export const STAGE_BANNER_WHEEL_COLLAPSE_THRESHOLD = 10;
export const STAGE_BANNER_WHEEL_EXPAND_THRESHOLD = 72;
export const STAGE_BANNER_TOUCH_COLLAPSE_THRESHOLD = 24;
export const STAGE_BANNER_TOUCH_EXPAND_THRESHOLD = 68;

/**
 * Resolves whether a top ThemeStageBanner should collapse (hide on scroll up)
 * or expand (reveal only on deliberate top pull/scroll back to top), ignoring
 * accidental center-screen press-and-hold wobbles and short-page shrink bounces.
 */
export function resolveStageBannerCollapse(input: StageBannerScrollInput): boolean {
  const {
    currentlyCollapsed,
    source,
    scrollY,
    prevScrollY,
    deltaY,
    inCollapseCooldown,
    isLongPressHold = false,
  } = input;

  if (source === 'touch' && isLongPressHold) {
    return currentlyCollapsed;
  }

  if (!currentlyCollapsed) {
    if (source === 'wheel' && deltaY > STAGE_BANNER_WHEEL_COLLAPSE_THRESHOLD) {
      return true;
    }
    if (source === 'touch' && deltaY >= STAGE_BANNER_TOUCH_COLLAPSE_THRESHOLD) {
      return true;
    }
    if (source === 'scroll' && scrollY > STAGE_BANNER_SCROLL_COLLAPSE_Y) {
      return true;
    }
    return false;
  }

  if (
    source === 'wheel' &&
    deltaY <= -STAGE_BANNER_WHEEL_EXPAND_THRESHOLD &&
    scrollY <= STAGE_BANNER_TOP_EXPAND_Y
  ) {
    return false;
  }
  if (
    source === 'touch' &&
    deltaY <= -STAGE_BANNER_TOUCH_EXPAND_THRESHOLD &&
    scrollY <= STAGE_BANNER_TOP_EXPAND_Y
  ) {
    return false;
  }
  if (source === 'scroll' && !inCollapseCooldown && prevScrollY > 120 && scrollY <= 2) {
    return false;
  }

  return true;
}
