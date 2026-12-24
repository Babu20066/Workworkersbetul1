import type { JobCategory } from '../types';
import { spreadOverlappingPinCoords, type PinDisplayPoint } from './mapPinStyles';

export interface ViewportBoundsBox {
  south: number;
  west: number;
  north: number;
  east: number;
}

export interface ClusterableItem {
  id: string;
  lat: number;
  lng: number;
  category?: JobCategory;
  employerVerified?: boolean;
}

export interface MarkerCluster<T extends ClusterableItem> {
  id: string;
  lat: number;
  lng: number;
  count: number;
  items: T[];
  dominantCategory: JobCategory;
  verifiedCount: number;
}

export interface ViewportClusterResult<T extends ClusterableItem> {
  singles: Array<PinDisplayPoint<T>>;
  clusters: Array<MarkerCluster<T>>;
}

export interface RafThrottledFn<TArgs extends unknown[]> {
  (...args: TArgs): void;
  cancel: () => void;
}

/**
 * Wraps a callback so repeated bursts (pan, zoom, scroll, hover) execute at most
 * once per animation frame, keeping the latest arguments.
 */
export function createRafThrottle<TArgs extends unknown[]>(
  fn: (...args: TArgs) => void,
  schedule: (cb: () => void) => number = (cb) =>
    typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function'
      ? window.requestAnimationFrame(cb)
      : (setTimeout(cb, 16) as unknown as number),
  cancelSchedule: (handle: number) => void = (handle) => {
    if (typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(handle);
    } else {
      clearTimeout(handle);
    }
  }
): RafThrottledFn<TArgs> {
  let handle: number | null = null;
  let lastArgs: TArgs | null = null;

  const throttled = ((...args: TArgs) => {
    lastArgs = args;
    if (handle !== null) return;
    handle = schedule(() => {
      handle = null;
      const argsToUse = lastArgs;
      lastArgs = null;
      if (argsToUse) {
        fn(...argsToUse);
      }
    });
  }) as RafThrottledFn<TArgs>;

  throttled.cancel = () => {
    if (handle !== null) {
      cancelSchedule(handle);
      handle = null;
    }
    lastArgs = null;
  };

  return throttled;
}

function latToWorldY(lat: number): number {
  const clamped = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const sin = Math.sin((clamped * Math.PI) / 180);
  return 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI);
}

function lngToWorldX(lng: number): number {
  return (lng + 180) / 360;
}

function isInsideBounds(
  lat: number,
  lng: number,
  bounds: ViewportBoundsBox,
  padRatio: number
): boolean {
  const latSpan = Math.max(0.002, bounds.north - bounds.south);
  const lngSpan = Math.max(0.002, bounds.east - bounds.west);
  const padLat = latSpan * padRatio;
  const padLng = lngSpan * padRatio;
  return (
    lat >= bounds.south - padLat &&
    lat <= bounds.north + padLat &&
    lng >= bounds.west - padLng &&
    lng <= bounds.east + padLng
  );
}

/**
 * Fast O(N) Web-Mercator grid marker clustering scoped to the active viewport.
 * At high zoom (>= maxClusterZoom), pins render individually with radial de-overlap.
 */
