import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  ImagePlus,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { DeveloperApp, DeveloperAppPlatform } from '../types';
import {
  deleteDeveloperApp,
  listDeveloperApps,
  saveDeveloperApp,
  uploadDeveloperAppIcon,
} from '../services/appsScriptBackend';
import { compressImageToMaxKb, MAX_COMPRESSED_IMAGE_BYTES } from '../utils/mediaAndAudio';

interface DeveloperAppsManagerProps {
  onAppsChanged?: (apps: DeveloperApp[]) => void;
  onOpenAboutDeveloper?: () => void;
  onToast?: (msg: string) => void;
}

const PLATFORM_OPTIONS: DeveloperAppPlatform[] = [
  'Web App',
  'Android APK',
  'PWA',
  'Play Store',
  'iOS',
  'Multi-Platform',
];

const CATEGORY_SUGGESTIONS = [
  'Marketplace',
  'Business',
  'Finance',
  'AI Studio',
  'E-Commerce',
  'Utility',
  'Education',
  'Portfolio',
];

const CTA_SUGGESTIONS = ['Try App', 'Open Live', 'Install App', 'Download'];

interface FormState {
  id: string;
  name: string;
  appUrl: string;
  iconUrl: string;
  description: string;
  platform: string;
  category: string;
  version: string;
  ctaLabel: string;
  whatsappInquiry: boolean;
  featured: boolean;
  isActive: boolean;
  sortOrder: number;
}

const EMPTY_FORM: FormState = {
  id: '',
  name: '',
  appUrl: '',
  iconUrl: '',
  description: '',
  platform: 'Web App',
  category: 'Business',
  version: 'v1.0',
  ctaLabel: 'Try App',
  whatsappInquiry: true,
  featured: false,
  isActive: true,
  sortOrder: 0,
};

