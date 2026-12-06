import { env } from '../config/env.js';

export function errorHandler(err, _req, res, _next) {
  const explicitStatus = err.statusCode || err.status;
  let statusCode =
    explicitStatus && Number.isInteger(explicitStatus) && explicitStatus >= 400
      ? explicitStatus
      : 500;
  let message = err.message || 'An unexpected error occurred.';

  if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Malformed JSON request payload.';
  } else if (err.type === 'entity.too.large') {
    statusCode = 413;
    message = 'Request payload exceeds maximum allowed size.';
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    const firstError = Object.values(err.errors || {})[0];
    message = firstError?.message || 'Validation failed.';
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = 'Invalid identifier format.';
  } else if (err.code === 11000) {
    statusCode = 409;
    const keys = Object.keys(err.keyPattern || {});
    const key = keys[0];
    if (key === 'email') {
      message = 'An account with this email already exists.';
    } else if (key === 'eventCode') {
      message = 'Event code conflict. Please try again.';
    } else if (key === 'pollId') {
      message = 'You have already voted on this poll.';
    } else if (key === 'quizId') {
      message = 'Quiz attempt already exists for this participant.';
    } else if (key === 'eventId' && keys.includes('userId')) {
      message = 'You have already joined this event.';
    } else if (key === 'eventId' && String(err.message || '').includes('quiz')) {
      message = 'Only one quiz can be active at a time for this event.';
    } else if (key === 'eventId' && String(err.message || '').includes('unique_pinned_question_per_event')) {
      message = 'Only one question can be pinned at a time for this event.';
    } else if (key === 'eventId') {
      message = 'Only one active session of this type is allowed at a time for this event.';
    } else {
      message = 'Duplicate record already exists.';
    }
  } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Invalid or expired authentication session.';
  }

  if (statusCode >= 500 && !env.isProduction) {
    console.error(`[Error ${statusCode}] ${message}`);
  }

  const safeMessage =
    statusCode >= 500 && env.isProduction ? 'Internal server error.' : message;

  res.status(statusCode).json({
    success: false,
    message: safeMessage,
  });
}
