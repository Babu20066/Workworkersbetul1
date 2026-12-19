import type {
  AccentTheme,
  AppAppearanceDefaults,
  AppDpiScale,
  BottomNavStyle,
  CardStylePreset,
  DefaultMapView,
  DefaultStartTab,
  HeaderStyle,
  LayoutDensity,
  SidebarStyle,
  TextStylePreset,
  ThemeMode,
} from '../types';

export const BUILTIN_APP_DEFAULTS: AppAppearanceDefaults = {
  dpiScale: '450',
  themeMode: 'light',
  accentTheme: 'royal',
  textStyle: 'rounded',
  cardStyle: 'glass3d',
  layoutDensity: 'comfortable',
  bottomNavStyle: 'dock_glass',
  headerStyle: 'glass_3d',
  sidebarStyle: 'glass_rail',
  defaultStartTab: 'explore',
  defaultMapView: 'map',
  reducedMotion: false,
  tactileFeedback: true,
  notifSoundEnabled: true,
};

export const DPI_OPTIONS: Array<{
  key: AppDpiScale;
  label: string;
  badge: string;
  scalePct: string;
  description: string;
}> = [
  {
    key: '400',
    label: '400 DPI',
    badge: 'Larger',
    scalePct: '112.5%',
    description: 'Bigger text, icons & tap targets for easy reading',
  },
  {
    key: '450',
    label: '450 DPI',
    badge: 'Default',
    scalePct: '100%',
    description: 'Balanced default clarity across mobile & desktop',
  },
  {
    key: '500',
    label: '500 DPI',
    badge: 'Compact',
    scalePct: '90%',
    description: 'Sharper view fitting more jobs & rows per screen',
  },
  {
    key: '600',
    label: '600 DPI',
    badge: 'Max Fit',
    scalePct: '78%',
    description: 'Ultra-compact density showing maximum data at once',
  },
];

export const BOTTOM_NAV_STYLE_OPTIONS: Array<{
  key: BottomNavStyle;
  label: string;
  badge: string;
  subtitle: string;
}> = [
  {
    key: 'dock_glass',
    label: 'Clay Cushion Dock',
    badge: 'Default',
    subtitle: 'Puffy clay bottom dock with sculpted raised center Home orb',
  },
  {
    key: 'floating_capsule',
    label: '3D Floating Capsule',
    badge: 'Floating',
    subtitle: 'Detached 3D rounded island floating cleanly above bottom edge',
  },
  {
    key: 'curved_notch',
    label: '3D Sculpted Notch',
    badge: 'Sculpted',
    subtitle: 'Curved cradle rim framing an elevated 3D glowing center orb',
  },
  {
    key: 'neo_bevel',
    label: '3D Soft-Bevel Keys',
    badge: 'Tactile',
    subtitle: 'Physical sculpted keycaps with crisp inner bevel depth',
  },
  {
    key: 'prism_ribbon',
    label: '3D Prism Glass Ribbon',
    badge: 'Glow Rail',
    subtitle: 'Layered tinted glass ribbon with luminous brand top rail',
  },
  {
    key: 'minimal_bar',
    label: 'Crisp Minimal Dock',
    badge: 'Flat',
    subtitle: 'Slim hairline bar with clean high-contrast icons',
  },
];

export const HEADER_STYLE_OPTIONS: Array<{
  key: HeaderStyle;
  label: string;
  badge: string;
  subtitle: string;
}> = [
  {
    key: 'glass_3d',
    label: 'Soft Clay Bar',
    badge: 'Default',
    subtitle: 'Sculpted matte clay top bar with cushioned inner depth',
  },
  {
    key: 'floating_card',
    label: '3D Floating Card Bar',
    badge: 'Floating',
    subtitle: 'Detached rounded 3D top strip with crisp viewport margins',
  },
  {
    key: 'gradient_accent',
    label: '3D Brand Executive',
    badge: 'Brand',
    subtitle: 'Bold brand-gradient 3D header with crisp white text',
  },
  {
    key: 'layered_ribbon',
    label: '3D Dual-Depth Ribbon',
    badge: 'Layered',
    subtitle: 'Top luminous accent rim over bevelled tactile glass',
  },
  {
    key: 'minimal_crisp',
    label: 'Ultra-Clean Hairline',
    badge: 'Minimal',
    subtitle: 'Pure solid surface with clean single-line hairline border',
  },
];

