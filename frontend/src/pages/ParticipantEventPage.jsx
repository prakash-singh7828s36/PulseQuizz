import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CalendarCheck,
  CheckCircle2,
  Home,
  Loader2,
  MapPin,
  QrCode,
  Radio,
  Users,
} from 'lucide-react';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { GlassCard } from '../components/common/GlassCard';
import { GradientButton } from '../components/common/GradientButton';
import { LiveNotifications } from '../components/common/LiveNotifications';
import { ParticipantLivePollCard } from '../components/polls/ParticipantLivePollCard';
import { ParticipantLiveQuizCard } from '../components/quizzes/ParticipantLiveQuizCard';
import { ParticipantLiveQaCard } from '../components/qa/ParticipantLiveQaCard';
import api, { extractApiError } from '../api/axios';
import { formatEventDateRange } from '../utils/dateFormat';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useEventSocket } from '../hooks/useEventSocket';
import { useLiveNotifications } from '../hooks/useLiveNotifications';

const NAV_ITEMS = [
  { id: 'home', label: 'Participant Home', icon: <Home className="h-4 w-4" />, to: '/participant' },
  { id: 'live-event', label: 'Live Event Room', icon: <CalendarCheck className="h-4 w-4" /> },
  { id: 'qr-join', label: 'QR / Code Entry', icon: <QrCode className="h-4 w-4" />, to: '/join' },
];

const STATUS_DISPLAY = {
  live: { label: 'Live Now', classes: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  upcoming: { label: 'Upcoming', classes: 'border-indigo-200 bg-indigo-50 text-indigo-700' },
  draft: { label: 'Draft', classes: 'border-amber-200 bg-amber-50 text-amber-700' },
  completed: { label: 'Event Ended', classes: 'border-slate-200 bg-slate-100 text-slate-700' },
  cancelled: { label: 'Cancelled', classes: 'border-rose-200 bg-rose-50 text-rose-700' },
};

export function ParticipantEventPage() {
  useDocumentTitle('Live Event');

  const { id } = useParams();
  const [event, setEvent] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const fetchEvent = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const response = await api.get(`/events/${id}/public`);
      const loaded = response.data?.event || null;
      if (loaded && !loaded.alreadyJoined) {
        setLoadError('Join this event with its code or QR link before entering its live poll room.');
        setEvent(null);
      } else {
        setEvent(loaded);
      }
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to load event details.'));
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchEvent();
  }, [fetchEvent]);

  const { connectedParticipants, isConnected } = useEventSocket(event?.id, {
    onReconnected: () => {
      fetchEvent();
    },
    onEventStarted: () => {
      setEvent((prev) => (prev ? { ...prev, status: 'live' } : prev));
    },
    onEventEnded: () => {
      setEvent((prev) => (prev ? { ...prev, status: 'completed' } : prev));
    },
    onEventStatusUpdated: (payload) => {
      if (!payload?.status) return;
      setEvent((prev) => (prev ? { ...prev, status: payload.status } : prev));
    },
    onEventParticipantJoined: (payload) => {
      if (typeof payload?.totalRegisteredParticipants !== 'number') return;
      setEvent((prev) =>
        prev ? { ...prev, participantCount: payload.totalRegisteredParticipants } : prev,
      );
    },
  });

  const { notifications, dismissNotification } = useLiveNotifications(event?.id);

  const statusMeta = STATUS_DISPLAY[event?.status] || STATUS_DISPLAY.upcoming;
  const isEventEnded = event?.status === 'completed';
  const liveConnectedCount =
    connectedParticipants > 0 ? connectedParticipants : event?.connectedParticipants || 0;

  return (
    <DashboardLayout
      roleLabel="Participant"
      pageTitle={event?.title || 'Live Event Room'}
      breadcrumb="Participant Workspace · Live Event"
      navItems={NAV_ITEMS}
      activeNavId="live-event"
      onSelectNav={() => {}}
      headerAction={
        <Link
          to="/participant"
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Dashboard</span>
        </Link>
      }
    >
      {isLoading ? (
        <GlassCard padding="lg" className="text-center py-14 space-y-3">
          <Loader2 className="mx-auto h-6 w-6 animate-spin text-violet-600" aria-hidden="true" />
          <p className="text-sm text-slate-600">Entering event room...</p>
        </GlassCard>
      ) : loadError ? (
        <GlassCard padding="lg" className="space-y-4">
          <div className="flex items-center gap-2 text-rose-700">
            <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <p className="font-semibold text-sm">{loadError}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <GradientButton to="/participant" variant="secondary">
              Back to Participant Dashboard
            </GradientButton>
            <GradientButton to="/join">Join Event</GradientButton>
          </div>
        </GlassCard>
      ) : event ? (
        <div className="space-y-6">
          <LiveNotifications notifications={notifications} onDismiss={dismissNotification} />

          <GlassCard padding="lg">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-violet-700">
                    {event.eventCode}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${statusMeta.classes}`}
                  >
                    <Radio className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{statusMeta.label}</span>
                  </span>
                  {isConnected ? (
                    <span className="text-xs text-slate-500">Live updates active</span>
                  ) : null}
                </div>

                <h2 className="font-display text-xl font-semibold text-slate-900">
                  {event.title}
                </h2>
                {event.description ? (
                  <p className="text-sm text-slate-600 max-w-2xl">{event.description}</p>
                ) : null}
              </div>

              <div className="space-y-1 text-xs text-slate-600 sm:text-right shrink-0">
                <p className="flex items-center gap-1.5 sm:justify-end">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <span>{event.location}</span>
                </p>
                <p>{formatEventDateRange(event.startDate, event.endDate)}</p>
                <p className="inline-flex items-center gap-1.5 font-mono tabular-nums text-slate-700 sm:justify-end">
                  <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <span>
                    {liveConnectedCount} live · {event.participantCount || 0} joined
                  </span>
                </p>
              </div>
            </div>
          </GlassCard>

          {isEventEnded ? (
            <GlassCard
              padding="lg"
              data-testid="event-ended-banner"
              className="border-slate-300/80 bg-slate-50/90"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-slate-700" aria-hidden="true" />
                  <div className="space-y-1">
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      This event has ended
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-600">
                      The organizer has concluded this session. Live voting, quiz submissions,
                      and new question submissions are now closed, while published results remain
                      available below.
                    </p>
                  </div>
                </div>
                <GradientButton to="/participant" variant="secondary" className="shrink-0">
                  Back to My Events
                </GradientButton>
              </div>
            </GlassCard>
          ) : null}

          <ParticipantLivePollCard eventId={event.id} eventTitle={event.title} />
          <ParticipantLiveQuizCard eventId={event.id} eventTitle={event.title} />
          <ParticipantLiveQaCard eventId={event.id} eventTitle={event.title} />
        </div>
      ) : null}
    </DashboardLayout>
  );
}
