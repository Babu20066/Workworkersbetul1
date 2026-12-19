import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReadCacheKey,
  classifyAppsScriptAction,
  isValidAppsScriptWebAppUrl,
  resolveAppsScriptEndpoint,
  resolveFirstNonEmpty,
  ScriptReadCache,
} from './scriptRuntimeConfig';

test('isValidAppsScriptWebAppUrl accepts only official HTTPS script endpoints without credentials', () => {
  assert.equal(
    isValidAppsScriptWebAppUrl('https://script.google.com/macros/s/AKfycb12345/exec'),
    true
  );
  assert.equal(
    isValidAppsScriptWebAppUrl('https://script.googleusercontent.com/macros/echo?user=1'),
    true
  );
  assert.equal(isValidAppsScriptWebAppUrl('http://script.google.com/macros/s/abc/exec'), false);
  assert.equal(isValidAppsScriptWebAppUrl('https://evil.example.com/macros/s/abc/exec'), false);
  assert.equal(
    isValidAppsScriptWebAppUrl('https://user:pass@script.google.com/macros/s/abc/exec'),
    false
  );
  assert.equal(isValidAppsScriptWebAppUrl('http://127.0.0.1:8080/exec'), false);
  assert.equal(isValidAppsScriptWebAppUrl(''), false);
});

test('resolveAppsScriptEndpoint handles disconnect, direct URLs, runtime host URL, and proxy mode', () => {
  const sampleUrl = 'https://script.google.com/macros/s/AKfycb_test/exec';

  assert.deepEqual(
    resolveAppsScriptEndpoint({
      savedUrl: sampleUrl,
      isDisconnected: true,
      buildUrl: sampleUrl,
      runtimeConfig: { appsScriptUrl: sampleUrl, hasServerAppsScript: true, requiresScriptProxy: true },
    }),
    { mode: 'local', directUrl: '' }
  );

  assert.deepEqual(
    resolveAppsScriptEndpoint({
      savedUrl: '',
      buildUrl: '',
      runtimeConfig: { appsScriptUrl: sampleUrl, hasServerAppsScript: true, requiresScriptProxy: false },
    }),
    { mode: 'direct', directUrl: sampleUrl }
  );

  assert.deepEqual(
    resolveAppsScriptEndpoint({
      savedUrl: '',
      buildUrl: '',
      runtimeConfig: { appsScriptUrl: '', hasServerAppsScript: true, requiresScriptProxy: true },
    }),
    { mode: 'proxy', directUrl: '' }
  );

  assert.deepEqual(
    resolveAppsScriptEndpoint({
      savedUrl: sampleUrl,
      buildUrl: '',
      runtimeConfig: { appsScriptUrl: sampleUrl, hasServerAppsScript: true, requiresScriptProxy: true },
    }),
    { mode: 'proxy', directUrl: '' }
  );

  const customOther = 'https://script.google.com/macros/s/AKfycb_other/exec';
  assert.deepEqual(
    resolveAppsScriptEndpoint({
      savedUrl: customOther,
      buildUrl: '',
      runtimeConfig: { appsScriptUrl: sampleUrl, hasServerAppsScript: true, requiresScriptProxy: true },
    }),
    { mode: 'direct', directUrl: customOther }
  );
});

test('resolveFirstNonEmpty selects first trimmed non-empty string', () => {
  assert.equal(resolveFirstNonEmpty('', '   ', 'value-a', 'value-b'), 'value-a');
  assert.equal(resolveFirstNonEmpty(undefined, null, ''), '');
});

test('classifyAppsScriptAction separates read-only cached actions from write actions', () => {
  const health = classifyAppsScriptAction('health');
  assert.equal(health.isReadOnly, true);
  assert.ok(health.cacheTtlMs > 0);

  const applyJob = classifyAppsScriptAction('apply_job');
  assert.equal(applyJob.isReadOnly, false);
  assert.equal(applyJob.cacheTtlMs, 0);

  const upload = classifyAppsScriptAction('drive_upload');
  assert.equal(upload.isReadOnly, false);
  assert.ok(upload.timeoutMs >= 25000);
});

test('ScriptReadCache deduplicates concurrent fetches, caches within TTL, expires, and invalidates on write', async () => {
  let fakeNow = 1000;
  const cache = new ScriptReadCache(() => fakeNow);
  let calls = 0;

  const key = buildReadCacheKey('proxy', 'health', 'tok123456', '', {});

  // Concurrent calls coalesce into a single invocation
  const [a, b] = await Promise.all([
    cache.getOrFetch(key, 3000, async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 10));
      return { ok: true, count: calls };
    }),
    cache.getOrFetch(key, 3000, async () => {
      calls += 1;
      return { ok: true, count: calls };
    }),
  ]);
  assert.equal(calls, 1);
  assert.deepEqual(a, { ok: true, count: 1 });
  assert.deepEqual(b, { ok: true, count: 1 });

  // Within TTL returns cached value without refetch
  fakeNow += 1500;
  const c = await cache.getOrFetch(key, 3000, async () => {
    calls += 1;
    return { ok: true, count: calls };
  });
  assert.equal(calls, 1);
  assert.deepEqual(c, { ok: true, count: 1 });

  // Past TTL triggers fresh fetch
  fakeNow += 2500;
  const d = await cache.getOrFetch(key, 3000, async () => {
    calls += 1;
    return { ok: true, count: calls };
  });
  assert.equal(calls, 2);
  assert.deepEqual(d, { ok: true, count: 2 });

  // Write invalidates cache
  cache.invalidateAll();
  assert.equal(cache.size, 0);
  const e = await cache.getOrFetch(key, 3000, async () => {
    calls += 1;
    return { ok: true, count: calls };
  });
  assert.equal(calls, 3);
  assert.deepEqual(e, { ok: true, count: 3 });
});
