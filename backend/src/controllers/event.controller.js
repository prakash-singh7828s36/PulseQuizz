import mongoose from 'mongoose';
import Event, { EVENT_STATUSES } from '../models/Event.js';
import EventParticipant from '../models/EventParticipant.js';
import Poll from '../models/Poll.js';
import PollVote from '../models/PollVote.js';
import Quiz from '../models/Quiz.js';
import QuizAttempt from '../models/QuizAttempt.js';
import AudienceQuestion from '../models/AudienceQuestion.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { generateUniqueEventCode } from '../utils/eventCode.js';
import { generateEventQrCode } from '../utils/qrCode.js';
import { clearQuestionTimer, syncExpiredQuestionIfNeeded } from '../utils/quizTimer.js';
import { calculatePollResults, formatPoll } from '../utils/pollResults.js';
import {
  buildQuizLeaderboard,
  formatQuizForOrganizer,
  sanitizeQuizForParticipant,
} from '../utils/quizLeaderboard.js';
import { formatQuestionForOrganizer, sortQaQuestions } from '../utils/qaFormatter.js';
import { getConnectedParticipantCount } from '../utils/eventPresence.js';
import {
  emitEventEnded,
  emitEventParticipantJoined,
  emitEventStarted,
  emitEventStatusUpdated,
  emitPollClosed,
  emitQuizCompleted,
} from '../socket/index.js';

function assertObjectId(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    const error = new Error('Invalid event identifier.');
    error.statusCode = 400;
    throw error;
  }
}

function assertOrganizerOrAdmin(event, user) {
  if (user.role === 'admin') return;
  const organizerId =
    typeof event.organizer === 'object' && event.organizer?._id
      ? event.organizer._id.toString()
      : event.organizer.toString();

  if (organizerId !== user._id.toString()) {
    const error = new Error('You do not have permission to manage this event.');
    error.statusCode = 403;
    throw error;
  }
}

function formatEvent(event, extra = {}) {
  const organizer =
    event.organizer && typeof event.organizer === 'object' && event.organizer.name
      ? {
          id: event.organizer._id?.toString(),
          name: event.organizer.name,
          ...(event.organizer.email ? { email: event.organizer.email } : {}),
        }
      : event.organizer?.toString();

  return {
    id: event._id.toString(),
    title: event.title,
    description: event.description || '',
    eventCode: event.eventCode,
    organizer,
    startDate: event.startDate,
    endDate: event.endDate,
    location: event.location,
    coverImage: event.coverImage || '',
    status: event.status,
    isActive: event.isActive,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
    ...extra,
  };
}

function formatPublicEvent(event, extra = {}) {
  const organizerName =
    event.organizer && typeof event.organizer === 'object' && event.organizer.name
      ? event.organizer.name
      : 'Event Organizer';

  return {
    id: event._id.toString(),
    title: event.title,
    description: event.description || '',
    eventCode: event.eventCode,
    organizer: { name: organizerName },
    startDate: event.startDate,
    endDate: event.endDate,
    location: event.location,
    coverImage: event.coverImage || '',
    status: event.status,
    isActive: event.isActive,
    ...extra,
  };
}

async function getParticipantCountsMap(eventIds) {
  if (!eventIds.length) return new Map();

  const rows = await EventParticipant.aggregate([
    { $match: { eventId: { $in: eventIds } } },
    { $group: { _id: '$eventId', count: { $sum: 1 } } },
  ]);

  return new Map(rows.map((row) => [row._id.toString(), row.count]));
}

