import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Download,
  LayoutDashboard,
  Loader2,
  QrCode,
  Save,
  Trash2,
  Users,
} from 'lucide-react';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { GlassCard } from '../components/common/GlassCard';
import { GradientButton } from '../components/common/GradientButton';
import { FormField } from '../components/common/FormField';
import { OrganizerPollsSection } from '../components/polls/OrganizerPollsSection';
import { OrganizerQuizzesSection } from '../components/quizzes/OrganizerQuizzesSection';
import { OrganizerQaSection } from '../components/qa/OrganizerQaSection';
import api, { extractApiError } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { formatEventDateRange, toDateTimeLocalValue } from '../utils/dateFormat';
import { isSafeHttpUrl, isSafeQrDataUrl } from '../utils/validation';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const STATUS_OPTIONS = ['draft', 'upcoming', 'live', 'completed', 'cancelled'];

export function OrganizerEventDetailsPage() {
  useDocumentTitle('Event Details');

  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [event, setEvent] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [formState, setFormState] = useState({
    title: '',
    description: '',
    location: '',
    startDate: '',
    endDate: '',
    coverImage: '',
    status: 'upcoming',
  });
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState(null);
  const [saveError, setSaveError] = useState(null);

  const [copiedType, setCopiedType] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const isAdmin = user?.role === 'admin';
  const backRoute = isAdmin ? '/admin' : '/organizer';

  const navItems = isAdmin
    ? [
        { id: 'back', label: 'Admin Dashboard', icon: <LayoutDashboard className="h-4 w-4" />, to: '/admin' },
        ...(id ? [{ id: 'analytics', label: 'Analytics & Reports', icon: <BarChart3 className="h-4 w-4" />, to: `/organizer/events/${id}/analytics` }] : []),
      ]
    : [
        { id: 'back', label: 'Organizer Dashboard', icon: <LayoutDashboard className="h-4 w-4" />, to: '/organizer' },
        { id: 'details', label: 'Event Details', icon: <Calendar className="h-4 w-4" /> },
        ...(id ? [{ id: 'analytics', label: 'Analytics & Reports', icon: <BarChart3 className="h-4 w-4" />, to: `/organizer/events/${id}/analytics` }] : []),
        { id: 'join-view', label: 'Join Event View', icon: <QrCode className="h-4 w-4" />, to: '/join' },
      ];

  const fetchDetails = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const response = await api.get(`/events/${id}`);
      const loaded = response.data?.event;
      setEvent(loaded);
      if (loaded) {
        setFormState({
          title: loaded.title || '',
          description: loaded.description || '',
          location: loaded.location || '',
          startDate: toDateTimeLocalValue(loaded.startDate),
          endDate: toDateTimeLocalValue(loaded.endDate),
          coverImage: loaded.coverImage || '',
          status: loaded.status || 'upcoming',
        });
      }
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to load event details.'));
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchDetails();
  }, [fetchDetails]);

  const clientJoinUrl = event
    ? `${window.location.origin}/join?code=${encodeURIComponent(event.eventCode)}`
    : '';

  const handleCopy = async (text, type) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      setSaveError('Clipboard copy failed. You can copy the text manually.');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaveError(null);
    setSaveMessage(null);

    if (formState.title.trim().length < 3) {
      setSaveError('Event title must be at least 3 characters.');
      return;
    }
    if (formState.location.trim().length < 2) {
      setSaveError('Location must be at least 2 characters.');
      return;
    }

    const parsedStart = new Date(formState.startDate);
    const parsedEnd = new Date(formState.endDate);
    if (Number.isNaN(parsedStart.getTime()) || Number.isNaN(parsedEnd.getTime())) {
      setSaveError('Please provide valid start and end dates.');
      return;
    }
    if (parsedEnd.getTime() <= parsedStart.getTime()) {
      setSaveError('End date must be after start date.');
      return;
    }
    if (formState.coverImage.trim() && !isSafeHttpUrl(formState.coverImage)) {
      setSaveError('Cover image must be a valid http or https URL.');
      return;
    }

    setIsSaving(true);
    try {
      const response = await api.patch(`/events/${id}`, {
        title: formState.title.trim(),
        description: formState.description.trim(),
        location: formState.location.trim(),
        startDate: parsedStart.toISOString(),
        endDate: parsedEnd.toISOString(),
        coverImage: formState.coverImage.trim(),
        status: formState.status,
      });

      const updated = response.data?.event;
      if (updated) {
        setEvent(updated);
      }
      setSaveMessage('Event details saved.');
    } catch (err) {
      setSaveError(extractApiError(err, 'Unable to update event.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleStatusUpdate = async (nextStatus) => {
    setSaveError(null);
    setSaveMessage(null);
    try {
      const response = await api.patch(`/events/${id}/status`, { status: nextStatus });
      const updated = response.data?.event;
      if (updated) {
        setEvent(updated);
        setFormState((prev) => ({ ...prev, status: updated.status }));
        setSaveMessage(`Event status updated to ${updated.status}.`);
      }
    } catch (err) {
      setSaveError(extractApiError(err, 'Unable to update status.'));
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await api.delete(`/events/${id}`);
      navigate(backRoute, { replace: true });
    } catch (err) {
      setSaveError(extractApiError(err, 'Unable to delete event.'));
      setIsDeleting(false);
    }
  };

  return (
    <DashboardLayout
      roleLabel={isAdmin ? 'Admin' : 'Organizer'}
      pageTitle={event?.title || 'Event Details'}
      breadcrumb={`${isAdmin ? 'Admin' : 'Organizer'} Workspace · Event Details`}
      navItems={navItems}
      activeNavId="details"
      onSelectNav={() => {}}
      headerAction={
        <div className="flex flex-wrap items-center gap-2">
          {event?.id ? (
            <>
              <Link
                to={`/organizer/events/${event.id}/live`}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl pulse-gradient-bg px-4 py-2 text-xs font-semibold text-white shadow-xs hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
              >
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Live Control Center</span>
              </Link>
              <Link
                to={`/organizer/events/${event.id}/analytics`}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-violet-300 hover:text-violet-700 transition-colors whitespace-nowrap shrink-0"
              >
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Analytics</span>
              </Link>
            </>
          ) : null}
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
      {isLoading ? (
        <GlassCard padding="lg" className="text-center py-14 space-y-3">
          <Loader2 className="mx-auto h-6 w-6 animate-spin text-violet-600" aria-hidden="true" />
          <p className="text-sm text-slate-600">Loading event details...</p>
        </GlassCard>
      ) : loadError ? (
        <GlassCard padding="lg" className="space-y-4">
          <div className="flex items-center gap-2 text-rose-700">
            <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <p className="font-semibold text-sm">{loadError}</p>
          </div>
          <GradientButton to={backRoute} variant="secondary">
            Return to Dashboard
          </GradientButton>
        </GlassCard>
      ) : event ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Edit Event Form */}
          <div className="lg:col-span-7 space-y-6">
            <GlassCard padding="lg">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    Event Configuration
                  </h2>
                  <p className="text-xs text-slate-500">
                    {formatEventDateRange(event.startDate, event.endDate)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <label htmlFor="detail-status-select" className="text-xs font-medium text-slate-600">
                    Status:
                  </label>
                  <select
                    id="detail-status-select"
                    value={formState.status}
                    onChange={(e) => handleStatusUpdate(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold capitalize text-slate-800 focus:border-violet-500 focus:outline-none"
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {saveError ? (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/90 p-3 text-xs font-medium text-rose-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                  <span>{saveError}</span>
                </div>
              ) : null}

              {saveMessage ? (
                <div
                  role="status"
                  className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 p-3 text-xs font-medium text-emerald-800"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>{saveMessage}</span>
                </div>
              ) : null}

              <form onSubmit={handleSave} noValidate className="mt-5 space-y-4">
                <FormField
                  id="edit-title"
                  label="Event title"
                  value={formState.title}
                  onChange={(e) => setFormState((p) => ({ ...p, title: e.target.value }))}
                />

                <div className="space-y-1.5">
                  <label htmlFor="edit-description" className="block text-sm font-medium text-slate-800">
                    Description
                  </label>
                  <textarea
                    id="edit-description"
                    rows={3}
                    value={formState.description}
                    onChange={(e) => setFormState((p) => ({ ...p, description: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                  />
                </div>

                <FormField
                  id="edit-location"
                  label="Location"
                  value={formState.location}
                  onChange={(e) => setFormState((p) => ({ ...p, location: e.target.value }))}
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField
                    id="edit-start"
                    label="Start date & time"
                    type="datetime-local"
                    value={formState.startDate}
                    onChange={(e) => setFormState((p) => ({ ...p, startDate: e.target.value }))}
                  />
                  <FormField
                    id="edit-end"
                    label="End date & time"
                    type="datetime-local"
                    value={formState.endDate}
                    onChange={(e) => setFormState((p) => ({ ...p, endDate: e.target.value }))}
                  />
                </div>

                <FormField
                  id="edit-cover"
                  label="Cover image URL (optional)"
                  type="url"
                  value={formState.coverImage}
                  onChange={(e) => setFormState((p) => ({ ...p, coverImage: e.target.value }))}
                />

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/70">
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Delete Event</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={handleDelete}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                      >
                        {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setConfirmDelete(false)}
                        className="text-xs font-medium text-slate-600 hover:text-slate-900"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  <GradientButton type="submit" disabled={isSaving}>
                    {isSaving ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" aria-hidden="true" />
                        <span>Save Changes</span>
                      </>
                    )}
                  </GradientButton>
                </div>
              </form>
            </GlassCard>
          </div>

          {/* QR Code & Joining Info */}
          <div className="lg:col-span-5 space-y-6">
            <GlassCard padding="lg" className="space-y-5">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    Event Joining &amp; QR Code
                  </h2>
                  <p className="text-xs text-slate-500">
                    Share this code or QR with attendees
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums text-slate-700">
                  <Users className="h-4 w-4 text-violet-600" aria-hidden="true" />
                  <span>{event.participantCount || 0} joined</span>
                </span>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">Event Code</p>
                  <p className="font-mono text-2xl font-bold tracking-widest text-slate-900">
                    {event.eventCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(event.eventCode, 'code')}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-violet-300 hover:text-violet-700"
                >
                  {copiedType === 'code' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Code</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-white p-6">
                {isSafeQrDataUrl(event.qrCodeDataUrl) ? (
                  <img
                    src={event.qrCodeDataUrl}
                    alt={`QR code to join ${event.title}`}
                    className="h-52 w-52 rounded-xl"
                  />
                ) : (
                  <div className="flex h-52 w-52 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                    <QrCode className="h-16 w-16" aria-hidden="true" />
                  </div>
                )}
                <p className="mt-3 text-center text-xs text-slate-500 break-all">
                  {clientJoinUrl}
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <GradientButton
                  type="button"
                  variant="secondary"
                  onClick={() => handleCopy(clientJoinUrl, 'url')}
                  className="flex-1"
                >
                  {copiedType === 'url' ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-600" />
                      <span>Link Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      <span>Copy Join Link</span>
                    </>
                  )}
                </GradientButton>

                {isSafeQrDataUrl(event.qrCodeDataUrl) ? (
                  <a
                    href={event.qrCodeDataUrl}
                    download={`pulse-qr-${event.eventCode}.png`}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl pulse-gradient-bg px-4 py-2 text-sm font-medium text-white shadow-sm hover:opacity-95 whitespace-nowrap"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Download QR</span>
                  </a>
                ) : null}
              </div>

              {!event.isActive ? (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                  This event is currently deactivated by an administrator and cannot
                  be joined by participants.
                </p>
              ) : null}
            </GlassCard>
          </div>

          {/* Live Polls & Voting Management */}
          <div className="lg:col-span-12">
            <OrganizerPollsSection
              eventId={event.id}
              eventStatus={event.status}
              isEventActive={event.isActive}
              readOnly={isAdmin}
            />
          </div>

          {/* Live Quizzes & Leaderboard Management */}
          <div className="lg:col-span-12">
            <OrganizerQuizzesSection
              eventId={event.id}
              eventStatus={event.status}
              isEventActive={event.isActive}
              readOnly={isAdmin}
            />
          </div>

          {/* Live Q&A Moderation */}
          <div className="lg:col-span-12">
            <OrganizerQaSection eventId={event.id} readOnly={isAdmin} />
          </div>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
