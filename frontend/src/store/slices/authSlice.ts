import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export type AppUser = {
  id: number;
  name: string;
  email: string;
  role: 'admin' | 'supervisor' | 'cs' | 'marketing' | 'hrd';
  is_active: boolean;
  presence_status?: 'online' | 'away' | 'busy' | 'offline';
};

type AuthState = {
  accessToken: string | null;
  refreshToken: string | null;
  user: AppUser | null;
  isBootstrapping: boolean;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
// sessionStorage survives F5 / hard-refresh (Ctrl+Shift+R) within the same tab.
// It is cleared when the browser tab/window is closed — a safe security boundary.
// accessToken + user → sessionStorage  (instantly available, no network needed)
// refreshToken       → localStorage    (persists across tabs for silent re-auth)

const isBrowser = typeof window !== 'undefined';

function writeSession(accessToken: string, user: AppUser, refreshToken?: string) {
  if (!isBrowser) return;
  sessionStorage.setItem('wss_access_token', accessToken);
  sessionStorage.setItem('wss_user', JSON.stringify(user));
  if (refreshToken) {
    localStorage.setItem('wss_refresh_token', refreshToken);
  }
}

function clearStoredSession() {
  if (!isBrowser) return;
  sessionStorage.removeItem('wss_access_token');
  sessionStorage.removeItem('wss_user');
  localStorage.removeItem('wss_refresh_token');
}

// ─── Initial state ────────────────────────────────────────────────────────────
const initialState: AuthState = {
  accessToken:      null,
  user:             null,
  refreshToken:     null,
  isBootstrapping:  true, // Always bootstrap initially on both SSR and client hydration
};

// ─── Slice ────────────────────────────────────────────────────────────────────
const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setSession(
      state,
      action: PayloadAction<{ accessToken: string; refreshToken?: string; user: AppUser }>,
    ) {
      const { accessToken, refreshToken, user } = action.payload;
      state.accessToken     = accessToken;
      state.user            = user;
      state.isBootstrapping = false;
      if (refreshToken) state.refreshToken = refreshToken;
      writeSession(accessToken, user, refreshToken);
    },

    clearSession(state) {
      state.accessToken     = null;
      state.refreshToken    = null;
      state.user            = null;
      state.isBootstrapping = false;
      clearStoredSession();
    },

    setPresenceStatus(state, action: PayloadAction<'online' | 'away' | 'busy' | 'offline'>) {
      if (state.user) {
        state.user.presence_status = action.payload;
        if (state.accessToken) {
          writeSession(state.accessToken, state.user, state.refreshToken ?? undefined);
        }
      }
    },
  },
});

export const authActions = authSlice.actions;
export default authSlice.reducer;
