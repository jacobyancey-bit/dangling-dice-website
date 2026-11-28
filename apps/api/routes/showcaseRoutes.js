import express from 'express';
import {
  getPublicShowcase,
  submitDevProject,
  getAdminShowcase,
  updateProjectStatus,
  setAppOfTheWeek,
  deleteShowcaseProject,
  getRotationConfig,
  toggleRotationConfig,
  forceRotateNow,
} from '../controllers/showcaseController.js';
import { protect, admin } from '../middleware/authMiddleware.js';
import { requireTurnstile } from '../middleware/turnstile.js';

const router = express.Router();

// The public community showcase is hidden unless SHOWCASE_ENABLED=true. While hidden, the public
// list and submission endpoints return 404 (which also stops the weekly rotation, since it runs
// when the list is read). Staff routes below keep working so submissions can still be managed.
export const isShowcaseEnabled = () => process.env.SHOWCASE_ENABLED === 'true';
const requireShowcaseEnabled = (req, res, next) =>
  isShowcaseEnabled() ? next() : res.status(404).json({ success: false, message: 'The community showcase is not available.' });

// Public routes
router.get('/', requireShowcaseEnabled, getPublicShowcase);
router.post(['/', '/submit'], requireShowcaseEnabled, requireTurnstile, submitDevProject);

// Admin-only management routes
router.get('/admin', protect, admin, getAdminShowcase);
router.get('/config/rotation', protect, admin, getRotationConfig);
router.put('/config/rotation', protect, admin, toggleRotationConfig);
router.post('/rotate-now', protect, admin, forceRotateNow);
router.put('/:id/status', protect, admin, updateProjectStatus);
router.put('/:id/feature', protect, admin, setAppOfTheWeek);
router.delete('/:id', protect, admin, deleteShowcaseProject);

export default router;

