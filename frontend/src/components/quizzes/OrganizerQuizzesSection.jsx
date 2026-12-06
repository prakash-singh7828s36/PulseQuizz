import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  Flag,
  Loader2,
  Pencil,
  Play,
  Plus,
  SkipForward,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import api, { extractApiError } from '../../api/axios';
import { useEventSocket } from '../../hooks/useEventSocket';
import { GlassCard } from '../common/GlassCard';
import { GradientButton } from '../common/GradientButton';
import { FormField } from '../common/FormField';
import { QuizLeaderboardCard } from './QuizLeaderboardCard';

function createBlankQuestion() {
  return {
    questionText: '',
    options: ['', ''],
    correctOptionIndex: 0,
    points: 100,
    explanation: '',
  };
}

export function OrganizerQuizzesSection({
  eventId,
  eventStatus,
  isEventActive,
  readOnly = false,
}) {
  const [quizzes, setQuizzes] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [actionMessage, setActionMessage] = useState(null);
  const [busyQuizId, setBusyQuizId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [timerByQuiz, setTimerByQuiz] = useState({});

  const [modalOpen, setModalOpen] = useState(false);
  const [editingQuiz, setEditingQuiz] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [durationPerQuestion, setDurationPerQuestion] = useState(30);
  const [questions, setQuestions] = useState([createBlankQuestion()]);
  const [formError, setFormError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const fetchQuizzes = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const response = await api.get(`/quizzes/event/${eventId}`);
      const loaded = response.data?.quizzes || [];
      setQuizzes(loaded);
      const initialTimers = {};
      for (const quiz of loaded) {
        if (quiz.status === 'active' && quiz.questionStatus === 'open' && quiz.questionEndsAt) {
          initialTimers[quiz.id] = Math.max(
            0,
            Math.ceil((new Date(quiz.questionEndsAt).getTime() - Date.now()) / 1000),
          );
        }
      }
      setTimerByQuiz(initialTimers);
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to load quizzes for this event.'));
    } finally {
      setIsLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    fetchQuizzes();
  }, [fetchQuizzes]);

  useEventSocket(eventId, {
    onReconnected: () => {
      fetchQuizzes();
    },
    onQuizTimer: (payload) => {
      if (!payload?.quizId) return;
      setTimerByQuiz((prev) => ({
        ...prev,
        [payload.quizId]: payload.remainingSeconds,
      }));
    },
    onQuizAnswerReceived: (payload) => {
      if (!payload?.quizId) return;
      setQuizzes((prev) =>
        prev.map((quiz) =>
          quiz.id === payload.quizId
            ? {
                ...quiz,
                progress: {
                  totalParticipantsAttempted:
                    payload.totalParticipantsAttempted ?? quiz.progress?.totalParticipantsAttempted ?? 0,
                  answeredCurrentCount: payload.answeredCount ?? quiz.progress?.answeredCurrentCount ?? 0,
                },
              }
            : quiz,
        ),
      );
    },
    onQuizQuestionEnded: (payload) => {
      if (!payload?.quizId) return;
      setTimerByQuiz((prev) => ({ ...prev, [payload.quizId]: 0 }));
      setQuizzes((prev) =>
        prev.map((quiz) =>
          quiz.id === payload.quizId
            ? {
                ...quiz,
                questionStatus: 'closed',
                leaderboard: payload.leaderboard || quiz.leaderboard,
              }
            : quiz,
        ),
      );
    },
    onLeaderboardUpdated: (payload) => {
      if (!payload?.quizId || !payload?.leaderboard) return;
      setQuizzes((prev) =>
        prev.map((quiz) =>
          quiz.id === payload.quizId
            ? {
                ...quiz,
                leaderboard: payload.leaderboard,
              }
            : quiz,
        ),
      );
    },
    onQuizCompleted: (payload) => {
      if (!payload?.quiz?.id) return;
      setQuizzes((prev) =>
        prev.map((quiz) =>
          quiz.id === payload.quiz.id
            ? {
                ...quiz,
                status: 'completed',
                questionStatus: 'closed',
                leaderboard: payload.leaderboard || quiz.leaderboard,
              }
            : quiz,
        ),
      );
    },
  });

  const hasActiveQuiz = quizzes.some((q) => q.status === 'active');
  const canStartQuiz =
    isEventActive && !['completed', 'cancelled'].includes(eventStatus);

  const openCreateModal = () => {
    setEditingQuiz(null);
    setTitle('');
    setDescription('');
    setDurationPerQuestion(30);
    setQuestions([createBlankQuestion()]);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (quiz) => {
    setEditingQuiz(quiz);
    setTitle(quiz.title || '');
    setDescription(quiz.description || '');
    setDurationPerQuestion(quiz.durationPerQuestion || 30);
    setQuestions(
      quiz.questions?.length
        ? quiz.questions.map((q) => ({
            questionText: q.questionText,
            options: [...q.options],
            correctOptionIndex: q.correctOptionIndex,
            points: q.points,
            explanation: q.explanation || '',
          }))
        : [createBlankQuestion()],
    );
    setFormError(null);
    setModalOpen(true);
  };

  const updateQuestionField = (qIdx, patch) => {
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === qIdx ? { ...q, ...patch } : q)),
    );
  };

  const updateQuestionOption = (qIdx, optIdx, value) => {
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIdx) return q;
        const nextOptions = q.options.map((opt, i) => (i === optIdx ? value : opt));
        return { ...q, options: nextOptions };
      }),
    );
  };

  const addQuestionOption = (qIdx) => {
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIdx || q.options.length >= 6) return q;
        return { ...q, options: [...q.options, ''] };
      }),
    );
  };

  const removeQuestionOption = (qIdx, optIdx) => {
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIdx || q.options.length <= 2) return q;
        const nextOptions = q.options.filter((_, i) => i !== optIdx);
        const nextCorrect =
          q.correctOptionIndex >= nextOptions.length
            ? 0
            : q.correctOptionIndex === optIdx
              ? 0
              : q.correctOptionIndex > optIdx
                ? q.correctOptionIndex - 1
                : q.correctOptionIndex;
        return { ...q, options: nextOptions, correctOptionIndex: nextCorrect };
      }),
    );
  };

  const handleSaveQuiz = async (e) => {
    e.preventDefault();
    setFormError(null);

    if (title.trim().length < 3) {
      setFormError('Quiz title must be at least 3 characters.');
      return;
    }

    const parsedDuration = Number.parseInt(durationPerQuestion, 10);
    if (!Number.isInteger(parsedDuration) || parsedDuration < 5 || parsedDuration > 300) {
      setFormError('Timer per question must be between 5 and 300 seconds.');
      return;
    }

    if (questions.length === 0) {
      setFormError('Add at least one question.');
      return;
    }

    const cleanQuestions = [];
    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i];
      if (q.questionText.trim().length < 3) {
        setFormError(`Question ${i + 1} text must be at least 3 characters.`);
        return;
      }
      const cleanOpts = q.options.map((o) => o.trim());
      if (cleanOpts.some((o) => !o)) {
        setFormError(`Question ${i + 1} cannot have blank options.`);
        return;
      }
      if (new Set(cleanOpts.map((o) => o.toLowerCase())).size !== cleanOpts.length) {
        setFormError(`Question ${i + 1} options must be distinct.`);
        return;
      }
      const pts = Number(q.points);
      if (!Number.isFinite(pts) || pts <= 0) {
        setFormError(`Question ${i + 1} points must be greater than 0.`);
        return;
      }
      cleanQuestions.push({
        questionText: q.questionText.trim(),
        options: cleanOpts,
        correctOptionIndex: Number(q.correctOptionIndex),
        points: Math.round(pts),
        explanation: q.explanation.trim(),
      });
    }

    setIsSaving(true);
    setActionError(null);
    setActionMessage(null);

    try {
      if (editingQuiz) {
        const response = await api.patch(`/quizzes/${editingQuiz.id}`, {
          title: title.trim(),
          description: description.trim(),
          durationPerQuestion: parsedDuration,
          questions: cleanQuestions,
        });
        const updated = response.data?.quiz;
        if (updated) {
          setQuizzes((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
        }
        setActionMessage('Draft quiz updated.');
      } else {
        const response = await api.post('/quizzes', {
          eventId,
          title: title.trim(),
          description: description.trim(),
          durationPerQuestion: parsedDuration,
          questions: cleanQuestions,
        });
        const created = response.data?.quiz;
        if (created) {
          setQuizzes((prev) => [created, ...prev]);
        }
        setActionMessage('Quiz created as draft.');
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(extractApiError(err, 'Unable to save quiz.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleStartQuiz = async (quizId) => {
    setBusyQuizId(quizId);
    setActionError(null);
    setActionMessage(null);
    try {
      const response = await api.patch(`/quizzes/${quizId}/start`);
      const updated = response.data?.quiz;
      if (updated) {
        setQuizzes((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
        setTimerByQuiz((prev) => ({
          ...prev,
          [updated.id]: updated.durationPerQuestion,
        }));
      }
      setActionMessage('Quiz started. Question 1 is live.');
    } catch (err) {
      setActionError(extractApiError(err, 'Unable to start quiz.'));
    } finally {
      setBusyQuizId(null);
    }
  };

  const handleNextOrReveal = async (quizId, closeCurrentOnly = false) => {
    setBusyQuizId(quizId);
    setActionError(null);
    setActionMessage(null);
    try {
      const response = await api.patch(`/quizzes/${quizId}/next-question`, {
        closeCurrentOnly,
      });
      const updated = response.data?.quiz;
      if (updated) {
        setQuizzes((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
        setTimerByQuiz((prev) => ({
          ...prev,
          [updated.id]:
            updated.questionStatus === 'open' ? updated.durationPerQuestion : 0,
        }));
      }
      setActionMessage(response.data?.message || 'Quiz progressed.');
    } catch (err) {
      setActionError(extractApiError(err, 'Unable to advance quiz.'));
    } finally {
      setBusyQuizId(null);
    }
  };

  const handleFinishQuiz = async (quizId) => {
    setBusyQuizId(quizId);
    setActionError(null);
    setActionMessage(null);
    try {
      const response = await api.patch(`/quizzes/${quizId}/finish`);
      const updated = response.data?.quiz;
      if (updated) {
        setQuizzes((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
      }
      setActionMessage('Quiz completed and final leaderboard published.');
    } catch (err) {
      setActionError(extractApiError(err, 'Unable to finish quiz.'));
    } finally {
      setBusyQuizId(null);
    }
  };

  const handleDeleteQuiz = async (quizId) => {
    setBusyQuizId(quizId);
    setActionError(null);
    setActionMessage(null);
    try {
      await api.delete(`/quizzes/${quizId}`);
      setQuizzes((prev) => prev.filter((q) => q.id !== quizId));
      setConfirmDeleteId(null);
      setActionMessage('Draft quiz deleted.');
    } catch (err) {
      setActionError(extractApiError(err, 'Unable to delete quiz.'));
    } finally {
      setBusyQuizId(null);
    }
  };

  return (
    <GlassCard padding="lg" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Live Quizzes &amp; Leaderboard
          </h2>
          <p className="text-xs text-slate-500">
            Build timed quizzes with auto-scoring, advance questions live, and track rankings in real time.
          </p>
        </div>

        {!readOnly ? (
          <GradientButton type="button" onClick={openCreateModal}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create Quiz</span>
          </GradientButton>
        ) : null}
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
        <div className="py-10 text-center space-y-2">
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-violet-600" aria-hidden="true" />
          <p className="text-xs text-slate-500">Loading event quizzes...</p>
        </div>
      ) : loadError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-4 text-xs text-rose-800 flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button type="button" onClick={fetchQuizzes} className="font-semibold underline">
            Retry
          </button>
        </div>
      ) : quizzes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300/80 bg-slate-50/50 p-8 text-center space-y-3">
          <Trophy className="mx-auto h-8 w-8 text-violet-500" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-display text-sm font-semibold text-slate-900">
              No quizzes created for this event yet
            </p>
            <p className="text-xs text-slate-500">
              Create a timed trivia quiz with custom points and automatic leaderboard ranking.
            </p>
          </div>
          {!readOnly ? (
            <GradientButton type="button" variant="secondary" onClick={openCreateModal}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create First Quiz</span>
            </GradientButton>
          ) : null}
        </div>
      ) : (
        <div className="space-y-5">
          {quizzes.map((quiz) => {
            const isBusy = busyQuizId === quiz.id;
            const currentQ =
              quiz.currentQuestionIndex >= 0 && quiz.currentQuestionIndex < quiz.questions.length
                ? quiz.questions[quiz.currentQuestionIndex]
                : null;
            const hasMoreQuestions = quiz.currentQuestionIndex + 1 < quiz.questions.length;
            const remaining = timerByQuiz[quiz.id] ?? 0;

            return (
              <div
                key={quiz.id}
                className={`rounded-2xl border p-5 space-y-4 transition-colors ${
                  quiz.status === 'active'
                    ? 'border-violet-300 bg-violet-50/40'
                    : 'border-slate-200/80 bg-white/75'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`font-semibold uppercase tracking-wide ${
                          quiz.status === 'active'
                            ? 'text-emerald-700'
                            : quiz.status === 'completed'
                              ? 'text-slate-500'
                              : 'text-amber-700'
                        }`}
                      >
                        {quiz.status}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {quiz.questions.length} {quiz.questions.length === 1 ? 'question' : 'questions'}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {quiz.durationPerQuestion}s / question
                      </span>
                    </div>
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      {quiz.title}
                    </h3>
                    {quiz.description ? (
                      <p className="text-xs text-slate-600">{quiz.description}</p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {quiz.status === 'draft' && !readOnly ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openEditModal(quiz)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:border-violet-300 hover:text-violet-700"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy || hasActiveQuiz || !canStartQuiz}
                          title={
                            hasActiveQuiz
                              ? 'Finish the active quiz first'
                              : !canStartQuiz
                                ? 'Event must be active and not completed/cancelled'
                                : 'Start quiz live'
                          }
                          onClick={() => handleStartQuiz(quiz.id)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg pulse-gradient-bg px-3 py-1 text-xs font-semibold text-white shadow-xs hover:opacity-95 disabled:opacity-45"
                        >
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Start Quiz</span>
                        </button>

                        {confirmDeleteId === quiz.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeleteQuiz(quiz.id)}
                              className="inline-flex min-h-[34px] items-center rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-xs font-medium text-slate-500 hover:text-slate-800"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(quiz.id)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        )}
                      </>
                    ) : null}

                    {quiz.status === 'active' ? (
                      <>
                        {quiz.questionStatus === 'open' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleNextOrReveal(quiz.id, true)}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Reveal Answer</span>
                          </button>
                        ) : null}

                        {hasMoreQuestions ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleNextOrReveal(quiz.id, false)}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg pulse-gradient-bg px-3 py-1 text-xs font-semibold text-white shadow-xs hover:opacity-95 disabled:opacity-50"
                          >
                            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Next Question</span>
                          </button>
                        ) : null}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleFinishQuiz(quiz.id)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                        >
                          <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Finish Quiz</span>
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>

                {quiz.status === 'active' && currentQ ? (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-violet-200 bg-white p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                        <span className="font-semibold text-violet-700">
                          Question {quiz.currentQuestionIndex + 1} of {quiz.questions.length} ·{' '}
                          <span className="capitalize">{quiz.questionStatus}</span>
                        </span>

                        <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                          <span className="inline-flex items-center gap-1 text-slate-700">
                            <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                            <span>
                              {quiz.progress?.answeredCurrentCount || 0} answered ({quiz.progress?.totalParticipantsAttempted || 0} joined quiz)
                            </span>
                          </span>

                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              quiz.questionStatus === 'open' && remaining <= 5
                                ? 'text-rose-600'
                                : 'text-slate-900'
                            }`}
                          >
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {quiz.questionStatus === 'open' ? `${remaining}s left` : 'Closed'}
                            </span>
                          </span>
                        </div>
                      </div>

                      <p className="font-display text-base font-semibold text-slate-900">
                        {currentQ.questionText}
                      </p>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {currentQ.options.map((opt, oIdx) => {
                          const isCorrect = oIdx === currentQ.correctOptionIndex;
                          return (
                            <div
                              key={`${quiz.id}-curr-${oIdx}`}
                              className={`rounded-xl border px-3 py-2 text-xs flex items-center justify-between gap-2 ${
                                isCorrect
                                  ? 'border-emerald-300 bg-emerald-50/70 font-semibold text-emerald-900'
                                  : 'border-slate-200/80 bg-slate-50/70 text-slate-700'
                              }`}
                            >
                              <span>{opt}</span>
                              {isCorrect ? (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <QuizLeaderboardCard
                      leaderboard={quiz.leaderboard || []}
                      title="Live Quiz Leaderboard"
                    />
                  </div>
                ) : quiz.status === 'completed' ? (
                  <QuizLeaderboardCard
                    leaderboard={quiz.leaderboard || []}
                    title="Final Quiz Leaderboard"
                  />
                ) : (
                  <div className="space-y-2">
                    {quiz.questions.map((q, qIdx) => (
                      <div
                        key={`${quiz.id}-draft-q-${qIdx}`}
                        className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
                      >
                        <span className="font-medium text-slate-800">
                          <span className="font-mono text-slate-400 mr-2">Q{qIdx + 1}.</span>
                          {q.questionText}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500">
                          {q.options.length} options · {q.points} pts
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Quiz Modal */}
      {modalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quiz-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs"
            onClick={() => setModalOpen(false)}
            aria-hidden="true"
          />

          <GlassCard
            padding="lg"
            className="relative z-10 w-full max-w-2xl bg-white max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
              <div>
                <h3 id="quiz-modal-title" className="font-display text-lg font-semibold text-slate-900">
                  {editingQuiz ? 'Edit Draft Quiz' : 'Create Live Quiz'}
                </h3>
                <p className="text-xs text-slate-500">
                  Add questions with 2–6 options, correct answer, points, and server timer duration.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close quiz dialog"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveQuiz} noValidate className="mt-4 space-y-5">
              {formError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/90 p-3 text-xs font-medium text-rose-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <FormField
                    id="quiz-title-input"
                    label="Quiz title"
                    placeholder="e.g. Keynote Trivia Challenge"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>
                <FormField
                  id="quiz-duration-input"
                  label="Seconds / question"
                  type="number"
                  min={5}
                  max={300}
                  value={durationPerQuestion}
                  onChange={(e) => setDurationPerQuestion(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="quiz-desc-input" className="block text-sm font-medium text-slate-800">
                  Description (optional)
                </label>
                <textarea
                  id="quiz-desc-input"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short instructions for participants..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                />
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-display text-sm font-semibold text-slate-900">
                    Questions ({questions.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => setQuestions((prev) => [...prev, createBlankQuestion()])}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:text-violet-900"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Question</span>
                  </button>
                </div>

                {questions.map((q, qIdx) => (
                  <div
                    key={`builder-q-${qIdx}`}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-violet-700">
                        Question {qIdx + 1}
                      </span>
                      <div className="flex items-center gap-3">
                        <label className="flex items-center gap-1.5 text-xs text-slate-700">
                          <span>Points:</span>
                          <input
                            type="number"
                            min={1}
                            max={10000}
                            value={q.points}
                            onChange={(e) =>
                              updateQuestionField(qIdx, { points: e.target.value })
                            }
                            className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-900 focus:border-violet-500 focus:outline-none"
                          />
                        </label>
                        {questions.length > 1 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setQuestions((prev) => prev.filter((_, idx) => idx !== qIdx))
                            }
                            className="text-xs font-medium text-rose-600 hover:text-rose-800"
                          >
                            Remove
                          </button>
                        ) : null}
                      </div>
                    </div>

                    <input
                      type="text"
                      value={q.questionText}
                      onChange={(e) =>
                        updateQuestionField(qIdx, { questionText: e.target.value })
                      }
                      placeholder="Enter question text"
                      aria-label={`Question ${qIdx + 1} text`}
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-violet-500 focus:outline-none"
                    />

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-600">
                        <span>Options (select the correct answer radio)</span>
                        {q.options.length < 6 ? (
                          <button
                            type="button"
                            onClick={() => addQuestionOption(qIdx)}
                            className="font-semibold text-violet-700 hover:text-violet-900"
                          >
                            + Add Option
                          </button>
                        ) : null}
                      </div>

                      {q.options.map((optVal, optIdx) => (
                        <div key={`builder-q-${qIdx}-opt-${optIdx}`} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name={`correct-${qIdx}`}
                            checked={q.correctOptionIndex === optIdx}
                            onChange={() =>
                              updateQuestionField(qIdx, { correctOptionIndex: optIdx })
                            }
                            aria-label={`Mark option ${optIdx + 1} as correct`}
                            className="h-4 w-4 text-emerald-600 focus:ring-emerald-500"
                          />
                          <input
                            type="text"
                            value={optVal}
                            onChange={(e) =>
                              updateQuestionOption(qIdx, optIdx, e.target.value)
                            }
                            placeholder={`Option ${optIdx + 1}`}
                            className="flex-1 min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-violet-500 focus:outline-none"
                          />
                          {q.options.length > 2 ? (
                            <button
                              type="button"
                              onClick={() => removeQuestionOption(qIdx, optIdx)}
                              aria-label="Remove option"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      ))}
                    </div>

                    <input
                      type="text"
                      value={q.explanation}
                      onChange={(e) =>
                        updateQuestionField(qIdx, { explanation: e.target.value })
                      }
                      placeholder="Optional explanation revealed after question closes"
                      className="w-full min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none"
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <GradientButton
                  type="button"
                  variant="secondary"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </GradientButton>
                <GradientButton type="submit" disabled={isSaving}>
                  {isSaving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>{editingQuiz ? 'Save Changes' : 'Create Quiz'}</span>
                  )}
                </GradientButton>
              </div>
            </form>
          </GlassCard>
        </div>
      ) : null}
    </GlassCard>
  );
}
