import { baseApi } from './baseApi';

export type ActiveSession = {
  id: number;
  userId: number;
  userName: string;
  userEmail: string;
  userRole: string;
  createdAt: string;
  expiresAt: string;
};

type ApiResponse<T> = { success: true; data: T; meta?: { page: number; limit: number; total: number } };

export const sessionApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getSessions: builder.query<ApiResponse<ActiveSession[]>, { page?: number; limit?: number } | void>({
      query: (params) => ({ url: '/api/auth/sessions', params: params ?? undefined }),
      providesTags: ['Device' as any],
    }),
    revokeSession: builder.mutation<ApiResponse<any>, number>({
      query: (id) => ({
        url: `/api/auth/sessions/${id}`,
        method: 'DELETE',
      }),
    }),
  }),
});

export const { useGetSessionsQuery, useRevokeSessionMutation } = sessionApi;
