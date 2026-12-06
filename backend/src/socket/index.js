import mongoose from 'mongoose';
import { Server } from 'socket.io';
import { env } from '../config/env.js';
import Event from '../models/Event.js';
import EventParticipant from '../models/EventParticipant.js';
import User from '../models/User.js';
import { verifyAuthToken } from '../utils/token.js';
import {
  addParticipantSocket,
  getConnectedParticipantCount,
  removeParticipantSocket,
  removeSocketFromAllEvents,
  resetPresenceForTests,
} from '../utils/eventPresence.js';

let ioInstance = null;

function parseCookies(cookieHeader = '') {
  const cookies = {};
  if (typeof cookieHeader !== 'string' || !cookieHeader) {
    return cookies;
  }

  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const rawValue = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawValue);
    } catch {
      cookies[key] = rawValue;
    }
  }

  return cookies;
}

function extractSocketToken(socket) {
  const cookies = parseCookies(socket.handshake.headers?.cookie || '');
  const cookieToken = cookies[env.cookieName];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return cookieToken.trim();
  }

  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === 'string' && authToken.trim()) {
    return authToken.trim();
  }

  const authHeader = socket.handshake.headers?.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  return null;
}

export function getEventRoomName(eventId) {
  return `event:${eventId.toString()}`;
}

export function getOrganizerEventRoomName(eventId) {
  return `organizer:event:${eventId.toString()}`;
}

export function getUserRoomName(userId) {
  return `user:${userId.toString()}`;
}

export function getIO() {
  return ioInstance;
}

export function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        if (!origin || env.allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by Socket.IO CORS policy.'));
      },
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const origin = socket.handshake.headers?.origin;
      if (origin && !env.allowedOrigins.includes(origin)) {
        return next(new Error('Origin not allowed.'));
      }

      const token = extractSocketToken(socket);
      if (!token) {
        return next(new Error('Authentication required.'));
      }

      let decoded;
      try {
        decoded = verifyAuthToken(token);
      } catch {
        return next(new Error('Invalid or expired authentication session.'));
      }

      const user = await User.findById(decoded.userId);
      if (!user || !user.isActive) {
        return next(new Error('Account is unavailable or inactive.'));
      }

      socket.user = user;
      return next();
    } catch {
      return next(new Error('Socket authentication failed.'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(getUserRoomName(socket.user._id));

    socket.on('event:join', async (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      const eventId = typeof payload === 'string' ? payload : payload?.eventId;

      if (!eventId || !mongoose.Types.ObjectId.isValid(eventId)) {
        reply({ ok: false, message: 'Invalid event identifier.' });
        return;
      }

      try {
        const event = await Event.findById(eventId);
        if (!event) {
          reply({ ok: false, message: 'Event not found.' });
          return;
        }

        const user = socket.user;
        const userId = user._id.toString();
        const isOrganizerOwner =
          user.role === 'organizer' && event.organizer.toString() === userId;
        const isAdmin = user.role === 'admin';

        let isJoinedParticipant = false;
        if (user.role === 'participant') {
          if (!event.isActive) {
            reply({ ok: false, message: 'This event is currently inactive.' });
            return;
          }
          const membership = await EventParticipant.exists({
            eventId: event._id,
            userId: user._id,
          });
          isJoinedParticipant = Boolean(membership);
        }

        if (!isAdmin && !isOrganizerOwner && !isJoinedParticipant) {
          reply({
            ok: false,
            message: 'You are not authorized to join this event room.',
          });
          return;
        }

        const roomName = getEventRoomName(event._id);
        await socket.join(roomName);

        if (isAdmin || isOrganizerOwner) {
          await socket.join(getOrganizerEventRoomName(event._id));
        }

        let connectedParticipants = getConnectedParticipantCount(event._id);
        if (isJoinedParticipant) {
          const presenceResult = addParticipantSocket(event._id, user._id, socket.id);
          connectedParticipants = presenceResult.count;
          if (presenceResult.changed) {
            io.to(roomName).emit('presence:updated', {
              eventId: event._id.toString(),
              connectedParticipants,
            });
          }
        }

        reply({ ok: true, room: roomName, connectedParticipants });
      } catch {
        reply({ ok: false, message: 'Unable to join event room.' });
      }
    });

    socket.on('event:leave', async (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      const eventId = typeof payload === 'string' ? payload : payload?.eventId;
      if (eventId && mongoose.Types.ObjectId.isValid(eventId)) {
        await socket.leave(getEventRoomName(eventId));
        await socket.leave(getOrganizerEventRoomName(eventId));
        if (socket.user?.role === 'participant') {
          const { count, changed } = removeParticipantSocket(
            eventId,
            socket.user._id,
            socket.id,
          );
          if (changed) {
            io.to(getEventRoomName(eventId)).emit('presence:updated', {
              eventId: eventId.toString(),
              connectedParticipants: count,
            });
          }
        }
      }
      reply({ ok: true });
    });

    socket.on('disconnect', () => {
      if (socket.user?.role === 'participant') {
        const updates = removeSocketFromAllEvents(socket.id);
        for (const { eventId, connectedParticipants } of updates) {
          io.to(getEventRoomName(eventId)).emit('presence:updated', {
            eventId,
            connectedParticipants,
          });
        }
      }
    });
  });

  ioInstance = io;
  return io;
}

