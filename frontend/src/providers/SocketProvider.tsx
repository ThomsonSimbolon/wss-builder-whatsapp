'use client';

// Socket.IO has been removed — the Go backend (Gin) does not implement a
// Socket.IO server endpoint, so socket.io-client was causing a continuous
// /socket.io/ → 404 flood in the backend logs.
//
// Real-time updates are handled via RTK Query polling:
//   - QR code status:   useGetQrStatusQuery (pollingInterval: 2000ms) in devices/page.tsx
//   - Device list:      useGetDevicesQuery with manual refetch after QR scan
//   - Inbox:            useGetConversationsQuery with pollingInterval in inbox/page.tsx
//
// When a proper WebSocket / Server-Sent Events layer is added to the Go backend
// in a future phase, this provider can be restored as the real-time event hub.

import type { ReactNode } from 'react';

export function SocketProvider({ children }: { children: ReactNode }) {
  // No-op provider: passes children through without initialising any socket.
  return <>{children}</>;
}