export const SIDEBAR_STYLE_OPTIONS: Array<{
  key: SidebarStyle;
  label: string;
  badge: string;
  subtitle: string;
}> = [
  {
    key: 'glass_rail',
    label: 'Soft Clay Sidebar',
    badge: 'Default',
    subtitle: 'Puffy pastel clay navigation rail with anime companion',
  },
  {
    key: 'floating_drawer',
    label: '3D Floating Card Drawer',
    badge: 'Floating',
    subtitle: 'Detached rounded 3D card panel with subtle ambient shadow',
  },
  {
    key: 'deep_slate',
    label: '3D Executive Dark Slate',
    badge: 'Contrast',
    subtitle: 'Rich dark executive slide menu with glowing accent tabs',
  },
  {
    key: 'bevel_tiles',
    label: '3D Sculpted Bevel Tiles',
    badge: 'Tactile',
    subtitle: 'Each menu link sits on a raised physical 3D bevel tile',
  },
  {
    key: 'minimal_rail',
    label: 'Crisp Minimal Rail',
    badge: 'Minimal',
    subtitle: 'Flat distraction-free menu rail with sharp dividers',
  },
];

export const ACCENT_OPTIONS: Array<{
  key: AccentTheme;
  label: string;
  primary: string;
  secondary: string;
  darkPrimary: string;
}> = [
  { key: 'royal', label: 'Royal Blue & Gold', primary: '#1D4ED8', secondary: '#D97706', darkPrimary: '#3B82F6' },
  { key: 'saffron', label: 'Saffron & Indigo', primary: '#EA580C', secondary: '#4338CA', darkPrimary: '#F97316' },
  { key: 'emerald', label: 'Emerald & Slate', primary: '#059669', secondary: '#334155', darkPrimary: '#10B981' },
  { key: 'teal', label: 'Teal & Amber', primary: '#0D9488', secondary: '#D97706', darkPrimary: '#14B8A6' },
  { key: 'rose', label: 'Crimson Rose & Indigo', primary: '#E11D48', secondary: '#4338CA', darkPrimary: '#F43F5E' },
  { key: 'indigo', label: 'Deep Indigo & Cyan', primary: '#4338CA', secondary: '#0891B2', darkPrimary: '#6366F1' },
  { key: 'amber', label: 'Warm Amber & Ink', primary: '#D97706', secondary: '#1E293B', darkPrimary: '#F59E0B' },
  { key: 'slate', label: 'Midnight Slate & Sky', primary: '#0F172A', secondary: '#2563EB', darkPrimary: '#38BDF8' },
];

export const TEXT_STYLE_OPTIONS: Array<{
  key: TextStylePreset;
  label: string;
  subtitle: string;
  sampleHeading: string;
  fontPreviewCss: string;
}> = [
  {
    key: 'modern',
    label: 'Modern Sans',
    subtitle: 'Plus Jakarta + DM Sans',
    sampleHeading: 'Crisp & clean marketplace UI',
    fontPreviewCss: '"Plus Jakarta Sans", sans-serif',
  },
  {
    key: 'classic',
    label: 'Classic Serif',
    subtitle: 'Fraunces + Source Serif 4',
    sampleHeading: 'Editorial & refined book feel',
    fontPreviewCss: '"Fraunces", Georgia, serif',
  },
  {
    key: 'rounded',
    label: 'Soft Rounded',
    subtitle: 'Outfit + Nunito',
    sampleHeading: 'Friendly, warm & approachable',
    fontPreviewCss: '"Outfit", sans-serif',
  },
  {
    key: 'mono',
    label: 'Tech Mono',
    subtitle: 'JetBrains Mono Precision',
    sampleHeading: 'Tabular, sharp & technical',
    fontPreviewCss: '"JetBrains Mono", monospace',
  },
];

export const CARD_STYLE_OPTIONS: Array<{
  key: CardStylePreset;
  label: string;
  subtitle: string;
}> = [
  {
    key: 'glass3d',
    label: 'Claymorphism Anime',
    subtitle: 'Puffy matte clay cards, rounded fonts & anime artwork',
  },
  {
    key: 'flat',
    label: 'Clean Minimal Flat',
    subtitle: 'Crisp borders, zero heavy shadows',
  },
  {
    key: 'contrast',
    label: 'High Contrast',
    subtitle: 'Extra-clear borders for bright sunlight',
  },
];

