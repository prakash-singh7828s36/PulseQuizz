import { useCallback, useEffect, useRef, useState } from 'react';
import { useEventSocket } from './useEventSocket';

const MAX_SEEN_KEYS = 200;
const MAX_VISIBLE_NOTIFICATIONS = 4;

export function useLiveNotifications(eventId, { enabled = true } = {}) {
  const [notifications, setNotifications] = useState([]);
  const seenKeysRef = useRef(new Set());
  const timersRef = useRef(new Map());

  const dismissNotification = useCallback((id) => {
    const timerId = timersRef.current.get(id);
    if (timerId) {
      clearTimeout(timerId);
      timersRef.current.delete(id);
    }
    setNotifications((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearNotifications = useCallback(() => {
    for (const timerId of timersRef.current.values()) {
      clearTimeout(timerId);
    }
    timersRef.current.clear();
    setNotifications([]);
  }, []);

  const pushNotification = useCallback(
    ({ dedupeKey, type, title, message, autoDismissMs = 7000 }) => {
      if (!enabled || !dedupeKey) return;
      if (seenKeysRef.current.has(dedupeKey)) return;

      seenKeysRef.current.add(dedupeKey);
      if (seenKeysRef.current.size > MAX_SEEN_KEYS) {
        const oldestKey = seenKeysRef.current.values().next().value;
        seenKeysRef.current.delete(oldestKey);
      }

      const id = `${dedupeKey}-${Date.now()}`;
      const entry = {
        id,
        dedupeKey,
        type,
        title,
        message,
        timestamp: new Date().toISOString(),
      };

      setNotifications((prev) => [entry, ...prev].slice(0, MAX_VISIBLE_NOTIFICATIONS));

      if (autoDismissMs > 0) {
        const timerId = setTimeout(() => {
          timersRef.current.delete(id);
          setNotifications((prev) => prev.filter((item) => item.id !== id));
        }, autoDismissMs);
        timersRef.current.set(id, timerId);
      }
    },
    [enabled],
  );

  useEffect(() => {
    return () => {
      for (const timerId of timersRef.current.values()) {
        clearTimeout(timerId);
      }
      timersRef.current.clear();
    };
  }, []);

  useEventSocket(enabled ? eventId : null, {
    onPollActivated: (payload) => {
      const poll = payload?.poll;
      if (!poll?.id) return;
      pushNotification({
        dedupeKey: `poll-activated:${poll.id}:${poll.startsAt || ''}`,
        type: 'poll',
        title: 'Live Poll Started',
        message: poll.question,
      });
    },
    onPollClosed: (payload) => {
      const poll = payload?.poll;
      if (!poll?.id) return;
      pushNotification({
        dedupeKey: `poll-closed:${poll.id}:${poll.endsAt || ''}`,
        type: 'poll',
        title: 'Live Poll Closed',
        message: poll.question,
      });
    },
    onQuizQuestion: (payload) => {
      const quizId = payload?.quiz?.id;
      const qIdx = payload?.questionIndex;
      if (!quizId || typeof qIdx !== 'number') return;
      pushNotification({
        dedupeKey: `quiz-question:${quizId}:${qIdx}`,
        type: 'quiz',
        title: `Quiz Question ${qIdx + 1}`,
        message: payload.question?.questionText || payload.quiz?.title || 'New quiz question is live.',
      });
    },
    onQuizCompleted: (payload) => {
      const quiz = payload?.quiz;
      if (!quiz?.id) return;
      pushNotification({
        dedupeKey: `quiz-completed:${quiz.id}`,
        type: 'quiz',
        title: 'Quiz Completed',
        message: `${quiz.title} finished. Leaderboard updated.`,
      });
    },
    onQaQuestionApproved: (payload) => {
      const q = payload?.question;
      if (!q?.id) return;
      pushNotification({
        dedupeKey: `qa-approved:${q.id}`,
        type: 'qa',
        title: 'Q&A Question Approved',
        message: q.questionText,
      });
    },
    onQaQuestionAnswered: (payload) => {
      const q = payload?.question;
      if (!q?.id) return;
      pushNotification({
        dedupeKey: `qa-answered:${q.id}:${q.answeredAt || ''}`,
        type: 'qa',
        title: 'Organizer Answered Q&A',
        message: q.questionText,
      });
    },
    onEventStarted: (payload) => {
      const id = payload?.eventId || eventId;
      pushNotification({
        dedupeKey: `event-started:${id}:${payload?.serverNow?.slice(0, 16) || ''}`,
        type: 'event',
        title: 'Event Is Live',
        message: payload?.event?.title
          ? `${payload.event.title} is now live.`
          : 'The organizer started the live event.',
      });
    },
    onEventEnded: (payload) => {
      const id = payload?.eventId || eventId;
      pushNotification({
        dedupeKey: `event-ended:${id}`,
        type: 'event_ended',
        title: 'Event Ended',
        message: payload?.event?.title
          ? `${payload.event.title} has concluded.`
          : 'The organizer has ended this event.',
      });
    },
  });

  return {
    notifications,
    dismissNotification,
    clearNotifications,
  };
}
