import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compute3DTiltTransform,
  generateSprinkleStarCoords,
  getPageStageThemeConfig,
  isSoftwareWebGLRenderer,
  normalizeGuestRoleChoice,
  shouldShowAppIntro,
} from './introAnd3DPrefs';

test('shouldShowAppIntro shows only once for new users and skips for returning or signed-in users', () => {
  assert.equal(shouldShowAppIntro({ search: '', storedSeen: false, isSignedIn: false }), true);
  assert.equal(shouldShowAppIntro({ search: '?ref=RM-TEST123', storedSeen: false }), true);
  assert.equal(shouldShowAppIntro({ search: '?invite=RM-VIP99', storedSeen: false }), true);
  assert.equal(shouldShowAppIntro({ search: '', storedSeen: true }), false);
  assert.equal(shouldShowAppIntro({ search: '?ref=RM-TEST123', storedSeen: true }), false);
  assert.equal(shouldShowAppIntro({ search: '', storedSeen: false, isSignedIn: true }), false);
});

test('shouldShowAppIntro skips automatically for autostart and direct deep links', () => {
  assert.equal(shouldShowAppIntro({ search: '?autostart=1', storedSeen: false }), false);
  assert.equal(shouldShowAppIntro({ search: '?skipIntro=1', storedSeen: false }), false);
  assert.equal(shouldShowAppIntro({ search: '?job=job_123', storedSeen: false }), false);
  assert.equal(shouldShowAppIntro({ search: '?resume=usr_1', storedSeen: false }), false);
  assert.equal(shouldShowAppIntro({ search: '?apply=job_9', storedSeen: true }), false);
});

test('shouldShowAppIntro respects explicit forceReplay even when seen or autostart', () => {
  assert.equal(
    shouldShowAppIntro({ search: '?autostart=1', storedSeen: true, forceReplay: true }),
    true
  );
});

test('normalizeGuestRoleChoice validates intent and sub-roles for hiring vs work', () => {
  assert.deepEqual(normalizeGuestRoleChoice({ workIntent: 'hire', identity: 'worker' }), {
    workIntent: 'hire',
    identity: 'shop_owner',
  });
  assert.deepEqual(normalizeGuestRoleChoice({ workIntent: 'hire', identity: 'contractor' }), {
    workIntent: 'hire',
    identity: 'contractor',
  });
  assert.deepEqual(normalizeGuestRoleChoice({ workIntent: 'work', identity: 'shop_owner' }), {
    workIntent: 'work',
    identity: 'worker',
  });
  assert.deepEqual(normalizeGuestRoleChoice({ workIntent: 'work', identity: 'freelancer' }), {
    workIntent: 'work',
    identity: 'freelancer',
  });
});

test('isSoftwareWebGLRenderer detects software engines and ignores hardware GPUs', () => {
  assert.equal(isSoftwareWebGLRenderer('Google SwiftShader'), true);
  assert.equal(isSoftwareWebGLRenderer('llvmpipe (LLVM 15.0.7, 256 bits)'), true);
  assert.equal(isSoftwareWebGLRenderer('Microsoft Basic Render Driver'), true);
  assert.equal(isSoftwareWebGLRenderer('ANGLE (Apple, Apple M3 Pro, OpenGL 4.1)'), false);
  assert.equal(isSoftwareWebGLRenderer('NVIDIA GeForce RTX 4080/PCIe/SSE2'), false);
});

test('compute3DTiltTransform calculates clamped perspective tilt and shine coords', () => {
  const rect = { left: 100, top: 200, width: 400, height: 200 };

  // Center point -> zero rotation, 50% shine
  const center = compute3DTiltTransform({ clientX: 300, clientY: 300, rect, maxTilt: 8 });
  assert.equal(center.rx, 0);
  assert.equal(center.ry, 0);
  assert.equal(center.mx, 50);
  assert.equal(center.my, 50);
  assert.equal(center.active, true);

  // Far corner beyond bounds -> clamped to maxTilt
  const farBottomRight = compute3DTiltTransform({
    clientX: 999,
    clientY: 999,
    rect,
    maxTilt: 6,
    liftPx: 4,
  });
  assert.equal(farBottomRight.ry, 6);
  assert.equal(farBottomRight.rx, -6);
  assert.equal(farBottomRight.mx, 100);
  assert.equal(farBottomRight.my, 100);
  assert.match(farBottomRight.transform, /rotateX\(-6\.00deg\) rotateY\(6\.00deg\)/);

  // Reduced motion -> neutral static transform
  const reduced = compute3DTiltTransform({
    clientX: 450,
    clientY: 220,
    rect,
    maxTilt: 8,
    reducedMotion: true,
  });
  assert.equal(reduced.active, false);
  assert.equal(reduced.rx, 0);
  assert.equal(reduced.ry, 0);
});

test('generateSprinkleStarCoords returns deterministic bounded stars', () => {
  const a = generateSprinkleStarCoords(14, 42);
  const b = generateSprinkleStarCoords(14, 42);
  assert.equal(a.length, 14);
  assert.deepEqual(a, b);
  for (const star of a) {
    assert.ok(star.xPct >= 4 && star.xPct <= 96);
    assert.ok(star.yPct >= 6 && star.yPct <= 94);
    assert.ok(star.sizePx >= 8 && star.sizePx <= 18);
    assert.ok(star.durationSec >= 2.6 && star.durationSec <= 5.0);
  }
});

test('getPageStageThemeConfig provides distinct configs for every primary view', () => {
  const variants = ['my_work', 'wallet', 'referrals', 'subscriptions', 'network', 'settings'] as const;
  const motifs = new Set<string>();
  for (const variant of variants) {
    const cfg = getPageStageThemeConfig(variant);
    assert.equal(cfg.variant, variant);
    assert.ok(cfg.badgeText.length > 0);
    assert.ok(cfg.sprinkleCount >= 10);
    motifs.add(cfg.motif);
  }
  assert.equal(motifs.size, variants.length);
});
