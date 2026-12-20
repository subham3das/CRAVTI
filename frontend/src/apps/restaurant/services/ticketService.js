import api from '../../../shared/services/api';

/**
 * Fetch tickets for the authenticated restaurant
 */
export const fetchTicketsApi = async (params = {}) => {
  const response = await api.get('/tickets', { params });
  return response.data;
};

/**
 * Fetch a single ticket by ID
 */
export const fetchTicketByIdApi = async (ticketId) => {
  const response = await api.get(`/tickets/${ticketId}`);
  return response.data;
};

/**
 * Create a new support ticket
 */
export const createTicketApi = async (ticketData) => {
  const response = await api.post('/tickets', ticketData);
  return response.data;
};

/**
 * Reply to an existing ticket
 */
export const replyTicketApi = async (ticketId, replyData) => {
  const response = await api.post(`/tickets/${ticketId}/reply`, replyData);
  return response.data;
};

/**
 * Reopen a closed ticket
 */
export const reopenTicketApi = async (ticketId, notes = '') => {
  const response = await api.patch(`/tickets/${ticketId}/reopen`, { notes });
  return response.data;
};

/**
 * Upload ticket screenshot or attachment
 */
export const uploadTicketAttachmentApi = async (file) => {
  const formData = new FormData();
  formData.append('attachment', file);
  const response = await api.post('/tickets/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
};
