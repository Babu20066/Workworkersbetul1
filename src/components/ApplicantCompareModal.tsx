import React from 'react';
import {
  BadgeCheck,
  History,
  MessageCircle,
  Phone,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import type { Application, Job, PublicProfile, Review } from '../types';
import { getApprovedQualifications } from '../utils/commerceAndProfile';
import { computeTrustTier } from '../utils/marketplaceTrust';
import { buildPhoneActionLinks } from '../utils/mediaAndAudio';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

interface ApplicantCompareModalProps {
  job: Job | null;
  applicants: Application[];
  profiles: PublicProfile[];
  reviews: Review[];
  jobs: Job[];
  busyId: string | null;
  onClose: () => void;
  onApproveHire: (job: Job, app: Application) => void;
  onOpenProfileHistory: (uid: string, name?: string, authorizedPhone?: string | null) => void;
}

export const ApplicantCompareModal: React.FC<ApplicantCompareModalProps> = ({
  job,
  applicants,
  profiles,
  reviews,
  jobs,
  busyId,
  onClose,
  onApproveHire,
  onOpenProfileHistory,
}) => {
  if (!job || applicants.length < 2) return null;

  const jobSkills = (job.skills || []).map((s) => s.toLowerCase().trim()).filter(Boolean);

  return (
    <OverlayPortal>
      <div
        className={`fixed inset-0 ${OVERLAY_Z.stackedModal} flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-3 sm:p-5 overflow-y-auto overscroll-contain`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-applicants-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden my-auto max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2
              id="compare-applicants-title"
              className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate"
            >
              Compare Applicants — {job.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              KYC-verified workers are prioritized first. Compare ratings, skills, shift history, and ETA side-by-side.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            aria-label="Close applicant comparison"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-auto overscroll-contain p-4 sm:p-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {applicants.map((app) => {
              const prof = profiles.find((p) => p.uid === app.workerId);
              const workerRevs = reviews.filter((r) => r.targetUid === app.workerId);
              const avg =
                workerRevs.length > 0
                  ? (
                      workerRevs.reduce((s, r) => s + r.rating, 0) / workerRevs.length
                    ).toFixed(1)
                  : null;
              const completed = Math.max(
                jobs.filter((j) => j.assignedWorkerId === app.workerId && j.status === 'completed')
                  .length,
                prof?.completedJobs || 0
              );
              const trust = computeTrustTier({
                verificationStatus: prof?.verificationStatus,
                isVerified: app.workerVerified,
                completedJobs: completed,
                ratingAvg: avg ? Number(avg) : prof?.ratingAvg,
                ratingCount: workerRevs.length,
              });
              const workerSkills = (prof?.skills || []).map((s) => s.trim()).filter(Boolean);
              const matchedSkills = workerSkills.filter((ws) =>
                jobSkills.some((js) => js === ws.toLowerCase() || js.includes(ws.toLowerCase()) || ws.toLowerCase().includes(js))
              );
              const approvedDocsCount = getApprovedQualifications(prof?.qualifications).length;
              const mobile = app.workerPhone || prof?.socialWhatsApp || null;
              const links = buildPhoneActionLinks(
                mobile,
                `Hi ${app.workerName}, regarding your application for "${job.title}".`
              );

              return (
                <div
                  key={app.id}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-4 ${
                    trust.isVerified
                      ? 'border-blue-200 dark:border-blue-900/70 bg-blue-50/25 dark:bg-blue-950/15'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="space-y-3">
                    <div>
                      <div className={`text-[11px] font-semibold flex items-center gap-1 ${trust.toneClass}`}>
                        {trust.isVerified && <BadgeCheck className="w-3.5 h-3.5 shrink-0" />}
                        {trust.label}
                        {trust.isVerified && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Priority</span>
                          </>
                        )}
                      </div>
                      <div className="font-display text-base font-bold text-slate-900 dark:text-white mt-0.5">
                        {app.workerName}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                        Status: {app.status} · ETA {app.eta}
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      <div className="py-2 flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400">Rating</span>
                        <span className="font-mono font-semibold tabular-nums text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
                          {avg ? (
                            <>
                              <Star className="w-3.5 h-3.5 fill-current" />
                              {avg} ({workerRevs.length})
                            </>
                          ) : (
                            <span className="text-slate-500">No ratings yet</span>
                          )}
                        </span>
                      </div>
                      <div className="py-2 flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400">Shifts Done</span>
                        <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                          {completed}
                        </span>
                      </div>
                      <div className="py-2 flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400">Skill Match</span>
                        <span className="font-mono font-semibold tabular-nums text-blue-700 dark:text-blue-400">
                          {jobSkills.length > 0
                            ? `${matchedSkills.length}/${jobSkills.length} matched`
                            : `${workerSkills.length} listed`}
                        </span>
                      </div>
                      <div className="py-2 flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400">Verified Docs</span>
                        <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                          {approvedDocsCount} approved
                        </span>
                      </div>
                      <div className="py-2 flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400">Mobile</span>
                        <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                          {links ? links.display : 'Not provided'}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      &ldquo;{app.note}&rdquo;
                    </p>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenProfileHistory(app.workerId, app.workerName, mobile)}
                        className="flex-1 min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1 whitespace-nowrap"
                      >
                        <History className="w-3.5 h-3.5" />
                        History
                      </button>
                      {links && (
                        <>
                          <a
                            href={links.telHref}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center"
                            aria-label={`Call ${app.workerName}`}
                          >
                            <Phone className="w-3.5 h-3.5" />
                          </a>
                          <a
                            href={links.whatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center"
                            aria-label={`WhatsApp ${app.workerName}`}
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        </>
                      )}
                    </div>

                    {job.status === 'open' && app.status === 'pending' && (
                      <button
                        type="button"
                        disabled={busyId === app.id}
                        onClick={() => {
                          onClose();
                          onApproveHire(job, app);
                        }}
                        className="brand-btn w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        Approve &amp; Hire
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      </div>
    </OverlayPortal>
  );
};
