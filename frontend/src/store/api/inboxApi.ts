import { baseApi } from './baseApi';
import type { AppUser } from '../slices/authSlice';

export type Conversation = {
  id: number;
  phone_number: string;
  customer_name: string;
  device_id: number;
  assigned_to?: number;
  status: 'open' | 'resolved';
  last_message_at: string;
  unread_count: number;
  assigned_user?: AppUser;
  created_at: string;
  updated_at: string;
};

export type Message = {
  id: number;
  conversation_id: number;
  sender_id?: number;
  message_id: string;
  sender_name: string;
  direction: 'inbound' | 'outbound';
  type: string;
  body: string;
  media_url?: string;
  status: string;
  is_internal_note?: boolean;
  response_time?: number; // SLA response time in seconds
  created_at: string;
};

type ApiResponse<T> = { success: true; data: T };

export const inboxApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getConversations: builder.query<ApiResponse<Conversation[]>, {
      status?: string;
      assigned_to?: number;
      device_id?: number;
      search?: string;
      page?: number;
      per_page?: number;
    }>({
      query: (params) => ({
        url: '/api/inbox',
        params: {
          page: params?.page ?? 1,
          per_page: params?.per_page ?? 50,
          ...(params.status && { status: params.status }),
          ...(params.assigned_to && { assigned_to: params.assigned_to }),
          ...(params.device_id && { device_id: params.device_id }),
          ...(params.search && { search: params.search }),
        },
      }),
      providesTags: ['Conversation'],
    }),
    getMessages: builder.query<ApiResponse<Message[]>, number>({
      query: (conversationId) => `/api/inbox/${conversationId}/messages`,
      providesTags: (result, error, arg) => [{ type: 'Conversation', id: `MSG_${arg}` }],
    }),
    sendMessage: builder.mutation<ApiResponse<Message>, {
      conversationId: number;
      body?: string;
      type?: string;
      media_url?: string;
      is_internal_note?: boolean;
    }>({
      query: ({ conversationId, body = '', type = 'text', media_url, is_internal_note }) => ({
        url: `/api/inbox/${conversationId}/messages`,
        method: 'POST',
        body: { type, body, media_url, is_internal_note },
      }),
      invalidatesTags: (result, error, { conversationId }) => [
        'Conversation',
        { type: 'Conversation', id: `MSG_${conversationId}` },
      ],
    }),
    assignConversation: builder.mutation<ApiResponse<Conversation>, { conversationId: number; userId?: number }>({
      query: ({ conversationId, userId }) => ({
        url: `/api/inbox/${conversationId}/assign`,
        method: 'POST',
        body: { assigned_to: userId ?? null },
      }),
      invalidatesTags: ['Conversation'],
    }),
    resolveConversation: builder.mutation<ApiResponse<Conversation>, number>({
      query: (conversationId) => ({
        url: `/api/inbox/${conversationId}/resolve`,
        method: 'POST',
      }),
      invalidatesTags: ['Conversation'],
    }),
  }),
});

export const {
  useGetConversationsQuery,
  useGetMessagesQuery,
  useSendMessageMutation,
  useAssignConversationMutation,
  useResolveConversationMutation,
} = inboxApi;
