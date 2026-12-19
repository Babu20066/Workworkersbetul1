// Pure helpers for the Professional 3D App Intro, 3D tilt/shine math,
// and WebGL software-renderer detection.

export const APP_INTRO_STORAGE_KEY = 'ww_pro_intro_seen_v2';
export const GUEST_ROLE_STORAGE_KEY = 'rm_guest_role_choice_v1';

export type WorkIntent = 'hire' | 'work';

export interface GuestRoleChoice {
  identity: 'worker' | 'employee' | 'shop_owner' | 'contractor' | 'freelancer';
  workIntent: WorkIntent;
}

export interface IntroVisibilityInput {
  search: string;
  storedSeen: boolean;
  isSignedIn?: boolean;
  forceReplay?: boolean;
}

/**
 * Determines whether the startup onboarding flow (Welcome Intro -> "Who are you?" Role Picker)
 * should be shown on launch. Shows once for brand-new visitors (unless `?autostart=1`,
 * `?skipIntro=1`, or direct share deep links `?job=...`, `?resume=...`, `?apply=...` are opened),
 * and stays hidden on repeat launches once seen or signed in unless `forceReplay` is requested.
 */
export function shouldShowAppIntro(input: IntroVisibilityInput): boolean {
  if (input.forceReplay) return true;
  const params = new URLSearchParams(input.search || '');
  if (
    params.get('autostart') === '1' ||
    params.get('skipIntro') === '1' ||
    Boolean(params.get('job')) ||
    Boolean(params.get('resume')) ||
    Boolean(params.get('apply'))
  ) {
    return false;
  }
  if (input.storedSeen || input.isSignedIn) {
    return false;
  }
  return true;
}

const HIRE_ROLE_SET = new Set(['shop_owner', 'contractor', 'employee', 'freelancer']);
const WORK_ROLE_SET = new Set(['worker', 'employee', 'freelancer']);

export function normalizeGuestRoleChoice(
  raw?: Partial<GuestRoleChoice> | null
): GuestRoleChoice {
  const workIntent: WorkIntent = raw?.workIntent === 'hire' ? 'hire' : 'work';
  const rawId = raw?.identity;
  const allowed = workIntent === 'hire' ? HIRE_ROLE_SET : WORK_ROLE_SET;
  const identity =
    rawId && allowed.has(rawId)
      ? (rawId as GuestRoleChoice['identity'])
      : workIntent === 'hire'
      ? 'shop_owner'
      : 'worker';
  return { identity, workIntent };
}

export function readGuestRoleChoice(): GuestRoleChoice {
  try {
    const raw = localStorage.getItem(GUEST_ROLE_STORAGE_KEY);
    if (!raw) return { identity: 'worker', workIntent: 'work' };
    return normalizeGuestRoleChoice(JSON.parse(raw) as Partial<GuestRoleChoice>);
  } catch {
    return { identity: 'worker', workIntent: 'work' };
  }
}

