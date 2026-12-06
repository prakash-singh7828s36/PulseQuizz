import { Router } from 'express';
import {
  createEvent,
  deleteEvent,
  endEvent,
  getEventById,
  getEventLiveDashboard,
  getJoinedEvents,
  getMyEvents,
  getPublicEventDetails,
  goLiveEvent,
  joinEventByCode,
  updateEvent,
  updateEventStatus,
} from '../controllers/event.controller.js';
import {
  exportEventAnalyticsCsv,
  getEventAnalytics,
} from '../controllers/analytics.controller.js';
import {
  authorizeRoles,
  protect,
  verifyOriginForCookieMutations,
} from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect, verifyOriginForCookieMutations);

// Organizer routes
router.post('/', authorizeRoles('organizer'), createEvent);
router.get('/my-events', authorizeRoles('organizer'), getMyEvents);

// Participant routes
router.post('/join', authorizeRoles('participant'), joinEventByCode);
router.get('/joined', authorizeRoles('participant'), getJoinedEvents);

// Event-specific routes
router.get('/:id/public', getPublicEventDetails);
router.get('/:eventId/live-dashboard', authorizeRoles('organizer', 'admin'), getEventLiveDashboard);
router.get('/:eventId/analytics', authorizeRoles('organizer', 'admin'), getEventAnalytics);
router.get(
  '/:eventId/analytics/export',
  authorizeRoles('organizer', 'admin'),
  exportEventAnalyticsCsv,
);
router.patch('/:eventId/go-live', authorizeRoles('organizer', 'admin'), goLiveEvent);
router.patch('/:eventId/end', authorizeRoles('organizer', 'admin'), endEvent);
router.get('/:id', authorizeRoles('organizer', 'admin'), getEventById);
router.patch('/:id', authorizeRoles('organizer', 'admin'), updateEvent);
router.patch('/:id/status', authorizeRoles('organizer', 'admin'), updateEventStatus);
router.delete('/:id', authorizeRoles('organizer', 'admin'), deleteEvent);

export default router;
