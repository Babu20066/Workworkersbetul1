import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Link2,
  Lock,
  Pencil,
  Play,
  RefreshCw,
  ShieldCheck,
  Table2,
  Timer,
  Trash2,
  Unlink,
  Upload,
  UserCircle2,
  X,
  Zap,
} from 'lucide-react';
import {
  APPS_SCRIPT_CODE,
  buildStorageStatsFromFiles,
  EXPECTED_UNIVERSAL_CAPABILITIES,
  EXPECTED_UNIVERSAL_ENGINE_VERSION,
  fetchUniversalCapabilities,
  getDriveImageSrc,
  isSafeHttpUrl,
  runUniversalEngineSelfTest,
} from '../services/appsScriptBackend';
import {
  DRIVE_CATEGORY_FOLDERS,
  type DriveFileCategory,
  type DriveFolderInfo,
  type DriveStorageStats,
  type DriveStoredFile,
  type Job,
  type SheetSyncSummary,
  type UniversalEngineCapabilities,
} from '../types';
import {
  computeCompletedJobPhotoExpiries,
  JOB_PHOTO_RETENTION_DAYS,
} from '../utils/marketplaceTrust';
import { ApiKeysConfigPanel } from './ApiKeysConfigPanel';
import { SheetDataManager } from './SheetDataManager';

interface GoogleCloudStoragePanelProps {
  uid: string | null;
  isAdmin?: boolean;
  appsScriptUrl: string;
  workspaceLoading: boolean;
  spreadsheetUrl: string | null;
  driveFolderUrl: string | null;
  driveFiles: DriveStoredFile[];
  driveFolders: DriveFolderInfo[];
  lastSheetSync: SheetSyncSummary | null;
  counts: {
    jobs: number;
    profiles: number;
    applications: number;
    transactions: number;
    reviews: number;
  };
  onSaveAppsScriptUrl: (url: string) => Promise<void>;
  onTestAppsScript: () => Promise<void>;
  onCheckSession: () => Promise<void>;
  onRequireAuth: () => void;
  onRefreshWorkspace: () => void;
  onRequestSaveUserDetails: () => void;
  onRequestUploadFile: (file: File, category: DriveFileCategory, folderName?: string) => void;
  onRequestDeleteFile: (file: DriveStoredFile) => void;
  onUpdateDriveFile: (params: {
    fileId: string;
    name?: string;
    category?: DriveFileCategory;
    folderName?: string;
  }) => Promise<void>;
  onCreateDriveFolder: (folderName: string) => Promise<void>;
  onRefreshDriveFolders: () => Promise<void>;
  onUseAsAvatar: (file: DriveStoredFile) => Promise<void>;
  onOpenPermissionsCenter?: () => void;
  publicConfig: Record<string, string>;
  hasEnvMapsKey: boolean;
  onConfigUpdated: (nextPublicConfig: Record<string, string>) => void;
  onNotify?: (message: string) => void;
  jobs?: Job[];
  storageStats?: DriveStorageStats | null;
  onRefreshStorageStats?: () => Promise<void>;
  onSetupCleanupTrigger?: () => Promise<void>;
  onRunManualCleanup?: () => Promise<void>;
  activeMapsKeyIndex?: number;
  onShiftMapsKey?: () => void;
}

const CATEGORY_LABELS: Record<DriveFileCategory, string> = {
  user_record: 'User Sign-In Backup (Private)',
  profile_photo: 'Profile Photo',
  shop_photo: 'Shop / Worksite Photo',
  kyc_document: 'KYC / ID Document (Private)',
  work_proof: 'Work Proof / Receipt',
  app_icon: 'Developer App Icon',
};

const UNIVERSAL_CAPABILITY_LABELS: Record<
  (typeof EXPECTED_UNIVERSAL_CAPABILITIES)[number],
  { label: string; detail: string }
> = {
  auto_sheets: {
    label: 'Auto-Create Sheets',
    detail: 'New feature tables created automatically',
  },
  auto_columns: {
    label: 'Auto-Evolve Columns',
    detail: 'New fields appended without data loss',
  },
  collection_policies: {
    label: 'Server Access Policies',
    detail: 'Public, owner-only, or admin-only enforcement',
  },
  structured_query: {
    label: 'Structured Queries & Aggregates',
    detail: 'Server filtering, sorting, counts & sums',
  },
  collection_upsert: {
    label: 'Idempotent Upsert',
    detail: 'Safe create-or-update by unique key',
  },
  core_extra_fields: {
    label: 'Core Entity Extra Fields',
    detail: 'Future fields on Users, Jobs, Payments & Apps',
  },
  atomic_batch: {
    label: 'Atomic Multi-Step Batch',
    detail: 'Up to 15 locked writes in one request',
  },
  dynamic_drive_folders: {
    label: 'Dynamic Drive Folders',
    detail: 'Auto-created subfolders per feature category',
  },
  universal_kv: {
    label: 'Feature Config Store (KV)',
    detail: 'App flags, toggles & settings without redeploy',
  },
  universal_notifications: {
    label: 'Universal Notifications',
    detail: 'Feature alerts & admin broadcast routing',
  },
};

