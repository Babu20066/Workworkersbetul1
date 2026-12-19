import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GripVertical, Plus } from 'lucide-react';
import type { NetworkIdentity } from '../types';
import { OverlayPortal, useActiveOverlayCount } from './OverlayPortal';
import { STATUS_VISUAL_CONFIG } from './HeaderStatusSwitcher';

const FAB_STORAGE_KEY = 'rm_movable_post_job_fab_pos_v1';
const DRAG_THRESHOLD_PX = 6;

interface FabPosition {
  x: number;
  y: number;
}

interface MovablePostJobFabProps {
  label: string;
  activeIdentity: NetworkIdentity;
  onPostJob: () => void;
}

function getSafeBounds(btnWidth: number, btnHeight: number) {
  if (typeof window === 'undefined') {
    return { minX: 12, maxX: 300, minY: 70, maxY: 600 };
  }
  const isMobile = window.innerWidth < 768;
  const minX = 12;
  const maxX = Math.max(minX, window.innerWidth - btnWidth - 12);
  const minY = 68;
  const bottomClear = isMobile ? 104 : 24;
  const maxY = Math.max(minY, window.innerHeight - btnHeight - bottomClear);
  return { minX, maxX, minY, maxY };
}

function clampPosition(pos: FabPosition, btnWidth: number, btnHeight: number): FabPosition {
  const { minX, maxX, minY, maxY } = getSafeBounds(btnWidth, btnHeight);
  return {
    x: Math.min(Math.max(pos.x, minX), maxX),
    y: Math.min(Math.max(pos.y, minY), maxY),
  };
}

function getDefaultPosition(btnWidth: number, btnHeight: number): FabPosition {
  const { maxX, maxY } = getSafeBounds(btnWidth, btnHeight);
  return {
    x: maxX,
    y: Math.max(72, maxY - 10),
  };
}

function loadSavedPosition(btnWidth: number, btnHeight: number): FabPosition {
  if (typeof window === 'undefined') return { x: 24, y: 500 };
  try {
    const raw = localStorage.getItem(FAB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { x?: unknown; y?: unknown };
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
        return clampPosition({ x: parsed.x, y: parsed.y }, btnWidth, btnHeight);
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return getDefaultPosition(btnWidth, btnHeight);
}

export const MovablePostJobFab: React.FC<MovablePostJobFabProps> = ({
  label,
  activeIdentity,
  onPostJob,
}) => {
  const activeOverlays = useActiveOverlayCount();
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const [position, setPosition] = useState<FabPosition>(() => loadSavedPosition(148, 52));
  const positionRef = useRef<FabPosition>(position);
  const [dragging, setDragging] = useState(false);

  const dragStateRef = useRef<{
    pointerId: number | null;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    moved: boolean;
  }>({
    pointerId: null,
    startClientX: 0,
    startClientY: 0,
    originX: 0,
    originY: 0,
    moved: false,
  });

  const measureAndClamp = useCallback((nextPos?: FabPosition) => {
    const rect = buttonRef.current?.getBoundingClientRect();
    const width = rect?.width || 148;
    const height = rect?.height || 52;
    setPosition((prev) => {
      const clamped = clampPosition(nextPos ?? prev, width, height);
      positionRef.current = clamped;
      return clamped;
    });
  }, []);

  useEffect(() => {
    measureAndClamp();
    const onResize = () => measureAndClamp();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, [measureAndClamp]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: positionRef.current.x,
      originY: positionRef.current.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
      drag.moved = true;
      setDragging(true);
    }
    if (drag.moved) {
      const rect = buttonRef.current?.getBoundingClientRect();
      const width = rect?.width || 148;
      const height = rect?.height || 52;
      const clamped = clampPosition(
        { x: drag.originX + dx, y: drag.originY + dy },
        width,
        height
      );
      positionRef.current = clamped;
      setPosition(clamped);
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLButtonElement>, cancelled = false) => {
    const drag = dragStateRef.current;
    if (drag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const wasDragged = drag.moved;
    dragStateRef.current.pointerId = null;
    dragStateRef.current.moved = false;
    setDragging(false);

    if (wasDragged) {
      try {
        localStorage.setItem(FAB_STORAGE_KEY, JSON.stringify(positionRef.current));
      } catch {
        // Ignore storage errors
      }
      return;
    }

    if (!cancelled) {
      onPostJob();
    }
  };

  // Hide while any modal/drawer/lightbox is open so it never overlaps overlay UI
  if (activeOverlays > 0) return null;

  const statusConfig = STATUS_VISUAL_CONFIG[activeIdentity] || STATUS_VISUAL_CONFIG.shop_owner;

  return (
    <OverlayPortal lockScroll={false} countsAsOverlay={false}>
      <button
        ref={buttonRef}
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishDrag(e, false)}
        onPointerCancel={(e) => finishDrag(e, true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onPostJob();
          }
        }}
        style={{
          transform: `translate3d(${Math.round(position.x)}px, ${Math.round(position.y)}px, 0)`,
        }}
        className={`no-print fixed top-0 left-0 z-[38] touch-none select-none min-h-[48px] pl-2.5 pr-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold text-white inline-flex items-center gap-2 border border-white/25 transition-shadow ${
          statusConfig.buttonBg
        } ${
          dragging
            ? 'cursor-grabbing shadow-2xl ring-4 ring-white/40 dark:ring-slate-900/60 scale-[1.03]'
            : 'cursor-grab shadow-[0_14px_30px_-8px_rgba(15,23,42,0.45)] hover:brightness-105'
        }`}
        aria-label={`${label} (drag to move button)`}
        title={`${label} — Drag anywhere to move`}
      >
        <span
          aria-hidden="true"
          className="w-5 h-6 rounded-lg bg-white/18 flex items-center justify-center shrink-0"
        >
          <GripVertical className="w-3.5 h-3.5 text-white/90" />
        </span>
        <span className="w-6 h-6 rounded-lg bg-white/22 flex items-center justify-center shrink-0">
          <Plus className="w-4 h-4 text-white stroke-[2.5]" />
        </span>
        <span className="whitespace-nowrap tracking-tight">{label}</span>
      </button>
    </OverlayPortal>
  );
};
