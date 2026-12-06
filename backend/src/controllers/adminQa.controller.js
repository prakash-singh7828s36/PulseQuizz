import mongoose from 'mongoose';
import AudienceQuestion, { QA_STATUSES } from '../models/AudienceQuestion.js';
import {
  emitQaQuestionsUpdatedPrivate,
  emitQaQuestionsUpdatedPublic,
} from '../socket/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { formatQuestionForOrganizer } from '../utils/qaFormatter.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const getAllQaQuestionsAdmin = asyncHandler(async (req, res, next) => {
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
    if (!QA_STATUSES.includes(normalized)) {
      const error = new Error('Invalid question status filter.');
      error.statusCode = 400;
      return next(error);
    }
    filter.status = normalized;
  }

  if (typeof search === 'string' && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ questionText: regex }, { answerText: regex }];
  }

  const [questions, summaryRows] = await Promise.all([
    AudienceQuestion.find(filter)
      .sort({ isPinned: -1, createdAt: -1 })
      .populate('eventId', 'title eventCode status isActive')
      .populate('organizerId', 'name email'),
    AudienceQuestion.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  const summary = {
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    answered: 0,
  };
  for (const row of summaryRows) {
    if (summary[row._id] !== undefined) {
      summary[row._id] = row.count;
    }
    summary.total += row.count;
  }

  const formatted = questions.map((question) =>
    formatQuestionForOrganizer(question, {
      event:
        question.eventId && typeof question.eventId === 'object'
          ? {
              id: question.eventId._id?.toString(),
              title: question.eventId.title,
              eventCode: question.eventId.eventCode,
              status: question.eventId.status,
              isActive: question.eventId.isActive,
            }
          : null,
      organizer:
        question.organizerId && typeof question.organizerId === 'object'
          ? {
              id: question.organizerId._id?.toString(),
              name: question.organizerId.name,
              email: question.organizerId.email,
            }
          : null,
    }),
  );

  res.status(200).json({
    success: true,
    summary,
    questions: formatted,
  });
});

export const deleteQaQuestionAdmin = asyncHandler(async (req, res, next) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    const error = new Error('Invalid question identifier.');
    error.statusCode = 400;
    return next(error);
  }

  const question = await AudienceQuestion.findById(req.params.id);
  if (!question) {
    const error = new Error('Question not found.');
    error.statusCode = 404;
    return next(error);
  }

  const eventId = question.eventId;
  const participantId = question.participantId;
  const questionId = question._id.toString();
  const isPublic = ['approved', 'answered'].includes(question.status);

  await question.deleteOne();

  if (isPublic) {
    emitQaQuestionsUpdatedPublic(eventId, {
      action: 'deleted',
      questionId,
    });
  } else {
    emitQaQuestionsUpdatedPrivate(eventId, participantId, {
      action: 'deleted',
      questionId,
    });
  }

  res.status(200).json({
    success: true,
    message: 'Question removed by administrator.',
  });
});
