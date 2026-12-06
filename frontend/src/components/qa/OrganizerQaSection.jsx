import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Pin,
  PinOff,
  Send,
  Sparkles,
  ThumbsUp,
  X,
} from 'lucide-react';
import api, { extractApiError } from '../../api/axios';
import { useEventSocket } from '../../hooks/useEventSocket';
import { GlassCard } from '../common/GlassCard';
import { GradientButton } from '../common/GradientButton';

const FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'answered', label: 'Answered' },
  { id: 'rejected', label: 'Rejected' },
];

function sortOrganizerQuestions(list) {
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

function upsertQuestion(list, incoming) {
  if (!incoming?.id) return list;
  const exists = list.some((q) => q.id === incoming.id);
  const next = exists
    ? list.map((q) => (q.id === incoming.id ? { ...q, ...incoming } : q))
    : [incoming, ...list];
  return sortOrganizerQuestions(next);
}

export function OrganizerQaSection({ eventId, readOnly = false }) {
  const [questions, setQuestions] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [actionMessage, setActionMessage] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const [answeringId, setAnsweringId] = useState(null);
  const [answerDraft, setAnswerDraft] = useState('');

  const fetchQuestions = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const response = await api.get(`/qa/events/${eventId}/manage`);
      setQuestions(response.data?.questions || []);
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to load audience questions.'));
    } finally {
      setIsLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    fetchQuestions();
  }, [fetchQuestions]);

  useEventSocket(eventId, {
    onReconnected: () => {
      fetchQuestions();
    },
    onQaQuestionNew: (payload) => {
      if (!payload?.question) return;
      setQuestions((prev) => upsertQuestion(prev, payload.question));
    },
    onQaQuestionApproved: (payload) => {
      if (!payload?.question) return;
      setQuestions((prev) => upsertQuestion(prev, payload.question));
    },
    onQaQuestionRejected: (payload) => {
      if (!payload?.question) return;
      setQuestions((prev) => upsertQuestion(prev, payload.question));
    },
    onQaQuestionUpvoted: (payload) => {
      if (!payload?.question) return;
      setQuestions((prev) => upsertQuestion(prev, payload.question));
    },
    onQaQuestionPinned: (payload) => {
      if (!payload?.question) return;
      setQuestions((prev) =>
        sortOrganizerQuestions(
          prev.map((q) =>
            q.id === payload.question.id
              ? { ...q, ...payload.question, isPinned: true }
              : { ...q, isPinned: false },
          ),
        ),
      );
    },
    onQaQuestionUnpinned: (payload) => {
      if (!payload?.question) return;
      setQuestions((prev) => upsertQuestion(prev, { ...payload.question, isPinned: false }));
    },
    onQaQuestionHighlighted: (payload) => {
      if (!payload?.question) return;
      setQuestions((prev) => upsertQuestion(prev, payload.question));
    },
    onQaQuestionAnswered: (payload) => {
      if (!payload?.question) return;
      setQuestions((prev) => upsertQuestion(prev, payload.question));
    },
    onQaQuestionsUpdated: (payload) => {
      if (!payload) return;
      if (payload.action === 'deleted' && payload.questionId) {
        setQuestions((prev) => prev.filter((q) => q.id !== payload.questionId));
        return;
      }
      if (payload.question) {
        setQuestions((prev) => upsertQuestion(prev, payload.question));
      }
    },
  });

  const counts = useMemo(() => {
    const summary = {
      all: questions.length,
      pending: 0,
      approved: 0,
      answered: 0,
      rejected: 0,
    };
    for (const q of questions) {
      if (summary[q.status] !== undefined) {
        summary[q.status] += 1;
      }
    }
    return summary;
  }, [questions]);

  const filteredQuestions = useMemo(() => {
    if (statusFilter === 'all') return questions;
    return questions.filter((q) => q.status === statusFilter);
  }, [questions, statusFilter]);

  const runModerationAction = async (questionId, endpoint, body, successLabel) => {
    setBusyId(questionId);
    setActionError(null);
    setActionMessage(null);
    try {
      const response = await api.patch(`/qa/questions/${questionId}/${endpoint}`, body);
      const updated = response.data?.question;
      if (updated) {
        setQuestions((prev) => {
          let next = prev;
          if (endpoint === 'pin' && updated.isPinned) {
            next = prev.map((q) => (q.id === updated.id ? q : { ...q, isPinned: false }));
          }
          return upsertQuestion(next, updated);
        });
      }
      setActionMessage(response.data?.message || successLabel);
      if (endpoint === 'answer') {
        setAnsweringId(null);
        setAnswerDraft('');
      }
    } catch (err) {
      setActionError(extractApiError(err, 'Unable to update question.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <GlassCard padding="lg" className="space-y-5">
      <div className="flex flex-col gap-3 border-b border-slate-200/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Live Q&amp;A Moderation
          </h2>
          <p className="text-xs text-slate-500">
            Review incoming questions, approve for the audience feed, pin, highlight, and answer live
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter Q&A questions by status"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1"
        >
          {FILTER_TABS.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.id)}
                className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span className="ml-1.5 font-mono text-[11px] tabular-nums text-slate-500">
                  {counts[tab.id]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {actionError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/90 p-3 text-xs font-medium text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      ) : null}

      {actionMessage ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 p-3 text-xs font-medium text-emerald-800"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{actionMessage}</span>
        </div>
      ) : null}

      {isLoading ? (
        <div className="py-10 text-center text-xs text-slate-500">
          <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-violet-600" aria-hidden="true" />
          Loading audience questions...
        </div>
      ) : loadError ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={fetchQuestions}
            className="font-semibold underline hover:text-rose-900"
          >
            Retry
          </button>
        </div>
      ) : filteredQuestions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-8 text-center space-y-2">
          <MessageSquare className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
          <p className="font-display text-sm font-semibold text-slate-900">
            {statusFilter === 'all'
              ? 'No audience questions yet'
              : `No ${statusFilter} questions`}
          </p>
          <p className="text-xs text-slate-500">
            Questions submitted by joined participants appear here immediately for review.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200/80 rounded-2xl border border-slate-200/80 bg-white">
          {filteredQuestions.map((question) => {
            const isBusy = busyId === question.id;
            const canModeratePublish = ['approved', 'answered'].includes(question.status);
            const isEditingAnswer = answeringId === question.id;

            return (
              <div
                key={question.id}
                className={`p-4 sm:p-5 space-y-3 transition-colors ${
                  question.isHighlighted ? 'bg-violet-50/45' : ''
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span
                        className={`font-semibold capitalize ${
                          question.status === 'pending'
                            ? 'text-amber-700'
                            : question.status === 'approved'
                              ? 'text-violet-700'
                              : question.status === 'answered'
                                ? 'text-emerald-700'
                                : 'text-rose-700'
                        }`}
                      >
                        {question.status}
                      </span>
                      {question.isPinned ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-semibold text-indigo-700">
                            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Pinned</span>
                          </span>
                        </>
                      ) : null}
                      {question.isHighlighted ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-semibold text-fuchsia-700">
                            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Highlighted</span>
                          </span>
                        </>
                      ) : null}
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-700">
                        <ThumbsUp className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        <span>{question.upvotesCount} upvotes</span>
                      </span>
                    </div>

                    <p className="text-sm font-medium text-slate-900 break-words">
                      {question.questionText}
                    </p>
                  </div>

                  {!readOnly ? (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {question.status === 'pending' || question.status === 'rejected' ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            runModerationAction(question.id, 'approve', undefined, 'Question approved.')
                          }
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 whitespace-nowrap disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Approve</span>
                        </button>
                      ) : null}

                      {question.status === 'pending' || question.status === 'approved' ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            runModerationAction(question.id, 'reject', undefined, 'Question rejected.')
                          }
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reject</span>
                        </button>
                      ) : null}

                      {canModeratePublish ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              runModerationAction(
                                question.id,
                                'pin',
                                { isPinned: !question.isPinned },
                                question.isPinned ? 'Question unpinned.' : 'Question pinned.',
                              )
                            }
                            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap disabled:opacity-50 ${
                              question.isPinned
                                ? 'border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-700'
                            }`}
                          >
                            {question.isPinned ? (
                              <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>{question.isPinned ? 'Unpin' : 'Pin'}</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              runModerationAction(
                                question.id,
                                'highlight',
                                { isHighlighted: !question.isHighlighted },
                                question.isHighlighted ? 'Highlight removed.' : 'Question highlighted.',
                              )
                            }
                            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap disabled:opacity-50 ${
                              question.isHighlighted
                                ? 'border-fuchsia-300 bg-fuchsia-50 text-fuchsia-700 hover:bg-fuchsia-100'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-fuchsia-300 hover:text-fuchsia-700'
                            }`}
                          >
                            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{question.isHighlighted ? 'Unhighlight' : 'Highlight'}</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              if (isEditingAnswer) {
                                setAnsweringId(null);
                                setAnswerDraft('');
                              } else {
                                setAnsweringId(question.id);
                                setAnswerDraft(question.answerText || '');
                              }
                            }}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-100 whitespace-nowrap disabled:opacity-50"
                          >
                            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{question.answerText ? 'Edit Answer' : 'Answer'}</span>
                          </button>
                        </>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {question.answerText && !isEditingAnswer ? (
                  <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-4 py-3 text-xs text-emerald-950">
                    <p className="font-semibold text-emerald-800">Organizer Answer</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">
                      {question.answerText}
                    </p>
                  </div>
                ) : null}

                {isEditingAnswer && !readOnly ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      runModerationAction(
                        question.id,
                        'answer',
                        { answerText: answerDraft },
                        'Answer published.',
                      );
                    }}
                    className="space-y-2.5 rounded-xl border border-violet-200 bg-violet-50/40 p-3.5"
                  >
                    <label
                      htmlFor={`answer-input-${question.id}`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Official Answer
                    </label>
                    <textarea
                      id={`answer-input-${question.id}`}
                      rows={2}
                      value={answerDraft}
                      onChange={(e) => setAnswerDraft(e.target.value)}
                      placeholder="Write a clear answer for all event participants..."
                      maxLength={2000}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                    />
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setAnsweringId(null);
                          setAnswerDraft('');
                        }}
                        className="min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                      >
                        Cancel
                      </button>
                      <GradientButton
                        type="submit"
                        disabled={isBusy || answerDraft.trim().length < 2}
                        className="min-h-[36px] px-4 py-1.5 text-xs"
                      >
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Publish Answer</span>
                      </GradientButton>
                    </div>
                  </form>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </GlassCard>
  );
}
