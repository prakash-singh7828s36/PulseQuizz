import { Router } from 'express';
import {
  getAllEventsAdmin,
  toggleEventActiveAdmin,
} from '../controllers/adminEvent.controller.js';
import {
  deletePollAdmin,
  forceClosePollAdmin,
  getAllPollsAdmin,
} from '../controllers/adminPoll.controller.js';
import {
  deleteQaQuestionAdmin,
  getAllQaQuestionsAdmin,
} from '../controllers/adminQa.controller.js';
import {
  authorizeRoles,
  protect,
  verifyOriginForCookieMutations,
} from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect, authorizeRoles('admin'), verifyOriginForCookieMutations);

router.get('/events', getAllEventsAdmin);
router.patch('/events/:id/active', toggleEventActiveAdmin);

router.get('/polls', getAllPollsAdmin);
router.patch('/polls/:id/close', forceClosePollAdmin);
router.delete('/polls/:id', deletePollAdmin);

router.get('/qa', getAllQaQuestionsAdmin);
router.delete('/qa/:id', deleteQaQuestionAdmin);

export default router;
