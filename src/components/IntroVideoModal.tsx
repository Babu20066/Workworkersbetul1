import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { OverlayPortal } from './OverlayPortal';

interface IntroVideoModalProps {
  open: boolean;
  appName?: string;
  referralCode?: string;
  onFinish: () => void;
}

const INTRO_VIDEO_SRC = '/work-workers-intro.mp4';
const INTRO_POSTER_SRC = '/work-workers-intro-poster.jpg';
const INTRO_DURATION_MS = 3000;

/**
 * Clean 3-second branded MP4 video splash for Work Workers.
 * Auto-advances straight into the app with zero developer-details screen.
 */
export const IntroVideoModal: React.FC<IntroVideoModalProps> = ({
  open,
  appName = 'Work Workers',
  referralCode = '',
  onFinish,
}) => {
  const [progress, setProgress] = useState(0);
  const [videoFailed, setVideoFailed] = useState(false);
  const [exiting, setExiting] = useState(false);
  const doneRef = useRef(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.dataset.reducedMotion === 'true');

  const triggerFinish = React.useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    setExiting(true);
    window.setTimeout(() => {
      onFinishRef.current();
    }, 220);
  }, []);

  useEffect(() => {
    if (!open) return;
    doneRef.current = false;
    setExiting(false);
    setProgress(0);
    setVideoFailed(false);

    const startTs = performance.now();
    const tickId = window.setInterval(() => {
      const pct = Math.min(100, ((performance.now() - startTs) / INTRO_DURATION_MS) * 100);
      setProgress(pct);
      if (pct >= 100) {
        window.clearInterval(tickId);
        triggerFinish();
      }
    }, 40);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        window.clearInterval(tickId);
        triggerFinish();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearInterval(tickId);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, triggerFinish]);

  if (!open) return null;

  const cleanRef = (referralCode || '').trim().toUpperCase();

  return (
    <OverlayPortal lockScroll countsAsOverlay>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${appName} intro video`}
        data-testid="app-intro-video"
        className={`fixed inset-0 z-[140] bg-[#070d26] flex items-center justify-center overflow-hidden transition-opacity duration-200 ${
          exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {/* Fullscreen 3-second branded MP4 video */}
        {!videoFailed && !prefersReducedMotion ? (
          <video
            src={INTRO_VIDEO_SRC}
            poster={INTRO_POSTER_SRC}
            autoPlay
            muted
            playsInline
            preload="auto"
            onEnded={triggerFinish}
            onError={() => setVideoFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="relative w-full h-full flex flex-col items-center justify-center bg-[#070d26]">
            <img
              src={INTRO_POSTER_SRC}
              alt={appName}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-55"
            />
            <div className="relative z-10 flex flex-col items-center gap-4 px-6 text-center">
              <img
                src="/pwa-192x192.png"
                alt={appName}
                referrerPolicy="no-referrer"
                className="w-24 h-24 rounded-3xl shadow-2xl border border-white/25"
              />
              <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
                {appName}
              </h1>
              <p className="text-xs sm:text-sm font-semibold tracking-wider text-sky-300 uppercase">
                Local Jobs · Verified Talent · Escrow Pay
              </p>
            </div>
          </div>
        )}

        {/* Top bar: optional referral badge + Skip button */}
        <div className="fixed top-4 right-4 left-4 flex items-center justify-between gap-3 z-20 pointer-events-none">
          <div className="pointer-events-auto">
            {cleanRef && (
              <span
                data-testid="intro-referral-badge"
                className="px-3 py-1.5 rounded-full border border-emerald-300/50 bg-emerald-500/20 backdrop-blur-sm text-[11px] font-mono font-bold text-emerald-100"
              >
                Ref: {cleanRef}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={triggerFinish}
            data-testid="intro-skip-btn"
            className="pointer-events-auto min-h-[38px] px-4 py-1.5 rounded-full border border-white/25 bg-slate-950/65 hover:bg-slate-900/85 backdrop-blur-sm text-xs font-bold text-white inline-flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
          >
            <span>Skip</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Bottom 3s playback progress strip */}
        <div className="fixed inset-x-0 bottom-0 h-1 bg-white/10 z-20">
          <div
            className="h-full bg-gradient-to-r from-sky-400 via-indigo-400 to-amber-400 transition-[width] duration-75 ease-linear"
            style={{ width: `${progress.toFixed(1)}%` }}
          />
        </div>
      </div>
    </OverlayPortal>
  );
};
