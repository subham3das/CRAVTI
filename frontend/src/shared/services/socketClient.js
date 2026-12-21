import { io } from 'socket.io-client';
import env from '../../config/env.js';

/**
 * Shared singleton Socket.IO client for Craviti.
 * - Eliminates duplicate WebSocket connections across Dashboard, Orders, Navbar, Settings, and Customer pages.
 * - Automatically re-joins every active room on initial connect AND after any reconnect.
 */
let sharedSocket = null;
const restaurantRooms = new Map(); // id -> refCount
const orderRooms = new Map(); // id -> refCount
const tableRooms = new Map(); // id -> refCount

const rejoinAllRooms = (socket) => {
  if (!socket || !socket.connected) return;
  for (const id of restaurantRooms.keys()) {
    socket.emit('join-restaurant', id);
  }
  for (const id of orderRooms.keys()) {
    socket.emit('join-order', id);
  }
  for (const id of tableRooms.keys()) {
    socket.emit('join-table', id);
  }
};

export const getSharedSocket = () => {
  if (sharedSocket) return sharedSocket;

  const backendUrl =
    env.SOCKET_URL || (typeof window !== 'undefined' ? window.location.origin : '');

  sharedSocket = io(backendUrl, {
    path: '/socket.io',
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    withCredentials: true,
  });

  sharedSocket.on('connect', () => {
    rejoinAllRooms(sharedSocket);
  });

  if (sharedSocket.io) {
    sharedSocket.io.on('reconnect', () => {
      rejoinAllRooms(sharedSocket);
    });
  }

  return sharedSocket;
};

const joinRoom = (roomMap, eventName, rawId) => {
  const id = rawId ? String(rawId).trim() : '';
  if (!id || id === '[object Object]') return () => {};

  const socket = getSharedSocket();
  const prevCount = roomMap.get(id) || 0;
  roomMap.set(id, prevCount + 1);

  if (prevCount === 0 && socket.connected) {
    socket.emit(eventName, id);
  }

  return () => {
    const nextCount = (roomMap.get(id) || 1) - 1;
    if (nextCount <= 0) {
      roomMap.delete(id);
    } else {
      roomMap.set(id, nextCount);
    }
  };
};

export const joinRestaurantRoom = (restaurantId) =>
  joinRoom(restaurantRooms, 'join-restaurant', restaurantId);

export const joinOrderRoom = (orderId) =>
  joinRoom(orderRooms, 'join-order', orderId);

export const joinTableRoom = (tableId) =>
  joinRoom(tableRooms, 'join-table', tableId);
