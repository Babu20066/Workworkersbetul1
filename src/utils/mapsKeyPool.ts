// Google Maps Multi-Key Pool & Auto-Rotation Engine
// Rotates cleanly on every fresh app open AND every 10 minutes while multiple keys exist.
// If only a single key is configured, stays pinned on that key with zero remounts.

export interface MapsKeyPoolItem {
  id: string;
  label: string;
  key: string;
  addedAt?: string;
}

export const MAPS_ROTATION_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes
const POOL_INDEX_STORAGE_KEY = 'rm_maps_key_rotation_index_v1';
const POOL_SESSION_ADVANCED_KEY = 'rm_maps_key_session_advanced_v1';

export function maskMapsApiKey(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= 10) return '••••••••';
  return `${trimmed.slice(0, 6)}••••••${trimmed.slice(-4)}`;
}

/**
 * Parses all configured Google Maps API keys from App_Config:
 * 1. Dedicated JSON pool `GOOGLE_MAPS_API_KEYS` (array of { id, label, key } or strings)
 * 2. Legacy single `GOOGLE_MAPS_API_KEY` (supports single key or newline/comma-separated keys)
 * 3. Optional build-time fallback env key
 * Deduplicates by exact key string while preserving order.
 */
export function resolveMapsKeyPool(
  publicConfig: Record<string, string>,
  envFallbackKey?: string
): MapsKeyPoolItem[] {
  const items: MapsKeyPoolItem[] = [];
  const seen = new Set<string>();

  const pushKey = (key: string, label?: string, id?: string, addedAt?: string) => {
    const clean = String(key || '').trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    items.push({
      id: id || `mkey_${items.length + 1}`,
      label: (label || '').trim() || `Maps Key #${items.length + 1}`,
      key: clean,
      addedAt,
    });
  };

  // 1. Structured multi-key pool
  const rawPool = (publicConfig.GOOGLE_MAPS_API_KEYS || '').trim();
  if (rawPool) {
    try {
      const parsed = JSON.parse(rawPool);
      if (Array.isArray(parsed)) {
        for (const entry of parsed) {
          if (typeof entry === 'string') {
            pushKey(entry);
          } else if (entry && typeof entry === 'object' && typeof entry.key === 'string') {
            pushKey(entry.key, entry.label, entry.id, entry.addedAt);
          }
        }
      }
    } catch {
      // Fallback: treat rawPool as newline/comma-separated keys if manually edited
      for (const piece of rawPool.split(/[\n,]+/)) {
        pushKey(piece);
      }
    }
  }

  // 2. Single key field (backward compatible)
  const rawSingle = (publicConfig.GOOGLE_MAPS_API_KEY || '').trim();
  if (rawSingle) {
    for (const piece of rawSingle.split(/[\n,]+/)) {
      pushKey(piece, items.length === 0 ? 'Primary Maps Key' : undefined);
    }
  }

  // 3. Optional environment fallback
  if (envFallbackKey && envFallbackKey.trim()) {
    pushKey(envFallbackKey.trim(), 'Environment Maps Key', 'env_maps_key');
  }

  return items;
}

export function serializeMapsKeyPool(items: MapsKeyPoolItem[]): string {
  const clean = items
    .map((item, idx) => ({
      id: item.id || `mkey_${idx + 1}`,
      label: (item.label || '').trim() || `Maps Key #${idx + 1}`,
      key: String(item.key || '').trim(),
      addedAt: item.addedAt || new Date().toISOString(),
    }))
    .filter((item) => item.key.length > 0);
  return JSON.stringify(clean);
}

/**
 * Reads the current rotation index and advances it ONCE per fresh browser/app open
 * (tracked via sessionStorage) whenever 2 or more keys are configured.
 */
export function getInitialMapsKeyIndex(poolLength: number): number {
  if (poolLength <= 1) return 0;
  try {
    const storedRaw = localStorage.getItem(POOL_INDEX_STORAGE_KEY);
    const prevIdx = storedRaw !== null ? Math.max(0, parseInt(storedRaw, 10) || 0) : -1;
    const alreadyAdvancedThisOpen = sessionStorage.getItem(POOL_SESSION_ADVANCED_KEY) === '1';

    if (!alreadyAdvancedThisOpen) {
      const nextIdx = (prevIdx + 1) % poolLength;
      localStorage.setItem(POOL_INDEX_STORAGE_KEY, String(nextIdx));
      sessionStorage.setItem(POOL_SESSION_ADVANCED_KEY, '1');
      return nextIdx;
    }

    return prevIdx >= 0 ? prevIdx % poolLength : 0;
  } catch {
    return 0;
  }
}

export function persistMapsKeyIndex(index: number, poolLength: number): number {
  if (poolLength <= 1) return 0;
  const normalized = ((index % poolLength) + poolLength) % poolLength;
  try {
    localStorage.setItem(POOL_INDEX_STORAGE_KEY, String(normalized));
  } catch {
    // ignore storage quota errors
  }
  return normalized;
}
