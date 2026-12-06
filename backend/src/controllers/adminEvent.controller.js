import mongoose from 'mongoose';
import Event, { EVENT_STATUSES } from '../models/Event.js';
import EventParticipant from '../models/EventParticipant.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { generateEventQrCode } from '../utils/qrCode.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const getAllEventsAdmin = asyncHandler(async (req, res, next) => {
  const { search = '', status = 'all', isActive } = req.query;

  const filter = {};

  if (typeof status === 'string' && status.trim() && status.trim().toLowerCase() !== 'all') {
    const normalizedStatus = status.trim().toLowerCase();
    if (!EVENT_STATUSES.includes(normalizedStatus)) {
      const error = new Error('Invalid status filter value.');
      error.statusCode = 400;
      return next(error);
    }
    filter.status = normalizedStatus;
  }

  if (typeof isActive === 'string' && isActive.trim() !== '') {
    if (isActive === 'true') filter.isActive = true;
    else if (isActive === 'false') filter.isActive = false;
  }

  if (typeof search === 'string' && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ title: regex }, { eventCode: regex }, { location: regex }];
  }

  const [events, allSummary] = await Promise.all([
    Event.find(filter)
      .sort({ createdAt: -1 })
      .populate('organizer', 'name email role'),
    Event.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          live: { $sum: { $cond: [{ $eq: ['$status', 'live'] }, 1, 0] } },
          upcoming: { $sum: { $cond: [{ $eq: ['$status', 'upcoming'] }, 1, 0] } },
          inactive: { $sum: { $cond: [{ $eq: ['$isActive', false] }, 1, 0] } },
        },
      },
    ]),
  ]);

  const eventIds = events.map((evt) => evt._id);
  const participantRows = eventIds.length
    ? await EventParticipant.aggregate([
        { $match: { eventId: { $in: eventIds } } },
        { $group: { _id: '$eventId', count: { $sum: 1 } } },
      ])
    : [];

  const countsMap = new Map(
    participantRows.map((row) => [row._id.toString(), row.count]),
  );

  const formattedEvents = await Promise.all(
    events.map(async (evt) => {
      const qr = await generateEventQrCode(evt.eventCode, req);
      return {
        id: evt._id.toString(),
        title: evt.title,
        description: evt.description || '',
        eventCode: evt.eventCode,
        organizer: evt.organizer
          ? {
              id: evt.organizer._id?.toString(),
              name: evt.organizer.name,
              email: evt.organizer.email,
            }
          : null,
        startDate: evt.startDate,
        endDate: evt.endDate,
        location: evt.location,
        coverImage: evt.coverImage || '',
        status: evt.status,
        isActive: evt.isActive,
        participantCount: countsMap.get(evt._id.toString()) || 0,
        joinUrl: qr.joinUrl,
        createdAt: evt.createdAt,
        updatedAt: evt.updatedAt,
      };
    }),
  );

  const summary = allSummary[0] || {
    total: 0,
    live: 0,
    upcoming: 0,
    inactive: 0,
  };

  res.status(200).json({
    success: true,
    summary: {
      total: summary.total,
      live: summary.live,
      upcoming: summary.upcoming,
      inactive: summary.inactive,
    },
    events: formattedEvents,
  });
});

export const toggleEventActiveAdmin = asyncHandler(async (req, res, next) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    const error = new Error('Invalid event identifier.');
    error.statusCode = 400;
    return next(error);
  }

  const event = await Event.findById(req.params.id).populate(
    'organizer',
    'name email',
  );
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  const { isActive } = req.body || {};
  if (isActive !== undefined && typeof isActive !== 'boolean') {
    const error = new Error('isActive must be a boolean.');
    error.statusCode = 400;
    return next(error);
  }

  event.isActive = typeof isActive === 'boolean' ? isActive : !event.isActive;
  await event.save();

  const participantCount = await EventParticipant.countDocuments({
    eventId: event._id,
  });

  res.status(200).json({
    success: true,
    message: `Event ${event.isActive ? 'activated' : 'deactivated'} successfully.`,
    event: {
      id: event._id.toString(),
      title: event.title,
      eventCode: event.eventCode,
      organizer: event.organizer
        ? {
            id: event.organizer._id?.toString(),
            name: event.organizer.name,
            email: event.organizer.email,
          }
        : null,
      startDate: event.startDate,
      endDate: event.endDate,
      location: event.location,
      status: event.status,
      isActive: event.isActive,
      participantCount,
      createdAt: event.createdAt,
      updatedAt: event.updatedAt,
    },
  });
});
