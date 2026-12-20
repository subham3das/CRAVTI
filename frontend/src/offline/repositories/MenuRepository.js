import { BaseRepository } from './BaseRepository.js';
import {
  fetchMenuItemsApi,
  createMenuItemApi,
  updateMenuItemApi,
  deleteMenuItemApi,
} from '../../apps/restaurant/services/menuService.js';

export class MenuRepository extends BaseRepository {
  constructor() {
    super({
      tableName: 'menu_items',
      apiHandlers: {
        list: (params) => fetchMenuItemsApi(params),
        get: (params) => fetchMenuItemsApi(typeof params === 'object' ? params : { id: params }),
        create: (data) => createMenuItemApi(data),
        update: (id, data) => updateMenuItemApi(id, data),
        delete: (id) => deleteMenuItemApi(id),
      },
    });
  }
}

export const menuRepository = new MenuRepository();
export default MenuRepository;
