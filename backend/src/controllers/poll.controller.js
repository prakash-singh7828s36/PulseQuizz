import mongoose from 'mongoose';
import Event from '../models/Event.js';
import EventParticipant from '../models/EventParticipant.js';
import Poll from '../models/Poll.js';
import PollVote from '../models/PollVote.js';
import {
  emitPollActivated,
  emitPollClosed,
  emitPollVoteAndResults,
} from '../socket/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { calculatePollResults, formatPoll } from '../utils/pollResults.js';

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
    const error = new Error('You do not have permission to manage polls for this event.');
    error.statusCode = 403;
    throw error;
  }
}

function normalizeAndValidateOptions(rawOptions) {
  if (!Array.isArray(rawOptions)) {
    const error = new Error('Poll options must be provided as an array.');
    error.statusCode = 400;
    throw error;
  }

  const trimmed = rawOptions.map((opt) => {
    if (typeof opt !== 'string') {
      const error = new Error('Each poll option must be valid text.');
      error.statusCode = 400;
      throw error;
    }
    return opt.trim();
  });

  if (trimmed.some((opt) => opt.length === 0)) {
    const error = new Error('Poll options cannot be empty.');
    error.statusCode = 400;
    throw error;
  }

  if (trimmed.length < 2 || trimmed.length > 6) {
    const error = new Error('A poll must have between 2 and 6 options.');
    error.statusCode = 400;
    throw error;
  }

  if (trimmed.some((opt) => opt.length > 150)) {
    const error = new Error('Each poll option cannot exceed 150 characters.');
    error.statusCode = 400;
    throw error;
  }

  const uniqueLower = new Set(trimmed.map((opt) => opt.toLowerCase()));
  if (uniqueLower.size !== trimmed.length) {
    const error = new Error('Poll options must be distinct.');
    error.statusCode = 400;
    throw error;
  }

  return trimmed;
}

function parseOptionalDate(value, label) {
  if (value === undefined || value === null || value === '') return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    const error = new Error(`Please provide a valid ${label}.`);
    error.statusCode = 400;
    throw error;
  }
  return parsed;
}

export const createPoll = asyncHandler(async (req, res, next) => {
  const {
    eventId,
    question,
    options,
    allowMultipleAnswers = false,
    showResults = true,
    startsAt,
    endsAt,
  } = req.body || {};

  assertObjectId(eventId, 'event ID');

  if (typeof question !== 'string' || question.trim().length < 3) {
    const error = new Error('Poll question must be at least 3 characters.');
    error.statusCode = 400;
    return next(error);
  }

  if (typeof allowMultipleAnswers !== 'boolean' || typeof showResults !== 'boolean') {
    const error = new Error('Poll configuration flags must be boolean values.');
    error.statusCode = 400;
    return next(error);
  }

  const event = await Event.findById(eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertEventOrganizerOrAdmin(event, req.user);

  const normalizedOptions = normalizeAndValidateOptions(options);
  const parsedStart = parseOptionalDate(startsAt, 'start time');
  const parsedEnd = parseOptionalDate(endsAt, 'end time');

  if (parsedStart && parsedEnd && parsedEnd.getTime() < parsedStart.getTime()) {
    const error = new Error('Poll end time cannot be earlier than start time.');
    error.statusCode = 400;
    return next(error);
  }

  const poll = await Poll.create({
    eventId: event._id,
    organizerId: event.organizer,
    question: question.trim(),
    options: normalizedOptions,
    status: 'draft',
    allowMultipleAnswers,
    showResults,
    startsAt: parsedStart,
    endsAt: parsedEnd,
  });

  const results = await calculatePollResults(poll);

  res.status(201).json({
    success: true,
    message: 'Poll created as draft.',
    poll: formatPoll(poll, { results }),
  });
});

export const listEventPolls = asyncHandler(async (req, res, next) => {
  const { eventId } = req.params;
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertEventOrganizerOrAdmin(event, req.user);

  const polls = await Poll.find({ eventId: event._id }).sort({ createdAt: -1 });
  const enriched = await Promise.all(
    polls.map(async (poll) => {
      const results = await calculatePollResults(poll);
      return formatPoll(poll, { results });
    }),
  );

  res.status(200).json({
    success: true,
    polls: enriched,
  });
});

export const getPollById = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'poll ID');

  const poll = await Poll.findById(req.params.id);
  if (!poll) {
    const error = new Error('Poll not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(poll.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertEventOrganizerOrAdmin(event, req.user);

  const results = await calculatePollResults(poll);

  res.status(200).json({
    success: true,
    poll: formatPoll(poll, { results }),
  });
});

