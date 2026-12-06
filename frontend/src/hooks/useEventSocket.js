import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getPulseSocket } from '../lib/socket';

export function useEventSocket(eventId, handlers = {}) {
  const { isAuthenticated } = useAuth();
  const [isConnected, setIsConnected] = useState(false);
  const [isRoomJoined, setIsRoomJoined] = useState(false);
  const [roomError, setRoomError] = useState(null);
  const [connectedParticipants, setConnectedParticipants] = useState(0);

  const handlersRef = useRef(handlers);
  const hasConnectedOnceRef = useRef(false);

  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  useEffect(() => {
    if (!eventId || !isAuthenticated) {
      setIsConnected(false);
      setIsRoomJoined(false);
      setConnectedParticipants(0);
      return undefined;
    }

    const socket = getPulseSocket();
    let active = true;

    const joinRoom = (isReconnect = false) => {
      if (!active) return;
      socket.emit('event:join', { eventId }, (ack) => {
        if (!active) return;
        if (ack?.ok) {
          setIsRoomJoined(true);
          setRoomError(null);
          if (typeof ack.connectedParticipants === 'number') {
            setConnectedParticipants(ack.connectedParticipants);
          }
          if (isReconnect) {
            handlersRef.current.onReconnected?.();
          }
        } else {
          setIsRoomJoined(false);
          setRoomError(ack?.message || 'Unable to join live event room.');
        }
      });
    };

    const handleConnect = () => {
      if (!active) return;
      const isReconnect = hasConnectedOnceRef.current;
      hasConnectedOnceRef.current = true;
      setIsConnected(true);
      joinRoom(isReconnect);
    };

    const handleDisconnect = () => {
      if (!active) return;
      setIsConnected(false);
      setIsRoomJoined(false);
    };

    const handleConnectError = () => {
      if (!active) return;
      setIsConnected(false);
      setIsRoomJoined(false);
    };

    const matchEvent = (payload) => !payload?.eventId || payload.eventId === eventId;

    const onPollActivated = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onPollActivated?.(payload);
    };
    const onPollClosed = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onPollClosed?.(payload);
    };
    const onPollVoteUpdated = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onPollVoteUpdated?.(payload);
    };
    const onPollResults = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onPollResults?.(payload);
    };

    const onQuizStarted = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onQuizStarted?.(payload);
    };
    const onQuizQuestion = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onQuizQuestion?.(payload);
    };
    const onQuizTimer = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onQuizTimer?.(payload);
    };
    const onQuizAnswerReceived = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onQuizAnswerReceived?.(payload);
    };
    const onQuizQuestionEnded = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onQuizQuestionEnded?.(payload);
    };
    const onQuizScoreUpdated = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onQuizScoreUpdated?.(payload);
    };
    const onQuizCompleted = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onQuizCompleted?.(payload);
    };
    const onLeaderboardUpdated = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onLeaderboardUpdated?.(payload);
    };

    const onQaQuestionNew = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onQaQuestionNew?.(payload);
    };
    const onQaQuestionApproved = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onQaQuestionApproved?.(payload);
    };
    const onQaQuestionRejected = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onQaQuestionRejected?.(payload);
    };
    const onQaQuestionUpvoted = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onQaQuestionUpvoted?.(payload);
    };
    const onQaQuestionPinned = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onQaQuestionPinned?.(payload);
    };
    const onQaQuestionUnpinned = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onQaQuestionUnpinned?.(payload);
    };
    const onQaQuestionHighlighted = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onQaQuestionHighlighted?.(payload);
    };
    const onQaQuestionAnswered = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onQaQuestionAnswered?.(payload);
    };
    const onQaQuestionsUpdated = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onQaQuestionsUpdated?.(payload);
    };

    const onPresenceUpdated = (payload) => {
      if (!matchEvent(payload)) return;
      if (typeof payload?.connectedParticipants === 'number') {
        setConnectedParticipants(payload.connectedParticipants);
      }
      handlersRef.current.onPresenceUpdated?.(payload);
    };
    const onEventStarted = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onEventStarted?.(payload);
    };
    const onEventEnded = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onEventEnded?.(payload);
    };
    const onEventStatusUpdated = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onEventStatusUpdated?.(payload);
    };
    const onEventParticipantJoined = (payload) => {
      if (matchEvent(payload)) handlersRef.current.onEventParticipantJoined?.(payload);
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);

    socket.on('poll:activated', onPollActivated);
    socket.on('poll:closed', onPollClosed);
    socket.on('poll:vote:updated', onPollVoteUpdated);
    socket.on('poll:results', onPollResults);

    socket.on('quiz:started', onQuizStarted);
    socket.on('quiz:question', onQuizQuestion);
    socket.on('quiz:timer', onQuizTimer);
    socket.on('quiz:answer:received', onQuizAnswerReceived);
    socket.on('quiz:question:ended', onQuizQuestionEnded);
    socket.on('quiz:score:updated', onQuizScoreUpdated);
    socket.on('quiz:completed', onQuizCompleted);
    socket.on('leaderboard:updated', onLeaderboardUpdated);

    socket.on('qa:question:new', onQaQuestionNew);
    socket.on('qa:question:approved', onQaQuestionApproved);
    socket.on('qa:question:rejected', onQaQuestionRejected);
    socket.on('qa:question:upvoted', onQaQuestionUpvoted);
    socket.on('qa:question:pinned', onQaQuestionPinned);
    socket.on('qa:question:unpinned', onQaQuestionUnpinned);
    socket.on('qa:question:highlighted', onQaQuestionHighlighted);
    socket.on('qa:question:answered', onQaQuestionAnswered);
    socket.on('qa:questions:updated', onQaQuestionsUpdated);

    socket.on('presence:updated', onPresenceUpdated);
    socket.on('event:started', onEventStarted);
    socket.on('event:ended', onEventEnded);
    socket.on('event:status:updated', onEventStatusUpdated);
    socket.on('event:participant:joined', onEventParticipantJoined);

    if (socket.connected) {
      setIsConnected(true);
      joinRoom(false);
    } else {
      socket.connect();
    }

    return () => {
      active = false;
      if (socket.connected) {
        socket.emit('event:leave', { eventId });
      }
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);

      socket.off('poll:activated', onPollActivated);
      socket.off('poll:closed', onPollClosed);
      socket.off('poll:vote:updated', onPollVoteUpdated);
      socket.off('poll:results', onPollResults);

      socket.off('quiz:started', onQuizStarted);
      socket.off('quiz:question', onQuizQuestion);
      socket.off('quiz:timer', onQuizTimer);
      socket.off('quiz:answer:received', onQuizAnswerReceived);
      socket.off('quiz:question:ended', onQuizQuestionEnded);
      socket.off('quiz:score:updated', onQuizScoreUpdated);
      socket.off('quiz:completed', onQuizCompleted);
      socket.off('leaderboard:updated', onLeaderboardUpdated);

      socket.off('qa:question:new', onQaQuestionNew);
      socket.off('qa:question:approved', onQaQuestionApproved);
      socket.off('qa:question:rejected', onQaQuestionRejected);
      socket.off('qa:question:upvoted', onQaQuestionUpvoted);
      socket.off('qa:question:pinned', onQaQuestionPinned);
      socket.off('qa:question:unpinned', onQaQuestionUnpinned);
      socket.off('qa:question:highlighted', onQaQuestionHighlighted);
      socket.off('qa:question:answered', onQaQuestionAnswered);
      socket.off('qa:questions:updated', onQaQuestionsUpdated);

      socket.off('presence:updated', onPresenceUpdated);
      socket.off('event:started', onEventStarted);
      socket.off('event:ended', onEventEnded);
      socket.off('event:status:updated', onEventStatusUpdated);
      socket.off('event:participant:joined', onEventParticipantJoined);
    };
  }, [eventId, isAuthenticated]);

  return { isConnected, isRoomJoined, roomError, connectedParticipants };
}
