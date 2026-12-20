import api from '../../../shared/services/api';
import { networkMonitor } from '../../../offline/networkMonitor.js';
import { cacheManualBillingSnapshot } from '../../../offline/manualBillingOffline.js';

export const fetchCategoriesApi = async () => {
  const response = await api.get('/categories');
  if (networkMonitor.isOnline() && response.data?.success && Array.isArray(response.data?.data)) {
    cacheManualBillingSnapshot({ categories: response.data.data }).catch(() => {});
  }
  return response.data;
};

export const createCategoryApi = async (categoryData) => {
  const response = await api.post('/categories', categoryData);
  return response.data;
};

export const updateCategoryApi = async (id, categoryData) => {
  const response = await api.put(`/categories/${id}`, categoryData);
  return response.data;
};

export const deleteCategoryApi = async (id) => {
  const response = await api.delete(`/categories/${id}`);
  return response.data;
};

export const toggleCategoryStatusApi = async (id) => {
  const response = await api.patch(`/categories/${id}/toggle-status`);
  return response.data;
};