export function saveGuestRoleChoice(choice: GuestRoleChoice): void {
  try {
    const clean = normalizeGuestRoleChoice(choice);
    localStorage.setItem(GUEST_ROLE_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // ignore private-mode storage errors
  }
}

export function readAppIntroSeen(): boolean {
  try {
    return localStorage.getItem(APP_INTRO_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markAppIntroSeen(): void {
  try {
    localStorage.setItem(APP_INTRO_STORAGE_KEY, '1');
  } catch {
    // ignore private-mode storage errors
  }
}

export function clearAppIntroSeen(): void {
  try {
    localStorage.removeItem(APP_INTRO_STORAGE_KEY);
  } catch {
    // ignore private-mode storage errors
  }
}

/**
 * Detects CPU/software WebGL renderers (SwiftShader, llvmpipe, softpipe, WARP)
 * purely from the WebGL renderer string, never from userAgent.
 */
export function isSoftwareWebGLRenderer(rendererString: string): boolean {
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
    String(rendererString || '')
  );
}

export interface TiltRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Tilt3DResult {
  rx: number;
  ry: number;
  mx: number;
  my: number;
  active: boolean;
  transform: string;
}

/**
 * Pure 3D perspective tilt + specular shine position math for interactive cards.
 * Clamps pointer coordinates inside [0, 1] and disables motion when reducedMotion is true.
 */
export function compute3DTiltTransform(params: {
  clientX: number;
  clientY: number;
  rect: TiltRect;
  maxTilt?: number;
  liftPx?: number;
  reducedMotion?: boolean;
}): Tilt3DResult {
  const maxTilt = Math.max(0, params.maxTilt ?? 7);
  const liftPx = Math.max(0, params.liftPx ?? 4);

  if (
    params.reducedMotion ||
    !params.rect ||
    params.rect.width <= 0 ||
    params.rect.height <= 0
  ) {
    return {
      rx: 0,
      ry: 0,
      mx: 50,
      my: 50,
      active: false,
      transform: 'perspective(1100px) rotateX(0deg) rotateY(0deg) translateY(0px)',
    };
  }

  const rawPx = (params.clientX - params.rect.left) / params.rect.width;
  const rawPy = (params.clientY - params.rect.top) / params.rect.height;
  const px = Math.min(1, Math.max(0, rawPx));
  const py = Math.min(1, Math.max(0, rawPy));

  const ry = Number(((px - 0.5) * (maxTilt * 2)).toFixed(2));
  const rx = Number(((0.5 - py) * (maxTilt * 2)).toFixed(2));
  const mx = Math.round(px * 100);
  const my = Math.round(py * 100);

  return {
    rx,
    ry,
    mx,
    my,
    active: true,
    transform: `perspective(1100px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-${liftPx}px)`,
  };
}

export type SprinkleTone = 'gold' | 'sky' | 'white' | 'emerald';

export interface SprinkleStarSpec {
  id: number;
  xPct: number;
  yPct: number;
  sizePx: number;
  delaySec: number;
  durationSec: number;
  baseOpacity: number;
  tone: SprinkleTone;
}

const SPRINKLE_TONES: SprinkleTone[] = ['gold', 'white', 'sky', 'emerald'];

/**
 * Deterministic sprinkle/sparkle star layout generator so particles stay stable across
 * React re-renders and fit cleanly within safe interior bounds [4%, 96%].
 */
export function generateSprinkleStarCoords(
  count = 14,
  seed = 17
): SprinkleStarSpec[] {
  const safeCount = Math.max(0, Math.min(48, Math.round(count)));
  let state = (Math.abs(Math.round(seed)) || 1) * 1664525 + 1013904223;
  const nextRand = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };

  const out: SprinkleStarSpec[] = [];
  for (let i = 0; i < safeCount; i++) {
    const r1 = nextRand();
    const r2 = nextRand();
    const r3 = nextRand();
    const r4 = nextRand();
    const r5 = nextRand();

    out.push({
      id: i,
      xPct: Number((4 + r1 * 92).toFixed(2)),
      yPct: Number((6 + r2 * 88).toFixed(2)),
      sizePx: Math.round(8 + r3 * 10),
      delaySec: Number((r4 * 4.2).toFixed(2)),
      durationSec: Number((2.6 + r5 * 2.4).toFixed(2)),
      baseOpacity: Number((0.45 + r3 * 0.45).toFixed(2)),
      tone: SPRINKLE_TONES[i % SPRINKLE_TONES.length],
    });
  }
  return out;
}

export type PageStageVariant =
  | 'my_work'
  | 'wallet'
  | 'referrals'
  | 'subscriptions'
  | 'network'
  | 'settings'
  | 'employer_studio'
  | 'worker_radar'
  | 'admin_command';

export interface PageStageThemeConfig {
  variant: PageStageVariant;
  motif: 'shift_grid' | 'vault_coins' | 'network_nodes' | 'crown_prism' | 'compass_links' | 'studio_layers';
  badgeText: string;
  gradientClass: string;
  accentGlowCss: string;
  sprinkleCount: number;
  seed: number;
}

const PAGE_STAGE_THEMES: Record<PageStageVariant, PageStageThemeConfig> = {
  my_work: {
    variant: 'my_work',
    motif: 'shift_grid',
    badgeText: 'Shift Operations & Escrow',
    gradientClass: 'from-[#233a8a] via-[#2b49a8] to-[#3c389e]',
    accentGlowCss: 'rgba(125, 211, 252, 0.34)',
    sprinkleCount: 12,
    seed: 101,
  },
  wallet: {
    variant: 'wallet',
    motif: 'vault_coins',
    badgeText: 'Escrow Treasury & Payouts',
    gradientClass: 'from-[#24296e] via-[#31328c] to-[#462f8f]',
    accentGlowCss: 'rgba(253, 224, 71, 0.32)',
    sprinkleCount: 14,
    seed: 202,
  },
  referrals: {
    variant: 'referrals',
    motif: 'network_nodes',
    badgeText: '3-Level Referral Network',
    gradientClass: 'from-[#0c4a42] via-[#0e6257] to-[#17557a]',
    accentGlowCss: 'rgba(110, 231, 183, 0.34)',
    sprinkleCount: 12,
    seed: 303,
  },
  subscriptions: {
    variant: 'subscriptions',
    motif: 'crown_prism',
    badgeText: 'Pro Membership & Rewards',
    gradientClass: 'from-[#34237a] via-[#452b96] to-[#283b8f]',
    accentGlowCss: 'rgba(253, 224, 71, 0.36)',
    sprinkleCount: 16,
    seed: 404,
  },
  network: {
    variant: 'network',
    motif: 'compass_links',
    badgeText: 'Verified Community Directory',
    gradientClass: 'from-[#1b3c7a] via-[#25529e] to-[#2d489c]',
    accentGlowCss: 'rgba(147, 197, 253, 0.32)',
    sprinkleCount: 12,
    seed: 505,
  },
  settings: {
    variant: 'settings',
    motif: 'studio_layers',
    badgeText: 'Claymorphism Anime & Studio Controls',
    gradientClass: 'from-[#262b63] via-[#32367d] to-[#3f3185]',
    accentGlowCss: 'rgba(165, 180, 252, 0.34)',
    sprinkleCount: 12,
    seed: 606,
  },
  employer_studio: {
    variant: 'employer_studio',
    motif: 'shift_grid',
    badgeText: 'Private Shop & Hiring Control',
    gradientClass: 'from-[#0b4a3c] via-[#0f6450] to-[#15596e]',
    accentGlowCss: 'rgba(110, 231, 183, 0.34)',
    sprinkleCount: 14,
    seed: 707,
  },
  worker_radar: {
    variant: 'worker_radar',
    motif: 'compass_links',
    badgeText: 'Worker Field Radar & Escrow Shifts',
    gradientClass: 'from-[#1c3f8a] via-[#2453b0] to-[#37489e]',
    accentGlowCss: 'rgba(125, 211, 252, 0.34)',
    sprinkleCount: 14,
    seed: 808,
  },
  admin_command: {
    variant: 'admin_command',
    motif: 'crown_prism',
    badgeText: 'Executive Platform Control Tower',
    gradientClass: 'from-[#29234f] via-[#3b2963] to-[#243266]',
    accentGlowCss: 'rgba(251, 191, 36, 0.36)',
    sprinkleCount: 16,
    seed: 909,
  },
};

export function getPageStageThemeConfig(variant: PageStageVariant): PageStageThemeConfig {
  return PAGE_STAGE_THEMES[variant];
}
