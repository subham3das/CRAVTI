import api from '../../../shared/services/api.js';
import { networkMonitor } from '../../../offline/networkMonitor.js';
import { cacheManualBillingSnapshot } from '../../../offline/manualBillingOffline.js';

export const fetchTablesApi = async (params = {}) => {
  const res = await api.get('/tables', { params });
  const data = res.data;
  const isUnfiltered = !params?.search && !params?.floor && !params?.status;
  if (networkMonitor.isOnline() && isUnfiltered && data?.success && Array.isArray(data?.tables)) {
    cacheManualBillingSnapshot({ tables: data.tables }).catch(() => {});
  }
  return data;
};

export const fetchTableStatsApi = () =>
  api.get('/tables/stats').then((r) => r.data);

export const createTableApi = (data) =>
  api.post('/tables', data).then((r) => r.data);

export const bulkCreateTablesApi = (data) =>
  api.post('/tables/bulk', data).then((r) => r.data);

export const bulkGenerateQRsApi = () =>
  api.post('/tables/bulk-generate-qr').then((r) => r.data);

export const generateTableQRApi = (id, force = false) =>
  api.post(`/tables/${id}/qr`, { force }).then((r) => r.data);

export const updateTableApi = (id, data) =>
  api.put(`/tables/${id}`, data).then((r) => r.data);

export const deleteTableApi = (id) =>
  api.delete(`/tables/${id}`).then((r) => r.data);

export const toggleTableActiveApi = (id) =>
  api.patch(`/tables/${id}/toggle`).then((r) => r.data);

export const regenerateQRApi = (id) =>
  api.post(`/tables/${id}/regenerate`).then((r) => r.data);

export const exportQRZipApi = async () => {
  const res = await api.get('/tables/export', { responseType: 'blob' });
  const url = window.URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'craviti-qr-codes.zip';
  a.click();
  window.URL.revokeObjectURL(url);
};
