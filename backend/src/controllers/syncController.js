import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { HTTP_STATUS } from '../constants/index.js';
import { processOfflineSyncOperation } from '../services/syncService.js';

/**
 * @desc Process a single idempotent offline sync operation from Desktop POS
 * @route POST /api/sync/offline
 * @access Private (Restaurant Staff / Owner)
 */
export const syncOfflineOperation = asyncHandler(async (req, res) => {
  const restaurantId = req.restaurant?._id || req.user?.restaurantId;
  const result = await processOfflineSyncOperation({
    restaurantId,
    user: req.user,
    ...req.body,
  });

  return sendSuccess(
    res,
    result.duplicate ? 'Duplicate sync operation skipped' : 'Offline operation synced',
    result,
    HTTP_STATUS.OK,
    result
  );
});
