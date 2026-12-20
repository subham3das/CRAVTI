import mongoose from 'mongoose';

const offlineSyncOperationSchema = new mongoose.Schema(
  {
    uuid: {
      type: String,
      required: true,
      trim: true,
    },
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    operationType: {
      type: String,
      required: true,
      enum: [
        'CREATE_ORDER',
        'Create Order',
        'UPDATE_ORDER_STATUS',
        'PAYMENT',
        'Payment',
        'CREATE_BILL',
        'UPDATE_TABLE_STATUS',
      ],
    },
    localOrderId: {
      type: String,
      default: null,
      index: true,
    },
    serverOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      default: null,
      index: true,
    },
    clientTimestamp: {
      type: Date,
      default: Date.now,
    },
    result: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
  },
  { timestamps: true }
);

offlineSyncOperationSchema.index({ restaurantId: 1, uuid: 1 }, { unique: true });
offlineSyncOperationSchema.index({ restaurantId: 1, operationType: 1, localOrderId: 1 });

export const OfflineSyncOperation = mongoose.model(
  'OfflineSyncOperation',
  offlineSyncOperationSchema
);
