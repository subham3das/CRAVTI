import { asyncHandler } from '../utils/asyncHandler.js';
import { uploadImageToCloudinary } from '../services/cloudinaryService.js';
import {
  createRestaurantTicketService,
  getRestaurantTicketsService,
  getRestaurantTicketByIdService,
  replyRestaurantTicketService,
  reopenRestaurantTicketService,
} from '../services/ticketService.js';

export const createTicket = asyncHandler(async (req, res) => {
  const ticket = await createRestaurantTicketService(req.restaurantId, req.user, req.body);
  res.status(201).json({
    success: true,
    message: 'Support ticket raised successfully',
    data: ticket,
  });
});

export const getTickets = asyncHandler(async (req, res) => {
  const data = await getRestaurantTicketsService(req.restaurantId, req.query);
  res.status(200).json({
    success: true,
    data,
  });
});

export const getTicketById = asyncHandler(async (req, res) => {
  const ticket = await getRestaurantTicketByIdService(req.restaurantId, req.params.id);
  res.status(200).json({
    success: true,
    data: ticket,
  });
});

export const replyTicket = asyncHandler(async (req, res) => {
  const ticket = await replyRestaurantTicketService(
    req.restaurantId,
    req.params.id,
    req.user,
    req.body
  );
  res.status(200).json({
    success: true,
    message: 'Reply submitted successfully',
    data: ticket,
  });
});

export const reopenTicket = asyncHandler(async (req, res) => {
  const ticket = await reopenRestaurantTicketService(
    req.restaurantId,
    req.params.id,
    req.user,
    req.body.notes
  );
  res.status(200).json({
    success: true,
    message: 'Ticket reopened successfully',
    data: ticket,
  });
});

export const uploadAttachment = asyncHandler(async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'No file uploaded',
    });
  }

  const uploaded = await uploadImageToCloudinary(req.file, 'craviti/tickets', {
    resourceType: req.file.mimetype === 'application/pdf' ? 'raw' : 'image',
  });

  res.status(200).json({
    success: true,
    data: {
      ...uploaded,
      originalname: req.file.originalname,
      size: req.file.size,
    },
  });
});