export const updateDraftPoll = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'poll ID');

  const poll = await Poll.findById(req.params.id);
  if (!poll) {
    const error = new Error('Poll not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(poll.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertEventOrganizerOrAdmin(event, req.user);

  if (poll.status !== 'draft') {
    const error = new Error('Only draft polls can be edited.');
    error.statusCode = 400;
    return next(error);
  }

  const {
    question,
    options,
    allowMultipleAnswers,
    showResults,
    startsAt,
    endsAt,
  } = req.body || {};

  if (question !== undefined) {
    if (typeof question !== 'string' || question.trim().length < 3) {
      const error = new Error('Poll question must be at least 3 characters.');
      error.statusCode = 400;
      return next(error);
    }
    poll.question = question.trim();
  }

  if (options !== undefined) {
    poll.options = normalizeAndValidateOptions(options);
  }

  if (allowMultipleAnswers !== undefined) {
    if (typeof allowMultipleAnswers !== 'boolean') {
      const error = new Error('allowMultipleAnswers must be a boolean.');
      error.statusCode = 400;
      return next(error);
    }
    poll.allowMultipleAnswers = allowMultipleAnswers;
  }

  if (showResults !== undefined) {
    if (typeof showResults !== 'boolean') {
      const error = new Error('showResults must be a boolean.');
      error.statusCode = 400;
      return next(error);
    }
    poll.showResults = showResults;
  }

  if (startsAt !== undefined) {
    poll.startsAt = parseOptionalDate(startsAt, 'start time');
  }

  if (endsAt !== undefined) {
    poll.endsAt = parseOptionalDate(endsAt, 'end time');
  }

  await poll.save();
  const results = await calculatePollResults(poll);

  res.status(200).json({
    success: true,
    message: 'Draft poll updated.',
    poll: formatPoll(poll, { results }),
  });
});

export const activatePoll = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'poll ID');

  const poll = await Poll.findById(req.params.id);
  if (!poll) {
    const error = new Error('Poll not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(poll.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertEventOrganizerOrAdmin(event, req.user);

  if (!event.isActive || ['cancelled', 'completed'].includes(event.status)) {
    const error = new Error('Polls cannot be activated for an inactive, completed, or cancelled event.');
    error.statusCode = 400;
    return next(error);
  }

  if (poll.status === 'active') {
    const error = new Error('This poll is already active.');
    error.statusCode = 400;
    return next(error);
  }

  if (poll.status === 'closed') {
    const error = new Error('Closed polls cannot be reactivated.');
    error.statusCode = 400;
    return next(error);
  }

  const anotherActive = await Poll.exists({
    eventId: poll.eventId,
    status: 'active',
    _id: { $ne: poll._id },
  });

  if (anotherActive) {
    const error = new Error(
      'Another poll is already active for this event. Close it before activating another poll.',
    );
    error.statusCode = 409;
    return next(error);
  }

  poll.status = 'active';
  poll.startsAt = poll.startsAt || new Date();
  await poll.save();

  const results = await calculatePollResults(poll);
  const formatted = formatPoll(poll, { results });

  emitPollActivated(poll.eventId, formatPoll(poll), results);

  res.status(200).json({
    success: true,
    message: 'Poll is now live.',
    poll: formatted,
  });
});

export const closePoll = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'poll ID');

  const poll = await Poll.findById(req.params.id);
  if (!poll) {
    const error = new Error('Poll not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(poll.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertEventOrganizerOrAdmin(event, req.user);

  if (poll.status === 'closed') {
    const error = new Error('This poll is already closed.');
    error.statusCode = 400;
    return next(error);
  }

  if (poll.status === 'draft') {
    const error = new Error('Draft polls must be activated before closing.');
    error.statusCode = 400;
    return next(error);
  }

  poll.status = 'closed';
  poll.endsAt = new Date();
  await poll.save();

  const results = await calculatePollResults(poll);
  const formatted = formatPoll(poll, { results });

  emitPollClosed(poll.eventId, formatPoll(poll), results);

  res.status(200).json({
    success: true,
    message: 'Poll closed.',
    poll: formatted,
  });
});

export const deleteDraftPoll = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'poll ID');

  const poll = await Poll.findById(req.params.id);
  if (!poll) {
    const error = new Error('Poll not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(poll.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertEventOrganizerOrAdmin(event, req.user);

  if (poll.status !== 'draft') {
    const error = new Error('Only draft polls can be deleted.');
    error.statusCode = 400;
    return next(error);
  }

  await PollVote.deleteMany({ pollId: poll._id });
  await poll.deleteOne();

  res.status(200).json({
    success: true,
    message: 'Draft poll deleted.',
  });
});

