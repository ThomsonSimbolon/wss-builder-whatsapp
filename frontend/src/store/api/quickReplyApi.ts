import { baseApi } from './baseApi';

export type QuickReply = {
  id: number;
  shortcut: string;
  message: string;
  category: string;
  created_at: string;
  updated_at: string;
};

type ApiResponse<T> = { success: true; data: T; meta?: { page: number; limit: number; total: number } };

export const quickReplyApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getQuickReplies: builder.query<ApiResponse<QuickReply[]>, { page?: number; limit?: number } | void>({
      query: (params) => ({ url: '/api/quick-replies', params: params ?? undefined }),
      providesTags: ['QuickReply'],
    }),
    createQuickReply: builder.mutation<ApiResponse<QuickReply>, { shortcut: string; message: string; category?: string }>({
      query: (body) => ({ url: '/api/quick-replies', method: 'POST', body }),
      invalidatesTags: ['QuickReply'],
    }),
    updateQuickReply: builder.mutation<ApiResponse<QuickReply>, { id: number; shortcut: string; message: string; category?: string }>({
      query: ({ id, ...body }) => ({ url: `/api/quick-replies/${id}`, method: 'PUT', body }),
      invalidatesTags: ['QuickReply'],
    }),
    deleteQuickReply: builder.mutation<ApiResponse<void>, number>({
      query: (id) => ({ url: `/api/quick-replies/${id}`, method: 'DELETE' }),
      invalidatesTags: ['QuickReply'],
    }),
  }),
});

export const {
  useGetQuickRepliesQuery,
  useCreateQuickReplyMutation,
  useUpdateQuickReplyMutation,
  useDeleteQuickReplyMutation,
} = quickReplyApi;
