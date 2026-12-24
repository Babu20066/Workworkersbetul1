import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  ImagePlus,
  Loader2,
  QrCode,
  Receipt,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import type { PaymentRequestPurpose, PlatformCommerceConfig } from '../types';
import { buildUpiPayUri } from '../utils/commerceAndProfile';
import { formatINR } from '../utils/geo';
import { compressImageToMaxKb, MAX_COMPRESSED_IMAGE_BYTES } from '../utils/mediaAndAudio';
import {
  startEagerDrivePhotoUpload,
  type EagerUploadStatus,
} from '../utils/eagerPhotoUpload';
import { useFormShieldLock } from '../utils/formShield';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

interface UpiPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  purpose: PaymentRequestPurpose;
  title: string;
  subtitle?: string;
  originalAmount: number;
  discountAmount?: number;
  finalAmount: number;
  couponCodeUsed?: string;
  planName?: string;
  durationDays?: number;
  commerceConfig: PlatformCommerceConfig;
  walletBalance?: number;
  onPayWithWallet?: () => Promise<void>;
  onSubmitProof: (payload: { utrNumber: string; receiptImageUrl: string }) => Promise<void>;
}

export const UpiPaymentModal: React.FC<UpiPaymentModalProps> = ({
  isOpen,
  onClose,
  purpose,
  title,
  subtitle,
  originalAmount,
  discountAmount = 0,
  finalAmount,
  couponCodeUsed,
  planName,
  durationDays,
  commerceConfig,
  walletBalance,
  onPayWithWallet,
  onSubmitProof,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [utrNumber, setUtrNumber] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [receiptKb, setReceiptKb] = useState(0);
  const [receiptUploadStatus, setReceiptUploadStatus] = useState<EagerUploadStatus | null>(null);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [payingWithWallet, setPayingWithWallet] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeReceiptTokenRef = useRef<string>('');
  const wasOpenRef = useRef(false);

  // Hold Form Shield lock while UPI payment modal is open (especially when switching to UPI app / gallery)
  useFormShieldLock('upi_payment_modal', isOpen);

  const safeFinalAmount = Math.max(0, Math.round(finalAmount));
  const upiNote =
    purpose === 'subscription'
      ? `Work Workers ${planName || 'Pro Plan'}`
      : `Work Workers Wallet Top-Up`;

  const upiUri = useMemo(
    () =>
      buildUpiPayUri({
        upiId: commerceConfig.adminUpiId,
        payeeName: commerceConfig.adminUpiPayeeName,
        amount: safeFinalAmount,
        note: upiNote,
      }),
    [commerceConfig.adminUpiId, commerceConfig.adminUpiPayeeName, safeFinalAmount, upiNote]
  );

  // Reset UTR / receipt ONLY when transitioning from closed -> open
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      setError(null);
      setUtrNumber('');
      setReceiptUrl('');
      setReceiptKb(0);
      setReceiptUploadStatus(null);
      activeReceiptTokenRef.current = '';
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    QRCode.toDataURL(upiUri, {
      width: 240,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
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
  }, [isOpen, upiUri]);

  if (!isOpen) return null;

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(commerceConfig.adminUpiId);
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleReceiptChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setUploadingReceipt(true);
    try {
      const compressed = await compressImageToMaxKb(file, {
        maxBytes: MAX_COMPRESSED_IMAGE_BYTES,
        initialMaxDim: 1100,
      });
      setReceiptUrl(compressed.dataUrl);
      setReceiptKb(Math.max(1, Math.round(compressed.compressedBytes / 1024)));
      setReceiptUploadStatus('uploading');
      const { uploadId } = startEagerDrivePhotoUpload({
        file: compressed.file,
        category: 'work_proof',
        skipCompression: true,
        onStatusChange: (status) => {
          if (activeReceiptTokenRef.current === uploadId) {
            setReceiptUploadStatus(status);
          }
        },
        onUploaded: (res) => {
          if (activeReceiptTokenRef.current === uploadId) {
            setReceiptUrl(res.url);
            setReceiptUploadStatus('uploaded');
          }
        },
      });
      activeReceiptTokenRef.current = uploadId;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process receipt image.');
    } finally {
      setUploadingReceipt(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanedUtr = utrNumber.trim().toUpperCase().replace(/\s+/g, '');
    if (cleanedUtr.length < 8) {
      setError('Enter the valid UPI UTR / Transaction Reference ID (usually 12 digits).');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitProof({
        utrNumber: cleanedUtr,
        receiptImageUrl: receiptUrl || '',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit payment verification proof.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <OverlayPortal>
      <div
        onClick={() => {
          if (!submitting) onClose();
        }}
        className={`fixed inset-0 ${OVERLAY_Z.stackedModal} flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto overscroll-contain`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="upi-payment-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden my-auto max-h-[92dvh] flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl brand-bg text-white flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="upi-payment-modal-title"
                className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white"
              >
                {title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {subtitle || 'Pay directly to official Admin UPI ID, then submit UTR (screenshot optional) for verification.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close payment verification modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Set 1: Payable Breakdown */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>
                {purpose === 'subscription'
                  ? `${planName || 'Pro Plan'}${durationDays ? ` (${durationDays} days)` : ''}`
                  : 'Escrow Wallet Top-Up'}
              </span>
              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatINR(originalAmount)}
              </span>
            </div>
            {discountAmount > 0 && (
              <div className="flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-400">
                <span>Coupon Discount {couponCodeUsed ? `(${couponCodeUsed})` : ''}</span>
                <span className="font-mono font-semibold tabular-nums">
                  −{formatINR(discountAmount)}
                </span>
              </div>
            )}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                Exact Amount Payable via UPI
              </span>
              <span className="font-mono text-xl font-extrabold tabular-nums brand-text">
                {formatINR(safeFinalAmount)}
              </span>
            </div>
          </div>

          {/* Optional Instant Wallet Payment (Firebase) */}
          {purpose !== 'wallet_topup' && onPayWithWallet && typeof walletBalance === 'number' && (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 shrink-0" />
                  <span>Optional: Pay Instantly with Wallet</span>
                </div>
                <div className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 mt-0.5 font-mono tabular-nums">
                  Available: {formatINR(walletBalance)} · Recorded in Firebase
                </div>
              </div>
              <button
                type="button"
                disabled={submitting || payingWithWallet || walletBalance < safeFinalAmount}
                onClick={async () => {
                  setError(null);
                  setPayingWithWallet(true);
                  try {
                    await onPayWithWallet();
                    onClose();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Wallet payment failed.');
                  } finally {
                    setPayingWithWallet(false);
                  }
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
              >
                {payingWithWallet ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Processing…
                  </>
                ) : walletBalance >= safeFinalAmount ? (
                  <>Pay {formatINR(safeFinalAmount)} from Wallet</>
                ) : (
                  <>Low Balance</>
                )}
              </button>
            </div>
          )}

          {/* Set 2: Official Admin UPI QR & Deep Link */}
          <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/20 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <div className="w-36 h-36 rounded-xl bg-white p-2 border border-slate-200 shadow-sm flex items-center justify-center shrink-0">
                {qrDataUrl ? (
                  <img loading="lazy" decoding="async"
                    src={qrDataUrl}
                    alt={`UPI QR for ${formatINR(safeFinalAmount)}`}
                    className="w-full h-full object-contain"
                   
                  />
                ) : (
                  <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-2.5 text-center sm:text-left">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                    Pay To Official Admin UPI
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                    {commerceConfig.adminUpiPayeeName}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5">
                  <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100 truncate flex-1">
                    {commerceConfig.adminUpiId}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyUpi()}
                    className="min-h-[30px] px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 shrink-0"
                  >
                    {copiedUpi ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Copy
                      </>
                    )}
                  </button>
                </div>

                <a
                  href={upiUri}
                  className="brand-btn w-full min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Smartphone className="w-4 h-4" />
                  Open UPI App &amp; Pay {formatINR(safeFinalAmount)}
                  <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                </a>
              </div>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 text-center sm:text-left">
              Works with GPay, PhonePe, Paytm, BHIM &amp; all Indian UPI apps. The exact amount {formatINR(safeFinalAmount)} is locked in the QR &amp; link.
            </p>
          </div>

          {/* Set 3: Verification Proof (UTR + Screenshot) */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Step 2: UPI UTR / Transaction Reference ID *
              </label>
              <div className="relative">
                <Receipt className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  required
                  maxLength={32}
                  value={utrNumber}
                  onChange={(e) =>
                    setUtrNumber(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))
                  }
                  placeholder="e.g. 421598765432 (12-digit UTR)"
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm font-mono uppercase tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Copy the 12-digit UTR / Ref No from your UPI app payment success screen.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Step 3: Upload Payment Screenshot (Optional)
                </label>
                {receiptUrl && (
                  <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Ready ({receiptKb} KB)
                  </span>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleReceiptChange(e)}
                className="hidden"
              />

              {receiptUrl ? (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 flex items-center gap-3">
                  <img loading="lazy" decoding="async"
                    src={receiptUrl}
                    alt="UPI Payment Receipt"
                    className="w-16 h-16 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                   
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>Payment receipt attached</span>
                      {receiptUploadStatus === 'uploading' && (
                        <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          Uploading to Drive…
                        </span>
                      )}
                      {receiptUploadStatus === 'uploaded' && (
                        <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          Drive Link Ready
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Compressed to {receiptKb} KB · You can submit immediately without waiting
                    </div>
                    <div className="flex items-center gap-2 mt-1.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="text-[11px] font-semibold brand-text hover:underline inline-flex items-center gap-1"
                      >
                        <Upload className="w-3 h-3" />
                        Replace
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          activeReceiptTokenRef.current = '';
                          setReceiptUrl('');
                          setReceiptKb(0);
                          setReceiptUploadStatus(null);
                        }}
                        className="text-[11px] font-semibold text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={uploadingReceipt || submitting}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full min-h-[78px] rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-500 bg-slate-50/70 dark:bg-slate-950/50 p-4 flex flex-col items-center justify-center gap-1 text-center transition-colors"
                >
                  {uploadingReceipt ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin brand-text" />
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Compressing receipt screenshot...
                      </span>
                    </>
                  ) : (
                    <>
                      <ImagePlus className="w-5 h-5 brand-text" />
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Tap to attach UPI payment screenshot (optional)
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Saved to Google Drive · Auto-optimized ≤ 50 KB
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || uploadingReceipt}
            className="brand-btn w-full min-h-[46px] px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <ShieldCheck className="w-4 h-4" />
            {submitting
              ? 'Submitting Verification Proof...'
              : `Submit Proof for ${formatINR(safeFinalAmount)} Verification`}
          </button>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center leading-relaxed">
            Once Admin verifies your UTR{receiptUrl ? ' & screenshot' : ''}, your{' '}
            {purpose === 'subscription'
              ? 'Pro subscription activates immediately and any referrer commission is credited automatically.'
              : 'Wallet balance is credited immediately.'}
          </p>
        </form>
      </div>
      </div>
    </OverlayPortal>
  );
};
