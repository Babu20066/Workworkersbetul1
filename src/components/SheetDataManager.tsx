import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  FileSpreadsheet,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  adminMigrateSheetRoles,
  createCollectionRecord,
  deleteCollectionRecord,
  ensureCollection,
  fetchCollectionRecords,
  fetchUniversalCapabilities,
  listCollections,
  universalSetCollectionPolicy,
  updateCollectionRecord,
} from '../services/appsScriptBackend';
import {
  COLLECTION_POLICY_META,
  type CollectionAccessPolicy,
  type DynamicCollectionMeta,
  type DynamicRecord,
} from '../types';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

interface SheetDataManagerProps {
  uid: string | null;
  isAdmin: boolean;
  appsScriptConnected: boolean;
  onRequireAuth: () => void;
  onNotify?: (message: string) => void;
}

const SYSTEM_COLUMNS = new Set(['id', 'ownerUid', 'createdAt', 'updatedAt', 'extraJson']);
const ALL_POLICIES: CollectionAccessPolicy[] = [
  'owner_only',
  'public_read_auth_write',
  'public_read_admin_write',
  'auth_read_owner_write',
  'admin_only',
];

export const SheetDataManager: React.FC<SheetDataManagerProps> = ({
  uid,
  isAdmin,
  appsScriptConnected,
  onRequireAuth,
  onNotify,
}) => {
  const [collections, setCollections] = useState<DynamicCollectionMeta[]>([]);
  const [activeSheet, setActiveSheet] = useState<string>('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<DynamicRecord[]>([]);
  const [totalRows, setTotalRows] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(25);
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  const [loadingList, setLoadingList] = useState(false);
  const [loadingRows, setLoadingRows] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Create New Sheet Modal
  const [showNewSheetModal, setShowNewSheetModal] = useState(false);
  const [newSheetName, setNewSheetName] = useState('');
  const [newSheetCols, setNewSheetCols] = useState('title, status, amount, notes');
  const [newSheetPolicy, setNewSheetPolicy] = useState<CollectionAccessPolicy>('owner_only');
  const [newSheetDesc, setNewSheetDesc] = useState('');
  const [creatingSheet, setCreatingSheet] = useState(false);

  // Live Policy Inspector state
  const [savingPolicy, setSavingPolicy] = useState(false);

  // Add / Edit Row Modal
  const [rowModalMode, setRowModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [rowFormValues, setRowFormValues] = useState<Record<string, string>>({});
  const [extraColName, setExtraColName] = useState('');
  const [savingRow, setSavingRow] = useState(false);

  // Inline Delete Confirm
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [migratingRoles, setMigratingRoles] = useState(false);
  const [roleMigrationNotice, setRoleMigrationNotice] = useState<string | null>(null);

  const loadCollections = useCallback(async (preferredSheet?: string) => {
    setLoadingList(true);
    setError(null);
    try {
      let list: DynamicCollectionMeta[] = [];
      try {
        const caps = await fetchUniversalCapabilities();
        if (Array.isArray(caps.collections) && caps.collections.length > 0) {
          list = caps.collections.filter((c) => !c.isReserved);
        }
      } catch {
        list = [];
      }
      if (list.length === 0) {
        list = (await listCollections()).filter((c) => !c.isReserved);
      }
      setCollections(list);
      setActiveSheet((prev) => {
        if (preferredSheet && list.some((c) => c.name === preferredSheet)) {
          return preferredSheet;
        }
        if (prev && list.some((c) => c.name === prev)) return prev;
        const customFirst = list.find((c) => !c.isCore);
        return customFirst?.name || list[0]?.name || '';
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Google Sheets list.');
    } finally {
      setLoadingList(false);
    }
  }, []);

  const loadRows = useCallback(
    async (sheetName: string, searchQuery: string, targetPage: number) => {
      if (!sheetName) {
        setHeaders([]);
        setRows([]);
        setTotalRows(0);
        return;
      }
      setLoadingRows(true);
      setError(null);
      try {
        const res = await fetchCollectionRecords({
          collection: sheetName,
          search: searchQuery,
          page: targetPage,
          pageSize,
        });
        setHeaders(res.headers);
        setRows(res.rows);
        setTotalRows(res.total);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to fetch rows.');
      } finally {
        setLoadingRows(false);
      }
    },
    [pageSize]
  );

  useEffect(() => {
    void loadCollections();
  }, [loadCollections, appsScriptConnected]);

  useEffect(() => {
    if (activeSheet) {
      void loadRows(activeSheet, appliedSearch, page);
    }
  }, [activeSheet, appliedSearch, page, loadRows]);

  const activeMeta = collections.find((c) => c.name === activeSheet) || null;
  const editableColumns = headers.filter((h) => !SYSTEM_COLUMNS.has(h));
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));

  const handleCreateSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) {
      onRequireAuth();
      return;
    }
    setCreatingSheet(true);
    setError(null);
    try {
      const cols = newSheetCols
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
      const res = await ensureCollection(newSheetName, cols, {
        policy: newSheetPolicy,
        description: newSheetDesc.trim() || undefined,
      });
      setShowNewSheetModal(false);
      setNewSheetName('');
      setNewSheetCols('title, status, amount, notes');
      setNewSheetPolicy('owner_only');
      setNewSheetDesc('');
      setPage(1);
      setAppliedSearch('');
      setSearchInput('');
      await loadCollections(res.collection.name);
      await loadRows(res.collection.name, '', 1);
      onNotify?.(
        res.created
          ? `New Google Sheet tab "${res.collection.name}" created with ${COLLECTION_POLICY_META[newSheetPolicy].shortLabel} policy.`
          : `Updated columns on "${res.collection.name}".`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create sheet.');
    } finally {
      setCreatingSheet(false);
    }
  };

  const handleUpdateSheetPolicy = async (nextPolicy: CollectionAccessPolicy) => {
    if (!activeSheet || !activeMeta || activeMeta.isCore) return;
    setSavingPolicy(true);
    setError(null);
    try {
      await universalSetCollectionPolicy({
        collection: activeSheet,
        policy: nextPolicy,
        description: activeMeta.description || '',
      });
      setCollections((prev) =>
        prev.map((c) => (c.name === activeSheet ? { ...c, policy: nextPolicy } : c))
      );
      onNotify?.(
        `Access policy for "${activeSheet}" updated to ${COLLECTION_POLICY_META[nextPolicy].label}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update access policy.');
    } finally {
      setSavingPolicy(false);
    }
  };

  const openCreateRowModal = () => {
    if (!uid) {
      onRequireAuth();
      return;
    }
    const initial: Record<string, string> = {};
    for (const col of editableColumns) {
      initial[col] = '';
    }
    if (Object.keys(initial).length === 0) {
      initial.title = '';
      initial.notes = '';
    }
    setRowFormValues(initial);
    setEditingRowId(null);
    setExtraColName('');
    setRowModalMode('create');
  };

  const openEditRowModal = (row: DynamicRecord) => {
    if (!uid) {
      onRequireAuth();
      return;
    }
    const initial: Record<string, string> = {};
    for (const col of editableColumns) {
      const val = row[col];
      initial[col] = val === undefined || val === null ? '' : String(val);
    }
    setRowFormValues(initial);
    setEditingRowId(row.id);
    setExtraColName('');
    setRowModalMode('edit');
  };

  const handleAddDynamicField = () => {
    const clean = extraColName
      .trim()
      .replace(/[^a-zA-Z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
    if (!clean || SYSTEM_COLUMNS.has(clean)) return;
    setRowFormValues((prev) => ({ ...prev, [clean]: prev[clean] ?? '' }));
    setExtraColName('');
  };

  const handleSaveRow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSheet) return;
    setSavingRow(true);
    setError(null);
    try {
      if (rowModalMode === 'create') {
        const res = await createCollectionRecord(activeSheet, rowFormValues);
        setHeaders(res.headers);
        setRows((prev) => [res.record, ...prev]);
        setTotalRows((n) => n + 1);
        setCollections((prev) =>
          prev.map((c) =>
            c.name === activeSheet
              ? { ...c, headers: res.headers, rowCount: c.rowCount + 1 }
              : c
          )
        );
        onNotify?.(`Row saved to "${activeSheet}".`);
      } else if (rowModalMode === 'edit' && editingRowId) {
        const res = await updateCollectionRecord(activeSheet, editingRowId, rowFormValues);
        setHeaders(res.headers);
        setRows((prev) => prev.map((r) => (r.id === editingRowId ? res.record : r)));
        onNotify?.(`Row updated in "${activeSheet}".`);
      }
      setRowModalMode(null);
      setEditingRowId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save row.');
    } finally {
      setSavingRow(false);
    }
  };

  const handleConfirmDeleteRow = async (rowId: string) => {
    if (!activeSheet) return;
    setDeletingId(rowId);
    setError(null);
    try {
      await deleteCollectionRecord(activeSheet, rowId);
      setRows((prev) => prev.filter((r) => r.id !== rowId));
      setTotalRows((n) => Math.max(0, n - 1));
      setCollections((prev) =>
        prev.map((c) =>
          c.name === activeSheet ? { ...c, rowCount: Math.max(0, c.rowCount - 1) } : c
        )
      );
      setConfirmDeleteId(null);
      onNotify?.(`Row deleted from "${activeSheet}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete row.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportCsv = () => {
    if (!activeSheet || headers.length === 0) return;
    const escapeCell = (raw: unknown) => {
      let str = raw === undefined || raw === null ? '' : String(raw);
      if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
      }
      if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };
    const lines = [
      headers.map(escapeCell).join(','),
      ...rows.map((r) => headers.map((h) => escapeCell(r[h])).join(',')),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeSheet}_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    onNotify?.(`Exported ${rows.length} rows from "${activeSheet}" as CSV.`);
  };

  const handleMigrateSheetRoles = async () => {
    if (!uid) {
      onRequireAuth();
      return;
    }
    setMigratingRoles(true);
    setError(null);
    setRoleMigrationNotice(null);
    try {
      const res = await adminMigrateSheetRoles();
      if (res.needsScriptVersionBump) {
        const msg =
          'Local roles normalized to Admin / User. Deploy the latest Apps Script Code.gs (same Web App URL) and click Normalize Roles again to update remote Google Sheet cells.';
        setRoleMigrationNotice(msg);
        onNotify?.(msg);
      } else {
        const msg =
          res.updatedCount > 0
            ? `Updated ${res.updatedCount} of ${res.totalScanned} Users rows in Google Sheets to Admin / User roles.`
            : `All ${res.totalScanned} Users rows are already normalized to Admin / User roles.`;
        setRoleMigrationNotice(msg);
        onNotify?.(msg);
      }
      await loadCollections(activeSheet);
      if (activeSheet) await loadRows(activeSheet, appliedSearch, page);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to normalize sheet roles.');
    } finally {
      setMigratingRoles(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Table2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Auto-Sheet Data Manager
                </h3>
                <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {collections.length} sheets
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Auto-create new Google Sheet tabs &amp; columns for any future app update, then fetch, add, edit, or delete rows directly here.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                void loadCollections(activeSheet);
                if (activeSheet) void loadRows(activeSheet, appliedSearch, page);
              }}
              disabled={loadingList || loadingRows}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingList || loadingRows ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!activeSheet || rows.length === 0}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 disabled:opacity-45"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => void handleMigrateSheetRoles()}
                disabled={migratingRoles}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/80 dark:hover:bg-indigo-900/50 inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Shield className="w-3.5 h-3.5" />
                {migratingRoles ? 'Updating Roles...' : 'Normalize Roles (Admin / User)'}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (!uid) {
                  onRequireAuth();
                  return;
                }
                setShowNewSheetModal(true);
              }}
              className="brand-btn min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              New Sheet Tab
            </button>
          </div>
        </div>

        {roleMigrationNotice && (
          <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950/40 px-3.5 py-2.5 text-xs text-indigo-800 dark:text-indigo-200">
            {roleMigrationNotice}
          </div>
        )}

        {/* Sheet Selector Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {loadingList && collections.length === 0 ? (
            <div role="status" aria-busy="true" aria-label="Loading sheets" className="flex gap-2">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-9 w-28 rounded-xl skeleton-shimmer shrink-0"
                />
              ))}
            </div>
          ) : (
            collections.map((col) => {
              const selected = col.name === activeSheet;
              return (
                <button
                  key={col.name}
                  type="button"
                  onClick={() => {
                    setActiveSheet(col.name);
                    setPage(1);
                    setAppliedSearch('');
                    setSearchInput('');
                    setConfirmDeleteId(null);
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
                    selected
                      ? 'brand-soft'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 opacity-75" />
                  <span>{col.name}</span>
                  <span className="font-mono text-[11px] opacity-70 tabular-nums">
                    ({col.rowCount})
                  </span>
                </button>
              );
            })
          )}
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {/* Live Schema & Access Policy Inspector */}
        {activeSheet && activeMeta && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-slate-900 dark:text-white font-mono">
                    {activeMeta.name}
                  </span>
                  <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {activeMeta.isCore ? 'Core Platform Table' : 'Auto-Managed Feature Sheet'}
                  </span>
                  <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {(headers.length > 0 ? headers : activeMeta.headers).length} columns · {totalRows} rows
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {activeMeta.isCore
                    ? 'Protected core table. Future feature fields automatically store in extraJson without modifying Apps Script.'
                    : activeMeta.description ||
                      COLLECTION_POLICY_META[activeMeta.policy || 'owner_only'].description}
                </p>
              </div>

              {activeMeta.isCore ? (
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  <span>Protected Core Policy</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    <Shield className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Access Policy:</span>
                  </div>
                  {isAdmin ? (
                    <select
                      aria-label="Collection access policy"
                      value={activeMeta.policy || 'owner_only'}
                      disabled={savingPolicy}
                      onChange={(e) =>
                        void handleUpdateSheetPolicy(e.target.value as CollectionAccessPolicy)
                      }
                      className="min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 disabled:opacity-50"
                    >
                      {ALL_POLICIES.map((pol) => (
                        <option key={pol} value={pol}>
                          {COLLECTION_POLICY_META[pol].label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {COLLECTION_POLICY_META[activeMeta.policy || 'owner_only'].label}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Live Column Schema Strip */}
            <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-slate-200/70 dark:border-slate-800">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
                Live Schema:
              </span>
              {(headers.length > 0 ? headers : activeMeta.headers).map((colName) => {
                const isSys = SYSTEM_COLUMNS.has(colName);
                return (
                  <code
                    key={colName}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-mono border ${
                      isSys
                        ? 'border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400'
                        : 'border-indigo-200/80 dark:border-indigo-900/70 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'
                    }`}
                    title={isSys ? 'Managed system column' : 'Feature / custom column'}
                  >
                    {colName}
                  </code>
                );
              })}
            </div>
          </div>
        )}

        {/* Active Sheet Toolbar */}
        {activeSheet && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <form
              data-no-submit-dock="true"
              onSubmit={(e) => {
                e.preventDefault();
                setPage(1);
                setAppliedSearch(searchInput.trim());
              }}
              className="flex items-center gap-2 flex-1 max-w-md"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder={`Search rows in ${activeSheet}...`}
                  className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <button
                type="submit"
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Filter
              </button>
            </form>

            <div className="flex items-center gap-2.5">
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {totalRows} {totalRows === 1 ? 'row' : 'rows'}
                {activeMeta?.isCore ? ' · Core tab' : ' · Custom sheet'}
              </span>
              {!activeMeta?.isCore && (
                <button
                  type="button"
                  onClick={openCreateRowModal}
                  className="brand-btn min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Row
                </button>
              )}
            </div>
          </div>
        )}

        {/* Data Table */}
        {loadingRows ? (
          <div role="status" aria-busy="true" aria-label="Loading rows" className="space-y-2 py-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-10 rounded-xl skeleton-shimmer"
              />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 p-7 text-center space-y-2">
            <Database className="w-6 h-6 mx-auto text-slate-400" />
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {appliedSearch
                ? `No rows match "${appliedSearch}" in ${activeSheet}`
                : `No rows in ${activeSheet || 'this sheet'} yet`}
            </div>
            <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
              {activeMeta?.isCore
                ? 'Core tabs populate automatically as users post jobs, apply, upload Drive files, or submit reviews.'
                : 'Add your first row below — any new field you introduce will automatically create a new column in Google Sheets.'}
            </p>
            {!activeMeta?.isCore && activeSheet && (
              <button
                type="button"
                onClick={openCreateRowModal}
                className="brand-btn mt-1 min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Add First Row
              </button>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-x-auto">
            <table className="min-w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70">
                  {headers.slice(0, 7).map((h) => (
                    <th
                      key={h}
                      className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 whitespace-nowrap"
                    >
                      {h}
                    </th>
                  ))}
                  <th className="px-3 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {rows.map((row) => {
                  const canMutate =
                    Boolean(uid) &&
                    !activeMeta?.isCore &&
                    (isAdmin || !row.ownerUid || row.ownerUid === uid);
                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {headers.slice(0, 7).map((h) => {
                        const rawVal = row[h];
                        const displayVal =
                          rawVal === undefined || rawVal === null || rawVal === ''
                            ? '—'
                            : String(rawVal);
                        const isMono = h === 'id' || h.toLowerCase().includes('at') || typeof rawVal === 'number';
                        return (
                          <td
                            key={h}
                            className={`px-3 py-2.5 max-w-[200px] truncate text-slate-800 dark:text-slate-200 ${
                              isMono ? 'font-mono text-[11px] tabular-nums' : ''
                            }`}
                            title={displayVal}
                          >
                            {h === 'id' && displayVal.length > 14
                              ? `${displayVal.slice(0, 12)}…`
                              : displayVal}
                          </td>
                        );
                      })}
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        {canMutate ? (
                          confirmDeleteId === row.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingId === row.id}
                                onClick={() => void handleConfirmDeleteRow(row.id)}
                                className="min-h-[30px] px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700 disabled:opacity-50"
                              >
                                {deletingId === row.id ? '...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[30px] px-2 py-1 text-[11px] text-slate-500"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditRowModal(row)}
                                title="Edit row"
                                aria-label="Edit row"
                                className="min-w-[32px] min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(row.id)}
                                title="Delete row"
                                aria-label="Delete row"
                                className="min-w-[32px] min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center text-slate-500 hover:text-red-600 hover:border-red-200 dark:hover:border-red-900"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )
                        ) : (
                          <span className="text-[11px] text-slate-400">Read-only</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalRows > pageSize && (
          <div className="flex items-center justify-between pt-1 text-xs text-slate-500">
            <span className="font-mono tabular-nums">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 inline-flex items-center gap-1"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal: Create New Google Sheet Tab */}
      {showNewSheetModal && (
        <OverlayPortal>
          <div
            className={`fixed inset-0 ${OVERLAY_Z.modal} flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4`}
            onClick={() => setShowNewSheetModal(false)}
          >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Create Auto-Synced Google Sheet
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Creates a new tab in your RozgarMap spreadsheet with frozen headers.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewSheetModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSheet} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Sheet Tab Name *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={40}
                  value={newSheetName}
                  onChange={(e) => setNewSheetName(e.target.value)}
                  placeholder="e.g. Daily_Attendance, Shop_Expenses, Material_Logs"
                  className="w-full min-h-[42px] px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Column Names (comma separated)
                </label>
                <input
                  type="text"
                  value={newSheetCols}
                  onChange={(e) => setNewSheetCols(e.target.value)}
                  placeholder="workerName, shiftDate, status, amount"
                  className="w-full min-h-[42px] px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  System columns (<code className="font-mono">id, ownerUid, createdAt, updatedAt</code>) are added automatically.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Server Access Policy
                </label>
                <select
                  value={newSheetPolicy}
                  onChange={(e) => setNewSheetPolicy(e.target.value as CollectionAccessPolicy)}
                  className="w-full min-h-[42px] px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  {ALL_POLICIES.map((pol) => (
                    <option key={pol} value={pol}>
                      {COLLECTION_POLICY_META[pol].label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {COLLECTION_POLICY_META[newSheetPolicy].description}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Purpose / Description (Optional)
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={newSheetDesc}
                  onChange={(e) => setNewSheetDesc(e.target.value)}
                  placeholder="e.g. Stores worker attendance check-ins per shift"
                  className="w-full min-h-[40px] px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowNewSheetModal(false)}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingSheet || newSheetName.trim().length < 2}
                  className="brand-btn min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50"
                >
                  {creatingSheet ? 'Creating Sheet...' : 'Create Sheet Tab'}
                </button>
              </div>
            </form>
          </div>
          </div>
        </OverlayPortal>
      )}

      {/* Modal: Add or Edit Row */}
      {rowModalMode && (
        <OverlayPortal>
          <div
            className={`fixed inset-0 ${OVERLAY_Z.modal} flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4`}
            onClick={() => setRowModalMode(null)}
          >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl max-h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {rowModalMode === 'create'
                    ? `Add Row to ${activeSheet}`
                    : `Edit Row in ${activeSheet}`}
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Changes sync directly to your Google Sheet tab.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRowModalMode(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRow} className="overflow-y-auto p-5 space-y-3.5">
              {Object.keys(rowFormValues).map((col) => (
                <div key={col}>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {col}
                  </label>
                  <input
                    type="text"
                    value={rowFormValues[col] ?? ''}
                    onChange={(e) =>
                      setRowFormValues((prev) => ({ ...prev, [col]: e.target.value }))
                    }
                    className="w-full min-h-[40px] px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
              ))}

              {/* Auto-Evolve Column Adder */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Add a New Column Automatically (Optional)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={extraColName}
                    onChange={(e) => setExtraColName(e.target.value)}
                    placeholder="e.g. phoneNumber or photoLink"
                    className="flex-1 min-h-[38px] px-3 py-1.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={handleAddDynamicField}
                    disabled={!extraColName.trim()}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
                  >
                    + Add Column
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setRowModalMode(null)}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRow}
                  className="brand-btn min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50"
                >
                  {savingRow
                    ? 'Saving...'
                    : rowModalMode === 'create'
                    ? 'Save Row'
                    : 'Update Row'}
                </button>
              </div>
            </form>
          </div>
          </div>
        </OverlayPortal>
      )}
    </div>
  );
};
