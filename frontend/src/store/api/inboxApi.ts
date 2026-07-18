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
  status: string;
  response_time?: number; // SLA response time in seconds
  created_at: string;
};

type ApiResponse<T> = { success: true; data: T };

export const inboxApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getConversations: builder.query<ApiResponse<Conversation[]>, void>({
      query: () => '/api/inbox',
      providesTags: ['Conversation'],
    }),
    getMessages: builder.query<ApiResponse<Message[]>, number>({
      query: (conversationId) => `/api/inbox/${conversationId}/messages`,
      providesTags: (result, error, arg) => [{ type: 'Conversation', id: `MSG_${arg}` }],
    }),
    sendMessage: builder.mutation<ApiResponse<Message>, { conversationId: number; body: string }>({
      query: ({ conversationId, body }) => ({
        url: `/api/inbox/${conversationId}/messages`,
        method: 'POST',
        body: { body },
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
        body: { user_id: userId },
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
