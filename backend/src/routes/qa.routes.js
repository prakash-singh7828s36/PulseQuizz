import { Router } from 'express';
import {
  answerQuestion,
  approveQuestion,
  deleteMyPendingQuestion,
  getApprovedQuestions,
  getMyQuestions,
  manageEventQuestions,
  rejectQuestion,
  removeQuestionUpvote,
  submitQuestion,
  toggleHighlightQuestion,
  togglePinQuestion,
  updateMyPendingQuestion,
  upvoteQuestion,
} from '../controllers/qa.controller.js';
import {
  authorizeRoles,
  protect,
  verifyOriginForCookieMutations,
} from '../middleware/authMiddleware.js';
import { qaQuestionRateLimiter } from '../middleware/rateLimitMiddleware.js';

const router = Router();

router.use(protect, verifyOriginForCookieMutations);

// Participant & shared event Q&A feeds
router.post(
  '/events/:eventId/questions',
  authorizeRoles('participant'),
  qaQuestionRateLimiter,
  submitQuestion,
);
router.get(
  '/events/:eventId/questions',
  authorizeRoles('participant', 'organizer', 'admin'),
  getApprovedQuestions,
);
router.get('/events/:eventId/my-questions', authorizeRoles('participant'), getMyQuestions);

// Participant own pending edit/delete & upvotes
router.patch('/questions/:id', authorizeRoles('participant'), updateMyPendingQuestion);
router.delete('/questions/:id', authorizeRoles('participant'), deleteMyPendingQuestion);
router.post('/questions/:id/upvote', authorizeRoles('participant'), upvoteQuestion);
router.delete('/questions/:id/upvote', authorizeRoles('participant'), removeQuestionUpvote);

// Organizer & admin moderation
router.get('/events/:eventId/manage', authorizeRoles('organizer', 'admin'), manageEventQuestions);
router.patch('/questions/:id/approve', authorizeRoles('organizer', 'admin'), approveQuestion);
router.patch('/questions/:id/reject', authorizeRoles('organizer', 'admin'), rejectQuestion);
router.patch('/questions/:id/pin', authorizeRoles('organizer', 'admin'), togglePinQuestion);
router.patch(
  '/questions/:id/highlight',
  authorizeRoles('organizer', 'admin'),
  toggleHighlightQuestion,
);
router.patch('/questions/:id/answer', authorizeRoles('organizer', 'admin'), answerQuestion);

export default router;
