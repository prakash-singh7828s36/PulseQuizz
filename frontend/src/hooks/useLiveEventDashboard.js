import { useCallback, useEffect, useState } from 'react';
import api, { extractApiError } from '../api/axios';
import { useEventSocket } from './useEventSocket';

function computeQaCounts(questions = []) {
  const counts = {
    total: questions.length,
    pending: 0,
    approved: 0,
    answered: 0,
    rejected: 0,
  };
  for (const q of questions) {
    if (counts[q.status] !== undefined) {
      counts[q.status] += 1;
    }
  }
  return counts;
}

function sortQa(list = []) {
  return [...list].sort((a, b) => {
    if (Boolean(b.isPinned) !== Boolean(a.isPinned)) {
      return Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
    }
    if (Boolean(b.isHighlighted) !== Boolean(a.isHighlighted)) {
      return Number(Boolean(b.isHighlighted)) - Number(Boolean(a.isHighlighted));
    }
    if ((b.upvotesCount || 0) !== (a.upvotesCount || 0)) {
      return (b.upvotesCount || 0) - (a.upvotesCount || 0);
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

function upsertQa(list, incoming) {
  if (!incoming?.id) return list;
  const exists = list.some((q) => q.id === incoming.id);
  const next = exists
    ? list.map((q) => (q.id === incoming.id ? { ...q, ...incoming } : q))
    : [incoming, ...list];
  return sortQa(next);
}

export function useLiveEventDashboard(eventId) {
  const [event, setEvent] = useState(null);
  const [stats, setStats] = useState({
    connectedParticipants: 0,
    totalRegisteredParticipants: 0,
    totalPolls: 0,
    totalVotes: 0,
    totalQuizzes: 0,
    quizParticipation: 0,
    totalQuizParticipants: 0,
    pendingQuestions: 0,
    approvedQuestions: 0,
    answeredQuestions: 0,
    rejectedQuestions: 0,
    totalQuestions: 0,
  });
  const [polls, setPolls] = useState([]);
  const [activePoll, setActivePoll] = useState(null);
  const [quizzes, setQuizzes] = useState([]);
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [qaQuestions, setQaQuestions] = useState([]);
  const [qaCounts, setQaCounts] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    answered: 0,
    rejected: 0,
  });
  const [recentActivity, setRecentActivity] = useState([]);
  const [timerSeconds, setTimerSeconds] = useState(0);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const appendActivity = useCallback((id, type, message) => {
    setRecentActivity((prev) => {
      if (prev.some((entry) => entry.id === id)) return prev;
      return [{ id, type, message, timestamp: new Date().toISOString() }, ...prev].slice(0, 12);
    });
  }, []);

  const fetchDashboard = useCallback(async () => {
    if (!eventId) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);
    try {
      const response = await api.get(`/events/${eventId}/live-dashboard`);
      const data = response.data || {};
      setEvent(data.event || null);
      if (data.stats) setStats(data.stats);
      setPolls(data.polls || []);
      setActivePoll(data.activePoll || null);
      setQuizzes(data.quizzes || []);
      setActiveQuiz(data.activeQuiz || null);
      setQaQuestions(data.qaQuestions || []);
      if (data.qaCounts) setQaCounts(data.qaCounts);
      setRecentActivity(data.recentActivity || []);

      if (
        data.activeQuiz?.status === 'active' &&
        data.activeQuiz?.questionStatus === 'open' &&
        data.activeQuiz?.questionEndsAt
      ) {
        setTimerSeconds(
          Math.max(0, Math.ceil((new Date(data.activeQuiz.questionEndsAt).getTime() - Date.now()) / 1000)),
        );
      } else {
        setTimerSeconds(0);
      }
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to load live event control center.'));
    } finally {
      setIsLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const applyQaList = useCallback((updater) => {
    setQaQuestions((prev) => {
      const next = updater(prev);
      const nextCounts = computeQaCounts(next);
      setQaCounts(nextCounts);
      setStats((s) => ({
        ...s,
        pendingQuestions: nextCounts.pending,
        approvedQuestions: nextCounts.approved,
        answeredQuestions: nextCounts.answered,
        rejectedQuestions: nextCounts.rejected,
        totalQuestions: nextCounts.total,
      }));
      return next;
    });
  }, []);

  const { isConnected, isRoomJoined } = useEventSocket(eventId, {
    onReconnected: () => {
      fetchDashboard();
    },
    onPresenceUpdated: (payload) => {
      if (typeof payload?.connectedParticipants !== 'number') return;
      setStats((prev) => ({
        ...prev,
        connectedParticipants: payload.connectedParticipants,
      }));
    },
    onEventParticipantJoined: (payload) => {
      if (typeof payload?.totalRegisteredParticipants === 'number') {
        setStats((prev) => ({
          ...prev,
          totalRegisteredParticipants: payload.totalRegisteredParticipants,
        }));
      }
      appendActivity(
        `join-${payload?.serverNow || Date.now()}`,
        'participant_joined',
        'A participant joined the event',
      );
    },
    onEventStarted: (payload) => {
      setEvent((prev) => (prev ? { ...prev, status: 'live' } : prev));
      appendActivity(`ev-live-${payload?.serverNow || ''}`, 'event_status', 'Event went live');
    },
    onEventEnded: (payload) => {
      setEvent((prev) => (prev ? { ...prev, status: 'completed' } : prev));
      setActivePoll(null);
      setActiveQuiz(null);
      setTimerSeconds(0);
      appendActivity(`ev-ended-${payload?.serverNow || ''}`, 'event_status', 'Event ended');
    },
    onEventStatusUpdated: (payload) => {
      if (!payload?.status) return;
      setEvent((prev) => (prev ? { ...prev, status: payload.status } : prev));
    },
    onPollActivated: (payload) => {
      if (!payload?.poll) return;
      const nextPoll = { ...payload.poll, results: payload.results || payload.poll.results };
      setActivePoll(nextPoll);
      setPolls((prev) => {
        const exists = prev.some((p) => p.id === nextPoll.id);
        return exists
          ? prev.map((p) => (p.id === nextPoll.id ? { ...p, ...nextPoll } : p))
          : [nextPoll, ...prev];
      });
      appendActivity(`poll-act-${nextPoll.id}`, 'poll', `Poll activated: "${nextPoll.question}"`);
    },
    onPollClosed: (payload) => {
      if (!payload?.poll) return;
      const closedPoll = { ...payload.poll, results: payload.results || payload.poll.results };
      setActivePoll((prev) => (prev?.id === closedPoll.id ? null : prev));
      setPolls((prev) =>
        prev.map((p) => (p.id === closedPoll.id ? { ...p, ...closedPoll, status: 'closed' } : p)),
      );
      appendActivity(`poll-cls-${closedPoll.id}`, 'poll', `Poll closed: "${closedPoll.question}"`);
    },
    onPollVoteUpdated: (payload) => {
      if (!payload?.pollId) return;
      setPolls((prev) => {
        const next = prev.map((p) =>
          p.id === payload.pollId
            ? { ...p, results: payload.results || p.results }
            : p,
        );
        const sumVotes = next.reduce((acc, p) => acc + Number(p.results?.totalVotes || 0), 0);
        setStats((s) => ({ ...s, totalVotes: sumVotes }));
        return next;
      });
      setActivePoll((prev) =>
        prev && prev.id === payload.pollId
          ? { ...prev, results: payload.results || prev.results }
          : prev,
      );
      appendActivity(
        `vote-${payload.pollId}-${payload.totalVotes}`,
        'poll_vote',
        `Poll votes reached ${payload.totalVotes}`,
      );
    },
    onQuizStarted: (payload) => {
      if (!payload?.quiz) return;
      fetchDashboard();
      appendActivity(`quiz-start-${payload.quiz.id}`, 'quiz', `Quiz started: "${payload.quiz.title}"`);
    },
    onQuizQuestion: (payload) => {
      if (!payload?.quiz) return;
      setActiveQuiz((prev) =>
        prev
          ? {
              ...prev,
              status: 'active',
              currentQuestionIndex: payload.questionIndex,
              questionStatus: 'open',
              questionEndsAt: payload.questionEndsAt,
            }
          : prev,
      );
      setTimerSeconds(payload.remainingSeconds ?? 0);
    },
    onQuizTimer: (payload) => {
      if (typeof payload?.remainingSeconds === 'number') {
        setTimerSeconds(payload.remainingSeconds);
      }
    },
    onQuizAnswerReceived: (payload) => {
      if (!payload?.quizId) return;
      setActiveQuiz((prev) =>
        prev && prev.id === payload.quizId
          ? {
              ...prev,
              progress: {
                totalParticipantsAttempted:
                  payload.totalParticipantsAttempted ?? prev.progress?.totalParticipantsAttempted ?? 0,
                answeredCurrentCount:
                  payload.answeredCount ?? prev.progress?.answeredCurrentCount ?? 0,
              },
            }
          : prev,
      );
      if (typeof payload.totalParticipantsAttempted === 'number') {
        setStats((s) => ({
          ...s,
          quizParticipation: payload.totalParticipantsAttempted,
        }));
      }
    },
    onQuizQuestionEnded: (payload) => {
      if (!payload?.quizId) return;
      setTimerSeconds(0);
      setActiveQuiz((prev) =>
        prev && prev.id === payload.quizId
          ? {
              ...prev,
              questionStatus: 'closed',
              leaderboard: payload.leaderboard || prev.leaderboard,
            }
          : prev,
      );
    },
    onLeaderboardUpdated: (payload) => {
      if (!payload?.quizId || !payload?.leaderboard) return;
      setActiveQuiz((prev) =>
        prev && prev.id === payload.quizId
          ? { ...prev, leaderboard: payload.leaderboard }
          : prev,
      );
    },
    onQuizCompleted: (payload) => {
      if (!payload?.quiz?.id) return;
      setTimerSeconds(0);
      setActiveQuiz((prev) => (prev?.id === payload.quiz.id ? null : prev));
      setQuizzes((prev) =>
        prev.map((q) =>
          q.id === payload.quiz.id
            ? {
                ...q,
                status: 'completed',
                questionStatus: 'closed',
                leaderboard: payload.leaderboard || q.leaderboard,
              }
            : q,
        ),
      );
      appendActivity(
        `quiz-end-${payload.quiz.id}`,
        'quiz',
        `Quiz completed: "${payload.quiz.title}"`,
      );
    },
    onQaQuestionNew: (payload) => {
      if (!payload?.question) return;
      applyQaList((prev) => upsertQa(prev, payload.question));
      appendActivity(
        `qa-new-${payload.question.id}`,
        'qa_question',
        `New Q&A submitted: "${payload.question.questionText.slice(0, 55)}"`,
      );
    },
    onQaQuestionApproved: (payload) => {
      if (!payload?.question) return;
      applyQaList((prev) => upsertQa(prev, payload.question));
    },
    onQaQuestionRejected: (payload) => {
      if (!payload?.question) return;
      applyQaList((prev) => upsertQa(prev, payload.question));
    },
    onQaQuestionUpvoted: (payload) => {
      if (!payload?.question) return;
      applyQaList((prev) => upsertQa(prev, payload.question));
    },
    onQaQuestionPinned: (payload) => {
      if (!payload?.question) return;
      applyQaList((prev) =>
        sortQa(
          prev.map((q) =>
            q.id === payload.question.id
              ? { ...q, ...payload.question, isPinned: true }
              : { ...q, isPinned: false },
          ),
        ),
      );
    },
    onQaQuestionUnpinned: (payload) => {
      if (!payload?.question) return;
      applyQaList((prev) => upsertQa(prev, { ...payload.question, isPinned: false }));
    },
    onQaQuestionHighlighted: (payload) => {
      if (!payload?.question) return;
      applyQaList((prev) => upsertQa(prev, payload.question));
    },
    onQaQuestionAnswered: (payload) => {
      if (!payload?.question) return;
      applyQaList((prev) => upsertQa(prev, payload.question));
      appendActivity(
        `qa-ans-${payload.question.id}`,
        'qa_question',
        `Q&A answered: "${payload.question.questionText.slice(0, 55)}"`,
      );
    },
    onQaQuestionsUpdated: (payload) => {
      if (!payload) return;
      if (payload.action === 'deleted' && payload.questionId) {
        applyQaList((prev) => prev.filter((q) => q.id !== payload.questionId));
        return;
      }
      if (payload.question) {
        applyQaList((prev) => upsertQa(prev, payload.question));
      }
    },
  });

  return {
    event,
    setEvent,
    stats,
    polls,
    activePoll,
    quizzes,
    activeQuiz,
    qaQuestions,
    qaCounts,
    recentActivity,
    timerSeconds,
    isConnected,
    isRoomJoined,
    isLoading,
    loadError,
    refetch: fetchDashboard,
  };
}
