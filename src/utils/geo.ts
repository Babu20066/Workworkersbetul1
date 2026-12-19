import type { Job, JobDraft, LocalWorkPrefs, PayUnit, WageRange } from '../types';

export interface Coordinates {
  lat: number;
  lng: number;
}

export const DEFAULT_CENTER: Coordinates = { lat: 21.9012, lng: 77.9012 }; // Betul, Madhya Pradesh

export type LiveLocationErrorReason =
  | 'unsupported'
  | 'denied'
  | 'iframe_blocked'
  | 'timeout'
  | 'unavailable';

export interface LiveLocationResult {
  ok: boolean;
  coords?: Coordinates;
  accuracyMeters?: number;
  usedFallback?: boolean;
  reason?: LiveLocationErrorReason;
  message: string;
}

function getCurrentPositionOnce(
  options: PositionOptions
): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

function isPermissionsPolicyError(err: GeolocationPositionError | null): boolean {
  const msg = String(err?.message || '').toLowerCase();
  return (
    msg.includes('permissions policy') ||
    msg.includes('feature policy') ||
    msg.includes('disallowed by') ||
    msg.includes('only secure origins')
  );
}

/**
 * Two-stage resilient live location resolver:
 * 1) Attempts fast high-accuracy GPS (accepting recent 60s cache to lock quickly).
 * 2) If GPS times out or is unavailable indoors, automatically retries with
 *    network/Wi-Fi triangulation (enableHighAccuracy: false) instead of falsely
 *    reporting "Location permission denied".
 */
export async function requestResilientLiveLocation(): Promise<LiveLocationResult> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return {
      ok: false,
      reason: 'unsupported',
      message: 'Live location is not supported in this browser.',
    };
  }

  let precheckDenied = false;
  try {
    if ('permissions' in navigator && typeof navigator.permissions?.query === 'function') {
      const status = await navigator.permissions.query({
        name: 'geolocation' as PermissionName,
      });
      if (status.state === 'denied') {
        precheckDenied = true;
      }
    }
  } catch {
    // Ignore Permissions API unsupported browsers (e.g., older iOS Safari)
  }

  // Stage 1: High-accuracy GPS with 10s timeout & 60s cached fix acceptance
  try {
    const pos = await getCurrentPositionOnce({
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000,
    });
    return {
      ok: true,
      coords: {
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
      },
      accuracyMeters: Number.isFinite(pos.coords.accuracy)
        ? Math.round(pos.coords.accuracy)
        : undefined,
      usedFallback: false,
      message: 'Live location detected — showing nearby jobs around you.',
    };
  } catch (err1) {
    const geoErr1 = err1 as GeolocationPositionError;

    // Genuine permission denial (or iframe policy block)
    if (geoErr1 && geoErr1.code === 1) {
      if (isPermissionsPolicyError(geoErr1)) {
        return {
          ok: false,
          reason: 'iframe_blocked',
          message:
            'Location is blocked inside embedded preview. Open the app in your main browser tab and allow Location.',
        };
      }
      return {
        ok: false,
        reason: 'denied',
        message:
          'Location access is turned off in your browser. Tap the lock icon in the address bar → Allow Location, then tap Near Me again.',
      };
    }

    // Stage 2: Automatic Wi-Fi / cell network fallback for TIMEOUT (3) or POSITION_UNAVAILABLE (2)
    try {
      const fallbackPos = await getCurrentPositionOnce({
        enableHighAccuracy: false,
        timeout: 12000,
        maximumAge: 300000,
      });
      return {
        ok: true,
        coords: {
          lat: Number(fallbackPos.coords.latitude.toFixed(6)),
          lng: Number(fallbackPos.coords.longitude.toFixed(6)),
        },
        accuracyMeters: Number.isFinite(fallbackPos.coords.accuracy)
          ? Math.round(fallbackPos.coords.accuracy)
          : undefined,
        usedFallback: true,
        message: 'Live location detected via network — showing nearby jobs.',
      };
    } catch (err2) {
      const geoErr2 = err2 as GeolocationPositionError;
      if ((geoErr2 && geoErr2.code === 1) || precheckDenied) {
        if (isPermissionsPolicyError(geoErr2)) {
          return {
            ok: false,
            reason: 'iframe_blocked',
            message:
              'Location is blocked inside embedded preview. Open the app in your main browser tab and allow Location.',
          };
        }
        return {
          ok: false,
          reason: 'denied',
          message:
            'Location access is blocked in browser settings. Enable Location permission for this site and tap Near Me again.',
        };
      }
      if (geoErr2 && geoErr2.code === 3) {
        return {
          ok: false,
          reason: 'timeout',
          message:
            'GPS signal took too long. Turn on phone Location/GPS and tap Near Me again (default Betul map stays active).',
        };
      }
      return {
        ok: false,
        reason: 'unavailable',
        message:
          'Could not get a GPS fix right now. Ensure device Location is ON and tap Near Me again.',
      };
    }
  }
}

