/**
 * NEEDHUB socket service
 * Wraps socket.io-client so the rest of the app imports a singleton.
 * Usage:
 *   import { getSocket, disconnectSocket } from '../utils/socket';
 *   const socket = getSocket();
 *   socket.on('notification:new', handler);
 *   // cleanup:
 *   socket.off('notification:new', handler);
 */
import { io } from 'socket.io-client';

let socket = null;

export function getSocket() {
  if (socket && socket.connected) return socket;
  if (socket) {
    socket.connect();
    return socket;
  }
  const url = import.meta.env.VITE_API_URL
    ? new URL(import.meta.env.VITE_API_URL).origin
    : window.location.origin;

  socket = io(url, {
    withCredentials: true,   // sends the existing auth cookie
    transports: ['websocket', 'polling'],
    reconnectionDelay: 2000,
    reconnectionAttempts: 10,
  });

  socket.on('connect_error', (err) => {
    console.warn('[socket] connect error:', err.message);
  });

  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

/**
 * Returns the socket server origin URL.
 * Used by components that manage their own io() connections (ChatTrackingSection, NotificationCenter).
 */
export function getSocketOrigin() {
  if (import.meta.env.VITE_API_URL) {
    try { return new URL(import.meta.env.VITE_API_URL).origin; } catch { /* fall through */ }
  }
  return window.location.origin;
}
