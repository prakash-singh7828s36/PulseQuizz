import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Hash,
  Home,
  Loader2,
  MapPin,
  QrCode,
  Radio,
  Users,
  X,
} from 'lucide-react';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { GlassCard } from '../components/common/GlassCard';
import { GradientButton } from '../components/common/GradientButton';
import { ParticipantLivePollCard } from '../components/polls/ParticipantLivePollCard';
import { ParticipantLiveQuizCard } from '../components/quizzes/ParticipantLiveQuizCard';
import api, { extractApiError } from '../api/axios';
import { formatEventDate, formatEventDateRange } from '../utils/dateFormat';
import { normalizeEventCode, validateEventCode } from '../utils/validation';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const NAV_ITEMS = [
  { id: 'home', label: 'Participant Home', icon: <Home className="h-4 w-4" /> },
  { id: 'events', label: 'Joined Events', icon: <CalendarCheck className="h-4 w-4" /> },
  { id: 'qr-join', label: 'QR / Code Entry', icon: <QrCode className="h-4 w-4" />, to: '/join' },
];

export function ParticipantDashboard() {
  useDocumentTitle('Participant Dashboard');

  const [activeNav, setActiveNav] = useState('home');
  const [events, setEvents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');

  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState(null);
  const [joinSuccessMsg, setJoinSuccessMsg] = useState(null);
  const [isJoining, setIsJoining] = useState(false);

  const [selectedEvent, setSelectedEvent] = useState(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [livePollEventId, setLivePollEventId] = useState('');

  const fetchJoinedEvents = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const response = await api.get('/events/joined');
      const loaded = response.data?.events || [];
      setEvents(loaded);
      setLivePollEventId((current) => {
        if (current && loaded.some((evt) => evt.id === current)) return current;
        const preferred =
          loaded.find((evt) => evt.isActive && evt.status === 'live') ||
          loaded.find((evt) => evt.isActive) ||
          loaded[0];
        return preferred ? preferred.id : '';
      });
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to load joined events.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchJoinedEvents();
  }, [fetchJoinedEvents]);

  const activeLivePollEvent = useMemo(
    () => events.find((evt) => evt.id === livePollEventId) || null,
    [events, livePollEventId],
  );

  const visibleEvents = useMemo(() => {
    if (statusFilter === 'all') return events;
    return events.filter((evt) => evt.status === statusFilter);
  }, [events, statusFilter]);

  const handleQuickJoin = async (e) => {
    e.preventDefault();
    setJoinSuccessMsg(null);

    const cleaned = normalizeEventCode(joinCode);
    const validationErr = validateEventCode(cleaned);

    if (validationErr) {
      setJoinError(validationErr);
      return;
    }

    setJoinError(null);
    setIsJoining(true);

    try {
      const response = await api.post('/events/join', { eventCode: cleaned });
      const joined = response.data?.event;
      if (joined) {
        setEvents((prev) => [joined, ...prev]);
        setLivePollEventId(joined.id);
        setJoinSuccessMsg(`Joined "${joined.title}" (${joined.eventCode}).`);
      }
      setJoinCode('');
    } catch (err) {
      setJoinError(extractApiError(err, 'Unable to join event.'));
    } finally {
      setIsJoining(false);
    }
  };

  const handleOpenDetails = async (eventId) => {
    setIsLoadingDetails(true);
    try {
      const response = await api.get(`/events/${eventId}/public`);
      setSelectedEvent(response.data?.event || null);
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to load event details.'));
    } finally {
      setIsLoadingDetails(false);
    }
  };

  return (
    <DashboardLayout
      roleLabel="Participant"
      pageTitle="Participant Workspace"
      breadcrumb="Participant Workspace · Joined Events"
      navItems={NAV_ITEMS}
      activeNavId={activeNav}
      onSelectNav={setActiveNav}
      headerAction={
        <GradientButton to="/join" variant="secondary">
          <QrCode className="h-4 w-4" aria-hidden="true" />
          <span>QR Entry</span>
        </GradientButton>
      }
    >
      <div className="space-y-6">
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
              onClick={fetchJoinedEvents}
              className="font-semibold underline hover:text-rose-700"
            >
              Retry
            </button>
          </div>
        ) : null}

        {/* Join Event by Code */}
        <GlassCard padding="lg">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Join an Event by Code
              </h2>
              <p className="text-sm text-slate-600">
                Enter an upcoming or live event code shared by your organizer.
              </p>
            </div>

            <form
              onSubmit={handleQuickJoin}
              noValidate
              className="flex w-full flex-col gap-2 sm:flex-row lg:w-auto lg:min-w-[380px]"
            >
              <div className="relative flex-1">
                <span
                  className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400"
                  aria-hidden="true"
                >
                  <Hash className="h-4 w-4" />
                </span>
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => {
                    setJoinCode(normalizeEventCode(e.target.value));
                    if (joinError) setJoinError(null);
                  }}
                  placeholder="Enter event code"
                  aria-label="Event code"
                  aria-invalid={Boolean(joinError)}
                  className={`w-full min-h-[44px] rounded-xl bg-white pl-9 pr-3 font-mono text-sm font-semibold uppercase tracking-wider text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 border focus:outline-none focus:ring-2 ${
                    joinError
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-200 focus:border-violet-500 focus:ring-violet-500/20'
                  }`}
                />
              </div>
              <GradientButton type="submit" disabled={isJoining} className="min-h-[44px]">
                {isJoining ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Joining...</span>
                  </>
                ) : (
                  <>
                    <span>Join Event</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </GradientButton>
            </form>
          </div>

          {joinError ? (
            <p
              role="alert"
              className="mt-3 flex items-center gap-1.5 text-xs font-medium text-rose-600"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{joinError}</span>
            </p>
          ) : null}

          {joinSuccessMsg ? (
            <p
              role="status"
              className="mt-3 flex items-center gap-1.5 text-xs font-medium text-emerald-700"
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{joinSuccessMsg}</span>
            </p>
          ) : null}
        </GlassCard>

        {/* Live Poll Section */}
        {events.length > 0 ? (
          <section aria-label="Live event polling" className="space-y-3">
            {events.length > 1 ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label
                  htmlFor="live-poll-event-select"
                  className="text-xs font-semibold text-slate-600"
                >
                  Select joined event for live poll:
                </label>
                <select
                  id="live-poll-event-select"
                  value={livePollEventId}
                  onChange={(e) => setLivePollEventId(e.target.value)}
                  className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-violet-500 focus:outline-none"
                >
                  {events.map((evt) => (
                    <option key={evt.id} value={evt.id}>
                      {evt.title} ({evt.eventCode})
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <ParticipantLivePollCard
              eventId={activeLivePollEvent?.id}
              eventTitle={activeLivePollEvent?.title}
            />

            <ParticipantLiveQuizCard
              eventId={activeLivePollEvent?.id}
              eventTitle={activeLivePollEvent?.title}
            />
          </section>
        ) : null}

        {/* Joined Events List */}
        <section aria-label="Joined events" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Joined Events
              </h2>
              <p className="text-xs text-slate-500">
                Sessions you have registered for using an event code or QR link
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Filter joined events"
              className="inline-flex items-center gap-1 rounded-xl bg-slate-200/70 p-1"
            >
              {['all', 'live', 'upcoming', 'completed'].map((tab) => {
                const active = statusFilter === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStatusFilter(tab)}
                    className={`min-h-[32px] rounded-lg px-3 py-1 text-xs font-medium capitalize whitespace-nowrap transition-colors ${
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

          {isLoading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {[1, 2].map((skeleton) => (
                <GlassCard key={skeleton} padding="md">
                  <div className="space-y-3">
                    <div className="h-4 w-48 rounded bg-slate-200 animate-pulse" />
                    <div className="h-3 w-64 rounded bg-slate-100 animate-pulse" />
                    <div className="h-3 w-32 rounded bg-slate-100 animate-pulse" />
                  </div>
                </GlassCard>
              ))}
            </div>
          ) : events.length === 0 ? (
            <GlassCard padding="lg" className="text-center space-y-2 py-10">
              <p className="font-display text-base font-semibold text-slate-900">
                You have not joined any events yet
              </p>
              <p className="mx-auto max-w-md text-xs text-slate-500">
                Enter an event code above or scan an organizer&apos;s QR code to add
                an upcoming or live session here.
              </p>
            </GlassCard>
          ) : visibleEvents.length === 0 ? (
            <GlassCard padding="lg" className="text-center space-y-3 py-8">
              <p className="text-sm font-semibold text-slate-900">
                No {statusFilter} joined events
              </p>
              <GradientButton
                type="button"
                variant="secondary"
                onClick={() => setStatusFilter('all')}
              >
                Show All Joined Events
              </GradientButton>
            </GlassCard>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {visibleEvents.map((evt) => (
                <GlassCard key={evt.id} padding="md">
                  <div className="flex h-full flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-base font-semibold text-slate-900">
                          {evt.title}
                        </h3>
                        <span className="font-mono text-xs font-semibold text-violet-700 shrink-0">
                          {evt.eventCode}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600">
                        Host: {evt.organizer?.name || 'Organizer'} ·{' '}
                        <span className="capitalize font-medium">{evt.status}</span>
                        {!evt.isActive ? ' · Inactive' : ''}
                      </p>

                      <p className="flex items-center gap-1.5 text-xs text-slate-500">
                        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{evt.location}</span>
                      </p>

                      <p className="text-xs text-slate-500">
                        {formatEventDateRange(evt.startDate, evt.endDate)}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t border-slate-200/70 pt-3">
                      <span className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums text-slate-600">
                        <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        <span>{evt.participantCount || 0} attendees</span>
                      </span>

                      <div className="flex items-center gap-2">
                        <Link
                          to={`/participant/events/${evt.id}`}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg pulse-gradient-bg px-3 py-1 text-xs font-semibold text-white hover:opacity-95 transition-opacity"
                        >
                          <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Live Poll</span>
                        </Link>
                        <button
                          type="button"
                          disabled={isLoadingDetails}
                          onClick={() => handleOpenDetails(evt.id)}
                          className="inline-flex min-h-[34px] items-center rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:border-violet-300 hover:text-violet-700 transition-colors"
                        >
                          Details
                        </button>
                      </div>
                    </div>
                  </div>
                </GlassCard>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Public Event Details Modal */}
      {selectedEvent ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="public-event-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setSelectedEvent(null)}
            aria-hidden="true"
          />
          <GlassCard padding="lg" className="relative z-10 w-full max-w-lg bg-white space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 pb-4">
              <div>
                <p className="font-mono text-xs font-semibold text-violet-700">
                  {selectedEvent.eventCode} ·{' '}
                  <span className="capitalize">{selectedEvent.status}</span>
                </p>
                <h2
                  id="public-event-title"
                  className="mt-1 font-display text-lg font-semibold text-slate-900"
                >
                  {selectedEvent.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                aria-label="Close event details"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm text-slate-600">
              {selectedEvent.description ? (
                <p className="leading-relaxed text-slate-700">
                  {selectedEvent.description}
                </p>
              ) : (
                <p className="text-xs text-slate-400">No description provided.</p>
              )}

              <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs">
                <p>
                  <span className="font-semibold text-slate-800">Host:</span>{' '}
                  {selectedEvent.organizer?.name || 'Organizer'}
                </p>
                <p>
                  <span className="font-semibold text-slate-800">Location:</span>{' '}
                  {selectedEvent.location}
                </p>
                <p>
                  <span className="font-semibold text-slate-800">Starts:</span>{' '}
                  {formatEventDate(selectedEvent.startDate)}
                </p>
                <p>
                  <span className="font-semibold text-slate-800">Ends:</span>{' '}
                  {formatEventDate(selectedEvent.endDate)}
                </p>
                <p className="font-mono tabular-nums">
                  <span className="font-sans font-semibold text-slate-800">
                    Participants:
                  </span>{' '}
                  {selectedEvent.participantCount || 0}
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <GradientButton
                type="button"
                variant="secondary"
                onClick={() => setSelectedEvent(null)}
              >
                Close
              </GradientButton>
            </div>
          </GlassCard>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
