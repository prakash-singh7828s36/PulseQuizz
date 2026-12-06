import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  HelpCircle,
  LayoutDashboard,
  Loader2,
  MapPin,
  MessageSquare,
  Pin,
  PinOff,
  Play,
  Radio,
  RefreshCw,
  Send,
  SkipForward,
  Sparkles,
  Square,
  ThumbsUp,
  Users,
  X,
} from 'lucide-react';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { GlassCard } from '../components/common/GlassCard';
import { GradientButton } from '../components/common/GradientButton';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { LiveNotifications } from '../components/common/LiveNotifications';
import { PollResultsBars } from '../components/polls/PollResultsBars';
import { QuizLeaderboardCard } from '../components/quizzes/QuizLeaderboardCard';
import api, { extractApiError } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useLiveEventDashboard } from '../hooks/useLiveEventDashboard';
import { useLiveNotifications } from '../hooks/useLiveNotifications';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { formatEventDateRange } from '../utils/dateFormat';

const STATUS_BADGE_MAP = {
  live: { label: 'Live', classes: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  upcoming: { label: 'Upcoming', classes: 'border-indigo-200 bg-indigo-50 text-indigo-700' },
  draft: { label: 'Draft', classes: 'border-amber-200 bg-amber-50 text-amber-700' },
  completed: { label: 'Ended', classes: 'border-slate-200 bg-slate-100 text-slate-700' },
  cancelled: { label: 'Cancelled', classes: 'border-rose-200 bg-rose-50 text-rose-700' },
};

function formatActivityTime(ts) {
  if (!ts) return '';
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function OrganizerLiveControlPage() {
  useDocumentTitle('Live Event Control Center');

  const { eventId } = useParams();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const backRoute = isAdmin ? '/admin' : `/organizer/events/${eventId}`;

  const {
    event,
    stats,
    polls,
    activePoll,
    quizzes,
    activeQuiz,
    qaQuestions,
    qaCounts,
    recentActivity,
    timerSeconds,
    isConnected,
    isLoading,
    loadError,
    refetch,
  } = useLiveEventDashboard(eventId);

  const { notifications, dismissNotification } = useLiveNotifications(eventId);

  const [analytics, setAnalytics] = useState(null);
  const [qaFilter, setQaFilter] = useState('pending');
  const [answeringId, setAnsweringId] = useState(null);
  const [answerDraft, setAnswerDraft] = useState('');

  const [busyKey, setBusyKey] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [actionNotice, setActionNotice] = useState(null);
  const [confirmState, setConfirmState] = useState(null);

  const fetchAnalytics = useCallback(async () => {
    if (!eventId) return;
    try {
      const response = await api.get(`/events/${eventId}/analytics`);
      setAnalytics(response.data?.analytics || null);
    } catch {
      // Analytics card gracefully stays hidden/optional if unauthorized or reloading
    }
  }, [eventId]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const navItems = useMemo(
    () =>
      isAdmin
        ? [
            { id: 'admin', label: 'Admin Dashboard', icon: <LayoutDashboard className="h-4 w-4" />, to: '/admin' },
            { id: 'live', label: 'Live Control Center', icon: <Activity className="h-4 w-4" /> },
            { id: 'analytics', label: 'Analytics & Reports', icon: <BarChart3 className="h-4 w-4" />, to: `/organizer/events/${eventId}/analytics` },
          ]
        : [
            { id: 'dashboard', label: 'Organizer Dashboard', icon: <LayoutDashboard className="h-4 w-4" />, to: '/organizer' },
            { id: 'details', label: 'Event Details & QR', icon: <ExternalLink className="h-4 w-4" />, to: `/organizer/events/${eventId}` },
            { id: 'live', label: 'Live Control Center', icon: <Activity className="h-4 w-4" /> },
            { id: 'analytics', label: 'Analytics & Reports', icon: <BarChart3 className="h-4 w-4" />, to: `/organizer/events/${eventId}/analytics` },
          ],
    [eventId, isAdmin],
  );

  const draftPolls = useMemo(() => polls.filter((p) => p.status === 'draft'), [polls]);
  const draftQuizzes = useMemo(() => quizzes.filter((q) => q.status === 'draft'), [quizzes]);

  const filteredQaQuestions = useMemo(() => {
    if (qaFilter === 'all') return qaQuestions;
    return qaQuestions.filter((q) => q.status === qaFilter);
  }, [qaFilter, qaQuestions]);

  const runAction = async (key, fn, successMessage) => {
    setBusyKey(key);
    setActionError(null);
    setActionNotice(null);
    try {
      await fn();
      if (successMessage) setActionNotice(successMessage);
      await Promise.all([refetch(), fetchAnalytics()]);
    } catch (err) {
      setActionError(extractApiError(err, 'Unable to complete action.'));
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmExecute = async () => {
    if (!confirmState) return;
    const { actionKey, requestFn, successMessage } = confirmState;
    await runAction(actionKey, requestFn, successMessage);
    setConfirmState(null);
  };

  const statusMeta = STATUS_BADGE_MAP[event?.status] || STATUS_BADGE_MAP.upcoming;
  const canGoLive = Boolean(
    event?.isActive && (event?.status === 'draft' || event?.status === 'upcoming'),
  );
  const canEndEvent = Boolean(event?.status === 'live' || event?.status === 'upcoming');
  const canLaunchInteractions = Boolean(
    event?.isActive && (event?.status === 'live' || event?.status === 'upcoming'),
  );

  const activeQuizQuestion =
    activeQuiz && activeQuiz.currentQuestionIndex >= 0
      ? activeQuiz.questions?.[activeQuiz.currentQuestionIndex] || null
      : null;
  const hasMoreQuizQuestions =
    activeQuiz &&
    activeQuiz.currentQuestionIndex + 1 < (activeQuiz.questions?.length || 0);

  return (
    <DashboardLayout
      roleLabel={isAdmin ? 'Admin' : 'Organizer'}
      pageTitle={event?.title ? `${event.title} · Live Control` : 'Live Control Center'}
      breadcrumb="Real-Time Event Control Center"
      navItems={navItems}
      activeNavId="live"
      onSelectNav={() => {}}
      headerAction={
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={backRoute}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isAdmin ? 'Admin' : 'Details & QR'}</span>
          </Link>
        </div>
      }
    >
      {isLoading && !event ? (
        <GlassCard padding="lg" className="py-16 text-center space-y-3">
          <Loader2 className="mx-auto h-6 w-6 animate-spin text-violet-600" aria-hidden="true" />
          <p className="text-sm text-slate-600">Loading live control center...</p>
        </GlassCard>
      ) : loadError && !event ? (
        <GlassCard padding="lg" className="space-y-4">
          <div className="flex items-center gap-2 text-rose-700">
            <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <p className="text-sm font-semibold">{loadError}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <GradientButton type="button" onClick={refetch}>
              Retry
            </GradientButton>
            <GradientButton to={backRoute} variant="secondary">
              Back
            </GradientButton>
          </div>
        </GlassCard>
      ) : event ? (
        <div className="space-y-6">
          <LiveNotifications notifications={notifications} onDismiss={dismissNotification} />

          {actionError ? (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-xs font-medium text-rose-900"
            >
              <span className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                <span>{actionError}</span>
              </span>
              <button
                type="button"
                onClick={() => setActionError(null)}
                aria-label="Dismiss error"
                className="rounded p-1 text-rose-700 hover:bg-rose-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {actionNotice ? (
            <div
              role="status"
              className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-xs font-medium text-emerald-900"
            >
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{actionNotice}</span>
              </span>
              <button
                type="button"
                onClick={() => setActionNotice(null)}
                aria-label="Dismiss notice"
                className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {/* Event Lifecycle Header */}
          <GlassCard padding="lg">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-xs font-semibold text-violet-700">
                    {event.eventCode}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${statusMeta.classes}`}
                  >
                    <Radio className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{statusMeta.label}</span>
                  </span>
                  <span className="text-xs text-slate-500">
                    {isConnected ? 'Real-time sync connected' : 'Connecting real-time sync...'}
                  </span>
                </div>

                <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 truncate">
                  {event.title}
                </h2>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <span>{event.location}</span>
                  </span>
                  <span>{formatEventDateRange(event.startDate, event.endDate)}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    refetch();
                    fetchAnalytics();
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sync Now</span>
                </button>

                {canGoLive ? (
                  <GradientButton
                    type="button"
                    disabled={busyKey === 'go-live'}
                    onClick={() =>
                      runAction(
                        'go-live',
                        () => api.patch(`/events/${eventId}/go-live`),
                        'Event is now live for attendees.',
                      )
                    }
                  >
                    <Radio className="h-4 w-4" aria-hidden="true" />
                    <span>{busyKey === 'go-live' ? 'Starting...' : 'Go Live'}</span>
                  </GradientButton>
                ) : null}

                {canEndEvent ? (
                  <button
                    type="button"
                    disabled={busyKey === 'end-event'}
                    onClick={() =>
                      setConfirmState({
                        title: 'End Live Event?',
                        description:
                          'Ending this event will close any active poll or quiz, notify connected participants, and mark the event as completed.',
                        confirmLabel: 'End Event',
                        actionKey: 'end-event',
                        requestFn: () => api.patch(`/events/${eventId}/end`),
                        successMessage: 'Event ended and active sessions closed.',
                      })
                    }
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>End Event</span>
                  </button>
                ) : null}
              </div>
            </div>
          </GlassCard>

          {/* Real-Time Stats Grid */}
          <section
            aria-label="Live event metrics"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <GlassCard padding="sm">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">Connected Participants</p>
                <Users className="h-4 w-4 text-violet-600" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
                {stats.connectedParticipants}
              </p>
              <p className="mt-1 text-xs tabular-nums text-slate-500">
                {stats.totalRegisteredParticipants} total registered attendees
              </p>
            </GlassCard>

            <GlassCard padding="sm">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">Total Poll Votes</p>
                <BarChart3 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
                {stats.totalVotes}
              </p>
              <p className="mt-1 text-xs tabular-nums text-slate-500">
                Across {stats.totalPolls} {stats.totalPolls === 1 ? 'poll' : 'polls'}
              </p>
            </GlassCard>

            <GlassCard padding="sm">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">Quiz Participation</p>
                <HelpCircle className="h-4 w-4 text-fuchsia-600" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
                {stats.quizParticipation}
              </p>
              <p className="mt-1 text-xs tabular-nums text-slate-500">
                {stats.totalQuizzes} {stats.totalQuizzes === 1 ? 'quiz' : 'quizzes'} configured
              </p>
            </GlassCard>

            <GlassCard padding="sm">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">Pending Q&amp;A</p>
                <MessageSquare className="h-4 w-4 text-amber-600" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
                {stats.pendingQuestions}
              </p>
              <p className="mt-1 text-xs tabular-nums text-slate-500">
                {stats.approvedQuestions} approved · {stats.answeredQuestions} answered
              </p>
            </GlassCard>
          </section>

          {/* Poll & Quiz Quick Controls */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Active Poll Quick Control */}
            <GlassCard padding="lg" className="space-y-4">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 pb-3">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-violet-600" aria-hidden="true" />
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    Live Poll Control
                  </h3>
                </div>
                <Link
                  to={`/organizer/events/${eventId}`}
                  className="text-xs font-semibold text-violet-700 hover:underline whitespace-nowrap"
                >
                  Manage Polls
                </Link>
              </div>

              {activePoll ? (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                        Active Poll
                      </p>
                      <p className="mt-1 font-semibold text-sm text-slate-900">
                        {activePoll.question}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyKey === `close-poll-${activePoll.id}`}
                      onClick={() =>
                        setConfirmState({
                          title: 'Close Active Poll?',
                          description:
                            'Closing this poll stops new votes and reveals final results to participants.',
                          confirmLabel: 'Close Poll',
                          actionKey: `close-poll-${activePoll.id}`,
                          requestFn: () => api.patch(`/polls/${activePoll.id}/close`),
                          successMessage: 'Active poll closed.',
                        })
                      }
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      <Square className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Close Poll</span>
                    </button>
                  </div>

                  <PollResultsBars results={activePoll.results} />
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600">
                    No poll is currently active. Launch a draft poll below to start live voting.
                  </p>
                  {draftPolls.length > 0 ? (
                    <div className="space-y-2">
                      {draftPolls.map((poll) => (
                        <div
                          key={poll.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white/80 p-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-slate-900">
                              {poll.question}
                            </p>
                            <p className="text-xs text-slate-500">
                              {poll.options?.length || 0} options · Draft
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={
                              !canLaunchInteractions || busyKey === `activate-poll-${poll.id}`
                            }
                            onClick={() =>
                              runAction(
                                `activate-poll-${poll.id}`,
                                () => api.patch(`/polls/${poll.id}/activate`),
                                `Activated poll "${poll.question}".`,
                              )
                            }
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl pulse-gradient-bg px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap shrink-0 disabled:opacity-50"
                          >
                            <Play className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Activate</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs text-slate-500">
                      No draft polls ready. Open Event Details to create a new poll.
                    </p>
                  )}
                </div>
              )}
            </GlassCard>

            {/* Active Quiz Quick Control */}
            <GlassCard padding="lg" className="space-y-4">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 pb-3">
                <div className="flex items-center gap-2">
                  <HelpCircle className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    Live Quiz Control
                  </h3>
                </div>
                <Link
                  to={`/organizer/events/${eventId}`}
                  className="text-xs font-semibold text-violet-700 hover:underline whitespace-nowrap"
                >
                  Manage Quizzes
                </Link>
              </div>

              {activeQuiz ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
                        Active Quiz · Question {(activeQuiz.currentQuestionIndex || 0) + 1} of{' '}
                        {activeQuiz.questions?.length || 0}
                      </p>
                      <p className="mt-1 font-semibold text-sm text-slate-900">
                        {activeQuiz.title}
                      </p>
                      {activeQuizQuestion ? (
                        <p className="mt-1 text-xs text-slate-600">
                          {activeQuizQuestion.questionText}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 font-mono text-xs font-bold tabular-nums text-indigo-700">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{timerSeconds}s</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-xs">
                    <span className="font-mono tabular-nums text-slate-700">
                      {activeQuiz.progress?.answeredCurrentCount || 0} answered current ·{' '}
                      {activeQuiz.progress?.totalParticipantsAttempted || 0} attempted
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      {hasMoreQuizQuestions ? (
                        <button
                          type="button"
                          disabled={busyKey === `next-quiz-${activeQuiz.id}`}
                          onClick={() =>
                            runAction(
                              `next-quiz-${activeQuiz.id}`,
                              () => api.patch(`/quizzes/${activeQuiz.id}/next-question`),
                              'Advanced to next quiz question.',
                            )
                          }
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl pulse-gradient-bg px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Next Question</span>
                        </button>
                      ) : null}

                      <button
                        type="button"
                        disabled={busyKey === `finish-quiz-${activeQuiz.id}`}
                        onClick={() =>
                          setConfirmState({
                            title: 'Finish Active Quiz?',
                            description:
                              'Finishing the quiz locks remaining questions and publishes the final leaderboard to all attendees.',
                            confirmLabel: 'Finish Quiz',
                            actionKey: `finish-quiz-${activeQuiz.id}`,
                            requestFn: () => api.patch(`/quizzes/${activeQuiz.id}/finish`),
                            successMessage: 'Quiz finished and final leaderboard published.',
                          })
                        }
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Finish Quiz</span>
                      </button>
                    </div>
                  </div>

                  <QuizLeaderboardCard
                    leaderboard={(activeQuiz.leaderboard || []).slice(0, 5)}
                    title="Top Leaderboard"
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600">
                    No quiz is currently live. Start a draft quiz below to run timed questions.
                  </p>
                  {draftQuizzes.length > 0 ? (
                    <div className="space-y-2">
                      {draftQuizzes.map((quiz) => (
                        <div
                          key={quiz.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white/80 p-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-slate-900">
                              {quiz.title}
                            </p>
                            <p className="text-xs text-slate-500">
                              {quiz.questions?.length || 0} questions · {quiz.durationPerQuestion}s each
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={
                              !canLaunchInteractions || busyKey === `start-quiz-${quiz.id}`
                            }
                            onClick={() =>
                              runAction(
                                `start-quiz-${quiz.id}`,
                                () => api.patch(`/quizzes/${quiz.id}/start`),
                                `Started quiz "${quiz.title}".`,
                              )
                            }
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl pulse-gradient-bg px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap shrink-0 disabled:opacity-50"
                          >
                            <Play className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Start Quiz</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs text-slate-500">
                      No draft quizzes ready. Open Event Details to create a new quiz.
                    </p>
                  )}
                </div>
              )}
            </GlassCard>
          </div>

          {/* Q&A Quick Moderation + Recent Audience Activity & Analytics */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <GlassCard padding="lg" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-3">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-fuchsia-600" aria-hidden="true" />
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      Q&amp;A Moderation Queue
                    </h3>
                  </div>

                  <div
                    role="tablist"
                    aria-label="Filter Q&A moderation queue"
                    className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1"
                  >
                    {[
                      { id: 'pending', label: `Pending (${qaCounts.pending})` },
                      { id: 'approved', label: `Approved (${qaCounts.approved})` },
                      { id: 'answered', label: `Answered (${qaCounts.answered})` },
                      { id: 'all', label: `All (${qaCounts.total})` },
                    ].map((tab) => {
                      const active = qaFilter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setQaFilter(tab.id)}
                          className={`min-h-[30px] rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                            active
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {filteredQaQuestions.length === 0 ? (
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
                    No {qaFilter === 'all' ? '' : `${qaFilter} `}questions at the moment.
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                    {filteredQaQuestions.map((q) => (
                      <div
                        key={q.id}
                        className={`rounded-xl border p-3.5 space-y-2.5 ${
                          q.isPinned || q.isHighlighted
                            ? 'border-violet-300 bg-violet-50/50'
                            : 'border-slate-200/80 bg-white/85'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold capitalize text-slate-700">
                              {q.status}
                            </span>
                            {q.isPinned ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-violet-700">
                                <Pin className="h-3 w-3" aria-hidden="true" />
                                <span>Pinned</span>
                              </span>
                            ) : null}
                            {q.isHighlighted ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-fuchsia-700">
                                <Sparkles className="h-3 w-3" aria-hidden="true" />
                                <span>Highlighted</span>
                              </span>
                            ) : null}
                          </div>

                          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-600">
                            <ThumbsUp className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                            <span>{q.upvotesCount || 0}</span>
                          </span>
                        </div>

                        <p className="text-sm font-medium text-slate-900">{q.questionText}</p>

                        {q.answerText ? (
                          <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/70 p-2.5 text-xs text-emerald-900">
                            <span className="font-semibold">Answer: </span>
                            {q.answerText}
                          </div>
                        ) : null}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {q.status === 'pending' ? (
                            <>
                              <button
                                type="button"
                                disabled={busyKey === `qa-approve-${q.id}`}
                                onClick={() =>
                                  runAction(
                                    `qa-approve-${q.id}`,
                                    () => api.patch(`/qa/questions/${q.id}/approve`),
                                    'Question approved.',
                                  )
                                }
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap disabled:opacity-50"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                disabled={busyKey === `qa-reject-${q.id}`}
                                onClick={() =>
                                  setConfirmState({
                                    title: 'Reject Audience Question?',
                                    description:
                                      'Rejected questions remain hidden from the public audience Q&A feed.',
                                    confirmLabel: 'Reject Question',
                                    actionKey: `qa-reject-${q.id}`,
                                    requestFn: () => api.patch(`/qa/questions/${q.id}/reject`),
                                    successMessage: 'Question rejected.',
                                  })
                                }
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap disabled:opacity-50"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Reject</span>
                              </button>
                            </>
                          ) : null}

                          {q.status === 'approved' || q.status === 'answered' ? (
                            <>
                              <button
                                type="button"
                                disabled={busyKey === `qa-pin-${q.id}`}
                                onClick={() =>
                                  runAction(
                                    `qa-pin-${q.id}`,
                                    () => api.patch(`/qa/questions/${q.id}/pin`),
                                  )
                                }
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-violet-300 hover:text-violet-700 whitespace-nowrap disabled:opacity-50"
                              >
                                {q.isPinned ? (
                                  <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                <span>{q.isPinned ? 'Unpin' : 'Pin'}</span>
                              </button>

                              <button
                                type="button"
                                disabled={busyKey === `qa-hl-${q.id}`}
                                onClick={() =>
                                  runAction(
                                    `qa-hl-${q.id}`,
                                    () => api.patch(`/qa/questions/${q.id}/highlight`),
                                  )
                                }
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-fuchsia-300 hover:text-fuchsia-700 whitespace-nowrap disabled:opacity-50"
                              >
                                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{q.isHighlighted ? 'Unhighlight' : 'Highlight'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  if (answeringId === q.id) {
                                    setAnsweringId(null);
                                    setAnswerDraft('');
                                  } else {
                                    setAnsweringId(q.id);
                                    setAnswerDraft(q.answerText || '');
                                  }
                                }}
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-emerald-300 hover:text-emerald-700 whitespace-nowrap"
                              >
                                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{q.answerText ? 'Edit Answer' : 'Answer'}</span>
                              </button>
                            </>
                          ) : null}
                        </div>

                        {answeringId === q.id ? (
                          <div className="pt-2 space-y-2">
                            <textarea
                              rows={2}
                              value={answerDraft}
                              onChange={(e) => setAnswerDraft(e.target.value)}
                              placeholder="Type your response to this question..."
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setAnsweringId(null);
                                  setAnswerDraft('');
                                }}
                                className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={
                                  !answerDraft.trim() || busyKey === `qa-ans-${q.id}`
                                }
                                onClick={async () => {
                                  await runAction(
                                    `qa-ans-${q.id}`,
                                    () =>
                                      api.patch(`/qa/questions/${q.id}/answer`, {
                                        answerText: answerDraft.trim(),
                                      }),
                                    'Answer posted to Q&A feed.',
                                  );
                                  setAnsweringId(null);
                                  setAnswerDraft('');
                                }}
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg pulse-gradient-bg px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
                              >
                                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Post Answer</span>
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </GlassCard>
            </div>

            {/* Right Column: Recent Audience Activity & Event Analytics */}
            <div className="lg:col-span-5 space-y-6">
              <GlassCard padding="lg" className="space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-violet-600" aria-hidden="true" />
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      Recent Audience Activity
                    </h3>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-slate-500">
                    {recentActivity.length} events
                  </span>
                </div>

                {recentActivity.length === 0 ? (
                  <p className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs text-slate-500">
                    Audience joins, poll votes, quiz submissions, and Q&amp;A activity will stream here live.
                  </p>
                ) : (
                  <ul className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                    {recentActivity.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-slate-200/70 bg-white/80 px-3 py-2.5 text-xs"
                      >
                        <span className="text-slate-700 break-words">{item.message}</span>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-400">
                          {formatActivityTime(item.timestamp)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </GlassCard>

              {analytics ? (
                <GlassCard padding="lg" className="space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      Session Analytics Summary
                    </h3>
                    <Link
                      to={`/organizer/events/${eventId}/analytics`}
                      className="text-xs font-semibold text-violet-700 hover:underline whitespace-nowrap"
                    >
                      Full Analytics
                    </Link>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl border border-slate-200/80 bg-white/80 p-3">
                      <p className="text-slate-500">Polls</p>
                      <p className="mt-1 font-mono text-sm font-bold tabular-nums text-slate-900">
                        {analytics.polls?.total || 0} total · {analytics.polls?.totalVotes || 0} votes
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200/80 bg-white/80 p-3">
                      <p className="text-slate-500">Quiz Attempts</p>
                      <p className="mt-1 font-mono text-sm font-bold tabular-nums text-slate-900">
                        {analytics.quizzes?.totalAttempts || 0} · avg {analytics.quizzes?.averageScore || 0} pts
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200/80 bg-white/80 p-3">
                      <p className="text-slate-500">Q&amp;A Upvotes</p>
                      <p className="mt-1 font-mono text-sm font-bold tabular-nums text-slate-900">
                        {analytics.qa?.totalUpvotes || 0} upvotes
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200/80 bg-white/80 p-3">
                      <p className="text-slate-500">Live Presence</p>
                      <p className="mt-1 font-mono text-sm font-bold tabular-nums text-slate-900">
                        {stats.connectedParticipants} / {stats.totalRegisteredParticipants}
                      </p>
                    </div>
                  </div>
                </GlassCard>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title}
        description={confirmState?.description}
        confirmLabel={confirmState?.confirmLabel}
        isLoading={Boolean(confirmState && busyKey === confirmState.actionKey)}
        onConfirm={handleConfirmExecute}
        onCancel={() => {
          if (!busyKey) setConfirmState(null);
        }}
      />
    </DashboardLayout>
  );
}
