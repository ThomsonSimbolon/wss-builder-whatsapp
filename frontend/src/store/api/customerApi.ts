import { baseApi } from './baseApi';
import type { Contact } from './contactApi';
import type { AppUser } from '../slices/authSlice';

export type Customer = {
  id: number;
  contact_id: number;
  assigned_cs_id?: number;
  notes?: string;
  contact?: Contact;
  assigned_cs?: AppUser;
  CreatedAt: string;
};

type ApiResponse<T> = { success: true; data: T; meta?: { page: number; limit: number; total: number } };

export const customerApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getCustomers: builder.query<ApiResponse<Customer[]>, { search?: string; page?: number; limit?: number } | void>({
      query: (params) => ({ url: '/api/customers', params: params ?? undefined }),
      providesTags: ['Contact' as any],
    }),
    createCustomer: builder.mutation<ApiResponse<Customer>, { contact_id: number; assigned_cs_id?: number; notes?: string }>({
      query: (body) => ({ url: '/api/customers', method: 'POST', body }),
      invalidatesTags: ['Contact' as any],
    }),
    updateCustomer: builder.mutation<ApiResponse<Customer>, { id: number; assigned_cs_id?: number; notes?: string }>({
      query: ({ id, ...body }) => ({ url: `/api/customers/${id}`, method: 'PUT', body }),
      invalidatesTags: ['Contact' as any],
    }),
  }),
});

export const { useGetCustomersQuery, useCreateCustomerMutation, useUpdateCustomerMutation } = customerApi;
