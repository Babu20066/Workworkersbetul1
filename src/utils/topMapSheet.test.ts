import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TOP_MAP_HALF_PCT,
  TOP_MAP_MAX_PCT,
  deriveTopMapStage,
  isFloatingGpsVisible,
  resolveTopMapHeightPx,
  resolveTopMapPctHeightPx,
  scrubTopMapPct,
  settleTopMapPct,
  shouldAutoCloseTopMapOnScroll,
  stepTopMapStage,
} from './topMapSheet';

test('stepTopMapStage transitions smoothly across closed, half, and expanded', () => {
  assert.equal(stepTopMapStage('half', 'expand'), 'expanded');
  assert.equal(stepTopMapStage('expanded', 'expand'), 'expanded');
  assert.equal(stepTopMapStage('closed', 'expand'), 'half');

  assert.equal(stepTopMapStage('expanded', 'collapse'), 'half');
  assert.equal(stepTopMapStage('half', 'collapse'), 'closed');
  assert.equal(stepTopMapStage('closed', 'collapse'), 'closed');
});

test('scrubTopMapPct clamps continuously between 0% and 70%', () => {
  assert.equal(scrubTopMapPct(35, 900, 900), TOP_MAP_MAX_PCT);
  assert.equal(scrubTopMapPct(35, -900, 900), 0);
  const moved30 = scrubTopMapPct(35, -45, 900);
  assert.equal(moved30, 30);
});

test('settleTopMapPct preserves heights >= 20% (like 30% or 70%) and auto-closes below 20%', () => {
  assert.equal(settleTopMapPct(30), 30);
  assert.equal(settleTopMapPct(20), 20);
  assert.equal(settleTopMapPct(70), 70);
  assert.equal(settleTopMapPct(19.9), 0);
  assert.equal(settleTopMapPct(12), 0);
  assert.equal(settleTopMapPct(0), 0);

  // Pull down from closed: tiny accidental tap stays closed, deliberate pull opens to half
  assert.equal(settleTopMapPct(6, { startedClosed: true }), 0);
  assert.equal(settleTopMapPct(14, { startedClosed: true }), TOP_MAP_HALF_PCT);
  assert.equal(settleTopMapPct(52, { startedClosed: true }), 52);
});

test('resolveTopMapPctHeightPx and deriveTopMapStage align with viewport heights', () => {
  assert.equal(resolveTopMapPctHeightPx(0, 900), 0);
  assert.equal(resolveTopMapPctHeightPx(30, 900), 270);
  assert.equal(resolveTopMapPctHeightPx(70, 900), 630);
  assert.equal(deriveTopMapStage(0), 'closed');
  assert.equal(deriveTopMapStage(30), 'half');
  assert.equal(deriveTopMapStage(70), 'expanded');
});

test('resolveTopMapHeightPx returns 0 when closed, half height by default, and 70% when expanded', () => {
  assert.equal(resolveTopMapHeightPx('closed', 900), 0);
  const halfDesktop = resolveTopMapHeightPx('half', 900);
  assert.ok(halfDesktop >= 180 && halfDesktop <= 280, `Expected 180..280, got ${halfDesktop}`);
  assert.equal(resolveTopMapHeightPx('expanded', 900), 630);
  assert.equal(resolveTopMapHeightPx('expanded', 800), 560);
});

test('isFloatingGpsVisible hides GPS button when map is closed or covered by scroll', () => {
  assert.equal(isFloatingGpsVisible('closed', 0, 0), false);
  assert.equal(isFloatingGpsVisible('half', 0, 220), true);
  assert.equal(isFloatingGpsVisible('half', 180, 220), false);
  assert.equal(isFloatingGpsVisible('expanded', 100, 630), true);
  assert.equal(isFloatingGpsVisible('expanded', 600, 630), false);
});

test('shouldAutoCloseTopMapOnScroll auto-closes open top map only when scrolled past threshold and not scrubbing', () => {
  assert.equal(
    shouldAutoCloseTopMapOnScroll({
      scrollY: 0,
      currentMapPct: 35,
      isScrubbing: false,
      showTopCollapsibleMap: true,
    }),
    false
  );
  assert.equal(
    shouldAutoCloseTopMapOnScroll({
      scrollY: 42,
      currentMapPct: 35,
      isScrubbing: false,
      showTopCollapsibleMap: true,
    }),
    true
  );
  assert.equal(
    shouldAutoCloseTopMapOnScroll({
      scrollY: 42,
      currentMapPct: 35,
      isScrubbing: true,
      showTopCollapsibleMap: true,
    }),
    false
  );
  assert.equal(
    shouldAutoCloseTopMapOnScroll({
      scrollY: 42,
      currentMapPct: 0,
      isScrubbing: false,
      showTopCollapsibleMap: true,
    }),
    false
  );
  assert.equal(
    shouldAutoCloseTopMapOnScroll({
      scrollY: 42,
      currentMapPct: 35,
      isScrubbing: false,
      showTopCollapsibleMap: true,
      inOpenCooldown: true,
    }),
    false
  );
});
