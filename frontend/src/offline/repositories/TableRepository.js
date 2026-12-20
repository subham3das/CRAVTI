import { BaseRepository } from './BaseRepository.js';
import {
  fetchTablesApi,
  createTableApi,
  updateTableApi,
  deleteTableApi,
} from '../../apps/restaurant/services/tableService';

export class TableRepository extends BaseRepository {
  constructor() {
    super({
      tableName: 'tables',
      apiHandlers: {
        list: (params) => fetchTablesApi(params),
        get: (params) => fetchTablesApi(typeof params === 'object' ? params : { id: params }),
        create: (data) => createTableApi(data),
        update: (id, data) => updateTableApi(id, data),
        delete: (id) => deleteTableApi(id),
      },
    });
  }
}

export const tableRepository = new TableRepository();
export default TableRepository;
