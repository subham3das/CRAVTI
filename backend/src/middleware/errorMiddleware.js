import { HTTP_STATUS } from '../constants/index.js';
import env from '../config/env.js';

export const notFound = (req, res, next) => {
  const error = new Error(`Resource not found: ${req.originalUrl}`);
  res.status(HTTP_STATUS.NOT_FOUND);
  next(error);
};

export const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || (res.statusCode === 200 ? HTTP_STATUS.INTERNAL_SERVER_ERROR : res.statusCode);
  let message = err.message || 'Internal Server Error';

  // Handle Mongoose Bad ObjectId
  if (err.name === 'CastError' && err.kind === 'ObjectId') {
    statusCode = HTTP_STATUS.NOT_FOUND;
    message = 'Resource not found';
  }

  // Handle Mongoose duplicate key error
  if (err.code === 11000) {
    statusCode = HTTP_STATUS.CONFLICT;
    const keys = Object.keys(err.keyValue || {});
    if (keys.includes('restaurantId') && keys.includes('tableNumber')) {
      const num = err.keyValue.tableNumber;
      message = `Table #${num} already exists for this restaurant. Please use another table number.`;
    } else if (keys.includes('restaurantId') && keys.includes('tableId')) {
      message = `A QR code already exists for this table.`;
    } else if (keys.includes('qrToken')) {
      message = `A duplicate QR token was detected. Please regenerate the QR code.`;
    } else {
      const field = keys[0] || 'field';
      message = `Duplicate field value entered: ${field}. Please use another value.`;
    }
  }

  // Handle Multer upload errors cleanly
  if (err.name === 'MulterError') {
    statusCode = HTTP_STATUS.BAD_REQUEST;
    if (err.code === 'LIMIT_FILE_SIZE') {
      message = 'Uploaded file is too large. Maximum allowed size is 5 MB for images.';
    } else {
      message = err.message || 'File upload failed.';
    }
  }

  // Handle Mongoose validation errors
  if (err.name === 'ValidationError') {
    statusCode = HTTP_STATUS.BAD_REQUEST;
    message = Object.values(err.errors || {})
      .map((val) => val.message)
      .join(', ');
  }

  // Comprehensive Production Error Logging (Standard 8)
  const errorLog = {
    timestamp: new Date().toISOString(),
    route: req.originalUrl || req.url,
    method: req.method,
    restaurant: req.restaurantId || req.body?.restaurantId || null,
    user: req.user?._id || req.user?.id || null,
    guest: req.query?.guestId || req.body?.guestId || null,
    order: req.params?.orderId || req.params?.id || req.body?.orderId || null,
    statusCode,
    message,
    params: req.params,
    query: req.query,
    body: req.method !== 'GET' ? req.body : undefined,
    stack: err.stack,
  };

  console.error('🔥 [Production Error Log]:', JSON.stringify(errorLog, null, 2));

  res.status(statusCode).json({
    success: false,
    message,
    error: err.name || 'Error',
    details: env.IS_PRODUCTION ? null : err.stack,
  });
};
