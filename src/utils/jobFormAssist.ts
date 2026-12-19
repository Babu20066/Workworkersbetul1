export interface ReverseGeocodeFields {
  address: string;
  city: string;
  landmark: string;
}

export interface LocationFieldCustomFlags {
  address: boolean;
  city: boolean;
  landmark: boolean;
}

export interface GoogleGeocoderComponent {
  long_name?: string;
  short_name?: string;
  types?: string[];
}

export interface GoogleGeocoderResultItem {
  formatted_address?: string;
  types?: string[];
  address_components?: GoogleGeocoderComponent[];
  name?: string;
}

export interface NominatimReversePayload {
  name?: string;
  display_name?: string;
  type?: string;
  category?: string;
  address?: Record<string, string | undefined>;
}

export function isPlaceholderAddress(value: string): boolean {
  const trimmed = String(value || '').trim();
  if (!trimmed) return true;
  return /^(Pinned Location|GPS Pin)\s*\(/i.test(trimmed);
}

function cleanPart(raw: unknown, maxLen: number): string {
  return String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function dedupeJoin(parts: Array<string | undefined | null>, maxLen: number): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const cleaned = cleanPart(part, 120);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out.join(', ').slice(0, maxLen);
}

function findGoogleComp(
  components: GoogleGeocoderComponent[],
  ...types: string[]
): string {
  for (const t of types) {
    const match = components.find((c) => Array.isArray(c.types) && c.types.includes(t));
    if (match?.long_name) return cleanPart(match.long_name, 100);
  }
  return '';
}

export function parseReverseGeocodeGoogle(
  results: GoogleGeocoderResultItem[]
): ReverseGeocodeFields {
  if (!Array.isArray(results) || results.length === 0) {
    return { address: '', city: '', landmark: '' };
  }

  // Prefer precise street/premise result, skipping pure plus_code first entry when better address exists
  const primary =
    results.find(
      (r) =>
        Array.isArray(r.types) &&
        !r.types.includes('plus_code') &&
        (r.types.includes('street_address') ||
          r.types.includes('premise') ||
          r.types.includes('subpremise') ||
          r.types.includes('route') ||
          r.types.includes('point_of_interest'))
    ) ||
    results.find((r) => !Array.isArray(r.types) || !r.types.includes('plus_code')) ||
    results[0];

  const comps = Array.isArray(primary?.address_components) ? primary.address_components : [];
  const allComps = results.flatMap((r) =>
    Array.isArray(r.address_components) ? r.address_components : []
  );

  const subpremise = findGoogleComp(comps, 'subpremise');
  const premise = findGoogleComp(comps, 'premise');
  const streetNum = findGoogleComp(comps, 'street_number');
  const route = findGoogleComp(comps, 'route');
  const subloc2 =
    findGoogleComp(comps, 'sublocality_level_2', 'sublocality_level_3', 'neighborhood') ||
    findGoogleComp(allComps, 'sublocality_level_2', 'neighborhood');
  const subloc1 =
    findGoogleComp(comps, 'sublocality_level_1', 'sublocality') ||
    findGoogleComp(allComps, 'sublocality_level_1', 'sublocality');

  const locality =
    findGoogleComp(comps, 'locality') ||
    findGoogleComp(allComps, 'locality', 'administrative_area_level_3', 'administrative_area_level_2');
  const state =
    findGoogleComp(comps, 'administrative_area_level_1') ||
    findGoogleComp(allComps, 'administrative_area_level_1');

  const city = dedupeJoin([locality, state], 80);

  let streetLine = dedupeJoin(
    [
      subpremise ? `#${subpremise}` : '',
      premise,
      streetNum && route ? `${streetNum} ${route}` : streetNum || route,
      subloc2,
      subloc1,
    ],
    240
  );

  if (!streetLine && primary?.formatted_address) {
    // Trim trailing country/postal clutter if very long
    streetLine = cleanPart(
      primary.formatted_address.replace(/,\s*India$/i, ''),
      240
    );
  }

  // Landmark search across all geocoder results
  const poiResult = results.find(
    (r) =>
      Array.isArray(r.types) &&
      r.types.some((t) =>
        [
          'point_of_interest',
          'establishment',
          'transit_station',
          'bus_station',
          'train_station',
          'landmark',
          'shopping_mall',
          'hospital',
          'school',
        ].includes(t)
      )
  );
  const poiComp = findGoogleComp(
    allComps,
    'point_of_interest',
    'establishment',
    'transit_station',
    'bus_station',
    'landmark',
    'park'
  );
  const poiName =
    poiComp ||
    (poiResult?.name ? cleanPart(poiResult.name, 90) : '') ||
    (poiResult?.formatted_address ? cleanPart(poiResult.formatted_address.split(',')[0], 90) : '');

  const fallbackAreaLandmark =
    poiName ||
    (subloc2 && subloc2.toLowerCase() !== locality.toLowerCase() ? subloc2 : '') ||
    (subloc1 && subloc1.toLowerCase() !== locality.toLowerCase() ? subloc1 : '');

  const landmark = fallbackAreaLandmark
    ? /^near\s+/i.test(fallbackAreaLandmark)
      ? fallbackAreaLandmark.slice(0, 140)
      : `Near ${fallbackAreaLandmark}`.slice(0, 140)
    : '';

  return {
    address: streetLine,
    city,
    landmark,
  };
}

export function parseReverseGeocodeNominatim(
  payload: NominatimReversePayload | null | undefined
): ReverseGeocodeFields {
  if (!payload || typeof payload !== 'object') {
    return { address: '', city: '', landmark: '' };
  }
  const a = payload.address || {};
  const cityLocality =
    cleanPart(
      a.city || a.town || a.village || a.municipality || a.county || a.state_district,
      50
    ) || '';
  const state = cleanPart(a.state, 35);
  const city = dedupeJoin([cityLocality, state], 80);

  const poiCandidate = cleanPart(
    a.amenity ||
      a.shop ||
      a.building ||
      a.tourism ||
      a.leisure ||
      a.office ||
      a.commercial ||
      a.public_transport ||
      a.bus_stop ||
      payload.name,
    90
  );

  const housePart = cleanPart(a.house_number, 24);
  const roadPart = cleanPart(a.road || a.pedestrian || a.footway, 90);
  const streetSegment =
    housePart && roadPart ? `${housePart}, ${roadPart}` : roadPart || housePart;

  const areaPart = cleanPart(
    a.neighbourhood || a.suburb || a.quarter || a.residential || a.city_district || a.hamlet,
    80
  );

  let address = dedupeJoin([poiCandidate, streetSegment, areaPart], 240);
  if (!address && payload.display_name) {
    const rawParts = payload.display_name
      .split(',')
      .map((p) => p.trim())
      .filter((p) => p && !/^\d{6}$/.test(p) && p.toLowerCase() !== 'india');
    address = dedupeJoin(rawParts.slice(0, 3), 240);
  }
  if (!address && city) {
    address = city;
  }

  let landmarkRaw = poiCandidate;
  if (!landmarkRaw && areaPart && areaPart.toLowerCase() !== cityLocality.toLowerCase()) {
    landmarkRaw = areaPart;
  } else if (!landmarkRaw && roadPart) {
    landmarkRaw = roadPart;
  }

  const landmark = landmarkRaw
    ? /^near\s+/i.test(landmarkRaw)
      ? landmarkRaw.slice(0, 140)
      : `Near ${landmarkRaw}`.slice(0, 140)
    : '';

  return {
    address,
    city,
    landmark,
  };
}

export function mergePinnedLocationFields(params: {
  current: ReverseGeocodeFields;
  customized: LocationFieldCustomFlags;
  incoming: ReverseGeocodeFields;
  defaultCity?: string;
}): {
  next: ReverseGeocodeFields;
  updatedKeys: Array<keyof ReverseGeocodeFields>;
  skippedCustomKeys: Array<keyof ReverseGeocodeFields>;
} {
  const { current, customized, incoming, defaultCity = 'Betul, Madhya Pradesh' } = params;
  const next: ReverseGeocodeFields = { ...current };
  const updatedKeys: Array<keyof ReverseGeocodeFields> = [];
  const skippedCustomKeys: Array<keyof ReverseGeocodeFields> = [];

  const cleanInAddr = cleanPart(incoming.address, 240);
  const cleanInCity = cleanPart(incoming.city, 80);
  const cleanInLandmark = cleanPart(incoming.landmark, 140);

  if (cleanInAddr) {
    if (!customized.address || isPlaceholderAddress(current.address)) {
      next.address = cleanInAddr;
      updatedKeys.push('address');
    } else if (current.address.trim() !== cleanInAddr) {
      skippedCustomKeys.push('address');
    }
  }

  const currentCityNorm = current.city.trim().toLowerCase();
  const defaultCityNorm = defaultCity.trim().toLowerCase();
  if (cleanInCity) {
    if (!customized.city || !currentCityNorm || currentCityNorm === defaultCityNorm) {
      next.city = cleanInCity;
      updatedKeys.push('city');
    } else if (current.city.trim() !== cleanInCity) {
      skippedCustomKeys.push('city');
    }
  }

  if (cleanInLandmark) {
    if (!customized.landmark || !current.landmark.trim()) {
      next.landmark = cleanInLandmark;
      updatedKeys.push('landmark');
    } else if (current.landmark.trim() !== cleanInLandmark) {
      skippedCustomKeys.push('landmark');
    }
  }

  return { next, updatedKeys, skippedCustomKeys };
}

export interface JobFormTextAssistState {
  isEditing: boolean;
  titleCustomized: boolean;
  descriptionCustomized: boolean;
}

export function createInitialJobFormTextAssistState(options: {
  isEditing: boolean;
  initialTitle?: string;
  initialDescription?: string;
}): JobFormTextAssistState {
  const hasTitle = Boolean(options.initialTitle && options.initialTitle.trim().length > 0);
  const hasDesc = Boolean(
    options.initialDescription && options.initialDescription.trim().length > 0
  );
  return {
    isEditing: options.isEditing,
    titleCustomized: options.isEditing || hasTitle,
    descriptionCustomized: options.isEditing || hasDesc,
  };
}

export function shouldAutoFillDescription(state: JobFormTextAssistState): boolean {
  return !state.isEditing && !state.descriptionCustomized;
}

export function markUserEditedTitle(
  state: JobFormTextAssistState,
  nextTitle: string
): JobFormTextAssistState {
  return {
    ...state,
    titleCustomized: nextTitle.trim().length > 0,
  };
}

export function markUserEditedDescription(
  state: JobFormTextAssistState,
  nextDescription: string
): JobFormTextAssistState {
  return {
    ...state,
    descriptionCustomized: nextDescription.trim().length > 0,
  };
}

export function applyAiSuggestedTitle(
  state: JobFormTextAssistState,
  suggestedTitle: string,
  currentTitle: string
): { nextTitle: string; nextState: JobFormTextAssistState; applied: boolean } {
  const cleaned = cleanPart(suggestedTitle, 120);
  if (!cleaned) {
    return { nextTitle: currentTitle, nextState: state, applied: false };
  }
  return {
    nextTitle: cleaned,
    nextState: {
      ...state,
      // Clicking an AI suggestion explicitly chooses that title while preserving description non-interference
      titleCustomized: false,
    },
    applied: true,
  };
}

export function applyAiDescriptionDraft(
  state: JobFormTextAssistState,
  draftDescription: string,
  currentDescription: string,
  options?: { force?: boolean }
): { nextDescription: string; nextState: JobFormTextAssistState; applied: boolean } {
  const cleaned = cleanPart(draftDescription, 1500);
  if (!cleaned) {
    return { nextDescription: currentDescription, nextState: state, applied: false };
  }
  if (!options?.force && !shouldAutoFillDescription(state)) {
    return { nextDescription: currentDescription, nextState: state, applied: false };
  }
  return {
    nextDescription: cleaned,
    nextState: {
      ...state,
      descriptionCustomized: false,
    },
    applied: true,
  };
}
