import { useEffect } from 'react';

/**
 * Global Active Form Shield & Safe Auto-Save Draft Manager
 *
 * 1) Ref-counted Active Form Lock:
 *    Any open form modal or dirty inline form registers its ID here so background
 *    polling, visibility-return, focus-return, and silent reconnect refreshes pause
 *    automatically until the user submits or exits the form.
 *
 * 2) Security-Safe Auto-Save Form Drafts:
 *    Persists non-sensitive form inputs in localStorage (scoped by uid + formId)
 *    with a 24-hour TTL so returning from mobile camera/gallery pickers or
 *    accidental tab reloads restores typed fields without losing work.
 *    Never pass raw passwords, PINs, or full Aadhaar numbers to saveFormDraft.
 */

type FormLockListener = (activeCount: number) => void;

const activeFormLocks = new Set<string>();
const formLockListeners = new Set<FormLockListener>();

function notifyFormLockListeners(): void {
  const count = activeFormLocks.size;
  for (const listener of formLockListeners) {
    try {
      listener(count);
    } catch {
      // Ignore individual subscriber error
    }
  }
}

export function acquireFormLock(formId: string): void {
  if (!formId) return;
  if (!activeFormLocks.has(formId)) {
    activeFormLocks.add(formId);
    notifyFormLockListeners();
  }
}

export function releaseFormLock(formId: string): void {
  if (!formId) return;
  if (activeFormLocks.delete(formId)) {
    notifyFormLockListeners();
  }
}

export function hasActiveFormLock(): boolean {
  return activeFormLocks.size > 0;
}

export function getActiveFormLockCount(): number {
  return activeFormLocks.size;
}

export function subscribeFormLock(listener: FormLockListener): () => void {
  formLockListeners.add(listener);
  return () => {
    formLockListeners.delete(listener);
  };
}

/**
 * React hook that holds a global form lock whenever `active` is true,
 * automatically releasing it on false or unmount.
 */
export function useFormShieldLock(formId: string, active: boolean): void {
  useEffect(() => {
    if (!active || !formId) return;
    acquireFormLock(formId);
    return () => {
      releaseFormLock(formId);
    };
  }, [formId, active]);
}

// ==================== SAFE LOCAL FORM DRAFT PERSISTENCE ====================

const FORM_DRAFT_PREFIX = 'rozgarmap_form_draft_v1::';
const DEFAULT_DRAFT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

interface StoredFormDraftEnvelope<T> {
  v: 1;
  savedAt: string;
  data: T;
}

function buildDraftKey(uid: string | null | undefined, formId: string): string {
  const safeUid = String(uid || 'guest').trim() || 'guest';
  return `${FORM_DRAFT_PREFIX}${safeUid}::${formId}`;
}

export function saveFormDraft<T>(
  uid: string | null | undefined,
  formId: string,
  data: T
): void {
  if (typeof window === 'undefined' || !formId) return;
  try {
    const envelope: StoredFormDraftEnvelope<T> = {
      v: 1,
      savedAt: new Date().toISOString(),
      data,
    };
    localStorage.setItem(buildDraftKey(uid, formId), JSON.stringify(envelope));
  } catch {
    // Ignore storage quota / private mode issues
  }
}

export function loadFormDraft<T>(
  uid: string | null | undefined,
  formId: string,
  maxAgeMs = DEFAULT_DRAFT_TTL_MS
): { data: T; savedAt: string } | null {
  if (typeof window === 'undefined' || !formId) return null;
  const key = buildDraftKey(uid, formId);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredFormDraftEnvelope<T>>;
    if (!parsed || parsed.v !== 1 || !parsed.data || !parsed.savedAt) {
      localStorage.removeItem(key);
      return null;
    }
    const savedMs = Date.parse(parsed.savedAt);
    if (Number.isNaN(savedMs) || Date.now() - savedMs > maxAgeMs) {
      localStorage.removeItem(key);
      return null;
    }
    return { data: parsed.data, savedAt: parsed.savedAt };
  } catch {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore
    }
    return null;
  }
}

export function clearFormDraft(uid: string | null | undefined, formId: string): void {
  if (typeof window === 'undefined' || !formId) return;
  try {
    localStorage.removeItem(buildDraftKey(uid, formId));
  } catch {
    // Ignore
  }
}
