import React from 'react';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Clock,
  PauseCircle,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { ApplicationStatus, EscrowStatus, JobStatus } from '../types';

export interface JobStatusBannerProps {
  jobStatus: JobStatus;
  escrowStatus: EscrowStatus;
  applicationStatus?: ApplicationStatus;
  applicantsCount?: number;
  assignedWorkerName?: string;
  isRatedByMe?: boolean;
  compact?: boolean;
}

export interface JobStatusStyle {
  key: 'completed' | 'disputed' | 'active' | 'pending' | 'paused' | 'rejected' | 'open';
  label: string;
  detail: string;
  barClass: string;
  iconClass: string;
  textClass: string;
  cardRingClass: string;
}

export function resolveJobStatusStyle(params: {
  jobStatus: JobStatus;
  escrowStatus: EscrowStatus;
  applicationStatus?: ApplicationStatus;
  applicantsCount?: number;
  assignedWorkerName?: string;
  isRatedByMe?: boolean;
}): JobStatusStyle {
  const {
    jobStatus,
    escrowStatus,
    applicationStatus,
    applicantsCount = 0,
    assignedWorkerName,
    isRatedByMe = false,
  } = params;

  if (escrowStatus === 'disputed') {
    return {
      key: 'disputed',
      label: 'Dispute Under Admin Review',
      detail: 'Escrow paused for resolution',
      barClass:
        'bg-red-50 dark:bg-red-950/50 border-b border-red-200 dark:border-red-900/70',
      iconClass: 'text-red-600 dark:text-red-400',
      textClass: 'text-red-900 dark:text-red-200',
      cardRingClass: 'border-red-200 dark:border-red-900/70',
    };
  }

  if (jobStatus === 'completed' || applicationStatus === 'completed') {
    return {
      key: 'completed',
      label: isRatedByMe ? 'Completed, Paid & Rated' : 'Completed & Paid',
      detail:
        escrowStatus === 'released'
          ? 'Payout released safely'
          : isRatedByMe
          ? 'Shift finalized'
          : 'Ready for mutual rating',
      barClass:
        'bg-emerald-50 dark:bg-emerald-950/50 border-b border-emerald-200 dark:border-emerald-900/70',
      iconClass: 'text-emerald-600 dark:text-emerald-400',
      textClass: 'text-emerald-900 dark:text-emerald-200',
      cardRingClass: 'border-emerald-300/90 dark:border-emerald-800/80',
    };
  }

  if (applicationStatus === 'rejected' || jobStatus === 'cancelled') {
    return {
      key: 'rejected',
      label: jobStatus === 'cancelled' ? 'Job Cancelled' : 'Application Not Selected',
      detail: jobStatus === 'cancelled' ? 'Listing closed' : 'Employer selected another worker',
      barClass:
        'bg-slate-100 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700',
      iconClass: 'text-slate-500 dark:text-slate-400',
      textClass: 'text-slate-700 dark:text-slate-300',
      cardRingClass: 'border-slate-200 dark:border-slate-800',
    };
  }

  if (
    jobStatus === 'assigned' ||
    jobStatus === 'in_progress' ||
    applicationStatus === 'accepted'
  ) {
    return {
      key: 'active',
      label: jobStatus === 'in_progress' ? 'Work In Progress' : 'Approved & Active Shift',
      detail: assignedWorkerName
        ? `Assigned to ${assignedWorkerName} · Escrow funded`
        : 'Escrow locked · Contact unlocked',
      barClass:
        'bg-indigo-50 dark:bg-indigo-950/45 border-b border-indigo-200 dark:border-indigo-900/70',
      iconClass: 'text-indigo-600 dark:text-indigo-400',
      textClass: 'text-indigo-900 dark:text-indigo-200',
      cardRingClass: 'border-indigo-200/90 dark:border-indigo-900/70',
    };
  }

  if (applicationStatus === 'pending') {
    return {
      key: 'pending',
      label: 'Applied · Waiting for Employer Approval',
      detail: 'Your mobile number is shared with the employer',
      barClass:
        'bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900/70',
      iconClass: 'text-amber-600 dark:text-amber-400',
      textClass: 'text-amber-900 dark:text-amber-200',
      cardRingClass: 'border-amber-200/90 dark:border-amber-900/60',
    };
  }

  if (jobStatus === 'paused') {
    return {
      key: 'paused',
      label: 'Paused · Hidden from Map',
      detail: 'Reopen anytime to accept applicants',
      barClass:
        'bg-slate-100 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700',
      iconClass: 'text-slate-500 dark:text-slate-400',
      textClass: 'text-slate-700 dark:text-slate-300',
      cardRingClass: 'border-slate-200 dark:border-slate-800',
    };
  }

  return {
    key: 'open',
    label: applicantsCount > 0 ? `Open · ${applicantsCount} Applicant${applicantsCount === 1 ? '' : 's'} Ready` : 'Open · Live on Map',
    detail: escrowStatus === 'funded' ? 'Escrow funded' : 'Escrow locks on hire',
    barClass:
      'bg-orange-50/70 dark:bg-orange-950/25 border-b border-orange-200/70 dark:border-orange-900/50',
    iconClass: 'text-orange-600 dark:text-orange-400',
    textClass: 'text-slate-900 dark:text-slate-100',
    cardRingClass: 'border-slate-200 dark:border-slate-800',
  };
}

export const JobStatusBanner: React.FC<JobStatusBannerProps> = ({
  jobStatus,
  escrowStatus,
  applicationStatus,
  applicantsCount = 0,
  assignedWorkerName,
  isRatedByMe = false,
  compact = false,
}) => {
  const meta = resolveJobStatusStyle({
    jobStatus,
    escrowStatus,
    applicationStatus,
    applicantsCount,
    assignedWorkerName,
    isRatedByMe,
  });

  const Icon =
    meta.key === 'completed'
      ? CheckCircle2
      : meta.key === 'disputed'
      ? AlertTriangle
      : meta.key === 'active'
      ? ShieldCheck
      : meta.key === 'pending'
      ? Clock
      : meta.key === 'paused'
      ? PauseCircle
      : meta.key === 'rejected'
      ? XCircle
      : Briefcase;

  return (
    <div
      className={`${meta.barClass} ${
        compact ? 'px-4 py-2' : 'px-4 sm:px-5 py-2.5'
      } flex flex-wrap items-center justify-between gap-x-3 gap-y-1`}
    >
      <div className={`flex items-center gap-2 text-xs font-bold ${meta.textClass}`}>
        <Icon className={`w-4 h-4 shrink-0 ${meta.iconClass}`} />
        <span>{meta.label}</span>
      </div>
      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
        {meta.detail}
      </span>
    </div>
  );
};
