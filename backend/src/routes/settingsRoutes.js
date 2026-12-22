import { Router } from 'express';
import {
  getSettings,
  updateSettings,
  getBusinessHours,
  updateBusinessHours,
  getPaymentSettings,
  updatePaymentSettings,
  getReceiptByOrder,
  getGeofence,
  updateGeofence,
  calculateRestaurantBill,
} from '../controllers/settingsController.js';
import { protect } from '../middleware/authMiddleware.js';
import { requireRestaurant } from '../middleware/tenantMiddleware.js';
import { verifySubscription } from '../middleware/subscriptionMiddleware.js';

const router = Router();

// All settings routes are tenant-isolated and require authentication
router.use(protect, requireRestaurant, verifySubscription);

router.get('/', getSettings);
router.put('/', updateSettings);

router.get('/business-hours', getBusinessHours);
router.put('/business-hours', updateBusinessHours);

router.get('/payments', getPaymentSettings);
router.put('/payments', updatePaymentSettings);

router.get('/geofence', getGeofence);
router.put('/geofence', updateGeofence);

router.post('/calculate-bill', calculateRestaurantBill);

router.get('/receipt/:orderId', getReceiptByOrder);

export default router;

