import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

type SocketState = {
  connected: boolean;
  lastEventAt: string | null;
};

const initialState: SocketState = {
  connected: false,
  lastEventAt: null,
};

const socketSlice = createSlice({
  name: 'socket',
  initialState,
  reducers: {
    setConnected(state, action: PayloadAction<boolean>) {
      state.connected = action.payload;
      state.lastEventAt = new Date().toISOString();
    },
  },
});

export const socketActions = socketSlice.actions;
export default socketSlice.reducer;