export function resetSocketForTests() {
  ioInstance = null;
  resetPresenceForTests();
}

/* ---------------- Poll Real-Time Emitters ---------------- */

export function emitPollActivated(eventId, poll, results) {
  if (!ioInstance) return;
  const eventRoom = getEventRoomName(eventId);
  const organizerRoom = getOrganizerEventRoomName(eventId);

  ioInstance.to(organizerRoom).emit('poll:activated', {
    eventId: eventId.toString(),
    poll,
    results,
  });

  ioInstance.to(eventRoom).except(organizerRoom).emit('poll:activated', {
    eventId: eventId.toString(),
    poll,
    results: poll.showResults ? results : null,
  });
}

export function emitPollClosed(eventId, poll, results) {
  if (!ioInstance) return;
  const eventRoom = getEventRoomName(eventId);

  ioInstance.to(eventRoom).emit('poll:closed', {
    eventId: eventId.toString(),
    poll,
    results,
  });

  ioInstance.to(eventRoom).emit('poll:results', {
    eventId: eventId.toString(),
    pollId: poll.id,
    results,
  });
}

export function emitPollVoteAndResults(eventId, poll, results) {
  if (!ioInstance) return;
  const eventRoom = getEventRoomName(eventId);
  const organizerRoom = getOrganizerEventRoomName(eventId);
  const eventIdStr = eventId.toString();
  const pollIdStr = poll.id || poll._id?.toString();

  ioInstance.to(organizerRoom).emit('poll:vote:updated', {
    eventId: eventIdStr,
    pollId: pollIdStr,
    totalVotes: results.totalVotes,
    participationCount: results.participationCount,
    results,
  });
  ioInstance.to(organizerRoom).emit('poll:results', {
    eventId: eventIdStr,
    pollId: pollIdStr,
    results,
  });

  if (poll.showResults || poll.status === 'closed') {
    ioInstance.to(eventRoom).except(organizerRoom).emit('poll:vote:updated', {
      eventId: eventIdStr,
      pollId: pollIdStr,
      totalVotes: results.totalVotes,
      participationCount: results.participationCount,
      results,
    });
    ioInstance.to(eventRoom).except(organizerRoom).emit('poll:results', {
      eventId: eventIdStr,
      pollId: pollIdStr,
      results,
    });
  } else {
    ioInstance.to(eventRoom).except(organizerRoom).emit('poll:vote:updated', {
      eventId: eventIdStr,
      pollId: pollIdStr,
      totalVotes: results.totalVotes,
      participationCount: results.participationCount,
      results: null,
    });
  }
}

/* ---------------- Quiz & Leaderboard Real-Time Emitters ---------------- */

export function emitQuizStarted(eventId, quizPayload) {
  if (!ioInstance) return;
  ioInstance.to(getEventRoomName(eventId)).emit('quiz:started', {
    eventId: eventId.toString(),
    quiz: quizPayload,
    serverNow: new Date().toISOString(),
  });
}

export function emitQuizQuestion(eventId, quizPayload) {
  if (!ioInstance) return;
  ioInstance.to(getEventRoomName(eventId)).emit('quiz:question', {
    eventId: eventId.toString(),
    quiz: quizPayload,
    question: quizPayload.currentQuestion,
    questionIndex: quizPayload.currentQuestionIndex,
    questionStartedAt: quizPayload.questionStartedAt,
    questionEndsAt: quizPayload.questionEndsAt,
    remainingSeconds: quizPayload.remainingSeconds,
    serverNow: new Date().toISOString(),
  });
}

