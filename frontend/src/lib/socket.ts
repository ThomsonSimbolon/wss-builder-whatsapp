// This file is intentionally kept as a stub.
//
// Socket.IO was removed because the Go backend does not implement a
// Socket.IO server — every connection attempt resulted in GET /socket.io/ → 404.
//
// If a WebSocket layer is added to the backend in a future phase, restore this
// file using the real-time hub pattern (e.g., native WS or go-socket.io).

export function getSocket() {
  // No-op: socket.io-client is not active
  return null;
}

export function disconnectSocket() {
  // No-op
}
