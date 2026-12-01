import { SupportTicket } from '../models/SupportTicket.js';
import { Restaurant } from '../models/Restaurant.js';
import { emitToAdmin, emitToRestaurant } from '../config/socket.js';
import { SOCKET_EVENTS } from '../constants/socketEvents.js';
import { TICKET_PRIORITY, TICKET_STATUS } from '../constants/adminConstants.js';

/**
 * Generate next sequential unique ticket number: CRT-XXXXXX (e.g. CRT-000231)
 */
const generateTicketNumber = async () => {
  const count = await SupportTicket.countDocuments();
  let candidateNum = count + 1;
  let candidateId = `CRT-${String(candidateNum).padStart(6, '0')}`;

  // Collision safety loop
  while (await SupportTicket.exists({ ticketNumber: candidateId })) {
    candidateNum += 1;
    candidateId = `CRT-${String(candidateNum).padStart(6, '0')}`;
  }

  return candidateId;
};

/**
 * Create a new support ticket submitted by a restaurant
 */
export const createRestaurantTicketService = async (restaurantId, user, data) => {
  const {
    subject,
    category = 'general',
    priority = TICKET_PRIORITY.MEDIUM,
    description,
    attachments = [],
    clientMetadata = {},
  } = data;

  if (!subject || !subject.trim()) {
    const error = new Error('Subject is required');
    error.statusCode = 400;
    throw error;
  }

  if (!description || !description.trim()) {
    const error = new Error('Description is required');
    error.statusCode = 400;
    throw error;
  }

  const restaurant = await Restaurant.findById(restaurantId).lean();
  const ticketNumber = await generateTicketNumber();

  const senderName = user?.name || restaurant?.restaurantName || 'Restaurant Owner';
  const senderEmail = user?.email || restaurant?.email || '';

  // Enrich clientMetadata
  const enrichedMetadata = {
    restaurantId: String(restaurantId),
    restaurantName: restaurant?.restaurantName || clientMetadata.restaurantName || 'Restaurant',
    ownerName: restaurant?.ownerName || user?.name || clientMetadata.ownerName || '',
    phone: restaurant?.phone || user?.phone || clientMetadata.phone || '',
    email: senderEmail || clientMetadata.email || '',
    browser: clientMetadata.browser || '',
    device: clientMetadata.device || '',
    subscriptionStatus: restaurant?.subscription?.status || clientMetadata.subscriptionStatus || 'active',
    currentUrl: clientMetadata.currentUrl || '',
    timestamp: new Date().toISOString(),
  };

  const ticket = await SupportTicket.create({
    ticketNumber,
    restaurantId,
    subject: subject.trim(),
    category: category.toLowerCase(),
    priority: Object.values(TICKET_PRIORITY).includes(priority) ? priority : TICKET_PRIORITY.MEDIUM,
    status: TICKET_STATUS.OPEN,
    clientMetadata: enrichedMetadata,
    messages: [
      {
        sender: 'restaurant',
        senderName,
        senderEmail,
        message: description.trim(),
        attachments: Array.isArray(attachments) ? attachments : [],
        createdAt: new Date(),
      },
    ],
    statusHistory: [
      {
        status: TICKET_STATUS.OPEN,
        changedBy: senderName,
        timestamp: new Date(),
        notes: 'Ticket submitted via Restaurant Help Center',
      },
    ],
  });

  // Real-time socket broadcast to Admin Panel
  try {
    emitToAdmin(SOCKET_EVENTS.SUPPORT_CREATED, ticket);
    emitToAdmin(SOCKET_EVENTS.NOTIFICATION_CREATED, {
      type: 'SUPPORT_TICKET',
      title: `New Ticket #${ticket.ticketNumber}`,
      message: `${restaurant?.restaurantName || 'Restaurant'}: ${subject.trim()}`,
      ticketId: ticket._id,
      ticketNumber: ticket.ticketNumber,
      createdAt: ticket.createdAt,
    });
  } catch (err) {
    console.warn('Socket alert error:', err.message);
  }

  return ticket;
};

/**
 * Fetch tickets for the authenticated restaurant (strict tenant isolation)
 */