export async function requestSilentStartupLocation(): Promise<LiveLocationResult> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return {
      ok: false,
      reason: 'unsupported',
      message: 'Live location is not supported in this browser.',
    };
  }
  try {
    if ('permissions' in navigator && typeof navigator.permissions?.query === 'function') {
      const status = await navigator.permissions.query({
        name: 'geolocation' as PermissionName,
      });
      if (status.state === 'denied') {
        return {
          ok: false,
          reason: 'denied',
          message: 'Location permission is turned off.',
        };
      }
    }
  } catch {
    // Ignore Permissions API unsupported browsers
  }

  return requestResilientLiveLocation();
}

const LIVE_COORDS_KEY = 'rozgarmap_live_coords_v1';
const LIVE_COORDS_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function saveCachedLiveCoords(coords: Coordinates) {
  if (!Number.isFinite(coords.lat) || !Number.isFinite(coords.lng)) return;
  try {
    localStorage.setItem(
      LIVE_COORDS_KEY,
      JSON.stringify({
        lat: Number(coords.lat.toFixed(6)),
        lng: Number(coords.lng.toFixed(6)),
        savedAt: Date.now(),
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCachedLiveCoords(): Coordinates | null {
  try {
    const raw = localStorage.getItem(LIVE_COORDS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { lat?: unknown; lng?: unknown; savedAt?: unknown };
    const lat = Number(parsed.lat);
    const lng = Number(parsed.lng);
    const savedAt = Number(parsed.savedAt);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return null;
    }
    if (Number.isFinite(savedAt) && Date.now() - savedAt > LIVE_COORDS_MAX_AGE_MS) {
      return null;
    }
    return { lat, lng };
  } catch {
    return null;
  }
}

export function haversineKm(a: Coordinates, b: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const c =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(c), Math.sqrt(1 - c));
}

export function formatDistance(km: number | null, forceMeters?: boolean): string {
  if (km === null || Number.isNaN(km)) return '';
  const inMeters =
    forceMeters !== undefined
      ? forceMeters
      : typeof document !== 'undefined' &&
        document.documentElement.getAttribute('data-distance-unit') === 'meters';
  if (inMeters || km < 1) {
    return `${Math.round(km * 1000).toLocaleString('en-IN')} m`;
  }
  return `${km.toFixed(1)} km`;
}

export function formatINR(amount: number): string {
  const safeAmount = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(safeAmount);
}

export function normalizePayUnit(period?: PayUnit | string | null): PayUnit {
  const raw = String(period || '')
    .trim()
    .toLowerCase();
  if (raw === 'hourly' || raw === 'hour' || raw === 'hr' || raw === 'per_hour') {
    return 'hourly';
  }
  if (raw === 'monthly' || raw === 'month' || raw === 'mo' || raw === 'per_month') {
    return 'monthly';
  }
  if (raw === 'fixed' || raw === 'project' || raw === 'contract' || raw === 'lump_sum') {
    return 'fixed';
  }
  if (raw === 'daily' || raw === 'day' || raw === 'per_day' || raw === 'shift') {
    return 'daily';
  }
  return 'daily';
}

export function formatPayPeriod(period?: PayUnit | string | null): string {
  const raw = String(period || '')
    .trim()
    .toLowerCase();
  if (!raw) return 'Shift';
  switch (normalizePayUnit(raw)) {
    case 'hourly':
      return 'Hourly';
    case 'daily':
      return 'Daily';
    case 'monthly':
      return 'Monthly';
    case 'fixed':
      return 'Fixed';
    default:
      return 'Shift';
  }
}

export function buildWageRange(
  minRaw: number,
  maxRaw: number,
  period: PayUnit | string | null | undefined
): WageRange {
  const normalizedPeriod = normalizePayUnit(period);
  const min = Math.max(50, Math.min(500000, Math.round(Number(minRaw) || 50)));
  const max = Math.max(min, Math.min(500000, Math.round(Number(maxRaw) || min)));
  const periodLabel = formatPayPeriod(normalizedPeriod);
  const label =
    max > min
      ? `${formatINR(min)} – ${formatINR(max)} / ${periodLabel}`
      : `${formatINR(min)} / ${periodLabel}`;
  return { min, max, period: normalizedPeriod, label };
}

export function formatJobWage(
  job: Pick<Job, 'payAmount' | 'payUnit' | 'wage_range'>
): { primary: string; periodLabel: string; full: string } {
  if (job.wage_range && job.wage_range.min > 0) {
    const periodLabel = formatPayPeriod(job.wage_range.period || job.payUnit);
    const primary =
      job.wage_range.max > job.wage_range.min
        ? `${formatINR(job.wage_range.min)} – ${formatINR(job.wage_range.max)}`
        : formatINR(job.wage_range.min);
    const rawLabel = (job.wage_range.label || '').trim();
    const cleanLabel =
      rawLabel && !/\bundefined\b/i.test(rawLabel) ? rawLabel : `${primary} / ${periodLabel}`;
    return {
      primary,
      periodLabel,
      full: cleanLabel,
    };
  }
  const periodLabel = formatPayPeriod(job.payUnit);
  const primary = formatINR(job.payAmount);
  return {
    primary,
    periodLabel,
    full: `${primary} / ${periodLabel}`,
  };
}

export function clipString(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

const OFFLINE_JOBS_KEY = 'rozgarmap_cached_jobs_v1';
const OFFLINE_DRAFTS_KEY = 'rozgarmap_job_drafts_v1';
const SAVED_JOBS_KEY = 'rozgarmap_saved_job_ids_v1';
const WORK_PREFS_KEY = 'rozgarmap_work_prefs_v1';

export function saveCachedJobs(jobs: Job[]) {
  try {
    const serializable = jobs.slice(0, 40).map((j) => ({
      ...j,
      createdAt: undefined,
      updatedAt: undefined,
    }));
    localStorage.setItem(OFFLINE_JOBS_KEY, JSON.stringify(serializable));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCachedJobs(): Job[] {
  try {
    const raw = localStorage.getItem(OFFLINE_JOBS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function clearCachedJobs() {
  try {
    localStorage.removeItem(OFFLINE_JOBS_KEY);
  } catch {
    // Ignore
  }
}

export function saveOfflineJobDraft(draft: JobDraft) {
  try {
    const existing = loadOfflineJobDrafts();
    localStorage.setItem(OFFLINE_DRAFTS_KEY, JSON.stringify([draft, ...existing].slice(0, 10)));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadOfflineJobDrafts(): JobDraft[] {
  try {
    const raw = localStorage.getItem(OFFLINE_DRAFTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function removeOfflineJobDraft(savedAt: string) {
  try {
    const remaining = loadOfflineJobDrafts().filter((d) => d.savedAt !== savedAt);
    localStorage.setItem(OFFLINE_DRAFTS_KEY, JSON.stringify(remaining));
  } catch {
    // Ignore
  }
}

export function loadSavedJobIds(): string[] {
  try {
    const raw = localStorage.getItem(SAVED_JOBS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveSavedJobIds(ids: string[]) {
  try {
    localStorage.setItem(SAVED_JOBS_KEY, JSON.stringify(Array.from(new Set(ids)).slice(0, 60)));
  } catch {
    // Ignore
  }
}

export const DEFAULT_WORK_PREFS: LocalWorkPrefs = {
  defaultRadiusKm: 0,
  defaultCategory: 'all',
  workMode: 'all',
  defaultStartTab: 'explore',
  defaultMapView: 'map',
  showDistanceInMeters: false,
  compactJobCards: false,
};

export function loadWorkPrefs(): LocalWorkPrefs {
  try {
    const raw = localStorage.getItem(WORK_PREFS_KEY);
    if (!raw) return DEFAULT_WORK_PREFS;
    const parsed = JSON.parse(raw) as Partial<LocalWorkPrefs> & { defaultMapView?: string };
    const rawMapView = String(parsed.defaultMapView || '').trim();
    const normalizedMapView =
      rawMapView === 'split' || rawMapView === 'list' || rawMapView === 'map'
        ? rawMapView
        : 'map';
    return {
      defaultRadiusKm: typeof parsed.defaultRadiusKm === 'number' ? parsed.defaultRadiusKm : 0,
      defaultCategory: parsed.defaultCategory || 'all',
      workMode: parsed.workMode || 'all',
      defaultStartTab: parsed.defaultStartTab || 'explore',
      defaultMapView: normalizedMapView,
      showDistanceInMeters: Boolean(parsed.showDistanceInMeters),
      compactJobCards: Boolean(parsed.compactJobCards),
    };
  } catch {
    return DEFAULT_WORK_PREFS;
  }
}

export function saveWorkPrefs(prefs: LocalWorkPrefs) {
  try {
    localStorage.setItem(WORK_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore
  }
}

export function getNativeDirectionsUrl(params: {
  lat: number;
  lng: number;
  label?: string;
  origin?: Coordinates | null;
}): string {
  const lat = Number(params.lat);
  const lng = Number(params.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return '#';

  const dest = `${lat.toFixed(6)},${lng.toFixed(6)}`;
  const originStr =
    params.origin &&
    Number.isFinite(params.origin.lat) &&
    Number.isFinite(params.origin.lng)
      ? `${params.origin.lat.toFixed(6)},${params.origin.lng.toFixed(6)}`
      : '';

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIOS = /iphone|ipad|ipod/i.test(ua);

  if (isIOS) {
    const qs = new URLSearchParams({
      daddr: dest,
      dirflg: 'd',
    });
    if (originStr) qs.set('saddr', originStr);
    if (params.label?.trim()) qs.set('q', params.label.trim().slice(0, 80));
    return `https://maps.apple.com/?${qs.toString()}`;
  }

  const qs = new URLSearchParams({
    api: '1',
    destination: dest,
    travelmode: 'driving',
  });
  if (originStr) qs.set('origin', originStr);
  return `https://www.google.com/maps/dir/?${qs.toString()}`;
}
