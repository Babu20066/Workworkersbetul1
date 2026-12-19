import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, BadgeCheck, Briefcase, MapPin, PlusCircle, Send, X } from 'lucide-react';
import type { Job, PublicProfile } from '../types';
import { formatJobWage } from '../utils/geo';
import { useFormShieldLock } from '../utils/formShield';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

interface InviteWorkerModalProps {
  worker: PublicProfile | null;
  employerOpenJobs: Job[];
  onClose: () => void;
  onPostJobInstead: () => void;
  onSendInvite: (job: Job, worker: PublicProfile, note: string) => Promise<void>;
}

const QUICK_INVITE_NOTES = [
  'We checked your verified profile and would love to hire you for this shift.',
  'Urgent opening nearby — please apply if you can join today.',
];

export const InviteWorkerModal: React.FC<InviteWorkerModalProps> = ({
  worker,
  employerOpenJobs,
  onClose,
  onPostJobInstead,
  onSendInvite,
}) => {
  const [selectedJobId, setSelectedJobId] = useState<string>('');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastWorkerUidRef = useRef<string | null>(null);

  useFormShieldLock('invite_worker_modal', Boolean(worker));

  useEffect(() => {
    if (!worker) {
      lastWorkerUidRef.current = null;
      return;
    }
    if (lastWorkerUidRef.current !== worker.uid) {
      lastWorkerUidRef.current = worker.uid;
      setSelectedJobId(employerOpenJobs[0]?.id || '');
      setNote('');
      setError(null);
    } else if (!selectedJobId && employerOpenJobs[0]?.id) {
      setSelectedJobId(employerOpenJobs[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worker?.uid]);

  if (!worker) return null;

  const selectedJob = employerOpenJobs.find((j) => j.id === selectedJobId) || null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJob) return;
    setSending(true);
    setError(null);
    try {
      await onSendInvite(selectedJob, worker, note.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send job invite.');
    } finally {
      setSending(false);
    }
  };

  return (
    <OverlayPortal>
      <div
        className={`fixed inset-0 ${OVERLAY_Z.stackedModal} flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4 overflow-y-auto overscroll-contain`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-worker-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="invite-worker-title"
              className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-1.5"
            >
              <span className="truncate">Invite {worker.displayName}</span>
              {worker.verificationStatus === 'verified' && (
                <BadgeCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              )}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Send a direct shift invite notification with a one-tap link to apply.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={sending}
            className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close invite modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5">
          {employerOpenJobs.length === 0 ? (
            <div className="text-center space-y-3 py-4">
              <Briefcase className="w-8 h-8 mx-auto text-slate-400" />
              <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                No Open Jobs Available to Invite
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                Post an open job first so {worker.displayName} can view the shift details and apply directly.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onPostJobInstead();
                  }}
                  className="brand-btn min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <PlusCircle className="w-4 h-4" />
                  Post a Job Now
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Select an Open Job ({employerOpenJobs.length})
                </label>
                <div className="space-y-2 max-h-56 overflow-y-auto overscroll-contain pr-0.5">
                  {employerOpenJobs.map((job) => {
                    const active = selectedJobId === job.id;
                    const wage = formatJobWage(job);
                    return (
                      <button
                        key={job.id}
                        type="button"
                        onClick={() => setSelectedJobId(job.id)}
                        className={`w-full text-left rounded-xl border p-3 transition-colors ${
                          active
                            ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-500'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                              {job.title}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                              <span>{job.shopName}</span>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-0.5">
                                <MapPin className="w-3 h-3" />
                                {job.city}
                              </span>
                            </div>
                          </div>
                          <div className="font-mono text-xs font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                            {wage.primary}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Personal Message (Optional)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_INVITE_NOTES.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setNote(preset)}
                      className="text-[11px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Share shift timing or any helpful instruction..."
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              {error && (
                <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {error}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={sending}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sending || !selectedJob}
                  className="brand-btn min-h-[42px] px-5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sending ? 'Sending Invite...' : 'Send Job Invite'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
      </div>
    </OverlayPortal>
  );
};
