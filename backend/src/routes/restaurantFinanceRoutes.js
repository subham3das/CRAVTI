import { Router } from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { requireRestaurant } from '../middleware/tenantMiddleware.js';
import { verifySubscription } from '../middleware/subscriptionMiddleware.js';
import {
  getRestaurantFinanceOverview,
  getRestaurantInvoices,
  getRestaurantTransactions,
} from '../controllers/restaurantFinanceController.js';

const router = Router();

router.use(protect);
router.use(requireRestaurant);
router.use(verifySubscription);

router.get('/overview', getRestaurantFinanceOverview);
router.get('/invoices', getRestaurantInvoices);
router.get('/transactions', getRestaurantTransactions);

export default router;