export function clusterMarkersForViewport<T extends ClusterableItem>(
  items: T[],
  options: {
    zoom: number;
    bounds?: ViewportBoundsBox | null;
    cellSizePx?: number;
    maxClusterZoom?: number;
    boundsPadRatio?: number;
    alwaysIncludeIds?: ReadonlySet<string>;
  }
): ViewportClusterResult<T> {
  if (!Array.isArray(items) || items.length === 0) {
    return { singles: [], clusters: [] };
  }

  const zoom = Number.isFinite(options.zoom) ? Math.max(1, Math.min(20, options.zoom)) : 13;
  const cellSizePx = options.cellSizePx ?? 68;
  const maxClusterZoom = options.maxClusterZoom ?? 15;
  const boundsPadRatio = options.boundsPadRatio ?? 0.15;
  const bounds = options.bounds || null;
  const alwaysInclude = options.alwaysIncludeIds;

  const visibleItems = bounds
    ? items.filter(
        (item) =>
          (alwaysInclude && alwaysInclude.has(item.id)) ||
          isInsideBounds(item.lat, item.lng, bounds, boundsPadRatio)
      )
    : items;

  if (visibleItems.length === 0) {
    return { singles: [], clusters: [] };
  }

  if (zoom >= maxClusterZoom || visibleItems.length <= 2) {
    return {
      singles: spreadOverlappingPinCoords(visibleItems),
      clusters: [],
    };
  }

  const worldSizePx = 256 * Math.pow(2, zoom);
  const cellGroups = new Map<string, number[]>();
  const pinnedSingles: T[] = [];
  const clustersAcc: Array<{
    items: T[];
    pxSum: number;
    pySum: number;
    gx: number;
    gy: number;
  }> = [];

  const radiusSq = cellSizePx * cellSizePx;

  for (const item of visibleItems) {
    if (alwaysInclude && alwaysInclude.has(item.id)) {
      pinnedSingles.push(item);
      continue;
    }
    const px = lngToWorldX(item.lng) * worldSizePx;
    const py = latToWorldY(item.lat) * worldSizePx;
    const gx = Math.floor(px / cellSizePx);
    const gy = Math.floor(py / cellSizePx);

    let matchedIdx = -1;
    let bestDistSq = radiusSq;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const candidates = cellGroups.get(`${gx + dx}:${gy + dy}`);
        if (!candidates) continue;
        for (const cIdx of candidates) {
          const c = clustersAcc[cIdx];
          const cx = c.pxSum / c.items.length;
          const cy = c.pySum / c.items.length;
          const distSq = (px - cx) * (px - cx) + (py - cy) * (py - cy);
          if (distSq <= bestDistSq) {
            bestDistSq = distSq;
            matchedIdx = cIdx;
          }
        }
      }
    }

    if (matchedIdx >= 0) {
      const c = clustersAcc[matchedIdx];
      c.items.push(item);
      c.pxSum += px;
      c.pySum += py;
    } else {
      const newIdx = clustersAcc.length;
      clustersAcc.push({ items: [item], pxSum: px, pySum: py, gx, gy });
      const key = `${gx}:${gy}`;
      const existingList = cellGroups.get(key);
      if (existingList) {
        existingList.push(newIdx);
      } else {
        cellGroups.set(key, [newIdx]);
      }
    }
  }

  const unclusteredItems: T[] = [...pinnedSingles];
  const clusters: Array<MarkerCluster<T>> = [];

  for (const group of clustersAcc) {
    const bucket = group.items;
    if (bucket.length === 1) {
      unclusteredItems.push(bucket[0]);
      continue;
    }

    let latSum = 0;
    let lngSum = 0;
    let verifiedCount = 0;
    const catCounts = new Map<JobCategory, number>();
    let dominantCategory: JobCategory = 'other';
    let maxCatCount = 0;

    for (const item of bucket) {
      latSum += item.lat;
      lngSum += item.lng;
      if (item.employerVerified) verifiedCount += 1;
      const cat: JobCategory = item.category || 'other';
      const nextCount = (catCounts.get(cat) || 0) + 1;
      catCounts.set(cat, nextCount);
      if (nextCount > maxCatCount) {
        maxCatCount = nextCount;
        dominantCategory = cat;
      }
    }

    const avgLat = Number((latSum / bucket.length).toFixed(6));
    const avgLng = Number((lngSum / bucket.length).toFixed(6));
    clusters.push({
      id: `cl_${Math.round(zoom)}_${group.gx}:${group.gy}_${bucket.length}`,
      lat: avgLat,
      lng: avgLng,
      count: bucket.length,
      items: bucket,
      dominantCategory,
      verifiedCount,
    });
  }

  return {
    singles: spreadOverlappingPinCoords(unclusteredItems),
    clusters,
  };
}
