import { BaseRepository } from './BaseRepository.js';
import {
  fetchLiveOrdersApi,
  fetchManualOrderByIdApi,
  createManualOrderApi,
  updateManualOrderApi,
  softDeleteOrderApi,
} from '../../shared/services/orderService.js';

export class OrderRepository extends BaseRepository {
  constructor() {
    super({
      tableName: 'orders',
      apiHandlers: {
        list: (params) => fetchLiveOrdersApi(params),
        get: (id) => fetchManualOrderByIdApi(id),
        create: (data) => createManualOrderApi(data),
        update: (id, data) => updateManualOrderApi(id, data),
        delete: (id) => softDeleteOrderApi(id),
      },
    });
  }
}

export const orderRepository = new OrderRepository();
export default OrderRepository;
