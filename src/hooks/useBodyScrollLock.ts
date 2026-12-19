import { useEffect } from 'react';

let activeScrollLockCount = 0;
let savedScrollY = 0;
let prevStyles: {
  htmlOverflow: string;
  htmlOverscroll: string;
  bodyPosition: string;
  bodyTop: string;
  bodyLeft: string;
  bodyRight: string;
  bodyWidth: string;
  bodyOverflow: string;
} | null = null;

function applyScrollLock(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  savedScrollY = window.scrollY;
  const html = document.documentElement;
  const body = document.body;

  prevStyles = {
    htmlOverflow: html.style.overflow,
    htmlOverscroll: html.style.overscrollBehavior,
    bodyPosition: body.style.position,
    bodyTop: body.style.top,
    bodyLeft: body.style.left,
    bodyRight: body.style.right,
    bodyWidth: body.style.width,
    bodyOverflow: body.style.overflow,
  };

  html.style.overflow = 'hidden';
  html.style.overscrollBehavior = 'none';
  body.style.position = 'fixed';
  body.style.top = `-${savedScrollY}px`;
  body.style.left = '0';
  body.style.right = '0';
  body.style.width = '100%';
  body.style.overflow = 'hidden';
}

function releaseScrollLock(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !prevStyles) return;
  const html = document.documentElement;
  const body = document.body;

  html.style.overflow = prevStyles.htmlOverflow;
  html.style.overscrollBehavior = prevStyles.htmlOverscroll;
  body.style.position = prevStyles.bodyPosition;
  body.style.top = prevStyles.bodyTop;
  body.style.left = prevStyles.bodyLeft;
  body.style.right = prevStyles.bodyRight;
  body.style.width = prevStyles.bodyWidth;
  body.style.overflow = prevStyles.bodyOverflow;

  const restoreY = savedScrollY;
  prevStyles = null;
  window.scrollTo({ top: restoreY, behavior: 'instant' as ScrollBehavior });
}

/**
 * Globally ref-counted scroll lock: locks background scrolling on the first
 * active overlay (0 -> 1) and restores exact scroll position only when the
 * final active overlay closes (1 -> 0). Safe across nested modals and dialogs.
 */
export function useBodyScrollLock(locked: boolean): void {
  useEffect(() => {
    if (!locked || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    if (activeScrollLockCount === 0) {
      applyScrollLock();
    }
    activeScrollLockCount += 1;

    return () => {
      activeScrollLockCount = Math.max(0, activeScrollLockCount - 1);
      if (activeScrollLockCount === 0) {
        releaseScrollLock();
      }
    };
  }, [locked]);
}
