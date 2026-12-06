import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BarChart3,
  Calendar,
  CheckCircle2,
  ExternalLink,
  LayoutDashboard,
  MapPin,
  MessageSquare,
  Power,
  Search,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  Users,
} from 'lucide-react';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { GlassCard } from '../components/common/GlassCard';
import { GradientButton } from '../components/common/GradientButton';
import api, { extractApiError } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { formatEventDateRange } from '../utils/dateFormat';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const NAV_ITEMS = [
  { id: 'events', label: 'All Events', icon: <Calendar className="h-4 w-4" /> },
  { id: 'polls', label: 'Poll Moderation', icon: <BarChart3 className="h-4 w-4" /> },
  { id: 'qa', label: 'Q&A Moderation', icon: <MessageSquare className="h-4 w-4" /> },
  { id: 'policies', label: 'RBAC Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
];

const STATUS_FILTERS = ['all', 'draft', 'upcoming', 'live', 'completed', 'cancelled'];

export function AdminDashboard() {
  useDocumentTitle('Admin Dashboard');

  const { user } = useAuth();
  const [activeNav, setActiveNav] = useState('events');

  const [events, setEvents] = useState([]);
  const [summary, setSummary] = useState({ total: 0, live: 0, upcoming: 0, inactive: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [togglingId, setTogglingId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [polls, setPolls] = useState([]);
  const [pollSearch, setPollSearch] = useState('');
  const [pollStatusFilter, setPollStatusFilter] = useState('all');
  const [isLoadingPolls, setIsLoadingPolls] = useState(false);
  const [pollActionId, setPollActionId] = useState(null);

  const [qaQuestions, setQaQuestions] = useState([]);
  const [qaSearch, setQaSearch] = useState('');
  const [qaStatusFilter, setQaStatusFilter] = useState('all');
  const [isLoadingQa, setIsLoadingQa] = useState(false);
  const [qaActionId, setQaActionId] = useState(null);

  const fetchAdminEvents = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const response = await api.get('/admin/events', {
        params: {
          search: searchQuery.trim() || undefined,
          status: statusFilter,
        },
      });
      setEvents(response.data?.events || []);
      if (response.data?.summary) {
        setSummary(response.data.summary);
      }
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to load platform events.'));
    } finally {
      setIsLoading(false);
    }
  }, [searchQuery, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchAdminEvents();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchAdminEvents]);

  const fetchAdminPolls = useCallback(async () => {
    setIsLoadingPolls(true);
    try {
      const response = await api.get('/admin/polls', {
        params: {
          search: pollSearch.trim() || undefined,
          status: pollStatusFilter,
        },
      });
      setPolls(response.data?.polls || []);
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to load platform polls.'));
    } finally {
      setIsLoadingPolls(false);
    }
  }, [pollSearch, pollStatusFilter]);

  useEffect(() => {
    if (activeNav !== 'polls') return undefined;
    const timer = setTimeout(() => {
      fetchAdminPolls();
    }, 200);
    return () => clearTimeout(timer);
  }, [activeNav, fetchAdminPolls]);

  const handleClosePollAdmin = async (pollId) => {
    setPollActionId(pollId);
    setFeedback(null);
    try {
      const response = await api.patch(`/admin/polls/${pollId}/close`);
      const updated = response.data?.poll;
      if (updated) {
        setPolls((prev) =>
          prev.map((row) => (row.id === pollId ? { ...row, ...updated } : row)),
        );
        setFeedback('Poll closed by administrator.');
      }
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to close poll.'));
    } finally {
      setPollActionId(null);
    }
  };

  const handleDeletePollAdmin = async (pollId) => {
    setPollActionId(pollId);
    setFeedback(null);
    try {
      await api.delete(`/admin/polls/${pollId}`);
      setPolls((prev) => prev.filter((row) => row.id !== pollId));
      setFeedback('Poll removed by administrator.');
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to delete poll.'));
    } finally {
      setPollActionId(null);
    }
  };

  const fetchAdminQa = useCallback(async () => {
    setIsLoadingQa(true);
    try {
      const response = await api.get('/admin/qa', {
        params: {
          search: qaSearch.trim() || undefined,
          status: qaStatusFilter,
        },
      });
      setQaQuestions(response.data?.questions || []);
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to load audience questions.'));
    } finally {
      setIsLoadingQa(false);
    }
  }, [qaSearch, qaStatusFilter]);

  useEffect(() => {
    if (activeNav !== 'qa') return undefined;
    const timer = setTimeout(() => {
      fetchAdminQa();
    }, 200);
    return () => clearTimeout(timer);
  }, [activeNav, fetchAdminQa]);

  const handleDeleteQaAdmin = async (questionId) => {
    setQaActionId(questionId);
    setFeedback(null);
    try {
      await api.delete(`/admin/qa/${questionId}`);
      setQaQuestions((prev) => prev.filter((row) => row.id !== questionId));
      setFeedback('Audience question removed by administrator.');
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to remove question.'));
    } finally {
      setQaActionId(null);
    }
  };

  const handleToggleActive = async (evt) => {
    setTogglingId(evt.id);
    setFeedback(null);
    try {
      const response = await api.patch(`/admin/events/${evt.id}/active`, {
        isActive: !evt.isActive,
      });
      const updated = response.data?.event;
      if (updated) {
        setEvents((prev) =>
          prev.map((row) => (row.id === evt.id ? { ...row, isActive: updated.isActive } : row)),
        );
        setSummary((prev) => ({
          ...prev,
          inactive: updated.isActive ? Math.max(0, prev.inactive - 1) : prev.inactive + 1,
        }));
        setFeedback(
          `${updated.title} is now ${updated.isActive ? 'active' : 'inactive'}.`,
        );
      }
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to update event active status.'));
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <DashboardLayout
      roleLabel="Admin"
      pageTitle="Admin Workspace"
      breadcrumb={`Admin Workspace · ${user?.email || 'Administrator'}`}
      navItems={NAV_ITEMS}
      activeNavId={activeNav}
      onSelectNav={setActiveNav}
    >
      <div className="space-y-6">
        {feedback ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-xs font-medium text-emerald-900"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>{feedback}</span>
          </div>
        ) : null}

        {loadError ? (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-xs font-medium text-rose-900"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              <span>{loadError}</span>
            </span>
            <button
              type="button"
              onClick={fetchAdminEvents}
              className="font-semibold underline hover:text-rose-700"
            >
              Retry
            </button>
          </div>
        ) : null}

        {/* Summary Cards */}
        <section
          aria-label="Platform event overview"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          <GlassCard padding="sm">
            <p className="text-xs font-medium text-slate-500">All Events</p>
            <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-slate-900">
              {summary.total}
            </p>
            <p className="mt-1 text-xs text-slate-500">Across all organizers</p>
          </GlassCard>

          <GlassCard padding="sm">
            <p className="text-xs font-medium text-slate-500">Live Events</p>
            <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-slate-900">
              {summary.live}
            </p>
            <p className="mt-1 text-xs text-slate-500">Currently active rooms</p>
          </GlassCard>

          <GlassCard padding="sm">
            <p className="text-xs font-medium text-slate-500">Upcoming Events</p>
            <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-slate-900">
              {summary.upcoming}
            </p>
            <p className="mt-1 text-xs text-slate-500">Scheduled sessions</p>
          </GlassCard>

          <GlassCard padding="sm">
            <p className="text-xs font-medium text-slate-500">Deactivated</p>
            <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-slate-900">
              {summary.inactive}
            </p>
            <p className="mt-1 text-xs text-slate-500">Blocked from joining</p>
          </GlassCard>
        </section>

        {activeNav === 'policies' ? (
          <GlassCard padding="lg" className="space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Role-Based Access Governance
            </h2>
            <p className="text-sm text-slate-600">
              Administrators can view all organizer events, search and filter across
              statuses, inspect organizer accounts, activate or deactivate events,
              and moderate live polls and audience Q&amp;A across the platform.
            </p>
          </GlassCard>
        ) : activeNav === 'qa' ? (
          <GlassCard padding="none" className="overflow-hidden">
            <div className="flex flex-col gap-4 border-b border-slate-200/80 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Q&amp;A Moderation Directory
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Search audience questions across events, inspect organizer details, and remove inappropriate submissions
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={qaSearch}
                    onChange={(e) => setQaSearch(e.target.value)}
                    placeholder="Search question or answer..."
                    aria-label="Search audience questions"
                    className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20 sm:w-56"
                  />
                </div>

                <div
                  role="tablist"
                  aria-label="Filter Q&A by status"
                  className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1"
                >
                  {['all', 'pending', 'approved', 'answered', 'rejected'].map((tab) => {
                    const active = qaStatusFilter === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setQaStatusFilter(tab)}
                        className={`min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-medium capitalize whitespace-nowrap transition-colors ${
                          active
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {isLoadingQa ? (
              <div className="p-10 text-center text-xs text-slate-500">
                Loading platform Q&amp;A questions...
              </div>
            ) : qaQuestions.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="font-display text-sm font-semibold text-slate-900">
                  No matching questions found
                </p>
                <GradientButton
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setQaSearch('');
                    setQaStatusFilter('all');
                  }}
                >
                  Reset Filters
                </GradientButton>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200/70 bg-slate-50/60 text-xs font-medium text-slate-500">
                      <th className="px-5 py-3">Question</th>
                      <th className="px-4 py-3">Event</th>
                      <th className="px-4 py-3">Organizer</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Upvotes</th>
                      <th className="px-5 py-3 text-right">Moderation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70">
                    {qaQuestions.map((q) => (
                      <tr key={q.id} className="hover:bg-violet-50/35">
                        <td className="px-5 py-3.5 max-w-sm">
                          <p className="font-semibold text-slate-900 break-words">
                            {q.questionText}
                          </p>
                          {q.answerText ? (
                            <p className="mt-1 text-xs text-emerald-700 break-words">
                              Answer: {q.answerText}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <p className="font-medium text-slate-900">
                            {q.event?.title || 'Event'}
                          </p>
                          <p className="font-mono text-violet-700">
                            {q.event?.eventCode || '—'}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <p className="font-medium text-slate-900">
                            {q.organizer?.name || 'Organizer'}
                          </p>
                          <p className="text-slate-500">{q.organizer?.email || '—'}</p>
                        </td>
                        <td className="px-4 py-3.5 text-xs font-semibold capitalize text-slate-700">
                          {q.status}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700">
                          {q.upvotesCount || 0}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            disabled={qaActionId === q.id}
                            onClick={() => handleDeleteQaAdmin(q.id)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </GlassCard>
        ) : activeNav === 'polls' ? (
          <GlassCard padding="none" className="overflow-hidden">
            <div className="flex flex-col gap-4 border-b border-slate-200/80 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Poll Moderation Directory
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Inspect live and closed polls across events, force-close active polls, or remove inappropriate polls
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={pollSearch}
                    onChange={(e) => setPollSearch(e.target.value)}
                    placeholder="Search poll question..."
                    aria-label="Search polls"
                    className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20 sm:w-56"
                  />
                </div>

                <div
                  role="tablist"
                  aria-label="Filter polls by status"
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1"
                >
                  {['all', 'draft', 'active', 'closed'].map((tab) => {
                    const active = pollStatusFilter === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setPollStatusFilter(tab)}
                        className={`min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-medium capitalize whitespace-nowrap transition-colors ${
                          active
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {isLoadingPolls ? (
              <div className="p-10 text-center text-xs text-slate-500">
                Loading platform polls...
              </div>
            ) : polls.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="font-display text-sm font-semibold text-slate-900">
                  No matching polls found
                </p>
                <GradientButton
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setPollSearch('');
                    setPollStatusFilter('all');
                  }}
                >
                  Reset Filters
                </GradientButton>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[800px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200/70 bg-slate-50/60 text-xs font-medium text-slate-500">
                      <th className="px-5 py-3">Poll Question</th>
                      <th className="px-4 py-3">Event</th>
                      <th className="px-4 py-3">Organizer</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Votes</th>
                      <th className="px-5 py-3 text-right">Moderation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70">
                    {polls.map((poll) => (
                      <tr key={poll.id} className="hover:bg-violet-50/35">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-slate-900">{poll.question}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {poll.options?.length || 0} options ·{' '}
                            {poll.allowMultipleAnswers ? 'Multiple choice' : 'Single choice'}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <p className="font-medium text-slate-900">
                            {poll.event?.title || 'Event'}
                          </p>
                          <p className="font-mono text-violet-700">
                            {poll.event?.eventCode || '—'}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <p className="font-medium text-slate-900">
                            {poll.organizer?.name || 'Organizer'}
                          </p>
                          <p className="text-slate-500">{poll.organizer?.email || '—'}</p>
                        </td>
                        <td className="px-4 py-3.5 text-xs font-semibold capitalize text-slate-700">
                          {poll.status}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700">
                          {poll.results?.totalVotes || 0}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            {poll.status === 'active' ? (
                              <button
                                type="button"
                                disabled={pollActionId === poll.id}
                                onClick={() => handleClosePollAdmin(poll.id)}
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                              >
                                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Close</span>
                              </button>
                            ) : null}

                            <button
                              type="button"
                              disabled={pollActionId === poll.id}
                              onClick={() => handleDeletePollAdmin(poll.id)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </GlassCard>
        ) : (
          <GlassCard padding="none" className="overflow-hidden">
            <div className="flex flex-col gap-4 border-b border-slate-200/80 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Platform Event Directory
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Search events, inspect organizer details, and control active state
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search title, code, location..."
                    aria-label="Search all events"
                    className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20 sm:w-56"
                  />
                </div>

                <div
                  role="tablist"
                  aria-label="Filter events by status"
                  className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1"
                >
                  {STATUS_FILTERS.map((tab) => {
                    const active = statusFilter === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setStatusFilter(tab)}
                        className={`min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-medium capitalize whitespace-nowrap transition-colors ${
                          active
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {isLoading ? (
              <div className="p-10 text-center text-xs text-slate-500">
                Loading platform events...
              </div>
            ) : events.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="font-display text-sm font-semibold text-slate-900">
                  No matching events found
                </p>
                <GradientButton
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('all');
                  }}
                >
                  Reset Filters
                </GradientButton>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[840px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200/70 bg-slate-50/60 text-xs font-medium text-slate-500">
                      <th className="px-5 py-3">Event</th>
                      <th className="px-4 py-3">Organizer</th>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Access</th>
                      <th className="px-4 py-3 text-right">Participants</th>
                      <th className="px-5 py-3 text-right">Manage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70">
                    {events.map((evt) => (
                      <tr key={evt.id} className="hover:bg-violet-50/35">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-slate-900">{evt.title}</p>
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                            <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>{evt.location}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatEventDateRange(evt.startDate, evt.endDate)}</span>
                          </p>
                        </td>

                        <td className="px-4 py-3.5 text-xs">
                          <p className="font-medium text-slate-900">
                            {evt.organizer?.name || 'Unknown Organizer'}
                          </p>
                          <p className="text-slate-500">{evt.organizer?.email || '—'}</p>
                        </td>

                        <td className="px-4 py-3.5 font-mono text-xs font-semibold text-violet-700">
                          {evt.eventCode}
                        </td>

                        <td className="px-4 py-3.5 text-xs font-semibold capitalize text-slate-700">
                          {evt.status}
                        </td>

                        <td className="px-4 py-3.5">
                          {evt.isActive ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>Active</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                              <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>Inactive</span>
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700">
                          <span className="inline-flex items-center justify-end gap-1">
                            <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                            <span>{evt.participantCount || 0}</span>
                          </span>
                        </td>

                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={togglingId === evt.id}
                              onClick={() => handleToggleActive(evt)}
                              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                                evt.isActive
                                  ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              }`}
                            >
                              <Power className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{evt.isActive ? 'Deactivate' : 'Activate'}</span>
                            </button>

                            <Link
                              to={`/organizer/events/${evt.id}`}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-violet-300 hover:text-violet-700"
                            >
                              <span>Inspect</span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </GlassCard>
        )}
      </div>
    </DashboardLayout>
  );
}