export const createEvent = asyncHandler(async (req, res, next) => {
  const {
    title,
    description = '',
    startDate,
    endDate,
    location,
    coverImage = '',
    status = 'upcoming',
  } = req.body || {};

  if (
    typeof title !== 'string' ||
    typeof description !== 'string' ||
    typeof location !== 'string' ||
    typeof coverImage !== 'string' ||
    typeof status !== 'string'
  ) {
    const error = new Error('Invalid event field types.');
    error.statusCode = 400;
    return next(error);
  }

  const parsedStart = new Date(startDate);
  const parsedEnd = new Date(endDate);

  if (Number.isNaN(parsedStart.getTime()) || Number.isNaN(parsedEnd.getTime())) {
    const error = new Error('Please provide valid start and end dates.');
    error.statusCode = 400;
    return next(error);
  }

  if (parsedEnd.getTime() <= parsedStart.getTime()) {
    const error = new Error('End date must be after the start date.');
    error.statusCode = 400;
    return next(error);
  }

  const normalizedStatus = status.trim().toLowerCase();
  if (!['draft', 'upcoming', 'live'].includes(normalizedStatus)) {
    const error = new Error('Initial status must be draft, upcoming, or live.');
    error.statusCode = 400;
    return next(error);
  }

  const eventCode = await generateUniqueEventCode();

  const event = await Event.create({
    title: title.trim(),
    description: description.trim(),
    eventCode,
    organizer: req.user._id,
    startDate: parsedStart,
    endDate: parsedEnd,
    location: location.trim(),
    coverImage: coverImage.trim(),
    status: normalizedStatus,
    isActive: true,
  });

  const qr = await generateEventQrCode(event.eventCode, req);

  res.status(201).json({
    success: true,
    message: 'Event created successfully.',
    event: formatEvent(event, {
      participantCount: 0,
      joinUrl: qr.joinUrl,
      qrCodeDataUrl: qr.qrCodeDataUrl,
    }),
  });
});

export const getMyEvents = asyncHandler(async (req, res) => {
  const events = await Event.find({ organizer: req.user._id })
    .sort({ createdAt: -1 })
    .populate('organizer', 'name email');

  const countsMap = await getParticipantCountsMap(events.map((evt) => evt._id));

  const enriched = await Promise.all(
    events.map(async (evt) => {
      const qr = await generateEventQrCode(evt.eventCode, req);
      return formatEvent(evt, {
        participantCount: countsMap.get(evt._id.toString()) || 0,
        joinUrl: qr.joinUrl,
        qrCodeDataUrl: qr.qrCodeDataUrl,
      });
    }),
  );

  res.status(200).json({
    success: true,
    events: enriched,
  });
});

export const getEventById = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id);

  const event = await Event.findById(req.params.id).populate(
    'organizer',
    'name email',
  );
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertOrganizerOrAdmin(event, req.user);

  const [participantCount, qr] = await Promise.all([
    EventParticipant.countDocuments({ eventId: event._id }),
    generateEventQrCode(event.eventCode, req),
  ]);

  res.status(200).json({
    success: true,
    event: formatEvent(event, {
      participantCount,
      joinUrl: qr.joinUrl,
      qrCodeDataUrl: qr.qrCodeDataUrl,
    }),
  });
});

