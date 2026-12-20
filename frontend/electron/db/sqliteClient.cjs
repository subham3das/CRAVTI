const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const { SCHEMA_SQL, ALLOWED_TABLES } = require('./schema.cjs');

let dbInstance = null;
let activeDbPath = null;

function assertValidTable(table) {
  if (!ALLOWED_TABLES.includes(table)) {
    throw new Error(`Disallowed SQLite table: ${table}`);
  }
}

function assertValidIdentifier(name) {
  if (typeof name !== 'string' || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
    throw new Error(`Invalid SQLite column identifier: ${String(name)}`);
  }
}

function serializeValue(val) {
  if (val === undefined) return null;
  if (val === null) return null;
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (typeof val === 'object') return JSON.stringify(val);
  return val;
}

function normalizeRow(row) {
  return row ? { ...row } : null;
}

/**
 * Initialize local SQLite database using Electron's built-in node:sqlite.
 * Creates parent folder and schema if not present.
 */
function initDatabase(dbPath) {
  if (dbInstance) {
    return { ready: true, dbPath: activeDbPath, tables: [...ALLOWED_TABLES] };
  }
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  dbInstance = new DatabaseSync(dbPath);
  activeDbPath = dbPath;
  dbInstance.exec(SCHEMA_SQL);
  // Crash recovery: revert interrupted SYNCING rows back to PENDING on startup
  dbInstance
    .prepare(
      `UPDATE pending_sync_queue SET status = 'PENDING', updated_at = ? WHERE UPPER(status) = 'SYNCING'`
    )
    .run(new Date().toISOString());
  return getStatus();
}

function getDb() {
  if (!dbInstance) {
    throw new Error('SQLite database has not been initialized');
  }
  return dbInstance;
}

function getStatus() {
  return {
    ready: Boolean(dbInstance),
    dbPath: activeDbPath,
    tables: [...ALLOWED_TABLES],
  };
}

function queryAll(table, filters = {}, options = {}) {
  assertValidTable(table);
  const db = getDb();
  const keys = Object.keys(filters || {});
  const values = [];
  let sql = `SELECT * FROM ${table}`;

  if (keys.length > 0) {
    const clauses = keys.map((key) => {
      assertValidIdentifier(key);
      values.push(serializeValue(filters[key]));
      return `${key} = ?`;
    });
    sql += ` WHERE ${clauses.join(' AND ')}`;
  }

  if (options.orderBy) {
    assertValidIdentifier(options.orderBy);
    const dir = String(options.orderDir || 'ASC').toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
    sql += ` ORDER BY ${options.orderBy} ${dir}`;
  }

  if (Number.isInteger(options.limit) && options.limit > 0) {
    sql += ` LIMIT ${options.limit}`;
  }

  return db.prepare(sql).all(...values).map(normalizeRow);
}

function queryGet(table, id, idColumn = 'id') {
  assertValidTable(table);
  assertValidIdentifier(idColumn);
  const row = getDb()
    .prepare(`SELECT * FROM ${table} WHERE ${idColumn} = ? LIMIT 1`)
    .get(id);
  return normalizeRow(row);
}

function insertRecord(table, record = {}) {
  assertValidTable(table);
  const payload = { ...record };
  const idColumn = table === 'pending_sync_queue' ? 'uuid' : 'id';
  if (!payload[idColumn]) {
    payload[idColumn] = crypto.randomUUID();
  }

  const columns = Object.keys(payload);
  columns.forEach(assertValidIdentifier);
  const placeholders = columns.map(() => '?').join(', ');
  const values = columns.map((col) => serializeValue(payload[col]));

  getDb()
    .prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`)
    .run(...values);

  return queryGet(table, payload[idColumn], idColumn);
}

function updateRecord(table, id, patch = {}, idColumn = 'id') {
  assertValidTable(table);
  assertValidIdentifier(idColumn);
  const keys = Object.keys(patch).filter((k) => k !== idColumn);
  if (keys.length === 0) {
    return queryGet(table, id, idColumn);
  }
  keys.forEach(assertValidIdentifier);

  const assignments = keys.map((k) => `${k} = ?`);
  const values = keys.map((k) => serializeValue(patch[k]));
  values.push(id);

  getDb()
    .prepare(`UPDATE ${table} SET ${assignments.join(', ')} WHERE ${idColumn} = ?`)
    .run(...values);

  return queryGet(table, id, idColumn);
}

function deleteRecord(table, id, idColumn = 'id') {
  assertValidTable(table);
  assertValidIdentifier(idColumn);
  const result = getDb()
    .prepare(`DELETE FROM ${table} WHERE ${idColumn} = ?`)
    .run(id);
  return { deleted: result.changes > 0, changes: Number(result.changes || 0) };
}

function enqueueSync({ uuid, operationType, payload, createdTime, retryCount = 0, status = 'pending' }) {
  return insertRecord('pending_sync_queue', {
    uuid: uuid || crypto.randomUUID(),
    operation_type: operationType,
    payload: typeof payload === 'string' ? payload : JSON.stringify(payload ?? {}),
    created_time: createdTime || new Date().toISOString(),
    retry_count: retryCount,
    status,
  });
}

function listSyncQueue(status = null) {
  if (!status) {
    return queryAll('pending_sync_queue', {}, { orderBy: 'created_time', orderDir: 'ASC' });
  }
  return getDb()
    .prepare(
      `SELECT * FROM pending_sync_queue WHERE UPPER(status) = UPPER(?) ORDER BY created_time ASC`
    )
    .all(status)
    .map(normalizeRow);
}

function listSyncableQueue() {
  return getDb()
    .prepare(
      `SELECT * FROM pending_sync_queue
       WHERE UPPER(status) IN ('PENDING', 'FAILED')
       ORDER BY created_time ASC`
    )
    .all()
    .map(normalizeRow);
}

function archiveSyncItem(uuid, localOrderId = null) {
  const now = new Date().toISOString();
  return withTransaction((db) => {
    const row = queryGet('pending_sync_queue', uuid, 'uuid');
    if (row) {
      db.prepare(`
        INSERT OR REPLACE INTO archived_sync_queue (
          uuid, operation_type, payload, created_time, retry_count, status, last_error, archived_at
        ) VALUES (?, ?, ?, ?, ?, 'SYNCED', ?, ?)
      `).run(
        row.uuid,
        row.operation_type,
        row.payload,
        row.created_time,
        Number(row.retry_count || 0),
        row.last_error || null,
        now
      );
      db.prepare('DELETE FROM pending_sync_queue WHERE uuid = ?').run(uuid);
    }

    if (localOrderId) {
      const remaining = db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM pending_sync_queue
           WHERE payload LIKE ? AND UPPER(status) IN ('PENDING', 'FAILED', 'SYNCING')`
        )
        .get(`%${String(localOrderId)}%`);
      if (!remaining || Number(remaining.cnt || 0) === 0) {
        db.prepare(`UPDATE orders SET sync_status = 'SYNCED', updated_at = ? WHERE id = ? OR order_number = ?`).run(
          now,
          String(localOrderId),
          String(localOrderId)
        );
        db.prepare(`UPDATE bills SET sync_status = 'SYNCED', updated_at = ? WHERE order_id = ?`).run(
          now,
          String(localOrderId)
        );
        db.prepare(`UPDATE payments SET sync_status = 'SYNCED' WHERE order_id = ?`).run(
          String(localOrderId)
        );
      }
    }

    return { archived: Boolean(row), uuid };
  });
}

