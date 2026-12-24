import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Gift,
  Link2,
  MessageCircle,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { buildAppSharePayload } from '../utils/marketplaceTrust';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

interface ShareAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  appShareUrl?: string;
  referralCode?: string;
  commissionPercent?: number;
  onNotify?: (msg: string) => void;
}

export const ShareAppModal: React.FC<ShareAppModalProps> = ({
  isOpen,
  onClose,
  appShareUrl,
  referralCode,
  commissionPercent = 5,
  onNotify,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const payload = useMemo(
    () => buildAppSharePayload(appShareUrl, referralCode, commissionPercent),
    [appShareUrl, referralCode, commissionPercent]
  );

  if (!isOpen) return null;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(payload.appUrl);
      setCopiedLink(true);
      onNotify?.('App link copied! Ready to paste anywhere.');
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      onNotify?.('Unable to copy link automatically.');
    }
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(payload.shareText);
      setCopiedMsg(true);
      onNotify?.('Full bilingual invite message copied.');
      setTimeout(() => setCopiedMsg(false), 2000);
    } catch {
      onNotify?.('Unable to copy message automatically.');
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Work Workers — Betul Local Jobs & Skilled Workers',
          text: payload.shareText,
          url: payload.appUrl,
        });
        return;
      } catch {
        // User cancelled or Web Share unsupported in iframe — fallback to copy
      }
    }
    await handleCopyLink();
  };

  return (
    <OverlayPortal>
      <div
        className={`fixed inset-0 ${OVERLAY_Z.modal} flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-md p-0 sm:p-4`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-app-modal-title"
    >
      <div
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-blue-200/70 dark:border-blue-500/30 shadow-[0_24px_60px_-16px_rgba(29,78,216,0.35)] overflow-hidden fade-in-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sculpted Royal-Blue 3D Header */}
        <div className="relative px-5 py-4 bg-gradient-to-br from-blue-700 via-blue-600 to-indigo-700 text-white border-b border-blue-400/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img loading="lazy" decoding="async"
                src="/pwa-192x192.png"
                alt="Work Workers App Icon"
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-2xl border border-white/30 object-cover shadow-[0_4px_12px_rgba(15,23,42,0.3)] shrink-0"
               
              />
              <div className="min-w-0">
                <h2
                  id="share-app-modal-title"
                  className="font-display font-bold text-lg leading-tight tracking-tight"
                >
                  Share Work Workers
                </h2>
                <p className="text-xs text-blue-100/95 mt-0.5">
                  Betul, Madhya Pradesh · Official App Invite
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center text-white transition active:scale-95 shrink-0"
              aria-label="Close Share Modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {referralCode && (
            <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/80 dark:bg-indigo-950/30 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                  <Gift className="w-3.5 h-3.5" />
                  Your Permanent Referral Code
                </span>
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  Earn {commissionPercent}% Commission
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="font-mono text-base font-extrabold tracking-wider text-slate-900 dark:text-white">
                  {referralCode}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(referralCode);
                      setCopiedCode(true);
                      onNotify?.(`Referral code ${referralCode} copied!`);
                      window.setTimeout(() => setCopiedCode(false), 1800);
                    } catch {
                      onNotify?.('Unable to copy code.');
                    }
                  }}
                  className="btn-3d-surface min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedCode ? 'Copied' : 'Copy Code'}
                </button>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                When someone opens your invite link below, your code auto-fills on registration. When they buy a Pro subscription, {commissionPercent}% is credited straight to your Wallet!
              </p>
            </div>
          )}

          {/* Rich Social Link Preview Card (shows icon image attached to shared links) */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-hidden shadow-sm">
            <div className="flex items-stretch gap-3 p-2.5">
              <img loading="lazy" decoding="async"
                src="/og-share.jpg"
                alt="Work Workers Link Preview Card"
                referrerPolicy="no-referrer"
                className="w-24 h-16 sm:w-28 sm:h-[68px] rounded-xl object-cover shrink-0 border border-slate-200/80 dark:border-slate-800"
               
              />
              <div className="min-w-0 flex-1 flex flex-col justify-center">
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  Work Workers — Betul Local Jobs &amp; Skilled Workers
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-snug mt-0.5">
                  Find verified local jobs, daily wage shifts, and skilled workers in Betul, Madhya Pradesh.
                </p>
                <div className="text-[10px] font-medium text-blue-700 dark:text-blue-400 truncate mt-1">
                  By Circuit Developer Studio (Bhupendra Parte)
                </div>
              </div>
            </div>
          </div>

          {/* Active Link Box */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/60 p-3.5">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                <Link2 className="w-3.5 h-3.5" />
                Official App Link
              </span>
              {appShareUrl?.trim() && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  <Sparkles className="w-3 h-3" />
                  Admin Configured
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-200 truncate">
                {payload.appUrl}
              </div>
              <button
                type="button"
                onClick={handleCopyLink}
                className="btn-3d-surface shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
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
          </div>

          {/* Bilingual WhatsApp Message Preview */}
          <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-800/40 bg-emerald-50/60 dark:bg-emerald-950/20 p-3.5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                WhatsApp Message Preview (Hinglish + English)
              </span>
              <button
                type="button"
                onClick={handleCopyMessage}
                className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:underline inline-flex items-center gap-1"
              >
                {copiedMsg ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedMsg ? 'Copied' : 'Copy Text'}
              </button>
            </div>
            <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700 dark:text-slate-200 bg-white/85 dark:bg-slate-900/75 rounded-xl p-3 border border-emerald-200/60 dark:border-emerald-900/50 max-h-48 overflow-y-auto">
              {payload.shareText}
            </pre>
          </div>

          {/* Primary Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <a
              href={payload.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-gradient-to-b from-emerald-500 to-emerald-600 text-white font-semibold text-sm shadow-[0_4px_0_#047857,0_10px_20px_-6px_rgba(16,185,129,0.45),inset_0_1px_0_rgba(255,255,255,0.3)] active:translate-y-[2px] active:shadow-[0_2px_0_#047857] transition-all"
            >
              <MessageCircle className="w-4 h-4" />
              Share on WhatsApp
            </a>
            <button
              type="button"
              onClick={handleNativeShare}
              className="btn-3d-royal inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl font-semibold text-sm"
            >
              <Share2 className="w-4 h-4" />
              Share via More Apps
            </button>
          </div>
        </div>
      </div>
      </div>
    </OverlayPortal>
  );
};
