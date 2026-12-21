import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  Map as GoogleMap,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  BadgeCheck,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Clock,
  List as ListIcon,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Navigation,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import type { Job, JobCategory } from '../types';
import {
  DEFAULT_CENTER,
  formatDistance,
  formatJobWage,
  getNativeDirectionsUrl,
  haversineKm,
  type Coordinates,
} from '../utils/geo';
import {
  CATEGORY_PIN_STYLES,
  resolveCategoryPinVisual,
  resolveDefaultMapCamera,
  spreadOverlappingPinCoords,
} from '../utils/mapPinStyles';
import { CoMap } from './CoMap';
import { radiusKmToZoom, type SearchAreaFocus } from '../utils/areaSearchAndStep';
import {
  clusterMarkersForViewport,
  createRafThrottle,
  type ViewportBoundsBox,
} from '../utils/mapClustering';

interface JobsMapProps {
  jobs: Job[];
  selectedJobId: string | null;
  onSelectJob: (job: Job) => void;
  userCoords: Coordinates | null;
  isDark: boolean;
  mapId?: string;
  mapsApiKey?: string;
  mapsLanguage?: string;
  hasMapsKey?: boolean;
  isAdmin?: boolean;
  personaMode?: 'worker' | 'employer' | 'admin';
  onOpenPostJob?: () => void;
  locating?: boolean;
  onRequestLocation?: () => void;
  onSwitchToFullMap?: () => void;
  switchLabel?: string;
  onShowList?: () => void;
  onResetFilters?: () => void;
  focusJobTick?: number;
  onPreviewJobChange?: (jobId: string | null) => void;
  searchAreaFocus?: SearchAreaFocus | null;
  areaFocusTick?: number;
  onClearSearchArea?: () => void;
  topPeekMode?: boolean;
  showFloatingGps?: boolean;
  activeRadiusKm?: number;
  highlightCategory?: JobCategory | null;
}

const CATEGORY_ICON_MAP: Record<JobCategory, React.ComponentType<{ className?: string }>> = {
  shops: Store,
  trades: Wrench,
  delivery: Truck,
  cleaning: Sparkles,
  office: Briefcase,
  other: Star,
};

const LEGEND_CATEGORIES: Array<{ id: JobCategory; label: string }> = [
  { id: 'shops', label: 'Shops' },
  { id: 'trades', label: 'Trades' },
  { id: 'delivery', label: 'Delivery' },
  { id: 'cleaning', label: 'Cleaning' },
  { id: 'office', label: 'Office' },
  { id: 'other', label: 'Other' },
];

const JOBS_MAP_LIBRARIES: ('marker' | 'places')[] = ['marker', 'places'];

const MapsApiStatusMonitor: React.FC<{ onFatalError: () => void }> = ({ onFatalError }) => {
  const status = useApiLoadingStatus();

  useEffect(() => {
    if (status === APILoadingStatus.AUTH_FAILURE) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      onFatalError();
    } else if (status === APILoadingStatus.FAILED) {
      onFatalError();
    }
  }, [status, onFatalError]);

  return null;
};

const MapCapabilitiesGuard: React.FC<{
  onReadyChange: (ready: boolean) => void;
  onUnavailable: () => void;
}> = ({ onReadyChange, onUnavailable }) => {
  const map = useMap('jobs-explore-map');
  const readyRef = useRef(false);

  useEffect(() => {
    if (!map) return;
    let active = true;
    let timerId = 0;
    readyRef.current = false;

    const checkCapabilities = () => {
      const caps = typeof map.getMapCapabilities === 'function' ? map.getMapCapabilities() : null;
      const available = Boolean(caps?.isAdvancedMarkersAvailable);
      if (available) {
        readyRef.current = true;
        if (timerId) {
          window.clearTimeout(timerId);
          timerId = 0;
        }
        if (active) onReadyChange(true);
      }
      return available;
    };

    if (!checkCapabilities()) {
      const capListener = map.addListener('mapcapabilities_changed', () => {
        checkCapabilities();
      });
      const tilesListener = map.addListener('tilesloaded', () => {
        if (!readyRef.current && !checkCapabilities() && !timerId) {
          timerId = window.setTimeout(() => {
            if (active && !readyRef.current && !checkCapabilities()) {
              onUnavailable();
            }
          }, 900);
        }
      });
      timerId = window.setTimeout(() => {
        if (active && !readyRef.current && !checkCapabilities()) {
          onUnavailable();
        }
      }, 2600);

      return () => {
        active = false;
        if (timerId) window.clearTimeout(timerId);
        capListener?.remove?.();
        tilesListener?.remove?.();
      };
    }

    return () => {
      active = false;
      if (timerId) window.clearTimeout(timerId);
    };
  }, [map, onReadyChange, onUnavailable]);

  return null;
};

