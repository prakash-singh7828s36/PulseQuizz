import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileEdit,
  LayoutDashboard,
  Loader2,
  MapPin,
  Plus,
  QrCode,
  Radio,
  Search,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { GlassCard } from '../components/common/GlassCard';
import { GradientButton } from '../components/common/GradientButton';
import { FormField } from '../components/common/FormField';
import api, { extractApiError } from '../api/axios';
import { formatEventDateRange, toDateTimeLocalValue } from '../utils/dateFormat';
import { isSafeHttpUrl } from '../utils/validation';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
  { id: 'events', label: 'My Events', icon: <Calendar className="h-4 w-4" /> },
  { id: 'join-view', label: 'Join Event View', icon: <QrCode className="h-4 w-4" />, to: '/join' },
];

const STATUS_OPTIONS = ['draft', 'upcoming', 'live', 'completed', 'cancelled'];

function EventStatusBadge({ status }) {
  if (status === 'live') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
        <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Live</span>
      </span>
    );
  }
  if (status === 'upcoming') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700">
        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Upcoming</span>
      </span>
    );
  }
  if (status === 'draft') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
        <FileEdit className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Draft</span>
      </span>
    );
  }
  if (status === 'cancelled') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
        <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Cancelled</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Completed</span>
    </span>
  );
}

function getDefaultDateTimes() {
  const start = new Date(Date.now() + 60 * 60 * 1000);
  start.setMinutes(0, 0, 0);
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  return {
    startDate: toDateTimeLocalValue(start),
    endDate: toDateTimeLocalValue(end),
  };
}