export const getRestaurantTicketsService = async (restaurantId, queryParams = {}) => {
  const {
    status = 'all',
    priority = 'all',
    category = 'all',
    search = '',
    page = 1,
    limit = 20,
  } = queryParams;

  const query = { restaurantId };

  if (status && status !== 'all') {
    query.status = status;
  }
  if (priority && priority !== 'all') {
    query.priority = priority;
  }
  if (category && category !== 'all') {
    query.category = category.toLowerCase();
  }
  if (search && search.trim()) {
    const s = search.trim();
    query.$or = [
      { ticketNumber: { $regex: s, $options: 'i' } },
      { subject: { $regex: s, $options: 'i' } },
    ];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.max(1, Math.min(100, Number(limit) || 20));
  const skip = (pageNum - 1) * limitNum;

  const [tickets, total] = await Promise.all([
    SupportTicket.find(query)
      .populate('assignedTo', 'name email role')
      .sort({ updatedAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    SupportTicket.countDocuments(query),
  ]);

  return {
    tickets,
    pagination: {
      total,
      page: pageNum,
      pages: Math.ceil(total / limitNum) || 1,
      limit: limitNum,
    },
  };
};

/**
 * Fetch a single ticket by ID for the authenticated restaurant
 */
export const getRestaurantTicketByIdService = async (restaurantId, ticketId) => {
  const ticket = await SupportTicket.findOne({ _id: ticketId, restaurantId })
    .populate('assignedTo', 'name email role')
    .lean();

  if (!ticket) {
    const error = new Error('Ticket not found');
    error.statusCode = 404;
    throw error;
  }

  return ticket;
};

/**
 * Restaurant replies to an existing ticket
 */
export const replyRestaurantTicketService = async (restaurantId, ticketId, user, { message, attachments = [] }) => {
  if (!message || !message.trim()) {
    const error = new Error('Reply message cannot be empty');
    error.statusCode = 400;
    throw error;
  }

  const ticket = await SupportTicket.findOne({ _id: ticketId, restaurantId });
  if (!ticket) {
    const error = new Error('Ticket not found');
    error.statusCode = 404;
    throw error;
  }

  const senderName = user?.name || 'Restaurant Owner';
  const senderEmail = user?.email || '';

  const newMsg = {
    sender: 'restaurant',
    senderName,
    senderEmail,
    message: message.trim(),
    attachments: Array.isArray(attachments) ? attachments : [],
    createdAt: new Date(),
  };

  ticket.messages.push(newMsg);

  // If ticket was resolved/closed, reopen it to in_progress or open
  if (ticket.status === TICKET_STATUS.RESOLVED || ticket.status === TICKET_STATUS.CLOSED) {
    ticket.status = TICKET_STATUS.IN_PROGRESS;
    ticket.statusHistory.push({
      status: TICKET_STATUS.IN_PROGRESS,
      changedBy: senderName,
      timestamp: new Date(),
      notes: 'Customer replied to resolved ticket',
    });
  }

  await ticket.save();

  // Socket notification to Admin Panel
  try {
    emitToAdmin(SOCKET_EVENTS.SUPPORT_REPLY, {
      ticketId: ticket._id,
      ticketNumber: ticket.ticketNumber,
      message: message.trim(),
      senderName,
      createdAt: newMsg.createdAt,
    });
  } catch (err) {
    console.warn('Socket alert error:', err.message);
  }

  return ticket;
};

/**
 * Restaurant reopens a closed or resolved ticket
 */
export const reopenRestaurantTicketService = async (restaurantId, ticketId, user, notes = '') => {
  const ticket = await SupportTicket.findOne({ _id: ticketId, restaurantId });
  if (!ticket) {
    const error = new Error('Ticket not found');
    error.statusCode = 404;
    throw error;
  }

  ticket.status = TICKET_STATUS.OPEN;
  ticket.resolvedAt = null;
  ticket.closedAt = null;

  const senderName = user?.name || 'Restaurant Owner';
  ticket.statusHistory.push({
    status: TICKET_STATUS.OPEN,
    changedBy: senderName,
    timestamp: new Date(),
    notes: notes || 'Ticket reopened by merchant',
  });

  await ticket.save();

  // Socket notification to Admin Panel
  try {
    emitToAdmin(SOCKET_EVENTS.SUPPORT_REPLY, {
      ticketId: ticket._id,
      ticketNumber: ticket.ticketNumber,
      status: TICKET_STATUS.OPEN,
      message: 'Ticket reopened by merchant',
      senderName,
    });
  } catch (err) {
    console.warn('Socket alert error:', err.message);
  }

  return ticket;
};
