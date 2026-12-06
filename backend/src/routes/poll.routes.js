import { Router } from 'express';
import {
  activatePoll,
  closePoll,
  createPoll,
  deleteDraftPoll,
  getActivePollForEvent,
  getPollById,
  getPollResults,
  listEventPolls,
  submitVote,
  updateDraftPoll,
} from '../controllers/poll.controller.js';
import {
  authorizeRoles,
  protect,
  verifyOriginForCookieMutations,
} from '../middleware/authMiddleware.js';
import { voteRateLimiter } from '../middleware/rateLimitMiddleware.js';

const router = Router();

router.use(protect, verifyOriginForCookieMutations);

// Organizer routes
router.post('/', authorizeRoles('organizer'), createPoll);
router.get('/event/:eventId/active', authorizeRoles('participant', 'organizer', 'admin'), getActivePollForEvent);
router.get('/event/:eventId', authorizeRoles('organizer', 'admin'), listEventPolls);

// Participant & organizer poll routes
router.post('/:id/vote', authorizeRoles('participant'), voteRateLimiter, submitVote);
router.get('/:id/results', authorizeRoles('participant', 'organizer', 'admin'), getPollResults);

// Poll management routes
router.get('/:id', authorizeRoles('organizer', 'admin'), getPollById);
router.patch('/:id', authorizeRoles('organizer', 'admin'), updateDraftPoll);
router.patch('/:id/activate', authorizeRoles('organizer', 'admin'), activatePoll);
router.patch('/:id/close', authorizeRoles('organizer', 'admin'), closePoll);
router.delete('/:id', authorizeRoles('organizer', 'admin'), deleteDraftPoll);

export default router;
