import mongoose from 'mongoose';
import AudienceQuestion, { QA_STATUSES } from '../models/AudienceQuestion.js';
import Event from '../models/Event.js';
import EventParticipant from '../models/EventParticipant.js';
import {
  emitQaQuestionAnswered,
  emitQaQuestionApproved,
  emitQaQuestionHighlighted,
  emitQaQuestionNew,
  emitQaQuestionPinned,
  emitQaQuestionRejected,
  emitQaQuestionUnpinned,
  emitQaQuestionUpvoted,
  emitQaQuestionsUpdatedPrivate,
} from '../socket/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  formatQuestionForBroadcast,
  formatQuestionForOrganizer,
  formatQuestionForParticipant,
  sortQaQuestions,
} from '../utils/qaFormatter.js';

function assertObjectId(id, label = 'identifier') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    const error = new Error(`Invalid ${label}.`);
    error.statusCode = 400;
    throw error;
  }
}

function assertEventOrganizerOrAdmin(event, user) {
  if (user.role === 'admin') return;
  if (event.organizer.toString() !== user._id.toString()) {
    const error = new Error('You do not have permission to manage Q&A for this event.');
    error.statusCode = 403;
    throw error;
  }
}

async function assertJoinedParticipant(event, userId) {
  if (!event.isActive) {
    const error = new Error('This event is currently inactive.');
    error.statusCode = 403;
    throw error;
  }

  const membership = await EventParticipant.exists({
    eventId: event._id,
    userId,
  });

  if (!membership) {
    const error = new Error('Join this event before participating in live Q&A.');
    error.statusCode = 403;
    throw error;
  }
}

function validateQuestionText(rawText) {
  if (typeof rawText !== 'string') {
    const error = new Error('Question text must be a valid string.');
    error.statusCode = 400;
    throw error;
  }

  const trimmed = rawText.trim();
  if (!trimmed) {
    const error = new Error('Question text cannot be empty.');
    error.statusCode = 400;
    throw error;
  }

  if (trimmed.length < 5) {
    const error = new Error('Question must be at least 5 characters.');
    error.statusCode = 400;
    throw error;
  }

  if (trimmed.length > 500) {
    const error = new Error('Question cannot exceed 500 characters.');
    error.statusCode = 400;
    throw error;
  }

  return trimmed;
}

export const submitQuestion = asyncHandler(async (req, res, next) => {
  const { eventId } = req.params;
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  await assertJoinedParticipant(event, req.user._id);

  if (['completed', 'cancelled'].includes(event.status)) {
    const error = new Error('Q&A submissions are closed for completed or cancelled events.');
    error.statusCode = 400;
    return next(error);
  }

  const cleanText = validateQuestionText(req.body?.questionText);

  const question = await AudienceQuestion.create({
    eventId: event._id,
    organizerId: event.organizer,
    participantId: req.user._id,
    questionText: cleanText,
    status: 'pending',
    upvotesCount: 0,
    upvotedBy: [],
  });

  emitQaQuestionNew(event._id, req.user._id, formatQuestionForBroadcast(question));

  res.status(201).json({
    success: true,
    message: 'Question submitted for organizer approval.',
    question: formatQuestionForParticipant(question, req.user._id),
  });
});

export const getApprovedQuestions = asyncHandler(async (req, res, next) => {
  const { eventId } = req.params;
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  if (req.user.role === 'participant') {
    await assertJoinedParticipant(event, req.user._id);
  } else {
    assertEventOrganizerOrAdmin(event, req.user);
  }

  const docs = await AudienceQuestion.find({
    eventId: event._id,
    status: { $in: ['approved', 'answered'] },
  }).lean();

  const sorted = sortQaQuestions(docs).map((doc) =>
    formatQuestionForParticipant(doc, req.user._id),
  );

  res.status(200).json({
    success: true,
    questions: sorted,
  });
});

export const getMyQuestions = asyncHandler(async (req, res, next) => {
  const { eventId } = req.params;
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  await assertJoinedParticipant(event, req.user._id);

  const docs = await AudienceQuestion.find({
    eventId: event._id,
    participantId: req.user._id,
  })
    .sort({ createdAt: -1 })
    .lean();

  res.status(200).json({
    success: true,
    questions: docs.map((doc) => formatQuestionForParticipant(doc, req.user._id)),
  });
});

export const updateMyPendingQuestion = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'question ID');

  const question = await AudienceQuestion.findById(req.params.id);
  if (!question) {
    const error = new Error('Question not found.');
    error.statusCode = 404;
    return next(error);
  }

  if (question.participantId.toString() !== req.user._id.toString()) {
    const error = new Error('You can only edit your own questions.');
    error.statusCode = 403;
    return next(error);
  }

  const event = await Event.findById(question.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  await assertJoinedParticipant(event, req.user._id);

  if (question.status !== 'pending') {
    const error = new Error('Only pending questions can be edited.');
    error.statusCode = 400;
    return next(error);
  }

  question.questionText = validateQuestionText(req.body?.questionText);
  await question.save();

  emitQaQuestionsUpdatedPrivate(question.eventId, req.user._id, {
    action: 'edited',
    questionId: question._id.toString(),
    question: formatQuestionForBroadcast(question),
  });

  res.status(200).json({
    success: true,
    message: 'Pending question updated.',
    question: formatQuestionForParticipant(question, req.user._id),
  });
});

