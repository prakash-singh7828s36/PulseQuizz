import { Router } from 'express';
import {
  createQuiz,
  deleteDraftQuiz,
  finishQuiz,
  getActiveQuizForEvent,
  getMyQuizResult,
  getQuizById,
  getQuizLeaderboard,
  listEventQuizzes,
  nextQuizQuestion,
  startQuiz,
  submitQuizAnswer,
  updateDraftQuiz,
} from '../controllers/quiz.controller.js';
import {
  authorizeRoles,
  protect,
  verifyOriginForCookieMutations,
} from '../middleware/authMiddleware.js';
import { quizAnswerRateLimiter } from '../middleware/rateLimitMiddleware.js';

const router = Router();

router.use(protect, verifyOriginForCookieMutations);

// Organizer creation & listing
router.post('/', authorizeRoles('organizer'), createQuiz);
router.get('/event/:eventId/active', authorizeRoles('participant', 'organizer', 'admin'), getActiveQuizForEvent);
router.get('/event/:eventId', authorizeRoles('organizer', 'admin'), listEventQuizzes);

// Participant answer & results + shared leaderboard
router.post('/:id/answer', authorizeRoles('participant'), quizAnswerRateLimiter, submitQuizAnswer);
router.get('/:id/my-result', authorizeRoles('participant'), getMyQuizResult);
router.get('/:id/leaderboard', authorizeRoles('participant', 'organizer', 'admin'), getQuizLeaderboard);

// Quiz details & lifecycle management
router.get('/:id', authorizeRoles('organizer', 'admin'), getQuizById);
router.patch('/:id', authorizeRoles('organizer', 'admin'), updateDraftQuiz);
router.patch('/:id/start', authorizeRoles('organizer', 'admin'), startQuiz);
router.patch('/:id/next-question', authorizeRoles('organizer', 'admin'), nextQuizQuestion);
router.patch('/:id/finish', authorizeRoles('organizer', 'admin'), finishQuiz);
router.delete('/:id', authorizeRoles('organizer', 'admin'), deleteDraftQuiz);

export default router;
