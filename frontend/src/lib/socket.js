import { io } from 'socket.io-client';

function resolveSocketOrigin() {
  const explicitSocketUrl = import.meta.env.VITE_SOCKET_URL;
  if (explicitSocketUrl && explicitSocketUrl.trim()) {
    return explicitSocketUrl.trim();
  }

  const apiUrl = import.meta.env.VITE_API_URL;
  if (apiUrl && /^https?:\/\//i.test(apiUrl.trim())) {
    try {
      return new URL(apiUrl.trim()).origin;
    } catch {
      return window.location.origin;
    }
  }

  return window.location.origin;
}

let sharedSocket = null;

export function getPulseSocket() {
  if (!sharedSocket) {
    sharedSocket = io(resolveSocketOrigin(), {
      withCredentials: true,
      autoConnect: false,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
      reconnectionDelay: 1200,
    });
  }
  return sharedSocket;
}

export function disconnectPulseSocket() {
  if (sharedSocket) {
    sharedSocket.disconnect();
    sharedSocket = null;
  }
}
