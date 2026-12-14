export function getSocketOrigin() {
  if (import.meta.env.VITE_SOCKET_URL) return import.meta.env.VITE_SOCKET_URL;
  const apiUrl = import.meta.env.VITE_API_URL || '/api';
  return new URL(apiUrl, window.location.origin).origin;
}