export const getActivePollForEvent = asyncHandler(async (req, res, next) => {
  const { eventId } = req.params;
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  if (req.user.role === 'participant') {
    if (!event.isActive) {
      const error = new Error('This event is currently inactive.');
      error.statusCode = 403;
      return next(error);
    }

    const joined = await EventParticipant.exists({
      eventId: event._id,
      userId: req.user._id,
    });
    if (!joined) {
      const error = new Error('Join this event before accessing its live polls.');
      error.statusCode = 403;
      return next(error);
    }
  } else {
    assertEventOrganizerOrAdmin(event, req.user);
  }

  const activePoll = await Poll.findOne({ eventId: event._id, status: 'active' });

  if (!activePoll) {
    const latestClosed = await Poll.findOne({
      eventId: event._id,
      status: 'closed',
    }).sort({ endsAt: -1, updatedAt: -1 });

    let recentClosedPoll = null;
    if (latestClosed) {
      const [closedResults, myVote] = await Promise.all([
        calculatePollResults(latestClosed),
        req.user.role === 'participant'
          ? PollVote.findOne({ pollId: latestClosed._id, participantId: req.user._id })
          : null,
      ]);
      recentClosedPoll = formatPoll(latestClosed, {
        hasVoted: Boolean(myVote),
        mySelectedOptions: myVote ? myVote.selectedOptions : [],
        results: closedResults,
      });
    }

    res.status(200).json({
      success: true,
      poll: null,
      recentClosedPoll,
    });
    return;
  }

  const [myVote, results] = await Promise.all([
    req.user.role === 'participant'
      ? PollVote.findOne({ pollId: activePoll._id, participantId: req.user._id })
      : null,
    calculatePollResults(activePoll),
  ]);

  const canSeeBreakdown = activePoll.showResults || req.user.role !== 'participant';

  res.status(200).json({
    success: true,
    poll: formatPoll(activePoll, {
      hasVoted: Boolean(myVote),
      mySelectedOptions: myVote ? myVote.selectedOptions : [],
      totalVotes: results.totalVotes,
      participationCount: results.participationCount,
      results: canSeeBreakdown ? results : null,
    }),
    recentClosedPoll: null,
  });
});

export const submitVote = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'poll ID');

  const poll = await Poll.findById(req.params.id);
  if (!poll) {
    const error = new Error('Poll not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(poll.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  if (!event.isActive) {
    const error = new Error('This event is currently inactive.');
    error.statusCode = 403;
    return next(error);
  }

  if (poll.status !== 'active') {
    const error = new Error('Voting is only open while a poll is active.');
    error.statusCode = 400;
    return next(error);
  }

  const isJoined = await EventParticipant.exists({
    eventId: poll.eventId,
    userId: req.user._id,
  });

  if (!isJoined) {
    const error = new Error('Only joined participants can vote in this event.');
    error.statusCode = 403;
    return next(error);
  }

  const { selectedOptions } = req.body || {};

  if (!Array.isArray(selectedOptions) || selectedOptions.length === 0) {
    const error = new Error('Please select at least one option to vote.');
    error.statusCode = 400;
    return next(error);
  }

  if (!poll.allowMultipleAnswers && selectedOptions.length !== 1) {
    const error = new Error('This poll allows selecting only one answer.');
    error.statusCode = 400;
    return next(error);
  }

  const invalidOption = selectedOptions.some(
    (idx) => !Number.isInteger(idx) || idx < 0 || idx >= poll.options.length,
  );
  if (invalidOption) {
    const error = new Error('One or more selected options are invalid.');
    error.statusCode = 400;
    return next(error);
  }

  const deduplicated = [...new Set(selectedOptions)].sort((a, b) => a - b);
  if (deduplicated.length !== selectedOptions.length) {
    const error = new Error('Duplicate option selections are not allowed.');
    error.statusCode = 400;
    return next(error);
  }

  const existingVote = await PollVote.findOne({
    pollId: poll._id,
    participantId: req.user._id,
  });

  if (existingVote) {
    const error = new Error('You have already voted on this poll.');
    error.statusCode = 409;
    return next(error);
  }

  await PollVote.create({
    pollId: poll._id,
    eventId: poll.eventId,
    participantId: req.user._id,
    selectedOptions: deduplicated,
  });

  const results = await calculatePollResults(poll);

  emitPollVoteAndResults(poll.eventId, formatPoll(poll), results);

  res.status(201).json({
    success: true,
    message: 'Your vote has been recorded.',
    hasVoted: true,
    mySelectedOptions: deduplicated,
    totalVotes: results.totalVotes,
    participationCount: results.participationCount,
    results: poll.showResults ? results : null,
  });
});

export const getPollResults = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'poll ID');

  const poll = await Poll.findById(req.params.id);
  if (!poll) {
    const error = new Error('Poll not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(poll.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  if (req.user.role === 'participant') {
    if (!event.isActive) {
      const error = new Error('This event is currently inactive.');
      error.statusCode = 403;
      return next(error);
    }

    const isJoined = await EventParticipant.exists({
      eventId: event._id,
      userId: req.user._id,
    });

    if (!isJoined) {
      const error = new Error('Only joined participants can view poll results.');
      error.statusCode = 403;
      return next(error);
    }

    if (!poll.showResults && poll.status === 'active') {
      const error = new Error('Results are hidden until the organizer closes this poll.');
      error.statusCode = 403;
      return next(error);
    }
  } else {
    assertEventOrganizerOrAdmin(event, req.user);
  }

  const [results, myVote] = await Promise.all([
    calculatePollResults(poll),
    req.user.role === 'participant'
      ? PollVote.findOne({ pollId: poll._id, participantId: req.user._id })
      : null,
  ]);

  res.status(200).json({
    success: true,
    poll: formatPoll(poll),
    hasVoted: Boolean(myVote),
    mySelectedOptions: myVote ? myVote.selectedOptions : [],
    results,
  });
});
