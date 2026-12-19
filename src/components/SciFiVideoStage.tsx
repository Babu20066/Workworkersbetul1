import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';

interface SciFiVideoStageProps {
  videoUrl?: string;
  className?: string;
}

/**
 * Short Sci-Fi Looping Video Stage:
 * - Plays an Admin-configured MP4/WebM clip (DEV_SCIFI_VIDEO_URL) when provided.
 * - Seamlessly falls back to a built-in futuristic holographic sci-fi cinema canvas loop
 *   with crisp Play/Pause and Mute controls so the frame never shows an error or void.
 */
export const SciFiVideoStage: React.FC<SciFiVideoStageProps> = ({
  videoUrl,
  className = '',
}) => {
  const cleanUrl = (videoUrl || '').trim();
  const hasExternalVideo = /^https?:\/\/|^\/[^/]/i.test(cleanUrl);

  const [videoError, setVideoError] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(true);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playingRef = useRef(playing);
  playingRef.current = playing;

  useEffect(() => {
    setVideoError(false);
    setPlaying(true);
  }, [cleanUrl]);

  const useExternalVideo = hasExternalVideo && !videoError;

  // Toggle native HTML5 <video> play/pause cleanly
  useEffect(() => {
    const v = videoRef.current;
    if (!useExternalVideo || !v) return;
    if (playing) {
      void v.play().catch(() => {
        // Autoplay restriction fallback
      });
    } else {
      v.pause();
    }
  }, [useExternalVideo, playing, cleanUrl]);

  // Built-in futuristic sci-fi holographic circuit cinema loop (zero 404 fallback)
  useEffect(() => {
    if (useExternalVideo) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let time = 0;
    let lastTs = performance.now();
    let lastDrawTs = 0;
    let isVisible = true;
    let cachedBg: CanvasGradient | null = null;
    let cachedBgW = 0;
    let cachedBgH = 0;

    const particles = Array.from({ length: 32 }, (_, idx) => ({
      x: ((idx * 97) % 100) / 100,
      y: ((idx * 53) % 100) / 100,
      speed: 0.14 + (idx % 6) * 0.055,
      size: 1.2 + (idx % 4) * 0.7,
      gold: idx % 4 === 0,
    }));

    const syncCanvasSize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      const w = Math.max(parent.clientWidth, 280);
      const h = Math.max(parent.clientHeight, 320);
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        cachedBg = null;
      }
    };

    syncCanvasSize();
    const ro = new ResizeObserver(syncCanvasSize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const scheduleNext = () => {
      if (!rafId && isVisible && !document.hidden) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    const drawFrame = (now: number) => {
      rafId = 0;
      if (!isVisible || document.hidden) {
        lastTs = now;
        return;
      }
      if (now - lastDrawTs < 30 && lastDrawTs > 0) {
        scheduleNext();
        return;
      }
      lastDrawTs = now;

      const dt = Math.min((now - lastTs) / 1000, 0.06);
      lastTs = now;
      if (!prefersReducedMotion && playingRef.current) {
        time += dt;
      }

      const w = canvas.width;
      const h = canvas.height;
      const cx = w * 0.5;
      const cy = h * 0.48;
      const minDim = Math.min(w, h);

      // Deep space gradient backdrop (cached across frames for current size)
      if (!cachedBg || cachedBgW !== w || cachedBgH !== h) {
        const bg = ctx.createRadialGradient(cx, cy, minDim * 0.05, cx, cy, minDim * 0.85);
        bg.addColorStop(0, '#0f2557');
        bg.addColorStop(0.45, '#091534');
        bg.addColorStop(1, '#040814');
        cachedBg = bg;
        cachedBgW = w;
        cachedBgH = h;
      }
      ctx.fillStyle = cachedBg;
      ctx.fillRect(0, 0, w, h);

      // Perspective sci-fi horizon grid
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.lineWidth = Math.max(1, minDim * 0.002);
      const horizonY = h * 0.64;
      for (let i = -8; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * (w * 0.05), horizonY);
        ctx.lineTo(cx + i * (w * 0.22), h);
        ctx.stroke();
      }
      for (let r = 0; r < 7; r++) {
        const progress = ((r / 7) + (time * 0.22) % (1 / 7));
        const y = horizonY + Math.pow(progress, 1.8) * (h - horizonY);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.restore();

      // Rotating futuristic gyro rings & energy waveforms
      const ringRadius = minDim * 0.27;
      for (let ring = 0; ring < 3; ring++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(time * (ring % 2 === 0 ? 0.55 : -0.42) + ring * 1.1);
        ctx.scale(1, 0.46 + ring * 0.18);
        ctx.beginPath();
        ctx.arc(0, 0, ringRadius + ring * minDim * 0.055, 0, Math.PI * 2);
        ctx.strokeStyle =
          ring === 1 ? 'rgba(245, 196, 81, 0.68)' : 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = Math.max(1.5, minDim * (ring === 1 ? 0.006 : 0.004));
        ctx.setLineDash(ring === 2 ? [minDim * 0.03, minDim * 0.02] : []);
        ctx.stroke();
        ctx.restore();
      }

      // Central holographic pulse core
      const pulse = 1 + Math.sin(time * 2.4) * 0.06;
      const coreGlow = ctx.createRadialGradient(
        cx,
        cy,
        minDim * 0.02,
        cx,
        cy,
        minDim * 0.22 * pulse
      );
      coreGlow.addColorStop(0, 'rgba(224, 242, 254, 0.95)');
      coreGlow.addColorStop(0.32, 'rgba(56, 189, 248, 0.65)');
      coreGlow.addColorStop(0.7, 'rgba(29, 78, 216, 0.2)');
      coreGlow.addColorStop(1, 'rgba(4, 8, 20, 0)');
      ctx.fillStyle = coreGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, minDim * 0.22 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Geometric sci-fi hex core frame
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(time * 0.35);
      const hexR = minDim * 0.115 * pulse;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ang = (k * Math.PI) / 3;
        const px = Math.cos(ang) * hexR;
        const py = Math.sin(ang) * hexR;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(253, 230, 138, 0.9)';
      ctx.lineWidth = Math.max(2, minDim * 0.0055);
      ctx.stroke();
      ctx.restore();

      // Drifting sci-fi star & telemetry light streaks
      for (const p of particles) {
        const yPos = ((p.y - time * p.speed + 10) % 1) * h;
        const xPos = p.x * w;
        ctx.fillStyle = p.gold ? 'rgba(253, 224, 71, 0.85)' : 'rgba(125, 211, 252, 0.78)';
        ctx.beginPath();
        ctx.arc(xPos, yPos, p.size * (minDim / 420), 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle scanline sweep
      const scanY = ((time * 0.28) % 1) * h;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.09)';
      ctx.fillRect(0, scanY - 12, w, 24);

      if (!prefersReducedMotion) {
        scheduleNext();
      }
    };

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isVisible = Boolean(entries[0]?.isIntersecting);
              if (isVisible) {
                lastTs = performance.now();
                scheduleNext();
              } else if (rafId) {
                cancelAnimationFrame(rafId);
                rafId = 0;
              }
            },
            { threshold: 0.05 }
          )
        : null;
    if (io) io.observe(canvas);

    const onVisChange = () => {
      if (!document.hidden && isVisible) {
        lastTs = performance.now();
        scheduleNext();
      }
    };
    document.addEventListener('visibilitychange', onVisChange);

    scheduleNext();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [useExternalVideo]);

  return (
    <div
      className={`relative overflow-hidden rounded-3xl bg-[#040814] border border-blue-400/25 shadow-[0_24px_60px_-16px_rgba(2,6,23,0.78)] select-none ${className}`}
    >
      {useExternalVideo ? (
        <video
          ref={videoRef}
          src={cleanUrl}
          autoPlay
          loop
          muted={muted}
          playsInline
          onError={() => setVideoError(true)}
          className="w-full h-full min-h-[340px] lg:min-h-[430px] object-cover block"
        />
      ) : (
        <canvas
          ref={canvasRef}
          className="w-full h-full min-h-[340px] lg:min-h-[430px] block"
          aria-label="Circuit Developer Studio short sci-fi visual loop"
        />
      )}

      {/* Subtle corner playback controls (compact icons only) */}
      <div className="absolute bottom-3.5 right-3.5 z-10 flex items-center gap-1.5">
        {useExternalVideo && (
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute video' : 'Mute video'}
            title={muted ? 'Unmute' : 'Mute'}
            className="w-9 h-9 rounded-xl bg-slate-950/80 hover:bg-slate-900 border border-white/20 text-white flex items-center justify-center transition active:scale-95"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        )}
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? 'Pause sci-fi video' : 'Play sci-fi video'}
          title={playing ? 'Pause' : 'Play'}
          className="w-9 h-9 rounded-xl bg-slate-950/80 hover:bg-slate-900 border border-white/20 text-white flex items-center justify-center transition active:scale-95"
        >
          {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
};
