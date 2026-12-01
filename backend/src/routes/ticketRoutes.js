import { Router } from 'express';
import {
  createTicket,
  getTickets,
  getTicketById,
  replyTicket,
  reopenTicket,
  uploadAttachment,
} from '../controllers/ticketController.js';
import { protect } from '../middleware/authMiddleware.js';
import { requireRestaurant } from '../middleware/tenantMiddleware.js';
import { upload } from '../middleware/uploadMiddleware.js';

const router = Router();

// Protect all routes with authentication and restaurant tenancy
router.use(protect, requireRestaurant);

router.post('/upload', upload.single('attachment'), uploadAttachment);
router.get('/', getTickets);
router.post('/', createTicket);
router.get('/:id', getTicketById);
router.post('/:id/reply', replyTicket);
router.patch('/:id/reopen', reopenTicket);

export default router;
