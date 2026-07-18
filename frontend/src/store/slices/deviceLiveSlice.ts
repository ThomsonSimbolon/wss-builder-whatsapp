import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

type DeviceLive = {
  status: 'INITIALIZING' | 'QR_READY' | 'CONNECTED' | 'QR_EXPIRED' | 'LOGGED_OUT' | 'DISCONNECTED';
  qr?: string;
  expiresInMs?: number;
  phoneNumber?: string | null;
  jid?: string | null;
};

const deviceLiveSlice = createSlice({
  name: 'deviceLive',
  initialState: {} as Record<string, DeviceLive>,
  reducers: {
    qrReceived(state, action: PayloadAction<{ deviceId: string; qr: string; expiresInMs?: number }>) {
      state[action.payload.deviceId] = { status: 'QR_READY', qr: action.payload.qr, expiresInMs: action.payload.expiresInMs };
    },
    connecting(state, action: PayloadAction<{ deviceId: string }>) {
      state[action.payload.deviceId] = { ...(state[action.payload.deviceId] ?? {}), status: 'INITIALIZING' };
    },
    ready(state, action: PayloadAction<{ deviceId: string; phoneNumber?: string | null; jid?: string | null }>) {
      state[action.payload.deviceId] = { status: 'CONNECTED', phoneNumber: action.payload.phoneNumber, jid: action.payload.jid };
    },
    loggedOut(state, action: PayloadAction<{ deviceId: string }>) {
      state[action.payload.deviceId] = { status: 'LOGGED_OUT' };
    },
    disconnected(state, action: PayloadAction<{ deviceId: string }>) {
      state[action.payload.deviceId] = { ...(state[action.payload.deviceId] ?? {}), status: 'DISCONNECTED' };
    },
  },
});

export const deviceLiveActions = deviceLiveSlice.actions;
export default deviceLiveSlice.reducer;
