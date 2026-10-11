'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { baseApi } from '@/store/api/baseApi';

interface SseEventPayload {
  type: string;
  timestamp: number;
  data: Record<string, unknown>;
}

export function SocketProvider({ children }: { children: ReactNode }) {
  const token = useAppSelector((state) => state.auth.accessToken);
  const dispatch = useAppDispatch();
  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    if (!token) {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      return;
    }

    const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000';
    const sseUrl = `${apiBase}/api/v1/events/stream?token=${encodeURIComponent(token)}`;

    const es = new EventSource(sseUrl);
    eventSourceRef.current = es;

    es.addEventListener('message', (event) => {
      try {
        const payload: SseEventPayload = JSON.parse(event.data);
        if (payload.type === 'message:inbound' || payload.type === 'message:outbound') {
          // Immediately invalidate conversation cache so UI updates in real-time
          dispatch(baseApi.util.invalidateTags(['Conversation']));
        } else if (payload.type === 'device:status') {
          dispatch(baseApi.util.invalidateTags(['Device']));
        }
      } catch (err) {
        console.debug('SSE event parse skipped:', err);
      }
    });

    es.onerror = () => {
      // EventSource automatically retries connection in background
      console.debug('SSE connection state change, auto-reconnecting...');
    };

    return () => {
      es.close();
      eventSourceRef.current = null;
    };
  }, [token, dispatch]);

  return <>{children}</>;
}
