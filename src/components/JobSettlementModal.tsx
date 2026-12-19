import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  IndianRupee,
  Loader2,
  MapPin,
  Receipt,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { Job } from '../types';
import { formatPayPeriod } from '../utils/geo';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

interface JobSettlementModalProps {
  mode: 'confirm_completion' | 'receipt';
  job: Job;
  workerName: string;
  employerName: string;
  onClose: () => void;
  onConfirmComplete?: (adjustmentAmount: number, adjustmentNote: string) => Promise<void> | void;
}

const QUICK_ADJUSTMENTS = [
  { label: 'Exact', value: 0 },
  { label: '+₹50 Tip', value: 50 },
  { label: '+₹100 Tip', value: 100 },
  { label: '+₹200 Tip', value: 200 },
  { label: '-₹50 Adj', value: -50 },
];

function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₹${safe.toLocaleString('en-IN')}`;
}

function getReceiptId(job: Job): string {
  if (job.completedReceiptId && job.completedReceiptId.trim()) {
    return job.completedReceiptId.trim();
  }
  const suffix = (job.id || 'SHIFT01').replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase();
  return `RM-${suffix || 'SHIFT1'}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = (text || '').trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : ['—'];
}

export const JobSettlementModal: React.FC<JobSettlementModalProps> = ({
  mode,
  job,
  workerName,
  employerName,
  onClose,
  onConfirmComplete,
}) => {

  const baseWage = Math.max(0, Number(job.payAmount) || 0);
  const initialAdj = mode === 'receipt' ? Number(job.finalAdjustmentAmount || 0) : 0;
  const initialNote = mode === 'receipt' ? (job.finalAdjustmentNote || '') : '';

  const [adjustmentInput, setAdjustmentInput] = useState<string>(initialAdj === 0 ? '' : String(initialAdj));
  const [adjustmentNote, setAdjustmentNote] = useState<string>(initialNote);
  const [submitting, setSubmitting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);

  const parsedAdjustment = useMemo(() => {
    if (mode === 'receipt') {
      return Number.isFinite(initialAdj) ? Math.round(initialAdj) : 0;
    }
    const raw = Number(adjustmentInput);
    if (!Number.isFinite(raw)) return 0;
    const clamped = Math.max(-baseWage, Math.min(500000, Math.round(raw)));
    return clamped;
  }, [adjustmentInput, baseWage, initialAdj, mode]);

  const finalTotal = useMemo(() => {
    if (mode === 'receipt' && typeof job.finalTotalPaid === 'number' && Number.isFinite(job.finalTotalPaid)) {
      return Math.max(0, Math.round(job.finalTotalPaid));
    }
    return Math.max(0, baseWage + parsedAdjustment);
  }, [baseWage, job.finalTotalPaid, mode, parsedAdjustment]);

  const receiptId = useMemo(() => getReceiptId(job), [job]);
  const completedDateLabel = useMemo(() => {
    const raw = job.completedAt || job.updatedAt || job.createdAt || new Date().toISOString();
    const dt = new Date(raw);
    if (Number.isNaN(dt.getTime())) return new Date().toLocaleDateString('en-IN');
    return dt.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [job.completedAt, job.createdAt, job.updatedAt]);

  const locationDisplay = [job.address, job.landmark ? `(${job.landmark})` : '', job.city]
    .filter(Boolean)
    .join(', ');
  const payCycleLabel = formatPayPeriod(job.payUnit);

  const escrowStatusLabel =
    job.escrowStatus === 'released'
      ? 'Escrow Released'
      : job.escrowStatus === 'funded'
        ? 'Escrow Funded & Protected'
        : 'Direct Shift Settlement';

  const handleConfirm = async () => {
    if (!onConfirmComplete || submitting) return;
    setSubmitting(true);
    try {
      await onConfirmComplete(parsedAdjustment, adjustmentNote.trim());
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopySummary = async () => {
    const lines = [
      `Work Workers Shift Payment Receipt (${receiptId})`,
      `Shift: ${job.title}`,
      `Employer: ${employerName || 'Employer'}`,
      `Worker: ${workerName || 'Assigned Worker'}`,
      `Agreed Wage: ${formatInr(baseWage)}`,
      parsedAdjustment !== 0
        ? `Extra Tip / Adjustment: ${parsedAdjustment > 0 ? '+' : '-'}${formatInr(Math.abs(parsedAdjustment))}${adjustmentNote ? ` (${adjustmentNote})` : ''}`
        : null,
      `Final Total Paid: ${formatInr(finalTotal)}`,
      `Status: ${escrowStatusLabel} • Completed (${completedDateLabel})`,
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const handleDownloadReceiptPng = () => {
    setDownloading(true);
    try {
      const width = 1080;
      const height = 1420;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Soft surface backdrop
      ctx.fillStyle = '#F1F5F9';
      ctx.fillRect(0, 0, width, height);

      // Outer receipt card with shadow
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
      ctx.shadowBlur = 36;
      ctx.shadowOffsetY = 16;
      drawRoundedRect(ctx, 56, 56, width - 112, height - 112, 36);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.restore();

      // Header band
      ctx.save();
      drawRoundedRect(ctx, 56, 56, width - 112, 270, 36);
      const grad = ctx.createLinearGradient(56, 56, width - 56, 326);
      grad.addColorStop(0, '#0F172A');
      grad.addColorStop(0.55, '#1E293B');
      grad.addColorStop(1, '#0F766E');
      ctx.fillStyle = grad;
      ctx.fill();
      // Square off bottom corners of header band
      ctx.fillRect(56, 260, width - 112, 66);
      ctx.restore();

      // Brand + Receipt Tag
      ctx.fillStyle = '#5EEAD4';
      ctx.font = '700 24px Inter, system-ui, sans-serif';
      ctx.fillText('ROZGARMAP • VERIFIED SHIFT RECEIPT', 108, 128);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 46px Inter, system-ui, sans-serif';
      ctx.fillText('Shift Payment Receipt', 108, 194);

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '600 24px Inter, system-ui, sans-serif';
      ctx.fillText(`Receipt ID: ${receiptId}   •   ${completedDateLabel}`, 108, 252);

      // Status Pill in Header
      drawRoundedRect(ctx, width - 350, 108, 240, 52, 26);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
      ctx.fill();
      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#A7F3D0';
      ctx.font = '700 22px Inter, system-ui, sans-serif';
      ctx.fillText('SHIFT COMPLETED', width - 322, 142);

      // Shift Title & Location Box
      let y = 372;
      ctx.fillStyle = '#64748B';
      ctx.font = '700 20px Inter, system-ui, sans-serif';
      ctx.fillText('SHIFT DETAILS', 108, y);

      y += 42;
      ctx.fillStyle = '#0F172A';
      ctx.font = '800 34px Inter, system-ui, sans-serif';
      const titleLines = wrapCanvasText(ctx, job.title || 'Completed Shift', width - 216).slice(0, 2);
      titleLines.forEach((line) => {
        ctx.fillText(line, 108, y);
        y += 44;
      });

      ctx.fillStyle = '#475569';
      ctx.font = '500 24px Inter, system-ui, sans-serif';
      const locLines = wrapCanvasText(
        ctx,
        `${job.category || 'General'}  •  ${locationDisplay || 'Local Site'}`,
        width - 216
      ).slice(0, 2);
      locLines.forEach((line) => {
        ctx.fillText(line, 108, y);
        y += 34;
      });

      // Parties Grid (2 columns)
      y += 28;
      const colW = (width - 246) / 2;
      drawRoundedRect(ctx, 108, y, colW, 128, 20);
      ctx.fillStyle = '#F8FAFC';
      ctx.fill();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#64748B';
      ctx.font = '700 19px Inter, system-ui, sans-serif';
      ctx.fillText('EMPLOYER', 136, y + 42);
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 28px Inter, system-ui, sans-serif';
      ctx.fillText((employerName || 'Employer').slice(0, 24), 136, y + 88);

      const rightColX = 108 + colW + 30;
      drawRoundedRect(ctx, rightColX, y, colW, 128, 20);
      ctx.fillStyle = '#F8FAFC';
      ctx.fill();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#64748B';
      ctx.font = '700 19px Inter, system-ui, sans-serif';
      ctx.fillText('WORKER', rightColX + 28, y + 42);
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 28px Inter, system-ui, sans-serif';
      ctx.fillText((workerName || 'Assigned Worker').slice(0, 24), rightColX + 28, y + 88);

      // Divider
      y += 176;
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(108, y);
      ctx.lineTo(width - 108, y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Charges Breakdown
      y += 54;
      ctx.fillStyle = '#64748B';
      ctx.font = '700 20px Inter, system-ui, sans-serif';
      ctx.fillText('PAYMENT & CHARGES SUMMARY', 108, y);

      const drawRow = (label: string, value: string, valueColor = '#0F172A', sublabel?: string) => {
        y += 54;
        ctx.fillStyle = '#334155';
        ctx.font = '600 26px Inter, system-ui, sans-serif';
        ctx.fillText(label, 108, y);

        ctx.fillStyle = valueColor;
        ctx.font = '700 28px Inter, system-ui, sans-serif';
        const valWidth = ctx.measureText(value).width;
        ctx.fillText(value, width - 108 - valWidth, y);

        if (sublabel) {
          y += 30;
          ctx.fillStyle = '#64748B';
          ctx.font = '500 20px Inter, system-ui, sans-serif';
          ctx.fillText(sublabel.slice(0, 62), 108, y);
        }
      };

      drawRow(
        `Agreed Shift Wage (${payCycleLabel})`,
        formatInr(baseWage)
      );
      drawRow(
        'Settlement / Escrow Status',
        escrowStatusLabel,
        job.escrowStatus === 'released' || job.escrowStatus === 'funded' ? '#047857' : '#B45309'
      );
      if (parsedAdjustment !== 0) {
        const sign = parsedAdjustment > 0 ? '+' : '-';
        drawRow(
          parsedAdjustment > 0 ? 'Extra Tip / Bonus' : 'Agreed Adjustment',
          `${sign}${formatInr(Math.abs(parsedAdjustment))}`,
          parsedAdjustment > 0 ? '#047857' : '#B45309',
          adjustmentNote ? `Note: ${adjustmentNote}` : undefined
        );
      }

      // Highlighted Final Total Card
      y += 56;
      drawRoundedRect(ctx, 108, y, width - 216, 148, 24);
      ctx.fillStyle = '#ECFDF5';
      ctx.fill();
      ctx.strokeStyle = '#6EE7B7';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = '#065F46';
      ctx.font = '700 24px Inter, system-ui, sans-serif';
      ctx.fillText('FINAL TOTAL SETTLED', 144, y + 58);

      ctx.fillStyle = '#047857';
      ctx.font = '500 21px Inter, system-ui, sans-serif';
      ctx.fillText('Confirmed by employer at shift completion', 144, y + 104);

      const totalStr = formatInr(finalTotal);
      ctx.fillStyle = '#064E3B';
      ctx.font = '800 54px Inter, system-ui, sans-serif';
      const totalWidth = ctx.measureText(totalStr).width;
      ctx.fillText(totalStr, width - 144 - totalWidth, y + 92);

      // Footer Note
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 20px Inter, system-ui, sans-serif';
      ctx.fillText('Generated by Work Workers (Betul, MP)  •  Keep for your shift payment record', 108, height - 102);

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `rozgarmap-receipt-${receiptId.toLowerCase()}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <OverlayPortal>
      <div className={`fixed inset-0 ${OVERLAY_Z.stackedModal} flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-sm p-0 sm:p-4`}>
      <div
        className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'confirm_completion' ? 'Final Shift Charges Reminder' : 'Shift Payment Receipt'}
      >
        {/* Header */}
        <div
          className={`px-5 py-4 flex items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 ${
            mode === 'confirm_completion'
              ? 'bg-gradient-to-r from-amber-50 via-white to-emerald-50/70 dark:from-amber-950/30 dark:via-slate-900 dark:to-emerald-950/20'
              : 'bg-gradient-to-r from-emerald-50 via-white to-teal-50/70 dark:from-emerald-950/30 dark:via-slate-900 dark:to-teal-950/20'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${
                mode === 'confirm_completion'
                  ? 'bg-amber-500 text-white'
                  : 'bg-emerald-600 text-white'
              }`}
            >
              {mode === 'confirm_completion' ? (
                <IndianRupee className="w-5 h-5" />
              ) : (
                <Receipt className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white leading-tight truncate">
                {mode === 'confirm_completion' ? 'Final Charges Reminder' : 'Shift Payment Receipt'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                {mode === 'confirm_completion'
                  ? 'Review agreed wage & optional tip before completing shift'
                  : `Receipt #${receiptId} • ${completedDateLabel}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center shrink-0 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Shift Summary Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                  {job.category || 'Shift'}
                </p>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                  {job.title}
                </h4>
              </div>
              <span
                className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                  job.escrowStatus === 'funded' || job.escrowStatus === 'released'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                    : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {escrowStatusLabel}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
              <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/70 px-3 py-2">
                <span className="block text-[10px] font-semibold uppercase text-slate-400">Worker</span>
                <span className="font-bold text-slate-800 dark:text-slate-100 truncate block">
                  {workerName || 'Assigned Worker'}
                </span>
              </div>
              <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/70 px-3 py-2">
                <span className="block text-[10px] font-semibold uppercase text-slate-400">Employer</span>
                <span className="font-bold text-slate-800 dark:text-slate-100 truncate block">
                  {employerName || 'Employer'}
                </span>
              </div>
            </div>

            {locationDisplay && (
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 pt-0.5">
                <MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                <span className="truncate">{locationDisplay}</span>
              </p>
            )}
          </div>

          {/* Agreed Wage Breakdown */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            <div className="px-4 py-3 flex items-center justify-between text-sm">
              <div>
                <p className="font-semibold text-slate-700 dark:text-slate-200">Agreed Shift Wage</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Pay Cycle: {payCycleLabel}
                </p>
              </div>
              <span className="text-base font-extrabold text-slate-900 dark:text-white">
                {formatInr(baseWage)}
              </span>
            </div>

            {mode === 'confirm_completion' ? (
              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    Optional Extra Tip or Adjustment (₹)
                  </label>
                  {parsedAdjustment !== 0 && (
                    <span
                      className={`text-xs font-bold ${
                        parsedAdjustment > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {parsedAdjustment > 0 ? `+${formatInr(parsedAdjustment)}` : `-${formatInr(Math.abs(parsedAdjustment))}`}
                    </span>
                  )}
                </div>

                {/* Quick Adjustment Presets */}
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_ADJUSTMENTS.map((preset) => {
                    const isActive = parsedAdjustment === preset.value;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setAdjustmentInput(preset.value === 0 ? '' : String(preset.value))}
                        className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border transition whitespace-nowrap ${
                          isActive
                            ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-teal-400'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    inputMode="numeric"
                    value={adjustmentInput}
                    onChange={(e) => setAdjustmentInput(e.target.value)}
                    placeholder="Custom amount (e.g. 150)"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                  <input
                    type="text"
                    value={adjustmentNote}
                    onChange={(e) => setAdjustmentNote(e.target.value)}
                    maxLength={80}
                    placeholder="Reason (e.g. Overtime tip)"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              </div>
            ) : (
              parsedAdjustment !== 0 && (
                <div className="px-4 py-3 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-semibold text-slate-700 dark:text-slate-200">
                      {parsedAdjustment > 0 ? 'Extra Tip / Bonus' : 'Wage Adjustment'}
                    </p>
                    {adjustmentNote && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{adjustmentNote}</p>
                    )}
                  </div>
                  <span
                    className={`font-extrabold ${
                      parsedAdjustment > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {parsedAdjustment > 0
                      ? `+${formatInr(parsedAdjustment)}`
                      : `-${formatInr(Math.abs(parsedAdjustment))}`}
                  </span>
                </div>
              )
            )}
          </div>

          {/* Highlighted Final Total Payable */}
          <div className="rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-700 text-white p-4 shadow-lg shadow-emerald-600/20 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
                {mode === 'confirm_completion' ? 'Final Payable Amount' : 'Total Shift Payout Settled'}
              </p>
              <p className="text-xs text-emerald-50/90 mt-0.5 flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5" />
                {mode === 'confirm_completion'
                  ? 'Please ensure this amount is settled with the worker'
                  : `Receipt #${receiptId} verified`}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-2xl font-black tracking-tight">{formatInr(finalTotal)}</p>
            </div>
          </div>

          {/* Actions */}
          {mode === 'confirm_completion' ? (
            <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="sm:flex-1 min-h-[46px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={submitting}
                className="sm:flex-[1.5] min-h-[46px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 transition disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Completing Shift...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Confirm & Complete ({formatInr(finalTotal)})
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleCopySummary}
                className="sm:flex-1 min-h-[46px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-sm hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2 transition"
              >
                <Copy className="w-4 h-4" />
                {copied ? 'Copied Summary!' : 'Copy Details'}
              </button>
              <button
                type="button"
                onClick={handleDownloadReceiptPng}
                disabled={downloading}
                className="sm:flex-[1.4] min-h-[46px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm shadow-md shadow-teal-600/20 flex items-center justify-center gap-2 transition disabled:opacity-60"
              >
                {downloading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                Download Receipt Card
              </button>
            </div>
          )}
        </div>
      </div>
      </div>
    </OverlayPortal>
  );
};