export function emitQuizTimer(eventId, timerPayload) {
  if (!ioInstance) return;
  ioInstance.to(getEventRoomName(eventId)).emit('quiz:timer', {
    eventId: eventId.toString(),
    ...timerPayload,
    serverNow: new Date().toISOString(),
  });
}

export function emitQuizAnswerReceived(eventId, payload) {
  if (!ioInstance) return;
  const eventIdStr = eventId.toString();
  const eventRoom = getEventRoomName(eventId);
  const organizerRoom = getOrganizerEventRoomName(eventId);

  ioInstance.to(organizerRoom).emit('quiz:answer:received', {
    eventId: eventIdStr,
    ...payload,
  });

  ioInstance.to(eventRoom).except(organizerRoom).emit('quiz:answer:received', {
    eventId: eventIdStr,
    quizId: payload.quizId,
    questionIndex: payload.questionIndex,
    answeredCount: payload.answeredCount,
  });
}

export function emitQuizQuestionEnded(eventId, payload) {
  if (!ioInstance) return;
  ioInstance.to(getEventRoomName(eventId)).emit('quiz:question:ended', {
    eventId: eventId.toString(),
    ...payload,
  });
}

export function emitQuizScoreUpdated(participantId, payload) {
  if (!ioInstance || !participantId) return;
  ioInstance.to(getUserRoomName(participantId)).emit('quiz:score:updated', payload);
}

export function emitLeaderboardUpdated(eventId, quizId, leaderboard) {
  if (!ioInstance) return;
  ioInstance.to(getEventRoomName(eventId)).emit('leaderboard:updated', {
    eventId: eventId.toString(),
    quizId: quizId.toString(),
    leaderboard,
  });
}

export function emitQuizCompleted(eventId, payload) {
  if (!ioInstance) return;
  ioInstance.to(getEventRoomName(eventId)).emit('quiz:completed', {
    eventId: eventId.toString(),
    ...payload,
  });
}

/* ---------------- Live Q&A Real-Time Emitters ---------------- */

export function emitQaQuestionNew(eventId, participantId, question) {
  if (!ioInstance) return;
  const organizerRoom = getOrganizerEventRoomName(eventId);
  const userRoom = getUserRoomName(participantId);
  ioInstance.to(organizerRoom).to(userRoom).emit('qa:question:new', {
    eventId: eventId.toString(),
    question,
  });
}

export function emitQaQuestionApproved(eventId, participantId, question) {
  if (!ioInstance) return;
  const eventRoom = getEventRoomName(eventId);
  const userRoom = getUserRoomName(participantId);
  const payload = {
    eventId: eventId.toString(),
    question,
  };
  ioInstance.to(eventRoom).to(userRoom).emit('qa:question:approved', payload);
  ioInstance.to(eventRoom).to(userRoom).emit('qa:questions:updated', {
    eventId: eventId.toString(),
    action: 'approved',
    questionId: question.id,
    question,
  });
}

export function emitQaQuestionRejected(eventId, participantId, question, wasPreviouslyApproved = false) {
  if (!ioInstance) return;
  const eventIdStr = eventId.toString();
  const organizerRoom = getOrganizerEventRoomName(eventId);
  const userRoom = getUserRoomName(participantId);
  const eventRoom = getEventRoomName(eventId);

  ioInstance.to(organizerRoom).to(userRoom).emit('qa:question:rejected', {
    eventId: eventIdStr,
    question,
  });
  ioInstance.to(organizerRoom).to(userRoom).emit('qa:questions:updated', {
    eventId: eventIdStr,
    action: 'rejected',
    questionId: question.id,
    question,
  });

  if (wasPreviouslyApproved) {
    ioInstance
      .to(eventRoom)
      .except([organizerRoom, userRoom])
      .emit('qa:questions:updated', {
        eventId: eventIdStr,
        action: 'removed',
        questionId: question.id,
      });
  }
}

export function emitQaQuestionUpvoted(eventId, question) {
  if (!ioInstance) return;
  const eventIdStr = eventId.toString();
  const eventRoom = getEventRoomName(eventId);
  ioInstance.to(eventRoom).emit('qa:question:upvoted', {
    eventId: eventIdStr,
    questionId: question.id,
    upvotesCount: question.upvotesCount,
    question,
  });
  ioInstance.to(eventRoom).emit('qa:questions:updated', {
    eventId: eventIdStr,
    action: 'upvoted',
    questionId: question.id,
    question,
  });
}

