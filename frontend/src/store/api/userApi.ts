import { baseApi } from './baseApi';
import type { AppUser } from '../slices/authSlice';

type ApiResponse<T> = { success: true; data: T; meta?: { page: number; limit: number; total: number } };

export const userApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getUsers: builder.query<ApiResponse<AppUser[]>, { search?: string; page?: number; limit?: number; role?: string } | void>({
      query: (params) => ({ url: '/api/users', params: params ?? undefined }),
    }),
    createUser: builder.mutation<ApiResponse<AppUser>, { name: string; email: string; role: string; password?: string }>({
      query: (body) => ({ url: '/api/users', method: 'POST', body }),
    }),
    updateUser: builder.mutation<ApiResponse<AppUser>, { id: string; name?: string; email?: string; role?: string }>({
      query: ({ id, ...body }) => ({ url: `/api/users/${id}`, method: 'PUT', body }),
    }),
    deleteUser: builder.mutation<ApiResponse<void>, string>({
      query: (id) => ({ url: `/api/users/${id}`, method: 'DELETE' }),
    }),
    resetPasswordUser: builder.mutation<ApiResponse<any>, { id: string; password?: string }>({
      query: ({ id, ...body }) => ({ url: `/api/users/${id}/reset-password`, method: 'POST', body }),
    }),
    updateMyPresence: builder.mutation<ApiResponse<AppUser>, { status: 'online' | 'away' | 'busy' | 'offline' }>({
      query: (body) => ({ url: '/api/users/me/presence', method: 'PUT', body }),
    }),
  }),
});

export const {
  useGetUsersQuery,
  useCreateUserMutation,
  useUpdateUserMutation,
  useDeleteUserMutation,
  useResetPasswordUserMutation,
  useUpdateMyPresenceMutation,
} = userApi;
