import mongoose from 'mongoose';
import Event from '../models/Event.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildEventAnalytics } from '../utils/eventAnalytics.js';
import { formatAnalyticsCsv } from '../utils/csvExport.js';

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
    const error = new Error('You do not have permission to access analytics for this event.');
    error.statusCode = 403;
    throw error;
  }
}

function sanitizeFilenameSegment(raw, fallback = 'report') {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 32);
  return cleaned || fallback;
}

export const getEventAnalytics = asyncHandler(async (req, res, next) => {
  const { eventId } = req.params;
  assertObjectId(eventId);

  const event = await Event.findById(eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertOrganizerOrAdmin(event, req.user);

  const range = typeof req.query?.range === 'string' ? req.query.range : 'all';
  const analytics = await buildEventAnalytics(event, range);

  res.status(200).json({
    success: true,
    analytics,
  });
});

export const exportEventAnalyticsCsv = asyncHandler(async (req, res, next) => {
  const { eventId } = req.params;
  assertObjectId(eventId);

  const event = await Event.findById(eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertOrganizerOrAdmin(event, req.user);

  const range = typeof req.query?.range === 'string' ? req.query.range : 'all';
  const exportType = typeof req.query?.type === 'string' ? req.query.type : 'overview';

  const analytics = await buildEventAnalytics(event, range);
  const csvContent = formatAnalyticsCsv(analytics, exportType);

  const safeType = sanitizeFilenameSegment(exportType.toLowerCase(), 'overview');
  const safeCode = sanitizeFilenameSegment(event.eventCode, 'event');
  const safeRange = sanitizeFilenameSegment(analytics.dateFilter.range, 'all');
  const filename = `pulse-${safeType}-${safeCode}-${safeRange}.csv`;

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  res.status(200).send(csvContent);
});