export function emitQaQuestionUnpinned(eventId, question) {
  if (!ioInstance) return;
  const eventIdStr = eventId.toString();
  const eventRoom = getEventRoomName(eventId);
  ioInstance.to(eventRoom).emit('qa:question:unpinned', {
    eventId: eventIdStr,
    questionId: question.id,
    question,
  });
  ioInstance.to(eventRoom).emit('qa:questions:updated', {
    eventId: eventIdStr,
    action: 'unpinned',
    questionId: question.id,
    question,
  });
}

export function emitQaQuestionPinned(eventId, question) {
  if (!ioInstance) return;
  const eventIdStr = eventId.toString();
  const eventRoom = getEventRoomName(eventId);
  ioInstance.to(eventRoom).emit('qa:question:pinned', {
    eventId: eventIdStr,
    questionId: question.id,
    question,
  });
  ioInstance.to(eventRoom).emit('qa:questions:updated', {
    eventId: eventIdStr,
    action: 'pinned',
    questionId: question.id,
    question,
  });
}

export function emitQaQuestionHighlighted(eventId, question) {
  if (!ioInstance) return;
  const eventIdStr = eventId.toString();
  const eventRoom = getEventRoomName(eventId);
  ioInstance.to(eventRoom).emit('qa:question:highlighted', {
    eventId: eventIdStr,
    questionId: question.id,
    isHighlighted: question.isHighlighted,
    question,
  });
  ioInstance.to(eventRoom).emit('qa:questions:updated', {
    eventId: eventIdStr,
    action: 'highlighted',
    questionId: question.id,
    question,
  });
}

export function emitQaQuestionAnswered(eventId, participantId, question) {
  if (!ioInstance) return;
  const eventIdStr = eventId.toString();
  const eventRoom = getEventRoomName(eventId);
  const userRoom = getUserRoomName(participantId);
  ioInstance.to(eventRoom).to(userRoom).emit('qa:question:answered', {
    eventId: eventIdStr,
    question,
  });
  ioInstance.to(eventRoom).to(userRoom).emit('qa:questions:updated', {
    eventId: eventIdStr,
    action: 'answered',
    questionId: question.id,
    question,
  });
}

export function emitQaQuestionsUpdatedPrivate(eventId, participantId, payload) {
  if (!ioInstance) return;
  const organizerRoom = getOrganizerEventRoomName(eventId);
  const userRoom = getUserRoomName(participantId);
  ioInstance.to(organizerRoom).to(userRoom).emit('qa:questions:updated', {
    eventId: eventId.toString(),
    ...payload,
  });
}

export function emitQaQuestionsUpdatedPublic(eventId, payload) {
  if (!ioInstance) return;
  ioInstance.to(getEventRoomName(eventId)).emit('qa:questions:updated', {
    eventId: eventId.toString(),
    ...payload,
  });
}

/* ---------------- Live Event Lifecycle & Presence Emitters ---------------- */

export function emitEventStarted(eventId, eventPayload) {
  if (!ioInstance) return;
  const eventIdStr = eventId.toString();
  const payload = {
    eventId: eventIdStr,
    status: 'live',
    event: eventPayload,
    serverNow: new Date().toISOString(),
  };
  ioInstance.to(getEventRoomName(eventId)).emit('event:started', payload);
  ioInstance.to(getEventRoomName(eventId)).emit('event:status:updated', payload);
}

export function emitEventEnded(eventId, eventPayload) {
  if (!ioInstance) return;
  const eventIdStr = eventId.toString();
  const payload = {
    eventId: eventIdStr,
    status: 'completed',
    event: eventPayload,
    serverNow: new Date().toISOString(),
  };
  ioInstance.to(getEventRoomName(eventId)).emit('event:ended', payload);
  ioInstance.to(getEventRoomName(eventId)).emit('event:status:updated', payload);
}

export function emitEventStatusUpdated(eventId, status, eventPayload) {
  if (!ioInstance) return;
  ioInstance.to(getEventRoomName(eventId)).emit('event:status:updated', {
    eventId: eventId.toString(),
    status,
    event: eventPayload,
    serverNow: new Date().toISOString(),
  });
}

export function emitEventParticipantJoined(eventId, totalRegisteredParticipants) {
  if (!ioInstance) return;
  ioInstance.to(getOrganizerEventRoomName(eventId)).emit('event:participant:joined', {
    eventId: eventId.toString(),
    totalRegisteredParticipants,
    serverNow: new Date().toISOString(),
  });
}


