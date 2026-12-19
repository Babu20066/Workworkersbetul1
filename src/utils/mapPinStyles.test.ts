import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CATEGORY_ICON_SVG_PATHS,
  CATEGORY_PIN_STYLES,
  resolveCategoryPinVisual,
  resolveDefaultMapCamera,
  sanitizeCustomPinTag,
  spreadOverlappingPinCoords,
} from './mapPinStyles.ts';
import type { JobCategory } from '../types.ts';

const ALL_CATEGORIES: JobCategory[] = [
  'shops',
  'trades',
  'delivery',
  'cleaning',
  'office',
  'other',
];

test('each work category has a unique accent color, tag label, and icon paths', () => {
  const accents = new Set<string>();
  const labels = new Set<string>();
  const radii = new Set<string>();

  for (const cat of ALL_CATEGORIES) {
    const cfg = CATEGORY_PIN_STYLES[cat];
    assert.ok(cfg, `Missing config for ${cat}`);
    accents.add(cfg.accentHex);
    labels.add(cfg.shortLabel);
    radii.add(cfg.borderRadius);
    assert.ok(CATEGORY_ICON_SVG_PATHS[cat].length >= 1, `Missing SVG paths for ${cat}`);
  }

  assert.equal(accents.size, ALL_CATEGORIES.length);
  assert.equal(labels.size, ALL_CATEGORIES.length);
  assert.equal(radii.size, ALL_CATEGORIES.length);
});

test('sanitizeCustomPinTag clips and cleans custom other category safely', () => {
  assert.equal(sanitizeCustomPinTag('shops', 'Ignored Custom'), 'SHOP');
  assert.equal(sanitizeCustomPinTag('other', 'Event Helper!'), 'EVENT HE');
  assert.equal(sanitizeCustomPinTag('other', 'DJ Crew'), 'DJ CREW');
  assert.equal(sanitizeCustomPinTag('other', '<script>'), 'SCRIPT');
  assert.equal(sanitizeCustomPinTag('other', '   '), 'WORK');
});

test('resolveCategoryPinVisual produces distinct light/dark/selected/escrow styles', () => {
  const tradeLight = resolveCategoryPinVisual({
    category: 'trades',
    isDark: false,
    isSelected: false,
    isEscrowFunded: false,
  });
  const deliveryLight = resolveCategoryPinVisual({
    category: 'delivery',
    isDark: false,
    isSelected: false,
    isEscrowFunded: true,
  });
  const tradeSelected = resolveCategoryPinVisual({
    category: 'trades',
    isDark: true,
    isSelected: true,
    isEscrowFunded: true,
  });

  assert.equal(tradeLight.tagLabel, 'TRADE');
  assert.equal(deliveryLight.tagLabel, 'DELIVERY');
  assert.notEqual(tradeLight.borderRadius, deliveryLight.borderRadius);
  assert.equal(deliveryLight.borderColor, CATEGORY_PIN_STYLES.delivery.accentHex);
  assert.ok(deliveryLight.boxShadow.includes('#10B981'));
  assert.equal(tradeSelected.textColor, '#FFFFFF');
  assert.equal(tradeSelected.borderColor, '#FFFFFF');
});

test('spreadOverlappingPinCoords separates co-located pins while keeping distant pins intact', () => {
  const result = spreadOverlappingPinCoords([
    { id: 'a', lat: 21.9012, lng: 77.9012 },
    { id: 'b', lat: 21.9013, lng: 77.90125 },
    { id: 'far', lat: 21.925, lng: 77.935 },
  ]);

  assert.equal(result.length, 3);
  assert.equal(result[0].wasSpread, true);
  assert.equal(result[1].wasSpread, true);
  assert.notEqual(result[0].displayLat, result[1].displayLat);
  assert.equal(result[2].wasSpread, false);
  assert.equal(result[2].displayLat, 21.925);
});

test('resolveDefaultMapCamera prioritizes live location whenever userCoords is available', () => {
  const live = { lat: 21.9123, lng: 77.9145 };
  const fallback = { lat: 21.9012, lng: 77.9012 };
  const jobs = [
    { lat: 21.905, lng: 77.905 },
    { lat: 21.918, lng: 77.92 },
  ];

  const withLive = resolveDefaultMapCamera({
    userCoords: live,
    mappedJobs: jobs,
    defaultCenter: fallback,
  });
  assert.equal(withLive.mode, 'live_location');
  assert.deepEqual(withLive.center, live);
  assert.equal(withLive.zoom, 14);

  const withoutLive = resolveDefaultMapCamera({
    userCoords: null,
    mappedJobs: jobs,
    defaultCenter: fallback,
  });
  assert.equal(withoutLive.mode, 'jobs_bounds');
});
