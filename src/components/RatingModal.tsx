import React, { useEffect, useState } from 'react';
import { Lock, Star, X } from 'lucide-react';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

interface RatingModalProps {
  target: {
    jobId: string;
    jobTitle: string;
    targetUid: string;
    targetName: string;
  } | null;
  onClose: () => void;
  onSubmit: (rating: number, tags: string[], comment: string) => Promise<void>;
}

const FEEDBACK_TAGS = [
  'Punctual',
  'Fast & Fair Payment',
  'Quality Work',
  'Polite Communication',
  'Accurate Location',
];

export const RatingModal: React.FC<RatingModalProps> = ({ target, onClose, onSubmit }) => {
  const [rating, setRating] = useState(5);
  const [selectedTags, setSelectedTags] = useState<string[]>(['Punctual']);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setRating(5);
    setSelectedTags(['Punctual']);
    setComment('');
    setError(null);
  }, [target]);

  if (!target) return null;

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag].slice(0, 5)
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = comment.trim();
    if (trimmed.length < 3) {
      setError('Please write a brief review description (at least 3 characters) before submitting.');
      return;
    }
    setSaving(true);
    try {
      await onSubmit(rating, selectedTags, trimmed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit rating.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <OverlayPortal>
      <div
        onClick={() => {
          if (!saving) onClose();
        }}
        className={`fixed inset-0 ${OVERLAY_Z.modal} flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4`}
      >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 truncate">
              Rate {target.targetName}
            </h3>
            <p className="text-xs text-slate-500 truncate max-w-[280px]">{target.jobTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close rating modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 flex items-start gap-2 text-[11px] text-amber-900 dark:text-amber-300">
            <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              One-time rating: once submitted, this rating is permanently locked and both sides can view each other&apos;s rating and written review.
            </span>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="flex flex-col items-center gap-1 py-1">
            <div className="flex items-center justify-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="p-1 transition-transform hover:scale-110"
                  aria-label={`${star} stars`}
                >
                  <Star
                    className={`w-8 h-8 ${
                      star <= rating
                        ? 'text-amber-500 fill-amber-500'
                        : 'text-slate-300 dark:text-slate-700'
                    }`}
                  />
                </button>
              ))}
            </div>
            <div className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
              {rating}.0 / 5.0
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
              Highlights (optional)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FEEDBACK_TAGS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      active
                        ? 'border-orange-600 brand-soft'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Written Review Description *
              </label>
              <span className="text-[11px] text-slate-400">1-tap fill below</span>
            </div>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {[
                'Punctual, polite and great work quality.',
                'Clear work details and instant payout.',
                'Very reliable and arrived right on time.',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setError(null);
                    setComment(preset);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] border transition-colors ${
                    comment.trim() === preset
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-semibold'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <textarea
              required
              minLength={3}
              rows={3}
              maxLength={500}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share clear feedback about the work quality, punctuality, behavior, and payment..."
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="brand-btn w-full min-h-[44px] py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50"
          >
            {saving ? 'Locking & Saving Review...' : 'Submit Final Rating'}
          </button>
        </form>
      </div>
      </div>
    </OverlayPortal>
  );
};
