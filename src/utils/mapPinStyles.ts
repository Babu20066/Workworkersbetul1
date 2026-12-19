import type { JobCategory } from '../types';

export interface CategoryPinStyle {
  category: JobCategory;
  shortLabel: string;
  accentHex: string;
  accentDarkHex: string;
  borderRadius: string;
  lightBg: string;
  lightBgEnd: string;
  lightText: string;
  lightSubtext: string;
  darkBg: string;
  darkBgEnd: string;
  darkText: string;
  darkSubtext: string;
  shadowRgba: string;
  iconBgLight: string;
  iconBgDark: string;
}

export const CATEGORY_PIN_STYLES: Record<JobCategory, CategoryPinStyle> = {
  shops: {
    category: 'shops',
    shortLabel: 'SHOP',
    accentHex: '#1D4ED8',
    accentDarkHex: '#3B82F6',
    borderRadius: '10px',
    lightBg: '#FFFFFF',
    lightBgEnd: '#EFF6FF',
    lightText: '#0F172A',
    lightSubtext: '#1E40AF',
    darkBg: '#101D3D',
    darkBgEnd: '#172554',
    darkText: '#F8FAFC',
    darkSubtext: '#93C5FD',
    shadowRgba: 'rgba(29, 78, 216, 0.34)',
    iconBgLight: '#1D4ED8',
    iconBgDark: '#2563EB',
  },
  trades: {
    category: 'trades',
    shortLabel: 'TRADE',
    accentHex: '#B45309',
    accentDarkHex: '#F59E0B',
    borderRadius: '6px',
    lightBg: '#FFFDF7',
    lightBgEnd: '#FEF3C7',
    lightText: '#1C1917',
    lightSubtext: '#92400E',
    darkBg: '#271A08',
    darkBgEnd: '#3B250A',
    darkText: '#FEF3C7',
    darkSubtext: '#FCD34D',
    shadowRgba: 'rgba(180, 83, 9, 0.36)',
    iconBgLight: '#B45309',
    iconBgDark: '#D97706',
  },
  delivery: {
    category: 'delivery',
    shortLabel: 'DELIVERY',
    accentHex: '#0D9488',
    accentDarkHex: '#14B8A6',
    borderRadius: '9999px',
    lightBg: '#FFFFFF',
    lightBgEnd: '#CCFBF1',
    lightText: '#0F172A',
    lightSubtext: '#0F766E',
    darkBg: '#072725',
    darkBgEnd: '#0D3B37',
    darkText: '#F0FDFA',
    darkSubtext: '#5EEAD4',
    shadowRgba: 'rgba(13, 148, 136, 0.34)',
    iconBgLight: '#0D9488',
    iconBgDark: '#0F766E',
  },
  cleaning: {
    category: 'cleaning',
    shortLabel: 'CLEAN',
    accentHex: '#0284C7',
    accentDarkHex: '#38BDF8',
    borderRadius: '14px 14px 14px 4px',
    lightBg: '#FFFFFF',
    lightBgEnd: '#E0F2FE',
    lightText: '#0C4A6E',
    lightSubtext: '#0369A1',
    darkBg: '#08263A',
    darkBgEnd: '#0C3754',
    darkText: '#F0F9FF',
    darkSubtext: '#7DD3FC',
    shadowRgba: 'rgba(2, 132, 199, 0.34)',
    iconBgLight: '#0284C7',
    iconBgDark: '#0EA5E9',
  },
  office: {
    category: 'office',
    shortLabel: 'OFFICE',
    accentHex: '#7C3AED',
    accentDarkHex: '#A78BFA',
    borderRadius: '8px',
    lightBg: '#FFFFFF',
    lightBgEnd: '#F3E8FF',
    lightText: '#2E1065',
    lightSubtext: '#6D28D9',
    darkBg: '#1E1138',
    darkBgEnd: '#2B1852',
    darkText: '#F5F3FF',
    darkSubtext: '#C4B5FD',
    shadowRgba: 'rgba(124, 58, 237, 0.34)',
    iconBgLight: '#7C3AED',
    iconBgDark: '#8B5CF6',
  },
  other: {
    category: 'other',
    shortLabel: 'WORK',
    accentHex: '#E11D48',
    accentDarkHex: '#FB7185',
    borderRadius: '12px',
    lightBg: '#FFFFFF',
    lightBgEnd: '#FFE4E6',
    lightText: '#1F2937',
    lightSubtext: '#BE123C',
    darkBg: '#2B0C18',
    darkBgEnd: '#3F1223',
    darkText: '#FFF1F2',
    darkSubtext: '#FDA4AF',
    shadowRgba: 'rgba(225, 29, 72, 0.34)',
    iconBgLight: '#E11D48',
    iconBgDark: '#F43F5E',
  },
};