export const updateEvent = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id);

  const event = await Event.findById(req.params.id);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertOrganizerOrAdmin(event, req.user);

  const {
    title,
    description,
    startDate,
    endDate,
    location,
    coverImage,
    status,
  } = req.body || {};

  if (title !== undefined) {
    if (typeof title !== 'string') {
      const error = new Error('Title must be a string.');
      error.statusCode = 400;
      return next(error);
    }
    event.title = title.trim();
  }

  if (description !== undefined) {
    if (typeof description !== 'string') {
      const error = new Error('Description must be a string.');
      error.statusCode = 400;
      return next(error);
    }
    event.description = description.trim();
  }

  if (location !== undefined) {
    if (typeof location !== 'string') {
      const error = new Error('Location must be a string.');
      error.statusCode = 400;
      return next(error);
    }
    event.location = location.trim();
  }

  if (coverImage !== undefined) {
    if (typeof coverImage !== 'string') {
      const error = new Error('Cover image must be a string URL.');
      error.statusCode = 400;
      return next(error);
    }
    event.coverImage = coverImage.trim();
  }

  if (startDate !== undefined) {
    const parsedStart = new Date(startDate);
    if (Number.isNaN(parsedStart.getTime())) {
      const error = new Error('Invalid start date.');
      error.statusCode = 400;
      return next(error);
    }
    event.startDate = parsedStart;
  }

  if (endDate !== undefined) {
    const parsedEnd = new Date(endDate);
    if (Number.isNaN(parsedEnd.getTime())) {
      const error = new Error('Invalid end date.');
      error.statusCode = 400;
      return next(error);
    }
    event.endDate = parsedEnd;
  }

  if (event.endDate.getTime() <= event.startDate.getTime()) {
    const error = new Error('End date must be after the start date.');
    error.statusCode = 400;
    return next(error);
  }

  if (status !== undefined) {
    if (typeof status !== 'string' || !EVENT_STATUSES.includes(status.trim().toLowerCase())) {
      const error = new Error('Invalid event status.');
      error.statusCode = 400;
      return next(error);
    }
    event.status = status.trim().toLowerCase();
  }

  await event.save();
  await event.populate('organizer', 'name email');

  const [participantCount, qr] = await Promise.all([
    EventParticipant.countDocuments({ eventId: event._id }),
    generateEventQrCode(event.eventCode, req),
  ]);

  res.status(200).json({
    success: true,
    message: 'Event updated successfully.',
    event: formatEvent(event, {
      participantCount,
      joinUrl: qr.joinUrl,
      qrCodeDataUrl: qr.qrCodeDataUrl,
    }),
  });
});

export const updateEventStatus = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id);

  const { status } = req.body || {};
  if (typeof status !== 'string') {
    const error = new Error('Status must be a valid string.');
    error.statusCode = 400;
    return next(error);
  }

  const normalizedStatus = status.trim().toLowerCase();
  if (!EVENT_STATUSES.includes(normalizedStatus)) {
    const error = new Error(
      'Status must be one of: draft, upcoming, live, completed, cancelled.',
    );
    error.statusCode = 400;
    return next(error);
  }

  const event = await Event.findById(req.params.id);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertOrganizerOrAdmin(event, req.user);

  const previousStatus = event.status;
  event.status = normalizedStatus;
  await event.save();
  await event.populate('organizer', 'name email');

  const publicEvent = formatPublicEvent(event);
  if (normalizedStatus === 'live' && previousStatus !== 'live') {
    emitEventStarted(event._id, publicEvent);
  } else if (normalizedStatus === 'completed' && previousStatus !== 'completed') {
    emitEventEnded(event._id, publicEvent);
  } else if (normalizedStatus !== previousStatus) {
    emitEventStatusUpdated(event._id, normalizedStatus, publicEvent);
  }

  const [participantCount, qr] = await Promise.all([
    EventParticipant.countDocuments({ eventId: event._id }),
    generateEventQrCode(event.eventCode, req),
  ]);

  res.status(200).json({
    success: true,
    message: `Event status updated to ${normalizedStatus}.`,
    event: formatEvent(event, {
      participantCount,
      joinUrl: qr.joinUrl,
      qrCodeDataUrl: qr.qrCodeDataUrl,
    }),
  });
});

export const deleteEvent = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id);

  const event = await Event.findById(req.params.id);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertOrganizerOrAdmin(event, req.user);

  const eventQuizzes = await Quiz.find({ eventId: event._id }).select('_id');
  for (const quiz of eventQuizzes) {
    clearQuestionTimer(quiz._id);
  }

  await Promise.all([
    AudienceQuestion.deleteMany({ eventId: event._id }),
    QuizAttempt.deleteMany({ eventId: event._id }),
    Quiz.deleteMany({ eventId: event._id }),
    PollVote.deleteMany({ eventId: event._id }),
    Poll.deleteMany({ eventId: event._id }),
    EventParticipant.deleteMany({ eventId: event._id }),
  ]);
  await event.deleteOne();

  res.status(200).json({
    success: true,
    message: 'Event deleted successfully.',
  });
});

