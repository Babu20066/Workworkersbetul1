import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Loader2, LocateFixed, MapPin, RefreshCw, Search, X } from 'lucide-react';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import { requestResilientLiveLocation, type Coordinates } from '../utils/geo';
import {
  isPlaceholderAddress,
  mergePinnedLocationFields,
  type LocationFieldCustomFlags,
  type ReverseGeocodeFields,
} from '../utils/jobFormAssist';
import { useDebouncedCallback } from '../hooks/useDebouncedValue';

interface LocationPickerProps {
  coords: Coordinates;
  address: string;
  city: string;
  landmark: string;
  onChange: (next: {
    lat: number;
    lng: number;
    address: string;
    city: string;
    landmark: string;
  }) => void;
  isDark: boolean;
  languageCode?: string;
  mapId?: string;
  mapsApiKey?: string;
  hasMapsKey?: boolean;
}

function createPinMarkerIcon() {
  const dot = document.createElement('div');
  dot.style.width = '20px';
  dot.style.height = '20px';
  dot.style.borderRadius = '9999px';
  dot.style.backgroundColor = '#1D4ED8';
  dot.style.border = '3px solid #FFFFFF';
  dot.style.boxShadow = '0 4px 12px rgba(15, 23, 42, 0.35)';

  return L.divIcon({
    html: dot,
    className: 'rozgarmap-picker-pin',
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}

const PickerStatusMonitor: React.FC<{ onFatalError: () => void }> = ({ onFatalError }) => {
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

const PickerCapabilitiesGuard: React.FC<{
  onReadyChange: (ready: boolean) => void;
  onUnavailable: () => void;
}> = ({ onReadyChange, onUnavailable }) => {
  const map = useMap('post-job-location-picker-map');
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

const PickerCameraController: React.FC<{ coords: Coordinates; zoomTick: number }> = ({
  coords,
  zoomTick,
}) => {
  const map = useMap('post-job-location-picker-map');
  useEffect(() => {
    if (!map) return;
    map.panTo({ lat: coords.lat, lng: coords.lng });
  }, [map, coords.lat, coords.lng]);

  useEffect(() => {
    if (!map || zoomTick === 0) return;
    map.panTo({ lat: coords.lat, lng: coords.lng });
    map.setZoom(15);
  }, [map, zoomTick, coords.lat, coords.lng]);

  return null;
};

const PlacesAddressSearch: React.FC<{
  languageCode: string;
  onPlacePicked: (picked: {
    lat: number;
    lng: number;
    address: string;
    city: string;
    landmark: string;
  }) => void;
}> = ({ languageCode, onPlacePicked }) => {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [fetchingDetails, setFetchingDetails] = useState(false);
  const { suggestions, isLoading, error, retry, resetSession } = useAutocompleteSuggestions(
    query,
    languageCode
  );

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      setFetchingDetails(true);
      try {
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'addressComponents'],
        });
        const loc = place.location;
        if (loc) {
          const rawLat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
          const rawLng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
          const lat = Number(rawLat.toFixed(6));
          const lng = Number(rawLng.toFixed(6));
          const locality =
            place.addressComponents?.find(
              (c) => c.types.includes('locality') || c.types.includes('administrative_area_level_2')
            )?.longText || '';
          const state =
            place.addressComponents?.find((c) => c.types.includes('administrative_area_level_1'))
              ?.longText || '';
          const subloc =
            place.addressComponents?.find(
              (c) =>
                c.types.includes('sublocality_level_2') ||
                c.types.includes('sublocality_level_1') ||
                c.types.includes('neighborhood')
            )?.longText || '';
          const cityStr = [locality, state].filter(Boolean).join(', ');
          const formatted =
            place.formattedAddress ||
            place.displayName ||
            suggestion.placePrediction.text.text ||
            '';
          const landmarkSeed = place.displayName || subloc;
          const landmarkStr =
            landmarkSeed && landmarkSeed.toLowerCase() !== locality.toLowerCase()
              ? (/^near\s+/i.test(landmarkSeed) ? landmarkSeed : `Near ${landmarkSeed}`).slice(
                  0,
                  140
                )
              : '';
          onPlacePicked({
            lat,
            lng,
            address: formatted.slice(0, 240),
            city: cityStr.slice(0, 80),
            landmark: landmarkStr,
          });
        }
        setQuery('');
        resetSession();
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
        setFetchingDetails(false);
      }
    },
    [placesLib, onPlacePicked, resetSession]
  );

  return (
    <div className="relative">
      <div className="relative flex items-center">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search street, market, or landmark (e.g. Ganj Betul)..."
          aria-label="Search worksite address"
          className="w-full pl-8 pr-8 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        />
        {(isLoading || fetchingDetails) && (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 absolute right-3" />
        )}
        {!isLoading && !fetchingDetails && query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              resetSession();
            }}
            aria-label="Clear address search"
            className="absolute right-2.5 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-1 px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2"
        >
          <span>Address suggestions unavailable right now.</span>
          <button type="button" onClick={retry} className="underline font-semibold shrink-0">
            Retry
          </button>
        </div>
      )}

      {suggestions.length > 0 && (
        <ul className="absolute z-30 left-0 right-0 mt-1 max-h-48 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl divide-y divide-slate-100 dark:divide-slate-800">
          {suggestions.map((suggestion) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            return (
              <li key={pred.placeId || pred.text.text}>
                <button
                  type="button"
                  onClick={() => void handleSelectSuggestion(suggestion)}
                  className="w-full text-left px-3 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-slate-800 flex items-start gap-2"
                >
                  <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                  <span className="line-clamp-2">{pred.text.text}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

const LeafletLocationCanvas: React.FC<{
  coords: Coordinates;
  isDark: boolean;
  onMovePin: (lat: number, lng: number) => void;
}> = React.memo(({ coords, isDark, onMovePin }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onMovePinRef = useRef(onMovePin);
  onMovePinRef.current = onMovePin;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let alive = true;

    const map = L.map(containerRef.current, {
      center: [coords.lat, coords.lng],
      zoom: 14,
      preferCanvas: true,
      zoomControl: true,
      zoomAnimation: true,
      fadeAnimation: true,
      markerZoomAnimation: true,
      attributionControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const marker = L.marker([coords.lat, coords.lng], {
      icon: createPinMarkerIcon(),
      draggable: true,
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      onMovePinRef.current(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      const lat = Number(e.latlng.lat.toFixed(6));
      const lng = Number(e.latlng.lng.toFixed(6));
      marker.setLatLng([lat, lng]);
      onMovePinRef.current(lat, lng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    let lastW = 0;
    let lastH = 0;
    let roTimer = 0;
    let roRaf = 0;

    const safeInvalidate = () => {
      const internal = map as unknown as {
        _loaded?: boolean;
        _mapPane?: HTMLElement;
        _container?: HTMLElement;
      };
      const node = containerRef.current;
      if (!alive || !node || !internal._loaded || !internal._mapPane || !internal._container) return;
      const w = node.clientWidth;
      const h = node.clientHeight;
      if (w <= 0 || h <= 0 || (w === lastW && h === lastH)) return;
      lastW = w;
      lastH = h;
      try {
        map.invalidateSize({ animate: false });
      } catch {
        // Ignore transient measurements during unmount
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
      if (roTimer) window.clearTimeout(roTimer);
      if (roRaf) window.cancelAnimationFrame(roRaf);
      ro?.disconnect();
      try {
        map.stop();
        map.off();
        (map as unknown as { _onZoomTransitionEnd?: () => void })._onZoomTransitionEnd = () => {};
        map.remove();
      } catch {
        // Ignore cleanup errors if DOM already detached
      }
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;
    const internal = map as unknown as { _loaded?: boolean; _mapPane?: HTMLElement };
    if (!internal._loaded || !internal._mapPane) return;
    marker.setLatLng([coords.lat, coords.lng]);
    map.panTo([coords.lat, coords.lng], { animate: false });
  }, [coords.lat, coords.lng]);

  return (
    <div
      ref={containerRef}
      data-testid="location-picker-leaflet-canvas"
      className={`w-full h-full z-0 ${isDark ? 'brightness-90 contrast-105' : ''}`}
      aria-label="Interactive worksite pin map"
    />
  );
});

const LocationPickerInner: React.FC<LocationPickerProps> = ({
  coords,
  address,
  city,
  landmark,
  onChange,
  isDark,
  languageCode = 'en',
  mapId,
  mapsApiKey = '',
  hasMapsKey = false,
}) => {
  const [locating, setLocating] = useState(false);
  const [reversingPin, setReversingPin] = useState(false);
  const [mapsFailed, setMapsFailed] = useState<boolean>(() =>
    Boolean(
      typeof window !== 'undefined' &&
        (window as unknown as { __gmpQuotaExceeded?: boolean }).__gmpQuotaExceeded
    )
  );
  const [advancedMarkersReady, setAdvancedMarkersReady] = useState(false);
  const [zoomTick, setZoomTick] = useState(0);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);
  const [pendingPinnedGeo, setPendingPinnedGeo] = useState<ReverseGeocodeFields | null>(null);
  // Local isolated draft state prevents re-rendering parent PostJobModal on every keystroke
  const [draftAddress, setDraftAddress] = useState(address);
  const [draftCity, setDraftCity] = useState(city);
  const [draftLandmark, setDraftLandmark] = useState(landmark);

  useEffect(() => {
    setDraftAddress(address);
  }, [address]);
  useEffect(() => {
    setDraftCity(city);
  }, [city]);
  useEffect(() => {
    setDraftLandmark(landmark);
  }, [landmark]);

  const flushTextToParent = useDebouncedCallback(
    (next: { address: string; city: string; landmark: string }) => {
      const cur = latestPropsRef.current;
      cur.onChange({
        lat: cur.coords.lat,
        lng: cur.coords.lng,
        address: next.address,
        city: next.city,
        landmark: next.landmark,
      });
    },
    300
  );

  const resolvedKey = mapsApiKey.trim();
  const mapsLang = languageCode === 'hinglish' ? 'en' : languageCode || 'en';
  const defaultCityRef = useRef(city || 'Betul, Madhya Pradesh');
  const customizedRef = useRef<LocationFieldCustomFlags>({
    address: !isPlaceholderAddress(address),
    city: false,
    landmark: Boolean(landmark && landmark.trim().length > 0),
  });
  const reverseAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      reverseAbortRef.current?.abort();
    };
  }, []);

  const handlePickerUnavailable = useCallback(() => {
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
    const onMapConfigError = () => handlePickerUnavailable();
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    window.addEventListener('gmp-map-config-error', onMapConfigError);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
      window.removeEventListener('gmp-map-config-error', onMapConfigError);
    };
  }, [handlePickerUnavailable]);

  const useGoogleMaps = Boolean(hasMapsKey && resolvedKey && !mapsFailed);

  const latestPropsRef = useRef({ coords, address, city, landmark, onChange, languageCode });
  latestPropsRef.current = { coords, address, city, landmark, onChange, languageCode };

  const reverseGeocodeCoordinates = useCallback(async (lat: number, lng: number) => {
    reverseAbortRef.current?.abort();
    const controller = new AbortController();
    reverseAbortRef.current = controller;
    setReversingPin(true);
    setPendingPinnedGeo(null);

    try {
      const langParam = latestPropsRef.current.languageCode === 'hi' ? 'hi' : 'en';
      const resp = await fetch(
        `/api/geo/reverse?lat=${encodeURIComponent(lat.toFixed(6))}&lng=${encodeURIComponent(
          lng.toFixed(6)
        )}&lang=${encodeURIComponent(langParam)}`,
        {
          headers: { 'X-Requested-With': 'fetch' },
          signal: controller.signal,
        }
      );
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        ok?: boolean;
        address?: string;
        city?: string;
        landmark?: string;
      };
      if (!data?.ok || controller.signal.aborted) return;

      const incoming: ReverseGeocodeFields = {
        address: String(data.address || '').trim(),
        city: String(data.city || '').trim(),
        landmark: String(data.landmark || '').trim(),
      };
      if (!incoming.address && !incoming.city && !incoming.landmark) return;

      const cur = latestPropsRef.current;
      const merged = mergePinnedLocationFields({
        current: { address: cur.address, city: cur.city, landmark: cur.landmark },
        customized: customizedRef.current,
        incoming,
        defaultCity: defaultCityRef.current,
      });

      if (merged.updatedKeys.length > 0) {
        cur.onChange({
          lat,
          lng,
          address: merged.next.address || cur.address,
          city: merged.next.city || cur.city,
          landmark: merged.next.landmark,
        });
      }

      if (merged.skippedCustomKeys.length > 0) {
        setPendingPinnedGeo(incoming);
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
    } finally {
      if (!controller.signal.aborted) {
        setReversingPin(false);
      }
    }
  }, []);

  const handleMovePin = useCallback(
    (lat: number, lng: number) => {
      flushTextToParent.cancel();
      const cur = latestPropsRef.current;
      const nextAddress =
        customizedRef.current.address && !isPlaceholderAddress(cur.address)
          ? cur.address
          : cur.address && !isPlaceholderAddress(cur.address)
          ? cur.address
          : `Pinned Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`;

      cur.onChange({
        lat,
        lng,
        address: nextAddress,
        city: cur.city,
        landmark: cur.landmark,
      });
      void reverseGeocodeCoordinates(lat, lng);
    },
    [reverseGeocodeCoordinates]
  );

  const handleUseGPS = async () => {
    setLocating(true);
    setGpsStatusMsg(null);
    try {
      const res = await requestResilientLiveLocation();
      if (res.ok && res.coords) {
        const { lat, lng } = res.coords;
        const cur = latestPropsRef.current;
        cur.onChange({
          lat,
          lng,
          address: cur.address || `GPS Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
          city: cur.city || defaultCityRef.current,
          landmark: cur.landmark,
        });
        setZoomTick((n) => n + 1);
        void reverseGeocodeCoordinates(lat, lng);
      } else {
        setGpsStatusMsg(res.message);
      }
    } finally {
      setLocating(false);
    }
  };

  const applyPendingPinnedAddress = () => {
    if (!pendingPinnedGeo) return;
    flushTextToParent.cancel();
    const cur = latestPropsRef.current;
    customizedRef.current = { address: false, city: false, landmark: false };
    cur.onChange({
      lat: cur.coords.lat,
      lng: cur.coords.lng,
      address: pendingPinnedGeo.address || cur.address,
      city: pendingPinnedGeo.city || cur.city,
      landmark: pendingPinnedGeo.landmark || cur.landmark,
    });
    setPendingPinnedGeo(null);
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
        <MapPin className="w-3.5 h-3.5 brand-text shrink-0" />
        Tap anywhere on the Map, drag the pin, or tap Near Me — Street Address, City &amp; Landmark auto-fill automatically (unless customized).
      </p>
      {gpsStatusMsg && (
        <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-lg px-3 py-2">
          {gpsStatusMsg}
        </p>
      )}

      {useGoogleMaps ? (
        <APIProvider
          key={resolvedKey}
          apiKey={resolvedKey}
          language={mapsLang}
          region="IN"
          libraries={['marker', 'places']}
        >
          <PickerStatusMonitor onFatalError={handlePickerUnavailable} />
          <PlacesAddressSearch
            languageCode={mapsLang}
            onPlacePicked={(picked) => {
              const merged = mergePinnedLocationFields({
                current: { address, city, landmark },
                customized: customizedRef.current,
                incoming: {
                  address: picked.address,
                  city: picked.city,
                  landmark: picked.landmark,
                },
                defaultCity: defaultCityRef.current,
              });
              onChange({
                lat: picked.lat,
                lng: picked.lng,
                address: merged.next.address || picked.address || address,
                city: merged.next.city || picked.city || city || defaultCityRef.current,
                landmark: merged.next.landmark || landmark,
              });
              setPendingPinnedGeo(
                merged.skippedCustomKeys.length > 0
                  ? { address: picked.address, city: picked.city, landmark: picked.landmark }
                  : null
              );
              setZoomTick((n) => n + 1);
            }}
          />
          <div className="isolate h-56 w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 relative">
            <GoogleMap
              id="post-job-location-picker-map"
              mapId={mapId || 'DEMO_MAP_ID'}
              defaultCenter={coords}
              defaultZoom={14}
              gestureHandling="greedy"
              disableDefaultUI={false}
              streetViewControl={false}
              mapTypeControl={false}
              fullscreenControl={false}
              colorScheme={isDark ? 'DARK' : 'LIGHT'}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{ width: '100%', height: '100%' }}
              className="w-full h-full"
              onClick={(e) => {
                const ll = e.detail.latLng;
                if (!ll) return;
                handleMovePin(Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6)));
              }}
            >
              <PickerCapabilitiesGuard
                onReadyChange={setAdvancedMarkersReady}
                onUnavailable={handlePickerUnavailable}
              />
              <PickerCameraController coords={coords} zoomTick={zoomTick} />
              {advancedMarkersReady && (
                <AdvancedMarker
                  position={coords}
                  draggable
                  title="Worksite pin (drag to adjust)"
                  onDragEnd={(e) => {
                    const ll = e.latLng;
                    if (!ll) return;
                    handleMovePin(
                      Number(ll.lat().toFixed(6)),
                      Number(ll.lng().toFixed(6))
                    );
                  }}
                >
                  <Pin background="#1D4ED8" borderColor="#FFFFFF" glyphColor="#FFFFFF" />
                </AdvancedMarker>
              )}
            </GoogleMap>

            <button
              type="button"
              onClick={handleUseGPS}
              disabled={locating}
              aria-label="Near Me — Pin my live GPS location"
              title="Near Me — Pin my live GPS location"
              className="absolute top-3 right-3 z-20 min-w-[44px] min-h-[44px] px-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white border border-blue-600 shadow-lg inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-all active:scale-95 disabled:opacity-60"
            >
              {locating ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <LocateFixed className="w-4 h-4 shrink-0" />
              )}
              <span>{locating ? 'Locating...' : 'Near Me'}</span>
            </button>

            <div
              data-testid="location-picker-status"
              className="pointer-events-none absolute bottom-2 left-2 z-20 px-2.5 py-1 rounded-lg bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5"
            >
              {reversingPin && <Loader2 className="w-3 h-3 animate-spin text-blue-600 shrink-0" />}
              <span>
                {reversingPin
                  ? 'Fetching address & landmark...'
                  : `Map Pin · ${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`}
              </span>
            </div>
          </div>
        </APIProvider>
      ) : (
        <div className="isolate h-56 w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 relative">
          <LeafletLocationCanvas coords={coords} isDark={isDark} onMovePin={handleMovePin} />

          {/* Floating Near Me Live GPS Button (Top-Right — clear of Leaflet's top-left zoom buttons) */}
          <button
            type="button"
            onClick={handleUseGPS}
            disabled={locating}
            aria-label="Near Me — Pin my live GPS location"
            title="Near Me — Pin my live GPS location"
            className="absolute top-3 right-3 z-[400] min-w-[44px] min-h-[44px] px-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white border border-blue-600 shadow-lg inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-all active:scale-95 disabled:opacity-60"
          >
            {locating ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <LocateFixed className="w-4 h-4 shrink-0" />
            )}
            <span>{locating ? 'Locating...' : 'Near Me'}</span>
          </button>

          <div
            data-testid="location-picker-status"
            className="pointer-events-none absolute bottom-2 left-2 z-[400] px-2.5 py-1 rounded-lg bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5"
          >
            {reversingPin && <Loader2 className="w-3 h-3 animate-spin text-blue-600 shrink-0" />}
            <span>
              {reversingPin
                ? 'Fetching address & landmark...'
                : `Map Pin · ${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`}
            </span>
          </div>
        </div>
      )}

      {pendingPinnedGeo && (pendingPinnedGeo.address || pendingPinnedGeo.city) && (
        <div
          data-testid="location-picker-pinned-offer"
          className="rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/85 dark:bg-indigo-950/35 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-900 dark:text-indigo-200"
        >
          <span className="truncate flex-1 min-w-[180px]">
            Pinned spot: <strong>{pendingPinnedGeo.address || pendingPinnedGeo.city}</strong>
            {pendingPinnedGeo.landmark ? ` (${pendingPinnedGeo.landmark})` : ''}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={applyPendingPinnedAddress}
              className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold inline-flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              Use pinned address
            </button>
            <button
              type="button"
              onClick={() => setPendingPinnedGeo(null)}
              aria-label="Keep my custom address"
              className="p-1 text-indigo-500 hover:text-indigo-800 dark:hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Shop / Street Address *
          </label>
          <input
            type="text"
            required
            maxLength={240}
            data-testid="location-picker-address"
            value={draftAddress}
            onChange={(e) => {
              const nextVal = e.target.value;
              setDraftAddress(nextVal);
              customizedRef.current.address = !isPlaceholderAddress(nextVal);
              flushTextToParent({ address: nextVal, city: draftCity, landmark: draftLandmark });
            }}
            onBlur={() => flushTextToParent.flush()}
            placeholder="Shop 12, Main Market Road, Block C"
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            City / Town *
          </label>
          <input
            type="text"
            required
            maxLength={80}
            data-testid="location-picker-city"
            value={draftCity}
            onChange={(e) => {
              const nextCity = e.target.value;
              setDraftCity(nextCity);
              customizedRef.current.city = nextCity.trim().length > 0;
              flushTextToParent({ address: draftAddress, city: nextCity, landmark: draftLandmark });
            }}
            onBlur={() => flushTextToParent.flush()}
            placeholder="Betul, Madhya Pradesh"
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
          Landmark / Floor Instructions (for worker arrival)
        </label>
        <input
          type="text"
          maxLength={140}
          data-testid="location-picker-landmark"
          value={draftLandmark}
          onChange={(e) => {
            const nextLandmark = e.target.value;
            setDraftLandmark(nextLandmark);
            customizedRef.current.landmark = nextLandmark.trim().length > 0;
            flushTextToParent({ address: draftAddress, city: draftCity, landmark: nextLandmark });
          }}
          onBlur={() => flushTextToParent.flush()}
          placeholder="Opposite Bus Stand Gate 2, Ground Floor corner shop"
          className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        />
      </div>
    </div>
  );
};

export const LocationPicker = React.memo(LocationPickerInner);
