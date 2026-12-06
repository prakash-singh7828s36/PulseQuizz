import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  MessageSquare,
  QrCode,
  Sparkles,
  Trophy,
  Vote,
} from 'lucide-react';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
import { GlassCard } from '../components/common/GlassCard';
import { GradientButton } from '../components/common/GradientButton';
import {
  HERO_PREVIEW_POLL,
  ILLUSTRATIVE_BENCHMARKS,
} from '../data/demoData';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const HERO_IMAGE_SRC = '/src/assets/images/conference_audience_stage_1796568148445.jpg';

export function LandingPage() {
  useDocumentTitle('Live Audience Engagement Platform');

  const [pollOptions, setPollOptions] = useState(HERO_PREVIEW_POLL.options);
  const [selectedOptionId, setSelectedOptionId] = useState(null);
  const [heroImageError, setHeroImageError] = useState(false);

  const totalVotes = pollOptions.reduce((sum, opt) => sum + opt.votes, 0);

  const handleVotePreview = (optionId) => {
    if (selectedOptionId === optionId) return;

    setPollOptions((prev) =>
      prev.map((opt) => {
        if (opt.id === optionId) {
          return { ...opt, votes: opt.votes + 1 };
        }
        if (opt.id === selectedOptionId) {
          return { ...opt, votes: Math.max(0, opt.votes - 1) };
        }
        return opt;
      }),
    );
    setSelectedOptionId(optionId);
  };

  return (
    <div className="pulse-ambient-canvas min-h-screen flex flex-col">
      <Navbar />

      <main className="flex-1">
        <section className="mx-auto max-w-7xl px-4 pt-12 pb-16 sm:px-6 sm:pt-16 sm:pb-24 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-6 space-y-6">
              <p className="text-sm font-semibold tracking-tight text-violet-700">
                Live Audience Engagement Platform
              </p>

              <h1
                className="font-display font-extrabold tracking-tight text-slate-900 text-balance leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 4.4vw, 3.75rem)' }}
              >
                Make Every{' '}
                <span className="pulse-gradient-text">Voice Count.</span>
              </h1>

              <p className="max-w-xl text-base sm:text-lg leading-relaxed text-slate-600">
                Run live polls, interactive quizzes, moderated Q&amp;A sessions, and
                real-time voting from one clean workspace. Participants join any room
                in seconds with a QR code or short event code.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <GradientButton to="/register">
                  <span>Get Started</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </GradientButton>

                <a
                  href="#features"
                  className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-200 bg-white/90 px-5 py-2.5 text-sm font-medium text-slate-800 shadow-xs transition-colors duration-150 hover:border-slate-300 hover:bg-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 focus-visible:ring-offset-2"
                >
                  Explore Features
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 text-xs sm:text-sm text-slate-500">
                <Link
                  to="/join"
                  className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-violet-700 transition-colors"
                >
                  <QrCode className="h-4 w-4 text-violet-600" aria-hidden="true" />
                  <span>Join with an event code</span>
                </Link>
                <span aria-hidden="true">·</span>
                <span>No app download required</span>
                <span aria-hidden="true">·</span>
                <span>Desktop, tablet &amp; mobile</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <GlassCard padding="lg" className="relative overflow-hidden">
                <div className="flex items-center justify-between gap-4 border-b border-slate-200/70 pb-4">
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      Interactive Preview · Event Code{' '}
                      <span className="font-mono font-semibold text-violet-700">
                        {HERO_PREVIEW_POLL.eventCode}
                      </span>
                    </p>
                    <h2 className="mt-1 font-display text-base sm:text-lg font-semibold text-slate-900">
                      {HERO_PREVIEW_POLL.question}
                    </h2>
                  </div>
                </div>

                <div className="mt-5 space-y-3" role="group" aria-label="Interactive poll preview">
                  {pollOptions.map((option) => {
                    const pct = totalVotes > 0 ? Math.round((option.votes / totalVotes) * 100) : 0;
                    const isSelected = selectedOptionId === option.id;

                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => handleVotePreview(option.id)}
                        className={`group relative w-full overflow-hidden rounded-xl border p-3.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 ${
                          isSelected
                            ? 'border-violet-400 bg-violet-50/40'
                            : 'border-slate-200/90 bg-white/80 hover:border-violet-300'
                        }`}
                      >
                        <div
                          className="pointer-events-none absolute inset-y-0 left-0 bg-gradient-to-r from-indigo-500/12 via-violet-500/12 to-pink-500/12 transition-[width] duration-300 ease-out"
                          style={{ width: `${pct}%` }}
                          aria-hidden="true"
                        />
                        <div className="relative flex items-center justify-between gap-3">
                          <span className="flex items-center gap-2 text-sm font-medium text-slate-800">
                            {isSelected ? (
                              <CheckCircle2
                                className="h-4 w-4 shrink-0 text-violet-600"
                                aria-hidden="true"
                              />
                            ) : null}
                            <span>{option.label}</span>
                          </span>
                          <span className="font-mono text-xs font-semibold tabular-nums text-slate-700 shrink-0">
                            {pct}%
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3.5 text-xs text-slate-500">
                  <span className="font-mono tabular-nums">
                    {totalVotes} illustrative responses
                  </span>
                  <span>Click any option to preview live updates</span>
                </div>
              </GlassCard>
            </div>
          </div>
        </section>

        <section
          id="features"
          className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8"
        >
          <div className="max-w-2xl space-y-3">
            <p className="text-sm font-semibold text-violet-700">Core Activities</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              Four focused ways to turn passive listeners into active participants
            </h2>
            <p className="text-base text-slate-600">
              Every session type is built for zero-friction mobile participation and
              clear presenter readability on stage.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-12">
            <GlassCard className="lg:col-span-7 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500/15 to-violet-500/15 text-indigo-700">
                  <BarChart3 className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-display text-xl font-semibold text-slate-900">
                    Live Polls
                  </h3>
                  <p className="text-sm sm:text-base leading-relaxed text-slate-600">
                    Gauge room consensus in seconds with single-choice, multi-select,
                    and rating scales. Results animate smoothly as responses arrive so
                    speakers can adapt mid-session.
                  </p>
                </div>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-200/70 pt-4 text-xs text-slate-500">
                <span>Multiple choice</span>
                <span aria-hidden="true">·</span>
                <span>Rating scales</span>
                <span aria-hidden="true">·</span>
                <span>Instant bar charts</span>
              </div>
            </GlassCard>

            <GlassCard className="lg:col-span-5 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/15 to-pink-500/15 text-violet-700">
                  <Trophy className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-display text-xl font-semibold text-slate-900">
                    Live Quizzes
                  </h3>
                  <p className="text-sm sm:text-base leading-relaxed text-slate-600">
                    Energize workshops and training sessions with timed trivia rounds,
                    accuracy scoring, and friendly podium leaderboards.
                  </p>
                </div>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-200/70 pt-4 text-xs text-slate-500">
                <span>Countdown timers</span>
                <span aria-hidden="true">·</span>
                <span>Leaderboards</span>
                <span aria-hidden="true">·</span>
                <span>Knowledge checks</span>
              </div>
            </GlassCard>

            <GlassCard className="lg:col-span-5 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500/15 to-rose-500/15 text-pink-700">
                  <MessageSquare className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-display text-xl font-semibold text-slate-900">
                    Audience Q&amp;A
                  </h3>
                  <p className="text-sm sm:text-base leading-relaxed text-slate-600">
                    Let attendees submit questions quietly from their phones and upvote
                    the topics that matter most, while moderators keep the queue clear.
                  </p>
                </div>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-200/70 pt-4 text-xs text-slate-500">
                <span>Peer upvoting</span>
                <span aria-hidden="true">·</span>
                <span>Moderation queue</span>
                <span aria-hidden="true">·</span>
                <span>Anonymous option</span>
              </div>
            </GlassCard>

            <GlassCard className="lg:col-span-7 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500/15 to-indigo-500/15 text-blue-700">
                  <Vote className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-display text-xl font-semibold text-slate-900">
                    Structured Voting
                  </h3>
                  <p className="text-sm sm:text-base leading-relaxed text-slate-600">
                    Run fair proposal ballots, pitch-night scoring, and community
                    decisions with clear participation tallies and transparent final
                    outcomes.
                  </p>
                </div>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-200/70 pt-4 text-xs text-slate-500">
                <span>Proposal ballots</span>
                <span aria-hidden="true">·</span>
                <span>Ranked choices</span>
                <span aria-hidden="true">·</span>
                <span>Clean tally breakdown</span>
              </div>
            </GlassCard>
          </div>
        </section>

        <section
          id="how-it-works"
          className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8"
        >
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            <div className="lg:col-span-6 overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-900 relative min-h-[300px]">
              {!heroImageError ? (
                <img
                  src={HERO_IMAGE_SRC}
                  alt="Conference audience participating on smartphones during a live keynote presentation"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImageError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full min-h-[300px] w-full flex-col items-center justify-center bg-gradient-to-br from-indigo-950 via-violet-900 to-pink-900 p-8 text-center text-white">
                  <Sparkles className="h-8 w-8 text-pink-300" aria-hidden="true" />
                  <p className="mt-3 font-display text-lg font-semibold">
                    Live Stage &amp; Audience Connection
                  </p>
                </div>
              )}
              <div
                className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent"
                aria-hidden="true"
              />
              <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                <p className="text-xs font-medium text-indigo-200">
                  Built for rooms of 10 or 10,000
                </p>
                <p className="mt-1 font-display text-lg font-semibold">
                  Keep every attendee engaged from the front row to remote viewers.
                </p>
              </div>
            </div>

            <div className="lg:col-span-6 flex flex-col justify-center">
              <GlassCard padding="lg" className="h-full flex flex-col justify-between">
                <div>
                  <p className="text-sm font-semibold text-violet-700">How It Works</p>
                  <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                    Launch an interactive session in three steps
                  </h2>

                  <ol className="mt-6 divide-y divide-slate-200/80">
                    <li className="py-4 first:pt-0">
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        01. Create your event workspace
                      </h3>
                      <p className="mt-1 text-sm leading-relaxed text-slate-600">
                        Set up polls, quiz rounds, Q&amp;A rooms, or voting ballots from
                        the Organizer Dashboard in under a minute.
                      </p>
                    </li>
                    <li className="py-4">
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        02. Share the QR code or short event code
                      </h3>
                      <p className="mt-1 text-sm leading-relaxed text-slate-600">
                        Display a clean room code like{' '}
                        <span className="font-mono text-xs font-semibold text-violet-700">
                          PULSE26
                        </span>{' '}
                        or let participants scan the stage QR entry card directly in
                        their browser.
                      </p>
                    </li>
                    <li className="py-4 last:pb-0">
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        03. Collect responses and display outcomes live
                      </h3>
                      <p className="mt-1 text-sm leading-relaxed text-slate-600">
                        Watch participation climb with clear visual breakdowns,
                        moderated questions, and immediate voting summaries.
                      </p>
                    </li>
                  </ol>
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-3 pt-2">
                  <GradientButton to="/organizer">
                    <span>Preview Organizer Dashboard</span>
                  </GradientButton>
                  <GradientButton to="/join" variant="secondary">
                    <span>Try Join Event Flow</span>
                  </GradientButton>
                </div>
              </GlassCard>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <GlassCard padding="lg">
            <div className="flex flex-col gap-2 border-b border-slate-200/80 pb-6 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                  Engagement Benchmarks
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Illustrative platform engagement values for live sessions and workshops.
                </p>
              </div>
              <p className="text-xs font-medium text-slate-500">
                Clearly labelled illustrative metrics
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {ILLUSTRATIVE_BENCHMARKS.map((item) => (
                <div key={item.id} className="space-y-1">
                  <p className="font-display text-3xl font-extrabold tracking-tight tabular-nums pulse-gradient-text">
                    {item.value}
                  </p>
                  <p className="text-sm font-semibold text-slate-900">{item.label}</p>
                  <p className="text-xs text-slate-500">{item.context}</p>
                </div>
              ))}
            </div>
          </GlassCard>
        </section>

        <section className="mx-auto max-w-7xl px-4 pt-6 pb-20 sm:px-6 lg:px-8">
          <div className="pulse-gradient-bg rounded-3xl px-6 py-12 text-center text-white shadow-lg shadow-indigo-500/20 sm:px-12">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance">
              Ready to host a more responsive session?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm sm:text-base text-indigo-100">
              Explore the organizer console, switch to the participant workspace, or
              test the instant event-code join experience.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/register"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-white px-6 py-2.5 text-sm font-semibold text-slate-900 shadow-sm transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                Create Free Account
              </Link>
              <Link
                to="/join"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/35 bg-white/10 px-6 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20 whitespace-nowrap shrink-0"
              >
                Join an Event
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
