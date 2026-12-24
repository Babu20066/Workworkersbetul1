import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  QrCode,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  X,
} from 'lucide-react';
import { type Job } from '../types';
import {
  resolveTwoWayJobPasses,
  validateScannedJobQr,
} from '../utils/marketplaceTrust';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

export interface JobVerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  job: Job | null;
  mode: 'show_pass' | 'verify_scan';
  phase: 'CHK' | 'PAY';
  onVerify?: (payload: { enteredPin?: string; scannedQr?: string }) => Promise<void>;
  onNotify?: (msg: string) => void;
}

export const JobVerificationModal: React.FC<JobVerificationModalProps> = ({
  isOpen,
  onClose,
  job,
  mode,
  phase,
  onVerify,
  onNotify,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedPin, setCopiedPin] = useState(false);

  // Scanner & PIN fallback state
  const [scanTab, setScanTab] = useState<'camera' | 'pin'>('camera');
  const [pinInput, setPinInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [scanError, setScanError] = useState('');
  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'active' | 'denied'>('idle');
  const [scanSuccess, setScanSuccess] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const scanLockRef = useRef<boolean>(false);

  const passes = useMemo(() => (job ? resolveTwoWayJobPasses(job) : null), [job]);

  const activePin = phase === 'CHK' ? passes?.checkInPin || '' : passes?.payoutPin || '';
  const activeToken = phase === 'CHK' ? passes?.checkInToken || '' : passes?.payoutToken || '';

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraState('idle');
  }, []);

  // Reset modal internal state when opened/closed
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setPinInput('');
      setScanError('');
      setVerifying(false);
      setScanSuccess(false);
      scanLockRef.current = false;
      return;
    }
    setScanTab('camera');
    setPinInput('');
    setScanError('');
    setScanSuccess(false);
    scanLockRef.current = false;
  }, [isOpen, mode, phase, job?.id, stopCamera]);

  // Generate crisp QR image when showing pass
  useEffect(() => {
    if (!isOpen || mode !== 'show_pass' || !activeToken) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(activeToken, {
      width: 280,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, mode, activeToken]);

  const handleVerifiedQr = useCallback(
    async (rawQr: string) => {
      if (!job || !onVerify || scanLockRef.current) return;
      const check = validateScannedJobQr(rawQr, { job, phase });
      if (!check.valid) {
        setScanError(check.error || 'QR pass mismatch — wrong job or person.');
        scanLockRef.current = true;
        setTimeout(() => {
          scanLockRef.current = false;
        }, 1500);
        return;
      }

      scanLockRef.current = true;
      setScanError('');
      setVerifying(true);
      stopCamera();
      try {
        await onVerify({ scannedQr: rawQr, enteredPin: check.pin });
        setScanSuccess(true);
        setTimeout(() => {
          onClose();
        }, 360);
      } catch (err) {
        setScanError(err instanceof Error ? err.message : 'Verification failed.');
        scanLockRef.current = false;
      } finally {
        setVerifying(false);
      }
    },
    [job, phase, onVerify, stopCamera, onClose],
  );

  // Start rear camera QR scanner loop when in verify_scan + camera tab
  useEffect(() => {
    if (!isOpen || mode !== 'verify_scan' || scanTab !== 'camera' || !job) {
      stopCamera();
      return;
    }

    let cancelled = false;

    const startScanner = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setCameraState('denied');
        return;
      }

      setCameraState('starting');
      setScanError('');

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 720 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          video.setAttribute('playsinline', 'true');
          await video.play();
        }
        setCameraState('active');

        const scanFrame = () => {
          if (cancelled) return;
          const v = videoRef.current;
          const canvas = canvasRef.current;
          if (v && canvas && v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0 && !scanLockRef.current) {
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              canvas.width = v.videoWidth;
              canvas.height = v.videoHeight;
              ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
              const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (decoded && decoded.data) {
                void handleVerifiedQr(decoded.data);
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };

        rafRef.current = requestAnimationFrame(scanFrame);
      } catch {
        if (!cancelled) {
          setCameraState('denied');
        }
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isOpen, mode, scanTab, job, stopCamera, handleVerifiedQr]);

  const submitPinCode = useCallback(
    async (rawPin: string) => {
      if (!onVerify || verifying || scanSuccess) return;
      const clean = rawPin.replace(/[^0-9]/g, '').slice(0, 4);
      if (clean.length !== 4) {
        setScanError('Please enter a valid 4-digit PIN.');
        return;
      }
      setScanError('');
      setVerifying(true);
      try {
        await Promise.all([
          onVerify({ enteredPin: clean }),
          new Promise<void>((resolve) => window.setTimeout(resolve, 420)),
        ]);
        setScanSuccess(true);
        setTimeout(() => {
          onClose();
        }, 360);
      } catch (err) {
        setScanError(err instanceof Error ? err.message : 'Incorrect 4-digit PIN.');
      } finally {
        setVerifying(false);
      }
    },
    [onVerify, verifying, scanSuccess, onClose]
  );

  if (!isOpen || !job || !passes) return null;

  const isArrival = phase === 'CHK';
  const heading =
    mode === 'show_pass'
      ? isArrival
        ? 'Worker Arrival Pass'
        : 'Employer Payout Pass'
      : isArrival
      ? 'Verify Worker Arrival'
      : 'Verify Employer Identity';

  const subheading =
    mode === 'show_pass'
      ? isArrival
        ? 'काम पर पहुँचकर मालिक को यह QR या 4-अंकों का PIN दिखाएँ'
        : 'काम पूरा होने पर वर्कर को यह QR या 4-अंकों का PIN दिखाएँ'
      : isArrival
      ? 'सही वर्कर की पहचान के लिए उनका QR स्कैन करें या 4-digit PIN डालें'
      : 'सही मालिक की पहचान और पेमेंट कन्फर्म करने के लिए QR स्कैन करें या PIN डालें';

  const handleCopyPin = async () => {
    try {
      await navigator.clipboard.writeText(activePin);
      setCopiedPin(true);
      onNotify?.(`Unique PIN ${activePin} copied.`);
      setTimeout(() => setCopiedPin(false), 1800);
    } catch {
      onNotify?.('Could not copy PIN.');
    }
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitPinCode(pinInput);
  };

  const handleClose = () => {
    stopCamera();
    onClose();
  };

  return (
    <OverlayPortal>
      <div
        className={`fixed inset-0 ${OVERLAY_Z.modal} flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-md p-0 sm:p-4`}
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="job-verification-modal-title"
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-blue-200/70 dark:border-blue-500/30 shadow-[0_24px_60px_-14px_rgba(29,78,216,0.38)] overflow-hidden fade-in-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Royal-Blue 3D Sculpted Header */}
        <div
          className={`px-5 py-4 text-white border-b border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] ${
            isArrival
              ? 'bg-gradient-to-br from-blue-700 via-blue-600 to-indigo-700'
              : 'bg-gradient-to-br from-emerald-700 via-teal-600 to-blue-700'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(15,23,42,0.25),inset_0_1px_0_rgba(255,255,255,0.35)]">
                {mode === 'show_pass' ? (
                  <QrCode className="w-5 h-5 text-white" />
                ) : (
                  <ScanLine className="w-5 h-5 text-white" />
                )}
              </div>
              <div className="min-w-0">
                <h2
                  id="job-verification-modal-title"
                  className="font-display font-bold text-base sm:text-lg leading-tight"
                >
                  {heading}
                </h2>
                <p className="text-[11px] text-white/90 mt-0.5 leading-snug">{subheading}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center text-white transition active:scale-95 shrink-0"
              aria-label="Close Verification Modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Job Identity Strip */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{job.title}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {isArrival
                  ? `Worker: ${job.assignedWorkerName || 'Assigned Worker'} · Shop: ${job.shopName}`
                  : `Employer: ${job.shopName} (${job.employerName})`}
              </p>
            </div>
            <span className="shrink-0 font-mono text-[10px] font-semibold px-2 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/50">
              #{job.id.slice(-5).toUpperCase()}
            </span>
          </div>

          {mode === 'show_pass' ? (
            <div className="space-y-4">
              {/* Crisp QR Code Card */}
              <div className="rounded-3xl bg-white border-2 border-blue-100 dark:border-blue-900/60 p-5 flex flex-col items-center shadow-[0_12px_28px_-12px_rgba(29,78,216,0.22)]">
                <div className="w-56 h-56 rounded-2xl bg-white p-2 border border-slate-200 flex items-center justify-center">
                  {qrDataUrl ? (
                    <img loading="lazy" decoding="async"
                      src={qrDataUrl}
                      alt={`${heading} QR Code`}
                      className="w-full h-full object-contain rounded-lg"
                     
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-slate-400">
                      <RefreshCw className="w-6 h-6 animate-spin" />
                      <span className="text-xs">Generating unique QR…</span>
                    </div>
                  )}
                </div>

                {/* Unique 4-Digit PIN */}
                <div className="mt-4 w-full rounded-2xl bg-slate-950 text-white px-4 py-3 flex items-center justify-between gap-3 shadow-inner">
                  <div>
                    <p className="text-[10px] uppercase tracking-widest text-blue-300 font-semibold">
                      Unique One-Time 4-Digit PIN
                    </p>
                    <p className="font-mono tabular-nums text-2xl sm:text-3xl font-extrabold tracking-[0.28em] text-amber-300 mt-0.5">
                      {activePin}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyPin}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white transition active:scale-95"
                  >
                    {copiedPin ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-300" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-3 flex items-center gap-2 text-[11px] text-slate-600 text-center">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Unique to this job only · हर काम के लिए नया और अलग QR व PIN बनता है
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClose}
                className="w-full py-3 rounded-2xl btn-3d-surface text-sm font-semibold text-slate-800 dark:text-slate-100"
              >
                Done · Close Pass
              </button>
            </div>
          ) : verifying ? (
            <div
              data-testid="otp-verifying-skeleton"
              className="py-5 px-4 rounded-2xl border border-blue-200/80 dark:border-blue-800/60 bg-slate-50/90 dark:bg-slate-950/70 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-blue-100 dark:bg-blue-950/60 flex items-center justify-center shrink-0">
                  <RefreshCw className="w-5 h-5 animate-spin text-blue-600 dark:text-blue-400" />
                </div>
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-40 rounded-full bg-slate-200 dark:bg-slate-800 animate-pulse" />
                  <div className="h-2.5 w-56 rounded-full bg-slate-200/80 dark:bg-slate-800/70 animate-pulse" />
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2.5">
                {[0, 1, 2, 3].map((slot) => (
                  <div
                    key={slot}
                    className="h-12 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse"
                  />
                ))}
              </div>
              <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div className="h-full w-2/3 rounded-full bg-blue-500/70 animate-pulse" />
              </div>
              <p className="text-center text-xs font-semibold text-blue-700 dark:text-blue-300">
                Verifying 4-digit OTP pass &amp; syncing shift status…
              </p>
            </div>
          ) : scanSuccess ? (
            <div className="py-10 flex flex-col items-center justify-center text-center gap-3">
              <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                Identity Verified! · पहचान सफल
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
                {isArrival
                  ? 'Worker identity confirmed. Shift is now In Progress.'
                  : 'Employer payout pass verified. Safe to complete and settle payment.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Sub-tab switch: Camera Scanner vs 4-Digit PIN */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/70">
                <button
                  type="button"
                  onClick={() => {
                    setScanError('');
                    setScanTab('camera');
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition ${
                    scanTab === 'camera'
                      ? 'bg-blue-600 text-white shadow-[0_3px_10px_rgba(37,99,235,0.35)]'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  Scan QR (Camera)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScanError('');
                    setScanTab('pin');
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition ${
                    scanTab === 'pin'
                      ? 'bg-blue-600 text-white shadow-[0_3px_10px_rgba(37,99,235,0.35)]'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Enter 4-Digit PIN
                </button>
              </div>

              {scanTab === 'camera' ? (
                <div className="space-y-3">
                  <div className="relative aspect-square w-full max-w-[300px] mx-auto rounded-3xl overflow-hidden bg-slate-950 border-2 border-blue-500/40 shadow-[0_14px_30px_-10px_rgba(15,23,42,0.5)]">
                    <video
                      ref={videoRef}
                      className="w-full h-full object-cover"
                      muted
                      playsInline
                    />
                    <canvas ref={canvasRef} className="hidden" />

                    {/* Corner Viewfinder Reticle */}
                    {cameraState === 'active' && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="relative w-48 h-48">
                          <span className="absolute top-0 left-0 w-7 h-7 border-t-4 border-l-4 border-blue-400 rounded-tl-xl" />
                          <span className="absolute top-0 right-0 w-7 h-7 border-t-4 border-r-4 border-blue-400 rounded-tr-xl" />
                          <span className="absolute bottom-0 left-0 w-7 h-7 border-b-4 border-l-4 border-blue-400 rounded-bl-xl" />
                          <span className="absolute bottom-0 right-0 w-7 h-7 border-b-4 border-r-4 border-blue-400 rounded-br-xl" />
                          <div className="absolute inset-x-2 top-1/2 h-0.5 bg-gradient-to-r from-transparent via-amber-400 to-transparent shadow-[0_0_12px_rgba(251,191,36,0.9)] animate-pulse" />
                        </div>
                      </div>
                    )}

                    {cameraState === 'starting' && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/80 text-white">
                        <RefreshCw className="w-6 h-6 animate-spin text-blue-400" />
                        <span className="text-xs font-medium">Opening camera…</span>
                      </div>
                    )}

                    {cameraState === 'denied' && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-5 bg-slate-950/92 text-slate-200 gap-3">
                        <Camera className="w-8 h-8 text-amber-400" />
                        <div>
                          <p className="text-sm font-bold text-white">Camera Unavailable</p>
                          <p className="text-xs text-slate-400 mt-1">
                            Allow camera permission or enter the unique 4-digit PIN manually.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setScanTab('pin')}
                          className="btn-3d-royal px-4 py-2 rounded-xl text-xs font-semibold"
                        >
                          Switch to 4-Digit PIN
                        </button>
                      </div>
                    )}
                  </div>

                  <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                    Point your camera at the {isArrival ? "worker's Arrival QR" : "employer's Payout QR"}.
                    Verifies automatically on scan.
                  </p>
                </div>
              ) : (
                <form onSubmit={handlePinSubmit} className="space-y-3.5">
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-4 text-center">
                    <label
                      htmlFor="verify-pin-input"
                      className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2"
                    >
                      {isArrival
                        ? 'Ask Worker for their 4-Digit Arrival PIN'
                        : 'Ask Employer for their 4-Digit Payout PIN'}
                    </label>
                    <input
                      id="verify-pin-input"
                      type="text"
                      inputMode="numeric"
                      autoFocus
                      maxLength={4}
                      value={pinInput}
                      onChange={(e) => {
                        const nextDigits = e.target.value.replace(/[^0-9]/g, '').slice(0, 4);
                        setScanError('');
                        setPinInput(nextDigits);
                        if (nextDigits.length === 4) {
                          void submitPinCode(nextDigits);
                        }
                      }}
                      placeholder="• • • •"
                      className="w-full max-w-[220px] mx-auto block text-center font-mono tabular-nums text-3xl font-extrabold tracking-[0.35em] px-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border-2 border-blue-200 dark:border-blue-800 text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={verifying || pinInput.length !== 4}
                    className="w-full py-3 rounded-2xl btn-3d-royal font-semibold text-sm disabled:opacity-50"
                  >
                    {verifying
                      ? 'Verifying…'
                      : isArrival
                      ? 'Verify Worker & Start Shift'
                      : 'Verify Employer & Confirm Payout'}
                  </button>
                </form>
              )}

              {scanError && (
                <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{scanError}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      </div>
    </OverlayPortal>
  );
};
