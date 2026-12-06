import mongoose from 'mongoose';
import Poll, { POLL_STATUSES } from '../models/Poll.js';
import PollVote from '../models/PollVote.js';
import { emitPollClosed } from '../socket/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { calculatePollResults, formatPoll } from '../utils/pollResults.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const getAllPollsAdmin = asyncHandler(async (req, res, next) => {
  const { search = '', status = 'all', eventId } = req.query;

  const filter = {};

  if (eventId) {
    if (!mongoose.Types.ObjectId.isValid(eventId)) {
      const error = new Error('Invalid event identifier.');
      error.statusCode = 400;
      return next(error);
    }
    filter.eventId = eventId;
  }

  if (typeof status === 'string' && status.trim() && status.trim().toLowerCase() !== 'all') {
    const normalized = status.trim().toLowerCase();
    if (!POLL_STATUSES.includes(normalized)) {
      const error = new Error('Invalid poll status filter.');
      error.statusCode = 400;
      return next(error);
    }
    filter.status = normalized;
  }

  if (typeof search === 'string' && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    filter.question = regex;
  }

  const polls = await Poll.find(filter)
    .sort({ createdAt: -1 })
    .populate('eventId', 'title eventCode status isActive')
    .populate('organizerId', 'name email');

  const formatted = await Promise.all(
    polls.map(async (poll) => {
      const results = await calculatePollResults(poll);
      return formatPoll(poll, {
        event: poll.eventId && typeof poll.eventId === 'object'
          ? {
              id: poll.eventId._id?.toString(),
              title: poll.eventId.title,
              eventCode: poll.eventId.eventCode,
              status: poll.eventId.status,
              isActive: poll.eventId.isActive,
            }
          : null,
        organizer: poll.organizerId && typeof poll.organizerId === 'object'
          ? {
              id: poll.organizerId._id?.toString(),
              name: poll.organizerId.name,
              email: poll.organizerId.email,
            }
          : null,
        results,
      });
    }),
  );

  res.status(200).json({
    success: true,
    polls: formatted,
  });
});

export const forceClosePollAdmin = asyncHandler(async (req, res, next) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    const error = new Error('Invalid poll identifier.');
    error.statusCode = 400;
    return next(error);
  }

  const poll = await Poll.findById(req.params.id);
  if (!poll) {
    const error = new Error('Poll not found.');
    error.statusCode = 404;
    return next(error);
  }

  if (poll.status !== 'active') {
    const error = new Error('Only active polls can be closed by moderation.');
    error.statusCode = 400;
    return next(error);
  }

  poll.status = 'closed';
  poll.endsAt = new Date();
  await poll.save();

  const results = await calculatePollResults(poll);
  emitPollClosed(poll.eventId, formatPoll(poll), results);

  res.status(200).json({
    success: true,
    message: 'Poll closed by administrator.',
    poll: formatPoll(poll, { results }),
  });
});

export const deletePollAdmin = asyncHandler(async (req, res, next) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    const error = new Error('Invalid poll identifier.');
    error.statusCode = 400;
    return next(error);
  }

  const poll = await Poll.findById(req.params.id);
  if (!poll) {
    const error = new Error('Poll not found.');
    error.statusCode = 404;
    return next(error);
  }

  await PollVote.deleteMany({ pollId: poll._id });
  await poll.deleteOne();

  res.status(200).json({
    success: true,
    message: 'Poll deleted by administrator.',
  });
});