export interface ResolvedPinVisual {
  category: JobCategory;
  tagLabel: string;
  accentHex: string;
  borderColor: string;
  backgroundCss: string;
  textColor: string;
  subtextColor: string;
  iconBg: string;
  iconFg: string;
  borderRadius: string;
  boxShadow: string;
  stemColor: string;
}

export function sanitizeCustomPinTag(
  category: JobCategory,
  customCategory?: string
): string {
  const base = CATEGORY_PIN_STYLES[category] || CATEGORY_PIN_STYLES.other;
  if (category !== 'other' || !customCategory) {
    return base.shortLabel;
  }
  const cleaned = customCategory
    .trim()
    .replace(/[^a-zA-Z0-9\s/-]/g, '')
    .toUpperCase();
  if (!cleaned) return base.shortLabel;
  return cleaned.length > 8 ? cleaned.slice(0, 8).trim() : cleaned;
}

export function resolveCategoryPinVisual(params: {
  category: JobCategory;
  customCategory?: string;
  isDark: boolean;
  isSelected: boolean;
  isEscrowFunded: boolean;
}): ResolvedPinVisual {
  const style = CATEGORY_PIN_STYLES[params.category] || CATEGORY_PIN_STYLES.other;
  const tagLabel = sanitizeCustomPinTag(style.category, params.customCategory);
  const accent = params.isDark ? style.accentDarkHex : style.accentHex;

  if (params.isSelected) {
    const escrowRing = params.isEscrowFunded
      ? ', 0 0 0 4px rgba(16, 185, 129, 0.9)'
      : '';
    return {
      category: style.category,
      tagLabel,
      accentHex: style.accentHex,
      borderColor: '#FFFFFF',
      backgroundCss: `linear-gradient(135deg, ${style.accentHex} 0%, ${style.accentDarkHex} 100%)`,
      textColor: '#FFFFFF',
      subtextColor: '#E2E8F0',
      iconBg: 'rgba(255, 255, 255, 0.22)',
      iconFg: '#FFFFFF',
      borderRadius: style.borderRadius,
      boxShadow: `0 10px 24px -4px ${style.shadowRgba}, 0 0 0 2px rgba(255, 255, 255, 0.92)${escrowRing}`,
      stemColor: style.accentHex,
    };
  }

  const bgStart = params.isDark ? style.darkBg : style.lightBg;
  const bgEnd = params.isDark ? style.darkBgEnd : style.lightBgEnd;
  const baseShadow = params.isDark
    ? `0 6px 16px rgba(2, 6, 23, 0.72), 0 2px 0 ${style.accentHex}`
    : `0 6px 14px rgba(15, 23, 42, 0.18), 0 2px 0 ${style.shadowRgba}`;
  const escrowOuterRing = params.isEscrowFunded ? ', 0 0 0 2.5px #10B981' : '';

  return {
    category: style.category,
    tagLabel,
    accentHex: accent,
    borderColor: accent,
    backgroundCss: `linear-gradient(180deg, ${bgStart} 0%, ${bgEnd} 100%)`,
    textColor: params.isDark ? style.darkText : style.lightText,
    subtextColor: params.isDark ? style.darkSubtext : style.lightSubtext,
    iconBg: params.isDark ? style.iconBgDark : style.iconBgLight,
    iconFg: '#FFFFFF',
    borderRadius: style.borderRadius,
    boxShadow: `${baseShadow}${escrowOuterRing}`,
    stemColor: accent,
  };
}

/**
 * Static, strictly controlled SVG path definitions per category (14x14 viewBox = 24x24)
 * for safe DOM SVG creation inside Leaflet divIcons without innerHTML string interpolation.
 */
