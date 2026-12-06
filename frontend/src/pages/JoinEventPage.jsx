import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Hash,
  Loader2,
  MapPin,
  QrCode,
} from 'lucide-react';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
import { GlassCard } from '../components/common/GlassCard';
import { GradientButton } from '../components/common/GradientButton';
import api, { extractApiError } from '../api/axios';
import { getDashboardPathByRole, useAuth } from '../context/AuthContext';
import { formatEventDateRange } from '../utils/dateFormat';
import { normalizeEventCode, validateEventCode } from '../utils/validation';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function JoinEventPage() {
  useDocumentTitle('Join Event');

  const [searchParams] = useSearchParams();
  const { user, isAuthenticated, isLoading } = useAuth();

  const initialCode = normalizeEventCode(searchParams.get('code') || '');

  const [eventCode, setEventCode] = useState(initialCode);
  const [error, setError] = useState(null);
  const [apiError, setApiError] = useState(null);
  const [isJoining, setIsJoining] = useState(false);
  const [scannerPreviewOpen, setScannerPreviewOpen] = useState(false);
  const [joinedEvent, setJoinedEvent] = useState(null);

  useEffect(() => {
    const codeFromUrl = normalizeEventCode(searchParams.get('code') || '');
    if (codeFromUrl) {
      setEventCode(codeFromUrl);
      setError(null);
    }
  }, [searchParams]);

  const currentRedirect = eventCode
    ? `/join?code=${encodeURIComponent(eventCode)}`
    : '/join';

  const handleJoinSubmit = async (e) => {
    e.preventDefault();
    setApiError(null);

    const cleaned = normalizeEventCode(eventCode);
    const validationError = validateEventCode(cleaned);

    if (validationError) {
      setError(validationError);
      setJoinedEvent(null);
      return;
    }

    if (!isAuthenticated || !user) {
      setApiError('Sign in with a participant account to join this event.');
      return;
    }

    if (user.role !== 'participant') {
      setApiError(
        `Signed in as ${user.role}. Only participant accounts can join events as attendees.`,
      );
      return;
    }

    setError(null);
    setIsJoining(true);

    try {
      const response = await api.post('/events/join', { eventCode: cleaned });
      setJoinedEvent(response.data?.event || null);
    } catch (err) {
      setJoinedEvent(null);
      setApiError(extractApiError(err, 'Unable to join event with that code.'));
    } finally {
      setIsJoining(false);
    }
  };

  return (
    <div className="pulse-ambient-canvas min-h-screen flex flex-col">
      <Navbar />

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-4 py-10 sm:px-6 sm:py-14">
        <div className="mx-auto max-w-xl text-center space-y-2.5">
          <p className="text-sm font-semibold text-violet-700">Participant Entry</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
            Join a live event in seconds
          </h1>
          <p className="text-sm sm:text-base text-slate-600">
            Enter the room code shared by your organizer or open this page directly
            from an event QR code.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-12">
          <GlassCard padding="lg" className="md:col-span-7 flex flex-col justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Enter Event Code
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Enter the 4–10 character code provided by your host.
              </p>

              {initialCode ? (
                <div className="mt-3 rounded-xl border border-violet-200 bg-violet-50/70 px-3.5 py-2.5 text-xs text-violet-900">
                  Event code <span className="font-mono font-semibold">{initialCode}</span>{' '}
                  prefilled from link.
                </div>
              ) : null}

              {!isLoading && !isAuthenticated ? (
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/90 p-3.5 text-xs text-slate-700 space-y-2.5">
                  <p className="font-medium text-slate-900">
                    Participant sign-in is required to record your attendance.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      to={`/login?redirect=${encodeURIComponent(currentRedirect)}`}
                      className="inline-flex min-h-[34px] items-center rounded-lg bg-slate-900 px-3 py-1.5 font-medium text-white hover:bg-slate-800 transition-colors"
                    >
                      Sign In
                    </Link>
                    <Link
                      to={`/register?redirect=${encodeURIComponent(currentRedirect)}`}
                      className="inline-flex min-h-[34px] items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-800 hover:bg-slate-100 transition-colors"
                    >
                      Create Participant Account
                    </Link>
                  </div>
                </div>
              ) : null}

              {!isLoading && isAuthenticated && user && user.role !== 'participant' ? (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/90 p-3.5 text-xs text-amber-950 space-y-2">
                  <p>
                    You are currently signed in as <span className="font-semibold">{user.role}</span>.
                    Participant accounts are required to join events.
                  </p>
                  <Link
                    to={getDashboardPathByRole(user.role)}
                    className="inline-flex font-semibold text-amber-900 underline"
                  >
                    Return to your workspace
                  </Link>
                </div>
              ) : null}

              <form onSubmit={handleJoinSubmit} noValidate className="mt-5 space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="event-code-input"
                    className="block text-sm font-medium text-slate-800"
                  >
                    Event code
                  </label>
                  <div className="relative">
                    <span
                      className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400"
                      aria-hidden="true"
                    >
                      <Hash className="h-4 w-4" />
                    </span>
                    <input
                      id="event-code-input"
                      type="text"
                      inputMode="text"
                      autoCapitalize="characters"
                      autoComplete="off"
                      placeholder="e.g. X7K9P2"
                      value={eventCode}
                      onChange={(e) => {
                        setEventCode(normalizeEventCode(e.target.value));
                        if (error) setError(null);
                        if (apiError) setApiError(null);
                      }}
                      aria-invalid={Boolean(error)}
                      aria-describedby={error ? 'event-code-error' : undefined}
                      className={`w-full min-h-[48px] rounded-xl bg-white pl-10 pr-4 font-mono text-base font-semibold tracking-wider text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 border transition-colors focus:outline-none focus:ring-2 ${
                        error
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                          : 'border-slate-200 hover:border-slate-300 focus:border-violet-500 focus:ring-violet-500/20'
                      }`}
                    />
                  </div>
                  {error ? (
                    <p
                      id="event-code-error"
                      role="alert"
                      className="flex items-center gap-1.5 text-xs font-medium text-rose-600"
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{error}</span>
                    </p>
                  ) : null}
                </div>

                {apiError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/90 p-3 text-xs font-medium text-rose-800"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                    <span>{apiError}</span>
                  </div>
                ) : null}

                <GradientButton
                  type="submit"
                  disabled={isJoining}
                  className="w-full min-h-[46px]"
                >
                  {isJoining ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Joining Event...</span>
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

            {joinedEvent ? (
              <div
                role="status"
                className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/90 p-4 text-sm text-emerald-950"
              >
                <div className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="font-semibold text-slate-900">
                      Joined {joinedEvent.title}
                    </p>
                    <p className="text-xs text-slate-600">
                      Host: {joinedEvent.organizer?.name || 'Organizer'} ·{' '}
                      <span className="capitalize">{joinedEvent.status}</span> ·{' '}
                      <span className="font-mono tabular-nums">
                        {joinedEvent.participantCount}
                      </span>{' '}
                      participants
                    </p>
                    <p className="flex items-center gap-1 text-xs text-slate-600">
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {joinedEvent.location} ·{' '}
                        {formatEventDateRange(joinedEvent.startDate, joinedEvent.endDate)}
                      </span>
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Link
                        to={`/participant/events/${joinedEvent.id}`}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg pulse-gradient-bg px-3 py-1.5 text-xs font-medium text-white hover:opacity-95 transition-opacity"
                      >
                        <span>Open Live Poll Room</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                      <Link
                        to="/participant"
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 transition-colors"
                      >
                        <span>Participant Dashboard</span>
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </GlassCard>

          <GlassCard padding="lg" className="md:col-span-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Scan QR Code
                </h2>
                <QrCode className="h-5 w-5 text-violet-600" aria-hidden="true" />
              </div>
              <p className="text-sm text-slate-600">
                Scanning an organizer&apos;s QR code opens this page with the event
                code prefilled automatically.
              </p>

              <div className="relative flex aspect-square max-h-[220px] w-full flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-950/95 p-5 text-center text-white overflow-hidden">
                <span className="absolute top-4 left-4 h-5 w-5 rounded-tl-md border-t-2 border-l-2 border-violet-400" />
                <span className="absolute top-4 right-4 h-5 w-5 rounded-tr-md border-t-2 border-r-2 border-pink-400" />
                <span className="absolute bottom-4 left-4 h-5 w-5 rounded-bl-md border-b-2 border-l-2 border-indigo-400" />
                <span className="absolute bottom-4 right-4 h-5 w-5 rounded-br-md border-b-2 border-r-2 border-pink-400" />

                {scannerPreviewOpen ? (
                  <div className="space-y-2 px-3">
                    <Camera className="mx-auto h-8 w-8 text-pink-300" aria-hidden="true" />
                    <p className="text-xs font-semibold text-white">
                      Native Camera QR Support
                    </p>
                    <p className="text-xs leading-relaxed text-slate-300">
                      Use your mobile camera app to scan an event QR code and open{' '}
                      <span className="font-mono text-pink-200">/join?code=...</span>{' '}
                      directly, or enter the code on the left.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <QrCode className="mx-auto h-14 w-14 text-slate-200" aria-hidden="true" />
                    <p className="text-xs text-slate-300">
                      QR deep-link entry ready
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-5 space-y-2">
              <GradientButton
                type="button"
                variant="secondary"
                onClick={() => setScannerPreviewOpen((prev) => !prev)}
                className="w-full"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span>
                  {scannerPreviewOpen ? 'Close QR Instructions' : 'How QR Joining Works'}
                </span>
              </GradientButton>
              <p className="text-center text-xs text-slate-500">
                QR codes link to <span className="font-mono">/join?code=...</span> with zero private tokens
              </p>
            </div>
          </GlassCard>
        </div>
      </main>

      <Footer />
    </div>
  );
}
