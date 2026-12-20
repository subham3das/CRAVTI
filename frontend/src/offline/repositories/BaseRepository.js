import { databaseService } from '../databaseService.js';

/**
 * Shared repository base class routing CRUD calls through DatabaseService.
 * Uses Backend API exclusively while offline SQLite remains dormant.
 */
export class BaseRepository {
  constructor({ tableName, apiHandlers = {}, db = databaseService } = {}) {
    if (!tableName) {
      throw new Error('BaseRepository requires a tableName');
    }
    this.tableName = tableName;
    this.apiHandlers = apiHandlers;
    this.db = db;
  }

  _requireApiHandler(methodName) {
    const handler = this.apiHandlers?.[methodName];
    if (typeof handler !== 'function') {
      throw new Error(`${this.constructor.name}: backend handler "${methodName}" is not configured`);
    }
    return handler;
  }

  get(idOrParams) {
    return this.db.execute({
      onlineCall: () => {
        if (typeof this.apiHandlers?.get === 'function') {
          return this.apiHandlers.get(idOrParams);
        }
        return this._requireApiHandler('list')(idOrParams);
      },
      offlineCall: () =>
        typeof idOrParams === 'string'
          ? this.db.localGet(this.tableName, idOrParams)
          : this.db.localQuery(this.tableName, idOrParams || {}),
    });
  }

  list(params = {}) {
    return this.db.execute({
      onlineCall: () => this._requireApiHandler('list')(params),
      offlineCall: () => this.db.localQuery(this.tableName, params),
    });
  }

  create(data) {
    return this.db.execute({
      onlineCall: () => this._requireApiHandler('create')(data),
      offlineCall: () => this.db.localInsert(this.tableName, data),
    });
  }

  update(id, data) {
    return this.db.execute({
      onlineCall: () => this._requireApiHandler('update')(id, data),
      offlineCall: () => this.db.localUpdate(this.tableName, id, data),
    });
  }

  delete(id) {
    return this.db.execute({
      onlineCall: () => this._requireApiHandler('delete')(id),
      offlineCall: () => this.db.localDelete(this.tableName, id),
    });
  }
}

export default BaseRepository;
