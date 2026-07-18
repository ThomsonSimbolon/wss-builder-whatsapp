'use client';

import { Provider } from 'react-redux';
import type { ReactNode } from 'react';
import { SocketProvider } from './SocketProvider';
import { AuthBootstrap } from './AuthBootstrap';
import { store } from '@/store';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <Provider store={store}>
      <AuthBootstrap>
        <SocketProvider>{children}</SocketProvider>
      </AuthBootstrap>
    </Provider>
  );
}