export const deleteMyPendingQuestion = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'question ID');

  const question = await AudienceQuestion.findById(req.params.id);
  if (!question) {
    const error = new Error('Question not found.');
    error.statusCode = 404;
    return next(error);
  }

  if (question.participantId.toString() !== req.user._id.toString()) {
    const error = new Error('You can only delete your own questions.');
    error.statusCode = 403;
    return next(error);
  }

  const event = await Event.findById(question.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  await assertJoinedParticipant(event, req.user._id);

  if (question.status !== 'pending') {
    const error = new Error('Only pending questions can be deleted.');
    error.statusCode = 400;
    return next(error);
  }

  const questionId = question._id.toString();
  await question.deleteOne();

  emitQaQuestionsUpdatedPrivate(question.eventId, req.user._id, {
    action: 'deleted',
    questionId,
  });

  res.status(200).json({
    success: true,
    message: 'Pending question deleted.',
  });
});

export const upvoteQuestion = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'question ID');

  const existing = await AudienceQuestion.findById(req.params.id);
  if (!existing) {
    const error = new Error('Question not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(existing.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  await assertJoinedParticipant(event, req.user._id);

  if (!['approved', 'answered'].includes(existing.status)) {
    const error = new Error('Only approved or answered questions can be upvoted.');
    error.statusCode = 400;
    return next(error);
  }

  const updated = await AudienceQuestion.findOneAndUpdate(
    {
      _id: existing._id,
      status: { $in: ['approved', 'answered'] },
      upvotedBy: { $ne: req.user._id },
    },
    {
      $addToSet: { upvotedBy: req.user._id },
      $inc: { upvotesCount: 1 },
    },
    { new: true },
  );

  if (!updated) {
    const error = new Error('You have already upvoted this question.');
    error.statusCode = 409;
    return next(error);
  }

  if (updated.upvotesCount !== updated.upvotedBy.length) {
    updated.upvotesCount = updated.upvotedBy.length;
    await updated.save();
  }

  emitQaQuestionUpvoted(updated.eventId, formatQuestionForBroadcast(updated));

  res.status(200).json({
    success: true,
    message: 'Question upvoted.',
    question: formatQuestionForParticipant(updated, req.user._id),
  });
});

export const removeQuestionUpvote = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'question ID');

  const existing = await AudienceQuestion.findById(req.params.id);
  if (!existing) {
    const error = new Error('Question not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(existing.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  await assertJoinedParticipant(event, req.user._id);

  if (!['approved', 'answered'].includes(existing.status)) {
    const error = new Error('Only approved or answered questions can have upvotes modified.');
    error.statusCode = 400;
    return next(error);
  }

  const updated = await AudienceQuestion.findOneAndUpdate(
    {
      _id: existing._id,
      upvotedBy: req.user._id,
    },
    {
      $pull: { upvotedBy: req.user._id },
      $inc: { upvotesCount: -1 },
    },
    { new: true },
  );

  if (!updated) {
    const error = new Error('You have not upvoted this question.');
    error.statusCode = 400;
    return next(error);
  }

  const clampedCount = Math.max(0, updated.upvotedBy.length);
  if (updated.upvotesCount !== clampedCount) {
    updated.upvotesCount = clampedCount;
    await updated.save();
  }

  emitQaQuestionUpvoted(updated.eventId, formatQuestionForBroadcast(updated));

  res.status(200).json({
    success: true,
    message: 'Upvote removed.',
    question: formatQuestionForParticipant(updated, req.user._id),
  });
});

export const manageEventQuestions = asyncHandler(async (req, res, next) => {
  const { eventId } = req.params;
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertEventOrganizerOrAdmin(event, req.user);

  const { status = 'all' } = req.query;
  const filter = { eventId: event._id };

  if (typeof status === 'string' && status.trim() && status.trim().toLowerCase() !== 'all') {
    const normalizedStatus = status.trim().toLowerCase();
    if (!QA_STATUSES.includes(normalizedStatus)) {
      const error = new Error('Invalid question status filter.');
      error.statusCode = 400;
      return next(error);
    }
    filter.status = normalizedStatus;
  }

  const allDocs = await AudienceQuestion.find({ eventId: event._id }).lean();
  const counts = {
    all: allDocs.length,
    pending: 0,
    approved: 0,
    rejected: 0,
    answered: 0,
  };
  for (const doc of allDocs) {
    if (counts[doc.status] !== undefined) {
      counts[doc.status] += 1;
    }
  }

  const matchingDocs = filter.status
    ? allDocs.filter((doc) => doc.status === filter.status)
    : allDocs;

  const sorted = sortQaQuestions(matchingDocs).map((doc) => formatQuestionForOrganizer(doc));

  res.status(200).json({
    success: true,
    counts,
    questions: sorted,
  });
});

