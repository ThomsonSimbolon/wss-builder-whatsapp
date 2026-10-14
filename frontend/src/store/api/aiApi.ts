'use client';

import { baseApi } from './baseApi';

// Types
export interface VariableInfo {
  name: string;
  description: string;
  example: string;
}

export interface ChatMessageInput {
  sender: 'customer' | 'agent' | 'internal_note' | 'system';
  text: string;
  time?: string;
}

export interface ChatSummarizeRequest {
  conversationId: number;
  messages?: ChatMessageInput[];
  language?: 'id' | 'en';
}

export interface ChatSummarizeResponse {
  customer_intent: string;
  context_summary: string;
  action_points: string[];
  key_topics: string[];
  sentiment: 'positive' | 'neutral' | 'negative' | 'urgent';
  quota_remaining: number;
}

export interface SmartReplySuggestion {
  label: string;
  text: string;
  tone: string;
}

export interface SmartReplyRequest {
  conversationId: number;
  messages?: ChatMessageInput[];
  tone?: 'friendly' | 'formal' | 'concise';
  language?: 'id' | 'en';
}

export interface SmartReplyResponse {
  suggestions: SmartReplySuggestion[];
  quota_remaining: number;
}

export interface GenerateTemplateRequest {
  purpose: string;
  category?: string;
  tone?: string;
  length?: string;
  variables?: string[];
}

export interface GenerateTemplateResponse {
  id: string;
  content: string;
  variables: VariableInfo[];
  category: string;
  quota_remaining: number;
  created_at: string;
}

export interface RateLimitInfo {
  limit_per_minute: number;
  remaining_this_minute: number;
  resets_at: string;
}

export interface QuotaResponse {
  monthly_limit: number;
  monthly_used: number;
  monthly_remaining: number;
  reset_at: string;
  is_reset_due: boolean;
  rate_limit?: RateLimitInfo;
}

export interface AdminQuotaInfo {
  user_id: number;
  user_name: string;
  email: string;
  role: string;
  monthly_limit: number;
  monthly_used: number;
  monthly_remaining: number;
  is_enabled: boolean;
}

export interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
}

export interface AdminQuotaListResponse {
  quotas: AdminQuotaInfo[];
  pagination: PaginationInfo;
}

export interface QuotaHistoryItem {
  id: number;
  feature: string;
  action: string;
  tokens_used: number;
  success: boolean;
  error_code?: string;
  created_at: string;
}

export interface QuotaHistoryResponse {
  history: QuotaHistoryItem[];
  pagination: PaginationInfo;
}

// Extend baseApi with AI endpoints
export const aiApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // Generate template using AI
    generateTemplate: builder.mutation<{ success: boolean; data: GenerateTemplateResponse }, GenerateTemplateRequest>({
      query: (body) => ({
        url: '/api/ai/template/generate',
        method: 'POST',
        body,
      }),
    }),

    // Get user's quota status
    getQuota: builder.query<{ success: boolean; data: QuotaResponse }, void>({
      query: () => '/api/ai/quota',
    }),

    // Admin: Get all quotas
    getAllQuotas: builder.query<{ success: boolean; data: AdminQuotaListResponse }, { page?: number; limit?: number; search?: string }>({
      query: ({ page = 1, limit = 20, search = '' }) =>
        `/api/admin/ai/quotas?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}`,
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.quotas.map(({ user_id }) => ({
                type: 'AIQuota' as const,
                id: user_id,
              })),
              { type: 'AIQuota' as const, id: 'LIST' },
            ]
          : [{ type: 'AIQuota' as const, id: 'LIST' }],
    }),

    // Admin: Get quota by user ID
    getQuotaByUserId: builder.query<{ success: boolean; data: QuotaResponse }, number>({
      query: (userId) => `/api/admin/ai/quotas/${userId}`,
    }),

    // Admin: Update user quota
    updateQuota: builder.mutation<{ success: boolean; message: string }, { userId: number; monthly_limit?: number; is_enabled?: boolean }>({
      query: ({ userId, ...body }) => ({
        url: `/api/admin/ai/quotas/${userId}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: ['AIQuota'],
    }),

    // Admin: Reset user quota
    resetQuota: builder.mutation<{ success: boolean; message: string }, number>({
      query: (userId) => ({
        url: `/api/admin/ai/quotas/${userId}/reset`,
        method: 'POST',
      }),
      invalidatesTags: ['AIQuota'],
    }),

    // Admin: Get quota history
    getQuotaHistory: builder.query<{ success: boolean; data: QuotaHistoryResponse }, { userId: number; page?: number; limit?: number; start_date?: string; end_date?: string }>({
      query: ({ userId, page = 1, limit = 20, start_date, end_date }) => {
        let url = `/api/admin/ai/quotas/${userId}/history?page=${page}&limit=${limit}`;
        if (start_date) url += `&start_date=${start_date}`;
        if (end_date) url += `&end_date=${end_date}`;
        return url;
      },
    }),

    // Summarize conversation using AI Co-Pilot
    summarizeChat: builder.mutation<{ success: boolean; data: ChatSummarizeResponse }, ChatSummarizeRequest>({
      query: (body) => ({
        url: '/api/ai/chat/summarize',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['AIQuota'],
    }),

    // Get Smart Reply Suggestions using AI Co-Pilot
    getSmartReplies: builder.mutation<{ success: boolean; data: SmartReplyResponse }, SmartReplyRequest>({
      query: (body) => ({
        url: '/api/ai/chat/smart-replies',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['AIQuota'],
    }),
  }),
});

// Export hooks for usage in components
export const {
  useGenerateTemplateMutation,
  useGetQuotaQuery,
  useGetAllQuotasQuery,
  useGetQuotaByUserIdQuery,
  useUpdateQuotaMutation,
  useResetQuotaMutation,
  useGetQuotaHistoryQuery,
  useSummarizeChatMutation,
  useGetSmartRepliesMutation,
} = aiApi;