function formatBytes(raw?: string): string {
  const bytes = Number(raw || 0);
  if (!bytes || Number.isNaN(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const GoogleCloudStoragePanel: React.FC<GoogleCloudStoragePanelProps> = ({
  uid,
  isAdmin = false,
  appsScriptUrl,
  workspaceLoading,
  spreadsheetUrl,
  driveFolderUrl,
  driveFiles,
  driveFolders,
  lastSheetSync,
  counts,
  onSaveAppsScriptUrl,
  onTestAppsScript,
  onCheckSession,
  onRequireAuth,
  onRefreshWorkspace,
  onRequestSaveUserDetails,
  onRequestUploadFile,
  onRequestDeleteFile,
  onUpdateDriveFile,
  onCreateDriveFolder,
  onRefreshDriveFolders,
  onUseAsAvatar,
  onOpenPermissionsCenter,
  publicConfig,
  hasEnvMapsKey,
  onConfigUpdated,
  onNotify,
  jobs = [],
  storageStats = null,
  onRefreshStorageStats,
  onSetupCleanupTrigger,
  onRunManualCleanup,
  activeMapsKeyIndex,
  onShiftMapsKey,
}) => {
  const [subTab, setSubTab] = useState<'setup' | 'drive' | 'data_mgmt' | 'sheets' | 'config'>('setup');
  const [urlInput, setUrlInput] = useState(appsScriptUrl);
  const [savingUrl, setSavingUrl] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showCodePreview, setShowCodePreview] = useState(false);

  // Data Management busy states
  const [refreshingStats, setRefreshingStats] = useState(false);
  const [enablingTrigger, setEnablingTrigger] = useState(false);
  const [runningCleanup, setRunningCleanup] = useState(false);

  // Drive upload & subfolder states
  const [uploadCategory, setUploadCategory] = useState<DriveFileCategory>('shop_photo');
  const [uploadFolderOverride, setUploadFolderOverride] = useState('');
  const [filterCategory, setFilterCategory] = useState<'all' | DriveFileCategory>('all');
  const [filterFolder, setFilterFolder] = useState<string>('all');
  const [settingAvatarId, setSettingAvatarId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);

  // Inline Drive file Rename / Move editor
  const [editingFileId, setEditingFileId] = useState<string | null>(null);
  const [editFileName, setEditFileName] = useState('');
  const [editFileCategory, setEditFileCategory] = useState<DriveFileCategory>('shop_photo');
  const [editFileFolder, setEditFileFolder] = useState('');
  const [savingFileEdit, setSavingFileEdit] = useState(false);

  // Universal Engine Readiness & Self-Test state
  const [universalCaps, setUniversalCaps] = useState<UniversalEngineCapabilities | null>(null);
  const [loadingUniversalCaps, setLoadingUniversalCaps] = useState(false);
  const [runningSelfTest, setRunningSelfTest] = useState(false);
  const [selfTestResult, setSelfTestResult] = useState<{
    ok: boolean;
    engineVersion: number;
    checks: Array<{ id: string; label: string; ok: boolean; detail: string }>;
    ranAt: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshUniversalEngineStatus = React.useCallback(async () => {
    setLoadingUniversalCaps(true);
    try {
      const caps = await fetchUniversalCapabilities();
      setUniversalCaps(caps);
    } finally {
      setLoadingUniversalCaps(false);
    }
  }, []);

  const handleRunEngineSelfTest = async () => {
    setRunningSelfTest(true);
    try {
      const result = await runUniversalEngineSelfTest();
      setSelfTestResult({
        ...result,
        ranAt: new Date().toLocaleTimeString(),
      });
      await refreshUniversalEngineStatus();
      onNotify?.(
        result.ok
          ? `Universal Engine v${result.engineVersion} verified — ready for future zero-redeploy updates.`
          : 'Universal Engine self-test found items needing attention.'
      );
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to run Universal Engine self-test.');
    } finally {
      setRunningSelfTest(false);
    }
  };

  useEffect(() => {
    setUrlInput(appsScriptUrl);
  }, [appsScriptUrl]);

  useEffect(() => {
    if (subTab === 'setup') {
      void refreshUniversalEngineStatus();
    }
    if (subTab === 'drive' && uid) {
      void onRefreshDriveFolders();
    }
    if (subTab === 'data_mgmt' && onRefreshStorageStats) {
      void onRefreshStorageStats();
    }
  }, [subTab, uid, appsScriptUrl, refreshUniversalEngineStatus, onRefreshDriveFolders, onRefreshStorageStats]);

  const effectiveStorageStats = useMemo<DriveStorageStats>(
    () => storageStats || buildStorageStatsFromFiles(driveFiles),
    [storageStats, driveFiles]
  );

  const expiryItems = useMemo(
    () => computeCompletedJobPhotoExpiries(jobs),
    [jobs]
  );

  const expiredCount = useMemo(
    () => expiryItems.filter((item) => item.isExpired).length,
    [expiryItems]
  );

  const isConnected = Boolean(appsScriptUrl);
  const visibleDriveFiles = useMemo(
    () => (isAdmin ? driveFiles : driveFiles.filter((f) => f.category !== 'kyc_document')),
    [driveFiles, isAdmin]
  );
  const filteredFiles = visibleDriveFiles.filter((f) => {
    const matchesCat = filterCategory === 'all' || f.category === filterCategory;
    const effectiveFolder = f.folderName || DRIVE_CATEGORY_FOLDERS[f.category];
    const matchesFolder = filterFolder === 'all' || effectiveFolder === filterFolder;
    return matchesCat && matchesFolder;
  });

  const knownFolderNames = Array.from(
    new Set([
      ...Object.values(DRIVE_CATEGORY_FOLDERS),
      ...driveFolders.map((f) => f.name),
      ...driveFiles.map((f) => f.folderName || DRIVE_CATEGORY_FOLDERS[f.category]),
    ])
  );

  const handleSaveUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError(null);
    setSavingUrl(true);
    try {
      await onSaveAppsScriptUrl(urlInput.trim());
      setSelfTestResult(null);
      await refreshUniversalEngineStatus();
    } catch (err) {
      setUrlError(err instanceof Error ? err.message : 'Unable to connect Apps Script URL.');
    } finally {
      setSavingUrl(false);
    }
  };

  const handleDisconnect = async () => {
    setUrlError(null);
    setSavingUrl(true);
    try {
      await onSaveAppsScriptUrl('');
      setUrlInput('');
    } finally {
      setSavingUrl(false);
    }
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_CODE);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      setShowCodePreview(true);
    }
  };

  const handleDownloadScript = () => {
    const blob = new Blob([APPS_SCRIPT_CODE], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Code.gs';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    onRequestUploadFile(file, uploadCategory, uploadFolderOverride.trim() || undefined);
  };

  const handleCreateFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) {
      onRequireAuth();
      return;
    }
    if (newFolderName.trim().length < 2) return;
    setDriveError(null);
    setCreatingFolder(true);
    try {
      await onCreateDriveFolder(newFolderName.trim());
      setNewFolderName('');
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Unable to create Drive folder.');
    } finally {
      setCreatingFolder(false);
    }
  };

  const startEditFile = (file: DriveStoredFile) => {
    setEditingFileId(file.id);
    setEditFileName(file.name);
    setEditFileCategory(file.category);
    setEditFileFolder(file.folderName || DRIVE_CATEGORY_FOLDERS[file.category]);
    setDriveError(null);
  };

  const handleSaveFileEdit = async (fileId: string) => {
    setSavingFileEdit(true);
    setDriveError(null);
    try {
      await onUpdateDriveFile({
        fileId,
        name: editFileName.trim(),
        category: editFileCategory,
        folderName: editFileFolder.trim() || undefined,
      });
      setEditingFileId(null);
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Unable to update file.');
    } finally {
      setSavingFileEdit(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Overview Banner */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
            <Cpu className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            Zero-Redeploy Universal Apps Script Engine (v{EXPECTED_UNIVERSAL_ENGINE_VERSION})
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Deploy <code className="font-mono">Code.gs</code> once and future app updates automatically create new Sheets, append columns, enforce server access policies, organize Drive folders, and store feature configs without touching Apps Script again.
          </p>
        </div>
        {onOpenPermissionsCenter && (
          <button
            type="button"
            onClick={onOpenPermissionsCenter}
            className="min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Permissions Center
          </button>
        )}
      </div>

      {/* 3-Tab Segmented Workspace Switcher */}
      <div className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/70 dark:border-slate-700/70">
        <button
          type="button"
          onClick={() => setSubTab('setup')}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
            subTab === 'setup'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <FileCode2 className="w-3.5 h-3.5" />
          Setup &amp; Code.gs
        </button>
        <button
          type="button"
          onClick={() => setSubTab('drive')}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
            subTab === 'drive'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <FolderOpen className="w-3.5 h-3.5" />
          Drive Subfolders ({driveFiles.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('data_mgmt')}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
            subTab === 'data_mgmt'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <HardDrive className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          Data Management
          {expiredCount > 0 && (
            <span className="ml-0.5 font-mono text-[11px] font-bold text-amber-700 dark:text-amber-400 tabular-nums">
              ({expiredCount})
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('sheets')}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
            subTab === 'sheets'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Table2 className="w-3.5 h-3.5" />
          Live Schema &amp; Sheets
        </button>
        <button
          type="button"
          onClick={() => setSubTab('config')}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
            subTab === 'config'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <KeyRound className="w-3.5 h-3.5 text-orange-500" />
          API Keys &amp; Config
        </button>
      </div>

      {/* TAB 1: SETUP & CODE.GS */}
      {subTab === 'setup' && (
        <div className="space-y-4">
          {/* Card 1: Apps Script Web App URL Configuration */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl brand-soft flex items-center justify-center shrink-0">
                  <Link2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Apps Script Web App URL
                    </h3>
                    <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                    <span
                      className={`text-xs font-semibold ${
                        isConnected
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {isConnected ? 'Connected' : 'Local Preview Mode'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Deploy <code className="font-mono">Code.gs</code> as a Web App and paste the{' '}
                    <code className="font-mono">https://script.google.com/macros/s/.../exec</code> URL here.
                  </p>
                </div>
              </div>

              {isConnected && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void onTestAppsScript()}
                    disabled={workspaceLoading || savingUrl}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${workspaceLoading ? 'animate-spin' : ''}`} />
                    Test Connection
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDisconnect()}
                    disabled={savingUrl}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                    Disconnect
                  </button>
                </div>
              )}
            </div>

            <form onSubmit={handleSaveUrlSubmit} className="space-y-3">
              {urlError && (
                <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                  {urlError}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                  className="flex-1 min-h-[44px] px-3.5 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={savingUrl || !urlInput.trim()}
                  className="brand-btn min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap active:scale-[0.98] transition-transform disabled:opacity-50"
                >
                  {savingUrl
                    ? 'Connecting...'
                    : isConnected
                    ? 'Update & Test URL'
                    : 'Save & Connect URL'}
                </button>
              </div>
            </form>

            {isConnected && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {spreadsheetUrl && isSafeHttpUrl(spreadsheetUrl) && (
                  <a
                    href={spreadsheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Open Google Sheet
                    <ExternalLink className="w-3 h-3 opacity-60" />
                  </a>
                )}
                {driveFolderUrl && isSafeHttpUrl(driveFolderUrl) && (
                  <a
                    href={driveFolderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    Open Drive Folder
                    <ExternalLink className="w-3 h-3 opacity-60" />
                  </a>
                )}
                {uid && (
                  <button
                    type="button"
                    onClick={() => void onCheckSession()}
                    className="min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Verify Sign-In Session
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Card 1B: Universal Engine Readiness & Capabilities (Executive Slate) */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    universalCaps?.status === 'ready'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                      : universalCaps?.status === 'upgrade_required'
                      ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400'
                      : universalCaps?.status === 'error'
                      ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {universalCaps?.status === 'ready' ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : universalCaps?.status === 'upgrade_required' || universalCaps?.status === 'error' ? (
                    <AlertTriangle className="w-5 h-5" />
                  ) : (
                    <Layers className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Universal Engine Readiness
                    </h3>
                    <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                    <span
                      className={`text-xs font-semibold ${
                        universalCaps?.status === 'ready'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : universalCaps?.status === 'upgrade_required'
                          ? 'text-amber-700 dark:text-amber-400'
                          : universalCaps?.status === 'error'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {loadingUniversalCaps && !universalCaps
                        ? 'Checking deployment...'
                        : universalCaps?.status === 'ready'
                        ? `Zero-Redeploy Ready (v${universalCaps.engineVersion})`
                        : universalCaps?.status === 'upgrade_required'
                        ? `One-Time Upgrade Needed (Live v${universalCaps.engineVersion} → v${universalCaps.expectedVersion})`
                        : universalCaps?.status === 'error'
                        ? 'Connection Check Failed'
                        : 'Local Preview Mode'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {universalCaps?.status === 'ready'
                      ? 'Your live Google Apps Script supports automatic sheet creation, column evolution, server access policies, dynamic Drive folders, and feature configs. Future updates run automatically with zero Apps Script edits.'
                      : universalCaps?.status === 'upgrade_required'
                      ? 'Your connected script is on an earlier version. Paste and deploy Universal Engine v2 once below so you never have to redeploy Apps Script for future features.'
                      : universalCaps?.status === 'error'
                      ? universalCaps.error || 'Unable to verify Apps Script capabilities. Check the Web App URL and deployment permissions.'
                      : 'Connect your deployed Apps Script Web App URL above to activate Zero-Redeploy Universal Engine v2 across all devices.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void refreshUniversalEngineStatus()}
                  disabled={loadingUniversalCaps}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingUniversalCaps ? 'animate-spin' : ''}`} />
                  Re-Verify
                </button>
                <button
                  type="button"
                  onClick={() => void handleRunEngineSelfTest()}
                  disabled={runningSelfTest}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5" />
                  {runningSelfTest ? 'Testing...' : 'Run Self-Test'}
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('sheets')}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Table2 className="w-3.5 h-3.5" />
                  Live Schema Viewer
                </button>
              </div>
            </div>

            {/* Key Engine Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Engine Version</div>
                <div className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                  v{universalCaps?.engineVersion ?? 0} / v{EXPECTED_UNIVERSAL_ENGINE_VERSION}
                </div>
              </div>
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Capabilities Active</div>
                <div className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                  {
                    EXPECTED_UNIVERSAL_CAPABILITIES.filter((cap) =>
                      universalCaps?.capabilities?.includes(cap)
                    ).length
                  }
                  /{EXPECTED_UNIVERSAL_CAPABILITIES.length}
                </div>
              </div>
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Managed Sheets</div>
                <div className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                  {universalCaps?.collections?.length ?? 0} total
                </div>
              </div>
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Auto-Created Tabs</div>
                <div className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                  {universalCaps?.collections?.filter((c) => !c.isCore).length ?? 0} custom
                </div>
              </div>
            </div>

            {universalCaps?.status === 'upgrade_required' && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/30 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  <strong>Action needed once:</strong> Copy Universal Engine v{EXPECTED_UNIVERSAL_ENGINE_VERSION} below, paste into <code className="font-mono">Code.gs</code>, and deploy a <strong>New version</strong>. After this one deployment, future app updates won&apos;t need Apps Script edits.
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyScript()}
                  className="brand-btn min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-center"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedCode ? 'Copied v2 Script' : 'Copy Universal Script v2'}
                </button>
              </div>
            )}

            {/* Live Capability Matrix */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {EXPECTED_UNIVERSAL_CAPABILITIES.map((capKey) => {
                const meta = UNIVERSAL_CAPABILITY_LABELS[capKey];
                const isSupported = Boolean(universalCaps?.capabilities?.includes(capKey));
                const isLiveVerified = isSupported && universalCaps?.status === 'ready';
                return (
                  <div
                    key={capKey}
                    className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 px-3 py-2 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {meta.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {meta.detail}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 mt-0.5 ${
                        isLiveVerified
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : isSupported
                          ? 'text-slate-600 dark:text-slate-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {isLiveVerified ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Active
                        </>
                      ) : isSupported ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Local
                        </>
                      ) : (
                        <>
                          <Clock className="w-3.5 h-3.5" />
                          Needs v2
                        </>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Self-Test Output */}
            {selfTestResult && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Live Self-Test Results
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {selfTestResult.ranAt}
                  </span>
                </div>
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {selfTestResult.checks.map((chk) => (
                    <div
                      key={chk.id}
                      className="py-1.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                    >
                      <div className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                        {chk.ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        )}
                        <span>{chk.label}</span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 sm:text-right">
                        {chk.detail}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Card 2: Ready-to-Paste Google Apps Script (Code.gs) */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <FileCode2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    One-Time Universal Apps Script (<code className="font-mono">Code.gs</code> · v{EXPECTED_UNIVERSAL_ENGINE_VERSION})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Includes Zero-Redeploy Universal Engine v{EXPECTED_UNIVERSAL_ENGINE_VERSION} (auto-sheets, auto-columns, server access policies, structured queries, core extra fields, atomic batch writes, dynamic Drive folders, and feature config store) alongside chunked <code className="font-mono">CacheService</code> and salted SHA-256 auth.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyScript()}
                  className="brand-btn min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.98] transition-transform"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedCode ? 'Copied Code.gs!' : 'Copy Full Script'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadScript}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Code.gs
                </button>
              </div>
            </div>

            <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-600 dark:text-slate-300">
              <li className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <span className="font-bold text-slate-900 dark:text-white">1. Open Apps Script:</span>{' '}
                Go to{' '}
                <a
                  href="https://script.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline brand-text"
                >
                  script.google.com
                </a>{' '}
                and open your RozgarMap project (or click <strong>New project</strong>).
              </li>
              <li className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <span className="font-bold text-slate-900 dark:text-white">2. Paste Code.gs:</span>{' '}
                Replace everything in <code className="font-mono">Code.gs</code> using <strong>Copy Full Script</strong> above and press Save.
              </li>
              <li className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <span className="font-bold text-slate-900 dark:text-white">3. Deploy / Update:</span>{' '}
                Click <strong>Deploy → Manage deployments → Edit → New version</strong> (Execute as: <strong>Me</strong>, Access: <strong>Anyone</strong>).
              </li>
              <li className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <span className="font-bold text-slate-900 dark:text-white">4. Paste URL Above:</span>{' '}
                Paste your <code className="font-mono">/exec</code> URL above and click <strong>Save &amp; Connect URL</strong>.
              </li>
            </ol>

            <div>
              <button
                type="button"
                onClick={() => setShowCodePreview((prev) => !prev)}
                className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1"
              >
                {showCodePreview ? (
                  <>
                    <ChevronUp className="w-4 h-4" />
                    Hide Code.gs Preview
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-4 h-4" />
                    Preview Full Code.gs ({APPS_SCRIPT_CODE.split('\n').length} lines)
                  </>
                )}
              </button>

              {showCodePreview && (
                <pre className="mt-2.5 max-h-80 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 p-3.5 text-[11px] font-mono leading-relaxed">
                  {APPS_SCRIPT_CODE}
                </pre>
              )}
            </div>
          </div>

          {/* Card 3: Google Sheets Live Database Overview */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Google Sheets Database (&ldquo;RozgarMap Database&rdquo;)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Auto-created 9-tab core spreadsheet plus unlimited custom tabs created via the Sheet Data Manager.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onRefreshWorkspace}
                disabled={workspaceLoading}
                className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${workspaceLoading ? 'animate-spin' : ''}`} />
                Refresh Data
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {[
                { label: 'Profiles', count: counts.profiles },
                { label: 'Jobs', count: counts.jobs },
                { label: 'Applications', count: counts.applications },
                { label: 'Wallet', count: counts.transactions },
                { label: 'Reviews', count: counts.reviews },
                { label: 'Drive Files', count: driveFiles.length },
              ].map((tab) => (
                <div
                  key={tab.label}
                  className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 px-3 py-2"
                >
                  <div className="text-[11px] text-slate-500 truncate">{tab.label}</div>
                  <div className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                    {tab.count} rows
                  </div>
                </div>
              ))}
            </div>

            {lastSheetSync && (
              <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 px-3.5 py-2.5 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Last synced from <strong>{lastSheetSync.title}</strong> at {lastSheetSync.syncedAt}.
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              {uid ? (
                <button
                  type="button"
                  onClick={onRequestSaveUserDetails}
                  disabled={workspaceLoading}
                  className="brand-btn min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-50"
                >
                  <UserCircle2 className="w-4 h-4" />
                  Save Private Account Backup to Drive
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="brand-btn min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold"
                >
                  Continue with Google to Sync Account
                </button>
              )}
              <button
                type="button"
                onClick={() => setSubTab('sheets')}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                <Table2 className="w-4 h-4" />
                Open Sheet Data Manager
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DRIVE SUBFOLDERS & FILE CRUD VAULT */}
      {subTab === 'drive' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <FolderOpen className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Google Drive Auto-Subfolder Vault (&ldquo;RozgarMap Media &amp; Docs&rdquo;)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Photos auto-compress before upload and sort into category subfolders. Create custom folders, rename files, or move them anytime.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void onRefreshDriveFolders()}
                className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </button>
              {driveFolderUrl && isSafeHttpUrl(driveFolderUrl) && (
                <a
                  href={driveFolderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                >
                  Open Root Folder
                  <ExternalLink className="w-3.5 h-3.5 opacity-70" />
                </a>
              )}
            </div>
          </div>

          {driveError && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {driveError}
            </div>
          )}

          {/* Auto-Subfolders Strip + Create New Subfolder */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Subfolders ({driveFolders.length || knownFolderNames.length})
              </div>
              <form data-no-submit-dock="true" onSubmit={handleCreateFolderSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="New folder name (e.g. Site_Photos)"
                  maxLength={50}
                  className="min-h-[36px] w-48 sm:w-56 px-3 py-1 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={creatingFolder || newFolderName.trim().length < 2}
                  className="min-h-[36px] px-3 py-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  {creatingFolder ? 'Creating...' : 'Create Folder'}
                </button>
              </form>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setFilterFolder('all')}
                className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                  filterFolder === 'all'
                    ? 'brand-soft'
                    : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                All Folders ({driveFiles.length})
              </button>
              {(driveFolders.length > 0
                ? driveFolders
                : knownFolderNames.map((name) => ({
                    id: name,
                    name,
                    url: '',
                    fileCount: driveFiles.filter(
                      (f) => (f.folderName || DRIVE_CATEGORY_FOLDERS[f.category]) === name
                    ).length,
                  }))
              ).map((folder) => (
                <div key={folder.id} className="inline-flex items-center shrink-0">
                  <button
                    type="button"
                    onClick={() => setFilterFolder(folder.name)}
                    className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
                      filterFolder === folder.name
                        ? 'brand-soft'
                        : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <FolderOpen className="w-3.5 h-3.5 opacity-75" />
                    <span>{folder.name}</span>
                    <span className="font-mono text-[11px] opacity-70 tabular-nums">
                      ({folder.fileCount})
                    </span>
                  </button>
                  {folder.url && isSafeHttpUrl(folder.url) && (
                    <a
                      href={folder.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Open ${folder.name} in Google Drive`}
                      className="ml-1 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Upload Controls */}
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Upload Category
              </label>
              <select
                value={uploadCategory}
                onChange={(e) => setUploadCategory(e.target.value as DriveFileCategory)}
                className="w-full min-h-[40px] px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
              >
                <option value="profile_photo">Profile Photo → Profile_Photos</option>
                <option value="shop_photo">Shop / Worksite Photo → Shop_Photos</option>
                <option value="work_proof">Work Proof / Receipt → Work_Proofs</option>
                <option value="kyc_document">KYC / ID Document → KYC_Private</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Custom Subfolder (Optional)
              </label>
              <input
                type="text"
                list="rm-drive-folders"
                value={uploadFolderOverride}
                onChange={(e) => setUploadFolderOverride(e.target.value)}
                placeholder={`Auto: ${DRIVE_CATEGORY_FOLDERS[uploadCategory]}`}
                className="w-full min-h-[40px] px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
              />
              <datalist id="rm-drive-folders">
                {knownFolderNames.map((fn) => (
                  <option key={fn} value={fn} />
                ))}
              </datalist>
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf,.txt,.json"
                onChange={handleFileSelected}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => {
                  if (!uid) {
                    onRequireAuth();
                    return;
                  }
                  fileInputRef.current?.click();
                }}
                disabled={workspaceLoading}
                className="brand-btn w-full min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap active:scale-[0.98] transition-transform disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                {!uid ? 'Continue with Google to Upload' : 'Upload Photo or File'}
              </button>
            </div>
          </div>

          {/* Category Filters */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { key: 'all', label: `All (${visibleDriveFiles.length})` },
                {
                  key: 'profile_photo',
                  label: `Profile (${visibleDriveFiles.filter((f) => f.category === 'profile_photo').length})`,
                },
                {
                  key: 'shop_photo',
                  label: `Shop / Job (${visibleDriveFiles.filter((f) => f.category === 'shop_photo').length})`,
                },
                {
                  key: 'work_proof',
                  label: `Work Proof (${visibleDriveFiles.filter((f) => f.category === 'work_proof').length})`,
                },
                ...(isAdmin
                  ? [
                      {
                        key: 'kyc_document' as const,
                        label: `KYC Docs (${visibleDriveFiles.filter((f) => f.category === 'kyc_document').length})`,
                      },
                    ]
                  : []),
                {
                  key: 'user_record',
                  label: `Backups (${visibleDriveFiles.filter((f) => f.category === 'user_record').length})`,
                },
              ] as Array<{ key: 'all' | DriveFileCategory; label: string }>
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterCategory(tab.key)}
                className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                  filterCategory === tab.key
                    ? 'brand-soft'
                    : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Uploaded Files List */}
          {filteredFiles.length === 0 ? (
            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 p-6 text-center space-y-1.5">
              <ImageIcon className="w-6 h-6 mx-auto text-slate-400" />
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                No files in this folder or category yet
              </div>
              <p className="text-[11px] text-slate-500">
                Upload photos or documents above — large images are automatically compressed for fast upload and saved into the selected subfolder.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
              {filteredFiles.map((file) => {
                const isImage = file.mimeType.startsWith('image/');
                const isPrivate = file.category === 'kyc_document' || file.category === 'user_record';
                const folderLabel = file.folderName || DRIVE_CATEGORY_FOLDERS[file.category];
                const isEditingThis = editingFileId === file.id;

                return (
                  <div
                    key={file.id}
                    className="p-3.5 bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {isImage && !isPrivate ? (
                          <img loading="lazy" decoding="async"
                            src={file.thumbnailLink || getDriveImageSrc(file.id)}
                            alt={file.name}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-xl object-cover bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0"
                           
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                            {isPrivate ? (
                              <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                            ) : (
                              <FileText className="w-5 h-5" />
                            )}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {file.name}
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap mt-0.5">
                            <span>{CATEGORY_LABELS[file.category]}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-indigo-700 dark:text-indigo-400">
                              /{folderLabel}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{formatBytes(file.size)}</span>
                            {isPrivate && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-700 dark:text-amber-400 font-medium">
                                  Private in Drive
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isImage && !isPrivate && uid && (
                          <button
                            type="button"
                            disabled={settingAvatarId === file.id}
                            onClick={async () => {
                              setSettingAvatarId(file.id);
                              try {
                                await onUseAsAvatar(file);
                              } finally {
                                setSettingAvatarId(null);
                              }
                            }}
                            title="Set as Profile Photo"
                            className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <UserCircle2 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">
                              {settingAvatarId === file.id ? 'Saving...' : 'Use as DP'}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            isEditingThis ? setEditingFileId(null) : startEditFile(file)
                          }
                          title="Rename or Move Subfolder"
                          aria-label="Rename or Move Subfolder"
                          className="min-w-[34px] min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          {isEditingThis ? (
                            <X className="w-3.5 h-3.5" />
                          ) : (
                            <Pencil className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {file.webViewLink &&
                          isSafeHttpUrl(file.webViewLink) &&
                          (isAdmin || file.category !== 'kyc_document') && (
                          <a
                            href={file.webViewLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-w-[34px] min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Open in Google Drive"
                            aria-label="Open in Google Drive"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => onRequestDeleteFile(file)}
                          className="min-w-[34px] min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:text-red-600 hover:border-red-200 dark:hover:border-red-900 hover:bg-red-50/50 dark:hover:bg-red-950/30"
                          title="Delete from Google Drive"
                          aria-label="Delete from Google Drive"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Inline Rename & Move Folder Panel */}
                    {isEditingThis && (
                      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            File Name
                          </label>
                          <input
                            type="text"
                            value={editFileName}
                            onChange={(e) => setEditFileName(e.target.value)}
                            className="w-full min-h-[36px] px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            Category
                          </label>
                          <select
                            value={editFileCategory}
                            onChange={(e) => {
                              const nextCat = e.target.value as DriveFileCategory;
                              setEditFileCategory(nextCat);
                              setEditFileFolder(DRIVE_CATEGORY_FOLDERS[nextCat]);
                            }}
                            className="w-full min-h-[36px] px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          >
                            <option value="profile_photo">Profile Photo</option>
                            <option value="shop_photo">Shop Photo</option>
                            <option value="work_proof">Work Proof</option>
                            <option value="kyc_document">KYC (Private)</option>
                            <option value="user_record">Account Backup (Private)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            Move to Subfolder
                          </label>
                          <input
                            type="text"
                            list="rm-drive-folders"
                            value={editFileFolder}
                            onChange={(e) => setEditFileFolder(e.target.value)}
                            className="w-full min-h-[36px] px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={savingFileEdit || !editFileName.trim()}
                            onClick={() => void handleSaveFileEdit(file.id)}
                            className="brand-btn flex-1 min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold disabled:opacity-50"
                          >
                            {savingFileEdit ? 'Saving...' : 'Save'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingFileId(null)}
                            className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2.5: DATA MANAGEMENT — STORAGE BREAKDOWN & 7-DAY AUTO-CLEANUP */}
      {subTab === 'data_mgmt' && (
        <div className="space-y-4">
          {/* Card 1: Live Storage Usage Breakdown by Category + 50 KB Compression Policy */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <HardDrive className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Live Google Drive Storage Breakdown
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Every uploaded photo (job worksite, profile avatar, and Aadhaar KYC) is automatically compressed to <strong>≤ 50 KB</strong> before saving.
                  </p>
                </div>
              </div>

              {onRefreshStorageStats && (
                <button
                  type="button"
                  disabled={refreshingStats}
                  onClick={async () => {
                    setRefreshingStats(true);
                    try {
                      await onRefreshStorageStats();
                    } finally {
                      setRefreshingStats(false);
                    }
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingStats ? 'animate-spin' : ''}`} />
                  Refresh Usage
                </button>
              )}
            </div>

            {/* Summary Metrics Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-3">
                <div className="text-[11px] text-slate-500">Total Stored Size</div>
                <div className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {effectiveStorageStats.totalBytes > 0
                    ? formatBytes(String(effectiveStorageStats.totalBytes))
                    : '0 KB'}
                </div>
                <div className="text-[11px] text-slate-400">
                  Across {effectiveStorageStats.totalFiles} files
                </div>
              </div>

              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-3">
                <div className="text-[11px] text-slate-500">Image Compression Cap</div>
                <div className="font-mono text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                  ≤ 50 KB
                </div>
                <div className="text-[11px] text-slate-400">
                  Auto-applied on every upload
                </div>
              </div>

              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-3">
                <div className="text-[11px] text-slate-500">Completed Job Photo TTL</div>
                <div className="font-mono text-lg font-bold text-blue-700 dark:text-blue-400 tabular-nums mt-0.5">
                  {JOB_PHOTO_RETENTION_DAYS} Days
                </div>
                <div className="text-[11px] text-slate-400">
                  Auto-deleted from Drive after 1 week
                </div>
              </div>
            </div>

            {/* Category Usage Bars */}
            <div className="space-y-3 pt-1">
              {effectiveStorageStats.categories.map((cat) => {
                const pct =
                  effectiveStorageStats.totalBytes > 0
                    ? Math.max(
                        cat.totalBytes > 0 ? 4 : 0,
                        Math.round((cat.totalBytes / effectiveStorageStats.totalBytes) * 100)
                      )
                    : 0;
                const barTone =
                  cat.category === 'shop_photo'
                    ? 'bg-blue-600'
                    : cat.category === 'kyc_document'
                    ? 'bg-amber-500'
                    : cat.category === 'profile_photo'
                    ? 'bg-emerald-500'
                    : cat.category === 'work_proof'
                    ? 'bg-indigo-500'
                    : 'bg-slate-500';

                return (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {cat.label}
                      </span>
                      <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400 tabular-nums shrink-0">
                        {cat.fileCount} files · {cat.totalBytes > 0 ? formatBytes(String(cat.totalBytes)) : '0 KB'}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${barTone}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Card 2: 7-Day Completed Job Photo Auto-Cleanup Trigger & Manual Run */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Timer className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      7-Day Completed Job Photo Auto-Delete
                    </h3>
                    <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                    <span
                      className={`text-xs font-semibold ${
                        effectiveStorageStats.cleanupTriggerActive
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {effectiveStorageStats.cleanupTriggerActive
                        ? 'Daily Trigger Active'
                        : 'Trigger Not Enabled Yet'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    Automatically deletes work photos from Google Drive 7 days after a job is marked Completed, keeping your storage lean while preserving text job records and reviews forever.
                  </p>
                </div>
              </div>
            </div>

            {effectiveStorageStats.lastCleanupAt && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25 px-3.5 py-2 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Last cleanup ran at{' '}
                  <strong className="font-mono">
                    {new Date(effectiveStorageStats.lastCleanupAt).toLocaleString('en-IN')}
                  </strong>
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              {onSetupCleanupTrigger && (
                <button
                  type="button"
                  disabled={enablingTrigger}
                  onClick={async () => {
                    setEnablingTrigger(true);
                    try {
                      await onSetupCleanupTrigger();
                    } finally {
                      setEnablingTrigger(false);
                    }
                  }}
                  className="brand-btn min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-50"
                >
                  <Zap className="w-4 h-4" />
                  {enablingTrigger
                    ? 'Configuring Trigger...'
                    : effectiveStorageStats.cleanupTriggerActive
                    ? 'Re-Verify Daily Auto-Cleanup Trigger'
                    : 'Enable Daily 7-Day Auto-Cleanup Trigger'}
                </button>
              )}

              {onRunManualCleanup && (
                <button
                  type="button"
                  disabled={runningCleanup}
                  onClick={async () => {
                    setRunningCleanup(true);
                    try {
                      await onRunManualCleanup();
                    } finally {
                      setRunningCleanup(false);
                    }
                  }}
                  className={`min-h-[42px] px-4 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-50 ${
                    expiredCount > 0
                      ? 'border-amber-400 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100/70'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Trash2 className="w-4 h-4" />
                  {runningCleanup
                    ? 'Running Cleanup...'
                    : expiredCount > 0
                    ? `Cleanup Now (${expiredCount} Expired)`
                    : 'Run Cleanup Now'}
                </button>
              )}
            </div>

            {!isConnected && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Connect your Google Apps Script Web App URL in <strong>Setup &amp; Code.gs</strong> to install the server-side daily Google Drive trigger. In Local Preview Mode, Cleanup Now cleans local completed job photos older than 7 days.
              </p>
            )}
          </div>

          {/* Card 3: Upcoming 7-Day Expiry Countdown List */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Clock className="w-4 h-4 brand-text" />
                  Completed Job Photos Expiry Countdown ({expiryItems.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Tracks completed jobs that still have uploaded photos awaiting 7-day deletion.
                </p>
              </div>
              {expiredCount > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {expiredCount} ready for immediate cleanup
                </span>
              )}
            </div>

            {expiryItems.length === 0 ? (
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 p-6 text-center space-y-1">
                <CheckCircle2 className="w-6 h-6 mx-auto text-emerald-500" />
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  All clean — no completed job photos pending expiry
                </div>
                <p className="text-[11px] text-slate-500">
                  When a job with photos is completed, a 7-day countdown appears here automatically.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
                {expiryItems.map((item) => (
                  <div
                    key={item.jobId}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white dark:bg-slate-900"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.jobTitle}
                      </div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap mt-0.5">
                        <span>{item.shopName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {item.photoCount} {item.photoCount === 1 ? 'photo' : 'photos'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Completed {new Date(item.completedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                        </span>
                      </div>
                    </div>
                    <div
                      className={`font-mono text-xs font-semibold tabular-nums shrink-0 ${
                        item.isExpired
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-blue-700 dark:text-blue-400'
                      }`}
                    >
                      {item.isExpired
                        ? 'Expired · Ready for cleanup'
                        : item.countdownLabel}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SHEET DATA MANAGER */}
      {subTab === 'sheets' && (
        <SheetDataManager
          uid={uid}
          isAdmin={isAdmin}
          appsScriptConnected={isConnected}
          onRequireAuth={onRequireAuth}
          onNotify={onNotify}
        />
      )}

      {/* TAB 4: API KEYS & LIVE APP CONFIG */}
      {subTab === 'config' && (
        <ApiKeysConfigPanel
          isAdmin={isAdmin}
          appsScriptConnected={isConnected}
          hasEnvMapsKey={hasEnvMapsKey}
          publicConfig={publicConfig}
          onConfigUpdated={onConfigUpdated}
          onRequireAuth={onRequireAuth}
          onNotify={onNotify}
          activeMapsKeyIndex={activeMapsKeyIndex}
          onShiftMapsKey={onShiftMapsKey}
        />
      )}
    </div>
  );
};
