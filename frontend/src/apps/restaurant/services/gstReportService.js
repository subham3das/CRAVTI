import { api } from '../../../shared/services/api';

const cleanParams = (params = {}) => {
  const out = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '' && v !== 'all') {
      out[k] = v;
    }
  }
  return out;
};

const extractFilename = (headers, fallback) => {
  const cd = headers?.['content-disposition'] || headers?.['Content-Disposition'] || '';
  const match = /filename="?([^";]+)"?/i.exec(cd);
  return match?.[1] || fallback;
};

const triggerBlobDownload = (blobData, filename, mimeType) => {
  const blob = new Blob([blobData], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
};

export const fetchGstReportsApi = (params = {}) =>
  api.get('/reports/gst', { params: cleanParams(params) }).then((r) => r.data);

export const downloadGstReportApi = async (report, format = 'xlsx', params = {}) => {
  const res = await api.get('/reports/gst/export', {
    params: cleanParams({ ...params, report, format }),
    responseType: 'blob',
  });
  const mimeMap = {
    pdf: 'application/pdf',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    csv: 'text/csv; charset=utf-8',
  };
  const fallback = `GST_${report}.${format}`;
  const filename = extractFilename(res.headers, fallback);
  triggerBlobDownload(res.data, filename, mimeMap[format] || 'application/octet-stream');
  return filename;
};

export const downloadAccountantPackageApi = async (params = {}) => {
  const res = await api.get('/reports/gst/export-accountant', {
    params: cleanParams(params),
    responseType: 'blob',
  });
  const filename = extractFilename(res.headers, 'GST_Reports_Package.zip');
  triggerBlobDownload(res.data, filename, 'application/zip');
  return filename;
};