export const DENSITY_OPTIONS: Array<{
  key: LayoutDensity;
  label: string;
  sub: string;
}> = [
  { key: 'compact', label: 'Compact', sub: 'More items' },
  { key: 'comfortable', label: 'Comfortable', sub: 'Balanced' },
  { key: 'spacious', label: 'Spacious', sub: 'Airy' },
];

export const START_TAB_OPTIONS: Array<{
  key: DefaultStartTab;
  label: string;
  subtitle: string;
}> = [
  { key: 'explore', label: 'Explore Jobs', subtitle: 'Nearby map & live job feed' },
  { key: 'my_work', label: 'My Work', subtitle: 'Active shifts & hiring posts' },
  { key: 'wallet', label: 'Escrow Wallet', subtitle: 'Balance, holds & UPI' },
  { key: 'network', label: 'Network', subtitle: 'Verified workers & shops' },
];

export const MAP_VIEW_OPTIONS: Array<{
  key: DefaultMapView;
  label: string;
  subtitle: string;
}> = [
  { key: 'map', label: 'Map (Default)', subtitle: 'Full interactive job map' },
  { key: 'split', label: 'Split View', subtitle: 'Job list beside interactive map' },
  { key: 'list', label: 'List Only', subtitle: 'Fast text-first job cards' },
];

const VALID_DPI = new Set<AppDpiScale>(['400', '450', '500', '600']);
const VALID_THEME = new Set<ThemeMode>(['light', 'dark', 'system']);
const VALID_ACCENT = new Set<AccentTheme>([
  'royal',
  'saffron',
  'emerald',
  'teal',
  'rose',
  'indigo',
  'amber',
  'slate',
]);
const VALID_TEXT_STYLE = new Set<TextStylePreset>(['modern', 'classic', 'rounded', 'mono']);
const VALID_CARD_STYLE = new Set<CardStylePreset>(['glass3d', 'flat', 'contrast']);
const VALID_DENSITY = new Set<LayoutDensity>(['compact', 'comfortable', 'spacious']);
const VALID_BOTTOM_NAV = new Set<BottomNavStyle>([
  'dock_glass',
  'floating_capsule',
  'curved_notch',
  'neo_bevel',
  'prism_ribbon',
  'minimal_bar',
]);
const VALID_HEADER_STYLE = new Set<HeaderStyle>([
  'glass_3d',
  'floating_card',
  'gradient_accent',
  'layered_ribbon',
  'minimal_crisp',
]);
const VALID_SIDEBAR_STYLE = new Set<SidebarStyle>([
  'glass_rail',
  'floating_drawer',
  'deep_slate',
  'bevel_tiles',
  'minimal_rail',
]);
const VALID_START_TAB = new Set<DefaultStartTab>(['explore', 'my_work', 'wallet', 'network']);
const VALID_MAP_VIEW = new Set<DefaultMapView>(['split', 'map', 'list']);

