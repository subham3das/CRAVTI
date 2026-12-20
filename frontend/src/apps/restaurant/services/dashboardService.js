import api from '../../../shared/services/api';

/**
 * Fetch production live dashboard metrics for the authenticated restaurant owner.
 * GET /api/dashboard
 */
export const fetchDashboardApi = async () => {
  const response = await api.get('/dashboard');
  return response.data;
};

