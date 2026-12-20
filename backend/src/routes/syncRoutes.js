import { Router } from 'express';
import { syncOfflineOperation } from '../controllers/syncController.js';
import { protect } from '../middleware/authMiddleware.js';
import { requireRestaurant } from '../middleware/tenantMiddleware.js';

const router = Router();

router.post('/offline', protect, requireRestaurant, syncOfflineOperation);

export default router;
