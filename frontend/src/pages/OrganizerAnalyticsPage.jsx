import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Award,
  BarChart3,
  Clock,
  Download,
  ExternalLink,
  HelpCircle,
  LayoutDashboard,
  Loader2,
  MessageSquare,
  ThumbsUp,
  Trophy,
  Users,
} from 'lucide-react';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { GlassCard } from '../components/common/GlassCard';
import { GradientButton } from '../components/common/GradientButton';
import {
  HorizontalMetricBars,
  QaStatusDonutChart,
  VerticalBarChart,
} from '../components/analytics/AnalyticsCharts';
import api, { extractApiError } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const DATE_RANGE_OPTIONS = [
  { id: 'all', label: 'All time' },
  { id: '24h', label: 'Last 24 hours' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
];

const EXPORT_OPTIONS = [
  { type: 'overview', label: 'Event Overview CSV' },
  { type: 'polls', label: 'Poll Results CSV' },
  { type: 'quizzes', label: 'Quiz Performance CSV' },
  { type: 'qa', label: 'Q&A Summary CSV' },
];

export function OrganizerAnalyticsPage() {
  useDocumentTitle('Event Analytics');

  const { eventId } = useParams();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const backRoute = isAdmin ? '/admin' : `/organizer/events/${eventId}`;

  const [dateRange, setDateRange] = useState('all');
  const [analytics, setAnalytics] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [exportingType, setExportingType] = useState(null);
  const [exportError, setExportError] = useState(null);

  const navItems = useMemo(
    () =>
      isAdmin
        ? [
            { id: 'admin', label: 'Admin Dashboard', icon: <LayoutDashboard className="h-4 w-4" />, to: '/admin' },
            { id: 'live', label: 'Live Control Center', icon: <Activity className="h-4 w-4" />, to: `/organizer/events/${eventId}/live` },
            { id: 'analytics', label: 'Analytics & Reports', icon: <BarChart3 className="h-4 w-4" /> },
          ]
        : [
            { id: 'dashboard', label: 'Organizer Dashboard', icon: <LayoutDashboard className="h-4 w-4" />, to: '/organizer' },
            { id: 'details', label: 'Event Details & QR', icon: <ExternalLink className="h-4 w-4" />, to: `/organizer/events/${eventId}` },
            { id: 'live', label: 'Live Control Center', icon: <Activity className="h-4 w-4" />, to: `/organizer/events/${eventId}/live` },
            { id: 'analytics', label: 'Analytics & Reports', icon: <BarChart3 className="h-4 w-4" /> },
          ],
    [eventId, isAdmin],
  );

  const fetchAnalytics = useCallback(async () => {
    if (!eventId) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const response = await api.get(`/events/${eventId}/analytics`, {
        params: { range: dateRange },
      });
      setAnalytics(response.data?.analytics || null);
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to load event analytics.'));
    } finally {
      setIsLoading(false);
    }
  }, [eventId, dateRange]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const handleExportCsv = async (type) => {
    if (!eventId) return;
    setExportingType(type);
    setExportError(null);
    try {
      const response = await api.get(`/events/${eventId}/analytics/export`, {
        params: { type, range: dateRange },
        responseType: 'blob',
      });

      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const eventCode = analytics?.event?.eventCode || 'event';
      link.href = url;
      link.setAttribute('download', `pulse-${type}-${eventCode}-${dateRange}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(extractApiError(err, 'Unable to export CSV report.'));
    } finally {
      setExportingType(null);
    }
  };

  const overview = analytics?.overview;
  const pollItems = analytics?.polls?.items || [];
  const mostPopularPoll = analytics?.polls?.mostPopularPoll || null;
  const quizItems = analytics?.quizzes?.items || [];
  const topQuizParticipants = analytics?.quizzes?.topParticipants || [];
  const qaData = analytics?.qa;
  const mostUpvotedQuestions = qaData?.mostUpvotedQuestions || [];

  return (
    <DashboardLayout
      roleLabel={isAdmin ? 'Admin' : 'Organizer'}
      pageTitle={
        analytics?.event?.title
          ? `${analytics.event.title} · Analytics`
          : 'Event Analytics & Reports'
      }
      breadcrumb="Analytics & Reporting"
      navItems={navItems}
      activeNavId="analytics"
      onSelectNav={() => {}}
      headerAction={
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/organizer/events/${eventId}/live`}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl pulse-gradient-bg px-4 py-2 text-xs font-semibold text-white shadow-xs hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Live Control</span>
          </Link>
          <Link
            to={backRoute}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back</span>
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Filter & Export Controls Toolbar */}
        <GlassCard padding="md">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-500">Reporting Period</p>
              <div
                role="tablist"
                aria-label="Filter analytics by date range"
                className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1"
              >
                {DATE_RANGE_OPTIONS.map((opt) => {
                  const active = dateRange === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setDateRange(opt.id)}
                      className={`min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-500">Export CSV Reports</p>
              <div className="flex flex-wrap items-center gap-2">
                {EXPORT_OPTIONS.map((exp) => (
                  <button
                    key={exp.type}
                    type="button"
                    disabled={Boolean(exportingType) || isLoading || Boolean(loadError)}
                    onClick={() => handleExportCsv(exp.type)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-violet-300 hover:text-violet-700 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    {exportingType === exp.type ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{exp.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {exportError ? (
            <div
              role="alert"
              className="mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              <span>{exportError}</span>
            </div>
          ) : null}
        </GlassCard>

        {isLoading ? (
          <GlassCard padding="lg" className="py-16 text-center space-y-3">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-violet-600" aria-hidden="true" />
            <p className="text-sm text-slate-600">Calculating event analytics...</p>
          </GlassCard>
        ) : loadError ? (
          <GlassCard padding="lg" className="space-y-4">
            <div className="flex items-center gap-2 text-rose-700">
              <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
              <p className="text-sm font-semibold">{loadError}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <GradientButton type="button" onClick={fetchAnalytics}>
                Retry
              </GradientButton>
              <GradientButton to={backRoute} variant="secondary">
                Back
              </GradientButton>
            </div>
          </GlassCard>
        ) : analytics && overview ? (
          <>
            {/* Event Overview KPI Cards */}
            <section
              aria-label="Event analytics overview"
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
            >
              <GlassCard padding="sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-500">Participants</p>
                  <Users className="h-4 w-4 text-violet-600" aria-hidden="true" />
                </div>
                <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
                  {overview.uniqueParticipantsJoined}
                </p>
                <p className="mt-1 text-xs tabular-nums text-slate-500">
                  {overview.totalRegisteredParticipants} registered · {overview.connectedParticipants} live now
                </p>
              </GlassCard>

              <GlassCard padding="sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-500">Live Polls</p>
                  <BarChart3 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                </div>
                <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
                  {overview.totalVotes}
                </p>
                <p className="mt-1 text-xs tabular-nums text-slate-500">
                  Votes across {overview.totalPolls} {overview.totalPolls === 1 ? 'poll' : 'polls'}
                </p>
              </GlassCard>

              <GlassCard padding="sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-500">Quiz Avg Score</p>
                  <Trophy className="h-4 w-4 text-fuchsia-600" aria-hidden="true" />
                </div>
                <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
                  {overview.averageQuizScore}
                </p>
                <p className="mt-1 text-xs tabular-nums text-slate-500">
                  {overview.totalQuizAttempts} attempts · {overview.quizCompletionRate}% completion
                </p>
              </GlassCard>

              <GlassCard padding="sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-500">Audience Q&amp;A</p>
                  <MessageSquare className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                </div>
                <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
                  {overview.totalQuestionsSubmitted}
                </p>
                <p className="mt-1 text-xs tabular-nums text-slate-500">
                  {overview.answeredQuestions} answered · {overview.totalQaUpvotes} upvotes
                </p>
              </GlassCard>
            </section>

            {/* Participant Engagement & Q&A Activity Charts */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <GlassCard padding="lg" className="h-full space-y-4">
                  <div className="border-b border-slate-200/80 pb-3">
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      Participant Engagement Breakdown
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Unique attendees across registration, polling, quizzes, and Q&amp;A
                    </p>
                  </div>

                  <HorizontalMetricBars
                    items={analytics.charts?.participantEngagement || []}
                    emptyMessage="No participant activity recorded in this timeframe."
                  />
                </GlassCard>
              </div>

              <div className="lg:col-span-6">
                <GlassCard padding="lg" className="h-full space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
                    <div>
                      <h2 className="font-display text-base font-semibold text-slate-900">
                        Q&amp;A Activity Breakdown
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Moderation status distribution and response timing
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums text-slate-600">
                      <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <span>Avg response: {qaData?.averageResponseTimeSeconds || 0}s</span>
                    </span>
                  </div>

                  <QaStatusDonutChart items={analytics.charts?.qaActivity || []} />
                </GlassCard>
              </div>
            </div>

            {/* Poll Results Charts & Most Popular Poll */}
            <section aria-label="Poll analytics" className="space-y-4">
              <GlassCard padding="lg" className="space-y-5">
                <div className="flex flex-col gap-2 border-b border-slate-200/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      Poll Results &amp; Participation
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Vote counts, option shares, and participation rate per poll
                    </p>
                  </div>

                  {mostPopularPoll ? (
                    <div className="text-xs text-slate-600 sm:text-right">
                      <span className="font-semibold text-violet-700">Most Popular Poll: </span>
                      <span className="font-medium text-slate-900">{mostPopularPoll.question}</span>{' '}
                      <span className="font-mono tabular-nums text-slate-500">
                        ({mostPopularPoll.totalVotes} votes)
                      </span>
                    </div>
                  ) : null}
                </div>

                {pollItems.length === 0 ? (
                  <div className="py-6 text-center space-y-2">
                    <p className="text-sm font-medium text-slate-800">
                      No polls found for this reporting range
                    </p>
                    <p className="text-xs text-slate-500">
                      Polls created during your event will display option-level charts here.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                    {pollItems.map((poll) => (
                      <div
                        key={poll.pollId}
                        className="space-y-3 border-b border-slate-200/70 pb-4 md:border-b-0 md:pb-0"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="font-semibold text-sm text-slate-900">
                              {poll.question}
                            </h3>
                            <p className="mt-0.5 text-xs text-slate-500 capitalize">
                              {poll.status} ·{' '}
                              <span className="font-mono tabular-nums">
                                {poll.totalVotes} {poll.totalVotes === 1 ? 'vote' : 'votes'}
                              </span>{' '}
                              ·{' '}
                              <span className="font-mono tabular-nums">
                                {poll.participationRate}% participation
                              </span>
                            </p>
                          </div>
                        </div>

                        <HorizontalMetricBars
                          items={(poll.options || []).map((opt) => ({
                            label: opt.text,
                            value: opt.votes,
                            displayValue: `${opt.percentage}% (${opt.votes})`,
                          }))}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </GlassCard>
            </section>

            {/* Quiz Performance Charts & Top Participants */}
            <section aria-label="Quiz analytics" className="space-y-6">
              <GlassCard padding="lg" className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
                  <div>
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      Quiz Performance &amp; Question Accuracy
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Scores, completion rates, completion timing, and question-by-question accuracy
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums text-slate-600">
                    <span>Quizzes: {analytics.quizzes?.total || 0}</span>
                    <span aria-hidden="true">·</span>
                    <span>Highest Score: {analytics.quizzes?.highestScore || 0}</span>
                  </div>
                </div>

                {quizItems.length === 0 ? (
                  <div className="py-6 text-center space-y-2">
                    <p className="text-sm font-medium text-slate-800">
                      No quizzes found for this reporting range
                    </p>
                    <p className="text-xs text-slate-500">
                      Quiz attempt scores, accuracy charts, and top performers will appear once quizzes run.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {quizItems.map((quiz) => (
                      <div
                        key={quiz.quizId}
                        className="space-y-4 border-b border-slate-200/80 pb-6 last:border-b-0 last:pb-0"
                      >
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <h3 className="font-display text-sm font-semibold text-slate-900">
                              {quiz.title}
                            </h3>
                            <p className="text-xs text-slate-500 capitalize">
                              {quiz.status} · {quiz.totalQuestions} questions ·{' '}
                              <span className="font-mono tabular-nums">
                                {quiz.totalAttempts} attempts ({quiz.completionRate}% completed)
                              </span>
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums text-slate-700">
                            <span>Avg: {quiz.averageScore}</span>
                            <span>High: {quiz.highestScore}</span>
                            <span>Low: {quiz.lowestScore}</span>
                            <span>Avg time: {quiz.averageCompletionTimeSeconds}s</span>
                            <span>
                              Correct/Wrong: {quiz.correctAnswersCount}/{quiz.incorrectAnswersCount}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                          <div>
                            <p className="mb-2 text-xs font-medium text-slate-600">
                              Score Distribution Summary
                            </p>
                            <VerticalBarChart
                              data={[
                                { label: 'Lowest', value: quiz.lowestScore },
                                { label: 'Average', value: quiz.averageScore },
                                { label: 'Highest', value: quiz.highestScore },
                              ]}
                            />
                          </div>

                          <div>
                            <p className="mb-2 text-xs font-medium text-slate-600">
                              Question-Wise Accuracy (%)
                            </p>
                            <VerticalBarChart
                              unit="%"
                              maxDomain={100}
                              data={(quiz.questionAccuracy || []).map((q) => ({
                                label: `Q${q.questionIndex + 1}`,
                                value: q.accuracyRate,
                              }))}
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </GlassCard>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Highest-Scoring Quiz Participants */}
                <div className="lg:col-span-6">
                  <GlassCard padding="lg" className="h-full space-y-4">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
                      <div className="flex items-center gap-2">
                        <Award className="h-4 w-4 text-violet-600" aria-hidden="true" />
                        <h2 className="font-display text-base font-semibold text-slate-900">
                          Highest-Scoring Quiz Participants
                        </h2>
                      </div>
                      <span className="font-mono text-xs tabular-nums text-slate-500">
                        Top {topQuizParticipants.length}
                      </span>
                    </div>

                    {topQuizParticipants.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-500">
                        No quiz submissions recorded in this timeframe.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200/80 text-slate-500">
                              <th className="py-2 pr-3 font-medium">Rank</th>
                              <th className="py-2 pr-3 font-medium">Participant</th>
                              <th className="py-2 pr-3 font-medium">Quiz</th>
                              <th className="py-2 pr-3 text-right font-medium">Correct</th>
                              <th className="py-2 text-right font-medium">Score</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/70">
                            {topQuizParticipants.map((row) => (
                              <tr key={`${row.rank}-${row.quizId}-${row.participantName}`}>
                                <td className="py-2.5 pr-3 font-mono font-bold tabular-nums text-slate-900">
                                  #{row.rank}
                                </td>
                                <td className="py-2.5 pr-3 font-semibold text-slate-900">
                                  {row.participantName}
                                </td>
                                <td className="py-2.5 pr-3 text-slate-600 truncate max-w-[140px]">
                                  {row.quizTitle}
                                </td>
                                <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700">
                                  {row.correctAnswers}/{row.totalQuestions}
                                </td>
                                <td className="py-2.5 text-right font-mono font-bold tabular-nums text-violet-700">
                                  {row.totalScore}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </GlassCard>
                </div>

                {/* Most Upvoted Audience Questions */}
                <div className="lg:col-span-6">
                  <GlassCard padding="lg" className="h-full space-y-4">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
                      <div className="flex items-center gap-2">
                        <HelpCircle className="h-4 w-4 text-fuchsia-600" aria-hidden="true" />
                        <h2 className="font-display text-base font-semibold text-slate-900">
                          Most Upvoted Audience Questions
                        </h2>
                      </div>
                      <span className="font-mono text-xs tabular-nums text-slate-500">
                        {qaData?.totalUpvotes || 0} total upvotes
                      </span>
                    </div>

                    {mostUpvotedQuestions.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-500">
                        Approved and answered audience questions will appear here ranked by upvotes.
                      </p>
                    ) : (
                      <ul className="divide-y divide-slate-200/70">
                        {mostUpvotedQuestions.map((q) => (
                          <li key={q.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                            <div className="flex items-start justify-between gap-3">
                              <p className="text-xs font-medium text-slate-900">{q.questionText}</p>
                              <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs font-semibold tabular-nums text-violet-700">
                                <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{q.upvotesCount}</span>
                              </span>
                            </div>
                            <p className="text-[11px] capitalize text-slate-500">
                              {q.status}
                              {q.answerText ? ` · Answered: ${q.answerText}` : ''}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </GlassCard>
                </div>
              </div>
            </section>
          </>
        ) : null}
      </div>
    </DashboardLayout>
  );
}
