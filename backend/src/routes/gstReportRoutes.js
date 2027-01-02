import { Router } from 'express';
import {
  getGstReports,
  exportGstReport,
  exportAccountantPackage,
} from '../controllers/gstReportController.js';
import { protect } from '../middleware/authMiddleware.js';
import { requireRestaurant } from '../middleware/tenantMiddleware.js';
import { verifySubscription } from '../middleware/subscriptionMiddleware.js';

const router = Router();

router.use(protect, requireRestaurant, verifySubscription);

router.get('/', getGstReports);
router.get('/export', exportGstReport);
router.get('/export-accountant', exportAccountantPackage);

export default router;
