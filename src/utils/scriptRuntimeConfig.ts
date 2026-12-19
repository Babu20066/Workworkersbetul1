export interface RuntimeHostConfig {
  appsScriptUrl: string;
  hasServerAppsScript: boolean;
  requiresScriptProxy: boolean;
  googleMapsApiKey: string;
  primeAdminEmail: string;
  sciFiVideoUrl: string;
  appUrl: string;
  hasControllerPin: boolean;
  loaded: boolean;
}

export const EMPTY_RUNTIME_HOST_CONFIG: RuntimeHostConfig = {
  appsScriptUrl: '',
  hasServerAppsScript: false,
  requiresScriptProxy: false,
  googleMapsApiKey: '',
  primeAdminEmail: '',
  sciFiVideoUrl: '',
  appUrl: '',
  hasControllerPin: false,
  loaded: false,
};

export function isValidAppsScriptWebAppUrl(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed.length > 500) return false;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:') return false;
    if (u.username || u.password) return false;
    if (u.hostname !== 'script.google.com' && u.hostname !== 'script.googleusercontent.com') {
      return false;
    }
    return u.pathname.length > 1;
  } catch {
    return false;
  }
}

export function resolveAppsScriptEndpoint(params: {
  savedUrl?: string | null;
  isDisconnected?: boolean;
  buildUrl?: string;
  runtimeConfig?: Partial<RuntimeHostConfig> | null;
}): { mode: 'direct' | 'proxy' | 'local'; directUrl: string } {
  if (params.isDisconnected) {
    return { mode: 'local', directUrl: '' };
  }

  const saved = String(params.savedUrl || '').trim();
  const buildUrl = String(params.buildUrl || '').trim();
  const rt = params.runtimeConfig;
  const rtUrl = String(rt?.appsScriptUrl || '').trim();
  const requiresProxy = Boolean(rt?.requiresScriptProxy);
  const hasServerScript = Boolean(rt?.hasServerAppsScript);

  if (saved && isValidAppsScriptWebAppUrl(saved)) {
    if (requiresProxy && hasServerScript && (!rtUrl || saved === rtUrl)) {
      return { mode: 'proxy', directUrl: '' };
    }
    return { mode: 'direct', directUrl: saved };
  }

  if (buildUrl && isValidAppsScriptWebAppUrl(buildUrl)) {
    if (requiresProxy && hasServerScript) {
      return { mode: 'proxy', directUrl: '' };
    }
    return { mode: 'direct', directUrl: buildUrl };
  }

  if (requiresProxy && hasServerScript) {
    return { mode: 'proxy', directUrl: '' };
  }

  if (rtUrl && isValidAppsScriptWebAppUrl(rtUrl)) {
    return { mode: 'direct', directUrl: rtUrl };
  }

  return { mode: 'local', directUrl: '' };
}

export function resolveFirstNonEmpty(...values: Array<string | undefined | null>): string {
  for (const val of values) {
    const trimmed = String(val || '').trim();
    if (trimmed) return trimmed;
  }
  return '';
}

export function classifyAppsScriptAction(action: string): {
  isReadOnly: boolean;
  cacheTtlMs: number;
  timeoutMs: number;
} {
  const act = String(action || '').trim();
  switch (act) {
    case 'health':
    case 'get_env_status':
      return { isReadOnly: true, cacheTtlMs: 3500, timeoutMs: 10000 };
    case 'universal_capabilities':
      return { isReadOnly: true, cacheTtlMs: 8000, timeoutMs: 10000 };
    case 'developer_apps_list':
      return { isReadOnly: true, cacheTtlMs: 6000, timeoutMs: 10000 };
    case 'collection_list':
    case 'auth_check':
      return { isReadOnly: true, cacheTtlMs: 2500, timeoutMs: 10000 };
    case 'collection_fetch':
    case 'universal_query':
    case 'universal_kv_get':
    case 'admin_config_list':
    case 'controller_admins_list':
    case 'drive_list':
    case 'drive_folders_list':
    case 'get_storage_stats':
      return { isReadOnly: true, cacheTtlMs: 2500, timeoutMs: 12000 };
    case 'bootstrap':
      return { isReadOnly: false, cacheTtlMs: 0, timeoutMs: 16000 };
    case 'drive_upload':
    case 'controller_app_upload_icon':
    case 'save_user_backup':
    case 'admin_delete_user':
    case 'universal_batch':
      return { isReadOnly: false, cacheTtlMs: 0, timeoutMs: 28000 };
    default:
      return { isReadOnly: false, cacheTtlMs: 0, timeoutMs: 18000 };
  }
}

export function buildReadCacheKey(
  endpointKey: string,
  action: string,
  token: string,
  controllerToken: string,
  payload: Record<string, unknown>
): string {
  const serializedPayload = JSON.stringify(payload || {});
  const tokMark = token ? `${token.slice(0, 6)}:${token.length}` : 'anon';
  const ctrlMark = controllerToken ? `${controllerToken.slice(0, 6)}:${controllerToken.length}` : 'noctrl';
  return `${endpointKey}|${action}|${tokMark}|${ctrlMark}|${serializedPayload}`;
}

export class ScriptReadCache {
  private entries = new Map<string, { expiresAt: number; value: unknown }>();
  private inFlight = new Map<string, Promise<unknown>>();
  private readonly nowFn: () => number;

  constructor(nowFn: () => number = () => Date.now()) {
    this.nowFn = nowFn;
  }

  async getOrFetch<T>(key: string, ttlMs: number, fetcher: () => Promise<T>): Promise<T> {
    const now = this.nowFn();
    if (ttlMs > 0) {
      const hit = this.entries.get(key);
      if (hit && hit.expiresAt > now) {
        return hit.value as T;
      }
      if (hit) {
        this.entries.delete(key);
      }
    }

    const pending = this.inFlight.get(key);
    if (pending) {
      return pending as Promise<T>;
    }

    const runPromise = (async () => {
      try {
        const result = await fetcher();
        if (ttlMs > 0) {
          this.entries.set(key, { expiresAt: this.nowFn() + ttlMs, value: result });
          // Cap entries to avoid unbounded memory growth
          if (this.entries.size > 60) {
            const firstKey = this.entries.keys().next().value;
            if (firstKey) this.entries.delete(firstKey);
          }
        }
        return result;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, runPromise);
    return runPromise;
  }

  invalidateAll(): void {
    this.entries.clear();
  }

  get size(): number {
    return this.entries.size;
  }
}
