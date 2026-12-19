import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Loader2, Minimize2, Save } from 'lucide-react';
import { useActiveOverlayCount } from './OverlayPortal';

interface FloatingFormSubmitDockProps {
  hasOpenOverlay?: boolean;
}

interface ActiveFormSnapshot {
  visible: boolean;
  label: string;
  buttonText: string;
  disabled: boolean;
  busy: boolean;
  isDirty: boolean;
}

const EMPTY_SNAPSHOT: ActiveFormSnapshot = {
  visible: false,
  label: '',
  buttonText: 'Save',
  disabled: false,
  busy: false,
  isDirty: false,
};

const QUICK_UTILITY_CTA_RE = /^(filter|search|send|go|create folder|find)$/i;

function isElementVisible(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 24 && rect.height > 24;
}

function findPrimarySubmitButton(form: HTMLFormElement): HTMLButtonElement | HTMLInputElement | null {
  const candidates = Array.from(
    form.querySelectorAll<HTMLButtonElement | HTMLInputElement>(
      '[data-dock-submit="true"], button[type="submit"], input[type="submit"]'
    )
  ).filter((btn) => isElementVisible(btn));

  if (candidates.length === 0) return null;
  const explicit = candidates.find((b) => b.dataset.dockSubmit === 'true');
  if (explicit) return explicit;
  // Prefer the final visible submit CTA in the form rather than top helper submit buttons
  return candidates[candidates.length - 1];
}

function readButtonText(btn: HTMLButtonElement | HTMLInputElement | null): string {
  if (!btn) return 'Save & Submit';
  if (btn instanceof HTMLInputElement) {
    return (btn.value || 'Save & Submit').trim();
  }
  const text = (btn.innerText || btn.textContent || btn.getAttribute('aria-label') || 'Save').replace(
    /\s+/g,
    ' '
  );
  return text.trim() || 'Save';
}

function isEligibleForm(form: HTMLFormElement): boolean {
  if (!isElementVisible(form)) return false;
  if (form.dataset.noSubmitDock === 'true') return false;

  const submitBtn = findPrimarySubmitButton(form);
  if (!submitBtn) return false;

  const fieldCount = form.querySelectorAll(
    'input:not([type="hidden"]):not([type="file"]):not([type="submit"]):not([type="button"]), textarea, select'
  ).length;
  const ctaText = readButtonText(submitBtn);
  if (fieldCount <= 1 && QUICK_UTILITY_CTA_RE.test(ctaText)) {
    return false;
  }

  return true;
}

function deriveFormLabel(form: HTMLFormElement, ctaText: string): string {
  const explicit = form.dataset.dockLabel?.trim();
  if (explicit) return explicit;

  const heading = form.closest('[role="dialog"], section, div')?.querySelector('h1, h2, h3');
  const headingText = heading?.textContent?.replace(/\s+/g, ' ').trim();
  if (headingText && headingText.length <= 28) {
    return headingText;
  }

  const cleanCta = ctaText.replace(/\.\.\.$/, '').trim();
  if (cleanCta.length > 0 && cleanCta.length <= 24) {
    return cleanCta;
  }
  return 'Form Ready';
}