export const joinEventByCode = asyncHandler(async (req, res, next) => {
  const { eventCode } = req.body || {};
  if (typeof eventCode !== 'string') {
    const error = new Error('Please enter a valid event code.');
    error.statusCode = 400;
    return next(error);
  }

  const normalizedCode = eventCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (normalizedCode.length < 4 || normalizedCode.length > 10) {
    const error = new Error('Event code must be 4 to 10 alphanumeric characters.');
    error.statusCode = 400;
    return next(error);
  }

  const event = await Event.findOne({ eventCode: normalizedCode }).populate(
    'organizer',
    'name',
  );

  if (!event) {
    const error = new Error('No event found with that event code.');
    error.statusCode = 404;
    return next(error);
  }

  if (!event.isActive) {
    const error = new Error('This event is currently inactive and cannot be joined.');
    error.statusCode = 403;
    return next(error);
  }

  if (!['upcoming', 'live'].includes(event.status)) {
    const error = new Error('Only upcoming or live events can be joined.');
    error.statusCode = 400;
    return next(error);
  }

  const existing = await EventParticipant.findOne({
    eventId: event._id,
    userId: req.user._id,
  });

  if (existing) {
    const error = new Error('You have already joined this event.');
    error.statusCode = 409;
    return next(error);
  }

  const participation = await EventParticipant.create({
    eventId: event._id,
    userId: req.user._id,
  });

  const participantCount = await EventParticipant.countDocuments({
    eventId: event._id,
  });

  emitEventParticipantJoined(event._id, participantCount);

  res.status(201).json({
    success: true,
    message: `Joined "${event.title}" successfully.`,
    event: formatPublicEvent(event, {
      participantCount,
      joinedAt: participation.joinedAt,
    }),
  });
});

export const getJoinedEvents = asyncHandler(async (req, res) => {
  const records = await EventParticipant.find({ userId: req.user._id })
    .sort({ joinedAt: -1 })
    .populate({
      path: 'eventId',
      populate: { path: 'organizer', select: 'name' },
    });

  const validRecords = records.filter((rec) => Boolean(rec.eventId));
  const countsMap = await getParticipantCountsMap(
    validRecords.map((rec) => rec.eventId._id),
  );

  const events = validRecords.map((rec) =>
    formatPublicEvent(rec.eventId, {
      joinedAt: rec.joinedAt,
      participantCount: countsMap.get(rec.eventId._id.toString()) || 0,
    }),
  );

  res.status(200).json({
    success: true,
    events,
  });
});

export const getPublicEventDetails = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id);

  const event = await Event.findById(req.params.id).populate('organizer', 'name');
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  const [participantCount, existingJoin] = await Promise.all([
    EventParticipant.countDocuments({ eventId: event._id }),
    EventParticipant.exists({ eventId: event._id, userId: req.user._id }),
  ]);

  res.status(200).json({
    success: true,
    event: formatPublicEvent(event, {
      participantCount,
      alreadyJoined: Boolean(existingJoin),
      connectedParticipants: getConnectedParticipantCount(event._id),
    }),
  });
});