const ViewportBoundsTracker: React.FC<{
  onViewportChange: (snapshot: { zoom: number; bounds: ViewportBoundsBox | null }) => void;
}> = ({ onViewportChange }) => {
  const map = useMap('jobs-explore-map');

  useEffect(() => {
    if (!map) return;
    let timer = 0;

    const emitSnapshot = () => {
      try {
        const z = map.getZoom();
        const b = map.getBounds();
        const ne = b?.getNorthEast();
        const sw = b?.getSouthWest();
        onViewportChange({
          zoom: typeof z === 'number' ? z : 13,
          bounds:
            ne && sw
              ? {
                  south: sw.lat(),
                  west: sw.lng(),
                  north: ne.lat(),
                  east: ne.lng(),
                }
              : null,
        });
      } catch {
        // Ignore transient map state before bounds ready
      }
    };

    const rafEmit = createRafThrottle(emitSnapshot);
    const schedule = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = 0;
        rafEmit();
      }, 140);
    };

    emitSnapshot();
    const idleListener = map.addListener('idle', schedule);
    const zoomListener = map.addListener('zoom_changed', schedule);
    const boundsListener = map.addListener('bounds_changed', schedule);

    return () => {
      if (timer) window.clearTimeout(timer);
      rafEmit.cancel();
      idleListener?.remove?.();
      zoomListener?.remove?.();
      boundsListener?.remove?.();
    };
  }, [map, onViewportChange]);

  return null;
};

const SearchAreaRadiusCircle: React.FC<{
  center: Coordinates | null;
  radiusKm: number;
  tone: 'amber' | 'blue';
}> = ({ center, radiusKm, tone }) => {
  const map = useMap('jobs-explore-map');
  const circleRef = useRef<google.maps.Circle | null>(null);

  useEffect(() => {
    const g = (window as unknown as { google?: typeof google }).google;
    if (!map || !g?.maps?.Circle || !center || radiusKm <= 0) {
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
      return;
    }

    const stroke = tone === 'amber' ? '#D97706' : '#2563EB';
    const fill = tone === 'amber' ? '#F59E0B' : '#3B82F6';
    const radiusMeters = Math.min(radiusKm * 1000, 100000);

    if (!circleRef.current) {
      circleRef.current = new g.maps.Circle({
        map,
        center,
        radius: radiusMeters,
        strokeColor: stroke,
        strokeOpacity: 0.72,
        strokeWeight: 2,
        fillColor: fill,
        fillOpacity: tone === 'amber' ? 0.1 : 0.06,
        clickable: false,
      });
    } else {
      circleRef.current.setCenter(center);
      circleRef.current.setRadius(radiusMeters);
      circleRef.current.setOptions({
        strokeColor: stroke,
        fillColor: fill,
        fillOpacity: tone === 'amber' ? 0.1 : 0.06,
      });
    }

    return () => {
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
    };
  }, [map, center?.lat, center?.lng, radiusKm, tone]);

  return null;
};