export const DeveloperAppsManager: React.FC<DeveloperAppsManagerProps> = ({
  onAppsChanged,
  onOpenAboutDeveloper,
  onToast,
}) => {
  const [apps, setApps] = useState<DeveloperApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'hidden' | 'featured'>('all');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [iconPreviewError, setIconPreviewError] = useState(false);
  const [pendingIconFile, setPendingIconFile] = useState<File | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const formTopRef = useRef<HTMLFormElement | null>(null);

  const notifyParentActiveApps = useCallback(
    (fullList: DeveloperApp[]) => {
      onAppsChanged?.(fullList.filter((item) => item.isActive));
    },
    [onAppsChanged]
  );

  const loadApps = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listDeveloperApps({ publicOnly: false });
      setApps(list);
      notifyParentActiveApps(list);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to load Developer_Apps sheet.',
      });
    } finally {
      setLoading(false);
    }
  }, [notifyParentActiveApps]);

  useEffect(() => {
    void loadApps();
  }, [loadApps]);

  const handleIconFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingIcon(true);
    setFeedback(null);
    setIconPreviewError(false);
    try {
      const compressed = await compressImageToMaxKb(file, {
        maxBytes: MAX_COMPRESSED_IMAGE_BYTES,
        initialMaxDim: 512,
      });
      setPendingIconFile(compressed.file);
      setForm((prev) => ({ ...prev, iconUrl: compressed.dataUrl }));
      setFeedback({
        type: 'ok',
        text: 'App icon staged locally. Click Save App below to upload and save.',
      });
      onToast?.('App icon staged (saves on Submit).');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to process app icon image.',
      });
    } finally {
      setUploadingIcon(false);
    }
  };

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setPendingIconFile(null);
    setIconPreviewError(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      let finalIconUrl = form.iconUrl;
      if (pendingIconFile) {
        const uploaded = await uploadDeveloperAppIcon(pendingIconFile);
        if (uploaded?.iconUrl) {
          finalIconUrl = uploaded.iconUrl;
        }
      }
      const saved = await saveDeveloperApp({
        id: form.id || undefined,
        name: form.name,
        appUrl: form.appUrl,
        iconUrl: finalIconUrl,
        description: form.description,
        platform: form.platform,
        category: form.category,
        version: form.version,
        ctaLabel: form.ctaLabel,
        whatsappInquiry: form.whatsappInquiry,
        featured: form.featured,
        isActive: form.isActive,
        sortOrder: form.sortOrder,
      });

      const nextList = (() => {
        const exists = apps.some((a) => a.id === saved.id);
        const raw = exists ? apps.map((a) => (a.id === saved.id ? saved : a)) : [saved, ...apps];
        return [...raw].sort((a, b) => {
          if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1;
          if ((a.sortOrder || 0) !== (b.sortOrder || 0)) return (a.sortOrder || 0) - (b.sortOrder || 0);
          return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
        });
      })();

      setApps(nextList);
      notifyParentActiveApps(nextList);
      const wasEditing = Boolean(form.id);
      resetForm();
      setFeedback({
        type: 'ok',
        text: wasEditing
          ? `"${saved.name}" updated inside the Developer_Apps sheet.`
          : `"${saved.name}" saved to dedicated Developer_Apps sheet and live in About Developer!`,
      });
      onToast?.(wasEditing ? `Updated "${saved.name}"` : `Added "${saved.name}" to Developer_Apps`);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save app to Developer_Apps sheet.',
      });
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (item: DeveloperApp) => {
      setForm({
      id: item.id,
      name: item.name,
      appUrl: item.appUrl,
      iconUrl: item.iconUrl,
      description: item.description,
      platform: item.platform || 'Web App',
      category: item.category || 'Business',
      version: item.version || '',
      ctaLabel: item.ctaLabel || 'Try App',
      whatsappInquiry: item.whatsappInquiry !== false,
      featured: Boolean(item.featured),
      isActive: item.isActive !== false,
      sortOrder: Number(item.sortOrder) || 0,
    });
    setPendingIconFile(null);
    setIconPreviewError(false);
    setFeedback(null);
    formTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const quickToggle = async (item: DeveloperApp, field: 'isActive' | 'featured') => {
    setBusyId(item.id);
    setFeedback(null);
    try {
      const updated = await saveDeveloperApp({
        id: item.id,
        name: item.name,
        appUrl: item.appUrl,
        iconUrl: item.iconUrl,
        description: item.description,
        platform: item.platform,
        category: item.category,
        version: item.version,
        ctaLabel: item.ctaLabel,
        whatsappInquiry: item.whatsappInquiry,
        featured: field === 'featured' ? !item.featured : item.featured,
        isActive: field === 'isActive' ? !item.isActive : item.isActive,
        sortOrder: item.sortOrder,
      });
      const nextList = apps.map((a) => (a.id === updated.id ? updated : a));
      setApps(nextList);
      notifyParentActiveApps(nextList);
      onToast?.(
        field === 'isActive'
          ? `${updated.name} is now ${updated.isActive ? 'Visible' : 'Hidden'} on About Developer.`
          : `${updated.name} ${updated.featured ? 'marked Featured' : 'unfeatured'}.`
      );
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update app setting.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: DeveloperApp) => {
    setBusyId(item.id);
    setConfirmDeleteId(null);
    setFeedback(null);
    try {
      await deleteDeveloperApp(item.id);
      const nextList = apps.filter((a) => a.id !== item.id);
      setApps(nextList);
      notifyParentActiveApps(nextList);
      if (form.id === item.id) resetForm();
      setFeedback({ type: 'ok', text: `Removed "${item.name}" from Developer_Apps sheet.` });
      onToast?.(`Deleted "${item.name}"`);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to delete app from sheet.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return apps.filter((a) => {
      if (statusFilter === 'active' && !a.isActive) return false;
      if (statusFilter === 'hidden' && a.isActive) return false;
      if (statusFilter === 'featured' && !a.featured) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.platform.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
      );
    });
  }, [apps, searchQuery, statusFilter]);

  const activeCount = useMemo(() => apps.filter((a) => a.isActive).length, [apps]);

  return (
    <div className="space-y-5">
      {/* Dedicated Sheet Header Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-800/60 text-blue-700 dark:text-sky-300 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
              <span>Developer Apps Showcase Sheet</span>
              <span className="font-mono text-xs text-blue-700 dark:text-sky-400">
                Developer_Apps
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {apps.length} total saved · {activeCount} active in About Developer
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {onOpenAboutDeveloper && (
            <button
              type="button"
              onClick={onOpenAboutDeveloper}
              className="btn-3d-surface min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold text-blue-700 dark:text-sky-300 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Rocket className="w-3.5 h-3.5" />
              View in About Developer
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadApps()}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Sync Sheet
          </button>
        </div>
      </div>

      {/* Add / Edit App Form */}
      <form
        ref={formTopRef}
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              {form.id ? (
                <>
                  <Edit3 className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                  Edit App Entry
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                  Add New App to Showcase Sheet
                </>
              )}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Saved directly to the separate <code className="font-mono">Developer_Apps</code> sheet and displayed with icon tap-to-open inside About Developer.
            </p>
          </div>
          {form.id && (
            <button
              type="button"
              onClick={resetForm}
              className="min-h-[34px] px-3 py-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" />
              Cancel Edit
            </button>
          )}
        </div>

        {feedback && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs ${
              feedback.type === 'ok'
                ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                : 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Icon Image Upload / URL + Preview */}
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="w-16 h-16 rounded-2xl border border-slate-200 dark:border-slate-700 bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center overflow-hidden shadow-md shrink-0">
            {form.iconUrl && !iconPreviewError ? (
              <img loading="lazy" decoding="async"
                src={form.iconUrl}
                alt={form.name || 'App icon preview'}
                referrerPolicy="no-referrer"
                onError={() => setIconPreviewError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="font-display text-xl font-extrabold text-white select-none">
                {(form.name.trim()[0] || 'A').toUpperCase()}
              </span>
            )}
          </div>

          <div className="flex-1 w-full space-y-2 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                App Icon Image (Upload or Direct Image URL)
              </label>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(e) => void handleIconFileChange(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingIcon}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                >
                  {uploadingIcon ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  {uploadingIcon ? 'Preparing...' : pendingIconFile ? 'Change Staged Icon' : 'Choose Icon'}
                </button>
                {(form.iconUrl || pendingIconFile) && (
                  <button
                    type="button"
                    onClick={() => {
                      setPendingIconFile(null);
                      setForm((p) => ({ ...p, iconUrl: '' }));
                      setIconPreviewError(false);
                    }}
                    className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="relative">
              <ImagePlus className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={form.iconUrl.startsWith('data:image/') ? '' : form.iconUrl}
                onChange={(e) => {
                  setIconPreviewError(false);
                  setPendingIconFile(null);
                  setForm((p) => ({ ...p, iconUrl: e.target.value }));
                }}
                placeholder={
                  form.iconUrl.startsWith('data:image/')
                    ? 'Staged local icon ready — uploads when you click Save App below'
                    : 'https://example.com/app-icon.png'
                }
                className="w-full min-h-[40px] pl-9 pr-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              App Name *
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g., Betul Kirana Delivery"
              className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              App Link URL (Opens on Icon Tap) *
            </label>
            <div className="relative">
              <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="url"
                required
                maxLength={600}
                value={form.appUrl}
                onChange={(e) => setForm((p) => ({ ...p, appUrl: e.target.value }))}
                placeholder="https://my-app-link.com"
                className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Platform Badge
            </label>
            <select
              value={form.platform}
              onChange={(e) => setForm((p) => ({ ...p, platform: e.target.value }))}
              className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              {PLATFORM_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Category Tag
            </label>
            <input
              type="text"
              maxLength={40}
              list="dev-app-categories"
              value={form.category}
              onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
              placeholder="e.g., Business, E-Commerce, AI"
              className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <datalist id="dev-app-categories">
              {CATEGORY_SUGGESTIONS.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Version Tag (Optional)
            </label>
            <input
              type="text"
              maxLength={24}
              value={form.version}
              onChange={(e) => setForm((p) => ({ ...p, version: e.target.value }))}
              placeholder="e.g., v2.1"
              className="w-full min-h-[42px] px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Launch Button Text
              </label>
              <input
                type="text"
                maxLength={32}
                list="dev-app-ctas"
                value={form.ctaLabel}
                onChange={(e) => setForm((p) => ({ ...p, ctaLabel: e.target.value }))}
                placeholder="Try App"
                className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <datalist id="dev-app-ctas">
                {CTA_SUGGESTIONS.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Order Index
              </label>
              <input
                type="number"
                min={0}
                max={9999}
                value={form.sortOrder}
                onChange={(e) =>
                  setForm((p) => ({ ...p, sortOrder: Math.max(0, Number(e.target.value) || 0) }))
                }
                className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            App Description (What does this app do?) *
          </label>
          <textarea
            rows={3}
            required
            maxLength={600}
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
            placeholder="Write a clear explanation of what this app helps users accomplish, key features, and why visitors should try it..."
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
          <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-400 text-right">
            {form.description.length}/600
          </div>
        </div>

        {/* Toggles Row */}
        <div className="flex flex-wrap items-center gap-4 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
              className="w-4 h-4 rounded accent-blue-600"
            />
            Active (Visible in About Developer)
          </label>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={form.featured}
              onChange={(e) => setForm((p) => ({ ...p, featured: e.target.checked }))}
              className="w-4 h-4 rounded accent-amber-500"
            />
            Featured Spotlight
          </label>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={form.whatsappInquiry}
              onChange={(e) => setForm((p) => ({ ...p, whatsappInquiry: e.target.checked }))}
              className="w-4 h-4 rounded accent-emerald-600"
            />
            Show WhatsApp Demo Button
          </label>
        </div>

        <button
          type="submit"
          disabled={saving || uploadingIcon}
          className="btn-3d-royal min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          {saving
            ? 'Saving to Developer_Apps Sheet...'
            : form.id
            ? 'Update App in Developer_Apps Sheet'
            : 'Save App to Developer_Apps Sheet'}
        </button>
      </form>

      {/* Saved Apps Directory */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Saved Apps in Sheet ({apps.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Active apps appear live inside About Developer with icon tap-to-open.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start sm:self-auto">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'active', label: 'Active' },
                { id: 'featured', label: 'Featured' },
                { id: 'hidden', label: 'Hidden' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search saved apps by name, platform, or category..."
            className="w-full min-h-[40px] pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-slate-900 dark:text-white"
          />
        </div>

        {loading ? (
          <div role="status" aria-busy="true" aria-label="Loading apps" className="space-y-3 py-2">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="skeleton-card rounded-2xl p-3.5 flex items-center gap-3">
                <span className="w-11 h-11 rounded-xl skeleton-shimmer shrink-0" />
                <div className="flex-1 space-y-2 min-w-0">
                  <span className="block h-3.5 w-1/2 rounded-lg skeleton-shimmer" />
                  <span className="block h-3 w-2/3 rounded-lg skeleton-shimmer" />
                </div>
                <span className="h-8 w-20 rounded-xl skeleton-shimmer shrink-0" />
              </div>
            ))}
          </div>
        ) : filteredApps.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-8 px-4 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {apps.length === 0
                ? 'No apps saved in Developer_Apps yet'
                : 'No apps match your current filter'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {apps.length === 0
                ? 'Add your first app link, icon, and description above to showcase it inside About Developer.'
                : 'Try clearing the search box or switching status filter.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredApps.map((item) => {
              const busy = busyId === item.id;
              return (
                <div
                  key={item.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <a
                      href={item.appUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Open ${item.name}`}
                      className="w-12 h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center overflow-hidden shrink-0 hover:scale-105 transition-transform"
                    >
                      {item.iconUrl ? (
                        <img loading="lazy" decoding="async"
                          src={item.iconUrl}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                         
                        />
                      ) : (
                        <span className="font-display text-base font-extrabold text-white">
                          {(item.name.trim()[0] || 'A').toUpperCase()}
                        </span>
                      )}
                    </a>

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-slate-900 dark:text-white">
                          {item.name}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          · {item.platform}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          · {item.category}
                        </span>
                        {item.version && (
                          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            · {item.version}
                          </span>
                        )}
                        <span
                          className={`text-xs font-semibold ${
                            item.isActive
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400'
                          }`}
                        >
                          · {item.isActive ? 'Visible' : 'Hidden'}
                        </span>
                        {item.featured && (
                          <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                            · Featured
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                        {item.description}
                      </p>

                      <a
                        href={item.appUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-mono text-blue-700 dark:text-sky-400 hover:underline max-w-full truncate"
                      >
                        {item.appUrl}
                        <ArrowUpRight className="w-3 h-3 shrink-0" />
                      </a>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void quickToggle(item, 'featured')}
                      title={item.featured ? 'Remove Featured Spotlight' : 'Mark Featured Spotlight'}
                      aria-label={item.featured ? 'Unfeature app' : 'Feature app'}
                      className={`min-h-[34px] px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50 ${
                        item.featured
                          ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${item.featured ? 'fill-current' : ''}`} />
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void quickToggle(item, 'isActive')}
                      title={item.isActive ? 'Hide from About Developer' : 'Show in About Developer'}
                      aria-label={item.isActive ? 'Hide app' : 'Show app'}
                      className="min-h-[34px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 disabled:opacity-50 whitespace-nowrap"
                    >
                      {item.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      {item.isActive ? 'Visible' : 'Hidden'}
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => startEdit(item)}
                      className="min-h-[34px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>

                    {confirmDeleteId === item.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDelete(item)}
                          className="min-h-[34px] px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 whitespace-nowrap"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[34px] px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-500"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={`Delete ${item.name}`}
                        className="min-h-[34px] px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1 disabled:opacity-50"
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
