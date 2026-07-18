'use client';

import { type ReactNode, useEffect, useRef } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { useRefreshMutation } from '@/store/api/authApi';
import { authActions } from '@/store/slices/authSlice';

/**
 * AuthBootstrap blocks rendering of children until the user session status is determined.
 * This guarantees there is no hydration mismatch or layout flickering on F5 refresh.
 */
export function AuthBootstrap({ children }: { children: ReactNode }) {
  const dispatch = useAppDispatch();
  const [refresh] = useRefreshMutation();
  const attempted = useRef(false);
  const isBootstrapping = useAppSelector((state) => state.auth.isBootstrapping);

  useEffect(() => {
    if (attempted.current) return;
    attempted.current = true;

    // 1. Try to restore from sessionStorage (synchronous on client, avoids API call)
    try {
      const token = sessionStorage.getItem('wss_access_token');
      const rawUser = sessionStorage.getItem('wss_user');
      const storedRefreshToken = localStorage.getItem('wss_refresh_token');

      if (token && rawUser) {
        const user = JSON.parse(rawUser);
        dispatch(
          authActions.setSession({
            accessToken: token,
            user,
            refreshToken: storedRefreshToken ?? undefined,
          })
        );
        return;
      }

      // 2. If no sessionStorage token, try silent re-auth via refreshToken
      if (storedRefreshToken) {
        refresh()
          .unwrap()
          .then((result) => dispatch(authActions.setSession(result.data)))
          .catch(() => dispatch(authActions.clearSession()));
        return;
      }
    } catch (e) {
      console.error('Auth bootstrap failed:', e);
    }

    // 3. Fallback: finished bootstrapping, no session
    dispatch(authActions.clearSession());
  }, [dispatch, refresh]);

  if (isBootstrapping) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-surface">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-accent border-t-transparent"></div>
      </div>
    );
  }

  return <>{children}</>;
}
