import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveStageBannerCollapse } from './stageBannerScroll.ts';

describe('resolveStageBannerCollapse', () => {
  it('collapses on deliberate upward scroll/swipe or scrollY > 24', () => {
    assert.equal(
      resolveStageBannerCollapse({
        currentlyCollapsed: false,
        source: 'wheel',
        scrollY: 0,
        prevScrollY: 0,
        deltaY: 24,
        inCollapseCooldown: false,
      }),
      true
    );
    assert.equal(
      resolveStageBannerCollapse({
        currentlyCollapsed: false,
        source: 'touch',
        scrollY: 0,
        prevScrollY: 0,
        deltaY: 28,
        inCollapseCooldown: false,
      }),
      true
    );
    assert.equal(
      resolveStageBannerCollapse({
        currentlyCollapsed: false,
        source: 'scroll',
        scrollY: 32,
        prevScrollY: 0,
        deltaY: 0,
        inCollapseCooldown: false,
      }),
      true
    );
  });

  it('ignores accidental press-and-hold or small touch wobble in the center of the page', () => {
    // Long press hold while collapsed must NOT pull banner back open
    assert.equal(
      resolveStageBannerCollapse({
        currentlyCollapsed: true,
        source: 'touch',
        scrollY: 0,
        prevScrollY: 0,
        deltaY: -90,
        inCollapseCooldown: false,
        isLongPressHold: true,
      }),
      true
    );
    // Small downward touch wobble (< 68px) while collapsed must NOT pull banner open
    assert.equal(
      resolveStageBannerCollapse({
        currentlyCollapsed: true,
        source: 'touch',
        scrollY: 0,
        prevScrollY: 0,
        deltaY: -25,
        inCollapseCooldown: false,
        isLongPressHold: false,
      }),
      true
    );
    // Small trackpad wheel wobble must NOT pop banner open
    assert.equal(
      resolveStageBannerCollapse({
        currentlyCollapsed: true,
        source: 'wheel',
        scrollY: 0,
        prevScrollY: 0,
        deltaY: -24,
        inCollapseCooldown: false,
      }),
      true
    );
  });

  it('does not bounce open on short pages when scroll shrinks back to 0 during cooldown', () => {
    assert.equal(
      resolveStageBannerCollapse({
        currentlyCollapsed: true,
        source: 'scroll',
        scrollY: 0,
        prevScrollY: 28,
        deltaY: 0,
        inCollapseCooldown: true,
      }),
      true
    );
  });

  it('re-expands only on deliberate strong downward pull/wheel at top or deep scroll return to 0', () => {
    assert.equal(
      resolveStageBannerCollapse({
        currentlyCollapsed: true,
        source: 'wheel',
        scrollY: 0,
        prevScrollY: 0,
        deltaY: -80,
        inCollapseCooldown: false,
      }),
      false
    );
    assert.equal(
      resolveStageBannerCollapse({
        currentlyCollapsed: true,
        source: 'touch',
        scrollY: 2,
        prevScrollY: 2,
        deltaY: -75,
        inCollapseCooldown: false,
      }),
      false
    );
    assert.equal(
      resolveStageBannerCollapse({
        currentlyCollapsed: true,
        source: 'scroll',
        scrollY: 0,
        prevScrollY: 160,
        deltaY: 0,
        inCollapseCooldown: false,
      }),
      false
    );
  });
});
