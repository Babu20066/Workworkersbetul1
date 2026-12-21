import React, { useEffect, useRef } from 'react';
import { compute3DTiltTransform } from '../utils/introAnd3DPrefs';

interface Tilt4DCardProps {
  children: React.ReactNode;
  className?: string;
  glowColor?: string;
  maxTilt?: number;
  shine?: boolean;
}

const RESET_TRANSFORM = 'perspective(1100px) rotateX(0deg) rotateY(0deg) translateY(0px)';

export const Tilt4DCard: React.FC<Tilt4DCardProps> = ({
  children,
  className = '',
  glowColor = 'rgba(59, 130, 246, 0.22)',
  maxTilt = 6,
  shine = true,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);
  const rectRef = useRef<DOMRect | null>(null);
  const rafRef = useRef<number>(0);
  const latestPosRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const handlePointerEnter = () => {
    const el = cardRef.current;
    if (!el) return;
    rectRef.current = el.getBoundingClientRect();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    if (
      typeof window !== 'undefined' &&
      (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        document.documentElement.dataset.reducedMotion === 'true')
    ) {
      return;
    }
    latestPosRef.current = { x: e.clientX, y: e.clientY };
    if (rafRef.current) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = 0;
      const node = cardRef.current;
      const pos = latestPosRef.current;
      if (!node || !pos) return;
      const rect = rectRef.current || node.getBoundingClientRect();
      rectRef.current = rect;
      const next = compute3DTiltTransform({
        clientX: pos.x,
        clientY: pos.y,
        rect,
        maxTilt,
        liftPx: 3,
        reducedMotion: false,
      });
      node.style.transition = 'transform 90ms cubic-bezier(0.16, 1, 0.3, 1)';
      node.style.transform = next.transform;
      if (glowRef.current) {
        glowRef.current.style.opacity = next.active ? '1' : '0';
        glowRef.current.style.background = `radial-gradient(420px circle at ${next.mx}% ${next.my}%, ${glowColor}, transparent 68%)`;
      }
    });
  };

  const handlePointerLeave = () => {
    rectRef.current = null;
    latestPosRef.current = null;
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    const el = cardRef.current;
    if (el) {
      el.style.transition = 'transform 340ms cubic-bezier(0.16, 1, 0.3, 1)';
      el.style.transform = RESET_TRANSFORM;
    }
    if (glowRef.current) {
      glowRef.current.style.opacity = '0';
    }
  };

  return (
    <div
      ref={cardRef}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{
        transform: RESET_TRANSFORM,
        transition: 'transform 340ms cubic-bezier(0.16, 1, 0.3, 1)',
        transformStyle: 'preserve-3d',
      }}
      className={`relative overflow-hidden ${shine ? 'shine-card-3d' : ''} ${className}`}
    >
      {/* Dynamic 4D Specular Light Sweep Overlay */}
      <div
        ref={glowRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300 z-[1]"
        style={{ opacity: 0 }}
      />
      <div className="relative z-10 h-full flex flex-col">{children}</div>
    </div>
  );
};