export const getEventLiveDashboard = asyncHandler(async (req, res, next) => {
  const { eventId } = req.params;
  assertObjectId(eventId);

  const event = await Event.findById(eventId).populate('organizer', 'name email');
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertOrganizerOrAdmin(event, req.user);

  const [
    totalRegisteredParticipants,
    polls,
    totalPollVotes,
    quizzes,
    quizAttempts,
    qaDocs,
    recentJoins,
    recentVotes,
    recentQuestions,
    qr,
  ] = await Promise.all([
    EventParticipant.countDocuments({ eventId: event._id }),
    Poll.find({ eventId: event._id }).sort({ createdAt: -1 }),
    PollVote.countDocuments({ eventId: event._id }),
    Quiz.find({ eventId: event._id }).sort({ createdAt: -1 }),
    QuizAttempt.find({ eventId: event._id })
      .select('quizId participantId totalScore createdAt updatedAt')
      .sort({ updatedAt: -1 })
      .lean(),
    AudienceQuestion.find({ eventId: event._id }).lean(),
    EventParticipant.find({ eventId: event._id })
      .select('_id joinedAt')
      .sort({ joinedAt: -1 })
      .limit(5)
      .lean(),
    PollVote.find({ eventId: event._id })
      .select('_id pollId votedAt')
      .sort({ votedAt: -1 })
      .limit(5)
      .lean(),
    AudienceQuestion.find({ eventId: event._id })
      .select('_id questionText status createdAt answeredAt')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    generateEventQrCode(event.eventCode, req),
  ]);

  const formattedPolls = await Promise.all(
    polls.map(async (poll) => {
      const results = await calculatePollResults(poll);
      return formatPoll(poll, { results });
    }),
  );
  const activePoll = formattedPolls.find((poll) => poll.status === 'active') || null;

  const formattedQuizzes = await Promise.all(
    quizzes.map(async (quiz) => {
      await syncExpiredQuestionIfNeeded(quiz);
      const quizIdStr = quiz._id.toString();
      const attemptsForQuiz = quizAttempts.filter((a) => a.quizId.toString() === quizIdStr);
      const currentIdx = quiz.currentQuestionIndex;
      const leaderboard = await buildQuizLeaderboard(quiz);
      return formatQuizForOrganizer(quiz, {
        progress: {
          totalParticipantsAttempted: attemptsForQuiz.length,
          answeredCurrentCount:
            currentIdx >= 0 ? leaderboard.filter((row) => row.answeredCount > currentIdx).length : 0,
        },
        leaderboard,
      });
    }),
  );
  const activeQuiz = formattedQuizzes.find((quiz) => quiz.status === 'active') || null;

  const qaCounts = {
    total: qaDocs.length,
    pending: 0,
    approved: 0,
    rejected: 0,
    answered: 0,
  };
  for (const q of qaDocs) {
    if (qaCounts[q.status] !== undefined) {
      qaCounts[q.status] += 1;
    }
  }

  const qaQuestions = sortQaQuestions(qaDocs).map((doc) => formatQuestionForOrganizer(doc));

  const distinctQuizParticipants = new Set(
    quizAttempts.map((attempt) => attempt.participantId.toString()),
  ).size;
  const activeQuizParticipation = activeQuiz
    ? activeQuiz.progress?.totalParticipantsAttempted || 0
    : distinctQuizParticipants;

  const activityItems = [
    ...recentJoins.map((item) => ({
      id: `join-${item._id.toString()}`,
      type: 'participant_joined',
      message: 'A participant joined the event',
      timestamp: item.joinedAt,
    })),
    ...recentVotes.map((item) => ({
      id: `vote-${item._id.toString()}`,
      type: 'poll_vote',
      message: 'New live poll vote recorded',
      timestamp: item.votedAt,
    })),
    ...quizAttempts.slice(0, 5).map((item) => ({
      id: `quiz-${item._id.toString()}`,
      type: 'quiz_attempt',
      message: 'Quiz answer submission recorded',
      timestamp: item.updatedAt || item.createdAt,
    })),
    ...recentQuestions.map((item) => ({
      id: `qa-${item._id.toString()}`,
      type: 'qa_question',
      message:
        item.status === 'answered'
          ? `Q&A answered: "${item.questionText.slice(0, 60)}"`
          : `New Q&A question (${item.status})`,
      timestamp: item.answeredAt || item.createdAt,
    })),
  ]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 12);

  const connectedParticipants = getConnectedParticipantCount(event._id);

  res.status(200).json({
    success: true,
    event: formatEvent(event, {
      participantCount: totalRegisteredParticipants,
      joinUrl: qr.joinUrl,
      qrCodeDataUrl: qr.qrCodeDataUrl,
    }),
    stats: {
      connectedParticipants,
      totalRegisteredParticipants,
      totalPolls: formattedPolls.length,
      totalVotes: totalPollVotes,
      totalQuizzes: formattedQuizzes.length,
      quizParticipation: activeQuizParticipation,
      totalQuizParticipants: distinctQuizParticipants,
      pendingQuestions: qaCounts.pending,
      approvedQuestions: qaCounts.approved,
      answeredQuestions: qaCounts.answered,
      rejectedQuestions: qaCounts.rejected,
      totalQuestions: qaCounts.total,
    },
    activePoll,
    polls: formattedPolls,
    activeQuiz,
    quizzes: formattedQuizzes,
    qaQuestions,
    qaCounts,
    recentActivity: activityItems,
    serverNow: new Date().toISOString(),
  });
});

