import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Loader2,
  Lock,
  Radio,
  Send,
  Users,
} from 'lucide-react';
import api, { extractApiError } from '../../api/axios';
import { useEventSocket } from '../../hooks/useEventSocket';
import { GlassCard } from '../common/GlassCard';
import { GradientButton } from '../common/GradientButton';
import { PollResultsBars } from './PollResultsBars';

export function ParticipantLivePollCard({ eventId, eventTitle }) {
  const [activePoll, setActivePoll] = useState(null);
  const [recentClosedPoll, setRecentClosedPoll] = useState(null);
  const [selectedOptions, setSelectedOptions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [submitError, setSubmitError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchActivePoll = useCallback(async () => {
    if (!eventId) {
      setActivePoll(null);
      setRecentClosedPoll(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);
    setSubmitError(null);

    try {
      const response = await api.get(`/polls/event/${eventId}/active`);
      const loadedPoll = response.data?.poll || null;
      setActivePoll(loadedPoll);
      setRecentClosedPoll(response.data?.recentClosedPoll || null);
      setSelectedOptions(loadedPoll?.mySelectedOptions || []);
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to load live poll for this event.'));
      setActivePoll(null);
    } finally {
      setIsLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    fetchActivePoll();
  }, [fetchActivePoll]);

  const { isConnected } = useEventSocket(eventId, {
    onPollActivated: (payload) => {
      if (!payload?.poll) return;
      setActivePoll({
        ...payload.poll,
        hasVoted: false,
        mySelectedOptions: [],
        totalVotes: payload.results?.totalVotes || 0,
        participationCount: payload.results?.participationCount || 0,
        results: payload.results || null,
      });
      setRecentClosedPoll(null);
      setSelectedOptions([]);
      setSubmitError(null);
    },
    onPollClosed: (payload) => {
      if (!payload?.poll) return;
      setActivePoll((current) => {
        const myChoice =
          current && current.id === payload.poll.id
            ? current.mySelectedOptions || []
            : [];
        const voted =
          current && current.id === payload.poll.id ? Boolean(current.hasVoted) : false;

        setRecentClosedPoll({
          ...payload.poll,
          hasVoted: voted,
          mySelectedOptions: myChoice,
          results: payload.results || null,
        });
        return null;
      });
      setSelectedOptions([]);
    },
    onPollVoteUpdated: (payload) => {
      if (!payload?.pollId) return;
      setActivePoll((prev) => {
        if (!prev || prev.id !== payload.pollId) return prev;
        return {
          ...prev,
          totalVotes: payload.totalVotes ?? prev.totalVotes,
          participationCount: payload.participationCount ?? prev.participationCount,
          results: payload.results !== undefined ? payload.results : prev.results,
        };
      });
    },
    onPollResults: (payload) => {
      if (!payload?.pollId || !payload?.results) return;
      setActivePoll((prev) => {
        if (!prev || prev.id !== payload.pollId) return prev;
        return {
          ...prev,
          totalVotes: payload.results.totalVotes,
          participationCount: payload.results.participationCount,
          results: payload.results,
        };
      });
      setRecentClosedPoll((prev) => {
        if (!prev || prev.id !== payload.pollId) return prev;
        return {
          ...prev,
          results: payload.results,
        };
      });
    },
  });

  const handleToggleOption = (index) => {
    if (!activePoll || activePoll.hasVoted) return;
    setSubmitError(null);

    if (activePoll.allowMultipleAnswers) {
      setSelectedOptions((prev) =>
        prev.includes(index)
          ? prev.filter((item) => item !== index)
          : [...prev, index],
      );
    } else {
      setSelectedOptions([index]);
    }
  };

  const handleVoteSubmit = async (e) => {
    e.preventDefault();
    if (!activePoll || activePoll.hasVoted) return;

    if (selectedOptions.length === 0) {
      setSubmitError('Please select an answer before submitting your vote.');
      return;
    }

    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const response = await api.post(`/polls/${activePoll.id}/vote`, {
        selectedOptions,
      });

      const serverChoice = response.data?.mySelectedOptions || selectedOptions;
      const serverResults = response.data?.results;

      setActivePoll((prev) => {
        if (!prev || prev.id !== activePoll.id) return prev;
        return {
          ...prev,
          hasVoted: true,
          mySelectedOptions: serverChoice,
          totalVotes: response.data?.totalVotes ?? prev.totalVotes,
          participationCount:
            response.data?.participationCount ?? prev.participationCount,
          results: serverResults !== undefined ? serverResults : prev.results,
        };
      });
    } catch (err) {
      const message = extractApiError(err, 'Unable to record your vote.');
      setSubmitError(message);
      if (err?.response?.status === 409) {
        fetchActivePoll();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!eventId) {
    return null;
  }

  return (
    <GlassCard padding="lg" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-3.5">
        <div>
          <p className="text-xs font-semibold text-violet-700">
            Live Poll{eventTitle ? ` · ${eventTitle}` : ''}
          </p>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Audience Polling
          </h2>
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <Radio
            className={`h-3.5 w-3.5 ${isConnected ? 'text-emerald-600' : 'text-slate-400'}`}
            aria-hidden="true"
          />
          <span>{isConnected ? 'Real-time updates active' : 'Syncing room'}</span>
        </span>
      </div>

      {isLoading ? (
        <div className="py-10 text-center space-y-2">
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-violet-600" aria-hidden="true" />
          <p className="text-xs text-slate-500">Checking for live poll...</p>
        </div>
      ) : loadError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50/90 p-4 text-xs text-rose-800 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span>{loadError}</span>
          </span>
          <button type="button" onClick={fetchActivePoll} className="font-semibold underline">
            Retry
          </button>
        </div>
      ) : activePoll ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              {activePoll.allowMultipleAnswers
                ? 'Select one or more options'
                : 'Select one option'}
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-slate-600">
              <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span>{activePoll.totalVotes || 0} votes</span>
            </span>
          </div>

          <h3 className="font-display text-lg font-semibold text-slate-900">
            {activePoll.question}
          </h3>

          {!activePoll.hasVoted ? (
            <form onSubmit={handleVoteSubmit} className="space-y-4">
              <div className="space-y-2.5">
                {activePoll.options.map((optionText, idx) => {
                  const isChecked = selectedOptions.includes(idx);
                  return (
                    <label
                      key={`${activePoll.id}-choice-${idx}`}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 text-sm transition-colors ${
                        isChecked
                          ? 'border-violet-500 bg-violet-50/70 text-slate-900'
                          : 'border-slate-200 bg-white hover:border-violet-300 text-slate-700'
                      }`}
                    >
                      <input
                        type={activePoll.allowMultipleAnswers ? 'checkbox' : 'radio'}
                        name={`poll-${activePoll.id}`}
                        checked={isChecked}
                        onChange={() => handleToggleOption(idx)}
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
                disabled={isSubmitting || selectedOptions.length === 0}
                className="w-full sm:w-auto min-h-[44px]"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Submitting Vote...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>Submit Vote</span>
                  </>
                )}
              </GradientButton>
            </form>
          ) : (
            <div className="space-y-4">
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 p-3 text-xs font-medium text-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>Your vote has been recorded. Duplicate voting is locked.</span>
              </div>

              {activePoll.showResults && activePoll.results ? (
                <PollResultsBars
                  results={activePoll.results}
                  mySelectedOptions={activePoll.mySelectedOptions || []}
                  showWinner
                />
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs text-slate-600">
                  <Lock className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  <span>
                    Live percentages are hidden by the organizer and will appear here as soon as the poll closes.
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="rounded-2xl border border-dashed border-slate-300/80 bg-slate-50/60 p-7 text-center space-y-2">
            <BarChart3 className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
            <p className="font-display text-sm font-semibold text-slate-900">
              No poll is currently active
            </p>
            <p className="mx-auto max-w-md text-xs text-slate-500">
              Stay on this screen—new polls launched by the organizer will appear here automatically.
            </p>
          </div>

          {recentClosedPoll && recentClosedPoll.results ? (
            <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-500 uppercase tracking-wide">
                  Recently Closed Poll
                </span>
                <span className="font-mono tabular-nums text-slate-600">
                  {recentClosedPoll.results.totalVotes || 0} votes
                </span>
              </div>
              <p className="font-display text-sm font-semibold text-slate-900">
                {recentClosedPoll.question}
              </p>
              <PollResultsBars
                results={recentClosedPoll.results}
                mySelectedOptions={recentClosedPoll.mySelectedOptions || []}
                showWinner
              />
            </div>
          ) : null}
        </div>
      )}
    </GlassCard>
  );
}
