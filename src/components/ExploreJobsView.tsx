import React, { startTransition, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Bookmark,
  Briefcase,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  Crosshair,
  Flame,
  FolderKanban,
  History,
  LayoutGrid,
  List,
  Loader2,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Minimize2,
  Navigation,
  Search,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  SplitSquareHorizontal,
  Star,
  Store,
  Truck,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  ASSETS,
  type Job,
  type JobCategory,
  type LocalWorkPrefs,
  type NetworkIdentity,
  type PayUnit,
  type PublicProfile,
} from '../types';
import {
  formatDistance,
  formatJobWage,
  getNativeDirectionsUrl,
  type Coordinates,
} from '../utils/geo';
import {
  buildJobSharePayload,
  computeJobMatch,
} from '../utils/marketplaceTrust';
import {
  buildLocalAreaDirectory,
  extractLocalAreaSuggestions,
  filterAndSortJobsForArea,
  resolveAreaAnchorFromQuery,
  stepNextJobOnMap,
  type SearchAreaFocus,
} from '../utils/areaSearchAndStep';
import { JobsMap } from './JobsMap';
import { MovablePostJobFab } from './MovablePostJobFab';
import { AnimeEmptyStateCard } from './AnimeMascotCompanion';
import { CATEGORY_PIN_STYLES } from '../utils/mapPinStyles';
import { createRafThrottle } from '../utils/mapClustering';
import {
  ExploreCardsSkeleton,
  ExploreListSkeleton,
} from './ViewSkeleton';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { buildJobCategoryGroups, normalizeJobCategory, type JobCategoryGroup } from '../utils/jobGroups';
import {
  TOP_MAP_HALF_PCT,
  TOP_MAP_MAX_PCT,
  deriveTopMapStage,
  isFloatingGpsVisible,
  resolveTopMapPctHeightPx,
  scrubTopMapPct,
  settleTopMapPct,
  shouldAutoCloseTopMapOnScroll,
} from '../utils/topMapSheet';

type ExploreViewMode = 'cards' | 'list' | 'split' | 'map';

const VIEW_MODE_STORAGE_KEY = 'rm_explore_view_mode_v3';
const RECENT_SEARCHES_KEY = 'rm_explore_recent_searches_v1';

