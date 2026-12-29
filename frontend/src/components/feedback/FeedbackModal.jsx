import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, MessageSquare, Send, Star, X } from 'lucide-react';
import { submitFeedback } from '../../api/client.js';
import { useAuthStore } from '../../store/authStore.js';

const CATEGORIES = [
  { id: 'explanation_quality', label: 'Explanation Quality' },
  { id: 'bug', label: 'Bug Report' },
  { id: 'feature_request', label: 'Feature Idea' },
  { id: 'ui_design', label: 'Design / UI' },
  { id: 'other', label: 'Other' },
];

export function FeedbackModal({
  isOpen,
  onClose,
  pageContext = 'app',
  notebookId = null,
  questionPreview = null,
}) {
  const user = useAuthStore((s) => s.user);
  const [category, setCategory] = useState('explanation_quality');
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState('');
  const [contactEmail, setContactEmail] = useState(user?.email || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    setError(null);
    setResult(null);
    if (user?.email && !contactEmail) {
      setContactEmail(user.email);
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, user?.email, contactEmail]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (trimmed.length < 3) {
      setError('Please write at least a few words of feedback.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await submitFeedback({
        category,
        rating,
        message: trimmed,
        page_context: pageContext,
        notebook_id: notebookId || null,
        question_preview: questionPreview || null,
        contact_email: contactEmail.trim() || null,
      });
      setResult(res);
      setMessage('');
    } catch (err) {
      setError(err.message || 'Unable to send feedback right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px] font-ui"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Send product feedback"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-3xl border border-stone-200 bg-[#FAF8F4] p-6 text-stone-900 shadow-2xl dark:border-[#3A2E24] dark:bg-[#211A14] dark:text-[#F3EAE0]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-900 dark:bg-[#33271D] dark:text-amber-300">
              <MessageSquare className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-stone-900 dark:text-[#FAF3EA]">
                Share Feedback
              </h2>
              <p className="text-xs text-stone-500 dark:text-[#B5A495]">
                Your note goes straight to the EduNotes creator.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback dialog"
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-200/70 dark:text-[#B5A495] dark:hover:bg-[#31261E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {result ? (
          <div className="mt-6 space-y-4 rounded-2xl border border-emerald-300/80 bg-emerald-50/80 p-5 text-center dark:border-emerald-800/60 dark:bg-emerald-950/35">
            <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-700 dark:text-emerald-400" />
            <div>
              <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-100">
                Feedback received!
              </p>
              <p className="mt-1 text-xs text-emerald-800 dark:text-emerald-300">
                {result.status_message}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-amber-800 px-5 py-2 text-xs font-semibold text-white hover:bg-amber-900 dark:bg-amber-600 dark:hover:bg-amber-700"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {/* Star Rating */}
            <div>
              <span className="mb-1.5 block text-xs font-medium text-stone-600 dark:text-[#CBBBA9]">
                How was your experience?
              </span>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = star <= rating;
                  return (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      aria-label={`Rate ${star} out of 5 stars`}
                      className="rounded-lg p-1 transition-transform hover:scale-110"
                    >
                      <Star
                        className={`h-6 w-6 ${
                          active
                            ? 'fill-amber-500 text-amber-600 dark:fill-amber-400 dark:text-amber-400'
                            : 'text-stone-300 dark:text-[#4A3B2F]'
                        }`}
                      />
                    </button>
                  );
                })}
                <span className="ml-2 text-xs font-medium text-stone-500 dark:text-[#B5A495]">
                  {rating} / 5
                </span>
              </div>
            </div>

            {/* Category */}
            <div>
              <span className="mb-1.5 block text-xs font-medium text-stone-600 dark:text-[#CBBBA9]">
                Category
              </span>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((item) => {
                  const selected = category === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCategory(item.id)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        selected
                          ? 'border-amber-800 bg-amber-800 text-white dark:border-amber-600 dark:bg-amber-600'
                          : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100 dark:border-[#3A2E24] dark:bg-[#261E18] dark:text-[#CBBBA9] dark:hover:bg-[#31261E]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {questionPreview && (
              <div className="rounded-xl border border-stone-200 bg-white/80 px-3 py-2 text-[11px] text-stone-600 dark:border-[#3A2E24] dark:bg-[#261E18] dark:text-[#B5A495]">
                <span className="font-semibold text-amber-800 dark:text-amber-300">
                  Attached Lesson:{' '}
                </span>
                <span className="line-clamp-1">{questionPreview}</span>
              </div>
            )}

            {/* Message */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-stone-600 dark:text-[#CBBBA9]">
                Your feedback
              </label>
              <textarea
                rows={4}
                required
                minLength={3}
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us what helped, what felt confusing, or what feature you want next..."
                className="w-full rounded-2xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-700 focus:outline-none dark:border-[#3A2E24] dark:bg-[#261E18] dark:text-[#F3EAE0] dark:placeholder:text-[#8E7D6F] dark:focus:border-amber-500"
              />
              <div className="mt-1 flex justify-end text-[11px] text-stone-400 dark:text-[#8E7D6F]">
                {message.length} / 2000
              </div>
            </div>

            {/* Optional Follow-up Email */}
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-600 dark:text-[#CBBBA9]">
                Email (optional, if you'd like a reply)
              </label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-amber-700 focus:outline-none dark:border-[#3A2E24] dark:bg-[#261E18] dark:text-[#F3EAE0] dark:placeholder:text-[#8E7D6F] dark:focus:border-amber-500"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-800/70 dark:bg-red-950/40 dark:text-red-200">
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl px-4 py-2 text-xs font-medium text-stone-600 hover:bg-stone-200/70 dark:text-[#CBBBA9] dark:hover:bg-[#31261E]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-800 px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-amber-900 disabled:opacity-60 dark:bg-amber-600 dark:hover:bg-amber-700"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    <span>Send Feedback</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
