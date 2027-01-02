import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { HTTP_STATUS } from '../constants/index.js';
import {
  getGstReportsService,
  exportSingleGstReportService,
  exportAccountantZipService,
} from '../services/gstReportService.js';

/**
 * GET /api/reports/gst
 * Tenant-isolated GST & Tax sales reports derived strictly from saved order snapshots.
 */
export const getGstReports = asyncHandler(async (req, res) => {
  const restaurantId = req.restaurant?._id || req.restaurantId || req.user?.restaurantId;
  const data = await getGstReportsService(restaurantId, req.query);
  return sendSuccess(res, 'GST reports loaded successfully', data, HTTP_STATUS.OK);
});

/**
 * GET /api/reports/gst/export?report=summary|tax_wise|item_wise|bill_wise|sales_register|payment_wise|daily|monthly|hsn&format=pdf|xlsx|csv
 */
export const exportGstReport = asyncHandler(async (req, res) => {
  const restaurantId = req.restaurant?._id || req.restaurantId || req.user?.restaurantId;
  const generatedBy = req.user?.email || req.restaurant?.ownerName || 'Restaurant Owner';
  const { buffer, contentType, filename } = await exportSingleGstReportService(
    restaurantId,
    { ...req.query, generatedBy }
  );
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.status(HTTP_STATUS.OK).send(buffer);
});

/**
 * GET /api/reports/gst/export-accountant
 * Generates GST_Reports_<RestaurantName>_<Month>_<Year>.zip for CA / accounting handoff.
 */
export const exportAccountantPackage = asyncHandler(async (req, res) => {
  const restaurantId = req.restaurant?._id || req.restaurantId || req.user?.restaurantId;
  const generatedBy = req.user?.email || req.restaurant?.ownerName || 'Restaurant Owner';
  const { buffer, contentType, filename } = await exportAccountantZipService(
    restaurantId,
    { ...req.query, generatedBy }
  );
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.status(HTTP_STATUS.OK).send(buffer);
});
