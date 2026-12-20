import { BaseRepository } from './BaseRepository.js';

export class CustomerRepository extends BaseRepository {
  constructor(apiHandlers = {}) {
    super({
      tableName: 'customers',
      apiHandlers,
    });
  }
}

export const customerRepository = new CustomerRepository();
export default CustomerRepository;