export const goLiveEvent = asyncHandler(async (req, res, next) => {
  const { eventId } = req.params;
  assertObjectId(eventId);

  const event = await Event.findById(eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertOrganizerOrAdmin(event, req.user);

  if (!event.isActive) {
    const error = new Error('Deactivated events cannot go live.');
    error.statusCode = 400;
    return next(error);
  }

  if (event.status === 'cancelled') {
    const error = new Error('Cancelled events cannot be started.');
    error.statusCode = 400;
    return next(error);
  }

  if (event.status === 'completed') {
    const error = new Error('Completed events cannot be restarted.');
    error.statusCode = 400;
    return next(error);
  }

  if (event.status === 'live') {
    const error = new Error('This event is already live.');
    error.statusCode = 400;
    return next(error);
  }

  event.status = 'live';
  await event.save();
  await event.populate('organizer', 'name email');

  emitEventStarted(event._id, formatPublicEvent(event));

  const [participantCount, qr] = await Promise.all([
    EventParticipant.countDocuments({ eventId: event._id }),
    generateEventQrCode(event.eventCode, req),
  ]);

  res.status(200).json({
    success: true,
    message: 'Event is now live.',
    event: formatEvent(event, {
      participantCount,
      joinUrl: qr.joinUrl,
      qrCodeDataUrl: qr.qrCodeDataUrl,
    }),
  });
});

export const endEvent = asyncHandler(async (req, res, next) => {
  const { eventId } = req.params;
  assertObjectId(eventId);

  const event = await Event.findById(eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertOrganizerOrAdmin(event, req.user);

  if (event.status === 'completed') {
    const error = new Error('This event has already ended.');
    error.statusCode = 400;
    return next(error);
  }

  if (event.status === 'cancelled') {
    const error = new Error('Cancelled events cannot be ended.');
    error.statusCode = 400;
    return next(error);
  }

  if (event.status === 'draft') {
    const error = new Error('Draft events cannot be ended before going live.');
    error.statusCode = 400;
    return next(error);
  }

  const now = new Date();

  // Close any active polls cleanly
  const activePolls = await Poll.find({ eventId: event._id, status: 'active' });
  for (const poll of activePolls) {
    poll.status = 'closed';
    poll.endsAt = now;
    await poll.save();
    const results = await calculatePollResults(poll);
    emitPollClosed(event._id, formatPoll(poll), results);
  }

  // Finish any active quiz cleanly
  const activeQuizzes = await Quiz.find({ eventId: event._id, status: 'active' });
  for (const quiz of activeQuizzes) {
    clearQuestionTimer(quiz._id);
    quiz.questionStatus = 'closed';
    quiz.status = 'completed';
    quiz.endsAt = now;
    await quiz.save();
    await QuizAttempt.updateMany(
      { quizId: quiz._id, completedAt: null },
      { $set: { completedAt: now } },
    );
    const leaderboard = await buildQuizLeaderboard(quiz);
    emitQuizCompleted(event._id, {
      quiz: sanitizeQuizForParticipant(quiz, { includeClosedAnswers: true }),
      leaderboard,
    });
  }

  event.status = 'completed';
  await event.save();
  await event.populate('organizer', 'name email');

  emitEventEnded(event._id, formatPublicEvent(event));

  const [participantCount, qr] = await Promise.all([
    EventParticipant.countDocuments({ eventId: event._id }),
    generateEventQrCode(event.eventCode, req),
  ]);

  res.status(200).json({
    success: true,
    message: 'Event ended successfully.',
    event: formatEvent(event, {
      participantCount,
      joinUrl: qr.joinUrl,
      qrCodeDataUrl: qr.qrCodeDataUrl,
    }),
  });
});

