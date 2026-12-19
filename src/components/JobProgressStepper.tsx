import React from 'react';
import { Check, Circle } from 'lucide-react';
import type { ApplicationStatus, EscrowStatus, JobStatus } from '../types';

interface JobProgressStepperProps {
  jobStatus: JobStatus;
  escrowStatus: EscrowStatus;
  applicationStatus?: ApplicationStatus;
  hasApplicants?: boolean;
  isRatedByMe?: boolean;
}

const STEPS = [
  { key: 'open', label: 'Open' },
  { key: 'applied', label: 'Applied' },
  { key: 'hired', label: 'Approved' },
  { key: 'paid', label: 'Completed' },
  { key: 'rated', label: 'Rated' },
] as const;

export const JobProgressStepper: React.FC<JobProgressStepperProps> = ({
  jobStatus,
  escrowStatus,
  applicationStatus,
  hasApplicants = false,
  isRatedByMe = false,
}) => {
  const isCompletedJob = jobStatus === 'completed' || escrowStatus === 'released';
  let activeIndex = 1;
  if (isCompletedJob && isRatedByMe) {
    activeIndex = 5;
  } else if (isCompletedJob) {
    activeIndex = 4;
  } else if (
    jobStatus === 'assigned' ||
    jobStatus === 'in_progress' ||
    applicationStatus === 'accepted'
  ) {
    activeIndex = 3;
  } else if (hasApplicants || applicationStatus === 'pending') {
    activeIndex = 2;
  } else {
    activeIndex = 1;
  }

  return (
    <div
      className={`rounded-xl border px-3 py-2.5 overflow-x-auto ${
        isCompletedJob
          ? 'border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20'
          : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50'
      }`}
      aria-label="Job lifecycle progress"
    >
      <ol className="flex items-center min-w-[330px] gap-1">
        {STEPS.map((step, idx) => {
          const isCurrent = idx === activeIndex - 1;
          const isPast = idx < activeIndex - 1 || activeIndex === STEPS.length;
          const isDoneEmerald = isPast || (isCompletedJob && idx <= 3);

          return (
            <li key={step.key} className="flex-1 flex items-center min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border text-[10px] font-bold transition-colors ${
                    isDoneEmerald
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : isCurrent
                      ? 'border-blue-600 bg-blue-600 text-white ring-2 ring-blue-500/25'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-400'
                  }`}
                >
                  {isDoneEmerald ? (
                    <Check className="w-3 h-3" />
                  ) : (
                    <Circle className="w-2 h-2 fill-current" />
                  )}
                </span>
                <span
                  className={`text-[11px] truncate ${
                    isDoneEmerald
                      ? 'font-semibold text-emerald-800 dark:text-emerald-300'
                      : isCurrent
                      ? 'font-bold text-blue-700 dark:text-blue-400'
                      : 'font-medium text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {step.label}
                </span>
              </div>
              {idx < STEPS.length - 1 && (
                <div
                  className={`flex-1 h-[2px] mx-1.5 rounded-full ${
                    idx < activeIndex - 1
                      ? 'bg-emerald-500'
                      : 'bg-slate-200 dark:bg-slate-800'
                  }`}
                />
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
};
