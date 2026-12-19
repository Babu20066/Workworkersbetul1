import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  Film,
  Globe,
  KeyRound,
  Lock,
  MapPin,
  Megaphone,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteAdminConfigEntry,
  fetchAdminConfigList,
  saveAdminConfigEntry,
} from '../services/appsScriptBackend';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  type AppConfigCategory,
  type AppConfigEntry,
  type AppConfigScope,
} from '../types';
import {
  maskMapsApiKey,
  resolveMapsKeyPool,
  serializeMapsKeyPool,
  type MapsKeyPoolItem,
} from '../utils/mapsKeyPool';

interface ApiKeysConfigPanelProps {
  isAdmin: boolean;
  appsScriptConnected: boolean;
  hasEnvMapsKey: boolean;
  publicConfig: Record<string, string>;
  onConfigUpdated: (nextPublicConfig: Record<string, string>) => void;
  onRequireAuth?: () => void;
  onNotify?: (message: string) => void;
  activeMapsKeyIndex?: number;
  onShiftMapsKey?: () => void;
}

interface ConfigPreset {
  key: string;
  label: string;
  category: AppConfigCategory;
  scope: AppConfigScope;
  placeholder: string;
  description: string;
  icon: 'maps' | 'map_id' | 'banner' | 'whatsapp' | 'payments' | 'share' | 'video';
}

const PRESETS: ConfigPreset[] = [
  {
    key: 'APP_SHARE_URL',
    label: 'Official App Share Link (Header, Menu & WhatsApp)',
    category: 'branding',
    scope: 'public_client',
    placeholder: 'e.g. https://betulrojgar.in or Play Store / Web App URL',
    description:
      'Saved in App_Config Sheet and fetched automatically whenever users tap Share App or share any Job on WhatsApp.',
    icon: 'share',
  },
  {
    key: 'DEV_SCIFI_VIDEO_URL',
    label: 'About Developer Short Sci-Fi Video URL (MP4/WebM)',
    category: 'branding',
    scope: 'public_client',
    placeholder: 'https://example.com/scifi-studio-loop.mp4',
    description:
      'Optional short MP4/WebM video loop shown inside About Developer. Falls back to the built-in futuristic holographic loop when empty.',
    icon: 'video',
  },
  {
    key: 'GOOGLE_MAPS_API_KEY',
    label: 'Google Maps & Places API Key',
    category: 'maps',
    scope: 'public_client',
    placeholder: 'Paste your Google Maps JavaScript & Places API key',
    description:
      'Powers interactive job pins, location search autocomplete, and live map view. Restrict by HTTP referrer in Google Cloud Console.',
    icon: 'maps',
  },
  {
    key: 'GOOGLE_MAPS_MAP_ID',
    label: 'Google Maps Cloud Map ID',
    category: 'maps',
    scope: 'public_client',
    placeholder: 'e.g. DEMO_MAP_ID or your custom Cloud Map ID',
    description:
      'Optional custom Cloud Map ID for vector map styling and Advanced Markers.',
    icon: 'map_id',
  },
  {
    key: 'APP_ANNOUNCEMENT',
    label: 'Live Top Announcement Banner',
    category: 'branding',
    scope: 'public_client',
    placeholder: 'e.g. Zero platform fee for verified local shops this week!',
    description:
      'Displays a sleek dismissible announcement strip across the top of RozgarMap for all users.',
    icon: 'banner',
  },
  {
    key: 'SUPPORT_WHATSAPP',
    label: 'Help & Support WhatsApp Number',
    category: 'messaging',
    scope: 'public_client',
    placeholder: 'e.g. 919876543210 (country code + number, digits only)',
    description:
      'Activates a quick Support action so workers and shop owners can reach your helpdesk directly.',
    icon: 'whatsapp',
  },
  {
    key: 'RAZORPAY_KEY_ID',
    label: 'Payment Gateway Public Key ID',
    category: 'payments',
    scope: 'public_client',
    placeholder: 'e.g. rzp_live_xxxxxxxxxxxx',
    description:
      'Public merchant identifier saved in App_Config for future online checkout flows. Keep secret keys in Server Private scope.',
    icon: 'payments',
  },
];

const CATEGORY_LABELS: Record<AppConfigCategory, string> = {
  maps: 'Maps & Geo',
  payments: 'Payments',
  messaging: 'Messaging',
  analytics: 'Analytics',
  branding: 'Branding & UI',
  custom: 'Custom API',
};