export const CATEGORY_ICON_SVG_PATHS: Record<JobCategory, string[]> = {
  // Storefront / Shopping Bag
  shops: [
    'M3 9l1.5-5h15L21 9',
    'M3 9v2a2 2 0 0 0 4 0V9m0 0v2a2 2 0 0 0 4 0V9m0 0v2a2 2 0 0 0 4 0V9m0 0v2a2 2 0 0 0 4 0V9',
    'M5 13v7h14v-7',
  ],
  // Wrench (Skilled Trades)
  trades: [
    'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z',
  ],
  // Delivery Truck
  delivery: [
    'M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2',
    'M15 18H9',
    'M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14',
    'M17 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
    'M7 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  ],
  // Sparkles (Cleaning)
  cleaning: [
    'M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z',
  ],
  // Briefcase (Office & Company)
  office: [
    'M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16',
    'M4 8h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z',
  ],
  // Star / General Work
  other: [
    'M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z',
  ],
};

export interface PinDisplayPoint<T extends { id: string; lat: number; lng: number }> {
  item: T;
  displayLat: number;
  displayLng: number;
  wasSpread: boolean;
}

/**
 * Deterministically spreads co-located or near-overlapping map pins (< ~50m)
 * onto a small radial halo so multiple job price cards at the same shop or street
 * remain readable and individually clickable without stacking into a single clump.
 */
export function spreadOverlappingPinCoords<
  T extends { id: string; lat: number; lng: number },
>(items: T[]): Array<PinDisplayPoint<T>> {
  const PROXIMITY_THRESHOLD = 0.00045;
  const BASE_RADIUS = 0.00052;
  const visited = new Array<boolean>(items.length).fill(false);
  const results: Array<PinDisplayPoint<T>> = new Array(items.length);

  for (let i = 0; i < items.length; i++) {
    if (visited[i]) continue;
    const clusterIndices: number[] = [i];
    visited[i] = true;

    for (let j = i + 1; j < items.length; j++) {
      if (visited[j]) continue;
      const dLat = Math.abs(items[j].lat - items[i].lat);
      const dLng = Math.abs(items[j].lng - items[i].lng);
      if (dLat <= PROXIMITY_THRESHOLD && dLng <= PROXIMITY_THRESHOLD) {
        visited[j] = true;
        clusterIndices.push(j);
      }
    }

    if (clusterIndices.length === 1) {
      results[i] = {
        item: items[i],
        displayLat: items[i].lat,
        displayLng: items[i].lng,
        wasSpread: false,
      };
      continue;
    }

    const centerLat =
      clusterIndices.reduce((acc, idx) => acc + items[idx].lat, 0) / clusterIndices.length;
    const centerLng =
      clusterIndices.reduce((acc, idx) => acc + items[idx].lng, 0) / clusterIndices.length;
    const radius = BASE_RADIUS * (1 + Math.max(0, clusterIndices.length - 3) * 0.12);

    clusterIndices.forEach((idx, pos) => {
      const angle = (2 * Math.PI * pos) / clusterIndices.length - Math.PI / 2;
      results[idx] = {
        item: items[idx],
        displayLat: Number((centerLat + Math.sin(angle) * radius * 0.78).toFixed(6)),
        displayLng: Number((centerLng + Math.cos(angle) * radius * 1.15).toFixed(6)),
        wasSpread: true,
      };
    });
  }

  return results;
}

export interface DefaultMapCameraPlan {
  mode: 'live_location' | 'single_job' | 'jobs_bounds' | 'default_center';
  center: { lat: number; lng: number };
  zoom: number;
}

/**
 * Resolves the map's default camera target: prioritizes the user's live GPS location
 * whenever available so the default map view opens centered on where the user is right now.
 */
export function resolveDefaultMapCamera(params: {
  userCoords: { lat: number; lng: number } | null;
  mappedJobs: Array<{ lat: number; lng: number }>;
  defaultCenter: { lat: number; lng: number };
}): DefaultMapCameraPlan {
  if (
    params.userCoords &&
    Number.isFinite(params.userCoords.lat) &&
    Number.isFinite(params.userCoords.lng)
  ) {
    return {
      mode: 'live_location',
      center: params.userCoords,
      zoom: 14,
    };
  }
  if (params.mappedJobs.length === 1) {
    return {
      mode: 'single_job',
      center: { lat: params.mappedJobs[0].lat, lng: params.mappedJobs[0].lng },
      zoom: 14,
    };
  }
  if (params.mappedJobs.length > 1) {
    return {
      mode: 'jobs_bounds',
      center: params.defaultCenter,
      zoom: 13,
    };
  }
  return {
    mode: 'default_center',
    center: params.defaultCenter,
    zoom: 12,
  };
}

