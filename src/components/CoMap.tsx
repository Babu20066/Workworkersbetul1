import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  BadgeCheck,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  List as ListIcon,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Minus,
  Navigation,
  Plus,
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
  CATEGORY_ICON_SVG_PATHS,
  CATEGORY_PIN_STYLES,
  resolveCategoryPinVisual,
  resolveDefaultMapCamera,
} from '../utils/mapPinStyles';
import { radiusKmToZoom, type SearchAreaFocus } from '../utils/areaSearchAndStep';
import {
  clusterMarkersForViewport,
  createRafThrottle,
  type MarkerCluster,
  type ViewportBoundsBox,
} from '../utils/mapClustering';

export type CoMapStyle = 'street' | 'satellite' | 'clean';

interface CoMapProps {
  jobs: Job[];
  selectedJobId: string | null;
  onSelectJob: (job: Job) => void;
  userCoords: Coordinates | null;
  isDark: boolean;
  personaMode?: 'worker' | 'employer' | 'admin';
  onOpenPostJob?: () => void;
  locating?: boolean;
  onRequestLocation?: () => void;
  onSwitchToGoogleMap?: () => void;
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

function getTileConfig(style: CoMapStyle, isDark: boolean) {
  if (style === 'satellite') {
    return {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics',
      maxZoom: 18,
    };
  }
  if (style === 'clean') {
    return isDark
      ? {
          url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
          attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
          maxZoom: 19,
        }
      : {
          url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
          attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
          maxZoom: 19,
        };
  }
  return {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  };
}

const COMAP_CATEGORY_ICON_MAP: Record<
  JobCategory,
  React.ComponentType<{ className?: string }>
> = {
  shops: Store,
  trades: Wrench,
  delivery: Truck,
  cleaning: Sparkles,
  office: Briefcase,
  other: Star,
};

const COMAP_LEGEND_CATEGORIES: Array<{ id: JobCategory; label: string }> = [
  { id: 'shops', label: 'Shops' },
  { id: 'trades', label: 'Trades' },
  { id: 'delivery', label: 'Delivery' },
  { id: 'cleaning', label: 'Cleaning' },
  { id: 'office', label: 'Office' },
  { id: 'other', label: 'Other' },
];

function createCategorySvgNode(category: JobCategory, color: string): SVGSVGElement {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '12');
  svg.setAttribute('height', '12');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', color);
  svg.setAttribute('stroke-width', '2.2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const paths = CATEGORY_ICON_SVG_PATHS[category] || CATEGORY_ICON_SVG_PATHS.other;
  for (const d of paths) {
    const pathEl = document.createElementNS(svgNS, 'path');
    pathEl.setAttribute('d', d);
    svg.appendChild(pathEl);
  }
  return svg;
}

function createWageMarkerIcon(params: {
  labelText: string;
  category: JobCategory;
  customCategory?: string;
  isDark: boolean;
  isSelected: boolean;
  isEscrowFunded: boolean;
  isVerifiedEmployer: boolean;
  isDimmed?: boolean;
  isGroupHighlighted?: boolean;
}) {
  const visual = resolveCategoryPinVisual({
    category: params.category,
    customCategory: params.customCategory,
    isDark: params.isDark,
    isSelected: params.isSelected,
    isEscrowFunded: params.isEscrowFunded,
  });

  const el = document.createElement('div');
  el.style.display = 'inline-flex';
  el.style.flexDirection = 'column';
  el.style.alignItems = 'center';
  el.style.justifyContent = 'center';
  el.style.transform = params.isSelected
    ? 'translate(-50%, -100%) scale(1.12)'
    : params.isGroupHighlighted
    ? 'translate(-50%, -100%) scale(1.06)'
    : 'translate(-50%, -100%) scale(1)';
  el.style.opacity = params.isDimmed ? '0.68' : '1';
  // Avoid continuous CSS transition churn across dozens of markers during zoom/pan
  el.style.willChange = params.isSelected ? 'transform' : 'auto';

  const card = document.createElement('div');
  card.style.display = 'inline-flex';
  card.style.alignItems = 'center';
  card.style.gap = '6px';
  card.style.padding = params.isSelected ? '4px 10px 4px 5px' : '3px 9px 3px 4px';
  card.style.whiteSpace = 'nowrap';
  card.style.borderRadius = visual.borderRadius;
  card.style.border = `2px solid ${visual.borderColor}`;
  card.style.background = visual.backgroundCss;
  card.style.color = visual.textColor;
  card.style.boxShadow = visual.boxShadow;

  const iconChip = document.createElement('span');
  iconChip.style.width = '20px';
  iconChip.style.height = '20px';
  iconChip.style.display = 'inline-flex';
  iconChip.style.alignItems = 'center';
  iconChip.style.justifyContent = 'center';
  iconChip.style.flexShrink = '0';
  iconChip.style.backgroundColor = visual.iconBg;
  iconChip.style.borderRadius = visual.borderRadius === '9999px' ? '9999px' : '6px';
  iconChip.appendChild(createCategorySvgNode(visual.category, visual.iconFg));

  const textCol = document.createElement('span');
  textCol.style.display = 'inline-flex';
  textCol.style.flexDirection = 'column';
  textCol.style.alignItems = 'flex-start';
  textCol.style.lineHeight = '1';

  const tagRow = document.createElement('span');
  tagRow.style.display = 'inline-flex';
  tagRow.style.alignItems = 'center';
  tagRow.style.gap = '3px';
  tagRow.style.fontFamily = 'ui-sans-serif, system-ui, -apple-system, sans-serif';
  tagRow.style.fontSize = '9px';
  tagRow.style.fontWeight = '700';
  tagRow.style.letterSpacing = '0.05em';
  tagRow.style.color = visual.subtextColor;

  const tagText = document.createElement('span');
  tagText.textContent = params.isVerifiedEmployer ? `${visual.tagLabel} ✓` : visual.tagLabel;
  tagRow.appendChild(tagText);

  if (params.isEscrowFunded) {
    const escrowDot = document.createElement('span');
    escrowDot.style.width = '6px';
    escrowDot.style.height = '6px';
    escrowDot.style.borderRadius = '9999px';
    escrowDot.style.backgroundColor = '#10B981';
    escrowDot.style.display = 'inline-block';
    tagRow.appendChild(escrowDot);
  }

  const priceRow = document.createElement('span');
  priceRow.textContent = params.labelText;
  priceRow.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace';
  priceRow.style.fontSize = params.isSelected ? '12px' : '11px';
  priceRow.style.fontWeight = '800';
  priceRow.style.marginTop = '2px';
  priceRow.style.fontVariantNumeric = 'tabular-nums';

  textCol.appendChild(tagRow);
  textCol.appendChild(priceRow);

  card.appendChild(iconChip);
  card.appendChild(textCol);

  const stem = document.createElement('span');
  stem.style.width = '9px';
  stem.style.height = '9px';
  stem.style.marginTop = '-4px';
  stem.style.transform = 'rotate(45deg)';
  stem.style.backgroundColor = visual.stemColor;
  stem.style.borderRight = '1.5px solid #ffffff';
  stem.style.borderBottom = '1.5px solid #ffffff';

  el.appendChild(card);
  el.appendChild(stem);

  return L.divIcon({
    html: el,
    className: 'rozgarmap-comap-pin',
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function createClusterMarkerIcon(params: {
  count: number;
  dominantCategory: JobCategory;
  verifiedCount: number;
  isDark: boolean;
}) {
  const styleCfg = CATEGORY_PIN_STYLES[params.dominantCategory] || CATEGORY_PIN_STYLES.other;
  const accent = params.isDark ? styleCfg.accentDarkHex : styleCfg.accentHex;
  const size = params.count >= 50 ? 46 : params.count >= 15 ? 42 : 36;

  const wrap = document.createElement('button');
  wrap.type = 'button';
  wrap.setAttribute('aria-label', `${params.count} jobs in this area. Click to zoom in.`);
  wrap.style.width = `${size}px`;
  wrap.style.height = `${size}px`;
  wrap.style.borderRadius = '9999px';
  wrap.style.display = 'inline-flex';
  wrap.style.flexDirection = 'column';
  wrap.style.alignItems = 'center';
  wrap.style.justifyContent = 'center';
  wrap.style.background = params.isDark ? '#0f172a' : '#ffffff';
  wrap.style.color = params.isDark ? '#f8fafc' : '#0f172a';
  wrap.style.border = `3px solid ${accent}`;
  wrap.style.boxShadow = params.isDark
    ? '0 6px 18px rgba(0,0,0,0.48), 0 0 0 4px rgba(148,163,184,0.16)'
    : '0 6px 16px rgba(15,23,42,0.20), 0 0 0 4px rgba(15,23,42,0.06)';
  wrap.style.cursor = 'pointer';
  wrap.style.transform = 'translate(-50%, -50%)';
  wrap.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace';
  wrap.style.fontSize = params.count >= 50 ? '13px' : '12px';
  wrap.style.fontWeight = '900';
  wrap.style.lineHeight = '1';
  wrap.style.padding = '0';

  const countSpan = document.createElement('span');
  countSpan.textContent = params.count > 99 ? '99+' : String(params.count);
  wrap.appendChild(countSpan);

  if (params.verifiedCount > 0) {
    const dot = document.createElement('span');
    dot.style.width = '6px';
    dot.style.height = '6px';
    dot.style.borderRadius = '9999px';
    dot.style.backgroundColor = '#10B981';
    dot.style.position = 'absolute';
    dot.style.top = '-2px';
    dot.style.right = '-2px';
    dot.style.border = '1.5px solid #ffffff';
    wrap.appendChild(dot);
  }

  return L.divIcon({
    html: wrap,
    className: 'rozgarmap-comap-cluster',
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function createUserLocationIcon() {
  const dot = document.createElement('div');
  dot.style.width = '16px';
  dot.style.height = '16px';
  dot.style.borderRadius = '9999px';
  dot.style.backgroundColor = '#2563eb';
  dot.style.border = '3px solid #ffffff';
  dot.style.boxShadow = '0 0 0 5px rgba(37, 99, 235, 0.25)';

  return L.divIcon({
    html: dot,
    className: 'rozgarmap-comap-user',
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

function createSearchAreaIcon(label: string) {
  const shortLabel = label.split(',')[0].trim().slice(0, 22) || 'Searched Area';
  const wrap = document.createElement('div');
  wrap.style.display = 'inline-flex';
  wrap.style.flexDirection = 'column';
  wrap.style.alignItems = 'center';
  wrap.style.transform = 'translate(-50%, -100%)';

  const pill = document.createElement('div');
  pill.style.display = 'inline-flex';
  pill.style.alignItems = 'center';
  pill.style.gap = '4px';
  pill.style.padding = '3px 9px';
  pill.style.borderRadius = '9999px';
  pill.style.backgroundColor = '#D97706';
  pill.style.color = '#FFFFFF';
  pill.style.border = '2px solid #FFFFFF';
  pill.style.boxShadow = '0 6px 14px rgba(180, 83, 9, 0.42)';
  pill.style.fontFamily = 'ui-sans-serif, system-ui, -apple-system, sans-serif';
  pill.style.fontSize = '10px';
  pill.style.fontWeight = '800';
  pill.style.whiteSpace = 'nowrap';
  pill.textContent = `Area: ${shortLabel}`;

  const dot = document.createElement('span');
  dot.style.width = '12px';
  dot.style.height = '12px';
  dot.style.borderRadius = '9999px';
  dot.style.marginTop = '3px';
  dot.style.backgroundColor = '#D97706';
  dot.style.border = '2.5px solid #FFFFFF';
  dot.style.boxShadow = '0 0 0 4px rgba(217, 119, 6, 0.28)';

  wrap.appendChild(pill);
  wrap.appendChild(dot);

  return L.divIcon({
    html: wrap,
    className: 'rozgarmap-comap-area-focus',
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

const CoMapInner: React.FC<CoMapProps> = ({
  jobs,
  selectedJobId,
  onSelectJob,
  userCoords,
  isDark,
  personaMode = 'worker',
  onOpenPostJob,
  locating = false,
  onRequestLocation,
  onSwitchToGoogleMap,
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
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const clustersLayerRef = useRef<L.LayerGroup | null>(null);
  const overlayLayerRef = useRef<L.LayerGroup | null>(null);
  const jobMarkersMapRef = useRef<
    Map<string, { marker: L.Marker; visualKey: string; lat: number; lng: number }>
  >(new Map());
  const clusterMarkersMapRef = useRef<
    Map<string, { marker: L.Marker; visualKey: string; cluster: MarkerCluster<Job> }>
  >(new Map());
  const updatePreviewJobIdRef = useRef<(id: string | null) => void>(() => {});
  const pendingNearMeRef = useRef(false);
  const lastFittedKeyRef = useRef<string>('');
  const lastLiveCenteredRef = useRef<string>('');
  const lastAreaKeyRef = useRef<string>('');
  const lastOverlayKeyRef = useRef<string>('');

  const [mapStyle, setMapStyle] = useState<CoMapStyle>('street');
  const [previewJobId, setPreviewJobId] = useState<string | null>(selectedJobId);
  const [viewportSnapshot, setViewportSnapshot] = useState<{
    zoom: number;
    bounds: ViewportBoundsBox | null;
  }>({ zoom: 13, bounds: null });

  const mappedJobs = useMemo(
    () => jobs.filter((j) => Number.isFinite(j.lat) && Number.isFinite(j.lng)),
    [jobs]
  );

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
        cellSizePx: 68,
        maxClusterZoom: 15,
        boundsPadRatio: 0.15,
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

  const isMapAlive = useCallback((m: L.Map | null): m is L.Map => {
    if (!m) return false;
    const internal = m as unknown as {
      _loaded?: boolean;
      _mapPane?: HTMLElement;
      _container?: HTMLElement;
    };
    return Boolean(
      internal._loaded &&
        internal._mapPane &&
        internal._container &&
        document.body.contains(internal._container)
    );
  }, []);

  const updatePreviewJobId = useCallback(
    (id: string | null) => {
      setPreviewJobId(id);
      onPreviewJobChange?.(id);
    },
    [onPreviewJobChange]
  );
  updatePreviewJobIdRef.current = updatePreviewJobId;

  // Sync external focus request (e.g. clicking "Locate on Map" from a job card)
  useEffect(() => {
    if (!selectedJobId) return;
    const match = mappedJobs.find((j) => j.id === selectedJobId);
    if (!match) return;
    if (focusJobTick > 0) {
      setPreviewJobId(match.id);
      const map = mapRef.current;
      if (isMapAlive(map)) {
        map.stop();
        map.setView([match.lat, match.lng], Math.max(map.getZoom(), 14), { animate: false });
      }
    }
  }, [selectedJobId, focusJobTick, mappedJobs, isMapAlive]);

  // Clear preview if current previewed job is filtered out
  useEffect(() => {
    if (previewJobId && !mappedJobs.some((j) => j.id === previewJobId)) {
      setPreviewJobId(null);
    }
  }, [mappedJobs, previewJobId]);

  const previewIndex = useMemo(
    () => (previewJobId ? mappedJobs.findIndex((j) => j.id === previewJobId) : -1),
    [mappedJobs, previewJobId]
  );

  const previewJob = previewIndex >= 0 ? mappedJobs[previewIndex] : null;
  const hasPreviewJobRef = useRef(false);
  hasPreviewJobRef.current = Boolean(previewJob);

  const fitAllPins = useCallback(
    (animate = false) => {
      const map = mapRef.current;
      if (!isMapAlive(map)) return;
      map.stop();

      const points: [number, number][] = mappedJobs.map((j) => [j.lat, j.lng]);
      if (searchAreaFocus && points.length === 0) {
        const r = searchAreaFocus.radiusKm || activeRadiusKm || 5;
        map.setView([searchAreaFocus.lat, searchAreaFocus.lng], radiusKmToZoom(r), { animate });
        return;
      }
      if (userCoords && points.length === 0) {
        map.setView([userCoords.lat, userCoords.lng], 13, { animate });
        return;
      }

      if (points.length === 0) {
        map.setView([DEFAULT_CENTER.lat, DEFAULT_CENTER.lng], 12, { animate });
        return;
      }

      if (points.length === 1 && !searchAreaFocus) {
        map.setView(points[0], 14, { animate });
        return;
      }

      const bounds = L.latLngBounds(points);
      if (searchAreaFocus) {
        bounds.extend([searchAreaFocus.lat, searchAreaFocus.lng]);
      } else if (userCoords) {
        // Include user GPS if within reasonable regional distance (<= 150 km)
        const nearestDist = Math.min(
          ...mappedJobs.map((j) => haversineKm(userCoords, { lat: j.lat, lng: j.lng }))
        );
        if (nearestDist <= 150) {
          bounds.extend([userCoords.lat, userCoords.lng]);
        }
      }
      map.fitBounds(bounds, {
        paddingTopLeft: [42, 42],
        paddingBottomRight: [42, hasPreviewJobRef.current ? 180 : 60],
        maxZoom: 15,
        animate,
      });
    },
    [mappedJobs, userCoords, searchAreaFocus, activeRadiusKm, isMapAlive]
  );

  // Initialize Leaflet instance once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let alive = true;

    const initialPlan = searchAreaFocus
      ? {
          center: { lat: searchAreaFocus.lat, lng: searchAreaFocus.lng },
          zoom: radiusKmToZoom(
            searchAreaFocus.radiusKm && searchAreaFocus.radiusKm > 0
              ? searchAreaFocus.radiusKm
              : activeRadiusKm > 0
              ? activeRadiusKm
              : 5
          ),
        }
      : resolveDefaultMapCamera({
          userCoords,
          mappedJobs,
          defaultCenter: DEFAULT_CENTER,
        });
    const map = L.map(containerRef.current, {
      center: [initialPlan.center.lat, initialPlan.center.lng],
      zoom: initialPlan.zoom,
      preferCanvas: true,
      zoomControl: false,
      zoomAnimation: true,
      fadeAnimation: true,
      markerZoomAnimation: true,
      attributionControl: true,
    });

    const tileCfg = getTileConfig(mapStyle, isDark);
    const baseLayer = L.tileLayer(tileCfg.url, {
      maxZoom: tileCfg.maxZoom,
      attribution: tileCfg.attribution,
    }).addTo(map);

    const overlayGroup = L.layerGroup().addTo(map);
    const clustersGroup = L.layerGroup().addTo(map);
    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    tileLayerRef.current = baseLayer;
    overlayLayerRef.current = overlayGroup;
    clustersLayerRef.current = clustersGroup;
    markersLayerRef.current = layerGroup;

    let vpTimer = 0;
    const syncViewport = () => {
      if (!alive || !isMapAlive(map)) return;
      try {
        const b = map.getBounds();
        setViewportSnapshot({
          zoom: map.getZoom(),
          bounds: {
            south: b.getSouth(),
            west: b.getWest(),
            north: b.getNorth(),
            east: b.getEast(),
          },
        });
      } catch {
        // Ignore transient bounds before first paint
      }
    };
    const rafSyncViewport = createRafThrottle(syncViewport);
    const scheduleViewportUpdate = () => {
      if (vpTimer) window.clearTimeout(vpTimer);
      vpTimer = window.setTimeout(() => {
        vpTimer = 0;
        rafSyncViewport();
      }, 320);
    };
    syncViewport();
    map.on('moveend zoomend', scheduleViewportUpdate);

    let lastW = 0;
    let lastH = 0;
    let roTimer = 0;
    let roRaf = 0;

    const safeInvalidate = () => {
      const node = containerRef.current;
      if (!alive || !node || !isMapAlive(map)) return;
      const w = node.clientWidth;
      const h = node.clientHeight;
      if (w <= 0 || h <= 0 || (w === lastW && h === lastH)) return;
      lastW = w;
      lastH = h;
      try {
        map.invalidateSize({ animate: false });
        scheduleViewportUpdate();
      } catch {
        // Ignore transient layout measurements during unmount
      }
    };

    const scheduleInvalidate = () => {
      if (roTimer) window.clearTimeout(roTimer);
      roTimer = window.setTimeout(() => {
        roTimer = 0;
        if (roRaf) window.cancelAnimationFrame(roRaf);
        roRaf = window.requestAnimationFrame(() => {
          roRaf = 0;
          safeInvalidate();
        });
      }, 120);
    };

    const timer = window.setTimeout(safeInvalidate, 140);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      ro = new ResizeObserver(scheduleInvalidate);
      ro.observe(containerRef.current);
    }

    return () => {
      alive = false;
      window.clearTimeout(timer);
      if (vpTimer) window.clearTimeout(vpTimer);
      rafSyncViewport.cancel();
      if (roTimer) window.clearTimeout(roTimer);
      if (roRaf) window.cancelAnimationFrame(roRaf);
      ro?.disconnect();
      try {
        map.stop();
        map.off();
        (map as unknown as { _onZoomTransitionEnd?: () => void })._onZoomTransitionEnd = () => {};
        map.remove();
      } catch {
        // Ignore cleanup errors if DOM node already detached
      }
      mapRef.current = null;
      tileLayerRef.current = null;
      overlayLayerRef.current = null;
      clustersLayerRef.current = null;
      markersLayerRef.current = null;
      jobMarkersMapRef.current.clear();
      clusterMarkersMapRef.current.clear();
      lastFittedKeyRef.current = '';
      lastOverlayKeyRef.current = '';
    };
  }, []);

  // Swap tile layer smoothly when user switches Street / Satellite / Clean or Dark Mode
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapAlive(map)) return;
    if (tileLayerRef.current) {
      try {
        map.removeLayer(tileLayerRef.current);
      } catch {
        // Ignore if already removed
      }
    }
    const cfg = getTileConfig(mapStyle, isDark);
    const nextLayer = L.tileLayer(cfg.url, {
      maxZoom: cfg.maxZoom,
      attribution: cfg.attribution,
    });
    nextLayer.addTo(map);
    nextLayer.bringToBack();
    tileLayerRef.current = nextLayer;
  }, [mapStyle, isDark, isMapAlive]);

  // Default view = Searched Area (highest) -> Live Location -> auto-fit job markers
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapAlive(map)) return;
    if (searchAreaFocus) {
      const areaKey = `${searchAreaFocus.lat.toFixed(4)},${searchAreaFocus.lng.toFixed(4)}:${searchAreaFocus.radiusKm || 0}:${areaFocusTick}`;
      if (lastAreaKeyRef.current !== areaKey) {
        lastAreaKeyRef.current = areaKey;
        const r = searchAreaFocus.radiusKm || activeRadiusKm || 5;
        map.stop();
        map.setView([searchAreaFocus.lat, searchAreaFocus.lng], radiusKmToZoom(r), { animate: false });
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
        map.stop();
        map.setView([plan.center.lat, plan.center.lng], plan.zoom, { animate: false });
      }
      return;
    }
    if (lastFittedKeyRef.current === jobsFingerprint) return;
    lastFittedKeyRef.current = jobsFingerprint;
    const t = window.setTimeout(() => {
      fitAllPins(false);
    }, 140);
    return () => window.clearTimeout(t);
  }, [userCoords, mappedJobs, jobsFingerprint, fitAllPins, isMapAlive, searchAreaFocus, areaFocusTick]);

  // Render overlays (searched area / user location / radius ring) only when changed
  useEffect(() => {
    const overlayLayer = overlayLayerRef.current;
    if (!overlayLayer || !isMapAlive(mapRef.current)) return;

    const effectiveRingKm =
      activeRadiusKm > 0
        ? activeRadiusKm
        : searchAreaFocus?.radiusKm && searchAreaFocus.radiusKm > 0
        ? searchAreaFocus.radiusKm
        : 0;

    const overlayKey = [
      searchAreaFocus
        ? `${searchAreaFocus.lat.toFixed(4)},${searchAreaFocus.lng.toFixed(4)}:${searchAreaFocus.label}`
        : '',
      userCoords ? `${userCoords.lat.toFixed(4)},${userCoords.lng.toFixed(4)}` : '',
      effectiveRingKm,
    ].join('|');

    if (lastOverlayKeyRef.current === overlayKey) return;
    lastOverlayKeyRef.current = overlayKey;

    overlayLayer.clearLayers();

    if (searchAreaFocus) {
      if (effectiveRingKm > 0) {
        L.circle([searchAreaFocus.lat, searchAreaFocus.lng], {
          radius: Math.min(effectiveRingKm * 1000, 100000),
          color: '#D97706',
          weight: 2,
          dashArray: '6 5',
          fillColor: '#F59E0B',
          fillOpacity: 0.1,
          interactive: false,
        }).addTo(overlayLayer);
      }

      L.marker([searchAreaFocus.lat, searchAreaFocus.lng], {
        icon: createSearchAreaIcon(searchAreaFocus.label),
        interactive: false,
        zIndexOffset: 750,
      }).addTo(overlayLayer);
    }

    if (userCoords) {
      if (!searchAreaFocus && effectiveRingKm > 0) {
        L.circle([userCoords.lat, userCoords.lng], {
          radius: Math.min(effectiveRingKm * 1000, 100000),
          color: '#2563EB',
          weight: 2,
          dashArray: '6 5',
          fillColor: '#3B82F6',
          fillOpacity: 0.06,
          interactive: false,
        }).addTo(overlayLayer);
      }
      L.marker([userCoords.lat, userCoords.lng], {
        icon: createUserLocationIcon(),
        interactive: false,
        zIndexOffset: 700,
      }).addTo(overlayLayer);
    }
  }, [userCoords, searchAreaFocus, activeRadiusKm, isMapAlive]);

  // Incrementally sync cluster markers and unclustered single job pins
  useEffect(() => {
    const layer = markersLayerRef.current;
    const clustersLayer = clustersLayerRef.current;
    if (!layer || !clustersLayer || !isMapAlive(mapRef.current)) return;

    const existingClusters = clusterMarkersMapRef.current;
    const seenClusterIds = new Set<string>();
    for (const cluster of clusteredResult.clusters) {
      seenClusterIds.add(cluster.id);
      const visualKey = [
        cluster.count,
        cluster.dominantCategory,
        cluster.verifiedCount,
        isDark ? '1' : '0',
      ].join('|');
      const cached = existingClusters.get(cluster.id);
      if (cached) {
        cached.cluster = cluster;
        if (cached.visualKey !== visualKey) {
          cached.marker.setIcon(
            createClusterMarkerIcon({
              count: cluster.count,
              dominantCategory: cluster.dominantCategory,
              verifiedCount: cluster.verifiedCount,
              isDark,
            })
          );
          cached.visualKey = visualKey;
        }
        continue;
      }

      const entryRef = { cluster };
      const clusterMarker = L.marker([cluster.lat, cluster.lng], {
        icon: createClusterMarkerIcon({
          count: cluster.count,
          dominantCategory: cluster.dominantCategory,
          verifiedCount: cluster.verifiedCount,
          isDark,
        }),
        zIndexOffset: 520,
      });
      clusterMarker.on('click', () => {
        const m = mapRef.current;
        if (!isMapAlive(m)) return;
        const pts = entryRef.cluster.items.map((j) => [j.lat, j.lng] as [number, number]);
        if (pts.length > 1) {
          const b = L.latLngBounds(pts);
          m.fitBounds(b, {
            padding: [48, 48],
            maxZoom: Math.min(17, Math.max(m.getZoom() + 2, 15)),
            animate: true,
          });
        } else {
          m.setView([entryRef.cluster.lat, entryRef.cluster.lng], Math.min(17, m.getZoom() + 2), {
            animate: true,
          });
        }
      });
      clusterMarker.addTo(clustersLayer);
      existingClusters.set(cluster.id, {
        marker: clusterMarker,
        visualKey,
        get cluster() {
          return entryRef.cluster;
        },
        set cluster(next: MarkerCluster<Job>) {
          entryRef.cluster = next;
        },
      });
    }
    for (const [id, entry] of existingClusters.entries()) {
      if (!seenClusterIds.has(id)) {
        clustersLayer.removeLayer(entry.marker);
        existingClusters.delete(id);
      }
    }

    const existing = jobMarkersMapRef.current;
    const seenIds = new Set<string>();

    for (const { item: job, displayLat, displayLng } of clusteredResult.singles) {
      seenIds.add(job.id);
      const wage = formatJobWage(job);
      const isSelected = job.id === previewJobId || job.id === selectedJobId;
      const customCat =
        job.customCategory ||
        (typeof job.extra?.customCategory === 'string' ? job.extra.customCategory : '');
      const matchesHighlight = !highlightCategory || job.category === highlightCategory;
      const isDimmed = Boolean(highlightCategory && !matchesHighlight && !isSelected);
      const isGroupHighlighted = Boolean(highlightCategory && matchesHighlight && !isSelected);
      const isEscrowFunded = job.escrowStatus === 'funded';
      const isVerifiedEmployer = Boolean(job.employerVerified);
      const zIndexOffset = isSelected
        ? 650
        : isGroupHighlighted
        ? 420
        : isVerifiedEmployer
        ? 280
        : 100;

      const visualKey = [
        wage.primary,
        job.category,
        customCat,
        isDark ? '1' : '0',
        isSelected ? '1' : '0',
        isEscrowFunded ? '1' : '0',
        isVerifiedEmployer ? '1' : '0',
        isDimmed ? '1' : '0',
        isGroupHighlighted ? '1' : '0',
      ].join('|');

      const cached = existing.get(job.id);
      if (cached) {
        if (cached.lat !== displayLat || cached.lng !== displayLng) {
          cached.marker.setLatLng([displayLat, displayLng]);
          cached.lat = displayLat;
          cached.lng = displayLng;
        }
        if (cached.visualKey !== visualKey) {
          cached.marker.setIcon(
            createWageMarkerIcon({
              labelText: wage.primary,
              category: job.category,
              customCategory: customCat,
              isDark,
              isSelected,
              isEscrowFunded,
              isVerifiedEmployer,
              isDimmed,
              isGroupHighlighted,
            })
          );
          cached.marker.setZIndexOffset(zIndexOffset);
          cached.visualKey = visualKey;
        }
        continue;
      }

      const marker = L.marker([displayLat, displayLng], {
        icon: createWageMarkerIcon({
          labelText: wage.primary,
          category: job.category,
          customCategory: customCat,
          isDark,
          isSelected,
          isEscrowFunded,
          isVerifiedEmployer,
          isDimmed,
          isGroupHighlighted,
        }),
        zIndexOffset,
      });
      marker.on('click', () => {
        updatePreviewJobIdRef.current(job.id);
        const pos = marker.getLatLng();
        if (isMapAlive(mapRef.current)) {
          mapRef.current.panTo(pos, { animate: true, duration: 0.25 });
        }
      });
      marker.addTo(layer);
      existing.set(job.id, { marker, visualKey, lat: displayLat, lng: displayLng });
    }

    for (const [id, entry] of existing.entries()) {
      if (!seenIds.has(id)) {
        layer.removeLayer(entry.marker);
        existing.delete(id);
      }
    }
  }, [clusteredResult, previewJobId, selectedJobId, highlightCategory, isDark, isMapAlive]);

  useEffect(() => {
    if (!userCoords || !pendingNearMeRef.current) return;
    pendingNearMeRef.current = false;
    if (isMapAlive(mapRef.current)) {
      mapRef.current.stop();
      mapRef.current.setView([userCoords.lat, userCoords.lng], 14, { animate: false });
    }
  }, [userCoords, isMapAlive]);

  const handleNearMeClick = useCallback(() => {
    pendingNearMeRef.current = true;
    onRequestLocation?.();
    if (userCoords && isMapAlive(mapRef.current)) {
      pendingNearMeRef.current = false;
      mapRef.current.stop();
      mapRef.current.setView([userCoords.lat, userCoords.lng], 14, { animate: true });
    }
  }, [onRequestLocation, userCoords, isMapAlive]);

  const handleStepJob = useCallback(
    (direction: -1 | 1) => {
      if (mappedJobs.length === 0) return;
      const nextIdx =
        previewIndex < 0
          ? direction === 1
            ? 0
            : mappedJobs.length - 1
          : (previewIndex + direction + mappedJobs.length) % mappedJobs.length;
      const target = mappedJobs[nextIdx];
      updatePreviewJobId(target.id);
      if (isMapAlive(mapRef.current)) {
        mapRef.current.stop();
        mapRef.current.setView([target.lat, target.lng], Math.max(mapRef.current.getZoom(), 14), {
          animate: true,
        });
      }
    },
    [mappedJobs, previewIndex, updatePreviewJobId, isMapAlive]
  );

  const previewWage = previewJob ? formatJobWage(previewJob) : null;
  const anchorForDistance = searchAreaFocus
    ? { lat: searchAreaFocus.lat, lng: searchAreaFocus.lng }
    : userCoords;
  const previewDistance =
    previewJob && anchorForDistance
      ? haversineKm(anchorForDistance, { lat: previewJob.lat, lng: previewJob.lng })
      : null;

  return (
    <div
      className={`isolate flex flex-col w-full h-full overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 ${
        topPeekMode ? 'rounded-3xl' : 'rounded-2xl'
      }`}
    >
      {/* Top Map Toolbar — Clear Style Switcher + Fit All + View Toggle */}
      {!topPeekMode && (
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 min-w-0">
          <Compass className="w-4 h-4 brand-text shrink-0" />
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
          {/* Map Style Segmented Control */}
          <div
            role="group"
            aria-label="Map layer style"
            className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700"
          >
            {(
              [
                { id: 'street', label: 'Street' },
                { id: 'satellite', label: 'Satellite' },
                { id: 'clean', label: 'Clean' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMapStyle(opt.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  mapStyle === opt.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => fitAllPins(true)}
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

          {onSwitchToGoogleMap && (
            <button
              type="button"
              onClick={onSwitchToGoogleMap}
              className="min-h-[34px] px-2.5 py-1 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <MapIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{switchLabel}</span>
            </button>
          )}
        </div>
      </div>
      )}

      {/* Compact Work-Style Pin Legend Bar */}
      {!topPeekMode && (
      <div className="px-3.5 py-1.5 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/80 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          {COMAP_LEGEND_CATEGORIES.map((item) => {
            const cfg = CATEGORY_PIN_STYLES[item.id];
            const Icon = COMAP_CATEGORY_ICON_MAP[item.id];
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

      {/* Isolated Map Canvas */}
      <div className="isolate z-0 relative flex-1 min-h-0 overflow-hidden bg-slate-100 dark:bg-slate-950">
        <div
          ref={containerRef}
          className={`w-full h-full z-0 ${
            isDark && mapStyle === 'street' ? 'brightness-90 contrast-105' : ''
          }`}
          aria-label="Interactive local job map"
        />

        {/* Right-Side Clean Touch Controls Stack */}
        {(!topPeekMode || showFloatingGps) && (
        <div
          className={`absolute ${
            topPeekMode ? 'bottom-7 right-3' : 'top-3 right-3'
          } z-[400] flex flex-col items-end gap-2`}
        >
          <button
            type="button"
            onClick={handleNearMeClick}
            disabled={locating}
            aria-label="Live GPS — Center on my live location"
            title="Live GPS — Center on my live location"
            className={`min-w-[42px] min-h-[42px] border shadow-lg inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-colors active:scale-95 ${
              topPeekMode ? 'rounded-full px-3.5' : 'rounded-xl px-3'
            } ${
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
              {locating ? 'Locating...' : 'Live GPS'}
            </span>
          </button>

          {!topPeekMode && (
          <div className="flex flex-col rounded-xl border border-slate-200 dark:border-slate-700 bg-white/[0.97] dark:bg-slate-900/[0.97] shadow-lg overflow-hidden">
            <button
              type="button"
              onClick={() => {
                if (isMapAlive(mapRef.current)) {
                  mapRef.current.zoomIn(1, { animate: true });
                }
              }}
              aria-label="Zoom in"
              title="Zoom in"
              className="w-10 h-10 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border-b border-slate-200 dark:border-slate-700"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (isMapAlive(mapRef.current)) {
                  mapRef.current.zoomOut(1, { animate: true });
                }
              }}
              aria-label="Zoom out"
              title="Zoom out"
              className="w-10 h-10 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Minus className="w-4 h-4" />
            </button>
          </div>
          )}
        </div>
        )}

        {/* Empty State Overlay when no jobs match */}
        {!topPeekMode && mappedJobs.length === 0 && (
          <div className="absolute inset-x-4 bottom-4 sm:inset-x-auto sm:left-4 sm:w-[340px] z-[400] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/[0.97] dark:bg-slate-900/[0.97] shadow-xl p-4 space-y-2.5">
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
                    : 'Try widening your distance filter or resetting active filters to see nearby jobs.'}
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

        {/* Quick Job Stepper Bar (when jobs exist but no pin preview is open yet) */}
        {!topPeekMode && mappedJobs.length > 0 && !previewJob && (
          <div className="absolute bottom-4 left-3 right-3 sm:left-4 sm:right-auto z-[400] flex items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/[0.97] dark:bg-slate-900/[0.97] shadow-xl px-3.5 py-2.5">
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

        {/* Bottom Interactive Job Preview Card with Prev / Next Navigation */}
        {previewJob && previewWage && (
          <div className="absolute bottom-3 sm:bottom-4 left-3 right-3 sm:left-4 sm:right-auto sm:w-[390px] z-[400] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/[0.97] dark:bg-slate-900/[0.97] shadow-xl p-3 sm:p-4 space-y-2 sm:space-y-2.5">
            {/* Stepper Header */}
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

export const CoMap = React.memo(CoMapInner);
