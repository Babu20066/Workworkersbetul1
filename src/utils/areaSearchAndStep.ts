import type { Job, JobCategory, PayUnit } from '../types';
import { haversineKm, type Coordinates } from './geo';
import { sortJobsWithVerifiedPriority } from './marketplaceTrust';

export interface SearchAreaFocus {
  label: string;
  lat: number;
  lng: number;
  radiusKm?: number;
  source: 'places' | 'local_jobs' | 'preset';
}

export interface AreaSuggestionOption {
  id: string;
  label: string;
  sublabel: string;
  lat: number;
  lng: number;
  jobCount: number;
  source: 'local_jobs' | 'preset';
}

interface RegionalPresetArea {
  id: string;
  label: string;
  sublabel: string;
  keywords: string[];
  lat: number;
  lng: number;
}

export const KNOWN_REGIONAL_AREAS: RegionalPresetArea[] = [
  {
    id: 'preset_ganj_betul',
    label: 'Ganj, Betul',
    sublabel: 'Main Market & Bus Stand Road, Betul',
    keywords: ['ganj', 'bus stand', 'main market', 'betul ganj'],
    lat: 21.9052,
    lng: 77.9072,
  },
  {
    id: 'preset_sadar_betul',
    label: 'Sadar Bazar, Betul',
    sublabel: 'Sadar Main Road, Betul',
    keywords: ['sadar', 'sadar bazar', 'state bank'],
    lat: 21.9102,
    lng: 77.8942,
  },
  {
    id: 'preset_kothi_bazar_betul',
    label: 'Kothi Bazar, Betul',
    sublabel: 'Hospital & Commercial Plaza, Betul',
    keywords: ['kothi', 'kothi bazar', 'district hospital'],
    lat: 21.8952,
    lng: 77.9092,
  },
  {
    id: 'preset_civil_lines_betul',
    label: 'Civil Lines, Betul',
    sublabel: 'Collectorate & Health Enclave, Betul',
    keywords: ['civil lines', 'collectorate', 'health enclave'],
    lat: 21.9032,
    lng: 77.8952,
  },
  {
    id: 'preset_tikari_betul',
    label: 'Tikari, Betul',
    sublabel: 'Tikari & Railway Station Road, Betul',
    keywords: ['tikari', 'railway station', 'station road'],
    lat: 21.8972,
    lng: 77.8912,
  },
  {
    id: 'preset_badora_betul',
    label: 'Badora, Betul',
    sublabel: 'Badora Chowk & NH-69, Betul',
    keywords: ['badora', 'badora chowk'],
    lat: 21.8746,
    lng: 77.9068,
  },
  {
    id: 'preset_betul_city',
    label: 'Betul, Madhya Pradesh',
    sublabel: 'Betul City Center',
    keywords: ['betul', 'mp', 'madhya pradesh'],
    lat: 21.9012,
    lng: 77.9012,
  },
  {
    id: 'preset_amla',
    label: 'Amla, Betul',
    sublabel: 'Amla Town & Airforce Station Area',
    keywords: ['amla', 'amla betul'],
    lat: 21.9261,
    lng: 78.1282,
  },
  {
    id: 'preset_multai',
    label: 'Multai, Betul',
    sublabel: 'Multai Market & Tapti Temple Area',
    keywords: ['multai', 'tapti'],
    lat: 21.7731,
    lng: 78.2571,
  },
  {
    id: 'preset_sarni',
    label: 'Sarni, Betul',
    sublabel: 'Sarni & Pathakheda Area',
    keywords: ['sarni', 'pathakheda'],
    lat: 22.1264,
    lng: 78.1802,
  },
  {
    id: 'preset_itarsi',
    label: 'Itarsi, Madhya Pradesh',
    sublabel: 'Itarsi Junction & Market',
    keywords: ['itarsi'],
    lat: 22.6152,
    lng: 77.7623,
  },
  {
    id: 'preset_chhindwara',
    label: 'Chhindwara, Madhya Pradesh',
    sublabel: 'Chhindwara City',
    keywords: ['chhindwara'],
    lat: 22.0574,
    lng: 78.9382,
  },
  {
    id: 'preset_bhopal',
    label: 'Bhopal, Madhya Pradesh',
    sublabel: 'Bhopal City',
    keywords: ['bhopal'],
    lat: 23.2599,
    lng: 77.4126,
  },
  {
    id: 'preset_nagpur',
    label: 'Nagpur, Maharashtra',
    sublabel: 'Nagpur Metro Area',
    keywords: ['nagpur'],
    lat: 21.1458,
    lng: 79.0882,
  },
];

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function extractLocalityTokensFromJob(job: Job): string[] {
  const rawParts: string[] = [];
  if (job.address) {
    rawParts.push(...job.address.split(','));
  }
  if (job.city) {
    rawParts.push(...job.city.split(','));
  }
  if (job.landmark) {
    rawParts.push(job.landmark.replace(/^near\s+/i, '').replace(/^behind\s+/i, ''));
  }

  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const part of rawParts) {
    const cleaned = part.trim().replace(/\s+/g, ' ');
    if (cleaned.length < 3) continue;
    if (/^(madhya pradesh|maharashtra|india|mp|mh)$/i.test(cleaned)) continue;
    if (/^(shop|plot|flat|floor|house|room|block|b-\d+|c-\d+|\d+)\b/i.test(cleaned) && cleaned.length <= 12) {
      continue;
    }
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      tokens.push(cleaned);
    }
  }
  return tokens;
}