export function OrganizerDashboard() {
  useDocumentTitle('Organizer Dashboard');

  const [activeNav, setActiveNav] = useState('overview');
  const [events, setEvents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Create Event Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [formState, setFormState] = useState(() => ({
    title: '',
    description: '',
    location: '',
    coverImage: '',
    status: 'upcoming',
    ...getDefaultDateTimes(),
  }));
  const [formError, setFormError] = useState(null);
  const [isCreating, setIsCreating] = useState(false);

  // Row Actions State
  const [updatingStatusId, setUpdatingStatusId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionFeedback, setActionFeedback] = useState(null);

  const fetchMyEvents = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const response = await api.get('/events/my-events');
      setEvents(response.data?.events || []);
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to load your events.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMyEvents();
  }, [fetchMyEvents]);

  const stats = useMemo(() => {
    const total = events.length;
    const live = events.filter((e) => e.status === 'live').length;
    const upcoming = events.filter((e) => e.status === 'upcoming').length;
    const participants = events.reduce((sum, e) => sum + (e.participantCount || 0), 0);
    return { total, live, upcoming, participants };
  }, [events]);

  const filteredEvents = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return events.filter((evt) => {
      if (statusFilter !== 'all' && evt.status !== statusFilter) return false;
      if (
        query &&
        !evt.title.toLowerCase().includes(query) &&
        !evt.eventCode.toLowerCase().includes(query) &&
        !evt.location.toLowerCase().includes(query)
      ) {
        return false;
      }
      return true;
    });
  }, [events, statusFilter, searchQuery]);

  const openCreateModal = () => {
    setFormState({
      title: '',
      description: '',
      location: '',
      coverImage: '',
      status: 'upcoming',
      ...getDefaultDateTimes(),
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleCreateEvent = async (e) => {
    e.preventDefault();
    setFormError(null);

    if (formState.title.trim().length < 3) {
      setFormError('Event title must be at least 3 characters.');
      return;
    }
    if (formState.location.trim().length < 2) {
      setFormError('Location must be at least 2 characters.');
      return;
    }

    const parsedStart = new Date(formState.startDate);
    const parsedEnd = new Date(formState.endDate);
    if (Number.isNaN(parsedStart.getTime()) || Number.isNaN(parsedEnd.getTime())) {
      setFormError('Please enter valid start and end dates.');
      return;
    }
    if (parsedEnd.getTime() <= parsedStart.getTime()) {
      setFormError('End date and time must be after the start date and time.');
      return;
    }
    if (formState.coverImage.trim() && !isSafeHttpUrl(formState.coverImage)) {
      setFormError('Cover image must be a valid http or https URL.');
      return;
    }

    setIsCreating(true);
    try {
      const response = await api.post('/events', {
        title: formState.title.trim(),
        description: formState.description.trim(),
        location: formState.location.trim(),
        startDate: parsedStart.toISOString(),
        endDate: parsedEnd.toISOString(),
        coverImage: formState.coverImage.trim(),
        status: formState.status,
      });

      const created = response.data?.event;
      if (created) {
        setEvents((prev) => [created, ...prev]);
        setActionFeedback(`Created "${created.title}" with event code ${created.eventCode}.`);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(extractApiError(err, 'Unable to create event.'));
    } finally {
      setIsCreating(false);
    }
  };

  const handleStatusChange = async (eventId, nextStatus) => {
    setUpdatingStatusId(eventId);
    setActionFeedback(null);
    try {
      const response = await api.patch(`/events/${eventId}/status`, {
        status: nextStatus,
      });
      const updated = response.data?.event;
      if (updated) {
        setEvents((prev) =>
          prev.map((evt) => (evt.id === eventId ? updated : evt)),
        );
        setActionFeedback(`Updated "${updated.title}" status to ${updated.status}.`);
      }
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to update event status.'));
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await api.delete(`/events/${deleteTarget.id}`);
      setEvents((prev) => prev.filter((evt) => evt.id !== deleteTarget.id));
      setActionFeedback(`Deleted "${deleteTarget.title}".`);
      setDeleteTarget(null);
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to delete event.'));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <DashboardLayout
      roleLabel="Organizer"
      pageTitle={activeNav === 'events' ? 'My Events' : 'Organizer Overview'}
      breadcrumb="Organizer Workspace · Event Management"
      navItems={NAV_ITEMS}
      activeNavId={activeNav}
      onSelectNav={setActiveNav}
      headerAction={
        <GradientButton type="button" onClick={openCreateModal}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Create Event</span>
        </GradientButton>
      }
    >
      <div className="space-y-6">
        {actionFeedback ? (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-xs font-medium text-emerald-900"
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>{actionFeedback}</span>
            </span>
            <button
              type="button"
              onClick={() => setActionFeedback(null)}
              aria-label="Dismiss notice"
              className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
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
              onClick={fetchMyEvents}
              className="font-semibold underline hover:text-rose-700"
            >
              Retry
            </button>
          </div>
        ) : null}

        {/* Overview KPI Cards */}
        <section
          aria-label="Organizer event summary"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          <GlassCard padding="sm">
            <p className="text-xs font-medium text-slate-500">Total Events</p>
            <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-slate-900">
              {stats.total}
            </p>
            <p className="mt-1 text-xs text-slate-500">Saved in your workspace</p>
          </GlassCard>

          <GlassCard padding="sm">
            <p className="text-xs font-medium text-slate-500">Live Now</p>
            <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-slate-900">
              {stats.live}
            </p>
            <p className="mt-1 text-xs text-slate-500">Open for immediate joining</p>
          </GlassCard>

          <GlassCard padding="sm">
            <p className="text-xs font-medium text-slate-500">Upcoming</p>
            <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-slate-900">
              {stats.upcoming}
            </p>
            <p className="mt-1 text-xs text-slate-500">Scheduled &amp; joinable</p>
          </GlassCard>

          <GlassCard padding="sm">
            <p className="text-xs font-medium text-slate-500">Joined Participants</p>
            <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-slate-900">
              {stats.participants}
            </p>
            <p className="mt-1 text-xs text-slate-500">Across all your events</p>
          </GlassCard>
        </section>

        {/* Events Roster */}
        <section aria-label="My events">
          <GlassCard padding="none" className="overflow-hidden">
            <div className="flex flex-col gap-4 border-b border-slate-200/80 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Your Events
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Manage event codes, QR sharing, schedules, and statuses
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
                    aria-label="Search my events"
                    className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20 sm:w-56"
                  />
                </div>

                <div
                  role="tablist"
                  aria-label="Filter events by status"
                  className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1"
                >
                  {['all', ...STATUS_OPTIONS].map((tab) => {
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
              <div className="divide-y divide-slate-200/70 p-5 space-y-3">
                {[1, 2, 3].map((row) => (
                  <div key={row} className="flex items-center justify-between gap-4 py-2">
                    <div className="space-y-2 flex-1">
                      <div className="h-4 w-48 rounded bg-slate-200/80 animate-pulse" />
                      <div className="h-3 w-72 rounded bg-slate-100 animate-pulse" />
                    </div>
                    <div className="h-8 w-24 rounded-lg bg-slate-200/70 animate-pulse" />
                  </div>
                ))}
              </div>
            ) : events.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="font-display text-base font-semibold text-slate-900">
                  Create your first event
                </p>
                <p className="mx-auto max-w-md text-xs leading-relaxed text-slate-500">
                  Launch a session to generate a unique joining code and scannable QR
                  code for your attendees.
                </p>
                <GradientButton type="button" onClick={openCreateModal}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Create Event</span>
                </GradientButton>
              </div>
            ) : filteredEvents.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="font-display text-sm font-semibold text-slate-900">
                  No matching events found
                </p>
                <p className="text-xs text-slate-500">
                  Adjust your search query or reset filters to view all your events.
                </p>
                <GradientButton
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setStatusFilter('all');
                    setSearchQuery('');
                  }}
                >
                  Reset Filters
                </GradientButton>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200/70 bg-slate-50/60 text-xs font-medium text-slate-500">
                      <th className="px-5 py-3">Event</th>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Participants</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70">
                    {filteredEvents.map((evt) => (
                      <tr
                        key={evt.id}
                        className="transition-colors hover:bg-violet-50/35"
                      >
                        <td className="px-5 py-3.5">
                          <Link
                            to={`/organizer/events/${evt.id}`}
                            className="font-semibold text-slate-900 hover:text-violet-700 transition-colors"
                          >
                            {evt.title}
                          </Link>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3" aria-hidden="true" />
                              <span>{evt.location}</span>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{formatEventDateRange(evt.startDate, evt.endDate)}</span>
                            {!evt.isActive ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-rose-600">
                                  Deactivated by admin
                                </span>
                              </>
                            ) : null}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 font-mono text-xs font-semibold text-violet-700">
                          {evt.eventCode}
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            <EventStatusBadge status={evt.status} />
                            <select
                              aria-label={`Change status for ${evt.title}`}
                              value={evt.status}
                              disabled={updatingStatusId === evt.id}
                              onChange={(e) => handleStatusChange(evt.id, e.target.value)}
                              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:border-violet-500 focus:outline-none disabled:opacity-50"
                            >
                              {STATUS_OPTIONS.map((statusOpt) => (
                                <option key={statusOpt} value={statusOpt}>
                                  {statusOpt}
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>

                        <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700">
                          <span className="inline-flex items-center justify-end gap-1">
                            <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                            <span>{evt.participantCount || 0}</span>
                          </span>
                        </td>

                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <Link
                              to={`/organizer/events/${evt.id}/live`}
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg pulse-gradient-bg px-3 py-1 text-xs font-semibold text-white shadow-xs hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
                            >
                              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Live Control</span>
                            </Link>
                            <Link
                              to={`/organizer/events/${evt.id}/analytics`}
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:border-violet-300 hover:text-violet-700 transition-colors whitespace-nowrap shrink-0"
                            >
                              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Analytics</span>
                            </Link>
                            <Link
                              to={`/organizer/events/${evt.id}`}
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:border-violet-300 hover:text-violet-700 transition-colors whitespace-nowrap shrink-0"
                            >
                              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Details &amp; QR</span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </Link>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(evt)}
                              aria-label={`Delete ${evt.title}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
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
        </section>
      </div>

      {/* Create Event Modal */}
      {modalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-event-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => !isCreating && setModalOpen(false)}
            aria-hidden="true"
          />
          <GlassCard padding="lg" className="relative z-10 w-full max-w-lg bg-white my-8">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200/80 pb-4">
              <div>
                <h2
                  id="create-event-title"
                  className="font-display text-lg font-semibold text-slate-900"
                >
                  Create New Event
                </h2>
                <p className="text-xs text-slate-500">
                  A unique event code and scannable QR code will be generated automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !isCreating && setModalOpen(false)}
                aria-label="Close modal"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError ? (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/90 p-3 text-xs font-medium text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            ) : null}

            <form onSubmit={handleCreateEvent} noValidate className="mt-5 space-y-4">
              <FormField
                id="create-event-name"
                label="Event title"
                placeholder="e.g. Q4 Product Strategy Summit"
                value={formState.title}
                onChange={(e) => setFormState((prev) => ({ ...prev, title: e.target.value }))}
              />

              <div className="space-y-1.5">
                <label
                  htmlFor="create-event-desc"
                  className="block text-sm font-medium text-slate-800"
                >
                  Description
                </label>
                <textarea
                  id="create-event-desc"
                  rows={3}
                  placeholder="Brief agenda or instructions for attendees..."
                  value={formState.description}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, description: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                />
              </div>

              <FormField
                id="create-event-location"
                label="Location"
                placeholder="e.g. Main Auditorium / Zoom Room B"
                value={formState.location}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, location: e.target.value }))
                }
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField
                  id="create-event-start"
                  label="Start date & time"
                  type="datetime-local"
                  value={formState.startDate}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, startDate: e.target.value }))
                  }
                />

                <FormField
                  id="create-event-end"
                  label="End date & time"
                  type="datetime-local"
                  value={formState.endDate}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, endDate: e.target.value }))
                  }
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="create-event-status"
                    className="block text-sm font-medium text-slate-800"
                  >
                    Initial status
                  </label>
                  <select
                    id="create-event-status"
                    value={formState.status}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, status: e.target.value }))
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                  >
                    <option value="upcoming">Upcoming</option>
                    <option value="live">Live</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>

                <FormField
                  id="create-event-cover"
                  label="Cover image URL (optional)"
                  type="url"
                  placeholder="https://example.com/banner.jpg"
                  value={formState.coverImage}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, coverImage: e.target.value }))
                  }
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <GradientButton
                  type="button"
                  variant="secondary"
                  disabled={isCreating}
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </GradientButton>
                <GradientButton type="submit" disabled={isCreating}>
                  {isCreating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Creating...</span>
                    </>
                  ) : (
                    <span>Create Event</span>
                  )}
                </GradientButton>
              </div>
            </form>
          </GlassCard>
        </div>
      ) : null}

      {/* Delete Confirmation Modal */}
      {deleteTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-event-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => !isDeleting && setDeleteTarget(null)}
            aria-hidden="true"
          />
          <GlassCard padding="lg" className="relative z-10 w-full max-w-md bg-white space-y-4">
            <h2
              id="delete-event-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Delete Event?
            </h2>
            <p className="text-sm text-slate-600">
              Are you sure you want to delete{' '}
              <span className="font-semibold text-slate-900">{deleteTarget.title}</span>{' '}
              (<span className="font-mono">{deleteTarget.eventCode}</span>)? This will
              remove the event and its participant roster permanently.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <GradientButton
                type="button"
                variant="secondary"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </GradientButton>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-50"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Delete Event</span>
                )}
              </button>
            </div>
          </GlassCard>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