export function normalizeDpi(v: unknown, fallback: AppDpiScale = '450'): AppDpiScale {
  const s = String(v || '').trim() as AppDpiScale;
  return VALID_DPI.has(s) ? s : fallback;
}
export function normalizeThemeMode(v: unknown, fallback: ThemeMode = 'light'): ThemeMode {
  const s = String(v || '').trim() as ThemeMode;
  return VALID_THEME.has(s) ? s : fallback;
}
export function normalizeAccentTheme(v: unknown, fallback: AccentTheme = 'royal'): AccentTheme {
  const s = String(v || '').trim() as AccentTheme;
  return VALID_ACCENT.has(s) ? s : fallback;
}
export function normalizeTextStyle(v: unknown, fallback: TextStylePreset = 'modern'): TextStylePreset {
  const s = String(v || '').trim() as TextStylePreset;
  return VALID_TEXT_STYLE.has(s) ? s : fallback;
}
export function normalizeCardStyle(v: unknown, fallback: CardStylePreset = 'glass3d'): CardStylePreset {
  const s = String(v || '').trim() as CardStylePreset;
  return VALID_CARD_STYLE.has(s) ? s : fallback;
}
export function normalizeDensity(v: unknown, fallback: LayoutDensity = 'comfortable'): LayoutDensity {
  const s = String(v || '').trim() as LayoutDensity;
  return VALID_DENSITY.has(s) ? s : fallback;
}
export function normalizeBottomNavStyle(
  v: unknown,
  fallback: BottomNavStyle = 'dock_glass'
): BottomNavStyle {
  const s = String(v || '').trim() as BottomNavStyle;
  return VALID_BOTTOM_NAV.has(s) ? s : fallback;
}
export function normalizeHeaderStyle(
  v: unknown,
  fallback: HeaderStyle = 'glass_3d'
): HeaderStyle {
  const s = String(v || '').trim() as HeaderStyle;
  return VALID_HEADER_STYLE.has(s) ? s : fallback;
}
export function normalizeSidebarStyle(
  v: unknown,
  fallback: SidebarStyle = 'glass_rail'
): SidebarStyle {
  const s = String(v || '').trim() as SidebarStyle;
  return VALID_SIDEBAR_STYLE.has(s) ? s : fallback;
}
export function normalizeStartTab(v: unknown, fallback: DefaultStartTab = 'explore'): DefaultStartTab {
  const s = String(v || '').trim() as DefaultStartTab;
  return VALID_START_TAB.has(s) ? s : fallback;
}
export function normalizeMapView(v: unknown, fallback: DefaultMapView = 'map'): DefaultMapView {
  const s = String(v || '').trim();
  if (s === 'co_map') return 'map';
  return VALID_MAP_VIEW.has(s as DefaultMapView) ? (s as DefaultMapView) : fallback;
}

function parseBoolFlag(v: unknown, fallback: boolean): boolean {
  if (v === undefined || v === null || v === '') return fallback;
  if (typeof v === 'boolean') return v;
  const s = String(v).trim().toLowerCase();
  if (s === 'true' || s === '1' || s === 'yes') return true;
  if (s === 'false' || s === '0' || s === 'no') return false;
  return fallback;
}

const LOCAL_APP_DEFAULTS_KEY = 'rm_sheet_app_defaults_cache_v1';
const USER_APPEARANCE_OVERRIDES_KEY = 'rm_user_appearance_overrides_v1';

export function loadLocalAppDefaults(): Partial<AppAppearanceDefaults> | null {
  try {
    const raw = localStorage.getItem(LOCAL_APP_DEFAULTS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Partial<AppAppearanceDefaults>) : null;
  } catch {
    return null;
  }
}

export function saveLocalAppDefaults(defaults: AppAppearanceDefaults): void {
  try {
    localStorage.setItem(LOCAL_APP_DEFAULTS_KEY, JSON.stringify(defaults));
  } catch {
    // Ignore storage errors
  }
}

export function parseSheetAppearanceDefaults(
  publicConfig: Record<string, string>,
  localCache?: Partial<AppAppearanceDefaults> | null
): AppAppearanceDefaults {
  const base = { ...BUILTIN_APP_DEFAULTS, ...(localCache || {}) };
  return {
    dpiScale: normalizeDpi(publicConfig.APP_DEFAULT_DPI, base.dpiScale),
    themeMode: normalizeThemeMode(publicConfig.APP_DEFAULT_THEME, base.themeMode),
    accentTheme: normalizeAccentTheme(publicConfig.APP_DEFAULT_ACCENT, base.accentTheme),
    textStyle: normalizeTextStyle(publicConfig.APP_DEFAULT_TEXT_STYLE, base.textStyle),
    cardStyle: normalizeCardStyle(publicConfig.APP_DEFAULT_CARD_STYLE, base.cardStyle),
    layoutDensity: normalizeDensity(publicConfig.APP_DEFAULT_DENSITY, base.layoutDensity),
    bottomNavStyle: normalizeBottomNavStyle(publicConfig.APP_DEFAULT_BOTTOM_NAV, base.bottomNavStyle),
    headerStyle: normalizeHeaderStyle(publicConfig.APP_DEFAULT_HEADER_STYLE, base.headerStyle),
    sidebarStyle: normalizeSidebarStyle(publicConfig.APP_DEFAULT_SIDEBAR_STYLE, base.sidebarStyle),
    defaultStartTab: normalizeStartTab(publicConfig.APP_DEFAULT_START_TAB, base.defaultStartTab),
    defaultMapView: normalizeMapView(publicConfig.APP_DEFAULT_MAP_VIEW, base.defaultMapView),
    reducedMotion: parseBoolFlag(publicConfig.APP_DEFAULT_REDUCED_MOTION, base.reducedMotion),
    tactileFeedback: parseBoolFlag(publicConfig.APP_DEFAULT_TACTILE, base.tactileFeedback),
    notifSoundEnabled: parseBoolFlag(publicConfig.APP_DEFAULT_SOUND, base.notifSoundEnabled),
    updatedBy: publicConfig.APP_DEFAULT_UPDATED_BY || base.updatedBy,
    updatedAt: publicConfig.APP_DEFAULT_UPDATED_AT || base.updatedAt,
  };
}

