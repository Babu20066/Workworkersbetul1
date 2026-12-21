import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clusterMarkersForViewport,
  createRafThrottle,
  type ClusterableItem,
} from './mapClustering';

describe('createRafThrottle', () => {
  it('coalesces rapid calls into a single scheduled execution with latest args', () => {
    const callbacks: Array<() => void> = [];
    const received: number[] = [];
    const throttled = createRafThrottle(
      (n: number) => received.push(n),
      (cb) => {
        callbacks.push(cb);
        return callbacks.length;
      },
      () => {}
    );

    throttled(1);
    throttled(2);
    throttled(3);
    assert.equal(callbacks.length, 1);
    assert.equal(received.length, 0);

    callbacks[0]();
    assert.deepEqual(received, [3]);

    throttled(4);
    assert.equal(callbacks.length, 2);
    callbacks[1]();
    assert.deepEqual(received, [3, 4]);
  });

  it('cancels pending execution cleanly', () => {
    let canceled = false;
    let calls = 0;
    const throttled = createRafThrottle(
      () => {
        calls += 1;
      },
      () => 42,
      (id) => {
        if (id === 42) canceled = true;
      }
    );

    throttled();
    throttled.cancel();
    assert.equal(canceled, true);
    assert.equal(calls, 0);
  });
});

describe('clusterMarkersForViewport', () => {
  const sampleJobs: ClusterableItem[] = [
    { id: 'j1', lat: 21.901, lng: 77.901, category: 'shops', employerVerified: true },
    { id: 'j2', lat: 21.9012, lng: 77.9011, category: 'shops', employerVerified: false },
    { id: 'j3', lat: 21.9013, lng: 77.9014, category: 'trades', employerVerified: true },
    { id: 'j4', lat: 22.1, lng: 78.2, category: 'delivery', employerVerified: false },
  ];

  it('clusters nearby markers at lower zoom while keeping distant markers single', () => {
    const res = clusterMarkersForViewport(sampleJobs, { zoom: 11, maxClusterZoom: 15 });
    assert.equal(res.clusters.length, 1);
    assert.equal(res.clusters[0].count, 3);
    assert.equal(res.clusters[0].dominantCategory, 'shops');
    assert.equal(res.clusters[0].verifiedCount, 2);
    assert.equal(res.singles.length, 1);
    assert.equal(res.singles[0].item.id, 'j4');
  });

  it('expands all pins individually at high zoom (>= maxClusterZoom)', () => {
    const res = clusterMarkersForViewport(sampleJobs, { zoom: 16, maxClusterZoom: 15 });
    assert.equal(res.clusters.length, 0);
    assert.equal(res.singles.length, 4);
  });

  it('filters out-of-viewport markers unless explicitly pinned in alwaysIncludeIds', () => {
    const res = clusterMarkersForViewport(sampleJobs, {
      zoom: 12,
      bounds: { south: 21.85, west: 77.85, north: 21.95, east: 77.95 },
      boundsPadRatio: 0.1,
      alwaysIncludeIds: new Set(['j1']),
    });
    assert.equal(res.singles.some((s) => s.item.id === 'j1'), true);
    const totalCount = res.singles.length + res.clusters.reduce((acc, c) => acc + c.count, 0);
    assert.equal(totalCount, 3);
  });
});
