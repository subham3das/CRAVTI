import { Server } from 'socket.io';
import env from './env.js';

let ioInstance = null;

/**
 * Safely extract a string ID from an ObjectId, string, or populated Mongoose document.
 * Prevents room names like "restaurant:[object Object]".
 */
const toIdString = (value) => {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'object') {
    // Handle Mongoose/BSON ObjectId FIRST (ObjectId.id is a raw 12-byte Buffer!)
    if (typeof value.toHexString === 'function') return value.toHexString();
    const nested = value._id ?? value.restaurantId ?? value.orderId ?? value.tableId;
    if (nested && nested !== value) return toIdString(nested);
    if (typeof value.id === 'string') return value.id.trim();
    if (typeof value.toString === 'function') {
      const str = value.toString();
      return str === '[object Object]' ? '' : str.trim();
    }
    return '';
  }
  return String(value).trim();
};

const isOriginAllowed = (origin) => {
  if (!origin) return true;
  // Allow all localhost and 127.0.0.1 ports (Web + Electron loopback)
  if (/^http:\/\/(localhost|127\.0\.0\.1):[0-9]+$/.test(origin)) {
    return true;
  }
  // Allow ALL Craviti Vercel production & preview domains (*.vercel.app)
  if (/^https:\/\/[a-zA-Z0-9\-_.]+\.vercel\.app$/.test(origin)) {
    return true;
  }
  // Allow Craviti custom domains
  if (/^https?:\/\/(www\.)?(cravti|craviti)\.[a-z]+$/.test(origin)) {
    return true;
  }
  // Allow configured origins from centralized env.js
  const staticOrigins = [
    env.CLIENT_URL,
    env.FRONTEND_URL,
    env.ADMIN_CLIENT_URL,
    env.ADMIN_URL,
    ...(env.SOCKET_CORS_ORIGIN && env.SOCKET_CORS_ORIGIN !== '*'
      ? env.SOCKET_CORS_ORIGIN.split(',')
      : []),
  ]
    .filter(Boolean)
    .map((o) => o.trim().replace(/\/+$/, ''));

  if (staticOrigins.some((so) => origin === so || origin.startsWith(so))) {
    return true;
  }

  // Fallback for mobile customer QR browsers
  return true;
};

export const initSocket = (httpServer) => {
  // Singleton guard — never initialize duplicate Socket.IO instances
  if (ioInstance) {
    return ioInstance;
  }

  ioInstance = new Server(httpServer, {
    path: '/socket.io',
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin)) {
          return callback(null, true);
        }
        return callback(null, true);
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
    pingInterval: 25000,
    pingTimeout: 20000,
  });

  ioInstance.on('connection', (socket) => {
    // 1. Join restaurant room (by restaurantId or restaurantSlug)
    const handleJoinRestaurant = (restaurantIdentifier) => {
      const idStr = toIdString(restaurantIdentifier);
      if (!idStr) return;
      socket.join(`restaurant:${idStr}`);
      socket.join(`restaurant_${idStr}`);
    };
    socket.on('join_restaurant', handleJoinRestaurant);
    socket.on('join-restaurant', handleJoinRestaurant);

    // 2. Join order room
    const handleJoinOrder = (orderId) => {
      const idStr = toIdString(orderId);
      if (!idStr) return;
      socket.join(`order:${idStr}`);
      socket.join(`order_${idStr}`);
    };
    socket.on('join_order', handleJoinOrder);
    socket.on('join-order', handleJoinOrder);

    // 3. Join table room
    const handleJoinTable = (tableId) => {
      const idStr = toIdString(tableId);
      if (!idStr) return;
      socket.join(`table:${idStr}`);
      socket.join(`table_${idStr}`);
    };
    socket.on('join_table', handleJoinTable);
    socket.on('join-table', handleJoinTable);

    // 4. Join admin room (Phase 4.2 Unified Sync)
    const handleJoinAdmin = () => {
      socket.join('admin');
      socket.join('admin-room');
    };
    socket.on('join_admin', handleJoinAdmin);
    socket.on('join-admin', handleJoinAdmin);

    socket.on('disconnect', () => {
      // client disconnected — Socket.IO removes socket from all rooms automatically
    });
  });

  return ioInstance;
};

export const getIO = () => {
  if (!ioInstance) {
    throw new Error('Socket.io has not been initialized!');
  }
  return ioInstance;
};

// Scoped broadcast helpers
export const emitToRestaurant = (restaurantId, event, data) => {
  const idStr = toIdString(restaurantId);
  if (!ioInstance || !idStr) return;
  const altEvent = event.includes('.') ? event.replace(/\./g, '-') : event.replace(/-/g, '.');

  ioInstance.to(`restaurant:${idStr}`).to(`restaurant_${idStr}`).emit(event, data);
  if (altEvent !== event) {
    ioInstance.to(`restaurant:${idStr}`).to(`restaurant_${idStr}`).emit(altEvent, data);
  }
};

export const emitToOrder = (orderId, event, data) => {
  const idStr = toIdString(orderId);
  if (!ioInstance || !idStr) return;
  const altEvent = event.includes('.') ? event.replace(/\./g, '-') : event.replace(/-/g, '.');

  ioInstance.to(`order:${idStr}`).to(`order_${idStr}`).emit(event, data);
  if (altEvent !== event) {
    ioInstance.to(`order:${idStr}`).to(`order_${idStr}`).emit(altEvent, data);
  }
};

export const emitToTable = (tableId, event, data) => {
  const idStr = toIdString(tableId);
  if (!ioInstance || !idStr) return;
  const altEvent = event.includes('.') ? event.replace(/\./g, '-') : event.replace(/-/g, '.');

  ioInstance.to(`table:${idStr}`).to(`table_${idStr}`).emit(event, data);
  if (altEvent !== event) {
    ioInstance.to(`table:${idStr}`).to(`table_${idStr}`).emit(altEvent, data);
  }
};

export const emitToAdmin = (event, data) => {
  if (!ioInstance) return;
  const altEvent = event.includes('.') ? event.replace(/\./g, '-') : event.replace(/-/g, '.');

  ioInstance.to('admin').to('admin-room').emit(event, data);
  if (altEvent !== event) {
    ioInstance.to('admin').to('admin-room').emit(altEvent, data);
  }
};

export const emitToAll = (event, data) => {
  if (!ioInstance) return;
  const altEvent = event.includes('.') ? event.replace(/\./g, '-') : event.replace(/-/g, '.');

  ioInstance.emit(event, data);
  if (altEvent !== event) {
    ioInstance.emit(altEvent, data);
  }
};

export const emitSyncEvent = ({ event, restaurantId, data = {}, target = 'both' }) => {
  if (!ioInstance) return;
  const idStr = toIdString(restaurantId);
  const payload = {
    event,
    data,
    restaurantId: idStr || null,
    timestamp: new Date().toISOString(),
  };

  if (target === 'restaurant' && idStr) {
    emitToRestaurant(idStr, event, payload);
  } else if (target === 'admin') {
    emitToAdmin(event, payload);
  } else if (target === 'all') {
    emitToAll(event, payload);
  } else {
    if (idStr) emitToRestaurant(idStr, event, payload);
    emitToAdmin(event, payload);
  }
};

export default {
  initSocket,
  getIO,
  emitToRestaurant,
  emitToOrder,
  emitToTable,
  emitToAdmin,
  emitToAll,
  emitSyncEvent,
};