export function radiusKmToZoom(radiusKm?: number): number {
  const r = Number(radiusKm || 0);
  if (r <= 0) return 12;
  if (r <= 3) return 14;
  if (r <= 5) return 13;
  if (r <= 10) return 12;
  if (r <= 25) return 11;
  if (r <= 50) return 10;
  return 9;
}

export function buildLocalAreaDirectory(jobs: Job[], radiusKm = 5): AreaSuggestionOption[] {
  const countRadius = radiusKm > 0 ? radiusKm : 5;
  const mappedJobs = jobs.filter(
    (j) =>
      (j.status === 'open' || j.status === 'assigned') &&
      Number.isFinite(j.lat) &&
      Number.isFinite(j.lng)
  );

  // Accumulate dynamic clusters from actual job addresses/cities
  const clusterMap = new Map<
    string,
    { label: string; city: string; latSum: number; lngSum: number; count: number }
  >();

  for (const job of mappedJobs) {
    const tokens = extractLocalityTokensFromJob(job);
    for (const token of tokens) {
      const key = normalizeText(token);
      const existing = clusterMap.get(key);
      if (existing) {
        existing.latSum += job.lat;
        existing.lngSum += job.lng;
        existing.count += 1;
      } else {
        clusterMap.set(key, {
          label: token,
          city: (job.city || 'Betul').split(',')[0].trim(),
          latSum: job.lat,
          lngSum: job.lng,
          count: 1,
        });
      }
    }
  }

  const options: AreaSuggestionOption[] = [];
  const usedNormalized = new Set<string>();

  // 1) Add presets enriched with live job counts (using 5km proximity or keyword match)
  for (const preset of KNOWN_REGIONAL_AREAS) {
    const primaryName = preset.label.split(',')[0].trim();
    const normPrimary = normalizeText(primaryName);
    const nearbyJobs = mappedJobs.filter((j) => {
      const dist = haversineKm({ lat: preset.lat, lng: preset.lng }, { lat: j.lat, lng: j.lng });
      const textMatch = preset.keywords.some((kw) =>
        `${j.address} ${j.landmark || ''} ${j.city}`.toLowerCase().includes(kw)
      );
      return dist <= countRadius || textMatch;
    });

    // If a live job cluster matches this preset name, prefer the centroid of those live jobs so map centers tightly
    const cluster = clusterMap.get(normPrimary);
    const lat = cluster && cluster.count > 0 ? Number((cluster.latSum / cluster.count).toFixed(6)) : preset.lat;
    const lng = cluster && cluster.count > 0 ? Number((cluster.lngSum / cluster.count).toFixed(6)) : preset.lng;

    usedNormalized.add(normPrimary);
    usedNormalized.add(normalizeText(preset.label));
    options.push({
      id: preset.id,
      label: preset.label,
      sublabel:
        nearbyJobs.length > 0
          ? `${nearbyJobs.length} active ${nearbyJobs.length === 1 ? 'shift' : 'shifts'} · ${preset.sublabel}`
          : preset.sublabel,
      lat,
      lng,
      jobCount: nearbyJobs.length,
      source: cluster ? 'local_jobs' : 'preset',
    });
  }

  // 2) Add extra job-discovered localities that aren't already in regional presets
  for (const [key, cluster] of clusterMap.entries()) {
    if (usedNormalized.has(key)) continue;
    const lat = Number((cluster.latSum / cluster.count).toFixed(6));
    const lng = Number((cluster.lngSum / cluster.count).toFixed(6));
    const alreadyCovered = options.some(
      (opt) => normalizeText(opt.label).includes(key) || key.includes(normalizeText(opt.label.split(',')[0]))
    );
    if (alreadyCovered) continue;

    options.push({
      id: `job_area_${key.replace(/[^a-z0-9]+/g, '_')}`,
      label: cluster.city && !cluster.label.toLowerCase().includes(cluster.city.toLowerCase())
        ? `${cluster.label}, ${cluster.city}`
        : cluster.label,
      sublabel: `${cluster.count} active ${cluster.count === 1 ? 'shift' : 'shifts'} in this area`,
      lat,
      lng,
      jobCount: cluster.count,
      source: 'local_jobs',
    });
  }

  return options.sort((a, b) => {
    if (b.jobCount !== a.jobCount) return b.jobCount - a.jobCount;
    return a.label.localeCompare(b.label);
  });
}