export const approveQuestion = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'question ID');

  const question = await AudienceQuestion.findById(req.params.id);
  if (!question) {
    const error = new Error('Question not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(question.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertEventOrganizerOrAdmin(event, req.user);

  if (!['pending', 'rejected'].includes(question.status)) {
    const error = new Error('Only pending or rejected questions can be approved.');
    error.statusCode = 400;
    return next(error);
  }

  question.status = 'approved';
  await question.save();

  emitQaQuestionApproved(
    question.eventId,
    question.participantId,
    formatQuestionForBroadcast(question),
  );

  res.status(200).json({
    success: true,
    message: 'Question approved and published to participants.',
    question: formatQuestionForOrganizer(question),
  });
});

export const rejectQuestion = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'question ID');

  const question = await AudienceQuestion.findById(req.params.id);
  if (!question) {
    const error = new Error('Question not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(question.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertEventOrganizerOrAdmin(event, req.user);

  if (question.status === 'rejected' || question.status === 'answered') {
    const error = new Error('Answered or already rejected questions cannot be rejected.');
    error.statusCode = 400;
    return next(error);
  }

  const wasApproved = question.status === 'approved';
  question.status = 'rejected';
  question.isPinned = false;
  question.isHighlighted = false;
  await question.save();

  emitQaQuestionRejected(
    question.eventId,
    question.participantId,
    formatQuestionForBroadcast(question),
    wasApproved,
  );

  res.status(200).json({
    success: true,
    message: 'Question rejected.',
    question: formatQuestionForOrganizer(question),
  });
});

export const togglePinQuestion = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'question ID');

  const question = await AudienceQuestion.findById(req.params.id);
  if (!question) {
    const error = new Error('Question not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(question.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertEventOrganizerOrAdmin(event, req.user);

  if (!['approved', 'answered'].includes(question.status)) {
    const error = new Error('Only approved questions can be pinned.');
    error.statusCode = 400;
    return next(error);
  }

  const requestedPin =
    typeof req.body?.isPinned === 'boolean' ? req.body.isPinned : !question.isPinned;

  if (requestedPin) {
    const previouslyPinned = await AudienceQuestion.find({
      eventId: question.eventId,
      isPinned: true,
      _id: { $ne: question._id },
    });

    if (previouslyPinned.length > 0) {
      await AudienceQuestion.updateMany(
        { eventId: question.eventId, isPinned: true, _id: { $ne: question._id } },
        { $set: { isPinned: false } },
      );

      for (const prevDoc of previouslyPinned) {
        prevDoc.isPinned = false;
        emitQaQuestionUnpinned(question.eventId, formatQuestionForBroadcast(prevDoc));
      }
    }

    question.isPinned = true;
    await question.save();
    emitQaQuestionPinned(question.eventId, formatQuestionForBroadcast(question));
  } else {
    question.isPinned = false;
    await question.save();
    emitQaQuestionUnpinned(question.eventId, formatQuestionForBroadcast(question));
  }

  res.status(200).json({
    success: true,
    message: question.isPinned ? 'Question pinned to top.' : 'Question unpinned.',
    question: formatQuestionForOrganizer(question),
  });
});

export const toggleHighlightQuestion = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'question ID');

  const question = await AudienceQuestion.findById(req.params.id);
  if (!question) {
    const error = new Error('Question not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(question.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertEventOrganizerOrAdmin(event, req.user);

  if (!['approved', 'answered'].includes(question.status)) {
    const error = new Error('Only approved questions can be highlighted.');
    error.statusCode = 400;
    return next(error);
  }

  const requestedHighlight =
    typeof req.body?.isHighlighted === 'boolean'
      ? req.body.isHighlighted
      : !question.isHighlighted;

  question.isHighlighted = requestedHighlight;
  await question.save();

  emitQaQuestionHighlighted(question.eventId, formatQuestionForBroadcast(question));

  res.status(200).json({
    success: true,
    message: question.isHighlighted ? 'Question highlighted.' : 'Highlight removed.',
    question: formatQuestionForOrganizer(question),
  });
});

export const answerQuestion = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'question ID');

  const question = await AudienceQuestion.findById(req.params.id);
  if (!question) {
    const error = new Error('Question not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(question.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertEventOrganizerOrAdmin(event, req.user);

  if (!['approved', 'answered'].includes(question.status)) {
    const error = new Error('Only approved questions can be answered.');
    error.statusCode = 400;
    return next(error);
  }

  const { answerText } = req.body || {};
  if (typeof answerText !== 'string' || answerText.trim().length < 2) {
    const error = new Error('Answer text must be at least 2 characters.');
    error.statusCode = 400;
    return next(error);
  }

  if (answerText.trim().length > 2000) {
    const error = new Error('Answer cannot exceed 2000 characters.');
    error.statusCode = 400;
    return next(error);
  }

  question.answerText = answerText.trim();
  question.status = 'answered';
  question.answeredAt = new Date();
  await question.save();

  emitQaQuestionAnswered(
    question.eventId,
    question.participantId,
    formatQuestionForBroadcast(question),
  );

  res.status(200).json({
    success: true,
    message: 'Answer published.',
    question: formatQuestionForOrganizer(question),
  });
});
