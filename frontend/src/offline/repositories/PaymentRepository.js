import { BaseRepository } from './BaseRepository.js';
import {
  fetchRestaurantPaymentsApi,
  fetchPaymentDetailsApi,
  createPaymentOrderApi,
  verifyPaymentApi,
} from '../../shared/services/paymentService.js';

export class PaymentRepository extends BaseRepository {
  constructor() {
    super({
      tableName: 'payments',
      apiHandlers: {
        list: (params) => fetchRestaurantPaymentsApi(params),
        get: (paymentId) => fetchPaymentDetailsApi(paymentId),
        create: (data) => createPaymentOrderApi(data),
        update: (_id, data) => verifyPaymentApi(data),
      },
    });
  }
}

export const paymentRepository = new PaymentRepository();
export default PaymentRepository;
