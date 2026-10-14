import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: fetchBaseQuery({
    baseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000',
    credentials: 'include',
    prepareHeaders: (headers, { getState }) => {
      const token = (getState() as { auth?: { accessToken?: string | null } }).auth?.accessToken;
      if (token) headers.set('authorization', `Bearer ${token}`);
      return headers;
    },
  }),
  tagTypes: ['Health', 'Device', 'Contact', 'Segment', 'Campaign', 'Conversation', 'Team', 'QuickReply', 'MessageTemplate', 'Notification', 'APIKey', 'Webhook', 'AuditLog', 'HRDNote', 'Analytics', 'Ticket', 'TicketStats', 'AntiBan', 'AIQuota', 'BusinessHours', 'AutoAssignment'],
  endpoints: (builder) => ({
    health: builder.query<{ success: boolean; data: { status: string } }, void>({
      query: () => '/health',
      providesTags: ['Health'],
    }),
  }),
});

export const { useHealthQuery } = baseApi;
