import api from '../../../shared/services/api';
import { networkMonitor } from '../../../offline/networkMonitor.js';
import { cacheManualBillingSnapshot } from '../../../offline/manualBillingOffline.js';

export const fetchMenuItemsApi = async (params = {}) => {
  const response = await api.get('/menu', { params });
  const items = response.data?.data?.items;
  if (networkMonitor.isOnline() && response.data?.success && Array.isArray(items)) {
    const isFullList =
      Number(params?.limit) >= 500 && !params?.search && !params?.categoryId && !params?.foodType;
    cacheManualBillingSnapshot({ menuItems: items, replaceItems: isFullList }).catch(() => {});
  }
  return response.data;
};

export const fetchMenuStatsApi = async () => {
  const response = await api.get('/menu/stats');
  return response.data;
};

export const createMenuItemApi = async (formData) => {
  const response = await api.post('/menu', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};

export const updateMenuItemApi = async (id, formData) => {
  const response = await api.put(`/menu/${id}`, formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};

export const deleteMenuItemApi = async (id) => {
  const response = await api.delete(`/menu/${id}`);
  return response.data;
};

export const duplicateMenuItemApi = async (id) => {
  const response = await api.post(`/menu/${id}/duplicate`);
  return response.data;
};

export const toggleItemAvailabilityApi = async (id) => {
  const response = await api.patch(`/menu/${id}/toggle-availability`);
  return response.data;
};

