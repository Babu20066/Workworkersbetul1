export type TopMapStage = 'closed' | 'half' | 'expanded';

export const TOP_MAP_HALF_PCT = 35;
export const TOP_MAP_MAX_PCT = 70;
export const TOP_MAP_AUTO_CLOSE_PCT = 20;

/**
 * Clamps the collapsible top map viewport percentage within [0, 70].
 */
export function clampTopMapPct(pct: number): number {
  if (!Number.isFinite(pct) || pct <= 0) return 0;
  if (pct >= TOP_MAP_MAX_PCT) return TOP_MAP_MAX_PCT;
  return pct;
}

/**
 * Scrubs the top map percentage smoothly from a vertical delta in pixels.
 * Positive deltaPx expands downward (toward 70%); negative collapses upward (toward 0%).
 */
export function scrubTopMapPct(
  currentPct: number,
  deltaPx: number,
  viewportHeightPx: number
): number {
  const vh = Number.isFinite(viewportHeightPx) && viewportHeightPx > 120 ? viewportHeightPx : 800;
  const deltaPct = (deltaPx / vh) * 100;
  return clampTopMapPct(currentPct + deltaPct);
}

/**
 * Settles the top map percentage once a scroll/touch/drag gesture completes:
 * - If currently < 20% while closing or already open -> auto-closes smoothly to 0%.
 * - If >= 20% (for example 30%, 50%, 70%) -> stays cleanly at that height.
 * - If opening from closed (0%) and dragged >= 10% -> eases open to at least half (35%).
 */
export function settleTopMapPct(
  pct: number,
  options?: { startedClosed?: boolean }
): number {
  const clamped = clampTopMapPct(pct);
  if (options?.startedClosed) {
    if (clamped < 10) return 0;
    if (clamped < TOP_MAP_AUTO_CLOSE_PCT) return TOP_MAP_HALF_PCT;
    return Math.round(clamped * 10) / 10;
  }
  if (clamped < TOP_MAP_AUTO_CLOSE_PCT) {
    return 0;
  }
  return Math.round(clamped * 10) / 10;
}

/**
 * Derives semantic stage label ('closed' | 'half' | 'expanded') from continuous pct.
 */
export function deriveTopMapStage(pct: number): TopMapStage {
  if (!Number.isFinite(pct) || pct < 1) return 'closed';
  if (pct >= 58) return 'expanded';
  return 'half';
}

/**
 * Resolves exact pixel height from a continuous percentage [0..70] and viewport height.
 */
export function resolveTopMapPctHeightPx(pct: number, viewportHeightPx: number): number {
  const vh = Number.isFinite(viewportHeightPx) && viewportHeightPx > 0 ? viewportHeightPx : 800;
  const clamped = clampTopMapPct(pct);
  if (clamped <= 0) return 0;
  return Math.round((vh * clamped) / 100);
}

/**
 * Transitions the collapsible top Explore map between its 3 discrete stages.
 */
export function stepTopMapStage(
  current: TopMapStage,
  direction: 'expand' | 'collapse'
): TopMapStage {
  if (direction === 'expand') {
    if (current === 'closed') return 'half';
    return 'expanded';
  }
  if (current === 'expanded') return 'half';
  return 'closed';
}

/**
 * Computes pixel height for the top Explore map container from a discrete stage.
 */
export function resolveTopMapHeightPx(stage: TopMapStage, viewportHeightPx: number): number {
  const vh = Number.isFinite(viewportHeightPx) && viewportHeightPx > 0 ? viewportHeightPx : 800;
  if (stage === 'closed') return 0;
  if (stage === 'expanded') {
    return Math.round(Math.max(320, vh * 0.7));
  }
  return Math.round(Math.min(280, Math.max(180, vh * (TOP_MAP_HALF_PCT / 100))));
}

/**
 * Floating Live GPS button should ONLY appear while the top map is visible
 * and disappear immediately as soon as the sheet covers or closes the map.
 */
export function isFloatingGpsVisible(
  stage: TopMapStage,
  scrollY: number,
  mapHeightPx: number
): boolean {
  if (stage === 'closed' || mapHeightPx <= 4) return false;
  const hideThreshold = Math.max(40, mapHeightPx - 44);
  return scrollY < hideThreshold;
}

/**
 * Determines whether page scroll should auto-collapse an open top map.
 */
export function shouldAutoCloseTopMapOnScroll(params: {
  scrollY: number;
  currentMapPct: number;
  isScrubbing: boolean;
  showTopCollapsibleMap: boolean;
  inOpenCooldown?: boolean;
}): boolean {
  if (!params.showTopCollapsibleMap || params.isScrubbing || params.inOpenCooldown) return false;
  if (params.currentMapPct <= 0) return false;
  return params.scrollY > 18;
}
