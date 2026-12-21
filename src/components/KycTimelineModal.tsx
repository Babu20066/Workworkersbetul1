import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileUp,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { IdDocType, KycDocumentItem, PrivateUser } from '../types';
import {
  buildKycTimelineEntries,
  DEFAULT_KYC_DOC_OPTIONS,
  formatExactKycTimestamp,
  resolveSingleLineKycDocStatuses,
  type KycDocVisualStatus,
} from '../utils/deliveryPopupsAndKycStatus';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

interface KycTimelineModalProps {
  isOpen: boolean;
  privateUser?: PrivateUser | null;
  initialDocType?: Exclude<IdDocType, 'none'> | 'all';
  onClose: () => void;
  onManageDoc?: (
    docType: Exclude<IdDocType, 'none'>,
    status: KycDocVisualStatus,
    doc: KycDocumentItem | null
  ) => void;
}

export const KycTimelineModal: React.FC<KycTimelineModalProps> = ({
  isOpen,
  privateUser,
  initialDocType = 'all',
  onClose,
  onManageDoc,
}) => {
  const [selectedFilter, setSelectedFilter] = useState<Exclude<IdDocType, 'none'> | 'all'>(
    initialDocType
  );

  useEffect(() => {
    if (isOpen) {
      setSelectedFilter(initialDocType);
    }
  }, [isOpen, initialDocType]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const docStatuses = useMemo(
    () => resolveSingleLineKycDocStatuses(privateUser, DEFAULT_KYC_DOC_OPTIONS),
    [privateUser]
  );

  const timelineEntries = useMemo(
    () => buildKycTimelineEntries(privateUser, selectedFilter),
    [privateUser, selectedFilter]
  );

  const overallStatus = privateUser?.verificationStatus || 'unverified';
  const latestDecision = timelineEntries.find(
    (entry) => entry.stage === 'approved' || entry.stage === 'rejected'
  );

  if (!isOpen) return null;

  return (
    <OverlayPortal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="KYC Verification Timeline"
        data-testid="kyc-timeline-modal"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className={`fixed inset-0 ${OVERLAY_Z.modal} bg-slate-950/65 backdrop-blur-xs p-3 sm:p-4 flex items-end sm:items-center justify-center`}
      >
        <div className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-slate-50/70 dark:bg-slate-950/50">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                  overallStatus === 'verified'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                    : overallStatus === 'rejected'
                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                    : overallStatus === 'pending'
                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300'
                    : 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300'
                }`}
              >
                {overallStatus === 'verified' ? (
                  <ShieldCheck className="w-4.5 h-4.5" />
                ) : overallStatus === 'rejected' ? (
                  <AlertCircle className="w-4.5 h-4.5" />
                ) : (
                  <CalendarClock className="w-4.5 h-4.5" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                  KYC Verification Timeline
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {overallStatus === 'verified'
                    ? 'Approved & permanently locked by Admin'
                    : overallStatus === 'rejected'
                    ? 'Action needed — review Admin feedback below'
                    : overallStatus === 'pending'
                    ? 'Queued for Admin approval · live alerts enabled'
                    : 'Track submission, review & approval timestamps'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close KYC timeline"
              className="w-8 h-8 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Document Filter Tabs */}
          <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100 dark:border-slate-800/80 flex items-center gap-1.5 overflow-x-auto shrink-0">
            <button
              type="button"
              onClick={() => setSelectedFilter('all')}
              className={`min-h-[32px] px-2.5 rounded-xl text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors border ${
                selectedFilter === 'all'
                  ? 'brand-border brand-soft font-bold'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              All Docs
            </button>
            {docStatuses.map((doc) => {
              const active = selectedFilter === doc.docType;
              const dotClass =
                doc.status === 'verified'
                  ? 'bg-emerald-500'
                  : doc.status === 'pending'
                  ? 'bg-amber-500'
                  : doc.status === 'rejected'
                  ? 'bg-rose-500'
                  : 'bg-slate-300 dark:bg-slate-600';
              return (
                <button
                  key={doc.docType}
                  type="button"
                  onClick={() => setSelectedFilter(doc.docType)}
                  className={`min-h-[32px] px-2.5 rounded-xl text-[11px] font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors border ${
                    active
                      ? 'brand-border brand-soft font-bold'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                  {doc.shortLabel}
                </button>
              );
            })}
          </div>

          {/* Body: Timeline Steps */}
          <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
            {latestDecision && (
              <div
                className={`rounded-2xl border px-3.5 py-2.5 flex items-start gap-2.5 text-xs ${
                  latestDecision.stage === 'approved'
                    ? 'border-emerald-200 bg-emerald-50/80 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/35 dark:text-emerald-200'
                    : 'border-rose-200 bg-rose-50/80 text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/35 dark:text-rose-200'
                }`}
              >
                <Bell className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-bold">
                    {latestDecision.stage === 'approved'
                      ? 'Approval Alert Sent'
                      : 'Rejection Alert Sent'}
                  </div>
                  <div className="text-[11px] opacity-90 mt-0.5">
                    {latestDecision.reviewerName || 'Platform Admin'} decided on{' '}
                    <span className="font-mono font-semibold tabular-nums">
                      {formatExactKycTimestamp(latestDecision.timestampIso)}
                    </span>
                    . Direct notifications and confirmation popups are enabled for every KYC update.
                  </div>
                </div>
              </div>
            )}

            <ol className="relative space-y-3.5 pl-6 border-l-2 border-slate-200 dark:border-slate-700 ml-2.5">
              {timelineEntries.map((entry) => {
                const isApproved = entry.stage === 'approved';
                const isRejected = entry.stage === 'rejected';
                const isReview = entry.stage === 'in_review';
                const isMissing = entry.stage === 'missing';

                const markerClass = isApproved
                  ? 'bg-emerald-600 text-white border-emerald-200 dark:border-emerald-900'
                  : isRejected
                  ? 'bg-rose-600 text-white border-rose-200 dark:border-rose-900'
                  : isReview
                  ? 'bg-amber-500 text-white border-amber-200 dark:border-amber-900'
                  : isMissing
                  ? 'bg-slate-200 text-slate-600 border-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-900'
                  : 'bg-blue-600 text-white border-blue-200 dark:border-blue-900';

                const IconComp = isApproved
                  ? CheckCircle2
                  : isRejected
                  ? AlertCircle
                  : isReview
                  ? Clock
                  : isMissing
                  ? FileUp
                  : Lock;

                return (
                  <li key={entry.id} className="relative">
                    <span
                      className={`absolute -left-[35px] top-0.5 w-6 h-6 rounded-full border-2 flex items-center justify-center shadow-xs ${markerClass}`}
                    >
                      <IconComp className="w-3.5 h-3.5" />
                    </span>

                    <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/45 p-3 space-y-1">
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                          {entry.title}
                        </span>
                        <span className="text-[10px] font-mono tabular-nums font-semibold text-slate-500 dark:text-slate-400">
                          {entry.timestampIso ? formatExactKycTimestamp(entry.timestampIso) : 'Not recorded'}
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        {entry.description}
                      </p>

                      {(entry.maskedNumber || entry.reviewerName) && (
                        <div className="flex items-center gap-2 flex-wrap pt-1 text-[10px] text-slate-500 dark:text-slate-400">
                          {entry.maskedNumber && (
                            <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                              ID: {entry.maskedNumber}
                            </span>
                          )}
                          {entry.reviewerName && (
                            <span>Reviewed by {entry.reviewerName}</span>
                          )}
                        </div>
                      )}

                      {isMissing && onManageDoc && entry.docType && (
                        <div className="pt-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onManageDoc(entry.docType!, 'missing', null);
                            }}
                            className="brand-btn min-h-[32px] px-3 py-1 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5"
                          >
                            <FileUp className="w-3 h-3" />
                            Upload {entry.docLabel}
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>

          {/* Footer */}
          <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 flex items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Exact timestamps synced via Firebase
            </span>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] px-4 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
};
