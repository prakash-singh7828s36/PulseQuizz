import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Loader2,
  Pencil,
  Play,
  Plus,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import api, { extractApiError } from '../../api/axios';
import { useEventSocket } from '../../hooks/useEventSocket';
import { GlassCard } from '../common/GlassCard';
import { GradientButton } from '../common/GradientButton';
import { FormField } from '../common/FormField';
import { PollResultsBars } from './PollResultsBars';

const DEFAULT_OPTIONS = ['', ''];

export function OrganizerPollsSection({ eventId, eventStatus, isEventActive, readOnly = false }) {
  const [polls, setPolls] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [actionMessage, setActionMessage] = useState(null);
  const [busyPollId, setBusyPollId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPoll, setEditingPoll] = useState(null);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [allowMultipleAnswers, setAllowMultipleAnswers] = useState(false);
  const [showResults, setShowResults] = useState(true);
  const [formError, setFormError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const fetchPolls = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const response = await api.get(`/polls/event/${eventId}`);
      setPolls(response.data?.polls || []);
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to load polls for this event.'));
    } finally {
      setIsLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    fetchPolls();
  }, [fetchPolls]);

  const applyPollResults = useCallback((pollId, results) => {
    if (!pollId || !results) return;
    setPolls((prev) =>
      prev.map((poll) =>
        poll.id === pollId
          ? {
              ...poll,
              results,
            }
          : poll,
      ),
    );
  }, []);

  useEventSocket(eventId, {
    onPollActivated: (payload) => {
      if (!payload?.poll) return;
      setPolls((prev) =>
        prev.map((poll) =>
          poll.id === payload.poll.id
            ? { ...payload.poll, results: payload.results || poll.results }
            : poll,
        ),
      );
    },
    onPollClosed: (payload) => {
      if (!payload?.poll) return;
      setPolls((prev) =>
        prev.map((poll) =>
          poll.id === payload.poll.id
            ? { ...payload.poll, results: payload.results || poll.results }
            : poll,
        ),
      );
    },
    onPollVoteUpdated: (payload) => {
      if (payload?.results) {
        applyPollResults(payload.pollId, payload.results);
      }
    },
    onPollResults: (payload) => {
      if (payload?.results) {
        applyPollResults(payload.pollId, payload.results);
      }
    },
  });

  const hasActivePoll = polls.some((p) => p.status === 'active');

  const openCreateModal = () => {
    setEditingPoll(null);
    setQuestion('');
    setOptions(['', '']);
    setAllowMultipleAnswers(false);
    setShowResults(true);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (poll) => {
    setEditingPoll(poll);
    setQuestion(poll.question || '');
    setOptions(poll.options?.length >= 2 ? [...poll.options] : ['', '']);
    setAllowMultipleAnswers(Boolean(poll.allowMultipleAnswers));
    setShowResults(Boolean(poll.showResults));
    setFormError(null);
    setModalOpen(true);
  };

  const handleOptionChange = (index, value) => {
    setOptions((prev) => prev.map((opt, idx) => (idx === index ? value : opt)));
  };

  const handleAddOption = () => {
    if (options.length >= 6) return;
    setOptions((prev) => [...prev, '']);
  };

  const handleRemoveOption = (index) => {
    if (options.length <= 2) return;
    setOptions((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSavePoll = async (e) => {
    e.preventDefault();
    setFormError(null);

    const trimmedQuestion = question.trim();
    if (trimmedQuestion.length < 3) {
      setFormError('Poll question must be at least 3 characters.');
      return;
    }

    const trimmedOptions = options.map((o) => o.trim());
    if (trimmedOptions.some((o) => !o)) {
      setFormError('Please fill in all answer options or remove blank ones.');
      return;
    }
    if (trimmedOptions.length < 2 || trimmedOptions.length > 6) {
      setFormError('Polls must have between 2 and 6 options.');
      return;
    }
    if (new Set(trimmedOptions.map((o) => o.toLowerCase())).size !== trimmedOptions.length) {
      setFormError('Answer options must be distinct.');
      return;
    }

    setIsSaving(true);
    setActionError(null);
    setActionMessage(null);

    try {
      if (editingPoll) {
        const response = await api.patch(`/polls/${editingPoll.id}`, {
          question: trimmedQuestion,
          options: trimmedOptions,
          allowMultipleAnswers,
          showResults,
        });
        const updated = response.data?.poll;
        if (updated) {
          setPolls((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        }
        setActionMessage('Draft poll updated.');
      } else {
        const response = await api.post('/polls', {
          eventId,
          question: trimmedQuestion,
          options: trimmedOptions,
          allowMultipleAnswers,
          showResults,
        });
        const created = response.data?.poll;
        if (created) {
          setPolls((prev) => [created, ...prev]);
        }
        setActionMessage('Poll created as draft.');
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(extractApiError(err, 'Unable to save poll.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleActivate = async (pollId) => {
    setBusyPollId(pollId);
    setActionError(null);
    setActionMessage(null);
    try {
      const response = await api.patch(`/polls/${pollId}/activate`);
      const updated = response.data?.poll;
      if (updated) {
        setPolls((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      }
      setActionMessage('Poll is now live for joined participants.');
    } catch (err) {
      setActionError(extractApiError(err, 'Unable to activate poll.'));
    } finally {
      setBusyPollId(null);
    }
  };

  const handleClosePoll = async (pollId) => {
    setBusyPollId(pollId);
    setActionError(null);
    setActionMessage(null);
    try {
      const response = await api.patch(`/polls/${pollId}/close`);
      const updated = response.data?.poll;
      if (updated) {
        setPolls((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      }
      setActionMessage('Poll closed. Final results saved.');
    } catch (err) {
      setActionError(extractApiError(err, 'Unable to close poll.'));
    } finally {
      setBusyPollId(null);
    }
  };

  const handleDeletePoll = async (pollId) => {
    setBusyPollId(pollId);
    setActionError(null);
    setActionMessage(null);
    try {
      await api.delete(`/polls/${pollId}`);
      setPolls((prev) => prev.filter((p) => p.id !== pollId));
      setConfirmDeleteId(null);
      setActionMessage('Draft poll deleted.');
    } catch (err) {
      setActionError(extractApiError(err, 'Unable to delete draft poll.'));
    } finally {
      setBusyPollId(null);
    }
  };

  const canActivateEvent =
    isEventActive && !['completed', 'cancelled'].includes(eventStatus);

  return (
    <GlassCard padding="lg" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Live Polls &amp; Voting
          </h2>
          <p className="text-xs text-slate-500">
            Create draft polls, launch one live poll at a time, and watch responses update in real time.
          </p>
        </div>

        {!readOnly ? (
          <GradientButton type="button" onClick={openCreateModal}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create Poll</span>
          </GradientButton>
        ) : null}
      </div>

      {actionError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/90 p-3 text-xs font-medium text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      ) : null}

      {actionMessage ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 p-3 text-xs font-medium text-emerald-800"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{actionMessage}</span>
        </div>
      ) : null}

      {isLoading ? (
        <div className="py-10 text-center space-y-2">
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-violet-600" aria-hidden="true" />
          <p className="text-xs text-slate-500">Loading event polls...</p>
        </div>
      ) : loadError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-4 text-xs text-rose-800 flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button type="button" onClick={fetchPolls} className="font-semibold underline">
            Retry
          </button>
        </div>
      ) : polls.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300/80 bg-slate-50/50 p-8 text-center space-y-3">
          <BarChart3 className="mx-auto h-8 w-8 text-violet-500" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-display text-sm font-semibold text-slate-900">
              No polls created for this event yet
            </p>
            <p className="text-xs text-slate-500">
              Add a single-choice or multiple-choice poll to engage joined participants live.
            </p>
          </div>
          {!readOnly ? (
            <GradientButton type="button" variant="secondary" onClick={openCreateModal}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create First Poll</span>
            </GradientButton>
          ) : null}
        </div>
      ) : (
        <div className="space-y-4">
          {polls.map((poll) => {
            const isBusy = busyPollId === poll.id;
            const totalVotes = poll.results?.totalVotes || 0;

            return (
              <div
                key={poll.id}
                className={`rounded-2xl border p-5 space-y-4 transition-colors ${
                  poll.status === 'active'
                    ? 'border-violet-300 bg-violet-50/40'
                    : 'border-slate-200/80 bg-white/75'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`font-semibold uppercase tracking-wide ${
                          poll.status === 'active'
                            ? 'text-emerald-700'
                            : poll.status === 'closed'
                              ? 'text-slate-500'
                              : 'text-amber-700'
                        }`}
                      >
                        {poll.status}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-slate-600">
                        {poll.allowMultipleAnswers ? 'Multiple choice' : 'Single choice'}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-slate-600">
                        {poll.showResults ? 'Live results visible' : 'Results hidden until closed'}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-700">
                        {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
                      </span>
                    </div>

                    <h3 className="font-display text-base font-semibold text-slate-900">
                      {poll.question}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {poll.status === 'draft' && !readOnly ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openEditModal(poll)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:border-violet-300 hover:text-violet-700"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy || hasActivePoll || !canActivateEvent}
                          title={
                            hasActivePoll
                              ? 'Close the active poll first'
                              : !canActivateEvent
                                ? 'Event must be active and not completed/cancelled'
                                : 'Launch this poll live'
                          }
                          onClick={() => handleActivate(poll.id)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg pulse-gradient-bg px-3 py-1 text-xs font-semibold text-white shadow-xs hover:opacity-95 disabled:opacity-45"
                        >
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Activate</span>
                        </button>

                        {confirmDeleteId === poll.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeletePoll(poll.id)}
                              className="inline-flex min-h-[34px] items-center rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-xs font-medium text-slate-500 hover:text-slate-800"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(poll.id)}
                            aria-label="Delete draft poll"
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        )}
                      </>
                    ) : null}

                    {poll.status === 'active' ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleClosePoll(poll.id)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                      >
                        <Square className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Close Poll</span>
                      </button>
                    ) : null}
                  </div>
                </div>

                {poll.status === 'draft' ? (
                  <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {poll.options.map((opt, idx) => (
                      <li
                        key={`${poll.id}-opt-${idx}`}
                        className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs text-slate-700"
                      >
                        <span className="font-mono font-semibold text-slate-400 mr-2">
                          {idx + 1}.
                        </span>
                        <span>{opt}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <PollResultsBars results={poll.results} showWinner />
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Poll Modal */}
      {modalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="poll-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs"
            onClick={() => setModalOpen(false)}
            aria-hidden="true"
          />

          <GlassCard padding="lg" className="relative z-10 w-full max-w-lg bg-white max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
              <div>
                <h3 id="poll-modal-title" className="font-display text-lg font-semibold text-slate-900">
                  {editingPoll ? 'Edit Draft Poll' : 'Create Live Poll'}
                </h3>
                <p className="text-xs text-slate-500">
                  Add 2 to 6 distinct answer options. New polls start in draft.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close poll dialog"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSavePoll} noValidate className="mt-4 space-y-4">
              {formError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/90 p-3 text-xs font-medium text-rose-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              ) : null}

              <FormField
                id="poll-question-input"
                label="Poll question"
                placeholder="e.g. Which topic should we cover next?"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-medium text-slate-800">
                    Answer options ({options.length}/6)
                  </label>
                  {options.length < 6 ? (
                    <button
                      type="button"
                      onClick={handleAddOption}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:text-violet-900"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Option</span>
                    </button>
                  ) : null}
                </div>

                <div className="space-y-2">
                  {options.map((optionValue, idx) => (
                    <div key={`modal-opt-${idx}`} className="flex items-center gap-2">
                      <span className="w-5 text-center font-mono text-xs font-semibold text-slate-400">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        value={optionValue}
                        onChange={(e) => handleOptionChange(idx, e.target.value)}
                        placeholder={`Option ${idx + 1}`}
                        aria-label={`Option ${idx + 1}`}
                        className="flex-1 min-h-[42px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                      />
                      {options.length > 2 ? (
                        <button
                          type="button"
                          onClick={() => handleRemoveOption(idx)}
                          aria-label={`Remove option ${idx + 1}`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs">
                <label className="flex items-center gap-2.5 cursor-pointer text-slate-800">
                  <input
                    type="checkbox"
                    checked={allowMultipleAnswers}
                    onChange={(e) => setAllowMultipleAnswers(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                  />
                  <span>Allow participants to select multiple options</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer text-slate-800">
                  <input
                    type="checkbox"
                    checked={showResults}
                    onChange={(e) => setShowResults(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                  />
                  <span>Show live vote breakdown to participants while poll is active</span>
                </label>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <GradientButton
                  type="button"
                  variant="secondary"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </GradientButton>
                <GradientButton type="submit" disabled={isSaving}>
                  {isSaving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>{editingPoll ? 'Save Changes' : 'Create Poll'}</span>
                  )}
                </GradientButton>
              </div>
            </form>
          </GlassCard>
        </div>
      ) : null}
    </GlassCard>
  );
}