function renderPresetIcon(icon: ConfigPreset['icon']) {
  switch (icon) {
    case 'share':
      return <Share2 className="w-4 h-4" />;
    case 'maps':
      return <MapPin className="w-4 h-4" />;
    case 'map_id':
      return <Globe className="w-4 h-4" />;
    case 'banner':
      return <Megaphone className="w-4 h-4" />;
    case 'whatsapp':
      return <MessageCircle className="w-4 h-4" />;
    case 'payments':
      return <CreditCard className="w-4 h-4" />;
    case 'video':
      return <Film className="w-4 h-4" />;
  }
}

export const ApiKeysConfigPanel: React.FC<ApiKeysConfigPanelProps> = ({
  isAdmin,
  appsScriptConnected,
  hasEnvMapsKey,
  publicConfig,
  onConfigUpdated,
  onRequireAuth,
  onNotify,
  activeMapsKeyIndex = 0,
  onShiftMapsKey,
}) => {
  const [entries, setEntries] = useState<AppConfigEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<'all' | AppConfigCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  // Dedicated Google Maps Multi-Key Pool state
  const [newMapsKeyLabel, setNewMapsKeyLabel] = useState('');
  const [newMapsKeyValue, setNewMapsKeyValue] = useState('');
  const [showNewMapsKey, setShowNewMapsKey] = useState(false);
  const [savingPool, setSavingPool] = useState(false);
  const [revealedPoolIds, setRevealedPoolIds] = useState<Record<string, boolean>>({});

  // Add / Edit Form state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [formKey, setFormKey] = useState('');
  const [formLabel, setFormLabel] = useState('');
  const [formValue, setFormValue] = useState('');
  const [formCategory, setFormCategory] = useState<AppConfigCategory>('maps');
  const [formScope, setFormScope] = useState<AppConfigScope>('public_client');
  const [formDescription, setFormDescription] = useState('');
  const [formActive, setFormActive] = useState(true);
  const [showFormValue, setShowFormValue] = useState(false);

  const loadEntries = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminConfigList();
      setEntries(res.entries);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load App_Config keys.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  const entryMap = useMemo(() => {
    const map = new Map<string, AppConfigEntry>();
    for (const e of entries) map.set(e.key, e);
    return map;
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((e) => {
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        e.key.toLowerCase().includes(q) ||
        e.label.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q)
      );
    });
  }, [entries, categoryFilter, searchQuery]);

  const mapsKeyPool = useMemo(
    () => resolveMapsKeyPool(publicConfig),
    [publicConfig]
  );
  const activePoolIndex =
    mapsKeyPool.length > 0 ? activeMapsKeyIndex % mapsKeyPool.length : 0;

  const activeCount = entries.filter((e) => e.isActive).length;
  const privateCount = entries.filter((e) => e.scope === 'server_private').length;
  const mapsStatusLabel =
    mapsKeyPool.length > 1
      ? `${mapsKeyPool.length} Keys · Auto-Rotating (10m)`
      : mapsKeyPool.length === 1
      ? '1 Key Active (Single)'
      : hasEnvMapsKey
      ? 'Environment Default'
      : 'Not Configured (Free Map Active)';

  const persistMapsPool = async (nextPool: MapsKeyPoolItem[], message: string) => {
    setSavingPool(true);
    setError(null);
    try {
      const serialized = serializeMapsKeyPool(nextPool);
      const res = await saveAdminConfigEntry({
        key: 'GOOGLE_MAPS_API_KEYS',
        label: 'Google Maps API Key Pool (Auto-Rotating)',
        value: serialized,
        category: 'maps',
        scope: 'public_client',
        description:
          'Multiple Google Maps API keys that rotate automatically on each app open and every 10 minutes while Map view is open.',
        isActive: nextPool.length > 0,
      });
      // Keep single legacy key synced to slot #1 for compatibility
      if (nextPool.length > 0) {
        await saveAdminConfigEntry({
          key: 'GOOGLE_MAPS_API_KEY',
          label: 'Google Maps & Places API Key',
          value: nextPool[0].key,
          category: 'maps',
          scope: 'public_client',
          description:
            'Primary Google Maps API key (automatically synced with slot #1 of the multi-key pool).',
          isActive: true,
        });
      } else if (entryMap.has('GOOGLE_MAPS_API_KEY')) {
        await deleteAdminConfigEntry('GOOGLE_MAPS_API_KEY');
      }
      await loadEntries();
      onConfigUpdated({
        ...res.publicConfig,
        GOOGLE_MAPS_API_KEYS: serialized,
        GOOGLE_MAPS_API_KEY: nextPool[0]?.key || '',
      });
      onNotify?.(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save Google Maps key pool.');
    } finally {
      setSavingPool(false);
    }
  };

  const handleAddMapsPoolKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanKey = newMapsKeyValue.trim();
    if (cleanKey.length < 15) {
      setError('Enter a valid Google Maps API key (at least 15 characters).');
      return;
    }
    if (mapsKeyPool.some((item) => item.key === cleanKey)) {
      setError('This Google Maps API key is already in your rotation pool.');
      return;
    }
    const nextItem: MapsKeyPoolItem = {
      id: `mkey_${Date.now().toString(36)}`,
      label: newMapsKeyLabel.trim() || `Maps Key #${mapsKeyPool.length + 1}`,
      key: cleanKey,
      addedAt: new Date().toISOString(),
    };
    const nextPool = [...mapsKeyPool, nextItem];
    setNewMapsKeyLabel('');
    setNewMapsKeyValue('');
    setShowNewMapsKey(false);
    await persistMapsPool(
      nextPool,
      nextPool.length > 1
        ? `Added "${nextItem.label}" — ${nextPool.length} keys now auto-rotate on open & every 10 min.`
        : `Saved "${nextItem.label}" as your active Google Maps API key.`
    );
  };

  const handleRemoveMapsPoolKey = async (id: string) => {
    const nextPool = mapsKeyPool.filter((item) => item.id !== id);
    await persistMapsPool(
      nextPool,
      nextPool.length > 0
        ? `Key removed. ${nextPool.length} key(s) remaining in Maps rotation pool.`
        : 'All Google Maps keys removed. Built-in free Map remains active.'
    );
  };

  const openNewCustomForm = () => {
    setEditingKey(null);
    setFormKey('');
    setFormLabel('');
    setFormValue('');
    setFormCategory('custom');
    setFormScope('public_client');
    setFormDescription('');
    setFormActive(true);
    setShowFormValue(false);
    setError(null);
    setEditorOpen(true);
  };

  const openPresetForm = (preset: ConfigPreset) => {
    const existing = entryMap.get(preset.key);
    setEditingKey(existing ? existing.key : null);
    setFormKey(preset.key);
    setFormLabel(existing?.label || preset.label);
    setFormValue(existing && existing.scope === 'public_client' ? existing.value : '');
    setFormCategory(existing?.category || preset.category);
    setFormScope(existing?.scope || preset.scope);
    setFormDescription(existing?.description || preset.description);
    setFormActive(existing ? existing.isActive : true);
    setShowFormValue(false);
    setError(null);
    setEditorOpen(true);
  };

  const openEditForm = (entry: AppConfigEntry) => {
    setEditingKey(entry.key);
    setFormKey(entry.key);
    setFormLabel(entry.label);
    setFormValue(entry.scope === 'public_client' ? entry.value : '');
    setFormCategory(entry.category);
    setFormScope(entry.scope);
    setFormDescription(entry.description);
    setFormActive(entry.isActive);
    setShowFormValue(false);
    setError(null);
    setEditorOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const normalized = formKey
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_]+/g, '_');
    if (!/^[A-Z][A-Z0-9_]{1,49}$/.test(normalized)) {
      setError('Key name must start with a letter and use A–Z, 0–9, or underscore (e.g. GOOGLE_MAPS_API_KEY).');
      return;
    }
    if (!formValue.trim() && !(editingKey && formScope === 'server_private')) {
      setError('Please enter a value for this API key or setting.');
      return;
    }

    setSaving(true);
    try {
      const res = await saveAdminConfigEntry({
        key: normalized,
        label: formLabel.trim() || normalized,
        value: formValue.trim(),
        category: formCategory,
        scope: formScope,
        description: formDescription.trim(),
        isActive: formActive,
      });
      await loadEntries();
      onConfigUpdated(res.publicConfig);
      setEditorOpen(false);
      setEditingKey(null);
      onNotify?.(`${res.entry.key} saved to App_Config sheet and synced live.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save config entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickToggle = async (entry: AppConfigEntry) => {
    setSaving(true);
    setError(null);
    try {
      const res = await saveAdminConfigEntry({
        key: entry.key,
        label: entry.label,
        value: entry.scope === 'public_client' ? entry.value : '',
        category: entry.category,
        scope: entry.scope,
        description: entry.description,
        isActive: !entry.isActive,
      });
      await loadEntries();
      onConfigUpdated(res.publicConfig);
      onNotify?.(`${entry.key} ${!entry.isActive ? 'enabled' : 'disabled'}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle key.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (key: string) => {
    setSaving(true);
    setError(null);
    try {
      const res = await deleteAdminConfigEntry(key);
      setConfirmDeleteKey(null);
      await loadEntries();
      onConfigUpdated(res.publicConfig);
      onNotify?.(`Removed ${key} from App_Config.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete config key.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyKeyName = async (key: string) => {
    try {
      await navigator.clipboard.writeText(key);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  if (!isAdmin) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h3 className="text-base font-bold text-slate-900 dark:text-white">
          Admin Authorization Required
        </h3>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          API keys and live app settings are stored in the protected <span className="font-mono font-semibold">App_Config</span> Google Sheet tab.{' '}
          {BOOTSTRAP_ADMIN_EMAIL ? (
            <>Sign in with the admin email (<span className="font-mono">{BOOTSTRAP_ADMIN_EMAIL}</span>) to configure keys.</>
          ) : (
            <>Sign in with the Prime Admin email to configure keys.</>
          )}
        </p>
        {onRequireAuth && (
          <button
            type="button"
            onClick={onRequireAuth}
            className="min-h-[44px] px-5 rounded-xl brand-btn text-sm font-semibold inline-flex items-center gap-2"
          >
            <KeyRound className="w-4 h-4" />
            Sign in as Admin
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Studio Overview Banner */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 text-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Sheet-Backed API Keys & Live Config Studio</span>
            </div>
            <h2 className="text-xl font-extrabold tracking-tight">
              Manage All API Keys Directly From the App
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              Save your Google Maps API key, Map ID, WhatsApp helpdesk, announcement banner, or any custom third-party API key directly into the protected <span className="font-mono text-white">App_Config</span> tab of your Google Sheet. Public keys sync automatically to all users via Apps Script CacheService; private server secrets stay hidden on the server.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadEntries()}
              disabled={loading}
              className="min-h-[44px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Sync
            </button>
            <button
              type="button"
              onClick={openNewCustomForm}
              className="min-h-[44px] px-4 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Custom Key
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="mt-5 pt-4 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <p className="text-slate-400">Storage Mode</p>
            <p className="mt-0.5 font-semibold text-white">
              {appsScriptConnected ? 'Google Sheet (App_Config)' : 'Local Preview Mode'}
            </p>
          </div>
          <div>
            <p className="text-slate-400">Google Maps Key</p>
            <p className="mt-0.5 font-semibold text-emerald-300">{mapsStatusLabel}</p>
          </div>
          <div>
            <p className="text-slate-400">Active Keys</p>
            <p className="mt-0.5 font-semibold tabular-nums text-white">
              {activeCount} / {entries.length}
            </p>
          </div>
          <div>
            <p className="text-slate-400">Server-Private Secrets</p>
            <p className="mt-0.5 font-semibold tabular-nums text-amber-300">
              {privateCount} protected
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/40"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Dedicated Google Maps Multi-Key Pool Manager */}
      <div className="rounded-2xl border border-blue-200 dark:border-blue-900/70 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Google Maps Multi-Key Rotation Pool ({mapsKeyPool.length})
                </h3>
                <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                  {mapsKeyPool.length > 1
                    ? 'Rotates on app open & every 10 min'
                    : mapsKeyPool.length === 1
                    ? 'Single key mode'
                    : 'Loaded only when Map opens'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                Add one or more Google Maps API keys. When 2+ keys are added, the app automatically shifts to the next key on every app open and every 10 minutes while Map view is active. Otherwise the built-in free Map powers Explore Split View, Map View, and Post a Job automatically.
              </p>
            </div>
          </div>

          {mapsKeyPool.length > 1 && onShiftMapsKey && (
            <button
              type="button"
              onClick={onShiftMapsKey}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/35 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100/80 dark:hover:bg-blue-950/60 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Shift to Next Key Now
            </button>
          )}
        </div>

        {/* Add Key Form */}
        <form
          onSubmit={(e) => void handleAddMapsPoolKey(e)}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3"
        >
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Key Label (Optional)
            </label>
            <input
              type="text"
              value={newMapsKeyLabel}
              onChange={(e) => setNewMapsKeyLabel(e.target.value)}
              placeholder={`e.g. Maps Key #${mapsKeyPool.length + 1}`}
              maxLength={40}
              className="w-full min-h-[40px] px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="sm:col-span-6">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Google Maps API Key
            </label>
            <div className="relative">
              <input
                type={showNewMapsKey ? 'text' : 'password'}
                value={newMapsKeyValue}
                onChange={(e) => setNewMapsKeyValue(e.target.value)}
                placeholder="Paste Google Maps JavaScript API key"
                autoComplete="off"
                className="w-full min-h-[40px] pl-3 pr-9 py-1.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => setShowNewMapsKey((v) => !v)}
                aria-label={showNewMapsKey ? 'Hide key' : 'Show key'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                {showNewMapsKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={savingPool || newMapsKeyValue.trim().length < 15}
              className="brand-btn w-full min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              {savingPool ? 'Saving...' : 'Add Key to Pool'}
            </button>
          </div>
        </form>

        {/* Configured Key List */}
        {mapsKeyPool.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-4 text-center text-xs text-slate-500">
            No Google Maps API keys added yet. Built-in free Map powers Explore &amp; Post a Job automatically.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
            {mapsKeyPool.map((item, idx) => {
              const isCurrent = idx === activePoolIndex;
              const isRevealed = Boolean(revealedPoolIds[item.id]);
              return (
                <div
                  key={item.id}
                  className={`p-3 flex flex-wrap items-center justify-between gap-2.5 ${
                    isCurrent
                      ? 'bg-blue-50/50 dark:bg-blue-950/25'
                      : 'bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {idx + 1}. {item.label}
                      </span>
                      {isCurrent && (
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          · Active Slot
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400 break-all">
                      {isRevealed ? item.key : maskMapsApiKey(item.key)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedPoolIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                      }
                      aria-label={isRevealed ? 'Mask API key' : 'Reveal API key'}
                      className="min-w-[34px] min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      disabled={savingPool}
                      onClick={() => void handleRemoveMapsPoolKey(item.id)}
                      aria-label={`Remove ${item.label}`}
                      className="min-w-[34px] min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:text-red-600 hover:border-red-200 dark:hover:border-red-900 disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick Preset Cards */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            One-Click App Integrations
          </h3>
          <span className="text-xs text-slate-500">
            Click any card to configure or update
          </span>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {PRESETS.map((preset) => {
            const existing = entryMap.get(preset.key);
            const isConfigured = Boolean(existing && existing.hasValue && existing.isActive);
            return (
              <div
                key={preset.key}
                className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-all ${
                  isConfigured
                    ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/15'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-slate-900 dark:text-white">
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                          isConfigured
                            ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {renderPresetIcon(preset.icon)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{preset.label}</p>
                        <p className="text-[11px] font-mono text-slate-500 truncate">
                          {preset.key}
                        </p>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {preset.description}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span
                    className={`text-[11px] font-semibold ${
                      isConfigured
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {isConfigured
                      ? `Active · ${existing?.maskedValue || 'Saved'}`
                      : existing
                      ? 'Saved · Disabled'
                      : 'Not configured'}
                  </span>
                  <button
                    type="button"
                    onClick={() => openPresetForm(preset)}
                    className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors"
                  >
                    {existing ? 'Update' : 'Configure'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Add / Edit Config Form */}
      {editorOpen && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border-2 border-orange-500/40 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingKey ? `Update ${editingKey}` : 'Add API Key or App Setting'}
              </h3>
              <p className="text-xs text-slate-500">
                Saves directly into the <span className="font-mono">App_Config</span> tab of your Google Sheet.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditorOpen(false);
                setEditingKey(null);
              }}
              className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Close editor"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Key Identifier (UPPER_SNAKE_CASE)
              </label>
              <input
                type="text"
                value={formKey}
                disabled={Boolean(editingKey)}
                onChange={(e) =>
                  setFormKey(
                    e.target.value
                      .toUpperCase()
                      .replace(/[^A-Z0-9_]+/g, '_')
                      .slice(0, 50)
                  )
                }
                placeholder="e.g. GOOGLE_MAPS_API_KEY"
                required
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Display Label
              </label>
              <input
                type="text"
                value={formLabel}
                onChange={(e) => setFormLabel(e.target.value)}
                placeholder="e.g. Google Maps API Key"
                required
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value as AppConfigCategory)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              >
                {(Object.keys(CATEGORY_LABELS) as AppConfigCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Security Scope
              </label>
              <select
                value={formScope}
                onChange={(e) => setFormScope(e.target.value as AppConfigScope)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              >
                <option value="public_client">
                  Public / Browser Key (Fetched by React App — e.g. Maps, Banner)
                </option>
                <option value="server_private">
                  Private / Server Secret (Apps Script Only — Never Sent to Browser)
                </option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              API Key / Value
            </label>
            <div className="relative">
              <input
                type={showFormValue ? 'text' : 'password'}
                value={formValue}
                onChange={(e) => setFormValue(e.target.value)}
                placeholder={
                  editingKey && formScope === 'server_private'
                    ? 'Leave blank to keep existing stored server secret'
                    : 'Paste API key or configuration value...'
                }
                autoComplete="off"
                className="w-full min-h-[44px] pl-3.5 pr-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => setShowFormValue((prev) => !prev)}
                className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={showFormValue ? 'Hide value' : 'Show value'}
              >
                {showFormValue ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {formKey === 'GOOGLE_MAPS_API_KEY' && (
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                Security tip: Restrict your browser Maps key by HTTP Referrer and enabled APIs in Google Cloud Console (
                <a
                  href="https://docs.cloud.google.com/api-keys/docs/add-restrictions-api-keys?utm_campaign=gmp_git_agentskills_v1"
                  target="_blank"
                  rel="noreferrer"
                  className="underline text-orange-600 dark:text-orange-400"
                >
                  API Key Restriction Guide
                </a>
                ).
              </p>
            )}
            {formScope === 'server_private' && (
              <p className="mt-1.5 text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                Stored in Google Sheet <span className="font-mono">App_Config</span> for Apps Script server actions via <span className="font-mono">getConfigValue_()</span>. Never returned to browser users.
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Notes / Description (optional)
            </label>
            <input
              type="text"
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              placeholder="Where this key is used or rotation date..."
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={formActive}
                onChange={(e) => setFormActive(e.target.checked)}
                className="w-4 h-4 rounded accent-orange-600"
              />
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Active (immediately apply across the app)
              </span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditorOpen(false);
                  setEditingKey(null);
                }}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 rounded-xl brand-btn text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving to Sheet...' : 'Save to App_Config'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Saved Config Entries Registry */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Saved API Keys & App Config ({entries.length})
            </h3>
            <p className="text-xs text-slate-500">
              All values are fetched from <span className="font-mono">App_Config</span> on every app load & sync.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter keys..."
                className="min-h-[38px] pl-8 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white w-44"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | AppConfigCategory)}
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Categories</option>
              {(Object.keys(CATEGORY_LABELS) as AppConfigCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <KeyRound className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              No API keys saved yet
            </p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Use one of the one-click integration cards above (like Google Maps API Key) or click &ldquo;Add Custom Key&rdquo; to store your first key in Google Sheets.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredEntries.map((entry) => {
              const isRevealed = Boolean(revealedKeys[entry.key]) && entry.scope === 'public_client';
              const displayValue =
                entry.scope === 'server_private'
                  ? entry.maskedValue || '••••••••'
                  : isRevealed
                  ? entry.value
                  : entry.maskedValue || '—';

              return (
                <div
                  key={entry.key}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                        {entry.key}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyKeyName(entry.key)}
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-0.5"
                        title="Copy key identifier"
                      >
                        {copiedKey === entry.key ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <span className="text-xs text-slate-500">
                        {entry.label} · {CATEGORY_LABELS[entry.category]} ·{' '}
                        <span
                          className={
                            entry.scope === 'server_private'
                              ? 'text-amber-600 dark:text-amber-400 font-semibold'
                              : 'text-sky-600 dark:text-sky-400 font-semibold'
                          }
                        >
                          {entry.scope === 'server_private' ? 'Server Private' : 'Public Client'}
                        </span>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <code className="text-xs font-mono text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md max-w-md truncate">
                        {displayValue}
                      </code>
                      {entry.scope === 'public_client' && entry.hasValue && (
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedKeys((prev) => ({
                              ...prev,
                              [entry.key]: !prev[entry.key],
                            }))
                          }
                          className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 inline-flex items-center gap-1"
                        >
                          {isRevealed ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" /> Hide
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" /> Show
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {entry.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {entry.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleQuickToggle(entry)}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                        entry.isActive
                          ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {entry.isActive ? 'Active' : 'Paused'}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditForm(entry)}
                      className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>

                    {confirmDeleteKey === entry.key ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleDelete(entry.key)}
                          className="min-h-[38px] px-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(null)}
                          className="min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteKey(entry.key)}
                        className="min-h-[38px] min-w-[38px] rounded-xl border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center"
                        aria-label={`Delete ${entry.key}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
