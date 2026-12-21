import React, { useState } from 'react';
import {
  AlertCircle,
  Award,
  BookOpen,
  Building2,
  Car,
  CheckCircle2,
  Clock,
  CreditCard,
  FilePlus2,
  Fingerprint,
  History,
  IdCard,
  Landmark,
  Store,
} from 'lucide-react';
import type { IdDocType, KycDocumentItem, PrivateUser } from '../types';
import {
  DEFAULT_KYC_DOC_OPTIONS,
  formatExactKycTimestamp,
  resolveSingleLineKycDocStatuses,
  type KycDocVisualStatus,
} from '../utils/deliveryPopupsAndKycStatus';
import { KycTimelineModal } from './KycTimelineModal';

interface KycDocStatusStripProps {
  privateUser?: PrivateUser | null;
  activeDocType?: Exclude<IdDocType, 'none'> | null;
  compact?: boolean;
  onSelectDoc: (
    docType: Exclude<IdDocType, 'none'>,
    status: KycDocVisualStatus,
    doc: KycDocumentItem | null
  ) => void;
}

const DOC_ICON_MAP: Record<
  Exclude<IdDocType, 'none'>,
  React.ComponentType<{ className?: string }>
> = {
  aadhaar: Fingerprint,
  pan: CreditCard,
  voter_id: IdCard,
  driving_license: Car,
  gst: Building2,
  trade_license: Store,
  udyam: Award,
  passport: BookOpen,
  bank_passbook: Landmark,
  other: FilePlus2,
};

export const KycDocStatusStrip: React.FC<KycDocStatusStripProps> = ({
  privateUser,
  activeDocType = null,
  compact = false,
  onSelectDoc,
}) => {
  const [timelineOpen, setTimelineOpen] = useState(false);
  const items = resolveSingleLineKycDocStatuses(privateUser, DEFAULT_KYC_DOC_OPTIONS);
  const submittedCount = items.filter((i) => i.status !== 'missing').length;
  const primaryDoc = items.find((i) => i.doc?.isPrimary)?.doc || items.find((i) => i.doc)?.doc || null;
  const latestDecisionIso =
    primaryDoc?.approvedAt || primaryDoc?.rejectedAt || primaryDoc?.reviewedAt || undefined;

  return (
    <div className="space-y-1.5" data-testid="kyc-doc-status-strip">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            KYC Docs ({submittedCount}/{items.length})
          </span>
          {latestDecisionIso && !compact && (
            <span className="hidden sm:inline text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500 truncate">
              · {formatExactKycTimestamp(latestDecisionIso)}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline text-[10px] text-slate-500 dark:text-slate-400 truncate">
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Green</span> Verified
            {' · '}
            <span className="text-amber-600 dark:text-amber-400 font-semibold">Amber</span> Pending
          </span>
          <button
            type="button"
            data-testid="kyc-open-timeline-btn"
            onClick={(e) => {
              e.stopPropagation();
              setTimelineOpen(true);
            }}
            className="min-h-[26px] px-2 py-0.5 rounded-lg border border-indigo-200/80 dark:border-indigo-700/70 bg-indigo-50/80 dark:bg-indigo-950/50 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 inline-flex items-center gap-1 whitespace-nowrap transition-colors"
          >
            <History className="w-3 h-3 shrink-0" />
            <span>Timeline</span>
          </button>
        </div>
      </div>

      <div className="flex items-stretch gap-1.5 overflow-x-auto pb-1">
        {items.map((item) => {
          const IconComp = DOC_ICON_MAP[item.docType] || CreditCard;
          const isSelected = activeDocType === item.docType;

          const toneClasses =
            item.status === 'verified'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100/80 dark:border-emerald-700/80 dark:bg-emerald-950/45 dark:text-emerald-300'
              : item.status === 'pending'
              ? 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100/80 dark:border-amber-700/80 dark:bg-amber-950/45 dark:text-amber-300'
              : item.status === 'rejected'
              ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100/80 dark:border-rose-800 dark:bg-rose-950/45 dark:text-rose-300'
              : 'border-dashed border-slate-200 bg-slate-50/75 text-slate-400 hover:border-slate-300 hover:text-slate-700 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-500 dark:hover:text-slate-200';

          const decisionStamp =
            item.status === 'verified' && item.doc?.approvedAt
              ? ` on ${formatExactKycTimestamp(item.doc.approvedAt)}`
              : item.status === 'rejected' && item.doc?.rejectedAt
              ? ` on ${formatExactKycTimestamp(item.doc.rejectedAt)}`
              : '';

          const displayShort =
            item.docType === 'other' && item.doc?.customLabel
              ? item.doc.customLabel.slice(0, 10)
              : item.shortLabel;

          const actionHint =
            item.status === 'verified'
              ? `Verified${decisionStamp} — tap to view details`
              : item.status === 'pending'
              ? 'Pending approval — tap to view submitted document'
              : item.status === 'rejected'
              ? `Needs update${decisionStamp} — tap to review & resubmit`
              : 'Not submitted — tap to fill & upload';

          return (
            <button
              key={item.docType}
              type="button"
              onClick={() => onSelectDoc(item.docType, item.status, item.doc)}
              title={`${displayShort}: ${actionHint}`}
              aria-label={`${displayShort}: ${actionHint}`}
              className={`relative shrink-0 flex-1 min-w-[60px] flex flex-col items-center justify-center rounded-xl border transition-colors active:scale-[0.97] ${
                compact ? 'min-h-[48px] px-1.5 py-1.5' : 'min-h-[54px] px-1.5 py-2'
              } ${toneClasses} ${isSelected ? 'ring-2 ring-offset-1 ring-indigo-500/60 dark:ring-offset-slate-900' : ''}`}
            >
              {item.status === 'verified' && (
                <CheckCircle2 className="w-3 h-3 absolute top-1 right-1 text-emerald-600 dark:text-emerald-400" />
              )}
              {item.status === 'pending' && (
                <Clock className="w-3 h-3 absolute top-1 right-1 text-amber-600 dark:text-amber-400" />
              )}
              {item.status === 'rejected' && (
                <AlertCircle className="w-3 h-3 absolute top-1 right-1 text-rose-600 dark:text-rose-400" />
              )}
              <IconComp className={compact ? 'w-4 h-4 shrink-0' : 'w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0'} />
              <span className="mt-1 text-[10px] font-semibold leading-none tracking-tight truncate max-w-full">
                {displayShort}
              </span>
            </button>
          );
        })}
      </div>

      <KycTimelineModal
        isOpen={timelineOpen}
        privateUser={privateUser}
        initialDocType={activeDocType || 'all'}
        onClose={() => setTimelineOpen(false)}
        onManageDoc={(docType, status, doc) => onSelectDoc(docType, status, doc)}
      />
    </div>
  );
};