export function extractLocalAreaSuggestions(
  query: string,
  jobs: Job[],
  limit = 6
): AreaSuggestionOption[] {
  const directory = buildLocalAreaDirectory(jobs);
  const q = normalizeText(query);
  if (!q) {
    return directory.slice(0, limit);
  }

  const scored = directory
    .map((item) => {
      const hay = `${item.label} ${item.sublabel}`.toLowerCase();
      const primary = item.label.split(',')[0].trim().toLowerCase();
      let score = 0;
      if (primary === q || item.label.toLowerCase() === q) score = 100;
      else if (primary.startsWith(q)) score = 80;
      else if (hay.includes(` ${q}`) || hay.startsWith(q)) score = 60;
      else if (hay.includes(q)) score = 40;
      if (score === 0) return null;
      return { item, score };
    })
    .filter((entry): entry is { item: AreaSuggestionOption; score: number } => entry !== null);

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.item.jobCount !== a.item.jobCount) return b.item.jobCount - a.item.jobCount;
    return a.item.label.localeCompare(b.item.label);
  });

  return scored.slice(0, limit).map((s) => s.item);
}

export function resolveAreaAnchorFromQuery(
  query: string,
  jobs: Job[],
  defaultRadiusKm = 5
): SearchAreaFocus | null {
  const q = normalizeText(query);
  if (!q) return null;

  const suggestions = extractLocalAreaSuggestions(q, jobs, 3);
  if (suggestions.length > 0) {
    const top = suggestions[0];
    return {
      label: top.label,
      lat: top.lat,
      lng: top.lng,
      radiusKm: defaultRadiusKm,
      source: top.source,
    };
  }

  // Fallback: directly check if any open/assigned job text mentions this area query and average coordinates
  const matchedJobs = jobs.filter((j) => {
    if (j.status !== 'open' && j.status !== 'assigned') return false;
    if (!Number.isFinite(j.lat) || !Number.isFinite(j.lng)) return false;
    const locHay = `${j.address} ${j.landmark || ''} ${j.city}`.toLowerCase();
    return locHay.includes(q);
  });

  if (matchedJobs.length > 0) {
    const lat = Number(
      (matchedJobs.reduce((acc, j) => acc + j.lat, 0) / matchedJobs.length).toFixed(6)
    );
    const lng = Number(
      (matchedJobs.reduce((acc, j) => acc + j.lng, 0) / matchedJobs.length).toFixed(6)
    );
    return {
      label: query.trim(),
      lat,
      lng,
      radiusKm: defaultRadiusKm,
      source: 'local_jobs',
    };
  }

  return null;
}

export interface JobWithAreaDistance {
  job: Job;
  distanceKm: number | null;
  matchesSearchedAreaText: boolean;
}

export interface AreaJobFilterResult {
  items: JobWithAreaDistance[];
  anchorCoords: Coordinates | null;
  anchorLabel: string | null;
  effectiveRadiusKm: number;
}