export const FloatingFormSubmitDock: React.FC<FloatingFormSubmitDockProps> = ({
  hasOpenOverlay = false,
}) => {
  const activeOverlayCount = useActiveOverlayCount();
  const [minimized, setMinimized] = useState(false);
  const [snapshot, setSnapshot] = useState<ActiveFormSnapshot>(EMPTY_SNAPSHOT);
  const activeFormRef = useRef<HTMLFormElement | null>(null);
  const preferredFormRef = useRef<HTMLFormElement | null>(null);
  const dirtyFormsRef = useRef<WeakSet<HTMLFormElement>>(new WeakSet());

  const syncSnapshotFromForm = useCallback((form: HTMLFormElement | null) => {
    if (!form || !isEligibleForm(form)) {
      activeFormRef.current = null;
      setSnapshot((prev) => (prev.visible ? EMPTY_SNAPSHOT : prev));
      return;
    }

    activeFormRef.current = form;
    const submitBtn = findPrimarySubmitButton(form);
    const rawText = readButtonText(submitBtn);
    const shortCta = rawText.length > 22 ? `${rawText.slice(0, 20).trim()}…` : rawText;
    const label = deriveFormLabel(form, rawText);
    const disabled = Boolean(submitBtn?.disabled);
    const busy = /\.\.\.$|saving|submitting|publishing|creating|processing/i.test(rawText);
    const isDirty = dirtyFormsRef.current.has(form);

    setSnapshot((prev) => {
      if (
        prev.visible &&
        prev.label === label &&
        prev.buttonText === shortCta &&
        prev.disabled === disabled &&
        prev.busy === busy &&
        prev.isDirty === isDirty
      ) {
        return prev;
      }
      return {
        visible: true,
        label,
        buttonText: shortCta,
        disabled,
        busy,
        isDirty,
      };
    });
  }, []);

  const refreshActiveForm = useCallback(() => {
    if (typeof document === 'undefined') return;
    const allForms = Array.from(document.querySelectorAll('form')).filter((f) =>
      isEligibleForm(f)
    );

    if (allForms.length === 0) {
      preferredFormRef.current = null;
      syncSnapshotFromForm(null);
      return;
    }

    // If a modal/drawer overlay containing a form is open, prioritize the topmost overlay's forms
    const modalOverlays = Array.from(
      document.querySelectorAll<HTMLElement>('[role="dialog"], .fixed.inset-0')
    ).filter((el) => isElementVisible(el));

    let scopedForms = allForms;
    if (modalOverlays.length > 0) {
      for (let i = modalOverlays.length - 1; i >= 0; i -= 1) {
        const overlay = modalOverlays[i];
        const inside = allForms.filter((f) => overlay.contains(f));
        if (inside.length > 0) {
          scopedForms = inside;
          break;
        }
      }
    }

    const activeEl = document.activeElement as HTMLElement | null;
    const focusedForm = activeEl?.closest('form') || null;
    if (focusedForm && scopedForms.includes(focusedForm)) {
      preferredFormRef.current = focusedForm;
      syncSnapshotFromForm(focusedForm);
      return;
    }

    if (preferredFormRef.current && scopedForms.includes(preferredFormRef.current)) {
      syncSnapshotFromForm(preferredFormRef.current);
      return;
    }

    // Auto-select the last-mounted eligible form inside scope (e.g. opened modal or expanded sub-form)
    const fallbackForm = scopedForms[scopedForms.length - 1] || null;
    preferredFormRef.current = fallbackForm;
    syncSnapshotFromForm(fallbackForm);
  }, [syncSnapshotFromForm]);

  useEffect(() => {
    let rafId = 0;
    const scheduleScan = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        refreshActiveForm();
      });
    };

    const handleFocusOrInput = (e: Event) => {
      const target = e.target as HTMLElement | null;
      const form = target?.closest?.('form') || null;
      if (form && isEligibleForm(form)) {
        preferredFormRef.current = form;
        if (e.type === 'input' || e.type === 'change') {
          dirtyFormsRef.current.add(form);
        }
      }
      scheduleScan();
    };

    const handleResetOrSubmit = (e: Event) => {
      const form = e.target as HTMLFormElement | null;
      if (form instanceof HTMLFormElement) {
        dirtyFormsRef.current.delete(form);
      }
      window.setTimeout(scheduleScan, 60);
    };

    scheduleScan();

    document.addEventListener('focusin', handleFocusOrInput, true);
    document.addEventListener('input', handleFocusOrInput, true);
    document.addEventListener('change', handleFocusOrInput, true);
    document.addEventListener('submit', handleResetOrSubmit, true);
    document.addEventListener('reset', handleResetOrSubmit, true);

    const observer = new MutationObserver(() => {
      scheduleScan();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['disabled', 'class', 'hidden', 'aria-hidden'],
    });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener('focusin', handleFocusOrInput, true);
      document.removeEventListener('input', handleFocusOrInput, true);
      document.removeEventListener('change', handleFocusOrInput, true);
      document.removeEventListener('submit', handleResetOrSubmit, true);
      document.removeEventListener('reset', handleResetOrSubmit, true);
      observer.disconnect();
    };
  }, [refreshActiveForm]);

  const handleTriggerSubmit = () => {
    const form = activeFormRef.current;
    if (!form || !form.isConnected) {
      refreshActiveForm();
      return;
    }
    const submitBtn = findPrimarySubmitButton(form);
    if (submitBtn?.disabled) return;

    try {
      if (typeof form.requestSubmit === 'function') {
        if (submitBtn) {
          form.requestSubmit(submitBtn);
        } else {
          form.requestSubmit();
        }
      } else {
        submitBtn?.click();
      }
    } catch {
      submitBtn?.click();
    }
  };

  // Always hide floating submit dock whenever any drawer, modal, lightbox, or confirmation dialog is open
  if (!snapshot.visible || hasOpenOverlay || activeOverlayCount > 0) return null;

  const positionClass =
    'bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-5 right-3 sm:right-5';

  if (minimized) {
    return (
      <div className={`fixed ${positionClass} z-[40]`}>
        <button
          type="button"
          onClick={() => setMinimized(false)}
          title={`Expand quick save (${snapshot.buttonText})`}
          aria-label={`Expand floating quick save button for ${snapshot.label}`}
          className="brand-btn relative w-12 h-12 rounded-2xl shadow-2xl border border-white/25 inline-flex items-center justify-center active:scale-95 transition-transform"
        >
          {snapshot.busy ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Save className="w-5 h-5" />
          )}
          {snapshot.isDirty && (
            <span
              aria-hidden="true"
              className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-amber-400 border-2 border-white dark:border-slate-900"
            />
          )}
        </button>
      </div>
    );
  }

  return (
    <div
      className={`fixed ${positionClass} z-[40] max-w-[calc(100vw-24px)]`}
      role="region"
      aria-label="Quick Form Save Controls"
    >
      <div className="min-h-[48px] rounded-2xl border border-slate-200/90 dark:border-slate-700/90 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-2xl px-2 py-1.5 flex items-center gap-2">
        <div className="hidden sm:flex items-center gap-1.5 pl-1.5 pr-1 min-w-0">
          {snapshot.isDirty && (
            <span
              aria-hidden="true"
              className="w-2 h-2 rounded-full bg-amber-500 shrink-0"
              title="Unsaved edits ready"
            />
          )}
          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 max-w-[128px] truncate">
            {snapshot.label}
          </span>
        </div>

        <button
          type="button"
          disabled={snapshot.disabled}
          onClick={handleTriggerSubmit}
          className="brand-btn min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shadow-sm active:scale-[0.98] transition-transform disabled:opacity-50"
        >
          {snapshot.busy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : (
            <Check className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{snapshot.buttonText}</span>
        </button>

        <button
          type="button"
          onClick={() => setMinimized(true)}
          title="Minimize to corner icon"
          aria-label="Minimize quick save bar to corner icon"
          className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center shrink-0 transition-colors"
        >
          <Minimize2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
