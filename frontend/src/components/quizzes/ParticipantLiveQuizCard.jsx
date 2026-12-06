import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  Radio,
  Send,
  Trophy,
  XCircle,
} from 'lucide-react';
import api, { extractApiError } from '../../api/axios';
import { useEventSocket } from '../../hooks/useEventSocket';
import { GlassCard } from '../common/GlassCard';
import { GradientButton } from '../common/GradientButton';
import { QuizLeaderboardCard } from './QuizLeaderboardCard';

export function ParticipantLiveQuizCard({ eventId, eventTitle }) {
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [recentCompletedQuiz, setRecentCompletedQuiz] = useState(null);
  const [myAttempt, setMyAttempt] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [submitError, setSubmitError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchActiveQuiz = useCallback(async () => {
    if (!eventId) {
      setActiveQuiz(null);
      setRecentCompletedQuiz(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);
    setSubmitError(null);

    try {
      const response = await api.get(`/quizzes/event/${eventId}/active`);
      const loadedQuiz = response.data?.quiz || null;
      const loadedAttempt = response.data?.myAttempt || null;

      setActiveQuiz(loadedQuiz);
      setMyAttempt(loadedAttempt);
      setLeaderboard(response.data?.leaderboard || []);
      setRecentCompletedQuiz(response.data?.recentCompletedQuiz || null);
      setRemainingSeconds(loadedQuiz?.remainingSeconds || 0);
      setSelectedOption(
        loadedAttempt?.currentAnswer
          ? loadedAttempt.currentAnswer.selectedOptionIndex
          : null,
      );
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to load live quiz for this event.'));
      setActiveQuiz(null);
    } finally {
      setIsLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    fetchActiveQuiz();
  }, [fetchActiveQuiz]);

  const { isConnected } = useEventSocket(eventId, {
    onReconnected: () => {
      fetchActiveQuiz();
    },
    onQuizStarted: (payload) => {
      if (!payload?.quiz) return;
      setActiveQuiz(payload.quiz);
      setRecentCompletedQuiz(null);
      setMyAttempt({
        totalScore: 0,
        correctAnswers: 0,
        wrongAnswers: 0,
        answeredCount: 0,
        currentAnswer: null,
        answers: [],
      });
      setLeaderboard([]);
      setSelectedOption(null);
      setSubmitError(null);
      setRemainingSeconds(payload.quiz.remainingSeconds ?? payload.quiz.durationPerQuestion ?? 0);
    },
    onQuizQuestion: (payload) => {
      if (!payload?.quiz) return;
      setActiveQuiz(payload.quiz);
      setSelectedOption(null);
      setSubmitError(null);
      setRemainingSeconds(payload.remainingSeconds ?? payload.quiz.durationPerQuestion ?? 0);
      setMyAttempt((prev) =>
        prev
          ? { ...prev, currentAnswer: null }
          : {
              totalScore: 0,
              correctAnswers: 0,
              wrongAnswers: 0,
              answeredCount: 0,
              currentAnswer: null,
              answers: [],
            },
      );
    },
    onQuizTimer: (payload) => {
      if (!payload?.quizId) return;
      setActiveQuiz((prev) => {
        if (!prev || prev.id !== payload.quizId) return prev;
        if (payload.questionIndex !== prev.currentQuestionIndex) return prev;
        return prev;
      });
      setRemainingSeconds(payload.remainingSeconds ?? 0);
    },
    onQuizQuestionEnded: (payload) => {
      if (!payload?.quizId) return;
      setRemainingSeconds(0);
      setActiveQuiz((prev) => {
        if (!prev || prev.id !== payload.quizId) return prev;
        return {
          ...prev,
          questionStatus: 'closed',
          currentQuestion: prev.currentQuestion
            ? {
                ...prev.currentQuestion,
                correctOptionIndex: payload.correctOptionIndex,
                explanation: payload.explanation || '',
              }
            : null,
        };
      });
      if (payload.leaderboard) {
        setLeaderboard(payload.leaderboard);
      }
    },
    onQuizScoreUpdated: (payload) => {
      if (!payload?.quizId) return;
      setMyAttempt((prev) => {
        const base = prev || { answers: [] };
        return {
          ...base,
          totalScore: payload.totalScore ?? base.totalScore ?? 0,
          correctAnswers: payload.correctAnswers ?? base.correctAnswers ?? 0,
          wrongAnswers: payload.wrongAnswers ?? base.wrongAnswers ?? 0,
          currentAnswer: payload.lastAnswer
            ? {
                ...(base.currentAnswer || {}),
                ...payload.lastAnswer,
                isRevealed: true,
              }
            : base.currentAnswer,
        };
      });
    },
    onLeaderboardUpdated: (payload) => {
      if (!payload?.leaderboard) return;
      setLeaderboard(payload.leaderboard);
      setRecentCompletedQuiz((prev) =>
        prev && prev.id === payload.quizId
          ? { ...prev, leaderboard: payload.leaderboard }
          : prev,
      );
    },
    onQuizCompleted: (payload) => {
      if (!payload?.quiz) return;
      setActiveQuiz(null);
      setRemainingSeconds(0);
      setLeaderboard(payload.leaderboard || []);
      setMyAttempt((currentAttempt) => {
        setRecentCompletedQuiz({
          ...payload.quiz,
          leaderboard: payload.leaderboard || [],
          myAttempt: currentAttempt,
        });
        return currentAttempt;
      });
    },
  });

  const handleSubmitAnswer = async (e) => {
    e.preventDefault();
    if (!activeQuiz || selectedOption === null) return;

    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const response = await api.post(`/quizzes/${activeQuiz.id}/answer`, {
        questionIndex: activeQuiz.currentQuestionIndex,
        selectedOptionIndex: selectedOption,
      });

      setMyAttempt((prev) => ({
        totalScore: prev?.totalScore ?? 0,
        correctAnswers: prev?.correctAnswers ?? 0,
        wrongAnswers: prev?.wrongAnswers ?? 0,
        answeredCount: (prev?.answeredCount ?? 0) + 1,
        answers: prev?.answers ?? [],
        currentAnswer: {
          questionIndex: response.data?.questionIndex ?? activeQuiz.currentQuestionIndex,
          selectedOptionIndex: response.data?.selectedOptionIndex ?? selectedOption,
          answeredAt: response.data?.answeredAt,
          isRevealed: false,
        },
      }));
    } catch (err) {
      const message = extractApiError(err, 'Unable to submit answer.');
      setSubmitError(message);
      if (err?.response?.status === 409 || err?.response?.status === 400) {
        fetchActiveQuiz();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!eventId) {
    return null;
  }

  const currentQuestion = activeQuiz?.currentQuestion || null;
  const currentAnswer = myAttempt?.currentAnswer || null;
  const isQuestionOpen =
    activeQuiz?.status === 'active' &&
    activeQuiz?.questionStatus === 'open' &&
    remainingSeconds > 0;
  const isRevealed =
    activeQuiz?.questionStatus === 'closed' &&
    typeof currentQuestion?.correctOptionIndex === 'number';
  const timerPercent =
    activeQuiz?.durationPerQuestion > 0
      ? Math.min(100, Math.max(0, (remainingSeconds / activeQuiz.durationPerQuestion) * 100))
      : 0;

  return (
    <GlassCard padding="lg" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-3.5">
        <div>
          <p className="text-xs font-semibold text-violet-700">
            Live Quiz{eventTitle ? ` · ${eventTitle}` : ''}
          </p>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Interactive Quiz &amp; Leaderboard
          </h2>
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <Radio
            className={`h-3.5 w-3.5 ${isConnected ? 'text-emerald-600' : 'text-slate-400'}`}
            aria-hidden="true"
          />
          <span>{isConnected ? 'Live sync connected' : 'Syncing room'}</span>
        </span>
      </div>

      {isLoading ? (
        <div className="py-10 text-center space-y-2">
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-violet-600" aria-hidden="true" />
          <p className="text-xs text-slate-500">Checking live quiz status...</p>
        </div>
      ) : loadError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50/90 p-4 text-xs text-rose-800 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span>{loadError}</span>
          </span>
          <button type="button" onClick={fetchActiveQuiz} className="font-semibold underline">
            Retry
          </button>
        </div>
      ) : activeQuiz && currentQuestion ? (
        <div className="space-y-5">
          {/* Header Stats & Timer */}
          <div className="rounded-2xl border border-violet-200 bg-violet-50/45 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-violet-700">
                  {activeQuiz.title} · Question {activeQuiz.currentQuestionIndex + 1} of{' '}
                  {activeQuiz.totalQuestions}
                </p>
                <p className="font-mono text-xs tabular-nums text-slate-600 mt-0.5">
                  Worth {currentQuestion.points} pts · Your score:{' '}
                  <span className="font-bold text-slate-900">
                    {myAttempt?.totalScore || 0} pts
                  </span>
                </p>
              </div>

              <div
                className={`inline-flex items-center gap-1.5 font-mono text-sm font-bold tabular-nums ${
                  activeQuiz.questionStatus === 'open' && remainingSeconds <= 5
                    ? 'text-rose-600'
                    : 'text-slate-900'
                }`}
              >
                <Clock className="h-4 w-4" aria-hidden="true" />
                <span>
                  {activeQuiz.questionStatus === 'open' ? `${remainingSeconds}s` : 'Time Up'}
                </span>
              </div>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-white/80">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  remainingSeconds <= 5 && activeQuiz.questionStatus === 'open'
                    ? 'bg-rose-500'
                    : 'pulse-gradient-bg'
                }`}
                style={{ width: `${activeQuiz.questionStatus === 'open' ? timerPercent : 0}%` }}
              />
            </div>
          </div>

          <h3 className="font-display text-lg font-semibold text-slate-900">
            {currentQuestion.questionText}
          </h3>

          {/* Question Options */}
          {!currentAnswer && isQuestionOpen ? (
            <form onSubmit={handleSubmitAnswer} className="space-y-4">
              <div className="space-y-2.5">
                {currentQuestion.options.map((optionText, idx) => {
                  const checked = selectedOption === idx;
                  return (
                    <label
                      key={`${activeQuiz.id}-q-${currentQuestion.index}-opt-${idx}`}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 text-sm transition-colors ${
                        checked
                          ? 'border-violet-500 bg-violet-50/75 text-slate-900'
                          : 'border-slate-200 bg-white hover:border-violet-300 text-slate-700'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`quiz-q-${activeQuiz.id}-${currentQuestion.index}`}
                        checked={checked}
                        onChange={() => {
                          setSelectedOption(idx);
                          setSubmitError(null);
                        }}
                        className="h-4 w-4 border-slate-300 text-violet-600 focus:ring-violet-500"
                      />
                      <span className="font-medium">{optionText}</span>
                    </label>
                  );
                })}
              </div>

              {submitError ? (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50/90 p-3 text-xs font-medium text-rose-800"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                  <span>{submitError}</span>
                </div>
              ) : null}

              <GradientButton
                type="submit"
                disabled={isSubmitting || selectedOption === null}
                className="w-full sm:w-auto min-h-[44px]"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Locking Answer...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>Submit Answer</span>
                  </>
                )}
              </GradientButton>
            </form>
          ) : (
            <div className="space-y-4">
              {!isRevealed ? (
                <div className="flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50/70 p-3.5 text-xs font-medium text-violet-900">
                  <Lock className="h-4 w-4 shrink-0 text-violet-600" aria-hidden="true" />
                  <span>
                    {currentAnswer
                      ? 'Your answer is locked in. The correct answer and points will be revealed when this question closes.'
                      : 'Time has expired for this question. Waiting for the answer reveal...'}
                  </span>
                </div>
              ) : (
                <div className="space-y-3">
                  {currentQuestion.options.map((optionText, idx) => {
                    const isCorrectOption = idx === currentQuestion.correctOptionIndex;
                    const isMyChoice = currentAnswer?.selectedOptionIndex === idx;

                    return (
                      <div
                        key={`${activeQuiz.id}-rev-${idx}`}
                        className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 text-sm ${
                          isCorrectOption
                            ? 'border-emerald-300 bg-emerald-50/80 font-semibold text-emerald-950'
                            : isMyChoice
                              ? 'border-rose-300 bg-rose-50/80 text-rose-900'
                              : 'border-slate-200 bg-white/70 text-slate-600'
                        }`}
                      >
                        <span>{optionText}</span>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold shrink-0">
                          {isCorrectOption ? (
                            <>
                              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                              <span>Correct{isMyChoice ? ' (+pts)' : ''}</span>
                            </>
                          ) : isMyChoice ? (
                            <>
                              <XCircle className="h-4 w-4 text-rose-600" aria-hidden="true" />
                              <span>Your answer</span>
                            </>
                          ) : null}
                        </span>
                      </div>
                    );
                  })}

                  {currentQuestion.explanation ? (
                    <p className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs text-slate-700">
                      <span className="font-semibold text-slate-900">Explanation:</span>{' '}
                      {currentQuestion.explanation}
                    </p>
                  ) : null}
                </div>
              )}
            </div>
          )}

          <QuizLeaderboardCard leaderboard={leaderboard} title="Live Standings" />
        </div>
      ) : (
        <div className="space-y-5">
          <div className="rounded-2xl border border-dashed border-slate-300/80 bg-slate-50/60 p-7 text-center space-y-2">
            <Trophy className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
            <p className="font-display text-sm font-semibold text-slate-900">
              {recentCompletedQuiz
                ? `Quiz Completed: ${recentCompletedQuiz.title}`
                : 'Waiting for organizer to start a live quiz'}
            </p>
            <p className="mx-auto max-w-md text-xs text-slate-500">
              {recentCompletedQuiz
                ? 'Final scores and rankings are shown below. Any new quiz launched will start here automatically.'
                : 'Stay on this screen—as soon as the organizer starts a quiz, questions and countdowns will appear live.'}
            </p>
          </div>

          {recentCompletedQuiz ? (
            <div className="space-y-4">
              {recentCompletedQuiz.myAttempt ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-3.5">
                    <p className="text-xs text-slate-600">Your Final Score</p>
                    <p className="mt-1 font-display text-xl font-bold tabular-nums text-violet-700">
                      {recentCompletedQuiz.myAttempt.totalScore} pts
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                    <p className="text-xs text-slate-600">Correct Answers</p>
                    <p className="mt-1 font-display text-xl font-bold tabular-nums text-emerald-700">
                      {recentCompletedQuiz.myAttempt.correctAnswers}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                    <p className="text-xs text-slate-600">Wrong Answers</p>
                    <p className="mt-1 font-display text-xl font-bold tabular-nums text-slate-700">
                      {recentCompletedQuiz.myAttempt.wrongAnswers}
                    </p>
                  </div>
                </div>
              ) : null}

              <QuizLeaderboardCard
                leaderboard={recentCompletedQuiz.leaderboard || leaderboard}
                title="Final Quiz Leaderboard"
              />
            </div>
          ) : null}
        </div>
      )}
    </GlassCard>
  );
}
