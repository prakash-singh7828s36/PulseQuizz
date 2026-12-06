import { Router } from 'express';
import { getMe, login, logout, register } from '../controllers/auth.controller.js';
import {
  protect,
  verifyOriginForCookieMutations,
} from '../middleware/authMiddleware.js';
import {
  loginRateLimiter,
  registerRateLimiter,
} from '../middleware/rateLimitMiddleware.js';

const router = Router();

router.post('/register', registerRateLimiter, register);
router.post('/login', loginRateLimiter, login);
router.get('/me', protect, getMe);
router.post('/logout', verifyOriginForCookieMutations, logout);

export default router;
