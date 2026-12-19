import React, { useRef, useState } from 'react';
import { compute3DTiltTransform } from '../utils/introAnd3DPrefs';

interface Tilt4DCardProps {
  children: React.ReactNode;
  className?: string;
  glowColor?: string;
  maxTilt?: number;
  shine?: boolean;
}

export const Tilt4DCard: React.FC<Tilt4DCardProps> = ({
  children,
  className = '',
  glowColor = 'rgba(59, 130, 246, 0.22)',
  maxTilt = 6,
  shine = true,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState({
    rx: 0,
    ry: 0,
    mx: 50,
    my: 50,
    active: false,
    transform: 'perspective(1100px) rotateX(0deg) rotateY(0deg) translateY(0px)',
  });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const reduced =
      typeof window !== 'undefined' &&
      (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        document.documentElement.dataset.reducedMotion === 'true');
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setTilt(
      compute3DTiltTransform({
        clientX: e.clientX,
        clientY: e.clientY,
        rect,
        maxTilt,
        liftPx: 3,
        reducedMotion: reduced,
      })
    );
  };

  const handlePointerLeave = () => {
    setTilt({
      rx: 0,
      ry: 0,
      mx: 50,
      my: 50,
      active: false,
      transform: 'perspective(1100px) rotateX(0deg) rotateY(0deg) translateY(0px)',
    });
  };

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{
        transform: tilt.transform,
        transition: tilt.active
          ? 'transform 90ms cubic-bezier(0.16, 1, 0.3, 1)'
          : 'transform 340ms cubic-bezier(0.16, 1, 0.3, 1)',
        transformStyle: 'preserve-3d',
      }}
      className={`relative overflow-hidden ${shine ? 'shine-card-3d' : ''} ${className}`}
    >
      {/* Dynamic 4D Specular Light Sweep Overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300 z-[1]"
        style={{
          opacity: tilt.active ? 1 : 0,
          background: `radial-gradient(420px circle at ${tilt.mx}% ${tilt.my}%, ${glowColor}, transparent 68%)`,
        }}
      />
      <div className="relative z-10 h-full flex flex-col">{children}</div>
    </div>
  );
};
