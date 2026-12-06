import { Router } from 'express';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/admin', protect, authorizeRoles('admin'), (req, res) => {
  res.status(200).json({
    success: true,
    role: req.user.role,
    message: 'Admin access verified.',
  });
});

router.get('/organizer', protect, authorizeRoles('organizer'), (req, res) => {
  res.status(200).json({
    success: true,
    role: req.user.role,
    message: 'Organizer access verified.',
  });
});

router.get('/participant', protect, authorizeRoles('participant'), (req, res) => {
  res.status(200).json({
    success: true,
    role: req.user.role,
    message: 'Participant access verified.',
  });
});

export default router;