const MapCameraController: React.FC<{
  mappedJobs: Job[];
  jobsFingerprint: string;
  panTarget: Coordinates | null;
  panTick: number;
  nearMeTick: number;
  fitAllTick: number;
  userCoords: Coordinates | null;
  searchAreaFocus?: SearchAreaFocus | null;
  areaFocusTick?: number;
  clusterZoomTarget?: { lat: number; lng: number; zoom: number } | null;
  clusterZoomTick?: number;
}> = ({
  mappedJobs,
  jobsFingerprint,
  panTarget,
  panTick,
  nearMeTick,
  fitAllTick,
  userCoords,
  searchAreaFocus = null,
  areaFocusTick = 0,
  clusterZoomTarget = null,
  clusterZoomTick = 0,
}) => {
  const map = useMap('jobs-explore-map');
  const lastFittedRef = useRef<string>('');
  const lastLiveCenteredRef = useRef<string>('');
  const lastAreaKeyRef = useRef<string>('');

  const fitBoundsNow = useCallback(() => {
    if (!map) return;
    if (mappedJobs.length === 0) {
      const fallback = searchAreaFocus
        ? { lat: searchAreaFocus.lat, lng: searchAreaFocus.lng }
        : userCoords || DEFAULT_CENTER;
      map.panTo(fallback);
      map.setZoom(searchAreaFocus || userCoords ? 13 : 12);
      return;
    }
    if (mappedJobs.length === 1 && !searchAreaFocus) {
      map.panTo({ lat: mappedJobs[0].lat, lng: mappedJobs[0].lng });
      map.setZoom(14);
      return;
    }
    const g = (window as unknown as { google?: typeof google }).google;
    if (!g?.maps?.LatLngBounds) return;
    const bounds = new g.maps.LatLngBounds();
    mappedJobs.forEach((j) => bounds.extend({ lat: j.lat, lng: j.lng }));
    if (searchAreaFocus) {
      bounds.extend({ lat: searchAreaFocus.lat, lng: searchAreaFocus.lng });
    } else if (userCoords) {
      const nearestDist = Math.min(
        ...mappedJobs.map((j) => haversineKm(userCoords, { lat: j.lat, lng: j.lng }))
      );
      if (nearestDist <= 150) {
        bounds.extend(userCoords);
      }
    }
    map.fitBounds(bounds, { top: 44, right: 44, bottom: 96, left: 44 });
  }, [map, mappedJobs, userCoords, searchAreaFocus]);

  // Default camera = Searched Area (if active) OR Live Location OR Fit Jobs
  useEffect(() => {
    if (!map) return;
    if (searchAreaFocus) {
      const areaKey = `${searchAreaFocus.lat.toFixed(4)},${searchAreaFocus.lng.toFixed(4)}:${searchAreaFocus.radiusKm || 0}:${areaFocusTick}`;
      if (lastAreaKeyRef.current !== areaKey) {
        lastAreaKeyRef.current = areaKey;
        const r = searchAreaFocus.radiusKm || 0;
        map.panTo({ lat: searchAreaFocus.lat, lng: searchAreaFocus.lng });
        map.setZoom(radiusKmToZoom(r > 0 ? r : 5));
      }
      return;
    }
    lastAreaKeyRef.current = '';
    const plan = resolveDefaultMapCamera({
      userCoords,
      mappedJobs,
      defaultCenter: DEFAULT_CENTER,
    });
    if (plan.mode === 'live_location' && userCoords) {
      const liveKey = `${userCoords.lat.toFixed(4)},${userCoords.lng.toFixed(4)}`;
      if (lastLiveCenteredRef.current !== liveKey) {
        lastLiveCenteredRef.current = liveKey;
        map.panTo(plan.center);
        map.setZoom(plan.zoom);
      }
      return;
    }
    if (lastFittedRef.current === jobsFingerprint) return;
    lastFittedRef.current = jobsFingerprint;
    fitBoundsNow();
  }, [
    map,
    userCoords,
    mappedJobs,
    jobsFingerprint,
    fitBoundsNow,
    searchAreaFocus,
    areaFocusTick,
  ]);

  // Manual Fit All button
  useEffect(() => {
    if (!map || fitAllTick === 0) return;
    fitBoundsNow();
  }, [map, fitAllTick, fitBoundsNow]);

  // Pan directly to focused/next job
  useEffect(() => {
    if (!map || !panTarget || panTick === 0) return;
    map.panTo(panTarget);
    const currentZoom = map.getZoom();
    if (typeof currentZoom === 'number' && currentZoom < 14) {
      map.setZoom(14);
    }
  }, [map, panTarget, panTick]);

  // Pan to Near Me GPS
  useEffect(() => {
    if (!map || nearMeTick === 0 || !userCoords) return;
    map.panTo({ lat: userCoords.lat, lng: userCoords.lng });
    map.setZoom(14);
  }, [map, nearMeTick, userCoords]);

  // Zoom into clicked marker cluster
  useEffect(() => {
    if (!map || clusterZoomTick === 0 || !clusterZoomTarget) return;
    map.panTo({ lat: clusterZoomTarget.lat, lng: clusterZoomTarget.lng });
    map.setZoom(clusterZoomTarget.zoom);
  }, [map, clusterZoomTick, clusterZoomTarget]);

  return null;
};