export interface UserAppearanceOverrides {
  dpiScale?: AppDpiScale;
  themeMode?: ThemeMode;
  accentTheme?: AccentTheme;
  textStyle?: TextStylePreset;
  cardStyle?: CardStylePreset;
  layoutDensity?: LayoutDensity;
  bottomNavStyle?: BottomNavStyle;
  headerStyle?: HeaderStyle;
  sidebarStyle?: SidebarStyle;
  defaultStartTab?: DefaultStartTab;
  defaultMapView?: DefaultMapView;
  reducedMotion?: boolean;
  tactileFeedback?: boolean;
  notifSoundEnabled?: boolean;
}

export function loadUserAppearanceOverrides(): UserAppearanceOverrides {
  try {
    const raw = localStorage.getItem(USER_APPEARANCE_OVERRIDES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: UserAppearanceOverrides = {};
    if (parsed.dpiScale !== undefined) out.dpiScale = normalizeDpi(parsed.dpiScale);
    if (parsed.themeMode !== undefined) out.themeMode = normalizeThemeMode(parsed.themeMode);
    if (parsed.accentTheme !== undefined) out.accentTheme = normalizeAccentTheme(parsed.accentTheme);
    if (parsed.textStyle !== undefined) out.textStyle = normalizeTextStyle(parsed.textStyle);
    if (parsed.cardStyle !== undefined) out.cardStyle = normalizeCardStyle(parsed.cardStyle);
    if (parsed.layoutDensity !== undefined) out.layoutDensity = normalizeDensity(parsed.layoutDensity);
    if (parsed.bottomNavStyle !== undefined) {
      out.bottomNavStyle = normalizeBottomNavStyle(parsed.bottomNavStyle);
    }
    if (parsed.headerStyle !== undefined) {
      out.headerStyle = normalizeHeaderStyle(parsed.headerStyle);
    }
    if (parsed.sidebarStyle !== undefined) {
      out.sidebarStyle = normalizeSidebarStyle(parsed.sidebarStyle);
    }
    if (parsed.defaultStartTab !== undefined) out.defaultStartTab = normalizeStartTab(parsed.defaultStartTab);
    if (parsed.defaultMapView !== undefined) out.defaultMapView = normalizeMapView(parsed.defaultMapView);
    if (typeof parsed.reducedMotion === 'boolean') out.reducedMotion = parsed.reducedMotion;
    if (typeof parsed.tactileFeedback === 'boolean') out.tactileFeedback = parsed.tactileFeedback;
    if (typeof parsed.notifSoundEnabled === 'boolean') out.notifSoundEnabled = parsed.notifSoundEnabled;
    return out;
  } catch {
    return {};
  }
}

export function saveUserAppearanceOverrides(next: UserAppearanceOverrides): void {
  try {
    localStorage.setItem(USER_APPEARANCE_OVERRIDES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export function clearUserAppearanceOverrides(): void {
  try {
    localStorage.removeItem(USER_APPEARANCE_OVERRIDES_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getAccentHex(accent: AccentTheme, isDark: boolean): string {
  const found = ACCENT_OPTIONS.find((a) => a.key === accent);
  if (!found) return isDark ? '#3B82F6' : '#1D4ED8';
  return isDark ? found.darkPrimary : found.primary;
}

