import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Pencil,
  Pin,
  Radio,
  Send,
  Sparkles,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import api, { extractApiError } from '../../api/axios';
import { useEventSocket } from '../../hooks/useEventSocket';
import { GlassCard } from '../common/GlassCard';
import { GradientButton } from '../common/GradientButton';

function sortPublicQuestions(list) {
  return [...list].sort((a, b) => {
    if (Boolean(b.isPinned) !== Boolean(a.isPinned)) {
      return Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
    }
    if (Boolean(b.isHighlighted) !== Boolean(a.isHighlighted)) {
      return Number(Boolean(b.isHighlighted)) - Number(Boolean(a.isHighlighted));
    }
    if ((b.upvotesCount || 0) !== (a.upvotesCount || 0)) {
      return (b.upvotesCount || 0) - (a.upvotesCount || 0);
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

function upsertPublicQuestion(list, incoming) {
  if (!incoming?.id) return list;
  const exists = list.some((q) => q.id === incoming.id);
  const next = exists
    ? list.map((q) =>
        q.id === incoming.id
          ? {
              ...q,
              ...incoming,
              hasUpvoted: q.hasUpvoted,
              isOwnQuestion: q.isOwnQuestion,
            }
          : q,
      )
    : [{ ...incoming, hasUpvoted: false, isOwnQuestion: false }, ...list];
  return sortPublicQuestions(next);
}

function upsertOwnQuestion(list, incoming) {
  if (!incoming?.id) return list;
  const exists = list.some((q) => q.id === incoming.id);
  if (exists) {
    return list.map((q) =>
      q.id === incoming.id ? { ...q, ...incoming, isOwnQuestion: true } : q,
    );
  }
  return list;
}

const OWN_STATUS_LABEL = {
  pending: { text: 'Pending review', tone: 'text-amber-700' },
  approved: { text: 'Approved & live', tone: 'text-violet-700' },
  answered: { text: 'Answered', tone: 'text-emerald-700' },
  rejected: { text: 'Not approved', tone: 'text-rose-700' },
};

export function ParticipantLiveQaCard({ eventId, eventTitle }) {
  const [approvedQuestions, setApprovedQuestions] = useState([]);
  const [myQuestions, setMyQuestions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [questionText, setQuestionText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [submitMessage, setSubmitMessage] = useState(null);

  const [upvotingId, setUpvotingId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState('');
  const [busyOwnId, setBusyOwnId] = useState(null);

  const fetchQaState = useCallback(async () => {
    if (!eventId) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);

    try {
      const [publicRes, ownRes] = await Promise.all([
        api.get(`/qa/events/${eventId}/questions`),
        api.get(`/qa/events/${eventId}/my-questions`),
      ]);
      setApprovedQuestions(publicRes.data?.questions || []);
      setMyQuestions(ownRes.data?.questions || []);
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to load live Q&A feed.'));
    } finally {
      setIsLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    fetchQaState();
  }, [fetchQaState]);

  const { isConnected } = useEventSocket(eventId, {
    onReconnected: () => {
      fetchQaState();
    },
    onQaQuestionNew: (payload) => {
      if (!payload?.question) return;
      setMyQuestions((prev) => {
        if (prev.some((q) => q.id === payload.question.id)) return prev;
        return [{ ...payload.question, isOwnQuestion: true }, ...prev];
      });
    },
    onQaQuestionApproved: (payload) => {
      if (!payload?.question) return;
      setMyQuestions((prev) => upsertOwnQuestion(prev, payload.question));
      setApprovedQuestions((prev) => upsertPublicQuestion(prev, payload.question));
    },
    onQaQuestionRejected: (payload) => {
      if (!payload?.question) return;
      setMyQuestions((prev) => upsertOwnQuestion(prev, payload.question));
      setApprovedQuestions((prev) => prev.filter((q) => q.id !== payload.question.id));
    },
    onQaQuestionUpvoted: (payload) => {
      if (!payload?.question) return;
      setApprovedQuestions((prev) => upsertPublicQuestion(prev, payload.question));
      setMyQuestions((prev) => upsertOwnQuestion(prev, payload.question));
    },
    onQaQuestionPinned: (payload) => {
      if (!payload?.question) return;
      setApprovedQuestions((prev) =>
        sortPublicQuestions(
          prev.map((q) =>
            q.id === payload.question.id
              ? { ...q, ...payload.question, isPinned: true }
              : { ...q, isPinned: false },
          ),
        ),
      );
      setMyQuestions((prev) =>
        prev.map((q) =>
          q.id === payload.question.id
            ? { ...q, ...payload.question, isPinned: true }
            : { ...q, isPinned: false },
        ),
      );
    },
    onQaQuestionUnpinned: (payload) => {
      if (!payload?.question) return;
      setApprovedQuestions((prev) =>
        upsertPublicQuestion(prev, { ...payload.question, isPinned: false }),
      );
      setMyQuestions((prev) =>
        upsertOwnQuestion(prev, { ...payload.question, isPinned: false }),
      );
    },
    onQaQuestionHighlighted: (payload) => {
      if (!payload?.question) return;
      setApprovedQuestions((prev) => upsertPublicQuestion(prev, payload.question));
      setMyQuestions((prev) => upsertOwnQuestion(prev, payload.question));
    },
    onQaQuestionAnswered: (payload) => {
      if (!payload?.question) return;
      setApprovedQuestions((prev) => upsertPublicQuestion(prev, payload.question));
      setMyQuestions((prev) => upsertOwnQuestion(prev, payload.question));
    },
    onQaQuestionsUpdated: (payload) => {
      if (!payload) return;
      if ((payload.action === 'deleted' || payload.action === 'removed') && payload.questionId) {
        setApprovedQuestions((prev) => prev.filter((q) => q.id !== payload.questionId));
        if (payload.action === 'deleted') {
          setMyQuestions((prev) => prev.filter((q) => q.id !== payload.questionId));
        }
        return;
      }
      if (payload.question) {
        setMyQuestions((prev) => upsertOwnQuestion(prev, payload.question));
        if (['approved', 'answered'].includes(payload.question.status)) {
          setApprovedQuestions((prev) => upsertPublicQuestion(prev, payload.question));
        }
      }
    },
  });

  const handleSubmitQuestion = async (e) => {
    e.preventDefault();
    const trimmed = questionText.trim();
    setSubmitError(null);
    setSubmitMessage(null);

    if (trimmed.length < 5) {
      setSubmitError('Please enter at least 5 characters for your question.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await api.post(`/qa/events/${eventId}/questions`, {
        questionText: trimmed,
      });
      const created = response.data?.question;
      if (created) {
        setMyQuestions((prev) => {
          if (prev.some((q) => q.id === created.id)) return prev;
          return [created, ...prev];
        });
      }
      setQuestionText('');
      setSubmitMessage('Your question was submitted and is awaiting organizer approval.');
    } catch (err) {
      setSubmitError(extractApiError(err, 'Unable to submit your question.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleUpvote = async (question) => {
    setUpvotingId(question.id);
    setSubmitError(null);
    try {
      const response = question.hasUpvoted
        ? await api.delete(`/qa/questions/${question.id}/upvote`)
        : await api.post(`/qa/questions/${question.id}/upvote`);
      const updated = response.data?.question;
      if (updated) {
        setApprovedQuestions((prev) =>
          sortPublicQuestions(
            prev.map((q) => (q.id === updated.id ? { ...q, ...updated } : q)),
          ),
        );
      }
    } catch (err) {
      setSubmitError(extractApiError(err, 'Unable to update upvote.'));
    } finally {
      setUpvotingId(null);
    }
  };

  const handleSavePendingEdit = async (questionId) => {
    const trimmed = editDraft.trim();
    if (trimmed.length < 5) {
      setSubmitError('Question must be at least 5 characters.');
      return;
    }
    setBusyOwnId(questionId);
    setSubmitError(null);
    try {
      const response = await api.patch(`/qa/questions/${questionId}`, {
        questionText: trimmed,
      });
      const updated = response.data?.question;
      if (updated) {
        setMyQuestions((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
      }
      setEditingId(null);
      setEditDraft('');
    } catch (err) {
      setSubmitError(extractApiError(err, 'Unable to edit pending question.'));
    } finally {
      setBusyOwnId(null);
    }
  };

  const handleDeletePending = async (questionId) => {
    setBusyOwnId(questionId);
    setSubmitError(null);
    try {
      await api.delete(`/qa/questions/${questionId}`);
      setMyQuestions((prev) => prev.filter((q) => q.id !== questionId));
    } catch (err) {
      setSubmitError(extractApiError(err, 'Unable to delete pending question.'));
    } finally {
      setBusyOwnId(null);
    }
  };

  if (!eventId) return null;

  return (
    <GlassCard padding="lg" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Live Q&amp;A{eventTitle ? ` · ${eventTitle}` : ''}
          </h2>
          <p className="text-xs text-slate-500">
            Ask a question for the speaker and upvote questions you want answered
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <Radio
            className={`h-3.5 w-3.5 ${isConnected ? 'text-emerald-600' : 'text-slate-400'}`}
            aria-hidden="true"
          />
          <span>{isConnected ? 'Live Q&A connected' : 'Syncing...'}</span>
        </span>
      </div>

      {/* Submit Question Form */}
      <form onSubmit={handleSubmitQuestion} noValidate className="space-y-3">
        <label htmlFor="qa-question-input" className="block text-sm font-medium text-slate-800">
          Ask the organizer
        </label>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <div className="flex-1 space-y-1">
            <textarea
              id="qa-question-input"
              rows={2}
              maxLength={500}
              value={questionText}
              onChange={(e) => {
                setQuestionText(e.target.value);
                if (submitError) setSubmitError(null);
                if (submitMessage) setSubmitMessage(null);
              }}
              placeholder="Type your question (5 to 500 characters)..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
            />
            <p className="text-right font-mono text-[11px] tabular-nums text-slate-400">
              {questionText.trim().length}/500
            </p>
          </div>

          <GradientButton
            type="submit"
            disabled={isSubmitting || questionText.trim().length < 5}
            className="min-h-[44px] sm:mt-0.5 shrink-0"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Sending...</span>
              </>
            ) : (
              <>
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>Submit Question</span>
              </>
            )}
          </GradientButton>
        </div>

        {submitError ? (
          <p
            role="alert"
            className="flex items-center gap-1.5 text-xs font-medium text-rose-600"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{submitError}</span>
          </p>
        ) : null}

        {submitMessage ? (
          <p
            role="status"
            className="flex items-center gap-1.5 text-xs font-medium text-emerald-700"
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{submitMessage}</span>
          </p>
        ) : null}
      </form>

      {isLoading ? (
        <div className="py-8 text-center text-xs text-slate-500">
          <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-violet-600" aria-hidden="true" />
          Loading Q&amp;A session...
        </div>
      ) : loadError ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={fetchQaState}
            className="font-semibold underline hover:text-rose-900"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Participant's Own Questions */}
          {myQuestions.length > 0 ? (
            <section aria-label="My submitted questions" className="space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-700">
                My Submitted Questions ({myQuestions.length})
              </h3>
              <div className="divide-y divide-slate-200/80 rounded-xl border border-slate-200/80 bg-slate-50/70">
                {myQuestions.map((q) => {
                  const statusMeta = OWN_STATUS_LABEL[q.status] || OWN_STATUS_LABEL.pending;
                  const isEditing = editingId === q.id;
                  const isBusy = busyOwnId === q.id;

                  return (
                    <div key={q.id} className="p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`text-xs font-semibold ${statusMeta.tone}`}>
                          {statusMeta.text}
                        </span>

                        {q.status === 'pending' && !isEditing ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setEditingId(q.id);
                                setEditDraft(q.questionText);
                              }}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-violet-300 hover:text-violet-700"
                            >
                              <Pencil className="h-3 w-3" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeletePending(q.id)}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          </div>
                        ) : null}
                      </div>

                      {isEditing ? (
                        <div className="space-y-2">
                          <textarea
                            rows={2}
                            maxLength={500}
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            aria-label="Edit pending question"
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-violet-500 focus:outline-none"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setEditDraft('');
                              }}
                              className="min-h-[32px] px-3 text-xs font-medium text-slate-600"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSavePendingEdit(q.id)}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg pulse-gradient-bg px-3 py-1 text-xs font-semibold text-white"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Save</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm text-slate-900 break-words">{q.questionText}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Approved Live Q&A Feed */}
          <section aria-label="Approved audience questions" className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-700">
                Audience Questions ({approvedQuestions.length})
              </h3>
            </div>

            {approvedQuestions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-8 text-center space-y-2">
                <MessageSquare className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
                <p className="font-display text-sm font-semibold text-slate-900">
                  No approved questions yet
                </p>
                <p className="text-xs text-slate-500">
                  Be the first to ask a question. Approved questions will appear here live.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {approvedQuestions.map((question) => {
                  const isBusyUpvote = upvotingId === question.id;

                  return (
                    <article
                      key={question.id}
                      className={`rounded-2xl border p-4 transition-colors ${
                        question.isPinned
                          ? 'border-indigo-300 bg-indigo-50/50'
                          : question.isHighlighted
                            ? 'border-fuchsia-300 bg-fuchsia-50/45'
                            : 'border-slate-200/80 bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1.5 min-w-0 flex-1">
                          {(question.isPinned ||
                            question.isHighlighted ||
                            question.status === 'answered' ||
                            question.isOwnQuestion) ? (
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              {question.isPinned ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-indigo-700">
                                  <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Pinned</span>
                                </span>
                              ) : null}
                              {question.isHighlighted ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-fuchsia-700">
                                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Highlighted</span>
                                </span>
                              ) : null}
                              {question.status === 'answered' ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Answered</span>
                                </span>
                              ) : null}
                              {question.isOwnQuestion ? (
                                <span className="font-medium text-slate-500">Your question</span>
                              ) : null}
                            </div>
                          ) : null}

                          <p className="text-sm sm:text-base font-medium text-slate-900 break-words">
                            {question.questionText}
                          </p>
                        </div>

                        <button
                          type="button"
                          aria-pressed={Boolean(question.hasUpvoted)}
                          aria-label={
                            question.hasUpvoted
                              ? `Remove upvote (${question.upvotesCount})`
                              : `Upvote question (${question.upvotesCount})`
                          }
                          disabled={isBusyUpvote}
                          onClick={() => handleToggleUpvote(question)}
                          className={`inline-flex min-h-[42px] min-w-[64px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold tabular-nums transition-colors disabled:opacity-50 ${
                            question.hasUpvoted
                              ? 'pulse-gradient-bg border-transparent text-white shadow-xs'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-violet-300 hover:text-violet-700'
                          }`}
                        >
                          <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{question.upvotesCount}</span>
                        </button>
                      </div>

                      {question.answerText ? (
                        <div className="mt-3 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5 text-xs">
                          <p className="font-semibold text-emerald-800">Organizer Answer</p>
                          <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">
                            {question.answerText}
                          </p>
                        </div>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </GlassCard>
  );
}