function getInitialViewMode(): ExploreViewMode {
  try {
    const saved = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    if (saved === 'cards' || saved === 'list' || saved === 'split' || saved === 'map') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'cards';
}

const AREA_RADIUS_OPTIONS = [
  { km: 3, label: '3 km' },
  { km: 5, label: '5 km' },
  { km: 10, label: '10 km' },
  { km: 25, label: '25 km' },
  { km: 50, label: '50 km' },
  { km: 0, label: 'All Area' },
] as const;

const GROUP_ICON_MAP: Record<JobCategory, React.ComponentType<{ className?: string }>> = {
  shops: Store,
  trades: Wrench,
  delivery: Truck,
  cleaning: Sparkles,
  office: Briefcase,
  other: Star,
};

const GooglePlacesAreaSuggestions: React.FC<{
  query: string;
  languageCode: string;
  onSelectPlace: (area: SearchAreaFocus) => void;
}> = React.memo(({ query, languageCode, onSelectPlace }) => {
  const [placesLib, setPlacesLib] = useState<google.maps.PlacesLibrary | null>(null);
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [fetchingPlaceId, setFetchingPlaceId] = useState<string | null>(null);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (placesLib) return;
    let active = true;
    const g = (window as unknown as { google?: typeof google }).google;
    if (!g?.maps?.importLibrary) return;
    void g.maps
      .importLibrary('places')
      .then((lib) => {
        if (active) setPlacesLib(lib as google.maps.PlacesLibrary);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [placesLib, query]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!placesLib || trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setSuggestions([]);
      setIsLoading(false);
      return;
    }
    const lang = languageCode === 'hinglish' ? 'en' : languageCode || 'en';
    const requestKey = `${trimmed}::${lang}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;
      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }
      setIsLoading(true);
      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        language: lang,
        region: 'IN',
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res?.suggestions || []);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          const errMsg = err instanceof Error ? err.message : String(err);
          if (
            errMsg.includes('429') ||
            errMsg.includes('RESOURCE_EXHAUSTED') ||
            errMsg.includes('OVER_QUERY_LIMIT')
          ) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
        });
    }, 320);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (!completed && lastFetchedKeyRef.current === requestKey) {
        lastFetchedKeyRef.current = null;
      }
    };
  }, [placesLib, query, languageCode]);

  const handlePickPlace = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      const pred = suggestion.placePrediction;
      if (!placesLib || !pred) return;
      setFetchingPlaceId(pred.placeId || pred.text.text);
      try {
        const place = pred.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'addressComponents'],
        });
        const loc = place.location;
        if (loc) {
          const rawLat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
          const rawLng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
          const locality =
            place.addressComponents?.find(
              (c) =>
                c.types.includes('sublocality_level_1') ||
                c.types.includes('locality') ||
                c.types.includes('administrative_area_level_2')
            )?.longText || '';
          const city =
            place.addressComponents?.find((c) => c.types.includes('locality'))?.longText || '';
          const label =
            locality && city && locality !== city
              ? `${locality}, ${city}`
              : place.displayName || locality || city || pred.text.text;
          onSelectPlace({
            label: String(label).slice(0, 64),
            lat: Number(rawLat.toFixed(6)),
            lng: Number(rawLng.toFixed(6)),
            radiusKm: 5,
            source: 'places',
          });
          sessionTokenRef.current = null;
          setSuggestions([]);
        }
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : String(err);
        if (
          errMsg.includes('429') ||
          errMsg.includes('RESOURCE_EXHAUSTED') ||
          errMsg.includes('OVER_QUERY_LIMIT')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      } finally {
        setFetchingPlaceId(null);
      }
    },
    [placesLib, onSelectPlace]
  );

  if (query.trim().length < 2) return null;
  if (!isLoading && suggestions.length === 0) return null;

  return (
    <div className="border-t border-slate-100 dark:border-slate-800 pt-1.5 mt-1">
      <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
        <span>Map Places</span>
        {isLoading && <Loader2 className="w-3 h-3 animate-spin text-indigo-500" />}
      </div>
      {suggestions.slice(0, 4).map((suggestion) => {
        const pred = suggestion.placePrediction;
        if (!pred) return null;
        const pid = pred.placeId || pred.text.text;
        return (
          <button
            key={pid}
            type="button"
            disabled={fetchingPlaceId !== null}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => void handlePickPlace(suggestion)}
            className="w-full text-left px-3 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-slate-800 flex items-start gap-2 transition-colors"
          >
            {fetchingPlaceId === pid ? (
              <Loader2 className="w-3.5 h-3.5 text-indigo-600 animate-spin shrink-0 mt-0.5" />
            ) : (
              <MapPin className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
            )}
            <span className="line-clamp-2">{pred.text.text}</span>
          </button>
        );
      })}
    </div>
  );
});

interface ExploreJobsViewProps {
  jobs: Job[];
  loading: boolean;
  userCoords: Coordinates | null;
  isDark: boolean;
  appliedJobIds: Set<string>;
  savedJobIds: Set<string>;
  workPrefs: LocalWorkPrefs;
  currentProfile?: PublicProfile | null;
  t: {
    heroHeading: string;
    heroSubheading: string;
    postJob: string;
    useMyLocation: string;
    searchPlaceholder: string;
    allCategories: string;
    catShops: string;
    catTrades: string;
    catDelivery: string;
    catCleaning: string;
    catOffice: string;
    verifiedOnly: string;
    anyDistance: string;
    viewSplit: string;
    viewList: string;
    viewMap: string;
    escrowFunded: string;
    escrowUnfunded: string;
    loadSampleJobs: string;
    noJobsTitle: string;
    noJobsDesc: string;
    acceptJob: string;
    applied: string;
    installApp: string;
    workersNeeded: string;
  };
  onRequestLocation: () => void;
  onSelectJob: (job: Job) => void;
  onToggleSaveJob: (jobId: string) => void;
  onOpenPostJob: () => void;
  onSeedSamples: () => Promise<void>;
  canSeed: boolean;
  mapId?: string;
  mapsApiKey?: string;
  mapsLanguage?: string;
  hasMapsKey?: boolean;
  locatingGps?: boolean;
  isAdmin?: boolean;
  onOpenApiKeysConfig?: () => void;
  appShareUrl?: string;
  canPostJobs?: boolean;
  activeNetworkIdentity?: NetworkIdentity;
  accentHex?: string;
  introOpen?: boolean;
}

export const ExploreJobsView: React.FC<ExploreJobsViewProps> = ({
  jobs,
  loading,
  userCoords,
  isDark,
  appliedJobIds,
  savedJobIds,
  workPrefs,
  currentProfile = null,
  t,
  onRequestLocation,
  onSelectJob,
  onToggleSaveJob,
  onOpenPostJob,
  onSeedSamples,
  canSeed,
  mapId,
  mapsApiKey = '',
  mapsLanguage = 'en',
  hasMapsKey = true,
  locatingGps = false,
  isAdmin = false,
  appShareUrl,
  canPostJobs = false,
  activeNetworkIdentity = 'worker',
}) => {
  const [topMapPct, setTopMapPct] = useState<number>(TOP_MAP_HALF_PCT);
  const [controlsExpanded, setControlsExpanded] = useState<boolean>(false);
  const [viewportHeight, setViewportHeight] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerHeight : 800
  );
  const [floatingGpsVisibleState, setFloatingGpsVisibleState] = useState<boolean>(true);
  const [isTopMapCoveredByScroll, setIsTopMapCoveredByScroll] = useState<boolean>(false);

  const [search, setSearch] = useState('');
  const [areaInput, setAreaInput] = useState('');
  const [areaDropdownOpen, setAreaDropdownOpen] = useState(false);
  const [isKeywordFocused, setIsKeywordFocused] = useState(false);
  const [isAreaFocused, setIsAreaFocused] = useState(false);
  const [searchAreaFocus, setSearchAreaFocus] = useState<SearchAreaFocus | null>(null);
  const [areaFocusTick, setAreaFocusTick] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 6)
        : [];
    } catch {
      return [];
    }
  });
  const [category, setCategory] = useState<'all' | JobCategory>(workPrefs.defaultCategory);
  const [payPeriod, setPayPeriod] = useState<'all' | PayUnit>('all');
  const [sortBy, setSortBy] = useState<'nearest' | 'highest_pay' | 'newest'>('nearest');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [escrowOnly, setEscrowOnly] = useState(false);
  const [todayOnly, setTodayOnly] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [maxRadiusKm, setMaxRadiusKm] = useState<number>(workPrefs.defaultRadiusKm);
  const [showFilters, setShowFilters] = useState(false);
  const [viewMode, setViewMode] = useState<ExploreViewMode>(getInitialViewMode);
  const [groupDisplayMode, setGroupDisplayMode] = useState<'sets' | 'all'>('sets');
  const [activePinJobId, setActivePinJobId] = useState<string | null>(null);
  const [focusJobTick, setFocusJobTick] = useState(0);
  const [seeding, setSeeding] = useState(false);

  const rootContainerRef = useRef<HTMLDivElement | null>(null);
  const topMapContainerRef = useRef<HTMLDivElement | null>(null);
  const topMapInnerRef = useRef<HTMLDivElement | null>(null);
  const slidingSheetRef = useRef<HTMLDivElement | null>(null);
  const mapSectionRef = useRef<HTMLDivElement | null>(null);
  const searchDeckRef = useRef<HTMLDivElement | null>(null);
  const keywordInputRef = useRef<HTMLInputElement | null>(null);
  const areaInputBoxRef = useRef<HTMLDivElement | null>(null);
  const areaInputRef = useRef<HTMLInputElement | null>(null);
  const initialWorkPrefViewRef = useRef(workPrefs.defaultMapView);
  const liveMapPctRef = useRef<number>(TOP_MAP_HALF_PCT);
  const isScrubbingRef = useRef<boolean>(false);
  const scrubRafRef = useRef<number>(0);
  const pendingScrubPctRef = useRef<number>(TOP_MAP_HALF_PCT);
  const wheelSettleTimerRef = useRef<number>(0);
  const wheelStartedClosedRef = useRef<boolean>(false);
  const wheelOpenAccumRef = useRef<number>(0);
  const wheelOpenResetTimerRef = useRef<number>(0);
  const touchLastYRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const touchStartTimeRef = useRef<number>(0);
  const touchStartedInMapRef = useRef<boolean>(false);
  const touchStartedClosedRef = useRef<boolean>(false);
  const touchGestureEngagedRef = useRef<boolean>(false);
  const touchLongPressHoldRef = useRef<boolean>(false);
  const handlePointerStartYRef = useRef<number | null>(null);
  const handlePointerStartPctRef = useRef<number>(TOP_MAP_HALF_PCT);
  const handlePointerMovedRef = useRef<boolean>(false);
  const skipNextClickUntilRef = useRef<number>(0);
  const skipNextCardClickUntilRef = useRef<number>(0);
  const suppressAutoCloseUntilRef = useRef<number>(0);
  const hoverPinTimerRef = useRef<number>(0);
  const hoverPinRafRef = useRef<ReturnType<typeof createRafThrottle<[string]>> | null>(null);
  const mapJobsDebounceRef = useRef<number>(0);
  const mapJobsRafRef = useRef<ReturnType<typeof createRafThrottle<[Job[]]>> | null>(null);
  // Debounce search/area inputs (320ms) so typing stays 60 FPS with zero heavy filtering per keystroke
  const debouncedSearch = useDebouncedValue(search, 320);
  const debouncedAreaInput = useDebouncedValue(areaInput, 300);
  const deferredSearch = useDeferredValue(debouncedSearch);
  const [visibleJobLimit, setVisibleJobLimit] = useState<number>(24);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);

  const isSearchExpanded = isKeywordFocused || isAreaFocused || areaDropdownOpen;
  const showTopCollapsibleMap = viewMode === 'cards' || viewMode === 'list';
  const effectiveMapPct = showTopCollapsibleMap ? topMapPct : 0;
  const topMapStage = deriveTopMapStage(effectiveMapPct);
  const effectiveTopMapHeightPx = showTopCollapsibleMap
    ? resolveTopMapPctHeightPx(effectiveMapPct, viewportHeight)
    : 0;
  // Anchor inner map canvas height at half/expanded target so collapsing outer wrapper never triggers ResizeObserver thrashing
  const stableInnerMapHeightPx = showTopCollapsibleMap
    ? resolveTopMapPctHeightPx(
        effectiveMapPct >= 52 ? TOP_MAP_MAX_PCT : TOP_MAP_HALF_PCT,
        viewportHeight
      )
    : 0;
  const floatingGpsVisible =
    showTopCollapsibleMap &&
    topMapStage !== 'closed' &&
    effectiveTopMapHeightPx > 4 &&
    floatingGpsVisibleState;
  const isTopMapCovered =
    !showTopCollapsibleMap ||
    topMapStage === 'closed' ||
    effectiveTopMapHeightPx <= 0 ||
    isTopMapCoveredByScroll;

  const syncFloatingVisibility = useCallback(
    (pctValue: number, curScrollY: number) => {
      const vh = typeof window !== 'undefined' ? window.innerHeight : viewportHeight;
      const px = resolveTopMapPctHeightPx(pctValue, vh);
      const stage = deriveTopMapStage(pctValue);
      const nextGps = showTopCollapsibleMap && isFloatingGpsVisible(stage, curScrollY, px);
      const nextCovered =
        !showTopCollapsibleMap ||
        stage === 'closed' ||
        px <= 0 ||
        curScrollY >= Math.max(40, px - 12);
      setFloatingGpsVisibleState((prev) => (prev === nextGps ? prev : nextGps));
      setIsTopMapCoveredByScroll((prev) => (prev === nextCovered ? prev : nextCovered));
    },
    [showTopCollapsibleMap, viewportHeight]
  );

  const commitTopMapPct = useCallback(
    (nextPct: number, scrubbing: boolean) => {
      const clamped = Math.max(0, Math.min(TOP_MAP_MAX_PCT, nextPct));
      liveMapPctRef.current = clamped;
      pendingScrubPctRef.current = clamped;
      isScrubbingRef.current = scrubbing;

      const applyDomNow = () => {
        scrubRafRef.current = 0;
        const pctNow = pendingScrubPctRef.current;
        const scrubbingNow = isScrubbingRef.current;
        const container = topMapContainerRef.current;
        const sheet = slidingSheetRef.current;
        if (sheet) {
          sheet.style.transition = scrubbingNow ? 'none' : '';
        }
        if (container && typeof window !== 'undefined') {
          const vh = window.innerHeight;
          const nextPx = resolveTopMapPctHeightPx(pctNow, vh);
          const stage = deriveTopMapStage(pctNow);
          container.style.height = `${nextPx}px`;
          container.dataset.mapStage = stage;
          container.dataset.mapPct = String(Math.round(pctNow));
          container.style.opacity = pctNow <= 1 ? '0' : '1';
          if (topMapInnerRef.current && nextPx > 0 && !scrubbingNow) {
            const minInnerPx = resolveTopMapPctHeightPx(
              pctNow >= 52 ? TOP_MAP_MAX_PCT : TOP_MAP_HALF_PCT,
              vh
            );
            topMapInnerRef.current.style.height = `${Math.max(nextPx, minInnerPx)}px`;
          }
        }
      };

      if (scrubbing && typeof window !== 'undefined') {
        if (!scrubRafRef.current) {
          scrubRafRef.current = window.requestAnimationFrame(applyDomNow);
        }
      } else {
        if (scrubRafRef.current && typeof window !== 'undefined') {
          window.cancelAnimationFrame(scrubRafRef.current);
          scrubRafRef.current = 0;
        }
        applyDomNow();
        setTopMapPct(clamped);
        const curScroll =
          typeof window !== 'undefined'
            ? window.scrollY || document.documentElement.scrollTop || 0
            : 0;
        syncFloatingVisibility(clamped, curScroll);
      }
    },
    [syncFloatingVisibility]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId = 0;
    const syncViewport = () => setViewportHeight(window.innerHeight);
    const syncScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const curScrollY = window.scrollY || document.documentElement.scrollTop || 0;
        if (
          shouldAutoCloseTopMapOnScroll({
            scrollY: curScrollY,
            currentMapPct: liveMapPctRef.current,
            isScrubbing: isScrubbingRef.current,
            showTopCollapsibleMap,
            inOpenCooldown: Date.now() < suppressAutoCloseUntilRef.current,
          })
        ) {
          commitTopMapPct(0, false);
          return;
        }
        syncFloatingVisibility(liveMapPctRef.current, curScrollY);
      });
    };
    window.addEventListener('resize', syncViewport, { passive: true });
    window.addEventListener('scroll', syncScroll, { passive: true });
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('scroll', syncScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
      if (scrubRafRef.current) window.cancelAnimationFrame(scrubRafRef.current);
      if (wheelSettleTimerRef.current) window.clearTimeout(wheelSettleTimerRef.current);
    };
  }, [showTopCollapsibleMap, commitTopMapPct, syncFloatingVisibility]);

  useEffect(() => {
    if (!showTopCollapsibleMap || typeof window === 'undefined') return;

    const isInsideInteractiveSkipTarget = (target: Node | null) => {
      if (!target) return false;
      if (topMapContainerRef.current?.contains(target)) return true;
      const el = target instanceof Element ? target : target.parentElement;
      if (!el) return false;
      if (el.closest('[role="listbox"], [role="dialog"], input, textarea, select, [role="tab"]')) {
        return true;
      }
      // Allow deliberate vertical pull-to-open/close on Job Set & Job Cards,
      // while skipping inner action controls (bookmark, share, directions, etc.)
      const pullZone = el.closest('[data-map-pull-zone="true"]');
      const interactiveEl = el.closest('button, a, [role="button"]');
      if (interactiveEl) {
        if (pullZone && interactiveEl === pullZone) {
          return false;
        }
        return true;
      }
      return false;
    };

    const scheduleWheelSettle = () => {
      if (wheelSettleTimerRef.current) {
        window.clearTimeout(wheelSettleTimerRef.current);
      }
      wheelSettleTimerRef.current = window.setTimeout(() => {
        wheelSettleTimerRef.current = 0;
        const settled = settleTopMapPct(liveMapPctRef.current, {
          startedClosed: wheelStartedClosedRef.current,
        });
        wheelStartedClosedRef.current = false;
        wheelOpenAccumRef.current = 0;
        if (settled >= 20) {
          suppressAutoCloseUntilRef.current = Date.now() + 350;
        }
        commitTopMapPct(settled, false);
      }, 75);
    };

    const onWheel = (e: WheelEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      const target = e.target as Node | null;
      if (isInsideInteractiveSkipTarget(target)) {
        return; // Allow native Leaflet map zoom, dropdown scroll, and inner controls
      }
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const curScrollY = window.scrollY || document.documentElement.scrollTop || 0;
      if (curScrollY > 4) {
        wheelOpenAccumRef.current = 0;
        return;
      }
      if (Math.abs(e.deltaY) < 1) return;

      const curPct = liveMapPctRef.current;
      if (e.deltaY > 0 && curPct > 0) {
        wheelOpenAccumRef.current = 0;
        // Fast downward scroll closes map cleanly without trapping the page
        if (e.deltaY >= 40 && !wheelSettleTimerRef.current) {
          commitTopMapPct(0, false);
          return;
        }
        const nextPct = scrubTopMapPct(curPct, -e.deltaY * 1.15, window.innerHeight);
        if (nextPct <= 4) {
          if (wheelSettleTimerRef.current) {
            window.clearTimeout(wheelSettleTimerRef.current);
            wheelSettleTimerRef.current = 0;
          }
          wheelStartedClosedRef.current = false;
          commitTopMapPct(0, false);
          return;
        }
        e.preventDefault();
        if (!wheelSettleTimerRef.current) {
          wheelStartedClosedRef.current = false;
        }
        suppressAutoCloseUntilRef.current = Date.now() + 250;
        commitTopMapPct(nextPct, true);
        scheduleWheelSettle();
      } else if (e.deltaY < 0 && curPct < TOP_MAP_MAX_PCT) {
        if (curPct < 1) {
          if (curScrollY > 2) return;
          wheelOpenAccumRef.current += e.deltaY;
          if (wheelOpenResetTimerRef.current) {
            window.clearTimeout(wheelOpenResetTimerRef.current);
          }
          wheelOpenResetTimerRef.current = window.setTimeout(() => {
            wheelOpenAccumRef.current = 0;
          }, 240);
          // Require a deliberate upward wheel overscroll before opening a closed map
          if (wheelOpenAccumRef.current > -48) {
            return;
          }
        }
        e.preventDefault();
        if (!wheelSettleTimerRef.current) {
          wheelStartedClosedRef.current = curPct < 1;
        }
        suppressAutoCloseUntilRef.current = Date.now() + 450;
        const nextPct = scrubTopMapPct(curPct, -e.deltaY * 1.05, window.innerHeight);
        commitTopMapPct(nextPct, true);
        scheduleWheelSettle();
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const hasDialog = Boolean(document.querySelector('[role="dialog"]'));
      const target = e.target as Node | null;
      const skip = hasDialog || isInsideInteractiveSkipTarget(target);
      touchStartedInMapRef.current = skip;
      touchStartedClosedRef.current = liveMapPctRef.current < 1;
      touchGestureEngagedRef.current = false;
      touchLongPressHoldRef.current = false;
      if (skip) {
        touchLastYRef.current = null;
        touchStartYRef.current = null;
        touchStartXRef.current = null;
        return;
      }
      touchStartYRef.current = e.touches[0].clientY;
      touchStartXRef.current = e.touches[0].clientX;
      touchLastYRef.current = e.touches[0].clientY;
      touchStartTimeRef.current = Date.now();
    };

    const onTouchMove = (e: TouchEvent) => {
      if (
        touchStartedInMapRef.current ||
        touchLastYRef.current === null ||
        touchStartYRef.current === null ||
        touchStartXRef.current === null ||
        e.touches.length !== 1
      ) {
        return;
      }
      const curY = e.touches[0].clientY;
      const curX = e.touches[0].clientX;
      const cumDy = curY - touchStartYRef.current;
      const cumDx = curX - touchStartXRef.current;
      const stepDy = curY - touchLastYRef.current;
      touchLastYRef.current = curY;

      const elapsed = Date.now() - touchStartTimeRef.current;
      // Press-and-hold guard: pressing/holding in place (>280ms before deliberate drag) never pulls map
      if (!touchGestureEngagedRef.current && elapsed > 280 && Math.abs(cumDy) < 18) {
        touchLongPressHoldRef.current = true;
      }
      if (touchLongPressHoldRef.current) return;

      const curScrollY = window.scrollY || document.documentElement.scrollTop || 0;
      const curPct = liveMapPctRef.current;

      if (!touchGestureEngagedRef.current) {
        if (Math.abs(cumDy) <= Math.abs(cumDx) * 1.2) return;
        if (curPct < 1) {
          if (curScrollY > 2) return;
          if (cumDy < 28) return;
        } else {
          if (curScrollY > 4 || Math.abs(cumDy) < 16) return;
          if (!((cumDy < 0 && curPct > 0) || (cumDy > 0 && curPct < TOP_MAP_MAX_PCT))) return;
        }
        touchGestureEngagedRef.current = true;
        skipNextCardClickUntilRef.current = Date.now() + 300;
        suppressAutoCloseUntilRef.current = Date.now() + 500;
      }

      if (curScrollY > 4) return;

      if ((stepDy < 0 && curPct > 0) || (stepDy > 0 && curPct < TOP_MAP_MAX_PCT)) {
        if (e.cancelable) e.preventDefault();
        const effectiveDelta =
          curPct < 1 && touchStartedClosedRef.current && stepDy < 24 ? Math.max(stepDy, 24) : stepDy;
        const nextPct = scrubTopMapPct(curPct, effectiveDelta, window.innerHeight);
        commitTopMapPct(nextPct, true);
      }
    };

    const onTouchEnd = () => {
      if (touchGestureEngagedRef.current && !touchStartedInMapRef.current) {
        skipNextCardClickUntilRef.current = Date.now() + 260;
        const settled = settleTopMapPct(liveMapPctRef.current, {
          startedClosed: touchStartedClosedRef.current,
        });
        if (settled >= 20) {
          suppressAutoCloseUntilRef.current = Date.now() + 450;
        }
        commitTopMapPct(settled, false);
      }
      touchLastYRef.current = null;
      touchStartYRef.current = null;
      touchStartXRef.current = null;
      touchStartedClosedRef.current = false;
      touchGestureEngagedRef.current = false;
      touchLongPressHoldRef.current = false;
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      if (wheelOpenResetTimerRef.current) {
        window.clearTimeout(wheelOpenResetTimerRef.current);
      }
      if (hoverPinTimerRef.current) {
        window.clearTimeout(hoverPinTimerRef.current);
      }
      hoverPinRafRef.current?.cancel();
      if (mapJobsDebounceRef.current) {
        window.clearTimeout(mapJobsDebounceRef.current);
      }
      mapJobsRafRef.current?.cancel();
    };
  }, [showTopCollapsibleMap, commitTopMapPct]);

  const handleSheetGripPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    handlePointerStartYRef.current = e.clientY;
    handlePointerStartPctRef.current = liveMapPctRef.current;
    handlePointerMovedRef.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleSheetGripPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (handlePointerStartYRef.current === null) return;
    const dy = e.clientY - handlePointerStartYRef.current;
    if (Math.abs(dy) > 5) {
      handlePointerMovedRef.current = true;
    }
    const nextPct = scrubTopMapPct(
      handlePointerStartPctRef.current,
      dy,
      typeof window !== 'undefined' ? window.innerHeight : 800
    );
    commitTopMapPct(nextPct, true);
  };

  const handleSheetGripPointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (handlePointerStartYRef.current === null) return;
    const moved = handlePointerMovedRef.current;
    const startedClosed = handlePointerStartPctRef.current < 1;
    handlePointerStartYRef.current = null;
    handlePointerMovedRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (moved) {
      skipNextClickUntilRef.current = Date.now() + 200;
      const settled = settleTopMapPct(liveMapPctRef.current, { startedClosed });
      commitTopMapPct(settled, false);
    }
  };

  const handleSheetGripClick = () => {
    if (Date.now() < skipNextClickUntilRef.current) {
      return;
    }
    suppressAutoCloseUntilRef.current = Date.now() + 500;
    const cur = liveMapPctRef.current;
    if (cur < 1) {
      commitTopMapPct(TOP_MAP_HALF_PCT, false);
    } else if (cur < 58) {
      commitTopMapPct(TOP_MAP_MAX_PCT, false);
    } else {
      commitTopMapPct(TOP_MAP_HALF_PCT, false);
    }
  };

  const handleChangeViewMode = (next: ExploreViewMode) => {
    setViewMode(next);
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, next);
    } catch {
      // Ignore storage write errors
    }
  };

  // Only override viewMode if the user explicitly changes defaultMapView in Settings during the session
  useEffect(() => {
    if (workPrefs.defaultMapView !== initialWorkPrefViewRef.current) {
      initialWorkPrefViewRef.current = workPrefs.defaultMapView;
      if (
        workPrefs.defaultMapView === 'split' ||
        workPrefs.defaultMapView === 'list' ||
        workPrefs.defaultMapView === 'map'
      ) {
        handleChangeViewMode(workPrefs.defaultMapView);
      }
    }
  }, [workPrefs.defaultMapView]);

  const commitRecentSearch = (rawTerm: string) => {
    const term = rawTerm.trim().slice(0, 48);
    if (term.length < 2) return;
    setRecentSearches((prev) => {
      const next = [term, ...prev.filter((item) => item.toLowerCase() !== term.toLowerCase())].slice(0, 6);
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota issues
      }
      return next;
    });
  };

  const removeRecentSearch = (term: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((item) => item !== term);
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    setCategory(workPrefs.defaultCategory);
    setMaxRadiusKm(workPrefs.defaultRadiusKm);
  }, [workPrefs.defaultCategory, workPrefs.defaultRadiusKm]);

  const openJobs = useMemo(
    () => jobs.filter((j) => j.status === 'open'),
    [jobs]
  );

  const advancedFilterCount = useMemo(() => {
    let count = 0;
    if (payPeriod !== 'all') count += 1;
    if (maxRadiusKm > 0) count += 1;
    if (sortBy !== 'nearest') count += 1;
    if (verifiedOnly) count += 1;
    if (escrowOnly) count += 1;
    if (todayOnly) count += 1;
    return count;
  }, [payPeriod, maxRadiusKm, sortBy, verifiedOnly, escrowOnly, todayOnly]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    searchAreaFocus !== null ||
    category !== 'all' ||
    savedOnly ||
    advancedFilterCount > 0;

  const handleResetFilters = useCallback(() => {
    setSearch('');
    setAreaInput('');
    setSearchAreaFocus(null);
    setAreaDropdownOpen(false);
    setAreaFocusTick((n) => n + 1);
    setCategory('all');
    setPayPeriod('all');
    setSortBy('nearest');
    setVerifiedOnly(false);
    setEscrowOnly(false);
    setTodayOnly(false);
    setSavedOnly(false);
    setMaxRadiusKm(0);
    setVisibleJobLimit(24);
  }, []);

  const isPresetNearbyVerified = verifiedOnly && maxRadiusKm === 8 && sortBy === 'nearest';
  const isPresetHighPay = sortBy === 'highest_pay';
  const isPresetTodayShifts = todayOnly;
  const isPresetEscrowFunded = escrowOnly;

  const applyQuickPreset = (
    preset: 'nearby_verified' | 'high_pay' | 'today_shifts' | 'escrow_funded'
  ) => {
    if (preset === 'nearby_verified') {
      if (isPresetNearbyVerified) {
        setVerifiedOnly(false);
        setMaxRadiusKm(0);
      } else {
        setVerifiedOnly(true);
        setMaxRadiusKm(8);
        setSortBy('nearest');
      }
      return;
    }
    if (preset === 'high_pay') {
      setSortBy((prev) => (prev === 'highest_pay' ? 'nearest' : 'highest_pay'));
      return;
    }
    if (preset === 'today_shifts') {
      setTodayOnly((prev) => {
        const next = !prev;
        if (next) setSortBy('newest');
        return next;
      });
      return;
    }
    if (preset === 'escrow_funded') {
      setEscrowOnly((prev) => !prev);
    }
  };

  const categoryLabels: Record<JobCategory, string> = useMemo(
    () => ({
      shops: t.catShops,
      delivery: t.catDelivery,
      cleaning: t.catCleaning,
      trades: t.catTrades,
      office: t.catOffice,
      other: 'Other',
    }),
    [t.catShops, t.catDelivery, t.catCleaning, t.catTrades, t.catOffice]
  );

  const getJobCategoryLabel = (job: Job): string => {
    const rawCat = String(job.category || '').trim().toLowerCase();
    if (rawCat === 'other') {
      const custom = (
        job.customCategory ||
        (typeof job.extra?.customCategory === 'string' ? job.extra.customCategory : '')
      ).trim();
      if (custom) return custom;
    }
    if (rawCat === 'skilled' || rawCat === 'trade') return categoryLabels.trades;
    if (rawCat === 'shop' || rawCat === 'retail') return categoryLabels.shops;
    return categoryLabels[job.category] || (rawCat ? rawCat.charAt(0).toUpperCase() + rawCat.slice(1) : 'Work');
  };

  const areaDirectoryQuickChips = useMemo(
    () => buildLocalAreaDirectory(openJobs, maxRadiusKm > 0 ? maxRadiusKm : 5).slice(0, 6),
    [openJobs, maxRadiusKm]
  );

  const localAreaSuggestions = useMemo(
    () => extractLocalAreaSuggestions(debouncedAreaInput, openJobs, 6),
    [debouncedAreaInput, openJobs]
  );

  // All jobs in the active area/range (ignores selected Job Set so the map ALWAYS shows EVERY pin in range)
  const allInRangeResult = useMemo(
    () =>
      filterAndSortJobsForArea({
        jobs: openJobs,
        searchQuery: deferredSearch,
        searchAreaFocus,
        userCoords,
        category: 'all',
        payPeriod,
        sortBy,
        verifiedOnly,
        escrowOnly,
        todayOnly,
        savedOnly,
        savedJobIds,
        maxRadiusKm,
      }),
    [
      openJobs,
      deferredSearch,
      searchAreaFocus,
      userCoords,
      payPeriod,
      sortBy,
      verifiedOnly,
      escrowOnly,
      todayOnly,
      savedOnly,
      savedJobIds,
      maxRadiusKm,
    ]
  );

  const jobCategoryGroups = useMemo(
    () => buildJobCategoryGroups(allInRangeResult.items, categoryLabels),
    [allInRangeResult.items, categoryLabels]
  );

  // Jobs filtered to the opened Job Set (when a user taps a group card)
  const jobsWithDistance = useMemo(() => {
    if (category === 'all') return allInRangeResult.items;
    return allInRangeResult.items.filter(
      ({ job }) => normalizeJobCategory(job) === category
    );
  }, [allInRangeResult.items, category]);

  const activeJobGroup: JobCategoryGroup | null = useMemo(
    () =>
      category === 'all'
        ? null
        : jobCategoryGroups.find((g) => g.id === category) || {
            id: category,
            label: categoryLabels[category] || category,
            items: jobsWithDistance,
            count: jobsWithDistance.length,
            verifiedCount: 0,
            escrowCount: 0,
            minPay: 0,
            maxPay: 0,
            payUnitLabel: 'shift',
            nearestKm: null,
            previewTitles: [],
          },
    [category, jobCategoryGroups, categoryLabels, jobsWithDistance]
  );

  // Show Job Sets overview by default when no specific set is opened and user isn't searching
  const showJobSetsOverview =
    groupDisplayMode === 'sets' &&
    category === 'all' &&
    search.trim().length === 0 &&
    !savedOnly;

  // Pressing Escape while inside an opened Job Set returns straight back to All Sets
  useEffect(() => {
    if (typeof window === 'undefined' || category === 'all') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      setCategory('all');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [category]);

  const finishSearchEditing = useCallback(() => {
    setAreaDropdownOpen(false);
    setIsKeywordFocused(false);
    setIsAreaFocused(false);
    if (document.activeElement === keywordInputRef.current) {
      keywordInputRef.current?.blur();
    }
    if (document.activeElement === areaInputRef.current) {
      areaInputRef.current?.blur();
    }
  }, []);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (areaInputBoxRef.current && !areaInputBoxRef.current.contains(target)) {
        setAreaDropdownOpen(false);
        setIsAreaFocused(false);
      }
      if (searchDeckRef.current && !searchDeckRef.current.contains(target)) {
        setIsKeywordFocused(false);
        setIsAreaFocused(false);
        setAreaDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleSelectAreaFocus = useCallback(
    (area: SearchAreaFocus) => {
      const nextRadius = maxRadiusKm > 0 ? maxRadiusKm : area.radiusKm ?? 5;
      const focused: SearchAreaFocus = { ...area, radiusKm: nextRadius };
      setSearchAreaFocus(focused);
      setAreaInput(area.label);
      finishSearchEditing();
      if (maxRadiusKm === 0) {
        setMaxRadiusKm(nextRadius);
      }
      setSortBy('nearest');
      setAreaFocusTick((n) => n + 1);
      commitRecentSearch(area.label);
      if (showTopCollapsibleMap) {
        if (liveMapPctRef.current < 20) {
          suppressAutoCloseUntilRef.current = Date.now() + 700;
          commitTopMapPct(TOP_MAP_HALF_PCT, false);
        }
      }
    },
    [maxRadiusKm, showTopCollapsibleMap, commitTopMapPct, finishSearchEditing]
  );

  const handleClearSearchArea = useCallback(() => {
    setSearchAreaFocus(null);
    setAreaInput('');
    setMaxRadiusKm(0);
    setAreaFocusTick((n) => n + 1);
  }, []);

  const handleSubmitAreaQuery = useCallback(
    (rawQuery: string) => {
      const trimmed = rawQuery.trim();
      if (!trimmed) {
        handleClearSearchArea();
        finishSearchEditing();
        return;
      }
      const resolved = resolveAreaAnchorFromQuery(trimmed, openJobs, maxRadiusKm > 0 ? maxRadiusKm : 5);
      if (resolved) {
        handleSelectAreaFocus(resolved);
      } else {
        setSearch(trimmed);
        commitRecentSearch(trimmed);
        finishSearchEditing();
      }
    },
    [openJobs, maxRadiusKm, handleSelectAreaFocus, handleClearSearchArea, finishSearchEditing]
  );

  const handleRadiusSelect = (nextKm: number) => {
    setMaxRadiusKm(nextKm);
    if (searchAreaFocus) {
      setSearchAreaFocus((prev) => (prev ? { ...prev, radiusKm: nextKm } : null));
      setAreaFocusTick((n) => n + 1);
    }
  };

  const handleSeedClick = async () => {
    setSeeding(true);
    try {
      await onSeedSamples();
    } finally {
      setSeeding(false);
    }
  };

  const handleLocateOnMap = (job: Job) => {
    setActivePinJobId(job.id);
    setFocusJobTick((n) => n + 1);
    if (showTopCollapsibleMap) {
      suppressAutoCloseUntilRef.current = Date.now() + 700;
      if (typeof window !== 'undefined' && window.scrollY > 4) {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }
      if (liveMapPctRef.current < 20) {
        commitTopMapPct(TOP_MAP_HALF_PCT, false);
      }
      return;
    }
    window.setTimeout(() => {
      mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 80);
  };

  // Map ALWAYS shows ALL pins within the selected range regardless of which Job Set is opened
  const allMappedJobsArray = useMemo(
    () => allInRangeResult.items.map((x) => x.job),
    [allInRangeResult.items]
  );
  // Debounce + rAF-throttle updates sent to map clustering so rapid search/filter typing never freezes the map
  const [mapJobsForClustering, setMapJobsForClustering] = useState<Job[]>(() => allMappedJobsArray);
  useEffect(() => {
    if (!mapJobsRafRef.current) {
      mapJobsRafRef.current = createRafThrottle((nextJobs: Job[]) => {
        startTransition(() => setMapJobsForClustering(nextJobs));
      });
    }
    if (mapJobsDebounceRef.current) {
      window.clearTimeout(mapJobsDebounceRef.current);
    }
    // First populated load is applied immediately via rAF for instant map paint
    if (mapJobsForClustering.length === 0 && allMappedJobsArray.length > 0) {
      mapJobsRafRef.current(allMappedJobsArray);
      return;
    }
    mapJobsDebounceRef.current = window.setTimeout(() => {
      mapJobsDebounceRef.current = 0;
      mapJobsRafRef.current?.(allMappedJobsArray);
    }, 320);
    return () => {
      if (mapJobsDebounceRef.current) {
        window.clearTimeout(mapJobsDebounceRef.current);
        mapJobsDebounceRef.current = 0;
      }
    };
  }, [allMappedJobsArray]);

  // Reset progressive list window when filters/view change so initial paint stays instant
  useEffect(() => {
    setVisibleJobLimit(viewMode === 'list' ? 30 : 24);
  }, [category, deferredSearch, maxRadiusKm, savedOnly, payPeriod, verifiedOnly, escrowOnly, todayOnly, sortBy, viewMode]);

  const visibleJobsWithDistance = useMemo(
    () => jobsWithDistance.slice(0, visibleJobLimit),
    [jobsWithDistance, visibleJobLimit]
  );
  const hasMoreJobsToRender = visibleJobLimit < jobsWithDistance.length;

  useEffect(() => {
    if (!hasMoreJobsToRender || typeof IntersectionObserver === 'undefined') return;
    const node = loadMoreSentinelRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleJobLimit((prev) => prev + 24);
        }
      },
      { rootMargin: '320px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMoreJobsToRender, viewMode, visibleJobLimit]);

  const handleMapSelectJob = useCallback(
    (job: Job) => {
      setActivePinJobId(job.id);
      onSelectJob(job);
    },
    [onSelectJob]
  );
  const handleMapPreviewJobChange = useCallback((id: string | null) => {
    if (id) setActivePinJobId(id);
  }, []);
  const handleSwitchToFullMap = useCallback(() => handleChangeViewMode('map'), []);
  const handleSwitchToCards = useCallback(() => handleChangeViewMode('cards'), []);
  const mapOnResetFilters = hasActiveFilters ? handleResetFilters : undefined;
  const mapHighlightCategory = category !== 'all' ? category : null;

  const mappedJobsArray = useMemo(() => jobsWithDistance.map((x) => x.job), [jobsWithDistance]);

  const activeSpotIndex = useMemo(
    () => (activePinJobId ? mappedJobsArray.findIndex((j) => j.id === activePinJobId) : -1),
    [mappedJobsArray, activePinJobId]
  );
  const activeSpotItem =
    activeSpotIndex >= 0 ? jobsWithDistance[activeSpotIndex] : null;

  const handleStepJobOnHome = (direction: -1 | 1) => {
    const stepped = stepNextJobOnMap(mappedJobsArray, activePinJobId, direction);
    if (!stepped) return;
    setActivePinJobId(stepped.job.id);
    setFocusJobTick((n) => n + 1);
    if (showTopCollapsibleMap && liveMapPctRef.current < 20) {
      commitTopMapPct(TOP_MAP_HALF_PCT, false);
    }
    window.setTimeout(() => {
      const cardEl = document.getElementById(`explore-job-card-${stepped.job.id}`);
      if (cardEl) {
        cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else if (showTopCollapsibleMap) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 90);
  };

  const viewOptions: Array<{
    id: ExploreViewMode;
    label: string;
    icon: React.ReactNode;
    title: string;
  }> = [
    {
      id: 'cards',
      label: 'Cards',
      icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" />,
      title: 'Grid card view',
    },
    {
      id: 'list',
      label: t.viewList || 'List',
      icon: <List className="w-3.5 h-3.5 shrink-0" />,
      title: 'Compact list view',
    },
    {
      id: 'split',
      label: t.viewSplit || 'Split',
      icon: <SplitSquareHorizontal className="w-3.5 h-3.5 shrink-0" />,
      title: 'Side-by-side jobs and live map',
    },
    {
      id: 'map',
      label: t.viewMap || 'Map',
      icon: <MapIcon className="w-3.5 h-3.5 shrink-0" />,
      title: 'Full screen interactive map',
    },
  ];

  const renderEmptyState = () => (
    <AnimeEmptyStateCard
      title={
        searchAreaFocus
          ? `No open jobs within ${maxRadiusKm > 0 ? `${maxRadiusKm} km` : ''} of ${searchAreaFocus.label.split(',')[0]}`
          : t.noJobsTitle
      }
      description={
        searchAreaFocus
          ? 'The map is centered on this area. Widen your distance radius or clear the area filter to browse nearby shifts.'
          : t.noJobsDesc
      }
    >
      {searchAreaFocus && maxRadiusKm > 0 && maxRadiusKm < 25 && (
        <button
          type="button"
          onClick={() => handleRadiusSelect(25)}
          className="brand-btn min-h-[42px] px-4 py-2 rounded-2xl text-xs font-bold"
        >
          Expand to 25 km
        </button>
      )}
      {searchAreaFocus && (
        <button
          type="button"
          onClick={handleClearSearchArea}
          className="btn-3d-surface min-h-[42px] px-4 py-2 rounded-2xl text-xs font-bold text-slate-800 dark:text-slate-100"
        >
          Show All Areas
        </button>
      )}
      {hasActiveFilters && !searchAreaFocus && (
        <button
          type="button"
          onClick={handleResetFilters}
          className="btn-3d-surface min-h-[42px] px-4 py-2 rounded-2xl text-xs font-bold text-slate-800 dark:text-slate-100"
        >
          Reset Filters
        </button>
      )}
      {canPostJobs && (
        <button
          type="button"
          onClick={onOpenPostJob}
          className="brand-btn min-h-[42px] px-4 py-2 rounded-2xl text-xs font-bold"
        >
          {t.postJob}
        </button>
      )}
      {canSeed && (
        <button
          type="button"
          disabled={seeding}
          onClick={() => void handleSeedClick()}
          className="btn-3d-surface min-h-[42px] px-4 py-2 rounded-2xl text-xs font-bold text-slate-700 dark:text-slate-200"
        >
          {seeding ? 'Loading...' : t.loadSampleJobs}
        </button>
      )}
    </AnimeEmptyStateCard>
  );

  const shouldSyncHoverToMap =
    viewMode === 'split' ||
    viewMode === 'map' ||
    (showTopCollapsibleMap && topMapStage !== 'closed');

  const scheduleHoverPin = (jobId: string) => {
    if (!shouldSyncHoverToMap) return;
    if (!hoverPinRafRef.current) {
      hoverPinRafRef.current = createRafThrottle((nextId: string) => {
        startTransition(() => setActivePinJobId(nextId));
      });
    }
    if (hoverPinTimerRef.current) window.clearTimeout(hoverPinTimerRef.current);
    hoverPinTimerRef.current = window.setTimeout(() => {
      hoverPinTimerRef.current = 0;
      hoverPinRafRef.current?.(jobId);
    }, 75);
  };

  const renderJobCard = (job: Job, distanceKm: number | null) => {
    const isApplied = appliedJobIds.has(job.id);
    const isSaved = savedJobIds.has(job.id);
    const isHighlighted = activePinJobId === job.id;
    const wage = formatJobWage(job);
    const match = computeJobMatch({
      job,
      workerProfile: currentProfile,
      userCoords,
    });
    const sharePayload = buildJobSharePayload(job, appShareUrl);

    return (
      <article
        key={job.id}
        id={`explore-job-card-${job.id}`}
        data-map-pull-zone="true"
        onMouseEnter={shouldSyncHoverToMap ? () => scheduleHoverPin(job.id) : undefined}
        onClick={() => {
          if (Date.now() < skipNextCardClickUntilRef.current) return;
          if (search.trim()) commitRecentSearch(search);
          onSelectJob(job);
        }}
        className={`glass-3d-card shine-card-3d job-card-perf job-card-animated rounded-3xl border cursor-pointer app-row-tap flex flex-col justify-between group ${
          workPrefs.compactJobCards ? 'p-3.5' : 'p-4 sm:p-5'
        } ${
          isHighlighted
            ? 'brand-border ring-2 ring-indigo-500/25'
            : job.employerVerified
            ? 'border-white/95 dark:border-indigo-400/25 hover:border-indigo-300 dark:hover:border-indigo-400/45'
            : 'border-white/90 dark:border-white/10 hover:border-indigo-200 dark:hover:border-white/20'
        }`}
      >
        <div>
          <div className="flex items-start justify-between gap-3">
            {!workPrefs.compactJobCards && (
              <div className="relative w-13 h-13 rounded-2xl overflow-hidden clay-avatar-frame bg-indigo-50 dark:bg-slate-800 shrink-0 mt-0.5">
                <img
                  src={
                    job.workPhotos && job.workPhotos.length> 0
                      ? job.workPhotos[0].url
                      : job.employerVerified
                      ? ASSETS.employerAvatar
                      : ASSETS.workerAvatar
                  }
                  alt={job.workPhotos?.[0]?.caption || job.shopName || job.title}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    if (e.currentTarget.src !== ASSETS.employerAvatar) {
                      e.currentTarget.src = ASSETS.employerAvatar;
                    }
                  }}
                  className="w-full h-full object-cover job-card-thumb-img"
                />
                {job.workPhotos && job.workPhotos.length > 1 && (
                  <span className="absolute bottom-0.5 right-0.5 px-1 py-0.2 rounded-md bg-slate-950/75 text-[10px] font-mono font-semibold text-white">
                    +{job.workPhotos.length - 1}
                  </span>
                )}
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                {job.employerVerified && (
                  <>
                    <span className="inline-flex items-center gap-1 font-semibold brand-text">
                      <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
                      Verified
                    </span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {getJobCategoryLabel(job)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{job.shopName}</span>
                {distanceKm !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums font-semibold text-blue-700 dark:text-sky-400">
                      {formatDistance(distanceKm, workPrefs.showDistanceInMeters)}{' '}
                      {searchAreaFocus
                        ? `from ${searchAreaFocus.label.split(',')[0]}`
                        : 'away'}
                    </span>
                  </>
                )}
              </div>

              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
                {job.title}
              </h3>

              {!workPrefs.compactJobCards && (
                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                  {job.description}
                </p>
              )}

              {match.matchedSkills.length > 0 && (
                <div className="text-[11px] font-medium brand-text pt-0.5">
                  {match.fitLabel} · {match.matchedSkills.length}/{match.totalJobSkills} skills
                  match ({match.matchedSkills.slice(0, 2).join(', ')})
                </div>
              )}
            </div>

            <div className="text-right shrink-0">
              <div className="font-mono text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                {wage.primary}
              </div>
              <div className="text-[11px] text-slate-500 whitespace-nowrap">
                / {wage.periodLabel}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-slate-400" />
              {job.city}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              {job.shiftTime}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              {job.escrowStatus === 'funded' ? t.escrowFunded : t.escrowUnfunded}
            </span>
            {job.workersNeeded > 1 && (() => {
              const hiredSoFar = Array.isArray(job.extra?.assignedWorkerIds)
                ? (job.extra.assignedWorkerIds as unknown[]).length
                : job.assignedWorkerId
                ? 1
                : 0;
              const spotsLeft = Math.max(1, job.workersNeeded - hiredSoFar);
              return (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums font-semibold text-indigo-700 dark:text-sky-300">
                    {spotsLeft}/{job.workersNeeded} {t.workersNeeded}
                  </span>
                </>
              );
            })()}
          </div>

          <div className="flex items-center gap-1 ml-auto">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleLocateOnMap(job);
              }}
              title="Show this job on map"
              aria-label={`Show ${job.title} on map`}
              className="min-h-[34px] px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <MapPin className="w-3.5 h-3.5 brand-text shrink-0" />
              <span>Map</span>
            </button>
            <a
              href={sharePayload.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="min-w-[34px] min-h-[34px] rounded-xl flex items-center justify-center text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Share job on WhatsApp"
              title="Share job on WhatsApp"
            >
              <Share2 className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSaveJob(job.id);
              }}
              className={`min-w-[34px] min-h-[34px] rounded-xl flex items-center justify-center transition-colors ${
                isSaved
                  ? 'brand-soft'
                  : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              aria-label={isSaved ? 'Remove bookmark' : 'Save job'}
              title={isSaved ? 'Saved' : 'Save job'}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
            </button>
            <span
              className={`pl-1.5 text-xs font-semibold whitespace-nowrap ${
                isApplied ? 'text-emerald-700 dark:text-emerald-400' : 'brand-text'
              }`}
            >
              <span className="job-card-cta-arrow">
                {isApplied ? t.applied : `${t.acceptJob} →`}
              </span>
            </span>
          </div>
        </div>
      </article>
    );
  };

  const renderCompactListRow = (job: Job, distanceKm: number | null) => {
    const isApplied = appliedJobIds.has(job.id);
    const isSaved = savedJobIds.has(job.id);
    const isHighlighted = activePinJobId === job.id;
    const wage = formatJobWage(job);
    const sharePayload = buildJobSharePayload(job, appShareUrl);

    return (
      <article
        key={job.id}
        id={`explore-job-card-${job.id}`}
        data-map-pull-zone="true"
        onMouseEnter={shouldSyncHoverToMap ? () => scheduleHoverPin(job.id) : undefined}
        onClick={() => {
          if (Date.now() < skipNextCardClickUntilRef.current) return;
          if (search.trim()) commitRecentSearch(search);
          onSelectJob(job);
        }}
        className={`job-list-row-perf job-list-row-animated rounded-xl border bg-white dark:bg-slate-900 px-3.5 py-3 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 group ${
          isHighlighted
            ? 'brand-border ring-1 ring-blue-600/20'
            : 'border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-500/40'
        }`}
      >
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
              {job.title}
            </h3>
            {job.employerVerified && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold brand-text whitespace-nowrap">
                <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
                Verified
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
            <span className="font-medium text-slate-700 dark:text-slate-300">{job.shopName}</span>
            <span aria-hidden="true">·</span>
            <span>{getJobCategoryLabel(job)}</span>
            <span aria-hidden="true">·</span>
            <span>{job.city}</span>
            {distanceKm !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {formatDistance(distanceKm, workPrefs.showDistanceInMeters)}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{job.shiftTime}</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-700 dark:text-emerald-400 font-medium">
              {job.escrowStatus === 'funded' ? t.escrowFunded : t.escrowUnfunded}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
          <div className="text-left sm:text-right mr-1">
            <div className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
              {wage.primary}
            </div>
            <div className="text-[11px] text-slate-500 whitespace-nowrap">/ {wage.periodLabel}</div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleLocateOnMap(job);
              }}
              title="Show on map"
              className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <MapPin className="w-3.5 h-3.5 brand-text" />
              <span>Map</span>
            </button>
            <a
              href={getNativeDirectionsUrl({
                lat: job.lat,
                lng: job.lng,
                label: job.shopName || job.title,
                origin: userCoords,
              })}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              title="Directions"
              aria-label="Open directions"
              className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Navigation className="w-3.5 h-3.5" />
            </a>
            <a
              href={sharePayload.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              aria-label="Share on WhatsApp"
              className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Share2 className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSaveJob(job.id);
              }}
              aria-label={isSaved ? 'Remove bookmark' : 'Save job'}
              className={`min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center ${
                isSaved
                  ? 'brand-soft'
                  : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
            </button>
            <span
              className={`ml-1 text-xs font-semibold whitespace-nowrap job-card-cta-arrow ${
                isApplied ? 'text-emerald-700 dark:text-emerald-400' : 'brand-text'
              }`}
            >
              {isApplied ? t.applied : `${t.acceptJob} →`}
            </span>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div ref={rootContainerRef} className={showTopCollapsibleMap ? 'relative' : 'space-y-4'}>
      {/* Collapsible Top Map Stage (60fps GPU clip wrapper around stable inner canvas to prevent ResizeObserver jank) */}
      {showTopCollapsibleMap && (
        <div
          ref={topMapContainerRef}
          data-testid="explore-top-collapsible-map"
          data-map-stage={isTopMapCovered ? 'closed' : topMapStage}
          data-map-pct={Math.round(effectiveMapPct)}
          style={{ height: `${effectiveTopMapHeightPx}px` }}
          className={`sticky top-14 z-0 overflow-hidden transition-opacity duration-150 ${
            isTopMapCovered
              ? 'opacity-0 pointer-events-none'
              : 'opacity-100'
          }`}
        >
          <div
            ref={topMapInnerRef}
            style={{
              height: `${Math.max(effectiveTopMapHeightPx, stableInnerMapHeightPx)}px`,
            }}
            className="w-full pb-5"
          >
            <div className="w-full h-full">
              <JobsMap
                jobs={mapJobsForClustering}
                selectedJobId={activePinJobId}
                onSelectJob={handleMapSelectJob}
                onPreviewJobChange={handleMapPreviewJobChange}
                userCoords={userCoords}
                isDark={isDark}
                mapId={mapId}
                mapsApiKey={mapsApiKey}
                mapsLanguage={mapsLanguage}
                hasMapsKey={hasMapsKey}
                isAdmin={isAdmin}
                locating={locatingGps}
                onRequestLocation={onRequestLocation}
                focusJobTick={focusJobTick}
                searchAreaFocus={searchAreaFocus}
                areaFocusTick={areaFocusTick}
                onClearSearchArea={handleClearSearchArea}
                topPeekMode
                showFloatingGps={floatingGpsVisible}
                activeRadiusKm={maxRadiusKm}
                highlightCategory={mapHighlightCategory}
              />
            </div>
          </div>
        </div>
      )}

      {/* Sliding Sheet Surface (overlaps map lip cleanly & pins sticky search bar flush under header) */}
      <div
        ref={slidingSheetRef}
        className={
          showTopCollapsibleMap
            ? `relative z-10 rounded-t-[28px] bg-[#eef2ff] dark:bg-[#0b0f22] ${
                effectiveTopMapHeightPx > 0
                  ? 'space-y-2.5 -mt-5 pt-2 px-0.5 shadow-[0_-10px_24px_-12px_rgba(15,23,42,0.2)] dark:shadow-[0_-10px_24px_-12px_rgba(0,0,0,0.6)] border-t border-white/90 dark:border-white/10'
                  : 'space-y-3 mt-0 pt-0 rounded-t-none bg-transparent dark:bg-transparent'
              }`
            : 'space-y-3'
        }
      >
        {showTopCollapsibleMap && effectiveTopMapHeightPx > 0 && (
          <div className="flex flex-col items-center pt-0.5 pb-0 select-none">
            <button
              type="button"
              onClick={handleSheetGripClick}
              onPointerDown={handleSheetGripPointerDown}
              onPointerMove={handleSheetGripPointerMove}
              onPointerUp={handleSheetGripPointerEnd}
              onPointerCancel={handleSheetGripPointerEnd}
              aria-label={
                topMapStage === 'half'
                  ? 'Expand map to 70% height or drag up to close'
                  : 'Collapse map'
              }
              title="Drag down for 70% map · Drag up or scroll to close"
              className="group w-full max-w-xs py-1 flex flex-col items-center cursor-grab active:cursor-grabbing touch-none focus:outline-none"
            >
              <span className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600 group-hover:bg-indigo-400 dark:group-hover:bg-indigo-400 transition-colors" />
            </button>
          </div>
        )}

      {/* Sticky Search Bar (Single line when idle; both expand full-width while typing or open) */}
      <div
        ref={searchDeckRef}
        data-testid="explore-sticky-search-deck"
        data-search-expanded={isSearchExpanded ? 'true' : 'false'}
        className="sticky top-14 z-20 rounded-2xl sm:rounded-3xl border border-white/95 dark:border-white/15 bg-white dark:bg-slate-900 p-2 sm:p-2.5 space-y-2.5 shadow-[0_12px_28px_-12px_rgba(37,56,142,0.18)]"
      >
        <div
          className={
            isSearchExpanded
              ? 'flex flex-col gap-2'
              : 'flex items-center gap-1.5 sm:gap-2'
          }
        >
          <div
            className={
              isSearchExpanded
                ? 'order-2 w-full grid grid-cols-1 gap-2'
                : 'flex-1 min-w-0 grid grid-cols-2 gap-1.5 sm:gap-2 items-center'
            }
          >
            {/* Work / Skill / Shop Input */}
            <div className="relative flex items-center min-w-0">
              <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-500 dark:text-indigo-400 absolute left-2.5 sm:left-3.5 top-1/2 -translate-y-1/2 pointer-events-none shrink-0" />
              <input
                ref={keywordInputRef}
                type="text"
                value={search}
                onFocus={() => {
                  setIsKeywordFocused(true);
                  setAreaDropdownOpen(false);
                  setIsAreaFocused(false);
                }}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === 'Escape') {
                    if (e.key === 'Enter') {
                      commitRecentSearch(search);
                    }
                    setIsKeywordFocused(false);
                    e.currentTarget.blur();
                  }
                }}
                onBlur={(e) => {
                  commitRecentSearch(search);
                  const next = e.relatedTarget as Node | null;
                  if (next && next === areaInputRef.current) {
                    setIsKeywordFocused(false);
                    return;
                  }
                  setIsKeywordFocused(false);
                }}
                placeholder={t.searchPlaceholder}
                aria-label="Search job title, shop, or skill"
                className={`w-full pl-8 sm:pl-10 pr-8 py-1.5 rounded-xl sm:rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 transition-colors ${
                  isSearchExpanded ? 'min-h-[42px] text-sm' : 'min-h-[40px] text-xs sm:text-sm'
                }`}
              />
              {search.length > 0 && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setSearch('');
                    if (isKeywordFocused) {
                      keywordInputRef.current?.focus();
                    }
                  }}
                  aria-label="Clear keyword search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Dedicated Area / Locality Search Box with Map Sync */}
            <div ref={areaInputBoxRef} className="relative min-w-0">
              <div className="relative flex items-center">
                <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-600 dark:text-amber-400 absolute left-2.5 sm:left-3.5 top-1/2 -translate-y-1/2 pointer-events-none shrink-0" />
                <input
                  ref={areaInputRef}
                  type="text"
                  value={areaInput}
                  onFocus={() => {
                    setIsAreaFocused(true);
                    setIsKeywordFocused(false);
                    setAreaDropdownOpen(true);
                  }}
                  onChange={(e) => {
                    setAreaInput(e.target.value);
                    setIsAreaFocused(true);
                    setAreaDropdownOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSubmitAreaQuery(areaInput);
                    } else if (e.key === 'Escape') {
                      finishSearchEditing();
                    }
                  }}
                  onBlur={(e) => {
                    const next = e.relatedTarget as Node | null;
                    if (next && areaInputBoxRef.current?.contains(next)) {
                      return;
                    }
                    setIsAreaFocused(false);
                    setAreaDropdownOpen(false);
                  }}
                  placeholder={isSearchExpanded ? 'Search area, locality, or city on map...' : 'Area / city...'}
                  aria-label="Search area or locality on map"
                  className={`w-full pl-8 sm:pl-10 rounded-xl sm:rounded-2xl border border-amber-200/90 dark:border-amber-500/30 bg-amber-50/40 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition-colors ${
                    isSearchExpanded
                      ? 'min-h-[42px] text-sm pr-24'
                      : 'min-h-[40px] text-xs sm:text-sm pr-14 sm:pr-20 py-1.5'
                  }`}
                />
                <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                  {(areaInput.length > 0 || searchAreaFocus) && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        handleClearSearchArea();
                        if (isAreaFocused || areaDropdownOpen) {
                          areaInputRef.current?.focus();
                        }
                      }}
                      aria-label="Clear searched area"
                      className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSubmitAreaQuery(areaInput)}
                    aria-label="Go to area on map"
                    className="min-h-[30px] px-2 sm:px-2.5 py-1 rounded-lg sm:rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shadow-sm"
                  >
                    <Compass className="w-3 h-3 shrink-0" />
                    <span className={isSearchExpanded ? 'inline' : 'hidden sm:inline'}>Go</span>
                  </button>
                </div>
              </div>

              {/* Area Suggestions Dropdown (Instant Local Areas + Google Places) */}
              {areaDropdownOpen && (
                <div
                  role="listbox"
                  aria-label="Area suggestions"
                  className="absolute z-40 left-0 right-0 mt-1.5 max-h-72 overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl py-1.5"
                >
                  <div className="px-3 py-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <span>{areaInput.trim() ? 'Matching Local Areas' : 'Popular Job Areas'}</span>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        finishSearchEditing();
                        onRequestLocation();
                      }}
                      className="text-blue-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1 font-semibold normal-case"
                    >
                      <Crosshair className="w-3 h-3" />
                      Use My GPS
                    </button>
                  </div>

                  {localAreaSuggestions.length > 0 ? (
                    localAreaSuggestions.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() =>
                          handleSelectAreaFocus({
                            label: item.label,
                            lat: item.lat,
                            lng: item.lng,
                            radiusKm: maxRadiusKm > 0 ? maxRadiusKm : 5,
                            source: item.source,
                          })
                        }
                        className="w-full text-left px-3 py-2 hover:bg-amber-50/80 dark:hover:bg-slate-800 flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="min-w-0 flex items-start gap-2">
                          <MapPin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                              {item.label}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {item.sublabel}
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] font-bold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {item.jobCount} {item.jobCount === 1 ? 'job' : 'jobs'}
                        </span>
                      </button>
                    ))
                  ) : (
                    <div className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
                      Press Go or Enter to filter & center map on &ldquo;{areaInput.trim()}&rdquo;
                    </div>
                  )}

                  {hasMapsKey && mapsApiKey.trim().length > 0 && debouncedAreaInput.trim().length >= 2 && (
                    <GooglePlacesAreaSuggestions
                      query={debouncedAreaInput}
                      languageCode={mapsLanguage}
                      onSelectPlace={handleSelectAreaFocus}
                    />
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Maximize / Minimize Secondary Controls Button (+ Done strip above inputs when expanded) */}
          <div className={isSearchExpanded ? 'order-1 flex items-center justify-between gap-2' : 'shrink-0'}>
            {isSearchExpanded && (
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 pl-1 truncate">
                {areaDropdownOpen ? 'Select area or type locality' : 'Full-width search'}
              </span>
            )}
            <div className="flex items-center gap-1.5 ml-auto shrink-0">
              {isSearchExpanded && (
                <button
                  type="button"
                  data-testid="explore-search-done"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (search.trim()) commitRecentSearch(search);
                    finishSearchEditing();
                  }}
                  className="min-h-[34px] px-3 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white text-xs font-semibold inline-flex items-center gap-1 shadow-sm hover:opacity-90 transition-opacity"
                >
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>Done</span>
                </button>
              )}
              {showTopCollapsibleMap && (
                <button
                  type="button"
                  data-testid="explore-map-toggle"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (topMapStage === 'closed') {
                      suppressAutoCloseUntilRef.current = Date.now() + 700;
                      if (typeof window !== 'undefined' && window.scrollY > 4) {
                        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
                      }
                      commitTopMapPct(TOP_MAP_HALF_PCT, false);
                    } else {
                      commitTopMapPct(0, false);
                    }
                  }}
                  aria-pressed={topMapStage !== 'closed'}
                  aria-label={topMapStage === 'closed' ? 'Open map' : 'Close map'}
                  title={topMapStage === 'closed' ? 'Open live map' : 'Close map'}
                  className={`${
                    isSearchExpanded ? 'min-h-[34px] px-2.5' : 'min-h-[40px] px-2.5 sm:px-3'
                  } rounded-xl sm:rounded-2xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                    topMapStage !== 'closed'
                      ? 'brand-border brand-soft'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5 shrink-0" />
                  <span className={isSearchExpanded ? 'inline' : 'hidden sm:inline'}>
                    {topMapStage === 'closed' ? 'Map' : 'Hide Map'}
                  </span>
                </button>
              )}
              <button
                type="button"
                data-testid="explore-controls-toggle"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setControlsExpanded((v) => !v)}
                aria-expanded={controlsExpanded}
                aria-label={
                  controlsExpanded
                    ? 'Minimize filters and view options'
                    : 'Maximize filters and view options'
                }
                title={controlsExpanded ? 'Minimize options' : 'Maximize filters, areas & view modes'}
                className={`${
                  isSearchExpanded ? 'min-h-[34px] px-2.5' : 'min-h-[40px] px-2.5 sm:px-3'
                } rounded-xl sm:rounded-2xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                  controlsExpanded || hasActiveFilters || savedOnly || viewMode !== 'cards'
                    ? 'brand-border brand-soft'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {controlsExpanded ? (
                  <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className={isSearchExpanded ? 'inline' : 'hidden sm:inline'}>
                  {controlsExpanded ? 'Minimize' : 'More'}
                </span>
                {!controlsExpanded && (advancedFilterCount > 0 || category !== 'all' || savedOnly || searchAreaFocus) && (
                  <span className="w-2 h-2 rounded-full bg-indigo-600 dark:bg-sky-400 shrink-0" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Always-Visible Compact Area & Range Bar (keeps map pins & job sets synced) */}
        <div
          data-testid="explore-range-strip"
          className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100/90 dark:border-slate-800/80 overflow-x-auto no-scrollbar"
        >
          <div className="flex items-center gap-1 shrink-0">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mr-0.5 inline-flex items-center gap-1 whitespace-nowrap">
              <Compass className="w-3 h-3 text-amber-600 dark:text-amber-400" />
              Range:
            </span>
            {AREA_RADIUS_OPTIONS.map((opt) => (
              <button
                key={opt.km}
                type="button"
                onClick={() => handleRadiusSelect(opt.km)}
                aria-pressed={maxRadiusKm === opt.km}
                className={`min-h-[28px] px-2.5 py-0.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition-all duration-150 ${
                  maxRadiusKm === opt.km
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-amber-100/80 dark:hover:bg-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            {searchAreaFocus && (
              <button
                type="button"
                onClick={handleClearSearchArea}
                title="Clear searched area"
                className="min-h-[26px] px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/60 border border-amber-300/80 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-[10px] font-bold inline-flex items-center gap-1 max-w-[140px] whitespace-nowrap"
              >
                <MapPin className="w-2.5 h-2.5 shrink-0" />
                <span className="truncate">{searchAreaFocus.label.split(',')[0]}</span>
                <X className="w-2.5 h-2.5 shrink-0" />
              </button>
            )}
            <span className="font-mono text-[10px] font-bold tabular-nums px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-sky-300 whitespace-nowrap">
              {allMappedJobsArray.length} {allMappedJobsArray.length === 1 ? 'pin' : 'pins'}
            </span>
          </div>
        </div>

        {/* Minimized-by-Default Controls Panel (View Switcher, Filters, Quick Areas, Categories) */}
        {controlsExpanded && (
          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Choose jobs page view"
                className="inline-flex items-center p-1 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 overflow-x-auto max-w-full"
              >
                {viewOptions.map((opt) => {
                  const active = viewMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      title={opt.title}
                      onClick={() => handleChangeViewMode(opt.id)}
                      className={`min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-all ${
                        active
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {opt.icon}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                aria-expanded={showFilters}
                className={`min-h-[38px] px-3 py-1.5 rounded-2xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors shrink-0 ${
                  showFilters || advancedFilterCount > 0
                    ? 'brand-border brand-soft'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Filters{advancedFilterCount > 0 ? ` (${advancedFilterCount})` : ''}
                </span>
                {showFilters ? (
                  <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                )}
              </button>
            </div>

        {/* Row 1.5: Quick Local Areas & Active Searched Area Radius Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {searchAreaFocus ? (
            <div className="flex flex-wrap items-center gap-2 w-full rounded-2xl border border-amber-200 dark:border-amber-700/60 bg-amber-50/75 dark:bg-amber-950/30 px-3 py-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-200">
                <MapPin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Map & Jobs Centered on: {searchAreaFocus.label}</span>
              </div>

              <div className="flex flex-wrap items-center gap-1 ml-auto">
                {AREA_RADIUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.km}
                    type="button"
                    onClick={() => handleRadiusSelect(opt.km)}
                    className={`min-h-[28px] px-2.5 py-0.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition-colors ${
                      maxRadiusKm === opt.km
                        ? 'bg-amber-600 text-white shadow-sm'
                        : 'bg-white/90 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-amber-200 dark:border-slate-700 hover:bg-amber-100/70'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleClearSearchArea}
                  className="min-h-[28px] px-2.5 py-0.5 rounded-xl text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <X className="w-3 h-3" />
                  Clear Area
                </button>
              </div>
            </div>
          ) : (
            areaDirectoryQuickChips.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 w-full">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 shrink-0 mr-0.5">
                  <MapPin className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                  Quick Areas:
                </span>
                {areaDirectoryQuickChips.map((area) => (
                  <button
                    key={area.id}
                    type="button"
                    onClick={() =>
                      handleSelectAreaFocus({
                        label: area.label,
                        lat: area.lat,
                        lng: area.lng,
                        radiusKm: 5,
                        source: area.source,
                      })
                    }
                    className="min-h-[30px] px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/80 hover:border-amber-400 hover:bg-amber-50/70 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <span>{area.label.split(',')[0]}</span>
                    {area.jobCount > 0 && (
                      <span className="font-mono text-[10px] text-indigo-600 dark:text-indigo-400 font-bold">
                        {area.jobCount}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )
          )}
        </div>

        {/* Collapsible Advanced Filters & Presets Drawer */}
        {showFilters && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={payPeriod}
                onChange={(e) => setPayPeriod(e.target.value as 'all' | PayUnit)}
                aria-label="Filter by pay cycle"
                className="min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Pay Cycles</option>
                <option value="hourly">Hourly</option>
                <option value="daily">Daily</option>
                <option value="monthly">Monthly</option>
                <option value="fixed">Fixed</option>
              </select>

              <select
                value={maxRadiusKm}
                onChange={(e) => setMaxRadiusKm(Number(e.target.value))}
                aria-label="Distance radius"
                className="min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200"
              >
                <option value={0}>{t.anyDistance}</option>
                <option value={3}>Within 3 km</option>
                <option value={8}>Within 8 km</option>
                <option value={20}>Within 20 km</option>
                <option value={50}>Within 50 km</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as 'nearest' | 'highest_pay' | 'newest')
                }
                aria-label="Sort listings"
                className="min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200"
              >
                <option value="nearest">Sort: Nearest</option>
                <option value="highest_pay">Sort: Highest Pay</option>
                <option value="newest">Sort: Newest</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyQuickPreset('nearby_verified')}
                className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  isPresetNearbyVerified
                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <BadgeCheck className="w-3.5 h-3.5" />
                Nearby Verified
              </button>
              <button
                type="button"
                onClick={() => applyQuickPreset('high_pay')}
                className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  isPresetHighPay
                    ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Flame className="w-3.5 h-3.5" />
                High Pay
              </button>
              <button
                type="button"
                onClick={() => applyQuickPreset('today_shifts')}
                className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  isPresetTodayShifts
                    ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                Today&apos;s Shifts
              </button>
              <button
                type="button"
                onClick={() => applyQuickPreset('escrow_funded')}
                className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  isPresetEscrowFunded
                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Escrow Funded
              </button>
              <label className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => setVerifiedOnly(e.target.checked)}
                />
                {t.verifiedOnly}
              </label>
            </div>

            {recentSearches.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <span className="text-[11px] font-semibold text-slate-400 inline-flex items-center gap-1 shrink-0 mr-1">
                  <History className="w-3 h-3" />
                  Recent:
                </span>
                {recentSearches.map((term) => (
                  <span
                    key={term}
                    className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-700 dark:text-slate-200 shrink-0"
                  >
                    <button
                      type="button"
                      onClick={() => setSearch(term)}
                      className="px-2.5 py-1 font-medium hover:text-blue-600 dark:hover:text-blue-400 whitespace-nowrap"
                    >
                      {term}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeRecentSearch(term)}
                      aria-label={`Remove recent search ${term}`}
                      className="pr-1.5 pl-0.5 py-1 text-slate-400 hover:text-red-500"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                <button
                  type="button"
                  onClick={clearRecentSearches}
                  className="text-[11px] font-semibold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 ml-1 whitespace-nowrap shrink-0"
                >
                  Clear
                </button>
              </div>
            )}
          </div>
        )}

        {/* Row 2: Always-visible Category Tabs + Saved + Live Count */}
        <div className="flex items-center justify-between gap-3 flex-wrap pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                { key: 'all', label: t.allCategories },
                { key: 'shops', label: t.catShops },
                { key: 'delivery', label: t.catDelivery },
                { key: 'cleaning', label: t.catCleaning },
                { key: 'trades', label: t.catTrades },
                { key: 'office', label: t.catOffice },
                { key: 'other', label: 'Other' },
              ] as const
            ).map((cat) => (
              <button
                key={cat.key}
                type="button"
                onClick={() => setCategory(cat.key)}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  category === cat.key
                    ? 'brand-soft font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setSavedOnly((v) => !v)}
              className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                savedOnly
                  ? 'brand-border brand-soft font-semibold'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${savedOnly ? 'fill-current' : ''}`} />
              Saved ({savedJobIds.size})
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs font-semibold brand-text hover:underline whitespace-nowrap"
              >
                Reset
              </button>
            )}
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
              {jobsWithDistance.length} open
            </span>
          </div>
        </div>
          </div>
        )}
      </div>

      {/* Job Map Spotlight Bar (shown when extra controls are maximized) */}
      {controlsExpanded && !loading && jobsWithDistance.length > 0 && (
        <div
          data-testid="explore-next-job-bar"
          className="rounded-2xl border border-indigo-200/80 dark:border-indigo-500/30 bg-gradient-to-r from-indigo-50/90 via-white to-sky-50/80 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/40 px-3.5 py-2.5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
        >
          <div className="min-w-0 flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <MapPin className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              {activeSpotItem ? (
                <>
                  <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono tabular-nums">
                      Spotted {activeSpotIndex + 1} / {jobsWithDistance.length}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{activeSpotItem.job.address || activeSpotItem.job.city}</span>
                    {activeSpotItem.distanceKm !== null && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatDistance(activeSpotItem.distanceKm, workPrefs.showDistanceInMeters)}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                    {activeSpotItem.job.title} — {activeSpotItem.job.shopName}
                  </div>
                </>
              ) : (
                <>
                  <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                    Auto Map Locator · {jobsWithDistance.length}{' '}
                    {jobsWithDistance.length === 1 ? 'job ready' : 'jobs ready'}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 truncate">
                    Tap <span className="font-bold">Next Job</span> to automatically jump the map to each job&apos;s exact location.
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
            <button
              type="button"
              onClick={() => handleStepJobOnHome(-1)}
              aria-label="Previous job on map"
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              onClick={() => handleStepJobOnHome(1)}
              className="brand-btn min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shadow-sm"
            >
              <span>Next Job</span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            </button>
            {activeSpotItem && (
              <button
                type="button"
                onClick={() => onSelectJob(activeSpotItem.job)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-500/40 bg-indigo-50/70 dark:bg-indigo-950/50 text-xs font-bold text-indigo-700 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 whitespace-nowrap"
              >
                Open
              </button>
            )}
          </div>
        </div>
      )}

      {/* Job Sets Header / Open Group Back Bar (Cards & List & Split modes) */}
      {(viewMode === 'cards' || viewMode === 'list' || viewMode === 'split') && !loading && (
        <div className="flex items-center justify-between gap-2.5 flex-wrap px-1 pt-0.5">
          {category !== 'all' && activeJobGroup ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setCategory('all')}
                data-testid="explore-back-to-sets"
                className="min-h-[36px] px-3 py-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 shadow-xs transition active:scale-95 shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>All Sets</span>
              </button>
              <div className="min-w-0">
                <h2 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                  {activeJobGroup.label} Set
                </h2>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {jobsWithDistance.length} {jobsWithDistance.length === 1 ? 'job' : 'jobs'} in this group ·{' '}
                  {allMappedJobsArray.length} total pins on map
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200/70 dark:border-blue-500/30 flex items-center justify-center shrink-0">
                <FolderKanban className="w-4 h-4 brand-text" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate leading-tight">
                  {showJobSetsOverview ? 'Job Sets by Type' : 'All Matching Jobs'}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {showJobSetsOverview
                    ? `${jobCategoryGroups.length} sets · ${allMappedJobsArray.length} total pins${maxRadiusKm > 0 ? ` within ${maxRadiusKm} km` : ''}`
                    : `${jobsWithDistance.length} open jobs${maxRadiusKm > 0 ? ` within ${maxRadiusKm} km` : ''}`}
                </p>
              </div>
            </div>
          )}

          {(viewMode === 'cards' || viewMode === 'list') &&
            category === 'all' &&
            search.trim().length === 0 &&
            !savedOnly && (
              <div
                role="group"
                aria-label="Toggle sets or all jobs"
                className="inline-flex items-center p-0.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xs shrink-0"
              >
                <button
                  type="button"
                  data-testid="explore-display-mode-sets"
                  onClick={() => setGroupDisplayMode('sets')}
                  className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-all ${
                    groupDisplayMode === 'sets'
                      ? 'brand-btn shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <FolderKanban className="w-3 h-3" />
                  Sets ({jobCategoryGroups.length})
                </button>
                <button
                  type="button"
                  data-testid="explore-display-mode-all"
                  onClick={() => setGroupDisplayMode('all')}
                  className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-all ${
                    groupDisplayMode === 'all'
                      ? 'brand-btn shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <LayoutGrid className="w-3 h-3" />
                  All ({allInRangeResult.items.length})
                </button>
              </div>
            )}
        </div>
      )}

      {/* Main Content Area — Job Sets Overview + 4 Clear Views */}
      {viewMode === 'cards' && (
        <div>
          {loading ? (
            <ExploreCardsSkeleton count={6} />
          ) : showJobSetsOverview ? (
            jobCategoryGroups.length === 0 ? (
              renderEmptyState()
            ) : (
              <div
                key={`cards-sets-${savedOnly ? 'saved' : 'all'}`}
                data-testid="explore-job-sets-grid"
                className="job-stagger-grid grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 gap-4"
              >
                {jobCategoryGroups.map((group) => {
                  const Icon = GROUP_ICON_MAP[group.id] || Store;
                  const pinStyle = CATEGORY_PIN_STYLES[group.id] || CATEGORY_PIN_STYLES.other;
                  const accent = isDark ? pinStyle.accentDarkHex : pinStyle.accentHex;
                  return (
                    <button
                      key={group.id}
                      type="button"
                      data-testid={`job-set-card-${group.id}`}
                      data-map-pull-zone="true"
                      onClick={() => {
                        if (Date.now() < skipNextCardClickUntilRef.current) return;
                        setCategory(group.id);
                      }}
                      className="text-left glass-3d-card shine-card-3d job-card-animated rounded-3xl border border-white/95 dark:border-white/15 hover:border-indigo-300 dark:hover:border-sky-400/50 p-4 sm:p-5 flex flex-col justify-between gap-3 cursor-pointer group"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-md shrink-0 transition-transform duration-200 group-hover:scale-105"
                            style={{ backgroundColor: accent }}
                          >
                            <Icon className="w-5 h-5" />
                          </span>
                          <div className="min-w-0">
                            <h3 className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
                              {group.label}
                            </h3>
                            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                              {group.count} {group.count === 1 ? 'open job' : 'open jobs'}
                              {group.nearestKm !== null
                                ? ` · from ${formatDistance(group.nearestKm, workPrefs.showDistanceInMeters)}`
                                : ''}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-xs font-extrabold tabular-nums px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white">
                          {group.count}
                        </span>
                      </div>

                      {group.previewTitles.length > 0 && (
                        <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                          {group.previewTitles.map((title) => (
                            <div key={title} className="truncate flex items-center gap-1.5">
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: accent }}
                              />
                              <span className="truncate">{title}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0 flex-wrap">
                          {group.maxPay > 0 && (
                            <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                              ₹{group.minPay > 0 && group.minPay !== group.maxPay ? `${group.minPay}–` : ''}
                              {group.maxPay}/{group.payUnitLabel}
                            </span>
                          )}
                          {group.verifiedCount > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold brand-text">
                              <BadgeCheck className="w-3 h-3" />
                              {group.verifiedCount}
                            </span>
                          )}
                          {group.escrowCount > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                              <ShieldCheck className="w-3 h-3" />
                              {group.escrowCount}
                            </span>
                          )}
                        </div>
                        <span className="font-bold brand-text whitespace-nowrap inline-flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
                          Open Set
                          <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )
          ) : jobsWithDistance.length === 0 ? (
            renderEmptyState()
          ) : (
            <>
              <div
                key={`cards-jobs-${category}-${savedOnly ? 'saved' : 'all'}`}
                data-testid="explore-jobs-cards-grid"
                className="job-stagger-grid grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4"
              >
                {visibleJobsWithDistance.map(({ job, distanceKm }) => renderJobCard(job, distanceKm))}
              </div>
              {hasMoreJobsToRender && (
                <div ref={loadMoreSentinelRef} className="pt-4 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleJobLimit((prev) => prev + 24)}
                    className="btn-3d-surface min-h-[40px] px-4 py-2 rounded-2xl text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    Show more jobs ({jobsWithDistance.length - visibleJobLimit} remaining)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {viewMode === 'list' && (
        <div>
          {loading ? (
            <ExploreListSkeleton count={5} />
          ) : showJobSetsOverview ? (
            jobCategoryGroups.length === 0 ? (
              renderEmptyState()
            ) : (
              <div
                key={`list-sets-${savedOnly ? 'saved' : 'all'}`}
                data-testid="explore-job-sets-list"
                className="job-stagger-list space-y-2.5"
              >
                {jobCategoryGroups.map((group) => {
                  const Icon = GROUP_ICON_MAP[group.id] || Store;
                  const pinStyle = CATEGORY_PIN_STYLES[group.id] || CATEGORY_PIN_STYLES.other;
                  const accent = isDark ? pinStyle.accentDarkHex : pinStyle.accentHex;
                  return (
                    <button
                      key={group.id}
                      type="button"
                      data-map-pull-zone="true"
                      onClick={() => {
                        if (Date.now() < skipNextCardClickUntilRef.current) return;
                        setCategory(group.id);
                      }}
                      className="w-full text-left job-list-row-animated rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300 dark:hover:border-sky-500/40 px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 transition-transform duration-200 group-hover:scale-105"
                          style={{ backgroundColor: accent }}
                        >
                          <Icon className="w-4.5 h-4.5" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                            {group.label}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {group.count} {group.count === 1 ? 'job' : 'jobs'}
                            {group.previewTitles[0] ? ` · ${group.previewTitles[0]}` : ''}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold brand-text whitespace-nowrap inline-flex items-center gap-1 shrink-0 job-card-cta-arrow">
                        Open ({group.count})
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  );
                })}
              </div>
            )
          ) : jobsWithDistance.length === 0 ? (
            renderEmptyState()
          ) : (
            <>
              <div
                key={`list-jobs-${category}-${savedOnly ? 'saved' : 'all'}`}
                data-testid="explore-jobs-list"
                className="job-stagger-list space-y-2"
              >
                {visibleJobsWithDistance.map(({ job, distanceKm }) => renderCompactListRow(job, distanceKm))}
              </div>
              {hasMoreJobsToRender && (
                <div ref={loadMoreSentinelRef} className="pt-3 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleJobLimit((prev) => prev + 30)}
                    className="btn-3d-surface min-h-[38px] px-4 py-1.5 rounded-2xl text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    Show more rows ({jobsWithDistance.length - visibleJobLimit} remaining)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {viewMode === 'split' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Interactive Map Column (Shown first on mobile Split or right on desktop Split) */}
          <div
            ref={mapSectionRef}
            className="lg:col-span-6 lg:order-2 lg:sticky lg:top-20 h-[420px] lg:h-[calc(100vh-140px)] min-h-[420px]"
          >
            <JobsMap
              jobs={mapJobsForClustering}
              selectedJobId={activePinJobId}
              onSelectJob={handleMapSelectJob}
              onPreviewJobChange={handleMapPreviewJobChange}
              userCoords={userCoords}
              isDark={isDark}
              mapId={mapId}
              mapsApiKey={mapsApiKey}
              mapsLanguage={mapsLanguage}
              hasMapsKey={hasMapsKey}
              isAdmin={isAdmin}
              locating={locatingGps}
              onRequestLocation={onRequestLocation}
              onSwitchToFullMap={handleSwitchToFullMap}
              switchLabel="Full Map"
              onResetFilters={mapOnResetFilters}
              focusJobTick={focusJobTick}
              searchAreaFocus={searchAreaFocus}
              areaFocusTick={areaFocusTick}
              onClearSearchArea={handleClearSearchArea}
              activeRadiusKm={maxRadiusKm}
              highlightCategory={mapHighlightCategory}
            />
          </div>

          {/* Job List Column */}
          <div className="lg:col-span-6 lg:order-1 space-y-3">
            {loading ? (
              <ExploreCardsSkeleton count={3} />
            ) : jobsWithDistance.length === 0 ? (
              renderEmptyState()
            ) : (
              <>
                <div
                  key={`split-jobs-${category}-${savedOnly ? 'saved' : 'all'}`}
                  data-testid="explore-jobs-split-list"
                  className="job-stagger-list space-y-3"
                >
                  {visibleJobsWithDistance.map(({ job, distanceKm }) => renderJobCard(job, distanceKm))}
                </div>
                {hasMoreJobsToRender && (
                  <div ref={loadMoreSentinelRef} className="pt-3 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setVisibleJobLimit((prev) => prev + 24)}
                      className="btn-3d-surface min-h-[38px] px-4 py-1.5 rounded-2xl text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      Show more jobs ({jobsWithDistance.length - visibleJobLimit} remaining)
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {viewMode === 'map' && (
        <div
          ref={mapSectionRef}
          className="h-[calc(100dvh-295px)] min-h-[390px] sm:h-[calc(100vh-220px)] sm:min-h-[500px] max-h-[760px]"
        >
          <JobsMap
            jobs={mapJobsForClustering}
            selectedJobId={activePinJobId}
            onSelectJob={handleMapSelectJob}
            onPreviewJobChange={handleMapPreviewJobChange}
            userCoords={userCoords}
            isDark={isDark}
            mapId={mapId}
            mapsApiKey={mapsApiKey}
            mapsLanguage={mapsLanguage}
            hasMapsKey={hasMapsKey}
            isAdmin={isAdmin}
            locating={locatingGps}
            onRequestLocation={onRequestLocation}
            onShowList={handleSwitchToCards}
            onResetFilters={mapOnResetFilters}
            focusJobTick={focusJobTick}
            searchAreaFocus={searchAreaFocus}
            areaFocusTick={areaFocusTick}
            onClearSearchArea={handleClearSearchArea}
            activeRadiusKm={maxRadiusKm}
            highlightCategory={mapHighlightCategory}
          />
        </div>
      )}

      {/* Movable Floating Post Job Button — shown only for non-worker hiring modes */}
      {canPostJobs && (
        <MovablePostJobFab
          label={t.postJob}
          activeIdentity={activeNetworkIdentity}
          onPostJob={onOpenPostJob}
        />
      )}
      </div>
    </div>
  );
};