const JobsMapInner: React.FC<JobsMapProps> = ({
  jobs,
  selectedJobId,
  onSelectJob,
  userCoords,
  isDark,
  mapId,
  mapsApiKey = '',
  mapsLanguage = 'en',
  hasMapsKey = true,
  isAdmin = false,
  personaMode = isAdmin ? 'admin' : 'worker',
  onOpenPostJob,
  locating = false,
  onRequestLocation,
  onSwitchToFullMap,
  switchLabel = 'Full Map',
  onShowList,
  onResetFilters,
  focusJobTick = 0,
  onPreviewJobChange,
  searchAreaFocus = null,
  areaFocusTick = 0,
  onClearSearchArea,
  topPeekMode = false,
  showFloatingGps = true,
  activeRadiusKm = 0,
  highlightCategory = null,
}) => {
  const [nearMeTick, setNearMeTick] = useState(0);
  const [fitAllTick, setFitAllTick] = useState(0);
  const [panTick, setPanTick] = useState(0);
  const [mapsFailed, setMapsFailed] = useState<boolean>(() =>
    Boolean(
      typeof window !== 'undefined' &&
        (window as unknown as { __gmpQuotaExceeded?: boolean }).__gmpQuotaExceeded
    )
  );
  const [advancedMarkersReady, setAdvancedMarkersReady] = useState(false);
  const [mapType, setMapType] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [previewJobId, setPreviewJobId] = useState<string | null>(selectedJobId);
  const [viewportSnapshot, setViewportSnapshot] = useState<{
    zoom: number;
    bounds: ViewportBoundsBox | null;
  }>({ zoom: 13, bounds: null });
  const [clusterZoomTarget, setClusterZoomTarget] = useState<{
    lat: number;
    lng: number;
    zoom: number;
  } | null>(null);
  const [clusterZoomTick, setClusterZoomTick] = useState(0);

  const resolvedKey = mapsApiKey.trim();

  const handleMapUnavailable = useCallback(() => {
    if (resolvedKey) {
      window.dispatchEvent(
        new CustomEvent('gmp-key-failed', { detail: { key: resolvedKey } })
      );
    }
    setMapsFailed(true);
  }, [resolvedKey]);

  useEffect(() => {
    const quotaTripped = Boolean(
      typeof window !== 'undefined' &&
        (window as unknown as { __gmpQuotaExceeded?: boolean }).__gmpQuotaExceeded
    );
    setMapsFailed(quotaTripped);
    setAdvancedMarkersReady(false);
  }, [resolvedKey, mapId]);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsFailed(true);
    const onMapConfigError = () => handleMapUnavailable();
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    window.addEventListener('gmp-map-config-error', onMapConfigError);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
      window.removeEventListener('gmp-map-config-error', onMapConfigError);
    };
  }, [handleMapUnavailable]);

  const mappedJobs = useMemo(
    () => jobs.filter((j) => Number.isFinite(j.lat) && Number.isFinite(j.lng)),
    [jobs]
  );

  const pinPoints = useMemo(() => spreadOverlappingPinCoords(mappedJobs), [mappedJobs]);

  const alwaysIncludeIds = useMemo(() => {
    const ids = new Set<string>();
    if (previewJobId) ids.add(previewJobId);
    if (selectedJobId) ids.add(selectedJobId);
    return ids;
  }, [previewJobId, selectedJobId]);

  const clusteredResult = useMemo(
    () =>
      clusterMarkersForViewport(mappedJobs, {
        zoom: viewportSnapshot.zoom,
        bounds: viewportSnapshot.bounds,
        cellSizePx: 64,
        maxClusterZoom: 15,
        boundsPadRatio: 0.25,
        alwaysIncludeIds,
      }),
    [mappedJobs, viewportSnapshot.zoom, viewportSnapshot.bounds, alwaysIncludeIds]
  );

  const jobsFingerprint = useMemo(
    () =>
      mappedJobs
        .map((j) => `${j.id}:${j.lat.toFixed(3)},${j.lng.toFixed(3)}`)
        .join('|'),
    [mappedJobs]
  );

  const updatePreviewJobId = useCallback(
    (id: string | null) => {
      setPreviewJobId(id);
      onPreviewJobChange?.(id);
    },
    [onPreviewJobChange]
  );

  // Sync external "Locate on Map" card clicks
  useEffect(() => {
    if (!selectedJobId || focusJobTick === 0) return;
    if (mappedJobs.some((j) => j.id === selectedJobId)) {
      setPreviewJobId(selectedJobId);
      setPanTick((n) => n + 1);
    }
  }, [selectedJobId, focusJobTick, mappedJobs]);

  useEffect(() => {
    if (previewJobId && !mappedJobs.some((j) => j.id === previewJobId)) {
      setPreviewJobId(null);
    }
  }, [mappedJobs, previewJobId]);

  const canRenderGoogleMaps = Boolean(hasMapsKey && resolvedKey && !mapsFailed);

  if (!canRenderGoogleMaps) {
    return (
      <CoMap
        jobs={jobs}
        selectedJobId={selectedJobId}
        onSelectJob={onSelectJob}
        userCoords={userCoords}
        isDark={isDark}
        personaMode={personaMode}
        onOpenPostJob={onOpenPostJob}
        locating={locating}
        onRequestLocation={onRequestLocation}
        onSwitchToGoogleMap={onSwitchToFullMap}
        switchLabel={switchLabel}
        onShowList={onShowList}
        onResetFilters={onResetFilters}
        focusJobTick={focusJobTick}
        onPreviewJobChange={onPreviewJobChange}
        searchAreaFocus={searchAreaFocus}
        areaFocusTick={areaFocusTick}
        onClearSearchArea={onClearSearchArea}
        topPeekMode={topPeekMode}
        showFloatingGps={showFloatingGps}
        activeRadiusKm={activeRadiusKm}
        highlightCategory={highlightCategory}
      />
    );
  }

  const initialCamera = searchAreaFocus
    ? {
        center: { lat: searchAreaFocus.lat, lng: searchAreaFocus.lng },
        zoom: radiusKmToZoom(searchAreaFocus.radiusKm && searchAreaFocus.radiusKm > 0 ? searchAreaFocus.radiusKm : 5),
      }
    : resolveDefaultMapCamera({
        userCoords,
        mappedJobs,
        defaultCenter: DEFAULT_CENTER,
      });
  const initialCenter = initialCamera.center;

  const previewIndex = previewJobId ? mappedJobs.findIndex((j) => j.id === previewJobId) : -1;
  const previewJob = previewIndex >= 0 ? mappedJobs[previewIndex] : null;
  const previewPoint = previewJob
    ? pinPoints.find((p) => p.item.id === previewJob.id)
    : undefined;
  const panTarget = previewJob
    ? {
        lat: previewPoint ? previewPoint.displayLat : previewJob.lat,
        lng: previewPoint ? previewPoint.displayLng : previewJob.lng,
      }
    : null;

  const previewWage = previewJob ? formatJobWage(previewJob) : null;
  const anchorForDistance = searchAreaFocus
    ? { lat: searchAreaFocus.lat, lng: searchAreaFocus.lng }
    : userCoords;
  const previewDistance =
    previewJob && anchorForDistance
      ? haversineKm(anchorForDistance, { lat: previewJob.lat, lng: previewJob.lng })
      : null;

  const handleNearMeClick = () => {
    setNearMeTick((n) => n + 1);
    onRequestLocation?.();
  };

  const handleStepJob = (direction: -1 | 1) => {
    if (mappedJobs.length === 0) return;
    const nextIdx =
      previewIndex < 0
        ? direction === 1
          ? 0
          : mappedJobs.length - 1
        : (previewIndex + direction + mappedJobs.length) % mappedJobs.length;
    const target = mappedJobs[nextIdx];
    updatePreviewJobId(target.id);
    setPanTick((n) => n + 1);
  };

  return (
    <div
      className={`isolate flex flex-col w-full h-full overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 ${
        topPeekMode ? 'rounded-3xl' : 'min-h-[420px] rounded-2xl'
      }`}
    >
      {/* Clean Docked Top Map Toolbar (hidden in compact topPeekMode) */}
      {!topPeekMode && (
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 min-w-0">
          <MapIcon className="w-4 h-4 brand-text shrink-0" />
          <span className="font-semibold text-slate-900 dark:text-white whitespace-nowrap">
            {personaMode === 'employer'
              ? 'My Shop & Job Map'
              : personaMode === 'admin'
              ? 'Operations Map'
              : 'Job Map'}
          </span>
          <span aria-hidden="true" className="text-slate-400">
            ·
          </span>
          <span className="font-mono tabular-nums text-[11px] truncate">
            {mappedJobs.length} {mappedJobs.length === 1 ? 'pin' : 'pins'}
            {activeRadiusKm > 0 ? ` · ${activeRadiusKm} km range` : searchAreaFocus ? '' : userCoords ? ' · Live Location' : ''}
          </span>
          {searchAreaFocus && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-[11px] font-semibold max-w-[180px]">
              <MapPin className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="truncate">{searchAreaFocus.label}</span>
              {onClearSearchArea && (
                <button
                  type="button"
                  onClick={onClearSearchArea}
                  aria-label="Clear searched area"
                  className="ml-0.5 p-0.5 rounded hover:bg-amber-200/70 dark:hover:bg-amber-900"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              )}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
          {/* Street / Satellite Switch */}
          <div
            role="group"
            aria-label="Map view style"
            className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700"
          >
            <button
              type="button"
              onClick={() => setMapType('roadmap')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                mapType === 'roadmap'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Street
            </button>
            <button
              type="button"
              onClick={() => setMapType('hybrid')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                mapType === 'hybrid'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Satellite
            </button>
          </div>

          <button
            type="button"
            onClick={() => setFitAllTick((n) => n + 1)}
            title="Show all job pins on screen"
            className="min-h-[34px] px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Maximize2 className="w-3.5 h-3.5 brand-text shrink-0" />
            <span>Fit All</span>
          </button>

          {onShowList && (
            <button
              type="button"
              onClick={onShowList}
              className="min-h-[34px] px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ListIcon className="w-3.5 h-3.5 shrink-0" />
              <span>Cards</span>
            </button>
          )}

          {onSwitchToFullMap && (
            <button
              type="button"
              onClick={onSwitchToFullMap}
              className="min-h-[34px] px-2.5 py-1 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <MapIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{switchLabel}</span>
            </button>
          )}
        </div>
      </div>
      )}

      {/* Compact Work-Style Pin Legend Bar (hidden in compact topPeekMode) */}
      {!topPeekMode && (
      <div className="px-3.5 py-1.5 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/80 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          {LEGEND_CATEGORIES.map((item) => {
            const cfg = CATEGORY_PIN_STYLES[item.id];
            const Icon = CATEGORY_ICON_MAP[item.id];
            return (
              <span key={item.id} className="inline-flex items-center gap-1 font-medium whitespace-nowrap">
                <span
                  className="w-4 h-4 inline-flex items-center justify-center text-white shrink-0"
                  style={{
                    backgroundColor: isDark ? cfg.accentDarkHex : cfg.accentHex,
                    borderRadius: cfg.borderRadius === '9999px' ? '9999px' : '5px',
                  }}
                >
                  <Icon className="w-2.5 h-2.5" />
                </span>
                <span>{item.label}</span>
              </span>
            );
          })}
        </div>
        <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          Escrow Ring
        </span>
      </div>
      )}

      {/* Google Maps SDK Canvas */}
      <div className="isolate z-0 relative flex-1 min-h-0 overflow-hidden bg-slate-100 dark:bg-slate-900">
        <APIProvider
          key={resolvedKey}
          apiKey={resolvedKey}
          language={mapsLanguage === 'hinglish' ? 'en' : mapsLanguage || 'en'}
          region="IN"
          libraries={JOBS_MAP_LIBRARIES}
        >
          <MapsApiStatusMonitor onFatalError={handleMapUnavailable} />
          <GoogleMap
            id="jobs-explore-map"
            mapId={mapId || 'DEMO_MAP_ID'}
            defaultCenter={initialCenter}
            defaultZoom={initialCamera.zoom}
            mapTypeId={mapType}
            gestureHandling="greedy"
            disableDefaultUI={false}
            streetViewControl={false}
            mapTypeControl={false}
            fullscreenControl={false}
            colorScheme={isDark ? 'DARK' : 'LIGHT'}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
            className={topPeekMode ? 'w-full h-full' : 'w-full h-full min-h-[360px]'}
          >
            <MapCapabilitiesGuard
              onReadyChange={setAdvancedMarkersReady}
              onUnavailable={handleMapUnavailable}
            />
            <ViewportBoundsTracker onViewportChange={setViewportSnapshot} />
            <MapCameraController
              mappedJobs={mappedJobs}
              jobsFingerprint={jobsFingerprint}
              panTarget={panTarget}
              panTick={panTick}
              nearMeTick={nearMeTick}
              fitAllTick={fitAllTick}
              userCoords={userCoords}
              searchAreaFocus={searchAreaFocus}
              areaFocusTick={areaFocusTick}
              clusterZoomTarget={clusterZoomTarget}
              clusterZoomTick={clusterZoomTick}
            />
            <SearchAreaRadiusCircle
              center={
                searchAreaFocus
                  ? { lat: searchAreaFocus.lat, lng: searchAreaFocus.lng }
                  : userCoords
              }
              radiusKm={
                activeRadiusKm > 0
                  ? activeRadiusKm
                  : searchAreaFocus?.radiusKm && searchAreaFocus.radiusKm > 0
                  ? searchAreaFocus.radiusKm
                  : 0
              }
              tone={searchAreaFocus ? 'amber' : 'blue'}
            />

            {advancedMarkersReady && searchAreaFocus && (
              <AdvancedMarker
                position={{ lat: searchAreaFocus.lat, lng: searchAreaFocus.lng }}
                title={`Searched Area: ${searchAreaFocus.label}`}
                zIndex={620}
              >
                <div className="flex flex-col items-center pointer-events-none select-none">
                  <div className="px-2.5 py-1 rounded-full bg-amber-600 text-white text-[10px] font-extrabold shadow-lg border-2 border-white flex items-center gap-1 whitespace-nowrap">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span>{searchAreaFocus.label.split(',')[0]}</span>
                  </div>
                  <div className="relative flex items-center justify-center mt-0.5">
                    <span
                      className="absolute w-12 h-12 rounded-full bg-amber-500/20 border-2 border-dashed border-amber-600/70"
                      aria-hidden="true"
                    />
                    <span className="relative w-3.5 h-3.5 rounded-full bg-amber-600 border-2 border-white shadow-md" />
                  </div>
                </div>
              </AdvancedMarker>
            )}

            {advancedMarkersReady && userCoords && (
              <AdvancedMarker position={userCoords} title="Your live location" zIndex={600}>
                <div className="relative flex items-center justify-center">
                  <span
                    className="absolute w-9 h-9 rounded-full bg-blue-500/25 animate-ping"
                    aria-hidden="true"
                  />
                  <span
                    className="absolute w-7 h-7 rounded-full bg-blue-500/20 border border-blue-400/40"
                    aria-hidden="true"
                  />
                  <span className="relative w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow-md" />
                </div>
              </AdvancedMarker>
            )}

            {advancedMarkersReady &&
              clusteredResult.clusters.map((cluster) => {
                const styleCfg =
                  CATEGORY_PIN_STYLES[cluster.dominantCategory] || CATEGORY_PIN_STYLES.other;
                const accent = isDark ? styleCfg.accentDarkHex : styleCfg.accentHex;
                const sizePx = cluster.count >= 50 ? 46 : cluster.count >= 15 ? 42 : 36;
                return (
                  <AdvancedMarker
                    key={cluster.id}
                    position={{ lat: cluster.lat, lng: cluster.lng }}
                    title={`${cluster.count} jobs in this area — click to zoom in`}
                    zIndex={460}
                    onClick={() => {
                      setClusterZoomTarget({
                        lat: cluster.lat,
                        lng: cluster.lng,
                        zoom: Math.min(17, Math.max(Math.round(viewportSnapshot.zoom) + 2, 15)),
                      });
                      setClusterZoomTick((n) => n + 1);
                    }}
                  >
                    <button
                      type="button"
                      aria-label={`${cluster.count} jobs in this area. Click to zoom in.`}
                      style={{
                        width: sizePx,
                        height: sizePx,
                        border: `3px solid ${accent}`,
                      }}
                      className="relative rounded-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono text-xs font-extrabold shadow-lg flex items-center justify-center cursor-pointer transition-transform hover:scale-110"
                    >
                      <span>{cluster.count > 99 ? '99+' : cluster.count}</span>
                      {cluster.verifiedCount > 0 && (
                        <span
                          className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 border border-white"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </AdvancedMarker>
                );
              })}

            {advancedMarkersReady &&
              clusteredResult.singles.map(({ item: job, displayLat, displayLng }) => {
              const isSelected = job.id === previewJobId || job.id === selectedJobId;
              const isEscrow = job.escrowStatus === 'funded';
              const customCat =
                job.customCategory ||
                (typeof job.extra?.customCategory === 'string' ? job.extra.customCategory : '');
              const visual = resolveCategoryPinVisual({
                category: job.category,
                customCategory: customCat,
                isDark,
                isSelected,
                isEscrowFunded: isEscrow,
              });
              const CategoryIcon = CATEGORY_ICON_MAP[visual.category] || Store;
              const wage = formatJobWage(job);
              const matchesHighlight = !highlightCategory || job.category === highlightCategory;
              return (
                <AdvancedMarker
                  key={job.id}
                  position={{ lat: displayLat, lng: displayLng }}
                  title={`${job.title} — ${job.shopName} (${wage.full})`}
                  zIndex={isSelected ? 550 : matchesHighlight && highlightCategory ? 320 : job.employerVerified ? 150 : 30}
                  onClick={() => {
                    updatePreviewJobId(job.id);
                    setPanTick((n) => n + 1);
                  }}
                >
                  <div
                    className="flex flex-col items-center cursor-pointer transition-all duration-150 hover:scale-105"
                    style={{
                      transform: isSelected ? 'scale(1.12)' : matchesHighlight && highlightCategory ? 'scale(1.06)' : 'scale(1)',
                      opacity: matchesHighlight || isSelected ? 1 : 0.72,
                    }}
                  >
                    <div
                      className="flex items-center gap-1.5 pl-1 pr-2.5 py-1 whitespace-nowrap"
                      style={{
                        borderRadius: visual.borderRadius,
                        border: `2px solid ${visual.borderColor}`,
                        background: visual.backgroundCss,
                        color: visual.textColor,
                        boxShadow: visual.boxShadow,
                      }}
                    >
                      <span
                        className="w-5 h-5 flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: visual.iconBg,
                          color: visual.iconFg,
                          borderRadius:
                            visual.borderRadius === '9999px' ? '9999px' : '6px',
                        }}
                      >
                        <CategoryIcon className="w-3 h-3" />
                      </span>
                      <span className="flex flex-col items-start leading-none">
                        <span
                          className="text-[9px] font-bold tracking-wider uppercase flex items-center gap-1"
                          style={{ color: visual.subtextColor }}
                        >
                          <span>{visual.tagLabel}</span>
                          {job.employerVerified && <span>✓</span>}
                          {isEscrow && (
                            <span
                              className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500"
                              aria-hidden="true"
                            />
                          )}
                        </span>
                        <span className="font-mono text-[11px] font-extrabold tabular-nums mt-0.5">
                          {wage.primary}
                        </span>
                      </span>
                    </div>
                    <div
                      className="w-2.5 h-2.5 rotate-45 -mt-1.5"
                      style={{
                        backgroundColor: visual.stemColor,
                        borderRight: '1.5px solid #ffffff',
                        borderBottom: '1.5px solid #ffffff',
                      }}
                    />
                  </div>
                </AdvancedMarker>
              );
            })}
          </GoogleMap>
        </APIProvider>

        {/* Floating Live GPS Button (hidden immediately when top map collapses/scrolls under sheet) */}
        {(!topPeekMode || showFloatingGps) && (
          <button
            type="button"
            onClick={handleNearMeClick}
            disabled={locating}
            aria-label={userCoords ? 'Live GPS Active — Center map on my location' : 'Live GPS — Center on my live location'}
            title="Live GPS — Center on my live location"
            className={`absolute ${
              topPeekMode ? 'bottom-7 right-3 rounded-full px-3.5' : 'top-3 right-3 rounded-xl px-3'
            } z-20 min-w-[42px] min-h-[42px] border shadow-lg inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-colors duration-200 active:scale-95 ${
              userCoords
                ? 'bg-emerald-600 text-white border-emerald-400/70 hover:bg-emerald-700'
                : 'bg-white/[0.97] dark:bg-slate-900/[0.97] text-slate-900 dark:text-white border-slate-200 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-slate-800'
            }`}
          >
            {locating ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <LocateFixed className="w-4 h-4 shrink-0" />
            )}
            <span className={topPeekMode ? 'inline' : 'hidden sm:inline'}>
              {locating ? 'Locating...' : userCoords ? 'Live GPS' : 'Live GPS'}
            </span>
          </button>
        )}

        {/* Empty State Overlay (hidden in compact topPeekMode) */}
        {!topPeekMode && mappedJobs.length === 0 && (
          <div className="absolute inset-x-4 bottom-4 sm:inset-x-auto sm:left-4 sm:w-[340px] z-20 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/[0.97] dark:bg-slate-900/[0.97] shadow-xl p-4 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {personaMode === 'employer'
                    ? 'No own shop pins yet'
                    : 'No jobs shown on map'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {personaMode === 'employer'
                    ? 'Other shops are kept hidden for privacy. Post your first job to pin your own shop here.'
                    : 'Try widening your distance radius or clearing filters to explore nearby shifts.'}
                </p>
              </div>
            </div>
            {personaMode === 'employer' && onOpenPostJob ? (
              <button
                type="button"
                onClick={onOpenPostJob}
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 shadow-sm"
              >
                Post Your Shop Pin
              </button>
            ) : onResetFilters ? (
              <button
                type="button"
                onClick={onResetFilters}
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Filters
              </button>
            ) : null}
          </div>
        )}

        {/* Quick Job Stepper Bar (hidden in compact topPeekMode) */}
        {!topPeekMode && mappedJobs.length > 0 && !previewJob && (
          <div className="absolute bottom-4 left-3 right-16 sm:left-4 sm:right-auto z-20 flex items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/[0.97] dark:bg-slate-900/[0.97] shadow-xl px-3.5 py-2.5">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
              Browse {mappedJobs.length} {mappedJobs.length === 1 ? 'job' : 'jobs'} on map
            </span>
            <div className="flex items-center gap-1 ml-auto">
              <button
                type="button"
                onClick={() => handleStepJob(-1)}
                aria-label="Previous job on map"
                className="min-w-[34px] min-h-[34px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleStepJob(1)}
                className="brand-btn min-h-[34px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>Next Job</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Bottom Interactive Job Preview Card with Prev/Next */}
        {previewJob && previewWage && (
          <div className="absolute bottom-3 sm:bottom-4 left-3 right-3 sm:left-4 sm:right-auto sm:w-[390px] z-20 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/[0.97] dark:bg-slate-900/[0.97] shadow-xl p-3 sm:p-4 space-y-2 sm:space-y-2.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleStepJob(-1)}
                  disabled={mappedJobs.length <= 1}
                  aria-label="Previous job"
                  className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-mono tabular-nums text-[11px] font-semibold text-slate-600 dark:text-slate-300 px-1">
                  {previewIndex + 1} / {mappedJobs.length}
                </span>
                <button
                  type="button"
                  onClick={() => handleStepJob(1)}
                  disabled={mappedJobs.length <= 1}
                  aria-label="Next job"
                  className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => updatePreviewJobId(null)}
                aria-label="Close job preview"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="min-w-0">
              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                  {previewJob.shopName}
                </span>
                {previewJob.employerVerified && (
                  <BadgeCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                )}
                {previewDistance !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatDistance(previewDistance)}
                    </span>
                  </>
                )}
              </div>
              <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white leading-snug mt-0.5">
                {previewJob.title}
              </h4>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
              <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                {previewWage.primary}{' '}
                <span className="font-normal text-slate-500">/ {previewWage.periodLabel}</span>
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                <ShieldCheck className="w-3.5 h-3.5" />
                {previewJob.escrowStatus === 'funded' ? 'Escrow Funded' : 'Direct Pay'}
              </span>
            </div>

            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3 h-3 shrink-0" />
                {previewJob.address || previewJob.city}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3 shrink-0" />
                {previewJob.shiftTime}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <a
                href={getNativeDirectionsUrl({
                  lat: previewJob.lat,
                  lng: previewJob.lng,
                  label: previewJob.shopName || previewJob.title,
                  origin: userCoords,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Navigation className="w-3.5 h-3.5 brand-text shrink-0" />
                Directions
              </a>
              <button
                type="button"
                onClick={() => onSelectJob(previewJob)}
                className="brand-btn w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap"
              >
                {personaMode === 'employer'
                  ? 'Manage Job'
                  : personaMode === 'admin'
                  ? 'Inspect Job'
                  : 'View & Apply'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const JobsMap = React.memo(JobsMapInner);