function saveIdMapping({
  localId,
  localOrderNumber = null,
  serverId,
  serverOrderNumber = null,
  entityType = 'order',
} = {}) {
  const now = new Date().toISOString();
  return withTransaction((db) => {
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO id_mappings (
        local_id, server_id, server_order_number, entity_type, created_at, updated_at
      ) VALUES (?, ?, ?, ?, COALESCE((SELECT created_at FROM id_mappings WHERE local_id = ?), ?), ?)
    `);

    if (localId) {
      stmt.run(
        String(localId),
        String(serverId),
        serverOrderNumber ? String(serverOrderNumber) : null,
        String(entityType),
        String(localId),
        now,
        now
      );
    }
    if (localOrderNumber && String(localOrderNumber) !== String(localId)) {
      stmt.run(
        String(localOrderNumber),
        String(serverId),
        serverOrderNumber ? String(serverOrderNumber) : null,
        String(entityType),
        String(localOrderNumber),
        now,
        now
      );
    }

    return queryGet('id_mappings', String(localId || localOrderNumber), 'local_id');
  });
}

function getIdMapping(localId) {
  if (!localId) return null;
  return queryGet('id_mappings', String(localId), 'local_id');
}

function getAllIdMappings() {
  const rows = queryAll('id_mappings');
  const map = {};
  for (const r of rows) {
    map[r.local_id] = {
      localId: r.local_id,
      serverId: r.server_id,
      serverOrderNumber: r.server_order_number || null,
      entityType: r.entity_type,
    };
  }
  return map;
}

function withTransaction(fn) {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn(db);
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback errors
    }
    throw err;
  }
}

function cacheMenuInTx(
  db,
  {
    categories = [],
    items = [],
    tables = [],
    settings = null,
    restaurantProfile = null,
    restaurantId = null,
    replaceItems = false,
  } = {}
) {
  const now = new Date().toISOString();

  if (replaceItems && Array.isArray(items)) {
    if (restaurantId) {
      db.prepare('DELETE FROM menu_items WHERE restaurant_id = ?').run(String(restaurantId));
    } else {
      db.prepare('DELETE FROM menu_items').run();
    }
  }

  const upsertCategory = db.prepare(`
      INSERT INTO categories (
        id, restaurant_id, category_name, display_order, is_active, is_deleted, sync_status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'synced', ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        restaurant_id = excluded.restaurant_id,
        category_name = excluded.category_name,
        display_order = excluded.display_order,
        is_active = excluded.is_active,
        is_deleted = excluded.is_deleted,
        sync_status = 'synced',
        updated_at = excluded.updated_at
    `);

    const knownCategoryIds = new Set();
    for (const cat of categories) {
      const catId = String(cat._id || cat.id || '');
      if (!catId) continue;
      const rId = String(cat.restaurantId || restaurantId || 'default');
      upsertCategory.run(
        catId,
        rId,
        String(cat.categoryName || ''),
        Number(cat.displayOrder || 0),
        cat.isActive === false ? 0 : 1,
        cat.isDeleted ? 1 : 0,
        now,
        now
      );
      knownCategoryIds.add(catId);
    }

    const upsertItem = db.prepare(`
      INSERT INTO menu_items (
        id, restaurant_id, category_id, item_name, description, price, cost_price,
        offer_price, selling_price, discount_type, discount_value, food_type,
        availability, is_active, image_url, payload, sync_status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        restaurant_id = excluded.restaurant_id,
        category_id = excluded.category_id,
        item_name = excluded.item_name,
        description = excluded.description,
        price = excluded.price,
        cost_price = excluded.cost_price,
        offer_price = excluded.offer_price,
        selling_price = excluded.selling_price,
        discount_type = excluded.discount_type,
        discount_value = excluded.discount_value,
        food_type = excluded.food_type,
        availability = excluded.availability,
        is_active = excluded.is_active,
        image_url = excluded.image_url,
        payload = excluded.payload,
        sync_status = 'synced',
        updated_at = excluded.updated_at
    `);

    for (const item of items) {
      const itemId = String(item._id || item.id || '');
      if (!itemId) continue;
      const rId = String(item.restaurantId || restaurantId || 'default');
      const rawCat = item.categoryId;
      const catId = String((typeof rawCat === 'object' ? rawCat?._id : rawCat) || 'uncategorized');

      // Ensure parent category row satisfies foreign key
      if (!knownCategoryIds.has(catId)) {
        const catName =
          (typeof rawCat === 'object' && rawCat?.categoryName) || 'Uncategorized';
        const existingCat = db.prepare('SELECT id FROM categories WHERE id = ?').get(catId);
        if (!existingCat) {
          upsertCategory.run(catId, rId, catName, 999, 1, 0, now, now);
        }
        knownCategoryIds.add(catId);
      }

      const imageUrl =
        typeof item.image === 'string' ? item.image : item.image?.url || item.imageUrl || '';

      upsertItem.run(
        itemId,
        rId,
        catId,
        String(item.itemName || ''),
        String(item.description || ''),
        Number(item.price || 0),
        Number(item.costPrice || 0),
        item.offerPrice !== null && item.offerPrice !== undefined ? Number(item.offerPrice) : null,
        Number(item.sellingPrice ?? item.price ?? 0),
        String(item.discountType || 'none'),
        Number(item.discountValue || 0),
        String(item.foodType || 'veg'),
        String(item.availability || 'available'),
        item.isActive === false ? 0 : 1,
        String(imageUrl),
        JSON.stringify(item),
        now,
        now
      );
    }

    if (Array.isArray(tables) && tables.length > 0) {
      const upsertTable = db.prepare(`
        INSERT INTO tables (
          id, restaurant_id, table_number, table_name, floor, capacity, status,
          qr_code, qr_url, is_active, current_order_id, sync_status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          restaurant_id = excluded.restaurant_id,
          table_number = excluded.table_number,
          table_name = excluded.table_name,
          floor = excluded.floor,
          capacity = excluded.capacity,
          status = excluded.status,
          qr_code = excluded.qr_code,
          qr_url = excluded.qr_url,
          is_active = excluded.is_active,
          current_order_id = excluded.current_order_id,
          sync_status = 'synced',
          updated_at = excluded.updated_at
      `);
      for (const tbl of tables) {
        const tblId = String(tbl._id || tbl.id || '');
        if (!tblId) continue;
        const rId = String(tbl.restaurantId || restaurantId || 'default');
        upsertTable.run(
          tblId,
          rId,
          Number(tbl.tableNumber || 0),
          String(tbl.tableName || ''),
          String(tbl.floor || 'Ground Floor'),
          Number(tbl.capacity || 4),
          String(tbl.status || 'available'),
          String(tbl.qrCode || ''),
          String(tbl.qrUrl || ''),
          tbl.isActive === false ? 0 : 1,
          tbl.currentOrderId ? String(tbl.currentOrderId) : null,
          now,
          now
        );
      }
    }

    if (settings && typeof settings === 'object') {
      db.prepare(
        `INSERT OR REPLACE INTO cache_meta (key, value, updated_at) VALUES (?, ?, ?)`
      ).run('restaurant_settings', JSON.stringify(settings), now);
    }

    if (restaurantProfile && typeof restaurantProfile === 'object') {
      db.prepare(
        `INSERT OR REPLACE INTO cache_meta (key, value, updated_at) VALUES (?, ?, ?)`
      ).run('restaurant_profile', JSON.stringify(restaurantProfile), now);
    }

    return {
      cachedCategories: categories.length,
      cachedItems: items.length,
      cachedTables: tables.length,
    };
}

function cacheMenu(params = {}) {
  return withTransaction((db) => cacheMenuInTx(db, params));
}

function getCachedMenu({ restaurantId = null } = {}) {
  const filters = restaurantId ? { restaurant_id: String(restaurantId) } : {};
  const categoryRows = queryAll('categories', { ...filters, is_deleted: 0 }, { orderBy: 'display_order' });
  const itemRows = queryAll('menu_items', filters);
  const tableRows = queryAll('tables', filters, { orderBy: 'table_number' });
  const settingsRow = queryGet('cache_meta', 'restaurant_settings', 'key');

  let settings = null;
  if (settingsRow?.value) {
    try {
      settings = JSON.parse(settingsRow.value);
    } catch {
      settings = null;
    }
  }

  return {
    categories: categoryRows.map((c) => ({
      _id: c.id,
      restaurantId: c.restaurant_id,
      categoryName: c.category_name,
      displayOrder: c.display_order,
      isActive: Boolean(c.is_active),
    })),
    items: itemRows.map((row) => {
      if (row.payload) {
        try {
          return JSON.parse(row.payload);
        } catch {
          // fallback to columns below
        }
      }
      return {
        _id: row.id,
        restaurantId: row.restaurant_id,
        categoryId: row.category_id,
        itemName: row.item_name,
        description: row.description,
        price: row.price,
        costPrice: row.cost_price,
        offerPrice: row.offer_price,
        sellingPrice: row.selling_price,
        discountType: row.discount_type,
        discountValue: row.discount_value,
        foodType: row.food_type,
        availability: row.availability,
        isActive: Boolean(row.is_active),
        image: row.image_url ? { url: row.image_url } : { url: '' },
      };
    }),
    tables: tableRows.map((t) => ({
      _id: t.id,
      restaurantId: t.restaurant_id,
      tableNumber: t.table_number,
      tableName: t.table_name,
      floor: t.floor,
      capacity: t.capacity,
      status: t.status,
      isActive: Boolean(t.is_active),
    })),
    settings,
  };
}

function createOfflineOrder({ order = {}, items = [], syncItem = null } = {}) {
  const now = new Date().toISOString();
  return withTransaction((db) => {
    const orderId = String(order.id || order.localUuid || crypto.randomUUID());
    const orderNumber = String(order.orderNumber || `LOCAL-ORDER-${orderId}`);

    db.prepare(`
      INSERT INTO orders (
        id, restaurant_id, order_number, table_id, table_number, customer_id,
        customer_name, customer_phone, order_source, order_type, status,
        payment_status, payment_method, subtotal, discount_type, discount_value,
        discount_amount, tax_amount, total_amount, kitchen_slip_generated, notes,
        payload, sync_status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      orderId,
      String(order.restaurantId || 'default'),
      orderNumber,
      order.tableId ? String(order.tableId) : null,
      order.tableNumber !== undefined && order.tableNumber !== null ? Number(order.tableNumber) : null,
      order.customerId ? String(order.customerId) : null,
      String(order.customerName || ''),
      String(order.customerPhone || ''),
      String(order.orderSource || 'MANUAL'),
      String(order.orderType || 'DINE_IN'),
      String(order.status || 'accepted'),
      String(order.paymentStatus || 'pending'),
      String(order.paymentMethod || 'none'),
      Number(order.subtotal || 0),
      String(order.discountType || 'none'),
      Number(order.discountValue || 0),
      Number(order.discountAmount || 0),
      Number(order.taxAmount || 0),
      Number(order.totalAmount || 0),
      order.kitchenSlipGenerated ? 1 : 0,
      String(order.notes || ''),
      JSON.stringify(order),
      String(order.syncStatus || 'PENDING'),
      String(order.createdAt || now),
      now
    );

    const insertOrderItem = db.prepare(`
      INSERT INTO order_items (
        id, order_id, menu_item_id, item_name, quantity, original_price,
        selling_price, special_instructions, food_type, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const item of items) {
      insertOrderItem.run(
        crypto.randomUUID(),
        orderId,
        item.menuItemId || item.itemId ? String(item.menuItemId || item.itemId) : null,
        String(item.itemName || ''),
        Number(item.quantity || 1),
        Number(item.originalPrice ?? item.price ?? 0),
        Number(item.sellingPrice ?? item.originalPrice ?? 0),
        String(item.notes || item.specialInstructions || ''),
        String(item.foodType || 'veg'),
        now
      );
    }

    let queued = null;
    if (syncItem) {
      queued = enqueueInTx(db, {
        uuid: syncItem.uuid,
        operationType: syncItem.operationType || 'CREATE_ORDER',
        payload: syncItem.payload,
        createdTime: syncItem.createdTime,
        retryCount: syncItem.retryCount,
        status: syncItem.status || 'PENDING',
        now,
      });
    }

    if (order.tableId) {
      setTableStatusInTx(db, {
        tableId: String(order.tableId),
        tableNumber: order.tableNumber,
        status: 'occupied',
        orderId,
        orderNumber,
        now,
      });
    }

    return {
      order: hydrateOfflineOrderRow(db, queryGet('orders', orderId, 'id')),
      items: queryAll('order_items', { order_id: orderId }),
      syncItem: queued,
    };
  });
}

function enqueueInTx(
  db,
  {
    uuid = null,
    operationType,
    payload = {},
    createdTime = null,
    retryCount = 0,
    status = 'PENDING',
    now = new Date().toISOString(),
  }
) {
  const queueUuid = String(uuid || crypto.randomUUID());
  db.prepare(`
    INSERT INTO pending_sync_queue (
      uuid, operation_type, payload, created_time, retry_count, status, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    queueUuid,
    String(operationType),
    typeof payload === 'string' ? payload : JSON.stringify(payload ?? {}),
    String(createdTime || now),
    Number(retryCount || 0),
    String(status || 'PENDING'),
    now
  );
  return queryGet('pending_sync_queue', queueUuid, 'uuid');
}

function setTableStatusInTx(
  db,
  { tableId, tableNumber = null, status, orderId = null, orderNumber = null, now = new Date().toISOString() }
) {
  if (!tableId) return null;
  const existingTable = queryGet('tables', String(tableId), 'id');
  const nextOrderId = status === 'available' ? null : orderId ? String(orderId) : existingTable?.current_order_id || null;

  db.prepare(`
    UPDATE tables
    SET status = ?, current_order_id = ?, sync_status = 'PENDING', updated_at = ?
    WHERE id = ?
  `).run(String(status), nextOrderId, now, String(tableId));

  const resolvedTableNumber = tableNumber ?? existingTable?.table_number ?? null;
  enqueueInTx(db, {
    operationType: 'UPDATE_TABLE_STATUS',
    payload: {
      tableId: String(tableId),
      tableNumber: resolvedTableNumber,
      status: String(status),
      orderId: orderId ? String(orderId) : null,
      orderNumber: orderNumber || null,
      updatedAt: now,
    },
    now,
  });

  return queryGet('tables', String(tableId), 'id');
}

function hydrateOfflineOrderRow(db, row) {
  if (!row) return null;
  let parsed = {};
  if (row.payload) {
    try {
      parsed = JSON.parse(row.payload);
    } catch {
      parsed = {};
    }
  }
  const itemRows = db
    .prepare('SELECT * FROM order_items WHERE order_id = ?')
    .all(row.id)
    .map(normalizeRow);

  const items =
    itemRows.length > 0
      ? itemRows.map((i) => ({
          itemId: i.menu_item_id || i.id,
          menuItemId: i.menu_item_id || i.id,
          itemName: i.item_name,
          quantity: i.quantity,
          originalPrice: i.original_price,
          sellingPrice: i.selling_price,
          specialInstructions: i.special_instructions || '',
          foodType: i.food_type || 'veg',
        }))
      : Array.isArray(parsed.items)
      ? parsed.items
      : [];

  return {
    ...parsed,
    _id: parsed._id || row.order_number || row.id,
    id: row.id,
    localUuid: row.id,
    orderNumber: row.order_number,
    restaurantId: row.restaurant_id,
    tableId: row.table_id,
    tableNumber: row.table_number,
    customerName: row.customer_name || 'Guest',
    customerPhone: row.customer_phone || '',
    orderSource: row.order_source || 'MANUAL',
    orderType: row.order_type || 'DINE_IN',
    status: row.status,
    paymentStatus: row.payment_status,
    paymentMethod: row.payment_method,
    subtotal: row.subtotal,
    discountAmount: row.discount_amount,
    taxAmount: row.tax_amount,
    grandTotal: parsed.grandTotal ?? row.total_amount ?? 0,
    totalAmount: row.total_amount ?? 0,
    notes: row.notes || '',
    items,
    kitchenSlipGenerated: Boolean(row.kitchen_slip_generated),
    statusHistory: Array.isArray(parsed.statusHistory)
      ? parsed.statusHistory
      : [
          {
            status: row.status,
            timestamp: row.created_at,
            updatedBy: 'offline-pos',
            note: 'Created offline',
          },
        ],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    syncStatus: row.sync_status,
    isOffline: true,
  };
}

function getOfflineLiveOrders({ restaurantId = null } = {}) {
  const db = getDb();
  let rows;
  if (restaurantId) {
    rows = db
      .prepare(
        `SELECT * FROM orders
         WHERE restaurant_id = ?
           AND UPPER(order_source) = 'MANUAL'
           AND LOWER(status) NOT IN ('completed', 'cancelled')
         ORDER BY created_at DESC`
      )
      .all(String(restaurantId))
      .map(normalizeRow);
  }
  if (!rows || rows.length === 0) {
    rows = db
      .prepare(
        `SELECT * FROM orders
         WHERE UPPER(order_source) = 'MANUAL'
           AND LOWER(status) NOT IN ('completed', 'cancelled')
         ORDER BY created_at DESC`
      )
      .all()
      .map(normalizeRow);
  }
  return rows.map((row) => hydrateOfflineOrderRow(db, row));
}

function getOfflineHistoricalOrders({ restaurantId = null, status = 'completed' } = {}) {
  const db = getDb();
  const targetStatus = String(status || 'completed').toLowerCase();
  const rows = restaurantId
    ? db
        .prepare(
          `SELECT * FROM orders
           WHERE restaurant_id = ? AND UPPER(order_source) = 'MANUAL' AND LOWER(status) = ?
           ORDER BY created_at DESC`
        )
        .all(String(restaurantId), targetStatus)
        .map(normalizeRow)
    : db
        .prepare(
          `SELECT * FROM orders
           WHERE UPPER(order_source) = 'MANUAL' AND LOWER(status) = ?
           ORDER BY created_at DESC`
        )
        .all(targetStatus)
        .map(normalizeRow);
  return rows.map((row) => hydrateOfflineOrderRow(db, row));
}

function findOfflineOrderRow(db, orderIdOrNumber) {
  const key = String(orderIdOrNumber || '');
  return normalizeRow(
    db.prepare(`SELECT * FROM orders WHERE id = ? OR order_number = ? LIMIT 1`).get(key, key)
  );
}

function updateOfflineOrderStatus({ orderId, status, note = '' } = {}) {
  const now = new Date().toISOString();
  const nextStatus = String(status || '').trim().toLowerCase();
  return withTransaction((db) => {
    const existing = findOfflineOrderRow(db, orderId);
    if (!existing) {
      throw new Error(`Offline order not found: ${orderId}`);
    }

    const hydrated = hydrateOfflineOrderRow(db, existing);
    const nextHistory = [
      ...(Array.isArray(hydrated.statusHistory) ? hydrated.statusHistory : []),
      {
        status: nextStatus,
        timestamp: now,
        updatedBy: 'offline-pos',
        note: note || '',
      },
    ];
    const updatedPayload = {
      ...hydrated,
      status: nextStatus,
      statusHistory: nextHistory,
      updatedAt: now,
    };

    db.prepare(`
      UPDATE orders
      SET status = ?, payload = ?, sync_status = 'PENDING', updated_at = ?
      WHERE id = ?
    `).run(nextStatus, JSON.stringify(updatedPayload), now, existing.id);

    enqueueInTx(db, {
      operationType: 'UPDATE_ORDER_STATUS',
      payload: {
        orderId: existing.id,
        orderNumber: existing.order_number,
        tableId: existing.table_id,
        tableNumber: existing.table_number,
        previousStatus: existing.status,
        status: nextStatus,
        note: note || '',
        updatedAt: now,
      },
      now,
    });

    if (['completed', 'cancelled'].includes(nextStatus) && existing.table_id) {
      setTableStatusInTx(db, {
        tableId: existing.table_id,
        tableNumber: existing.table_number,
        status: 'available',
        orderId: existing.id,
        orderNumber: existing.order_number,
        now,
      });
    }

    return hydrateOfflineOrderRow(db, queryGet('orders', existing.id, 'id'));
  });
}

function buildOfflineReceiptSnapshot(db, order, restaurantOverride = null, paymentOverride = null) {
  let storedProfile = null;
  const profileRow = queryGet('cache_meta', 'restaurant_profile', 'key');
  if (profileRow?.value) {
    try {
      storedProfile = JSON.parse(profileRow.value);
    } catch {
      storedProfile = null;
    }
  }
  const rest = { ...(storedProfile || {}), ...(restaurantOverride || {}) };
  const payMethodRaw = String(
    paymentOverride?.method || order.paymentMethod || 'cash'
  ).toLowerCase();
  const normalizedMethod =
    payMethodRaw === 'cash'
      ? 'CASH'
      : payMethodRaw === 'upi'
      ? 'UPI'
      : payMethodRaw === 'card'
      ? 'CARD'
      : payMethodRaw.toUpperCase();
  const normalizedStatus = String(
    paymentOverride?.status ||
      (['paid_cash', 'paid_online', 'paid'].includes(String(order.paymentStatus || '').toLowerCase())
        ? 'PAID'
        : 'PENDING')
  ).toUpperCase();

  const receiptNumber = `BILL-${order.orderNumber || order.id}`;
  const subtotal = Number(order.subtotal || 0);
  const discount = Number(order.discountAmount || order.discount || 0);
  const gst = Number(order.taxAmount || order.gst || 0);
  const serviceCharge = Number(order.serviceChargeAmount || order.serviceCharge || 0);
  const grandTotal = Number(order.grandTotal ?? order.totalAmount ?? 0);
  const paidAt = paymentOverride?.paidAt || order.updatedAt || order.createdAt;

  return {
    receiptNumber,
    orderNumber: order.orderNumber,
    orderId: order.id || order._id,
    restaurantSnapshot: {
      restaurantName: rest.restaurantName || 'Craviti Restaurant',
      address: rest.address || '',
      phone: rest.phone || '',
      gstNumber: rest.gstNumber || rest.gstin || '',
      fssaiNumber: rest.fssaiNumber || '',
    },
    tableSnapshot: {
      tableNumber: order.tableNumber || 0,
      tableName: order.tableNumber ? `Table ${order.tableNumber}` : 'Walk-in',
    },
    guestSnapshot: {
      customerName: order.customerName || 'Guest',
      customerPhone: order.customerPhone || '',
    },
    itemsSnapshot: (Array.isArray(order.items) ? order.items : []).map((i) => ({
      itemName: i.itemName || i.name || 'Item',
      quantity: Number(i.quantity || 1),
      originalPrice: Number(i.originalPrice ?? i.price ?? 0),
      sellingPrice: Number(i.sellingPrice ?? i.originalPrice ?? i.price ?? 0),
      specialInstructions: i.specialInstructions || i.notes || '',
    })),
    pricingSnapshot: {
      subtotal,
      discount,
      gst,
      serviceCharge,
      grandTotal,
    },
    paymentSnapshot: {
      paymentMethod: normalizedMethod,
      paymentStatus: normalizedStatus,
    },
    subtotal,
    discount,
    gst,
    serviceCharge,
    grandTotal,
    paymentMethod: normalizedMethod,
    paymentStatus: normalizedStatus,
    completionTime: paidAt,
    paidAt,
    createdAt: order.createdAt,
  };
}

function completeOfflineOrderPayment({
  orderId,
  paymentStatus = 'paid_cash',
  paymentMethod = 'cash',
  note = '',
  restaurantProfile = null,
  staffUser = null,
} = {}) {
  const now = new Date().toISOString();
  return withTransaction((db) => {
    const existing = findOfflineOrderRow(db, orderId);
    if (!existing) {
      throw new Error(`Offline order not found: ${orderId}`);
    }

    const hydrated = hydrateOfflineOrderRow(db, existing);
    const methodUpper = String(paymentMethod || 'cash').trim().toUpperCase();
    const uiPaymentStatus =
      String(paymentStatus || '').toLowerCase() ||
      (methodUpper === 'CASH' ? 'paid_cash' : 'paid_online');

    const nextHistory = [
      ...(Array.isArray(hydrated.statusHistory) ? hydrated.statusHistory : []),
      {
        status: 'completed',
        timestamp: now,
        updatedBy: staffUser?.name || staffUser?.email || 'offline-pos',
        note: note || `Payment settled (${methodUpper})`,
      },
    ];
    const updatedPayload = {
      ...hydrated,
      status: 'completed',
      paymentStatus: uiPaymentStatus,
      paymentMethod: String(paymentMethod || 'cash').toLowerCase(),
      statusHistory: nextHistory,
      updatedAt: now,
    };

    db.prepare(`
      UPDATE orders
      SET status = 'completed', payment_status = ?, payment_method = ?, payload = ?, sync_status = 'PENDING', updated_at = ?
      WHERE id = ?
    `).run(
      uiPaymentStatus,
      String(paymentMethod || 'cash').toLowerCase(),
      JSON.stringify(updatedPayload),
      now,
      existing.id
    );

    const paymentId = crypto.randomUUID();
    const billId = crypto.randomUUID();
    const grandTotal = Number(updatedPayload.grandTotal ?? updatedPayload.totalAmount ?? 0);
    const staffInfo = staffUser
      ? {
          userId: staffUser._id || staffUser.id || null,
          name: staffUser.name || '',
          email: staffUser.email || '',
          role: staffUser.role || '',
        }
      : null;

    const paymentRecordPayload = {
      id: paymentId,
      localOrderId: existing.id,
      orderNumber: existing.order_number,
      billId,
      restaurantId: existing.restaurant_id,
      amount: grandTotal,
      method: methodUpper,
      status: 'PAID',
      timestamp: now,
      staff: staffInfo,
    };

    db.prepare(`
      INSERT INTO payments (
        id, restaurant_id, order_id, bill_id, amount, method, status, transaction_ref, payload, paid_at, sync_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'PAID', ?, ?, ?, 'PENDING', ?)
    `).run(
      paymentId,
      existing.restaurant_id,
      existing.id,
      billId,
      grandTotal,
      methodUpper,
      `OFFLINE-${methodUpper}-${paymentId.slice(0, 8)}`,
      JSON.stringify(paymentRecordPayload),
      now,
      now
    );

    const receiptSnapshot = buildOfflineReceiptSnapshot(db, updatedPayload, restaurantProfile, {
      method: methodUpper,
      status: 'PAID',
      paidAt: now,
    });

    db.prepare(`
      INSERT INTO bills (
        id, restaurant_id, order_id, bill_number, subtotal, discount_amount, tax_amount,
        grand_total, payment_method, payment_status, payload, sync_status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PAID', ?, 'PENDING', ?, ?)
    `).run(
      billId,
      existing.restaurant_id,
      existing.id,
      receiptSnapshot.receiptNumber,
      Number(receiptSnapshot.subtotal || 0),
      Number(receiptSnapshot.discount || 0),
      Number(receiptSnapshot.gst || 0),
      grandTotal,
      methodUpper,
      JSON.stringify(receiptSnapshot),
      now,
      now
    );

    enqueueInTx(db, {
      operationType: 'PAYMENT',
      payload: paymentRecordPayload,
      now,
    });

    enqueueInTx(db, {
      operationType: 'CREATE_BILL',
      payload: {
        billId,
        orderId: existing.id,
        orderNumber: existing.order_number,
        billNumber: receiptSnapshot.receiptNumber,
        receipt: receiptSnapshot,
        createdAt: now,
      },
      now,
    });

    enqueueInTx(db, {
      operationType: 'UPDATE_ORDER_STATUS',
      payload: {
        orderId: existing.id,
        orderNumber: existing.order_number,
        tableId: existing.table_id,
        tableNumber: existing.table_number,
        previousStatus: existing.status,
        status: 'completed',
        paymentStatus: uiPaymentStatus,
        paymentMethod: methodUpper,
        note: note || '',
        updatedAt: now,
      },
      now,
    });

    if (existing.table_id) {
      setTableStatusInTx(db, {
        tableId: existing.table_id,
        tableNumber: existing.table_number,
        status: 'available',
        orderId: existing.id,
        orderNumber: existing.order_number,
        now,
      });
    }

    return {
      order: hydrateOfflineOrderRow(db, queryGet('orders', existing.id, 'id')),
      payment: queryGet('payments', paymentId, 'id'),
      bill: queryGet('bills', billId, 'id'),
      receipt: receiptSnapshot,
    };
  });
}

function getOfflineReceipt({ orderId, restaurantProfile = null } = {}) {
  const db = getDb();
  const existing = findOfflineOrderRow(db, orderId);
  if (!existing) return null;

  const billRow = queryGet('bills', existing.id, 'order_id');
  if (billRow?.payload) {
    try {
      return JSON.parse(billRow.payload);
    } catch {
      // build dynamically below
    }
  }
  const hydrated = hydrateOfflineOrderRow(db, existing);
  return buildOfflineReceiptSnapshot(db, hydrated, restaurantProfile);
}

function generateOfflineKitchenSlip({ orderId } = {}) {
  const now = new Date().toISOString();
  return withTransaction((db) => {
    const existing = findOfflineOrderRow(db, orderId);
    if (!existing) {
      throw new Error(`Offline order not found: ${orderId}`);
    }
    const isReprint = Boolean(existing.kitchen_slip_generated);
    const hydrated = hydrateOfflineOrderRow(db, existing);
    const updatedPayload = {
      ...hydrated,
      kitchenSlipGenerated: true,
      generatedAt: existing.generated_at || now,
      updatedAt: now,
    };

    db.prepare(`
      UPDATE orders
      SET kitchen_slip_generated = 1, generated_at = COALESCE(generated_at, ?), payload = ?, updated_at = ?
      WHERE id = ?
    `).run(now, JSON.stringify(updatedPayload), now, existing.id);

    const updatedOrder = hydrateOfflineOrderRow(db, queryGet('orders', existing.id, 'id'));
    return {
      order: updatedOrder,
      slip: updatedOrder,
      isReprint,
    };
  });
}

function getOfflineTables({ restaurantId = null, search = '', floor = '', status = '' } = {}) {
  const baseRows = restaurantId
    ? queryAll('tables', { restaurant_id: String(restaurantId) }, { orderBy: 'table_number' })
    : [];
  const allRows =
    baseRows.length > 0
      ? baseRows
      : queryAll('tables', {}, { orderBy: 'table_number' });

  const normalized = allRows.map((t) => ({
    _id: t.id,
    restaurantId: t.restaurant_id,
    tableNumber: t.table_number,
    tableName: t.table_name,
    floor: t.floor,
    capacity: t.capacity,
    status: t.status,
    qrCode: t.qr_code || '',
    qrUrl: t.qr_url || '',
    isActive: Boolean(t.is_active),
    currentOrderId: t.current_order_id || null,
  }));

  const stats = normalized.reduce(
    (acc, t) => {
      acc.total += 1;
      if (t.status === 'available') acc.available += 1;
      else if (t.status === 'occupied') acc.occupied += 1;
      else if (t.status === 'reserved') acc.reserved += 1;
      if (t.qrCode || t.qrUrl) acc.qrGenerated += 1;
      return acc;
    },
    { total: 0, available: 0, occupied: 0, reserved: 0, qrGenerated: 0 }
  );

  const q = String(search || '').trim().toLowerCase();
  const filtered = normalized.filter((t) => {
    if (floor && t.floor !== floor) return false;
    if (status && t.status !== status) return false;
    if (q) {
      const matchesNum = String(t.tableNumber || '').toLowerCase().includes(q);
      const matchesName = String(t.tableName || '').toLowerCase().includes(q);
      if (!matchesNum && !matchesName) return false;
    }
    return true;
  });

  return {
    success: true,
    tables: filtered,
    total: filtered.length,
    stats,
  };
}

function updateOfflineTableStatus({ tableId, status } = {}) {
  const now = new Date().toISOString();
  return withTransaction((db) => {
    const updated = setTableStatusInTx(db, {
      tableId: String(tableId),
      status: String(status),
      now,
    });
    return updated
      ? {
          _id: updated.id,
          restaurantId: updated.restaurant_id,
          tableNumber: updated.table_number,
          tableName: updated.table_name,
          floor: updated.floor,
          capacity: updated.capacity,
          status: updated.status,
          isActive: Boolean(updated.is_active),
        }
      : null;
  });
}

function getMetaJson(key) {
  const row = queryGet('cache_meta', String(key), 'key');
  if (!row?.value) return null;
  try {
    return JSON.parse(row.value);
  } catch {
    return null;
  }
}

function setMetaJsonInTx(db, key, value, now = new Date().toISOString()) {
  if (value === null || value === undefined) {
    db.prepare(`DELETE FROM cache_meta WHERE key = ?`).run(String(key));
    return;
  }
  db.prepare(`INSERT OR REPLACE INTO cache_meta (key, value, updated_at) VALUES (?, ?, ?)`).run(
    String(key),
    JSON.stringify(value),
    now
  );
}

function getCachedImage(remoteUrl) {
  if (!remoteUrl) return null;
  return queryGet('cached_images', String(remoteUrl), 'remote_url');
}

function upsertCachedImage({ remoteUrl, localFilename, mimeType = '', byteSize = 0 }) {
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT OR REPLACE INTO cached_images (remote_url, local_filename, mime_type, byte_size, downloaded_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(String(remoteUrl), String(localFilename), String(mimeType || ''), Number(byteSize || 0), now);
  return getCachedImage(remoteUrl);
}

function getAllCachedImagesMap() {
  const rows = queryAll('cached_images');
  const map = {};
  for (const r of rows) {
    map[r.remote_url] = r.local_filename;
  }
  return map;
}

function getBootstrapState() {
  const setupState = getMetaJson('offline_setup_state') || {
    completed: false,
    status: 'not_setup',
    lastUpdatedAt: null,
    lastSyncTime: null,
    version: null,
    checksum: null,
  };
  return {
    setupState,
    user: getMetaJson('auth_user'),
    restaurantProfile: getMetaJson('restaurant_profile'),
    settings: getMetaJson('restaurant_settings'),
    operationalOrders: getMetaJson('operational_orders') || [],
    imageMap: getAllCachedImagesMap(),
  };
}

function saveBootstrapBundle({
  restaurantId = null,
  user = null,
  restaurantProfile = null,
  settings = null,
  categories = [],
  items = [],
  tables = [],
  operationalOrders = [],
  version = '1.0',
  checksum = null,
} = {}) {
  const now = new Date().toISOString();
  try {
    return withTransaction((db) => {
      console.info('[OfflineBootstrap] SAVE_SQLITE', {
        restaurantId,
        categories: categories.length,
        items: items.length,
        tables: tables.length,
      });
      cacheMenuInTx(db, {
        restaurantId,
        categories,
        items,
        tables,
        settings,
        restaurantProfile,
        replaceItems: true,
      });

      console.info('[OfflineBootstrap] SAVE_SETTINGS', {
        hasSettings: Boolean(settings),
        hasUser: Boolean(user),
      });
      if (user && typeof user === 'object') {
        setMetaJsonInTx(db, 'auth_user', user, now);
      }
      if (Array.isArray(operationalOrders)) {
        setMetaJsonInTx(db, 'operational_orders', operationalOrders, now);
        cacheServerOrdersInTx(db, operationalOrders, restaurantId);
      }

      const setupState = {
        completed: true,
        status: 'completed',
        restaurantId: restaurantId ? String(restaurantId) : null,
        lastUpdatedAt: now,
        lastSyncTime: now,
        version: String(version || '1.0'),
        checksum: checksum || null,
        counts: {
          categories: categories.length,
          menuItems: items.length,
          tables: tables.length,
          operationalOrders: operationalOrders.length,
        },
      };
      console.info('[OfflineBootstrap] MARK_COMPLETED', setupState);
      setMetaJsonInTx(db, 'offline_setup_state', setupState, now);

      return setupState;
    });
  } catch (err) {
    console.error('[OfflineBootstrap] SQLITE_SAVE_ERROR:', err?.message, err?.stack);
    throw err;
  }
}

function getSafeStorage() {
  try {
    const electron = require('electron');
    const available = Boolean(electron?.safeStorage?.isEncryptionAvailable?.());
    if (available) {
      return electron.safeStorage;
    }
    console.warn('[SESSION_TRACE] safeStorage.isEncryptionAvailable() === false');
  } catch (err) {
    console.warn('[SESSION_TRACE] getSafeStorage failed:', err?.message);
  }
  return null;
}

function encryptSecret(value) {
  if (!value) return '';
  const str = String(value);
  const safe = getSafeStorage();
  if (safe) {
    const cipher = safe.encryptString(str).toString('base64');
    console.info('[SESSION_TRACE] encryptSecret used safeStorage', { cipherLen: cipher.length });
    return `safe:${cipher}`;
  }
  console.warn('[SESSION_TRACE] encryptSecret fallback to b64');
  return `b64:${Buffer.from(str, 'utf8').toString('base64')}`;
}

function decryptSecret(encoded) {
  if (!encoded || typeof encoded !== 'string') return '';
  try {
    if (encoded.startsWith('safe:')) {
      const safe = getSafeStorage();
      if (!safe) {
        console.error('[SESSION_TRACE] decryptSecret aborted: safeStorage unavailable');
        return '';
      }
      return safe.decryptString(Buffer.from(encoded.slice(5), 'base64'));
    }
    if (encoded.startsWith('b64:')) {
      return Buffer.from(encoded.slice(4), 'base64').toString('utf8');
    }
  } catch (err) {
    console.error('[SESSION_TRACE] decryptSecret THREW:', err?.message, err?.stack);
    return '';
  }
  return '';
}

function sanitizeUserForStorage(user) {
  if (!user || typeof user !== 'object') return null;
  const { password, passwordHash, hash, ...safeUser } = user;
  return {
    ...safeUser,
    _id: safeUser._id || safeUser.id || null,
    id: safeUser.id || safeUser._id || null,
    role: safeUser.role || 'owner',
    permissions: Array.isArray(safeUser.permissions) ? safeUser.permissions : [],
  };
}

function extractJwtExpiry(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (typeof payload?.exp === 'number') {
      return new Date(payload.exp * 1000).toISOString();
    }
  } catch {
    // ignore non-JWT tokens
  }
  return null;
}

function traceSessionStep(step, details = null) {
  const payload = details ? ` ${JSON.stringify(details)}` : '';
  const line = `[${new Date().toISOString()}] [SESSION_TRACE] ${step}${payload}\n`;
  console.info(line.trim());
  try {
    if (activeDbPath && activeDbPath !== ':memory:') {
      fs.appendFileSync(path.join(path.dirname(activeDbPath), 'session-trace.log'), line, 'utf8');
    }
  } catch {
    // non-fatal trace file write
  }
}

function saveAuthSession({
  user = null,
  restaurant = null,
  token = '',
  refreshToken = '',
  sessionMeta = {},
} = {}) {
  const now = new Date().toISOString();
  const safeUser = sanitizeUserForStorage(user);
  const expiresAt = extractJwtExpiry(token) || sessionMeta?.expiresAt || null;
  traceSessionStep('saveAuthSession START', {
    dbPath: activeDbPath,
    hasUser: Boolean(safeUser),
    userEmail: safeUser?.email || null,
    hasRestaurant: Boolean(restaurant),
    tokenLen: token ? String(token).length : 0,
    expiresAt,
  });

  const savedResult = withTransaction((db) => {
    const existing = getMetaJson('auth_session') || {};
    const nextSession = {
      user: safeUser || existing.user || null,
      restaurant: restaurant || existing.restaurant || null,
      tokenCipher: token ? encryptSecret(token) : existing.tokenCipher || '',
      refreshCipher: refreshToken ? encryptSecret(refreshToken) : existing.refreshCipher || '',
      expiresAt: expiresAt || existing.expiresAt || null,
      sessionMeta: {
        ...(existing.sessionMeta || {}),
        ...(sessionMeta || {}),
        lastAuthenticatedAt: now,
      },
      savedAt: now,
    };

    setMetaJsonInTx(db, 'auth_session', nextSession, now);
    traceSessionStep('SQL INSERT/UPDATE EXECUTED', { key: 'auth_session' });
    if (nextSession.user) {
      setMetaJsonInTx(db, 'auth_user', nextSession.user, now);
    }
    if (restaurant && typeof restaurant === 'object') {
      setMetaJsonInTx(db, 'restaurant_profile', restaurant, now);
    }
    return {
      saved: true,
      user: nextSession.user,
      restaurant: nextSession.restaurant,
      expiresAt: nextSession.expiresAt,
      savedAt: now,
    };
  });

  traceSessionStep('COMMIT SUCCESS');

  // Force WAL checkpoint so data is flushed into main craviti-offline.db file immediately
  try {
    getDb().exec('PRAGMA wal_checkpoint(TRUNCATE)');
  } catch (chkErr) {
    traceSessionStep('WAL CHECKPOINT WARNING', { error: chkErr?.message });
  }

  traceSessionStep('READ BACK auth_session');
  const verifyRow = getMetaJson('auth_session');
  const readBackToken = decryptSecret(verifyRow?.tokenCipher || '');
  const found = Boolean(verifyRow && verifyRow.user && verifyRow.tokenCipher && readBackToken.length > 0);
  traceSessionStep(`FOUND=${found}`);
  traceSessionStep(`TOKEN LENGTH=${readBackToken.length}`);

  if (!found) {
    throw new Error(
      `auth_session verification failed after commit (row=${Boolean(verifyRow)}, tokenLen=${readBackToken.length})`
    );
  }

  traceSessionStep('RETURN SUCCESS');
  return {
    ...savedResult,
    found: true,
    tokenLength: readBackToken.length,
  };
}

function getAuthSession() {
  traceSessionStep('Loading session (SQLite getAuthSession START)', {
    dbPath: activeDbPath,
  });
  const session = getMetaJson('auth_session');
  if (session?.user) {
    const token = decryptSecret(session.tokenCipher);
    const refreshToken = decryptSecret(session.refreshCipher);
    traceSessionStep('Loading session -> FOUND auth_session', {
      userId: session.user._id || session.user.id,
      hasTokenCipher: Boolean(session.tokenCipher),
      tokenDecryptedLen: token ? token.length : 0,
      hasRestaurant: Boolean(session.restaurant),
      expiresAt: session.expiresAt || null,
    });
    return {
      user: session.user,
      restaurant: session.restaurant || getMetaJson('restaurant_profile') || null,
      token,
      refreshToken,
      expiresAt: session.expiresAt || null,
      sessionMeta: session.sessionMeta || {},
      savedAt: session.savedAt || null,
    };
  }
  const fallbackUser = getMetaJson('auth_user');
  if (fallbackUser) {
    console.info('[SESSION_TRACE] Loading session -> auth_session MISSING, using auth_user fallback (NO TOKEN)', {
      userId: fallbackUser._id || fallbackUser.id,
    });
    return {
      user: fallbackUser,
      restaurant: getMetaJson('restaurant_profile') || null,
      token: '',
      refreshToken: '',
      expiresAt: null,
      sessionMeta: {},
      savedAt: null,
    };
  }
  console.info('[SESSION_TRACE] Loading session -> EMPTY (no auth_session and no auth_user)');
  return null;
}

function clearAuthSessionCache() {
  console.warn('[SESSION_TRACE] Clearing session (clearAuthSessionCache CALLED)', {
    dbPath: activeDbPath,
    stack: new Error('clearAuthSessionCache trace').stack,
  });
  return withTransaction((db) => {
    setMetaJsonInTx(db, 'auth_user', null);
    setMetaJsonInTx(db, 'auth_session', null);
    return { cleared: true };
  });
}

function cacheServerOrdersInTx(db, orders = [], explicitRestaurantId = null) {
  if (!Array.isArray(orders) || orders.length === 0) return { cachedOrders: 0 };
  const now = new Date().toISOString();

  const upsertOrder = db.prepare(`
    INSERT INTO orders (
      id, restaurant_id, order_number, table_id, table_number, customer_id,
      customer_name, customer_phone, order_source, order_type, status,
      payment_status, payment_method, subtotal, discount_type, discount_value,
      discount_amount, tax_amount, total_amount, kitchen_slip_generated,
      generated_at, notes, payload, sync_status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SYNCED', ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      order_number = excluded.order_number,
      table_id = excluded.table_id,
      table_number = excluded.table_number,
      customer_name = excluded.customer_name,
      customer_phone = excluded.customer_phone,
      order_source = excluded.order_source,
      order_type = excluded.order_type,
      status = excluded.status,
      payment_status = excluded.payment_status,
      payment_method = excluded.payment_method,
      subtotal = excluded.subtotal,
      discount_type = excluded.discount_type,
      discount_value = excluded.discount_value,
      discount_amount = excluded.discount_amount,
      tax_amount = excluded.tax_amount,
      total_amount = excluded.total_amount,
      kitchen_slip_generated = excluded.kitchen_slip_generated,
      generated_at = excluded.generated_at,
      notes = excluded.notes,
      payload = excluded.payload,
      sync_status = 'SYNCED',
      created_at = excluded.created_at,
      updated_at = excluded.updated_at
  `);

  const deleteItemsStmt = db.prepare('DELETE FROM order_items WHERE order_id = ?');
  const insertItemStmt = db.prepare(`
    INSERT INTO order_items (
      id, order_id, menu_item_id, item_name, quantity, original_price,
      selling_price, special_instructions, food_type, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let cachedOrders = 0;
  for (const o of orders) {
    const serverId = String(o._id || o.id || '');
    if (!serverId) continue;

    // Preserve unsynced local order edits/records if mapped to this serverId
    const mapped = db
      .prepare('SELECT local_id FROM id_mappings WHERE server_id = ? LIMIT 1')
      .get(serverId);
    const localRow = mapped?.local_id
      ? db.prepare('SELECT id, sync_status FROM orders WHERE id = ? LIMIT 1').get(String(mapped.local_id))
      : db.prepare('SELECT id, sync_status FROM orders WHERE id = ? LIMIT 1').get(serverId);
    if (localRow && String(localRow.sync_status || '').toUpperCase() === 'PENDING') {
      continue;
    }

    const rId = String(o.restaurantId?._id || o.restaurantId || explicitRestaurantId || 'default');
    const createdAt = o.createdAt ? new Date(o.createdAt).toISOString() : now;
    const updatedAt = o.updatedAt ? new Date(o.updatedAt).toISOString() : createdAt;
    const targetId = localRow?.id || serverId;
    const tableIdRaw = o.tableId?._id || o.tableId || null;

    upsertOrder.run(
      targetId,
      rId,
      String(o.orderNumber || targetId.slice(-6)),
      tableIdRaw ? String(tableIdRaw) : null,
      o.tableNumber !== undefined && o.tableNumber !== null ? Number(o.tableNumber) : null,
      o.customerId ? String(o.customerId) : null,
      String(o.customerName || 'Guest'),
      String(o.customerPhone || ''),
      String(o.orderSource || 'QR'),
      String(o.orderType || 'DINE_IN'),
      String(o.status || 'placed'),
      String(o.paymentStatus || 'pending'),
      String(o.paymentMethod || 'none'),
      Number(o.subtotal || 0),
      String(o.billDiscount?.type || 'none'),
      Number(o.billDiscount?.value || 0),
      Number(o.discount || o.discountAmount || o.billDiscount?.amount || 0),
      Number(o.tax || o.taxAmount || 0),
      Number(o.grandTotal ?? o.totalAmount ?? 0),
      o.kitchenSlipGenerated ? 1 : 0,
      o.generatedAt || null,
      String(o.notes || ''),
      JSON.stringify(o),
      createdAt,
      updatedAt
    );

    deleteItemsStmt.run(targetId);
    const items = Array.isArray(o.items) ? o.items : [];
    for (const item of items) {
      const mId = item.menuItemId || item.itemId || null;
      insertItemStmt.run(
        crypto.randomUUID(),
        targetId,
        mId ? String(mId) : null,
        String(item.itemName || item.name || 'Item'),
        Math.max(1, parseInt(item.quantity, 10) || 1),
        Number(item.originalPrice ?? item.price ?? item.sellingPrice ?? 0),
        Number(item.sellingPrice ?? item.price ?? item.originalPrice ?? 0),
        String(item.specialInstructions || ''),
        String(item.foodType || 'veg'),
        createdAt
      );
    }
    cachedOrders += 1;
  }

  return { cachedOrders };
}

function cacheServerOrders({ restaurantId = null, orders = [] } = {}) {
  return withTransaction((db) => cacheServerOrdersInTx(db, orders, restaurantId));
}

function isOrderPaid(o) {
  const ps = String(o.paymentStatus || '').toLowerCase();
  return ps === 'paid' || ps === 'paid_online' || ps === 'paid_cash';
}

function loadScopedOrderDocs(db, restaurantId = null) {
  const rows = restaurantId
    ? db
        .prepare('SELECT * FROM orders WHERE restaurant_id = ? ORDER BY created_at DESC')
        .all(String(restaurantId))
        .map(normalizeRow)
    : [];
  const finalRows =
    rows.length > 0
      ? rows
      : db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all().map(normalizeRow);
  return finalRows.map((row) => hydrateOfflineOrderRow(db, row));
}

function getAnalyticsDateBoundaries(period = '7days', startDateStr = '', endDateStr = '') {
  const now = new Date();
  let currentStart = new Date();
  let currentEnd = new Date(now);
  let prevStart = new Date();
  let prevEnd = new Date();

  switch (period) {
    case 'today': {
      currentStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      currentEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      prevStart = new Date(currentStart.getTime() - 24 * 60 * 60 * 1000);
      prevEnd = new Date(currentStart.getTime() - 1);
      break;
    }
    case 'yesterday': {
      currentStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 0, 0, 0, 0);
      currentEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 23, 59, 59, 999);
      prevStart = new Date(currentStart.getTime() - 24 * 60 * 60 * 1000);
      prevEnd = new Date(currentStart.getTime() - 1);
      break;
    }
    case '30days': {
      currentStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      currentStart.setHours(0, 0, 0, 0);
      prevStart = new Date(currentStart.getTime() - 30 * 24 * 60 * 60 * 1000);
      prevEnd = new Date(currentStart.getTime() - 1);
      break;
    }
    case 'this_month': {
      currentStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      currentEnd = new Date(now);
      prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
      prevEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      break;
    }
    case 'last_month': {
      currentStart = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
      currentEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      prevStart = new Date(now.getFullYear(), now.getMonth() - 2, 1, 0, 0, 0, 0);
      prevEnd = new Date(now.getFullYear(), now.getMonth() - 1, 0, 23, 59, 59, 999);
      break;
    }
    case 'custom': {
      if (startDateStr && endDateStr) {
        currentStart = new Date(startDateStr);
        currentEnd = new Date(endDateStr);
        if (isNaN(currentStart.getTime())) currentStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        if (isNaN(currentEnd.getTime())) currentEnd = new Date(now);
        currentStart.setHours(0, 0, 0, 0);
        currentEnd.setHours(23, 59, 59, 999);
        const duration = currentEnd.getTime() - currentStart.getTime();
        prevStart = new Date(currentStart.getTime() - duration);
        prevEnd = new Date(currentStart.getTime() - 1);
      } else {
        currentStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        currentStart.setHours(0, 0, 0, 0);
        prevStart = new Date(currentStart.getTime() - 7 * 24 * 60 * 60 * 1000);
        prevEnd = new Date(currentStart.getTime() - 1);
      }
      break;
    }
    case '7days':
    default: {
      currentStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      currentStart.setHours(0, 0, 0, 0);
      prevStart = new Date(currentStart.getTime() - 7 * 24 * 60 * 60 * 1000);
      prevEnd = new Date(currentStart.getTime() - 1);
      break;
    }
  }
  return { currentStart, currentEnd, prevStart, prevEnd };
}

function computeProfitMetricsFromOrders(completedOrders = [], menuRows = []) {
  const menuCostById = new Map();
  const menuCostByName = new Map();
  for (const m of menuRows || []) {
    const cost = Math.max(0, Number(m.cost_price ?? m.costPrice ?? 0));
    if (m.id) menuCostById.set(String(m.id), cost);
    if (m.item_name) menuCostByName.set(String(m.item_name).trim().toLowerCase(), cost);
  }

  let totalRevenue = 0;
  let totalCost = 0;
  const itemStats = new Map();

  for (const order of completedOrders) {
    const items = Array.isArray(order.items) ? order.items : [];
    let itemsSellingTotal = 0;
    let itemLevelDiscounts = 0;

    for (const it of items) {
      const qty = Math.max(1, parseInt(it.quantity, 10) || 1);
      const orig = Number(it.originalPrice ?? it.price ?? it.sellingPrice ?? 0);
      const sell = Number(it.sellingPrice ?? it.price ?? orig ?? 0);
      itemsSellingTotal += sell * qty;
      itemLevelDiscounts += Math.max(0, (orig - sell) * qty);
    }

    const explicitBillDisc = Number(order.billDiscount?.amount);
    const billDiscountAmt =
      Number.isFinite(explicitBillDisc) && explicitBillDisc > 0
        ? explicitBillDisc
        : Math.max(0, Number(order.discountAmount ?? order.discount ?? 0) - itemLevelDiscounts);

    for (const it of items) {
      const qty = Math.max(1, parseInt(it.quantity, 10) || 1);
      const sell = Number(it.sellingPrice ?? it.price ?? it.originalPrice ?? 0);
      const lineSelling = sell * qty;
      const lineRevenue =
        billDiscountAmt > 0 && itemsSellingTotal > 0
          ? Math.max(0, lineSelling - (lineSelling / itemsSellingTotal) * billDiscountAmt)
          : lineSelling;

      const idKey = String(it.menuItemId || it.itemId || '');
      const nameRaw = String(it.itemName || it.name || 'Dish').trim();
      const nameKey = nameRaw.toLowerCase();
      const unitCost = menuCostById.has(idKey)
        ? menuCostById.get(idKey)
        : menuCostByName.get(nameKey) ?? 0;
      const lineCost = unitCost * qty;

      totalRevenue += lineRevenue;
      totalCost += lineCost;

      const groupKey = idKey || nameKey;
      const prev = itemStats.get(groupKey) || {
        name: nameRaw,
        foodType: it.foodType || 'veg',
        quantitySold: 0,
        revenue: 0,
        cost: 0,
      };
      prev.quantitySold += qty;
      prev.revenue += lineRevenue;
      prev.cost += lineCost;
      itemStats.set(groupKey, prev);
    }
  }

  const roundedRevenue = Math.round(totalRevenue * 100) / 100;
  const roundedCost = Math.round(totalCost * 100) / 100;
  const roundedProfit = Math.round((roundedRevenue - roundedCost) * 100) / 100;
  const profitMargin =
    roundedRevenue > 0 ? Number(((roundedProfit / roundedRevenue) * 100).toFixed(1)) : 0;

  const itemBreakdown = Array.from(itemStats.values()).map((it) => {
    const rev = Math.round(it.revenue * 100) / 100;
    const cost = Math.round(it.cost * 100) / 100;
    const profit = Math.round((rev - cost) * 100) / 100;
    const margin = rev > 0 ? Number(((profit / rev) * 100).toFixed(1)) : 0;
    return {
      name: it.name,
      foodType: it.foodType,
      quantitySold: it.quantitySold,
      revenue: rev,
      cost,
      profit,
      margin,
    };
  });

  return {
    totalRevenue: roundedRevenue,
    totalCost: roundedCost,
    totalProfit: roundedProfit,
    profitMargin,
    topProfitableItems: itemBreakdown
      .slice()
      .sort((a, b) => b.profit - a.profit || b.revenue - a.revenue)
      .slice(0, 10)
      .map((it, idx) => ({ rank: idx + 1, ...it })),
    lowProfitItems: itemBreakdown
      .slice()
      .sort((a, b) => a.margin - b.margin || a.profit - b.profit)
      .slice(0, 10)
      .map((it, idx) => ({ rank: idx + 1, ...it })),
  };
}

function getOfflineDashboard({ restaurantId = null } = {}) {
  console.info('[DesktopDebug] SQLite Query: getOfflineDashboard', { restaurantId });
  const db = getDb();
  const restDoc = getMetaJson('restaurant_profile') || {};
  const authUser = getMetaJson('auth_user') || getMetaJson('auth_session')?.user || {};
  const targetRestId = restaurantId || restDoc?._id || null;

  const orders = loadScopedOrderDocs(db, targetRestId).filter((o) => !o.isDeleted);
  const menuBundle = getCachedMenu({ restaurantId: targetRestId });
  const tableData = getOfflineTables({ restaurantId: targetRestId });

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const endOfYesterday = startOfToday - 1;

  let todayOrders = 0;
  let completedOrders = 0;
  let pendingOrders = 0;
  let todayRevenue = 0;
  let yesterdayOrders = 0;
  let yesterdayRevenue = 0;
  let activeOrders = 0;
  let served = 0;
  let pendingCash = 0;

  const hourlyCounts = new Map();
  const popularMap = new Map();
  const prepDiffs = [];

  for (const o of orders) {
    const ts = new Date(o.createdAt).getTime();
    const st = String(o.status || '').toLowerCase();
    const ps = String(o.paymentStatus || '').toLowerCase();
    const pm = String(o.paymentMethod || '').toLowerCase();
    const grand = Number(o.grandTotal ?? o.totalAmount ?? 0);

    if (st === 'placed' || st === 'accepted') activeOrders += 1;
    if (st === 'served') served += 1;
    if (pm === 'cash' && ps === 'pending') pendingCash += 1;

    if (!isNaN(ts) && ts >= startOfToday && ts <= endOfToday) {
      todayOrders += 1;
      if (st === 'completed') completedOrders += 1;
      if (st === 'placed' || st === 'accepted') pendingOrders += 1;
      if (isOrderPaid(o)) todayRevenue += grand;

      const hr = new Date(ts).getHours();
      hourlyCounts.set(hr, (hourlyCounts.get(hr) || 0) + 1);

      if ((st === 'served' || st === 'completed') && Array.isArray(o.statusHistory)) {
        const acc = o.statusHistory.find((h) => h.status === 'accepted');
        const srv = o.statusHistory.find((h) => h.status === 'served' || h.status === 'completed');
        if (acc?.timestamp && srv?.timestamp) {
          const mins = Math.round((new Date(srv.timestamp).getTime() - new Date(acc.timestamp).getTime()) / 60000);
          if (mins > 0 && mins < 180) prepDiffs.push(mins);
        }
      }
    } else if (!isNaN(ts) && ts >= startOfYesterday && ts <= endOfYesterday) {
      yesterdayOrders += 1;
      if (isOrderPaid(o)) yesterdayRevenue += grand;
    }

    for (const it of Array.isArray(o.items) ? o.items : []) {
      const k = String(it.menuItemId || it.itemId || it.itemName || 'dish');
      const qty = Math.max(1, parseInt(it.quantity, 10) || 1);
      const rev = Number(it.sellingPrice ?? it.price ?? 0) * qty;
      const cur = popularMap.get(k) || {
        _id: k,
        name: it.itemName || it.name || 'Menu Dish',
        quantitySold: 0,
        revenue: 0,
        image: it.image || '',
        foodType: it.foodType || 'veg',
      };
      cur.quantitySold += qty;
      cur.revenue += rev;
      popularMap.set(k, cur);
    }
  }

  const completionRate = todayOrders > 0 ? Math.round((completedOrders / todayOrders) * 100) : 0;
  const ordersChange =
    yesterdayOrders === 0
      ? todayOrders > 0
        ? '+100% from yesterday'
        : '0% from yesterday'
      : `${Math.round(((todayOrders - yesterdayOrders) / yesterdayOrders) * 100) >= 0 ? '+' : ''}${Math.round(((todayOrders - yesterdayOrders) / yesterdayOrders) * 100)}% from yesterday`;
  const revenueChange =
    yesterdayRevenue === 0
      ? todayRevenue > 0
        ? '+100% vs yesterday'
        : '0% vs yesterday'
      : `${Math.round(((todayRevenue - yesterdayRevenue) / yesterdayRevenue) * 100) >= 0 ? '+' : ''}${Math.round(((todayRevenue - yesterdayRevenue) / yesterdayRevenue) * 100)}% vs yesterday`;

  const avgPreparationTime =
    prepDiffs.length > 0 ? Math.round(prepDiffs.reduce((a, b) => a + b, 0) / prepDiffs.length) : 0;

  const itemsList = menuBundle?.items || [];
  const categoriesList = menuBundle?.categories || [];
  const popularCount = itemsList.filter((i) => i.popular).length;
  const outOfStockCount = itemsList.filter((i) => i.availability === 'out_of_stock').length;

  const recentOrders = orders.slice(0, 10).map((o) => ({
    id: `#${o.orderNumber || String(o._id || o.id).slice(-6)}`,
    rawId: o._id || o.id,
    orderNumber: o.orderNumber,
    table: o.tableNumber
      ? `Table ${Number(o.tableNumber) < 10 ? '0' + o.tableNumber : o.tableNumber}`
      : o.orderType || 'Walk-in',
    items:
      (o.items || []).map((i) => `${i.quantity}x ${i.itemName || i.name || 'Item'}`).join(', ') ||
      'No items listed',
    total: Number(o.grandTotal ?? o.totalAmount ?? 0),
    status: o.status,
    paymentStatus: o.paymentStatus,
    paymentMethod: o.paymentMethod,
    guest: o.customerName || 'Guest',
    time: o.createdAt,
    createdAt: o.createdAt,
  }));

  const popularItems = Array.from(popularMap.values())
    .sort((a, b) => b.quantitySold - a.quantitySold)
    .slice(0, 5);

  const hoursToDisplay = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
  const maxHourly = Math.max(...hoursToDisplay.map((h) => hourlyCounts.get(h) || 0), 1);
  const hourlyTraffic = hoursToDisplay.map((hour) => {
    const count = hourlyCounts.get(hour) || 0;
    return {
      hour: `${hour}h`,
      count,
      heightPercent: count === 0 ? 8 : Math.round((count / maxHourly) * 90) + 10,
    };
  });

  const bankStatus = restDoc?.bankDetails?.status || 'draft';
  const profileFields = [
    Boolean(restDoc?.restaurantName?.trim()),
    Boolean(restDoc?.logo?.url?.trim()),
    Boolean(restDoc?.coverImage?.url?.trim()),
    Boolean(restDoc?.description?.trim()),
    Boolean(restDoc?.ownerPhone?.trim()),
    Boolean((authUser?.email || restDoc?.ownerEmail || '').trim()),
    Boolean(restDoc?.address?.street?.trim() && restDoc?.address?.city?.trim()),
    Boolean(restDoc?.timing?.openingTime?.trim() && restDoc?.timing?.closingTime?.trim()),
    categoriesList.length > 0 || Boolean(restDoc?.cuisine?.trim()),
    Boolean(restDoc?.bankDetails?.accountNumber?.trim()),
    Boolean(restDoc?.taxInfo?.gstNumber?.trim()),
    Boolean(restDoc?.taxInfo?.fssaiNumber?.trim()),
  ];
  const completedFields = profileFields.filter(Boolean).length;

  return {
    success: true,
    isOffline: true,
    data: {
      overview: {
        todayOrders,
        pendingOrders,
        completedOrders,
        todayRevenue: Math.round(todayRevenue),
        completionRate,
        growth: { ordersChange, revenueChange },
      },
      kitchen: { activeOrders, served, pendingCash, avgPreparationTime },
      menu: {
        totalItems: itemsList.length,
        categoriesCount: categoriesList.length,
        popularCount,
        outOfStockCount,
      },
      tables: {
        total: tableData?.stats?.total || 0,
        available: tableData?.stats?.available || 0,
        occupied: tableData?.stats?.occupied || 0,
        qrGenerated: tableData?.stats?.qrGenerated || 0,
      },
      profile: {
        percentage: Math.round((completedFields / profileFields.length) * 100),
        completedFields,
        totalFields: profileFields.length,
        missing: [],
      },
      settlement: {
        status: bankStatus,
        bankVerified: bankStatus === 'approved',
        kycStatus: bankStatus,
        bankName: restDoc?.bankDetails?.bankName || '',
        accountNumberMasked: restDoc?.bankDetails?.accountNumber
          ? `•••• ${restDoc.bankDetails.accountNumber.slice(-4)}`
          : '',
      },
      growth: {
        todayOrders,
        yesterdayOrders,
        ordersChangeStr: ordersChange,
        todayRevenue: Math.round(todayRevenue),
        yesterdayRevenue: Math.round(yesterdayRevenue),
        revenueChangeStr: revenueChange,
      },
      popularItems,
      recentOrders,
      hourlyTraffic,
      restaurant: {
        _id: restDoc?._id || targetRestId,
        restaurantName: restDoc?.restaurantName || 'Restaurant',
        paymentEnabled: restDoc?.paymentEnabled === true,
        qrEnabled: restDoc?.qrEnabled !== false,
        verificationStatus: restDoc?.verificationStatus || 'pending',
      },
    },
  };
}

function getOfflineAnalytics({ restaurantId = null, period = '7days', startDate = '', endDate = '' } = {}) {
  console.info('[DesktopDebug] SQLite Query: getOfflineAnalytics', { restaurantId, period });
  const db = getDb();
  const restDoc = getMetaJson('restaurant_profile') || {};
  const targetRestId = restaurantId || restDoc?._id || null;

  const orders = loadScopedOrderDocs(db, targetRestId).filter((o) => !o.isDeleted);
  const tableData = getOfflineTables({ restaurantId: targetRestId });

  const menuRows = targetRestId
    ? queryAll('menu_items', { restaurant_id: String(targetRestId) })
    : queryAll('menu_items');
  const categoryRows = targetRestId
    ? queryAll('categories', { restaurant_id: String(targetRestId) })
    : queryAll('categories');

  const menuCatById = new Map();
  const catNameById = new Map();
  for (const c of categoryRows) {
    catNameById.set(String(c.id), c.category_name);
  }
  for (const m of menuRows) {
    menuCatById.set(String(m.id), catNameById.get(String(m.category_id)) || 'Specialties');
  }

  const { currentStart, currentEnd, prevStart, prevEnd } = getAnalyticsDateBoundaries(period, startDate, endDate);
  const curStartMs = currentStart.getTime();
  const curEndMs = currentEnd.getTime();
  const prevStartMs = prevStart.getTime();
  const prevEndMs = prevEnd.getTime();

  const now = new Date();
  const startOfTodayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
  const endOfTodayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();
  const startOfWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  startOfWeek.setHours(0, 0, 0, 0);
  const startOfWeekMs = startOfWeek.getTime();
  const startOfMonthMs = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).getTime();

  let totalRevenue = 0;
  let totalOrders = 0;
  let completedOrders = 0;
  let pendingOrders = 0;
  let totalTax = 0;
  let prevRevenue = 0;
  let prevOrders = 0;
  let todayRevenue = 0;
  let todayOrders = 0;

  const customerSet = new Set();
  const trendMap = new Map();
  const mealTimeMap = { Breakfast: 0, Lunch: 0, Dinner: 0, Night: 0 };
  const topItemsMap = new Map();
  const categoryMap = new Map();
  const peakHoursMap = new Map();
  const customersMap = new Map();
  const paymentMap = new Map();
  const orderTypeMap = new Map();
  const tablePerfMap = new Map();
  let totalDiscounts = 0;
  let discountedOrders = 0;

  const periodCompleted = [];
  const dailyCompleted = [];
  const weeklyCompleted = [];
  const monthlyCompleted = [];

  for (const o of orders) {
    const ts = new Date(o.createdAt).getTime();
    if (isNaN(ts)) continue;
    const st = String(o.status || '').toLowerCase();
    const grand = Number(o.grandTotal ?? o.totalAmount ?? 0);
    const isCompleted = st === 'completed';

    if (isCompleted) {
      if (ts >= curStartMs && ts <= curEndMs) periodCompleted.push(o);
      if (ts >= startOfTodayMs && ts <= endOfTodayMs) dailyCompleted.push(o);
      if (ts >= startOfWeekMs && ts <= endOfTodayMs) weeklyCompleted.push(o);
      if (ts >= startOfMonthMs && ts <= endOfTodayMs) monthlyCompleted.push(o);
    }

    if (ts >= startOfTodayMs && ts <= endOfTodayMs) {
      todayOrders += 1;
      if (isCompleted) todayRevenue += grand;
    }

    if (ts >= prevStartMs && ts <= prevEndMs) {
      prevOrders += 1;
      if (isCompleted) prevRevenue += grand;
    }

    if (ts < curStartMs || ts > curEndMs) continue;

    totalOrders += 1;
    if (isCompleted) {
      completedOrders += 1;
      totalRevenue += grand;
    } else if (['placed', 'accepted', 'preparing', 'served'].includes(st)) {
      pendingOrders += 1;
    }
    totalTax += Number(o.taxAmount ?? o.tax ?? 0);

    const custKey = o.customerPhone || (o.customerName && o.customerName !== 'Guest' ? o.customerName : o.guestId || o.id);
    customerSet.add(String(custKey));

    const dObj = new Date(ts);
    const hr = dObj.getHours();
    const tKey = period === 'today' || period === 'yesterday' ? hr : dObj.toISOString().slice(0, 10);
    const tCur = trendMap.get(tKey) || { orders: 0, revenue: 0 };
    tCur.orders += 1;
    if (isCompleted) tCur.revenue += grand;
    trendMap.set(tKey, tCur);

    if (hr >= 6 && hr < 11) mealTimeMap.Breakfast += 1;
    else if (hr >= 11 && hr < 16) mealTimeMap.Lunch += 1;
    else if (hr >= 16 && hr < 22) mealTimeMap.Dinner += 1;
    else mealTimeMap.Night += 1;

    const pk = peakHoursMap.get(hr) || { orders: 0, revenue: 0 };
    pk.orders += 1;
    if (isOrderPaid(o)) pk.revenue += grand;
    peakHoursMap.set(hr, pk);

    const cRec = customersMap.get(String(custKey)) || {
      customer: o.customerName || 'Guest',
      phone: o.customerPhone || '',
      orders: 0,
      spent: 0,
    };
    cRec.orders += 1;
    cRec.spent += grand;
    customersMap.set(String(custKey), cRec);

    const pm = String(o.paymentMethod || '').toLowerCase();
    const ps = String(o.paymentStatus || '').toLowerCase();
    const payKey = ['cash', 'online', 'upi', 'card'].includes(pm)
      ? pm
      : ps === 'paid_online'
      ? 'online'
      : ps === 'paid_cash'
      ? 'cash'
      : 'other';
    const pCur = paymentMap.get(payKey) || { method: payKey.toUpperCase(), count: 0, revenue: 0 };
    pCur.count += 1;
    pCur.revenue += grand;
    paymentMap.set(payKey, pCur);

    const otKey = String(o.orderType || 'DINE_IN').toUpperCase();
    const otCur = orderTypeMap.get(otKey) || { type: otKey, count: 0, revenue: 0 };
    otCur.count += 1;
    otCur.revenue += grand;
    orderTypeMap.set(otKey, otCur);

    const discAmt = Number(o.discountAmount ?? o.discount ?? 0);
    if (discAmt > 0) {
      totalDiscounts += discAmt;
      discountedOrders += 1;
    }

    if (o.tableNumber !== null && o.tableNumber !== undefined) {
      const tbCur = tablePerfMap.get(o.tableNumber) || {
        tableNumber: o.tableNumber,
        orders: 0,
        revenue: 0,
      };
      tbCur.orders += 1;
      tbCur.revenue += grand;
      tablePerfMap.set(o.tableNumber, tbCur);
    }

    for (const it of Array.isArray(o.items) ? o.items : []) {
      const qty = Math.max(1, parseInt(it.quantity, 10) || 1);
      const rev = Number(it.sellingPrice ?? it.price ?? 0) * qty;
      const itemName = it.itemName || it.name || 'Dish';

      if (isCompleted) {
        const ti = topItemsMap.get(itemName) || {
          name: itemName,
          orders: 0,
          revenue: 0,
          foodType: it.foodType || 'veg',
        };
        ti.orders += qty;
        ti.revenue += rev;
        topItemsMap.set(itemName, ti);
      }

      const catName = menuCatById.get(String(it.menuItemId || it.itemId || '')) || 'Specialties';
      const catCur = categoryMap.get(catName) || { category: catName, orders: 0, revenue: 0 };
      catCur.orders += qty;
      catCur.revenue += rev;
      categoryMap.set(catName, catCur);
    }
  }

  const roundedTotalRev = Math.round(totalRevenue);
  const averageOrderValue =
    completedOrders > 0
      ? Math.round(roundedTotalRev / completedOrders)
      : totalOrders > 0
      ? Math.round(roundedTotalRev / totalOrders)
      : 0;
  const revenueGrowth =
    prevRevenue > 0 ? Math.round(((roundedTotalRev - prevRevenue) / prevRevenue) * 100) : roundedTotalRev > 0 ? 100 : 0;
  const ordersGrowth =
    prevOrders > 0 ? Math.round(((totalOrders - prevOrders) / prevOrders) * 100) : totalOrders > 0 ? 100 : 0;

  const profitAnalytics = computeProfitMetricsFromOrders(periodCompleted, menuRows);
  const dailyProfit = computeProfitMetricsFromOrders(dailyCompleted, menuRows);
  const weeklyProfit = computeProfitMetricsFromOrders(weeklyCompleted, menuRows);
  const monthlyProfit = computeProfitMetricsFromOrders(monthlyCompleted, menuRows);

  const salesTrend = Array.from(trendMap.entries())
    .sort((a, b) => (typeof a[0] === 'number' ? a[0] - b[0] : String(a[0]).localeCompare(String(b[0]))))
    .map(([key, val]) => {
      let label = String(key);
      if (period === 'today' || period === 'yesterday') {
        const hr = Number(key);
        label = `${hr % 12 === 0 ? 12 : hr % 12} ${hr >= 12 ? 'PM' : 'AM'}`;
      } else {
        const d = new Date(key);
        if (!isNaN(d.getTime())) label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      }
      return { label, date: key, revenue: Math.round(val.revenue), orders: val.orders };
    });

  const peakHours = [];
  for (let h = 8; h <= 23; h++) {
    const label = `${h % 12 === 0 ? 12 : h % 12} ${h >= 12 ? 'PM' : 'AM'}`;
    const p = peakHoursMap.get(h) || { orders: 0, revenue: 0 };
    peakHours.push({ hour: h, label, orders: p.orders, revenue: Math.round(p.revenue) });
  }

  const topItems = Array.from(topItemsMap.values())
    .sort((a, b) => b.revenue - a.revenue || b.orders - a.orders)
    .slice(0, 10)
    .map((it, idx) => ({ rank: idx + 1, ...it, revenue: Math.round(it.revenue) }));

  const totalTablesCount = tableData?.stats?.total || 0;
  const availableTablesCount = tableData?.stats?.available || 0;
  const occupiedTablesCount = tableData?.stats?.occupied || 0;

  let healthScore = 80;
  if (totalOrders > 0) {
    const compScore = Math.min(30, Math.round((completedOrders / totalOrders) * 30));
    const volScore = Math.min(25, Math.round((Math.min(totalOrders, 50) / 50) * 25));
    const revScore = revenueGrowth >= 0 ? 25 : Math.max(10, 25 + Math.round(revenueGrowth / 4));
    const tblScore = totalTablesCount > 0 ? Math.min(20, Math.round((occupiedTablesCount / totalTablesCount) * 20) + 10) : 15;
    healthScore = Math.min(100, Math.max(45, compScore + volScore + revScore + tblScore));
  }

  const labelMap = {
    today: 'Today',
    yesterday: 'Yesterday',
    '30days': 'Last 30 Days',
    this_month: 'This Month',
    last_month: 'Last Month',
    custom: 'Custom',
    '7days': 'Last 7 Days',
  };

  return {
    success: true,
    isOffline: true,
    data: {
      restaurantName: restDoc?.restaurantName || 'Your Restaurant',
      dateRange: {
        period,
        start: currentStart.toISOString(),
        end: currentEnd.toISOString(),
        label: labelMap[period] || 'Last 7 Days',
      },
      totalRevenue: roundedTotalRev,
      revenueGrowth,
      totalOrders,
      ordersGrowth,
      averageOrderValue,
      customersServed: customerSet.size,
      activeTables: occupiedTablesCount,
      occupiedTables: occupiedTablesCount,
      availableTables: availableTablesCount,
      totalTables: totalTablesCount,
      todayRevenue: Math.round(todayRevenue),
      todayOrders,
      pendingOrders,
      completedOrders,
      profitSummary: {
        totalRevenue: profitAnalytics.totalRevenue,
        totalCost: profitAnalytics.totalCost,
        totalProfit: profitAnalytics.totalProfit,
        profitMargin: profitAnalytics.profitMargin,
      },
      profitReports: {
        daily: {
          revenue: dailyProfit.totalRevenue,
          cost: dailyProfit.totalCost,
          profit: dailyProfit.totalProfit,
          margin: dailyProfit.profitMargin,
          orders: dailyCompleted.length,
        },
        weekly: {
          revenue: weeklyProfit.totalRevenue,
          cost: weeklyProfit.totalCost,
          profit: weeklyProfit.totalProfit,
          margin: weeklyProfit.profitMargin,
          orders: weeklyCompleted.length,
        },
        monthly: {
          revenue: monthlyProfit.totalRevenue,
          cost: monthlyProfit.totalCost,
          profit: monthlyProfit.totalProfit,
          margin: monthlyProfit.profitMargin,
          orders: monthlyCompleted.length,
        },
        topProfitableItems: profitAnalytics.topProfitableItems,
        lowProfitItems: profitAnalytics.lowProfitItems,
      },
      salesTrend,
      mealTimeTrends: mealTimeMap,
      topItems,
      categoryPerformance: Array.from(categoryMap.values())
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 8)
        .map((c) => ({ ...c, revenue: Math.round(c.revenue) })),
      peakHours,
      topCustomers: Array.from(customersMap.values())
        .sort((a, b) => b.spent - a.spent || b.orders - a.orders)
        .slice(0, 10)
        .map((c) => ({
          customer: c.customer !== 'Guest' ? c.customer : c.phone ? `Customer (${c.phone.slice(-4)})` : 'Walk-in Guest',
          phone: c.phone,
          orders: c.orders,
          spent: Math.round(c.spent),
          averageBill: c.orders > 0 ? Math.round(c.spent / c.orders) : 0,
          loyaltyPoints: Math.floor(c.spent / 50),
        })),
      paymentBreakdown: Array.from(paymentMap.values())
        .sort((a, b) => b.count - a.count)
        .map((p) => ({ ...p, revenue: Math.round(p.revenue) })),
      orderTypeBreakdown: Array.from(orderTypeMap.values()).map((ot) => ({
        ...ot,
        revenue: Math.round(ot.revenue),
      })),
      discountAnalysis: {
        totalDiscounts: Math.round(totalDiscounts),
        discountedOrders,
        avgDiscount: discountedOrders > 0 ? Math.round(totalDiscounts / discountedOrders) : 0,
        mostDiscountedItem: topItems[0]?.name || 'None',
        revenueLost: Math.round(totalDiscounts),
      },
      tablePerformance: Array.from(tablePerfMap.values())
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 12)
        .map((t) => ({
          tableNumber: t.tableNumber,
          orders: t.orders,
          revenue: Math.round(t.revenue),
          averageBill: t.orders > 0 ? Math.round(t.revenue / t.orders) : 0,
          occupancyMinutes: t.orders * 20,
        })),
      dailySummary: {
        revenue: Math.round(todayRevenue),
        orders: todayOrders,
        customers: todayOrders > 0 ? Math.max(1, Math.round(todayOrders * 0.9)) : 0,
        avgBill: todayOrders > 0 ? Math.round(todayRevenue / todayOrders) : 0,
      },
      weeklySummary: {
        revenue: roundedTotalRev,
        orders: totalOrders,
        growth: revenueGrowth,
      },
      monthlySummary: {
        revenue: roundedTotalRev,
        orders: totalOrders,
        netEarnings: Math.round(roundedTotalRev * 0.95),
        taxes: Math.round(totalTax || roundedTotalRev * 0.05),
      },
      healthScore,
      recentOrders: orders.slice(0, 10).map((o) => ({
        orderId: `#${o.orderNumber || String(o._id || o.id).slice(-6)}`,
        rawId: o._id || o.id,
        tableNumber: o.tableNumber,
        amount: Math.round(o.grandTotal ?? o.totalAmount ?? 0),
        status: o.status,
        paymentStatus: o.paymentStatus,
        paymentMethod: o.paymentMethod || 'cash',
        customerName: o.customerName || 'Guest',
        time: o.createdAt,
      })),
    },
  };
}

function updateSyncItem(uuid, patch = {}) {
  return updateRecord(
    'pending_sync_queue',
    uuid,
    { ...patch, updated_at: new Date().toISOString() },
    'uuid'
  );
}

function closeDatabase() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
    activeDbPath = null;
  }
}

module.exports = {
  initDatabase,
  getStatus,
  queryAll,
  queryGet,
  insertRecord,
  updateRecord,
  deleteRecord,
  enqueueSync,
  listSyncQueue,
  listSyncableQueue,
  archiveSyncItem,
  saveIdMapping,
  getIdMapping,
  getAllIdMappings,
  updateSyncItem,
  cacheMenu,
  getCachedMenu,
  createOfflineOrder,
  getOfflineLiveOrders,
  getOfflineHistoricalOrders,
  updateOfflineOrderStatus,
  completeOfflineOrderPayment,
  getOfflineReceipt,
  generateOfflineKitchenSlip,
  getOfflineTables,
  updateOfflineTableStatus,
  getCachedImage,
  upsertCachedImage,
  getAllCachedImagesMap,
  getBootstrapState,
  saveBootstrapBundle,
  saveAuthSession,
  getAuthSession,
  clearAuthSessionCache,
  cacheServerOrders,
  getOfflineDashboard,
  getOfflineAnalytics,
  closeDatabase,
};
