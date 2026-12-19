import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

/**
 * Semantic Z-Index Hierarchy for RozgarMap.
 * Every portaled overlay uses one of these tiers so maps, drawers, modals,
 * lightboxes, and confirmation dialogs NEVER overlap out of order.
 */
export const OVERLAY_Z = {
  /** Mobile left navigation drawer */
  navDrawer: 'z-[45]',
  /** Slide-over detail & utility drawers (Job Detail, Notifications, Sync Queue, Messages, History) */
  drawer: 'z-[60]',
  /** Primary form & action modals (Post Job, Auth, Wallet, Share, Rating, Verification, Admin Review, etc.) */
  modal: 'z-[70]',
  /** Stacked secondary modals (UPI Payment, Invite Worker, Applicant Compare, Settlement) */
  stackedModal: 'z-[80]',
  /** Full-screen photo, document & receipt lightboxes */
  lightbox: 'z-[90]',
  /** Workspace confirmation dialog (always above every drawer, modal, and lightbox) */
  workspaceConfirm: 'z-[110]',
  /** Global system alert & destructive confirmation dialog (highest interactive layer) */
  appDialog: 'z-[120]',
  /** Non-blocking completion toast banner */
  toast: 'z-[130]',
} as const;

type OverlayCountListener = (count: number) => void;

let activeOverlayCount = 0;
const overlayListeners = new Set<OverlayCountListener>();

function notifyOverlayListeners(): void {
  for (const listener of overlayListeners) {
    try {
      listener(activeOverlayCount);
    } catch {
      // Ignore individual subscriber error
    }
  }
}

export function getActiveOverlayCount(): number {
  return activeOverlayCount;
}

export function useActiveOverlayCount(): number {
  const [count, setCount] = useState<number>(() => activeOverlayCount);

  useEffect(() => {
    setCount(activeOverlayCount);
    const listener: OverlayCountListener = (next) => setCount(next);
    overlayListeners.add(listener);
    return () => {
      overlayListeners.delete(listener);
    };
  }, []);

  return count;
}

interface OverlayPortalProps {
  children: React.ReactNode;
  /** Whether mounting this portal should lock background body scrolling (default: true). */
  lockScroll?: boolean;
  /** Whether this overlay counts toward hiding FloatingFormSubmitDock & marking app shell inert (default: true). */
  countsAsOverlay?: boolean;
}

/**
 * Mounts any modal, drawer, lightbox, or confirmation dialog directly on
 * `document.body` to escape all local CSS transform/backdrop-filter stacking
 * contexts, while automatically tracking global overlay count & scroll lock.
 */
export const OverlayPortal: React.FC<OverlayPortalProps> = ({
  children,
  lockScroll = true,
  countsAsOverlay = true,
}) => {
  useBodyScrollLock(lockScroll);

  useEffect(() => {
    if (!countsAsOverlay) return;
    activeOverlayCount += 1;
    notifyOverlayListeners();
    return () => {
      activeOverlayCount = Math.max(0, activeOverlayCount - 1);
      notifyOverlayListeners();
    };
  }, [countsAsOverlay]);

  if (typeof document === 'undefined') return null;
  return createPortal(children, document.body);
};