export function filterAndSortJobsForArea(params: {
  jobs: Job[];
  searchQuery: string;
  searchAreaFocus: SearchAreaFocus | null;
  userCoords: Coordinates | null;
  category: 'all' | JobCategory;
  payPeriod: 'all' | PayUnit;
  sortBy: 'nearest' | 'highest_pay' | 'newest';
  verifiedOnly: boolean;
  escrowOnly: boolean;
  todayOnly: boolean;
  savedOnly: boolean;
  savedJobIds: ReadonlySet<string>;
  maxRadiusKm: number;
}): AreaJobFilterResult {
  const {
    jobs,
    searchQuery,
    searchAreaFocus,
    userCoords,
    category,
    payPeriod,
    sortBy,
    verifiedOnly,
    escrowOnly,
    todayOnly,
    savedOnly,
    savedJobIds,
    maxRadiusKm,
  } = params;

  const anchorCoords: Coordinates | null = searchAreaFocus
    ? { lat: searchAreaFocus.lat, lng: searchAreaFocus.lng }
    : userCoords;

  const areaPrimaryToken = searchAreaFocus
    ? normalizeText(searchAreaFocus.label.split(',')[0] || searchAreaFocus.label)
    : '';

  const mappedWithDistance: JobWithAreaDistance[] = jobs
    .filter((j) => j.status === 'open' || j.status === 'assigned')
    .map((job) => {
      const distanceKm =
        anchorCoords && Number.isFinite(job.lat) && Number.isFinite(job.lng)
          ? haversineKm(anchorCoords, { lat: job.lat, lng: job.lng })
          : null;
      const locHay = `${job.address || ''} ${job.landmark || ''} ${job.city || ''}`.toLowerCase();
      const matchesSearchedAreaText = Boolean(
        areaPrimaryToken && areaPrimaryToken.length >= 3 && locHay.includes(areaPrimaryToken)
      );
      return {
        job,
        distanceKm,
        matchesSearchedAreaText,
      };
    });

  const filtered = mappedWithDistance.filter(({ job, distanceKm, matchesSearchedAreaText }) => {
    if (category !== 'all' && job.category !== category) return false;
    const effectivePeriod = job.wage_range?.period || job.payUnit;
    if (payPeriod !== 'all' && effectivePeriod !== payPeriod) return false;
    if (verifiedOnly && !job.employerVerified) return false;
    if (escrowOnly && job.escrowStatus !== 'funded') return false;
    if (todayOnly) {
      const shiftText = `${job.shiftTime || ''} ${job.title || ''}`.toLowerCase();
      const createdTs = job.createdAt ? Date.parse(job.createdAt) : NaN;
      const isRecent24h =
        !Number.isNaN(createdTs) && Date.now() - createdTs <= 36 * 60 * 60 * 1000;
      const isTodayShift =
        shiftText.includes('today') ||
        shiftText.includes('urgent') ||
        shiftText.includes('immediate') ||
        effectivePeriod === 'daily' ||
        isRecent24h;
      if (!isTodayShift) return false;
    }
    if (savedOnly && !savedJobIds.has(job.id)) return false;

    if (maxRadiusKm > 0 && distanceKm !== null && distanceKm > maxRadiusKm) {
      return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const customCat =
        job.customCategory ||
        (typeof job.extra?.customCategory === 'string' ? job.extra.customCategory : '');
      const hay =
        `${job.title} ${job.shopName} ${job.category} ${customCat} ${job.city} ${job.address} ${job.landmark || ''} ${job.description} ${job.wage_range?.label || ''} ${(job.skills || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });

  // When an area is actively searched and sorted by nearest, rank jobs in that area & closest distance first
  let sorted: JobWithAreaDistance[];
  if (searchAreaFocus && sortBy === 'nearest') {
    sorted = [...filtered].sort((a, b) => {
      if (a.matchesSearchedAreaText !== b.matchesSearchedAreaText) {
        return a.matchesSearchedAreaText ? -1 : 1;
      }
      if (a.distanceKm !== null && b.distanceKm !== null && Math.abs(a.distanceKm - b.distanceKm) > 0.05) {
        return a.distanceKm - b.distanceKm;
      }
      const aVer = a.job.employerVerified ? 1 : 0;
      const bVer = b.job.employerVerified ? 1 : 0;
      if (bVer !== aVer) return bVer - aVer;
      return (b.job.wage_range?.max || b.job.payAmount) - (a.job.wage_range?.max || a.job.payAmount);
    });
  } else {
    sorted = sortJobsWithVerifiedPriority(filtered, sortBy);
  }

  return {
    items: sorted,
    anchorCoords,
    anchorLabel: searchAreaFocus ? searchAreaFocus.label : userCoords ? 'Live GPS' : null,
    effectiveRadiusKm: maxRadiusKm,
  };
}

export interface SteppedJobResult {
  job: Job;
  index: number;
  total: number;
}

export function stepNextJobOnMap(
  jobs: Job[],
  currentJobId: string | null,
  direction: -1 | 1 = 1
): SteppedJobResult | null {
  const mapped = jobs.filter((j) => Number.isFinite(j.lat) && Number.isFinite(j.lng));
  if (mapped.length === 0) return null;

  const currentIdx = currentJobId ? mapped.findIndex((j) => j.id === currentJobId) : -1;
  const nextIdx =
    currentIdx < 0
      ? direction === 1
        ? 0
        : mapped.length - 1
      : (currentIdx + direction + mapped.length) % mapped.length;

  return {
    job: mapped[nextIdx],
    index: nextIdx,
    total: mapped.length,
  };
}
