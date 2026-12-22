import { BaseRepository } from './BaseRepository.js';
import {
  fetchRestaurantPaymentsApi,
  fetchPaymentDetailsApi,
} from '../../shared/services/paymentService.js';

export class PaymentRepository extends BaseRepository {
  constructor() {
    super({
      tableName: 'payments',
      apiHandlers: {
        list: (params) => fetchRestaurantPaymentsApi(params),
        get: (paymentId) => fetchPaymentDetailsApi(paymentId),
      },
    });
  }
}

export const paymentRepository = new PaymentRepository();
export default PaymentRepository;
